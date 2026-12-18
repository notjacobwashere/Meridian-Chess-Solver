# Alternate two initialization orders in exactly the same desktop binary.
# Use the installed host inside M-...\files, never the standalone launcher.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$HostExe,
    [Parameter(Mandatory)][string]$Results,
    [ValidateRange(1,32)][int]$Pairs=6
)
$ErrorActionPreference='Stop'
$HostExe=(Resolve-Path -LiteralPath $HostExe).Path
$folder=Split-Path $HostExe -Parent
if(!(Test-Path -LiteralPath "$folder\logic\VERSION") -or !(Test-Path -LiteralPath "$folder\ui\index.html")){
    throw 'Select the installed desktop host inside the versioned files directory.'
}
if(Test-Path -LiteralPath $Results){throw 'Use a new directory for the benchmark profiles.'}
$Results=(New-Item -ItemType Directory -Path $Results).FullName
$data=for($i=0;$i -lt $Pairs;$i++){
    $orders=if($i%2){'startup','sequential'}else{'sequential','startup'}
    foreach ($order in $orders){
        $work=(New-Item -ItemType Directory -Path (Join-Path $Results "$i-$order")).FullName
        $p=Start-Process -FilePath $HostExe -WorkingDirectory $work -ArgumentList "--measure-$order" -WindowStyle Hidden -PassThru -Wait
        if($p.ExitCode -ne 0){throw "Native test failed. See $work\verify-profile"}
        $row=Get-Content -LiteralPath "$work\verify-profile\startup.json" -Raw | ConvertFrom-Json
        if ($row.serial -ne ($order -eq 'sequential') -or $row.completeMs -lt $row.firstMs) {
            throw 'Inconsistent startup result.'
        }
        [pscustomobject]@{pair=$i; mode=$order; board_ms=$row.boardMs; first_result_ms=$row.firstMs; complete_ms=$row.completeMs}
    }
}
$data | Export-Csv -NoTypeInformation -LiteralPath "$Results\startup.csv" -Encoding utf8
$data | Format-Table

