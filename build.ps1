[CmdletBinding()]
param(
  [string]$Cache = (Join-Path $PSScriptRoot '.cache'),
  [string]$LogicDirectory,
  [switch]$CompileOnly
)
if ($LogicDirectory) { $LogicDirectory = (Resolve-Path -LiteralPath $LogicDirectory -ErrorAction Stop).Path }
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force -Path $Cache | Out-Null
$Cache=(Resolve-Path -LiteralPath $Cache).Path
function Get-PinnedPackage($name,$url,$hash,$dest) {
    $path=Join-Path $Cache $name
    if (!(Test-Path -LiteralPath $path)) {
        Write-Host "Downloading $name"
        curl.exe --retry 3 -fsSL $url -o "$path.part"
        if ($LASTEXITCODE -ne 0) { throw "Download failed for $name" }
        if ((Get-FileHash -LiteralPath "$path.part").Hash -ne $hash) { throw "Unexpected SHA256 for $name" }
        Move-Item -LiteralPath "$path.part" -Destination $path
    }
    if ((Get-FileHash -LiteralPath $path).Hash -ne $hash) { throw "Unexpected SHA256 for $name" }
    if ($dest) {
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
        tar.exe -xf $path -C $dest
        if ($LASTEXITCODE -ne 0) { throw "Unpack failed for $name" }
    }
}
Push-Location -LiteralPath $PSScriptRoot
try {
  if (!$CompileOnly) {
    New-Item -ItemType Directory -Force -Path licenses | Out-Null
    Get-PinnedPackage wv.zip 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg' 5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA "$Cache\wv"
    Copy-Item "$Cache\wv\lib\net462\Microsoft.Web.WebView2.Core.dll","$Cache\wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$Cache\wv\runtimes\win-x64\native\WebView2Loader.dll" . -Force
    Copy-Item "$Cache\wv\LICENSE.txt" licenses\WebView2.txt -Force
    Copy-Item "$Cache\wv\NOTICE.txt" licenses\WebView2-NOTICE.txt -Force
  }
    Get-PinnedPackage compiler.zip 'https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.14.0/microsoft.net.compilers.toolset.4.14.0.nupkg' 941A9CF3EA618D88D01A3DD6B1A45A06BCF07716A9F81CE4031CAA3EDD24A845 "$Cache\compiler"
    $csc = Join-Path $Cache 'compiler\tasks\net472\csc.exe'
    $common=@('/nologo','/target:winexe','/platform:x64','/deterministic','/optimize+','/win32manifest:src\app.manifest',
        '/win32icon:src\meridian.ico','/resource:src\Publisher.xml,Meridian.Publisher',
        '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll',
        '/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll',
        'src\Release.cs','src\Installation.cs')
    & $csc @common '/out:Meridian Chess Solver.exe' /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll src\Host.cs src\Hud.cs src\TrackedPlay.cs src\Updates.cs
    if ($LASTEXITCODE) {throw 'Host compilation failed'}
    $v=(Get-Content -LiteralPath VERSION -Raw).Trim()
    if (!$CompileOnly) {
        & (Join-Path $PSScriptRoot 'tools\Get-Logic.ps1') -Cache $Cache -LogicDirectory $LogicDirectory
    }
    $inputName=Get-Content -LiteralPath (Join-Path $Cache 'logic-input.txt') -Raw
    if ($inputName -cnotmatch '^input-[a-f0-9]{32}$'){throw 'Invalid verified input selection'}
    $assets=Join-Path $Cache $inputName
    if (!(Test-Path -LiteralPath "$assets\logic\runtime\python.exe")) {throw 'Run a complete build before using -CompileOnly.'}
    if ((Get-Content -LiteralPath "$assets\logic\VERSION" -Raw).Trim() -cne (Get-Content -LiteralPath 'LOGIC_VERSION' -Raw).Trim()) {
        throw 'The cached Logic version differs from LOGIC_VERSION. Run the complete build.'
    }
    $dist=Join-Path $PSScriptRoot 'dist'
    $null=New-Item -ItemType Directory -Path $dist -Force
    & "$assets\logic\runtime\python.exe" -B tools\release.py $assets
    if ($LASTEXITCODE) {throw 'Packaging the board failed'}
    [IO.File]::WriteAllText("$assets\Board.sha256",(Get-FileHash "$assets\Solver.zip").Hash.ToLowerInvariant(),[Text.Encoding]::ASCII)
    & $csc @common "/out:$dist\Meridian-Chess-Solver.exe" /resource:VERSION,Meridian.Version "/resource:$assets\Solver.zip,Meridian.Board" "/resource:$assets\Board.sha256,Meridian.BoardHash" "/resource:$assets\Meridian-Logic-windows-x64.zip,Meridian.Logic" "/resource:$assets\Meridian-Logic.json,Meridian.LogicManifest" src\Bundle.cs src\Standalone.cs
    if ($LASTEXITCODE) {throw 'Standalone compilation failed'}
    foreach($exe in 'Meridian Chess Solver.exe','dist\Meridian-Chess-Solver.exe'){
        if(([version](Get-Item -LiteralPath $exe).VersionInfo.FileVersion).ToString($v.Split('.').Count) -ne $v){
            throw "Update the assembly versions for $v"
        }
    }
    $logicVersion=(Get-Content -LiteralPath "$assets\logic\VERSION" -Raw).Trim()
    Write-Output "Meridian Chess Solver v$v, powered by Meridian Logic v$logicVersion"
    Get-FileHash -LiteralPath "$dist\Meridian-Chess-Solver.exe"
} finally { Pop-Location }
