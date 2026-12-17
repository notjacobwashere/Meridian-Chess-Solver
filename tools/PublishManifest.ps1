# Create and sign a Meridian update descriptor. The publishing key is never part of a build.
[CmdletBinding(DefaultParameterSetName='Sign')]
param(
  [Parameter(Mandatory,ParameterSetName='Initialize')][switch]$Initialize,
  [Parameter(Mandatory,ParameterSetName='Sign')][ValidateSet('Meridian-Chess-Solver','Meridian-Logic')][string]$Product,
  [Parameter(Mandatory,ParameterSetName='Sign')][string]$Directory,
  [Parameter(Mandatory,ParameterSetName='Sign')][ValidatePattern('^v[0-9]{1,4}\.[0-9]{1,4}(\.[0-9]{1,4})?$')][string]$Tag,
  [string]$KeyFile=(Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'MeridianPublisher\release-key.dpapi')
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$utf8=New-Object System.Text.UTF8Encoding($false)
$public=Join-Path $PSScriptRoot '..\src\Publisher.xml'
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$csp=New-Object System.Security.Cryptography.CspParameters
$csp.ProviderType=24
$csp.Flags=[Security.Cryptography.CspProviderFlags]::CreateEphemeralKey
$rsa=New-Object System.Security.Cryptography.RSACryptoServiceProvider(3072, $csp)
$rsa.PersistKeyInCsp=$false
try {
    if ($Initialize) {
        if ((Test-Path -LiteralPath $KeyFile) -or (Test-Path -LiteralPath $public)) {
            throw 'Publisher key already exists. Never overwrite it when signing an update.'
        }
        $null=New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($KeyFile))
        $raw=$rsa.ExportCspBlob($true)
        try { $encrypted=[Security.Cryptography.ProtectedData]::Protect($raw,$null,$scope) }
        finally { [Array]::Clear($raw,0,$raw.Length) }
        $stream=[IO.File]::Open($KeyFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
        try { $stream.Write($encrypted,0,$encrypted.Length) } finally { $stream.Dispose() }
        [IO.File]::WriteAllText($public,$rsa.ToXmlString($false),$utf8)
        Write-Output 'Publisher initialized. Only the public key belongs in the source tree.'
        return
    }
    $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($KeyFile),$null,$scope)
    try { $rsa.ImportCspBlob($raw) }
    finally { [Array]::Clear($raw,0,$raw.Length) }
    if ($rsa.ToXmlString($false) -cne [IO.File]::ReadAllText($public).Trim()) {throw 'Incorrect publisher key.'}
    $Directory=(Resolve-Path -LiteralPath $Directory).Path
    if ($Product -eq 'Meridian-Chess-Solver') {
        $file=Get-Item -LiteralPath (Join-Path $Directory "$Product.exe")
        $version=[version]$file.VersionInfo.FileVersion
        if ("v$($version.ToString($Tag.Substring(1).Split('.').Count))" -cne $Tag) { throw 'App version does not match release tag.' }
    } else {
    $file=Get-Item -LiteralPath (Join-Path $Directory "$Product-windows-x64.zip")
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip=[IO.Compression.ZipFile]::OpenRead($file.FullName)
    try {
        $reader=New-Object IO.StreamReader($zip.GetEntry('VERSION').Open())
        try { $version=$reader.ReadToEnd().Trim() } finally { $reader.Dispose() }
        if ("v$version" -cne $Tag) {throw 'Archive version does not match release tag.'}
        if (!$zip.GetEntry('PRODUCT') -or !$zip.GetEntry('SHA256SUMS.txt')){throw 'Missing product or inventory'}
        $reader=New-Object IO.StreamReader($zip.GetEntry('PRODUCT').Open())
        try { if ($reader.ReadToEnd().Trim() -cne $Product){throw 'Wrong archive product'} } finally { $reader.Dispose() }
    } finally { $zip.Dispose() }
    }
    $digest=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $manifest=[ordered]@{product=$Product; tag=$Tag; protocol=1; asset=$file.Name; size=$file.Length; sha256=$digest}
    $bytes=$utf8.GetBytes((@('Meridian release 1',$Product,$Tag,'1',$file.Name,[string]$file.Length,$digest,'') -join [char]10))
    $signature=$rsa.SignData($bytes,'SHA256')
    if (!$rsa.VerifyData($bytes,'SHA256',$signature)) {throw 'Signature did not verify.'}
    $manifest.signature=[Convert]::ToBase64String($signature)
    [IO.File]::WriteAllText((Join-Path $Directory "$Product.json"),($manifest | ConvertTo-Json -Compress)+[char]10,$utf8)
    Write-Output "Signed $Product $Tag $digest"
} finally { $rsa.Dispose() }
