# Run with Windows PowerShell. All network/service commands are isolated test doubles.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot '..\installers\Windows-SplitDns.ps1')

function Assert-True($Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}
function Get-DnsClientNrptRule { [CmdletBinding()]param() $script:rules }
function Add-DnsClientNrptRule {
    [CmdletBinding()]param($Namespace, $NameServers, $DisplayName, $Comment, [switch]$PassThru)
    $rule = [pscustomobject]@{Name="created-$script:adds";Namespace=@($Namespace);NameServers=@($NameServers);DisplayName=$DisplayName;Comment=$Comment}
    $script:rules += $rule
    $script:adds++
    $rule
}
function Remove-DnsClientNrptRule {
    [CmdletBinding()]param($Name, [switch]$Force)
    $script:rules = @($script:rules | Where-Object Name -ne $Name)
}
function Get-DnsClientNrptPolicy {
    [CmdletBinding()]param([switch]$Effective)
    if ($script:policyFailure) { return }
    $script:rules
}
function Get-DnsClientServerAddress {
    [CmdletBinding()]param($InterfaceAlias, $AddressFamily)
    Assert-True ($InterfaceAlias -eq 'rfvpn') 'Physical adapter DNS must not be read or changed.'
    [pscustomobject]@{ServerAddresses=@($script:adapterDns)}
}
function Set-DnsClientServerAddress {
    [CmdletBinding()]param($InterfaceAlias, [switch]$ResetServerAddresses)
    Assert-True ($InterfaceAlias -eq 'rfvpn' -and $ResetServerAddresses) 'Only the VPN DNS override can be reset.'
    $script:adapterDns = @()
}
function Clear-DnsClientCache { [CmdletBinding()]param() }
function Get-NetRoute {
    [CmdletBinding()]param($InterfaceAlias, $AddressFamily)
    foreach ($route in $script:routes) { [pscustomobject]@{DestinationPrefix=$route} }
}
function Get-Service { [CmdletBinding()]param($Name) [pscustomobject]@{Name=$Name} }
function Restart-Service { [CmdletBinding()]param($Name) $script:restarts++ }
function Resolve-DnsName { throw 'Configuration must not depend on a live VPN DNS server.' }

