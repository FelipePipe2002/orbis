# Build a personal Windows launcher for this checkout. No installer or admin rights.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$node = (Get-Command node.exe).Source
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$work = Join-Path $env:LOCALAPPDATA 'Orbis\Local'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Orbis.exe'
if ((Test-Path -LiteralPath $desktop) -and
    (Get-Item -LiteralPath $desktop).VersionInfo.ProductName -ne 'Orbis local launcher') {
    throw "An unrelated file already exists at $desktop."
}
New-Item -ItemType Directory -Force -Path $work | Out-Null
$paths = Join-Path $work 'paths.txt'
[IO.File]::WriteAllLines($paths, [string[]]@($root, $node))

$icon = Join-Path $root 'electron\orbis.ico'
$exe = Join-Path $work 'Orbis.exe'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$icon" "/resource:$paths,paths" "/out:$exe" (Join-Path $PSScriptRoot 'Orbis.cs')
if ($LASTEXITCODE) { throw 'Could not build the Windows launcher.' }
Copy-Item -LiteralPath $exe -Destination $desktop
Write-Output $desktop
