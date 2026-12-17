# Publisher builds resolve the latest stable dependency. No GitHub credentials enter the application.
param([Parameter(Mandatory)][string]$Cache, [string]$GitHubCli = 'gh', [string]$LogicDirectory)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$Cache=(Resolve-Path -LiteralPath $Cache).Path
if($LogicDirectory){$LogicDirectory=(Resolve-Path -LiteralPath $LogicDirectory).Path}
$repo='notjacobwashere/Meridian-Logic'
$stage=Join-Path $Cache ('input-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -Path $stage -ItemType Directory
Push-Location -LiteralPath $root
try {
    $names=@('Meridian-Logic.json','Meridian-Logic-windows-x64.zip')
    $tag='offline'
    if ($LogicDirectory) {
        foreach ($name in $names) {Copy-Item -LiteralPath (Join-Path $LogicDirectory $name) -Destination $stage}
    } else {
        $tag=& $GitHubCli api "repos/$repo/releases/latest" --jq '.tag_name'
        if($LASTEXITCODE -or $tag -notmatch '^v[0-9]{1,4}\.[0-9]{1,4}(\.[0-9]{1,4})?$') {
            throw 'Cannot resolve the private Logic release. Use -LogicDirectory with exported build inputs for a public rebuild.'
        }
        & $GitHubCli release download $tag --repo $repo --pattern $names[0] --pattern $names[1] --dir $stage
        if($LASTEXITCODE){throw 'Could not download Meridian Logic. No cached fallback was used.'}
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
