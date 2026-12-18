param([Parameter(Mandatory)][string]$Control,[Parameter(Mandatory)][string]$Compiler,
      [Parameter(Mandatory)][string]$OutputPath,[int]$Rounds=7)
$ErrorActionPreference='Stop'
$dir=(New-Item -ItemType Directory -Path $OutputPath).FullName
foreach($key in @('21','22')) {
  $file=if($key -eq '21'){ Join-Path $Control 'src/Hud.cs' }else{ Join-Path $PSScriptRoot '../src/Hud.cs' }
  $mode=if($key -eq '21'){'/define:CONTROL'}else{'/define:LAYERS'}
  & $Compiler /nologo /target:exe /platform:x64 /deterministic /optimize+ $mode "/out:$dir/hud$key.exe" /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll $file "$PSScriptRoot/HudPerf.cs"
  if($LASTEXITCODE){throw 'HUD performance compilation failed'}
}
'round,version,count,change_every,pixels,wall_ms,cpu_ms'|Set-Content "$dir/hud.csv" -Encoding ascii
for($i=1;$i -le $Rounds;$i++){
  $order=if($i%2){'21','22'}else{'22','21'}
  foreach($key in $order){
    & "$dir/hud$key.exe" $i | Add-Content "$dir/hud.csv" -Encoding ascii
    if($LASTEXITCODE){throw 'HUD performance test failed'}
  }
}
Get-Content "$dir/hud.csv" -Tail 6