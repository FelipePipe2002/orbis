// Orbis local checkout launcher, AGPL-3.0-or-later (see LICENSE).
// Compiled by create.ps1 with the checkout and Node paths embedded as resources.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Orbis")]
[assembly: AssemblyProduct("Orbis local launcher")]

static class Orbis {
    static readonly string Local = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "Orbis", "Local");

    [STAThread]
    static void Main() {
        try {
            Directory.CreateDirectory(Local);
            using (var gate = new Mutex(false, @"Local\OrbisCheckoutLauncher")) {
                try { if (!gate.WaitOne(0)) return; } catch (AbandonedMutexException) {}
                try { Launch(); } finally { gate.ReleaseMutex(); }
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
        var start = new ProcessStartInfo(executable, "--user-data-dir=\"" + Path.Combine(Local, "Profile") + "\" .") {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true
        };
        start.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
        start.EnvironmentVariables["ORBIS_PROJECT_LIBRARY"] = "1";
        start.EnvironmentVariables["ORBIS_LOCAL_LAUNCHER"] = Application.ExecutablePath;
        start.EnvironmentVariables["OH_CHANNEL"] = "stable";
        using (var game = Process.Start(start)) {
            if (game.WaitForExit(1800) && game.ExitCode != 0)
                throw new Exception("Orbis could not open. Check server\\data\\logs\\app.log in the project.");
        }
    }

    static void Prepare(string root, string node) {
        string log = Path.Combine(Local, "launch.log");
        var check = new ProcessStartInfo(node, @"tools\local-desktop\prepare.mjs") {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        check.EnvironmentVariables["NODE_OPTIONS"] = "--max-old-space-size=6144";
        using (var writer = new StreamWriter(log))
        using (var task = new Process { StartInfo = check })
        using (var window = new Form()) {
            writer.AutoFlush = true;
            DataReceivedEventHandler append = (sender, e) => {
                if (e.Data != null) lock (writer) writer.WriteLine(e.Data);
            };
            task.OutputDataReceived += append;
            task.ErrorDataReceived += append;
            task.Start();
            task.BeginOutputReadLine();
            task.BeginErrorReadLine();
            if (!task.WaitForExit(1800)) {
                window.Text = "Orbis";
                window.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                window.FormBorderStyle = FormBorderStyle.FixedDialog;
                window.ControlBox = false;
                window.StartPosition = FormStartPosition.CenterScreen;
                window.ClientSize = new Size(420, 88);
                window.BackColor = Color.FromArgb(16, 22, 21);
                window.Controls.Add(new Label { Text = "Preparing the latest local version of Orbis…",
                    ForeColor = Color.FromArgb(225, 188, 114), Font = new Font("Georgia", 12),
                    TextAlign = ContentAlignment.MiddleCenter, Dock = DockStyle.Fill });
                window.Controls.Add(new ProgressBar { Style = ProgressBarStyle.Marquee, Dock = DockStyle.Bottom, Height = 7 });
                window.Show();
                while (!task.WaitForExit(50)) Application.DoEvents();
            }
            task.WaitForExit(); // Flush both asynchronous log streams before disposing the writer.
            if (task.ExitCode != 0)
                throw new Exception("Orbis could not prepare the latest version. See " + log);
        }
    }
}
