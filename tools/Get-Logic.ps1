# A build embeds a signed local Logic package. No remote Logic repository is needed.
param([Parameter(Mandatory)][string]$Cache, [string]$LogicDirectory)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$Cache=(Resolve-Path -LiteralPath $Cache).Path
if (!$LogicDirectory) {$LogicDirectory=Join-Path (Split-Path -Parent $root) 'Meridian-Logic\dist'}
if (!(Test-Path -LiteralPath $LogicDirectory -PathType Container)){
    throw 'Provide signed build inputs with -LogicDirectory or run tools\Build-Local.ps1 from the publisher workspace.'
}
$LogicDirectory=(Resolve-Path -LiteralPath $LogicDirectory).Path
$tag='v'+(Get-Content -LiteralPath (Join-Path $root 'LOGIC_VERSION') -Raw).Trim()
$stage=Join-Path $Cache ('input-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -Path $stage -ItemType Directory
Push-Location -LiteralPath $root
try {
    foreach ($name in 'Meridian-Logic.json','Meridian-Logic-windows-x64.zip') {
        Copy-Item -LiteralPath (Join-Path $LogicDirectory $name) -Destination $stage
    }
    $csc=Join-Path $Cache 'compiler\tasks\net472\csc.exe'
    & $csc /nologo /target:exe /platform:x64 /deterministic /optimize+ /win32manifest:src\app.manifest "/out:$Cache\CheckLogic.exe" /resource:src\Publisher.xml,Meridian.Publisher /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll src\Release.cs src\Bundle.cs tools\CheckLogic.cs
    if($LASTEXITCODE){throw 'Verifier compilation failed'}
    & "$Cache\CheckLogic.exe" $stage "$stage\logic" $tag
    if($LASTEXITCODE){throw 'Logic package verification failed'}
    # Keep an in-use cache immutable. A running UI test can still be using Stockfish there.
    $selection=Join-Path $Cache 'logic-input.txt'
    $next="$selection.$([guid]::NewGuid().ToString('N')).tmp"
    [IO.File]::WriteAllText($next,[IO.Path]::GetFileName($stage),[Text.Encoding]::ASCII)
    if (Test-Path -LiteralPath $selection) { [IO.File]::Replace($next,$selection,"$next.old") }
    else { [IO.File]::Move($next,$selection) }
} finally {Pop-Location}
