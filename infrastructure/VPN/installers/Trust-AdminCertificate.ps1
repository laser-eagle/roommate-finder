# Trust the existing Roommate Finder private CA for the current Windows user.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$CertificatePath
)
$ErrorActionPreference = 'Stop'
$expected = '48B07912C4998E83974BED9E6ADE4A6582BC7E483A6AAA5F23B988602A7DC941'
$certificate = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new(
    (Resolve-Path -LiteralPath $CertificatePath).Path)
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
    $actual = [BitConverter]::ToString($sha.ComputeHash($certificate.RawData)).Replace('-', '')
} finally {
    $sha.Dispose()
}
if ($actual -ne $expected) {
    throw 'The certificate does not match the verified Roommate Finder CA.'
}
if ($certificate.NotAfter -le (Get-Date) -or $certificate.NotBefore -gt (Get-Date)) {
    throw 'The CA certificate is outside its validity period.'
}
$store = [System.Security.Cryptography.X509Certificates.X509Store]::new('Root', 'CurrentUser')
try {
    $store.Open([System.Security.Cryptography.X509Certificates.OpenFlags]::ReadWrite)
    if (-not ($store.Certificates | Where-Object Thumbprint -eq $certificate.Thumbprint)) {
        $store.Add($certificate)
    }
} finally {
    $store.Close()
}
Write-Output 'The Roommate Finder CA is trusted for the current Windows user.'
