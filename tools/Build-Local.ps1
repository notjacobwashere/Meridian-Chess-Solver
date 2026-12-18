# Publisher-only, entirely local. Build from the current Logic source on each run.
[CmdletBinding()]
param(
    [string]$LogicRoot=(Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'Meridian-Logic'),
    [string]$Cache=(Join-Path (Split-Path $PSScriptRoot -Parent) '.cache')
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$LogicRoot=(Resolve-Path -LiteralPath $LogicRoot).Path
$version=(Get-Content -LiteralPath (Join-Path $LogicRoot VERSION) -Raw).Trim()
if ($version -cne (Get-Content -LiteralPath (Join-Path $root LOGIC_VERSION) -Raw).Trim()) {
    throw 'Review the local Logic changes and set LOGIC_VERSION to the intended release before building.'
}
if (!(Test-Path -LiteralPath "$LogicRoot\runtime\python.exe")) {
    throw 'Prepare dependencies by running build.ps1 inside Meridian-Logic first.'
}
if (Test-Path -LiteralPath "$LogicRoot/tools/native.ps1") { & "$LogicRoot/tools/native.ps1" }
& "$LogicRoot\runtime\python.exe" -B "$LogicRoot\tools\release.py"
if ($LASTEXITCODE) {throw 'Building the local Logic package failed.'}
& "$PSScriptRoot\PublishManifest.ps1" -Product Meridian-Logic -Directory "$LogicRoot\dist" -Tag "v$version"
& "$root\build.ps1" -Cache $Cache -LogicDirectory "$LogicRoot\dist"
$solver=(Get-Content -LiteralPath (Join-Path $root VERSION) -Raw).Trim()
& "$PSScriptRoot\PublishManifest.ps1" -Product Meridian-Chess-Solver -Directory "$root\dist" -Tag "v$solver"

