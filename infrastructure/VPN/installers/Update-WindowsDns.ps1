param([string]$ResultPath)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $PSCommandPath + '"'))
    if ($ResultPath) { $arguments += @('-ResultPath', ('"' + $ResultPath + '"')) }
    $process = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList $arguments
    exit $process.ExitCode
}
try {
    . (Join-Path $PSScriptRoot 'Windows-SplitDns.ps1')
    $config = Join-Path $env:ProgramData 'RoommateVPN\rfvpn.conf'
    $result = Set-RoommateVpnSplitDns -ConfigPath $config
    & (Join-Path $PSScriptRoot 'Setup-DeveloperHttps.ps1')
    . (Join-Path $PSScriptRoot 'Sync-DeveloperPanel.ps1')
    $panel = Sync-RoommateDeveloperPanel
    $ca = Join-Path $PSScriptRoot 'ca.crt'
    if (-not (Test-Path -LiteralPath $ca)) { throw 'The update is missing ca.crt. Extract the current VPN installer ZIP and run its update script.' }
    & (Join-Path $PSScriptRoot 'Trust-AdminCertificate.ps1') -CertificatePath $ca
    $result.localPanel = $panel
    $result.status = 'passed'
    if ($ResultPath) { [IO.File]::WriteAllText($ResultPath, ($result | ConvertTo-Json)) }
    Write-Host 'Split DNS configured. Only roommatefinder.staging, db.staging, and their subdomains use VPN DNS.'
} catch {
    if ($ResultPath) { [IO.File]::WriteAllText($ResultPath, (@{status='failed';error=$_.Exception.Message} | ConvertTo-Json)) }
    Write-Error $_.Exception.Message
    exit 1
}
