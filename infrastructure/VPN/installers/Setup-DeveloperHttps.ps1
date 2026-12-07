using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates

# Shared by VPN installation, VPN updates, and local panel startup.
[CmdletBinding()]
param([switch]$HostsOnly)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$hostname = 'admin.roommatefinder.local'
$webNames = @($hostname, 'roommatefinder.local', 'docs.roommatefinder.local', 'adminer.db.local', 'mongo-express.db.local', 'neo4j-browser.db.local')
$localNames = @($webNames) + @('postgres.db.local', 'mongo.db.local', 'neo4j.db.local')
$hostsPath = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
$original = [IO.File]::ReadAllText($hostsPath)
if ($original.Contains([char]0)) { throw 'Unsupported hosts-file encoding.' }
$missingNames = @()
foreach ($localName in $localNames) {
    $addresses = @($original -split '\r?\n' | ForEach-Object {
        $fields = (($_ -split '#', 2)[0].Trim() -split '\s+')
        if ($fields.Length -gt 1 -and $fields[1..($fields.Length - 1)] -contains $localName) { $fields[0] }
    })
    if (@($addresses | Where-Object { $_ -ne '127.0.0.1' }).Count) {
        throw "$localName has a conflicting hosts-file entry. Change it to 127.0.0.1."
    }
    if (-not $addresses.Count) { $missingNames += $localName }
}
if ($missingNames.Count) {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        $process = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList @(
            '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $PSCommandPath + '"'), '-HostsOnly')
        if ($process.ExitCode -ne 0) { throw 'Developer hostname setup failed.' }
    } else {
        [IO.File]::Copy($hostsPath, ($hostsPath + '.roommate-finder-' + [Guid]::NewGuid().ToString('N') + '.bak'))
        if ([IO.File]::ReadAllText($hostsPath) -ne $original) { throw 'Hosts file changed. Retry setup.' }
        $entries = ($missingNames | ForEach-Object { "127.0.0.1 $_ # Roommate Finder local services" }) -join "`r`n"
        [IO.File]::AppendAllText($hostsPath, "`r`n$entries`r`n")
        & ipconfig.exe /flushdns | Out-Null
    }
}
if ($HostsOnly) { return }

$directory = Join-Path $env:LOCALAPPDATA 'RoommateFinder\developer-tls'
[IO.Directory]::CreateDirectory($directory) | Out-Null
# The exported private key is available only to its owner, SYSTEM and administrators.
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')) {
    $identity = [Security.Principal.SecurityIdentifier]::new($sid)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        $identity, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))
}
[IO.Directory]::SetAccessControl($directory, $acl)
$pfxPath = Join-Path $directory 'server.pfx'
$pemPath = Join-Path $directory 'certificate.pem'
$issuerName = 'CN=Roommate Finder Local Development CA'
$siteName = 'CN=roommatefinder.local'

function New-DeveloperCertificateBundle {
    # A fresh issuer signs exactly one server certificate. Only the website key is exported.
    $issuerKey = [RSACng]::new(3072)
    $siteKey = [RSACng]::new(2048)
    $authority = $leaf = $server = $null
    try {
        $start = [DateTimeOffset]::UtcNow.AddMinutes(-5)
        $end = $start.AddDays(365)
        $issuerRequest = [CertificateRequest]::new($issuerName, $issuerKey, [HashAlgorithmName]::SHA256, [RSASignaturePadding]::Pkcs1)
        $issuerRequest.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true, $true, 0, $true))
        $issuerRequest.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]::KeyCertSign, $true))
        $identifier = [X509SubjectKeyIdentifierExtension]::new($issuerRequest.PublicKey, $false)
        $issuerRequest.CertificateExtensions.Add($identifier)
        $serverAuth = [OidCollection]::new()
        [void]$serverAuth.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
        $issuerRequest.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($serverAuth, $false))
        $authority = $issuerRequest.CreateSelfSigned($start, $end.AddDays(1))

        $request = [CertificateRequest]::new($siteName, $siteKey, [HashAlgorithmName]::SHA256, [RSASignaturePadding]::Pkcs1)
        $request.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false, $false, 0, $true))
        $request.CertificateExtensions.Add([X509KeyUsageExtension]::new(
            [X509KeyUsageFlags]'DigitalSignature, KeyEncipherment', $true))
        $request.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($serverAuth, $false))
        # AuthorityKeyIdentifier wraps the issuer's 20-byte SHA-1 subject key identifier.
        [byte[]]$keyId = @(0x30, 0x16, 0x80, 0x14) + $identifier.RawData[2..21]
        $request.CertificateExtensions.Add([X509Extension]::new('2.5.29.35', $keyId, $false))
        $names = [SubjectAlternativeNameBuilder]::new()
        foreach ($name in $webNames) { $names.AddDnsName($name) }
        $names.AddIpAddress([Net.IPAddress]::Loopback)
        $request.CertificateExtensions.Add($names.Build())
        $leaf = $request.Create($authority, $start, $end, [guid]::NewGuid().ToByteArray())
        $server = [RSACertificateExtensions]::CopyWithPrivateKey($leaf, $siteKey)
        $publicIssuer = [X509Certificate2]::new($authority.RawData)
        return @{ Pfx = $server.Export([X509ContentType]::Pfx, ''); Issuer = $publicIssuer }
    } finally {
        foreach ($cert in @($server, $leaf, $authority)) { if ($cert) { $cert.Dispose() } }
        $siteKey.Dispose()
        $issuerKey.Dispose()
    }
}