$temporary = Join-Path ([IO.Path]::GetTempPath()) ('vpn-dns-test-' + [guid]::NewGuid())
[void][IO.Directory]::CreateDirectory($temporary)
$config = Join-Path $temporary 'rfvpn.conf'
$baseConfig = "[Interface]`r`nPrivateKey = test-key`r`nAddress = 10.77.0.5/32`r`nMTU = 1380`r`n`r`n[Peer]`r`nPublicKey = server-key`r`nEndpoint = 192.0.2.1:51820`r`nAllowedIPs = 10.77.0.1/32`r`n"
function Reset-Scenario([string]$Content = $baseConfig) {
    $script:rules = @([pscustomobject]@{Name='unrelated';Namespace=@('.example.test');NameServers=@('192.0.2.53')})
    $script:adds = 0
    $script:restarts = 0
    $script:policyFailure = $false
    $script:adapterDns = @()
    $script:routes = @('10.77.0.1/32','10.77.0.5/32')
    [IO.File]::WriteAllText($config, $Content)
}
function Assert-Fails([scriptblock]$Action, [string]$Pattern) {
    $message = ''
    try { & $Action | Out-Null } catch { $message = $_.Exception.Message }
    Assert-True ($message -like $Pattern) "Expected failure matching '$Pattern', received '$message'."
}
$start = { $script:restarts++ }
try {
    Reset-Scenario
    $result = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ($result.namespaces.Count -eq 4 -and $script:adds -eq 1) 'Fresh setup must cover both zones and their subdomains.'
    Assert-True ([IO.File]::ReadAllText($config) -ceq $baseConfig) 'Fresh setup changed the device identity or routes.'
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ($script:adds -eq 1 -and $script:rules.Count -eq 2) 'Reinstallation duplicated rules or removed unrelated rules.'
    Write-Output 'PASS fresh installation and repeat installation'

    $legacy = $baseConfig.Replace("MTU = 1380", " DNS = 10.77.0.1`r`nMTU = 1380")
    Reset-Scenario $legacy
    $script:adapterDns = @('10.77.0.1')
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ([IO.File]::ReadAllText($config) -ceq $baseConfig) 'Legacy migration must remove only DNS.'
    Assert-True ($script:adapterDns.Count -eq 0) 'Legacy adapter DNS was not cleared.'
    Write-Output 'PASS legacy DNS migration'

    Reset-Scenario
    $script:rules += [pscustomobject]@{Name='old-installer';Namespace=@('roommatefinder.int','.roommatefinder.int');NameServers=@('10.77.0.1');DisplayName='Roommate Finder VPN domains';Comment='Legacy VPN DNS'}
    $script:rules += [pscustomobject]@{Name='manual-legacy';Namespace=@('.roommatefinder.int');NameServers=@('192.0.2.53');DisplayName='Manual';Comment='User rule'}
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True (-not ($script:rules.Name -contains 'old-installer')) 'The old installer rule was not retired.'
    Assert-True ($script:rules.Name -contains 'manual-legacy') 'A manual legacy rule was removed.'
    Assert-True ($script:rules.Namespace -contains '.roommatefinder.staging') 'Staging DNS was not configured.'
    Write-Output 'PASS staging namespace migration preserves manual rules'

    Reset-Scenario
    $script:rules += [pscustomobject]@{Name='old-installer';Namespace=@('roommatefinder.int','.roommatefinder.int');NameServers=@('10.77.0.1');DisplayName='Roommate Finder VPN domains';Comment='Legacy VPN DNS'}
    $script:policyFailure = $true
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start } '*No effective DNS policy*'
    Assert-True ($script:rules.Name -contains 'old-installer') 'A failed migration removed legacy DNS.'
    Assert-True (-not ($script:rules.Namespace -contains '.roommatefinder.staging')) 'A failed migration left staging DNS.'
    Write-Output 'PASS failed staging migration keeps legacy DNS'

    Reset-Scenario
    foreach ($ns in @('roommatefinder.staging','.roommatefinder.staging','db.staging','.db.staging')) {
        $script:rules += [pscustomobject]@{Name=$ns;Namespace=@($ns);NameServers=@('10.77.0.1')}
    }
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ($script:adds -eq 0) 'Existing manual split DNS must be reused.'
    Write-Output 'PASS existing manual rules'

    Reset-Scenario
    $script:rules += [pscustomobject]@{Name='staging';Namespace=@('roommatefinder.staging','.roommatefinder.staging');NameServers=@('10.77.0.1')}
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ($script:adds -eq 1 -and $script:rules.Namespace -contains '.db.staging') 'Update must add the database zone.'
    $null = Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start
    Assert-True ($script:adds -eq 1) 'Repeated database zone updates must be idempotent.'
    Write-Output 'PASS database zone migration'

    Reset-Scenario $legacy
    $script:rules += [pscustomobject]@{Name='conflict';Namespace=@('.roommatefinder.staging');NameServers=@('192.0.2.53')}
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start } '*different DNS rule*'
    Assert-True ([IO.File]::ReadAllText($config) -ceq $legacy) 'Conflict changed the configuration.'
    Assert-True ($script:adds -eq 0 -and $script:restarts -eq 0) 'Conflict changed the machine.'
    Write-Output 'PASS conflicting policy rejection'

    Reset-Scenario $legacy
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel { throw 'Service failed' } } '*Service failed*'
    Assert-True ([IO.File]::ReadAllText($config) -ceq $legacy) 'Service failure did not restore the configuration.'
    Assert-True ($script:rules.Count -eq 1 -and $script:rules[0].Name -eq 'unrelated') 'Rollback removed the wrong DNS policy.'
    Write-Output 'PASS service failure rollback'

    Reset-Scenario $legacy
    $script:policyFailure = $true
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start } '*No effective DNS policy*'
    Assert-True ([IO.File]::ReadAllText($config) -ceq $legacy) 'Policy failure did not restore the configuration.'
    Assert-True ($script:rules.Count -eq 1) 'Policy failure left an added rule.'
    Write-Output 'PASS effective policy failure rollback'

    Reset-Scenario ($baseConfig.Replace('10.77.0.1/32','0.0.0.0/0'))
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start } '*Unexpected VPN configuration*'
    Assert-True ($script:adds -eq 0) 'Unexpected route created a DNS rule.'
    Write-Output 'PASS unexpected route rejection'

    Reset-Scenario
    $script:routes += '0.0.0.0/0'
    Assert-Fails { Set-RoommateVpnSplitDns -ConfigPath $config -StartTunnel $start } '*Unexpected VPN routes*'
    Assert-True ($script:rules.Count -eq 1) 'Active route failure left an added rule.'
    Write-Output 'PASS active route verification'
} finally {
    # Only files created by this test are removed; no recursive deletion.
    if ([IO.File]::Exists($config)) { [IO.File]::Delete($config) }
    [IO.Directory]::Delete($temporary)
}
