# Alternate two initialization orders in exactly the same desktop binary.
# With -BaselineHost, alternate two desktop builds using normal startup for both.
# Use a verified host inside M-...\files, never the standalone launcher.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$HostExe,
    [Parameter(Mandatory)][string]$Results,
    [ValidateRange(1,32)][int]$Pairs=6,
    [string]$BaselineHost
)
$ErrorActionPreference='Stop'
$HostExe=(Resolve-Path -LiteralPath $HostExe).Path
$folder=Split-Path $HostExe -Parent
if(!(Test-Path -LiteralPath "$folder\logic\VERSION") -or !(Test-Path -LiteralPath "$folder\ui\index.html")){
    throw 'Select the installed desktop host inside the versioned files directory.'
}
$comparison='sequential'
if($BaselineHost){
    $BaselineHost=(Resolve-Path -LiteralPath $BaselineHost).Path
    $previous=Split-Path $BaselineHost -Parent
    if($BaselineHost -eq $HostExe -or !(Test-Path -LiteralPath "$previous\logic\VERSION") -or !(Test-Path -LiteralPath "$previous\ui\index.html")){
        throw 'Choose a different complete baseline host.'
    }
    $comparison='baseline'
}
if(Test-Path -LiteralPath $Results){throw 'Use a new directory for the benchmark profiles.'}
$Results=(New-Item -ItemType Directory -Path $Results).FullName
$data=for($i=0;$i -lt $Pairs;$i++){
    $orders=if($i%2){'startup',$comparison}else{$comparison,'startup'}
    foreach ($order in $orders){
        $work=(New-Item -ItemType Directory -Path (Join-Path $Results "$i-$order")).FullName
        $binary=if($order -eq 'baseline'){$BaselineHost}else{$HostExe}
        $directory=Split-Path $binary -Parent
        $argument=if($order -eq 'sequential'){'--measure-sequential'}else{'--measure-startup'}
        $p=Start-Process -FilePath $binary -WorkingDirectory $work -ArgumentList $argument -WindowStyle Hidden -PassThru -Wait
        if($p.ExitCode -ne 0){throw "Native test failed. See $work\verify-profile"}
        $row=Get-Content -LiteralPath "$work\verify-profile\startup.json" -Raw | ConvertFrom-Json
        if ($row.serial -ne ($order -eq 'sequential') -or $row.completeMs -lt $row.firstMs) {
            throw 'Inconsistent startup result.'
        }
        $result=[ordered]@{pair=$i; mode=$order; board_ms=$row.boardMs; first_result_ms=$row.firstMs; complete_ms=$row.completeMs}
        if($BaselineHost){
            $result['solver']=(Get-Content -LiteralPath "$directory\VERSION" -Raw).Trim()
            $result['logic']=(Get-Content -LiteralPath "$directory\logic\VERSION" -Raw).Trim()
        }
        [pscustomobject]$result
    }
}
$data | Export-Csv -NoTypeInformation -LiteralPath "$Results\startup.csv" -Encoding utf8
$data | Format-Table