function Test-DeveloperCertificate($leaf, $issuer) {
    if (-not $issuer -or $leaf.Issuer -ne $issuerName -or $leaf.NotAfter -lt (Get-Date).AddDays(30)) { return $false }
    $san = $leaf.Extensions['2.5.29.17']
    if (-not $san) { return $false }
    $hex = [BitConverter]::ToString($san.RawData).Replace('-', '')
    foreach ($name in $webNames) {
        $entry = ('82{0:X2}' -f $name.Length) + [BitConverter]::ToString([Text.Encoding]::ASCII.GetBytes($name)).Replace('-', '')
        if (-not $hex.Contains($entry)) { return $false }
    }
    if (-not $hex.Contains('87047F000001')) { return $false }
    $chain = [X509Chain]::new()
    try {
        $chain.ChainPolicy.RevocationMode = [X509RevocationMode]::NoCheck
        [void]$chain.ChainPolicy.ApplicationPolicy.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
        return ($chain.Build($leaf) -and $chain.ChainElements.Count -eq 2 -and
                $chain.ChainElements[1].Certificate.Thumbprint -eq $issuer.Thumbprint)
    } finally { $chain.Dispose() }
}

# Serialize VPN setup and panel startup for this user's certificate files and trust store.
$lock = [IO.File]::Open((Join-Path $directory 'setup.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
$store = [X509Store]::new('Root', 'CurrentUser')
$existing = [X509Certificate2Collection]::new()
$issuer = $null
try {
    $store.Open([OpenFlags]::ReadWrite)
    $oldTrust = $null
    $reuse = $false
    if (Test-Path -LiteralPath $pfxPath) {
        $existing.Import($pfxPath, '', [X509KeyStorageFlags]'EphemeralKeySet, Exportable')
        $leaf = @($existing | Where-Object HasPrivateKey)
        if ($leaf.Count -ne 1 -or $leaf[0].Subject -notin @($siteName, "CN=$hostname")) {
            throw 'The saved developer certificate is invalid. Restore the developer TLS files.'
        }
        $leaf = $leaf[0]
        if ($leaf.Issuer -eq $issuerName -and (Test-Path -LiteralPath $pemPath)) {
            $candidate = [X509Certificate2]::new($pemPath)
            if ($candidate.Subject -eq $issuerName -and $candidate.Issuer -eq $issuerName) {
                $issuer = $candidate
                $oldTrust = $issuer
            }
        } elseif ($leaf.Subject -eq $leaf.Issuer) {
            $oldTrust = $leaf
        }
        $reuse = Test-DeveloperCertificate $leaf $issuer
        if ($reuse -and $existing.Count -gt 1) {
            # The HTTPS listener expects the first certificate to match the server key.
            [IO.File]::WriteAllBytes(($pfxPath + '.new'), $leaf.Export([X509ContentType]::Pfx, ''))
            Move-Item -LiteralPath ($pfxPath + '.new') -Destination $pfxPath -Force
        }
    }
    if (-not $reuse) {
        $new = New-DeveloperCertificateBundle
        $issuer = $new.Issuer
        [IO.File]::WriteAllBytes(($pfxPath + '.new'), $new.Pfx)
        # Trust only an issuer generated in this process. A removed trust anchor triggers rotation.
        $store.Add($issuer)
        try { Move-Item -LiteralPath ($pfxPath + '.new') -Destination $pfxPath -Force }
        catch { $store.Remove($issuer); throw }
    }
    $pem = "-----BEGIN CERTIFICATE-----`n" + [Convert]::ToBase64String(
        $issuer.RawData, [Base64FormattingOptions]::InsertLineBreaks) + "`n-----END CERTIFICATE-----`n"
    [IO.File]::WriteAllText($pemPath, $pem, [Text.Encoding]::ASCII)
    if ($oldTrust -and $oldTrust.Thumbprint -ne $issuer.Thumbprint) {
        foreach ($old in @($store.Certificates | Where-Object Thumbprint -eq $oldTrust.Thumbprint)) { $store.Remove($old) }
    }
} finally {
    foreach ($cert in $existing) { $cert.Dispose() }
    if ($issuer) { $issuer.Dispose() }
    $store.Close()
    $lock.Dispose()
}
Write-Host 'Developer HTTPS configured: https://admin.roommatefinder.local/'
Write-Host 'Adminer HTTPS configured: https://adminer.db.local/'
Write-Host 'mongo-express HTTPS configured: https://mongo-express.db.local/'
