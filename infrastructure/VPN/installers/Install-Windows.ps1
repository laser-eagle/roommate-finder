param([switch]$NonInteractive)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $PSCommandPath + '"'))
    if ($NonInteractive) { $arguments += '-NonInteractive' }
    $windowStyle = if ($NonInteractive) { 'Hidden' } else { 'Normal' }
    $process = Start-Process powershell.exe -Verb RunAs -WindowStyle $windowStyle -Wait -PassThru -ArgumentList $arguments
    exit $process.ExitCode
}

function Protect-Directory([string]$Path) {
    New-Item -ItemType Directory -Force -Path $Path | Out-Null
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($sid in @('S-1-5-18', 'S-1-5-32-544')) {
        $rule = [Security.AccessControl.FileSystemAccessRule]::new(
            [Security.Principal.SecurityIdentifier]::new($sid), 'FullControl',
            'ContainerInherit,ObjectInherit', 'None', 'Allow')
        $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $Path -AclObject $acl
}

try {
    $bundle = $PSScriptRoot
    . (Join-Path $bundle 'Windows-SplitDns.ps1')
    $bootstrap = Get-Content -Raw -LiteralPath (Join-Path $bundle 'bootstrap.json') | ConvertFrom-Json
    $nativeArch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    $arch = switch ($nativeArch) { 'AMD64' { 'amd64' } 'ARM64' { 'arm64' } default { throw 'Windows x64 or ARM64 is required.' } }
    $msi = Join-Path $bundle "wireguard-$arch.msi"
    $signature = Get-AuthenticodeSignature -LiteralPath $msi
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'WireGuard') {
        throw 'The WireGuard installer signature is invalid.'
    }
    $expectedHash = $bootstrap.windows_msi_sha256.$arch
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $msi).Hash.ToLowerInvariant() -ne $expectedHash) {
        throw 'The WireGuard installer checksum is invalid.'
    }
    $install = Start-Process msiexec.exe -WindowStyle Hidden -ArgumentList @('/i', ('"' + $msi + '"'), '/qn', '/norestart', 'DO_NOT_LAUNCH=1') -Wait -PassThru
    if ($install.ExitCode -notin @(0, 3010)) { throw "WireGuard installation failed: $($install.ExitCode)" }
    $programs = if ($env:ProgramW6432) { $env:ProgramW6432 } else { $env:ProgramFiles }
    $wg = Join-Path $programs 'WireGuard\wg.exe'
    $wireguard = Join-Path $programs 'WireGuard\wireguard.exe'
    $state = Join-Path $env:ProgramData 'RoommateVPN'
    Protect-Directory $state
    $config = Join-Path $state 'rfvpn.conf'
    $keyfile = Join-Path $state 'rfvpn.private'
    if (-not (Test-Path -LiteralPath $config)) {
        if (-not (Test-Path -LiteralPath $keyfile)) {
            $private = & $wg genkey
            if ($LASTEXITCODE -ne 0) { throw 'Key generation failed.' }
            [IO.File]::WriteAllText($keyfile, $private.Trim() + "`n")
        }
        $private = (Get-Content -Raw -LiteralPath $keyfile).Trim()
        $public = $private | & $wg pubkey
        if ($LASTEXITCODE -ne 0) { throw 'Public key generation failed.' }
        $tokenPath = Join-Path $bundle 'enrollment.token'
        if (Test-Path -LiteralPath $tokenPath) {
            $token = (Get-Content -Raw -LiteralPath $tokenPath).Trim()
        } else {
            if ($NonInteractive) { throw 'A personalized bundle is required for unattended installation.' }
            $email = (Read-Host 'Your developer email address').Trim()
            $emailRequest = Join-Path $state 'email-request.json'
            $emailResponse = Join-Path $state 'email-response.json'
            [IO.File]::WriteAllText($emailRequest, (@{email=$email} | ConvertTo-Json -Compress))
            $requestUrl = $bootstrap.enrollment_url -replace '/enroll$', '/request-token'
            & curl.exe --silent --show-error --fail --noproxy '*' --proto '=https' --ssl-revoke-best-effort `
                --connect-timeout 10 --max-time 25 --cacert (Join-Path $bundle 'ca.crt') `
                --header 'Content-Type: application/json' --data-binary "@$emailRequest" --output $emailResponse $requestUrl
            if ($LASTEXITCODE -ne 0) { throw 'The email request failed. Check the address and retry setup.' }
            $emailResult = Get-Content -Raw -LiteralPath $emailResponse | ConvertFrom-Json
            Write-Host $emailResult.message
            Write-Host 'Check your email. You can close setup and retry later if administrator approval is needed.'
            Remove-Item -LiteralPath $emailRequest, $emailResponse
            $secret = Read-Host 'Token from your email' -AsSecureString
            $token = [Net.NetworkCredential]::new('', $secret).Password.Trim()
        }
        if ($token -notmatch '^[A-Za-z0-9_-]{43}$') { throw 'Invalid enrollment token.' }
        $requestPath = Join-Path $state 'request.json'
        $responsePath = Join-Path $state 'response.json'
        [IO.File]::WriteAllText($requestPath, (@{public_key=$public.Trim()} | ConvertTo-Json -Compress))
        # Token goes through stdin, never a process argument. The CA is scoped to this request.
        $curlConfig = 'header = "Authorization: Bearer ' + $token + '"'
        # Our private CA has no CRL endpoint. Keep chain/name checks and use best-effort revocation checks.
        $curlConfig | & curl.exe --config - --silent --show-error --fail --noproxy '*' --proto '=https' --ssl-revoke-best-effort `
            --connect-timeout 10 --max-time 55 --cacert (Join-Path $bundle 'ca.crt') `
            --header 'Content-Type: application/json' --data-binary "@$requestPath" `
            --output $responsePath $bootstrap.enrollment_url
        if ($LASTEXITCODE -ne 0) { throw 'Enrollment failed. Retry this installer or request a new invitation.' }
        $response = Get-Content -Raw -LiteralPath $responsePath | ConvertFrom-Json
        if ($response.address -notmatch '^10\.77\.0\.([2-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-4])/32$' -or
            $response.allowed_ips -ne $bootstrap.allowed_ips -or $response.endpoint -ne $bootstrap.endpoint -or
            $response.server_public_key -ne $bootstrap.server_public_key) { throw 'Unexpected server configuration.' }
        $content = @"
[Interface]
PrivateKey = $private
Address = $($response.address)
MTU = 1380

[Peer]
PublicKey = $($response.server_public_key)
Endpoint = $($response.endpoint)
AllowedIPs = $($response.allowed_ips)
PersistentKeepalive = 25
"@
        [IO.File]::WriteAllText($config, $content + "`n")
        Remove-Item -LiteralPath $keyfile, $requestPath, $responsePath
        [IO.File]::WriteAllText((Join-Path $state 'device.json'), (@{device_id=$response.device_id} | ConvertTo-Json))
        $private = $token = $content = $null
    }
    # Updating an existing installation preserves its private key and device identity.
    $dnsResult = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel {
        $service = Get-Service -Name 'WireGuardTunnel$rfvpn' -ErrorAction SilentlyContinue
        if (-not $service) {
            $tunnelInstall = Start-Process -FilePath $wireguard -WindowStyle Hidden -Wait -PassThru `
                -ArgumentList @('/installtunnelservice', ('"' + $config + '"'))
            if ($tunnelInstall.ExitCode -ne 0) { throw 'Tunnel service installation failed.' }
            $deadline = [DateTime]::UtcNow.AddSeconds(15)
            do {
                $service = Get-Service -Name 'WireGuardTunnel$rfvpn' -ErrorAction SilentlyContinue
                if (-not $service) { Start-Sleep -Milliseconds 250 }
            } while (-not $service -and [DateTime]::UtcNow -lt $deadline)
            if (-not $service) { throw 'The tunnel service did not register within 15 seconds.' }
        }
        Set-Service -Name 'WireGuardTunnel$rfvpn' -StartupType Automatic
        Restart-Service -Name 'WireGuardTunnel$rfvpn'
        (Get-Service -Name 'WireGuardTunnel$rfvpn').WaitForStatus('Running', [TimeSpan]::FromSeconds(20))
    }
    & (Join-Path $PSScriptRoot 'Setup-DeveloperHttps.ps1')
    . (Join-Path $PSScriptRoot 'Sync-DeveloperPanel.ps1')
    $panel = Sync-RoommateDeveloperPanel
    & (Join-Path $PSScriptRoot 'Trust-AdminCertificate.ps1') -CertificatePath (Join-Path $PSScriptRoot 'ca.crt')
    Write-Host 'VPN installed. Approved services use 10.77.0.1. It starts automatically.'
    Write-Host 'Only roommatefinder.staging, db.staging, and their subdomains use VPN DNS. Other domains use your existing DNS.'
    Write-Host 'Connect to an approved service to verify connectivity.'
    if (-not $NonInteractive) { Read-Host 'Press Enter to close' | Out-Null }
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'install-result.json'), '{"status":"installed"}')
} catch {
    Write-Host ('Setup stopped: ' + $_.Exception.Message) -ForegroundColor Red
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'install-result.json'), (@{status='failed';error=$_.Exception.Message} | ConvertTo-Json))
    if (-not $NonInteractive) { Read-Host 'Press Enter to close' | Out-Null }
    exit 1
}
