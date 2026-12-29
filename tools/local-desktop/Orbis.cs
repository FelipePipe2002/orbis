// Orbis local checkout launcher, AGPL-3.0-or-later (see LICENSE).
// Compiled by create.ps1 with the checkout and Node paths embedded as resources.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("Orbis")]
[assembly: AssemblyProduct("Orbis local launcher")]

static class Orbis {
    static readonly string Local = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "Orbis", "Local");
    static volatile string status = "Checking game files…";

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try {
            Directory.CreateDirectory(Local);
            using (var gate = new Mutex(false, @"Local\OrbisCheckoutLauncher")) {
                try { if (!gate.WaitOne(0)) return; } catch (AbandonedMutexException) {}
                try {
                    // The build finishing doesn't mean the player can see the game.
                    // Keep one responsive progress window through both processes,
                    // including the time Windows spends starting Electron itself.
                    var elapsed = Stopwatch.StartNew();
                    var launch = Task.Run((Action)Launch);
                    if (!SpinWait.SpinUntil(() => launch.IsCompleted, 350))
                        ShowProgress(launch, elapsed);
                    launch.GetAwaiter().GetResult();
                } finally { gate.ReleaseMutex(); }
            }
        } catch (Exception error) {
            MessageBox.Show(error.Message, "Orbis", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static void Launch() {
        string root, node;
        using (var reader = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("paths"))) {
            root = reader.ReadLine();
            node = reader.ReadLine();
        }
        var executable = Path.Combine(root, @"node_modules\electron\dist\electron.exe");
        if (!File.Exists(Path.Combine(root, @"tools\local-desktop\prepare.mjs")))
            throw new DirectoryNotFoundException("Cannot find the Orbis checkout at " + root);

        // The native shell owns the single-instance lock and restores a minimized
        // game. Never replace a running game's files or install over its runtime.
        bool running = false;
        foreach (var p in Process.GetProcessesByName("electron")) {
            using (p) {
                try {
                    if (p.MainWindowHandle != IntPtr.Zero && String.Equals(p.MainModule.FileName,
                            executable, StringComparison.OrdinalIgnoreCase)) running = true;
                } catch (InvalidOperationException) {} catch (System.ComponentModel.Win32Exception) {}
            }
        }
        if (!running) Prepare(root, node);
        status = "Opening Orbis…";
        var start = new ProcessStartInfo(executable, "--user-data-dir=\"" + Path.Combine(Local, "Profile") + "\" .") {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true
        };
        start.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
        start.EnvironmentVariables["ORBIS_NODE"] = node;
        start.EnvironmentVariables["ORBIS_PROJECT_LIBRARY"] = "1";
        start.EnvironmentVariables["ORBIS_LOCAL_LAUNCHER"] = Application.ExecutablePath;
        start.EnvironmentVariables["OH_CHANNEL"] = "stable";
        var opening = Stopwatch.StartNew();
        using (var game = Process.Start(start)) {
            // A second launch exits when it hands control to the first. A new
            // instance stays alive, with its main window hidden until it paints.
            while (!game.WaitForExit(120)) {
                game.Refresh();
                if (game.MainWindowHandle != IntPtr.Zero) return;
                if (opening.Elapsed.TotalMinutes >= 2)
                    throw new TimeoutException("Orbis has not shown a window yet. Check server\\data\\logs\\app.log in the project.");
            }
            if (game.ExitCode != 0)
                throw new Exception("Orbis could not open. Check server\\data\\logs\\app.log in the project.");
        }
    }

    static void Prepare(string root, string node) {
        string log = Path.Combine(Local, "launch.log");
        var check = new ProcessStartInfo(node, @"tools\local-desktop\prepare.mjs") {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
        };
        check.EnvironmentVariables["NODE_OPTIONS"] = "--max-old-space-size=6144";
        using (var writer = new StreamWriter(log, false, new UTF8Encoding(false)))
        using (var task = new Process { StartInfo = check }) {
            writer.AutoFlush = true;
            DataReceivedEventHandler append = (sender, e) => {
                if (e.Data == null) return;
                lock (writer) {
                    writer.WriteLine(e.Data);
                    if (e.Data == "Installing dependencies.") status = "Installing required files…";
                    else if (e.Data == "Checking Electron.") status = "Checking the desktop app…";
                    else if (e.Data == "Building Orbis from local files.") status = "Building the game…";
                    else if (e.Data.Contains("rendering chunks")) status = "Preparing the game window…";
                    else if (e.Data.Contains("built in ") || e.Data == "Orbis is current.") status = "Opening Orbis…";
                }
            };
            task.OutputDataReceived += append;
            task.ErrorDataReceived += append;
            task.Start();
            task.BeginOutputReadLine();
            task.BeginErrorReadLine();
            task.WaitForExit(); // Flush both asynchronous log streams before disposing the writer.
            if (task.ExitCode != 0)
                throw new Exception("Orbis could not prepare the latest version. See " + log);
        }
    }

    static void ShowProgress(Task task, Stopwatch elapsed) {
        using (var window = new Form())
        using (var icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
        using (var timer = new System.Windows.Forms.Timer { Interval = 80 })
        using (var font = new Font("Georgia", 11))
        using (var image = icon.ToBitmap()) {
            window.Text = "Orbis";
            window.Icon = icon;
            window.FormBorderStyle = FormBorderStyle.FixedDialog;
            window.ControlBox = false;
            window.StartPosition = FormStartPosition.CenterScreen;
            window.ClientSize = new Size(420, 88);
            window.BackColor = Color.FromArgb(16, 22, 21);
            window.Font = font;
            var stage = new Label { Bounds = new Rectangle(66, 14, 264, 36),
                TextAlign = ContentAlignment.MiddleLeft, ForeColor = Color.FromArgb(216, 196, 157) };
            var clock = new Label { Bounds = new Rectangle(330, 14, 70, 36),
                TextAlign = ContentAlignment.MiddleRight, ForeColor = Color.FromArgb(224, 189, 120) };
            var track = new Panel { Bounds = new Rectangle(20, 62, 380, 6), BackColor = Color.FromArgb(124, 91, 40) };
            var marker = new Panel { Size = new Size(52, 6), BackColor = clock.ForeColor };
            track.Controls.Add(marker);
            window.Controls.Add(new PictureBox { Bounds = new Rectangle(20, 16, 32, 32), Image = image });
            window.Controls.AddRange(new Control[] { stage, clock, track });

            // A travelling mark shows activity. Only the clock measures progress.
            Action refresh = () => {
                var now = elapsed.Elapsed;
                stage.Text = status;
                clock.Text = ((int)now.TotalMinutes).ToString("00") + ":" + now.Seconds.ToString("00");
                if (SystemInformation.IsMenuAnimationEnabled) {
                    int span = track.Width - marker.Width;
                    int position = (int)(now.TotalMilliseconds % 3200) * span / 1600;
                    marker.Left = span - Math.Abs(span - position);
                }
            };
            refresh();
            timer.Tick += (sender, e) => {
                if (task.IsCompleted) window.Close();
                else refresh();
            };
            timer.Start();
            Application.Run(window);
        }
    }
}
