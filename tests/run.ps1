param([string]$Cache = (Join-Path $PSScriptRoot '..\.cache'),[string]$Packages,[switch]$Online)
$ErrorActionPreference='Stop'
$Cache=(Resolve-Path -LiteralPath $Cache).Path
if ($Packages) { $Packages=(Resolve-Path -LiteralPath $Packages).Path }
if ($Online -and $Packages) {throw 'Choose either a signed application folder or the public release.'}
Push-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
try {
    $csc=Join-Path $Cache 'compiler\tasks\net472\csc.exe'
    $test=Join-Path $Cache 'Meridian.UpdateTests.exe'
    & $csc /nologo /target:exe /platform:x64 /deterministic /optimize+ /define:MERIDIAN_TEST /win32manifest:src\app.manifest "/out:$test" /resource:src\Publisher.xml,Meridian.Publisher /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll src\Release.cs src\Installation.cs src\Updates.cs tests\UpdateTests.cs
    if ($LASTEXITCODE) {throw 'Updater test compilation failed'}
    $hudTest=Join-Path $Cache 'Meridian.HudTests.exe'
    & $csc /nologo /target:exe /platform:x64 /deterministic /optimize+ "/out:$hudTest" /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll src/Hud.cs src/TrackedPlay.cs tests/PlayTests.cs tests/HudTests.cs
    if ($LASTEXITCODE) {throw 'HUD test compilation failed'}
    & $hudTest $Cache
    if ($LASTEXITCODE) {throw 'HUD checks failed'}
    if ($Online) { & $test --online }
    elseif ($Packages) { & $test $Packages }
    else { & $test }
    if ($LASTEXITCODE) {throw 'Updater tests failed'}
} finally {Pop-Location}

