# Shared by Windows setup and the DNS migration command. Requires administrator access.
function Set-RoommateVpnSplitDns {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$ConfigPath,
        [scriptblock]$StartTunnel = {
            Restart-Service -Name 'WireGuardTunnel$rfvpn'
            (Get-Service -Name 'WireGuardTunnel$rfvpn').WaitForStatus('Running', [TimeSpan]::FromSeconds(20))
        }
    )
    $original = [IO.File]::ReadAllText($ConfigPath)
    if ($original -notmatch '(?m)^[ \t]*AllowedIPs[ \t]*=[ \t]*10\.77\.0\.1/32[ \t]*\r?$' -or
        $original -notmatch '(?m)^\[Interface\]\r?$' -or $original -notmatch '(?m)^\[Peer\]\r?$') {
        throw 'Unexpected VPN configuration. Split DNS was not applied.'
    }
    $namespaces = @('roommatefinder.staging', '.roommatefinder.staging', 'db.staging', '.db.staging')
    $existingRules = @(Get-DnsClientNrptRule -ErrorAction Stop)
    # Retire only rules created by our earlier installer, after staging DNS works.
    $legacyNamespaces = @('roommatefinder.int', '.roommatefinder.int')
    $legacyRules = @($existingRules | Where-Object {
        $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq 'Roommate Finder VPN domains' -and
        @($_.NameServers).Count -eq 1 -and $_.NameServers -contains '10.77.0.1' -and
        @($_.Namespace).Count -gt 0 -and
        @($_.Namespace | Where-Object { $_ -notin $legacyNamespaces }).Count -eq 0
    })
    $removedRules = @()
    $missing = @()
    foreach ($namespace in $namespaces) {
        $matches = @($existingRules | Where-Object { $_.Namespace -contains $namespace })
        foreach ($rule in $matches) {
            if (@($rule.NameServers).Count -ne 1 -or $rule.NameServers -notcontains '10.77.0.1') {
                throw "A different DNS rule already controls $namespace. No changes were applied."
            }
        }
        if (-not $matches.Count) { $missing += $namespace }
    }
    $createdRule = $null
    $configWritten = $false
    try {
        if ($missing.Count) {
            $createdRule = Add-DnsClientNrptRule -Namespace $missing -NameServers '10.77.0.1' `
                -DisplayName 'Roommate Finder VPN domains' `
                -Comment 'Use VPN DNS only for roommatefinder.staging, db.staging, and their subdomains.' -PassThru -ErrorAction Stop
        }
        # A WireGuard DNS directive makes the tunnel a resolver for public names too.
        $updated = [regex]::Replace($original, '(?m)^[ \t]*DNS[ \t]*=[^\r\n]*(?:\r?\n|$)', '')
        [IO.File]::WriteAllText($ConfigPath, $updated)
        $configWritten = $true
        & $StartTunnel
        $dns = @((Get-DnsClientServerAddress -InterfaceAlias rfvpn -AddressFamily IPv4 -ErrorAction Stop).ServerAddresses)
        if ($dns.Count) {
            Set-DnsClientServerAddress -InterfaceAlias rfvpn -ResetServerAddresses -ErrorAction Stop
        }
        Clear-DnsClientCache -ErrorAction Stop
        $effective = @(Get-DnsClientNrptPolicy -Effective -ErrorAction Stop)
        foreach ($namespace in $namespaces) {
            $policy = @($effective | Where-Object { $_.Namespace -contains $namespace })
            if (-not $policy.Count) { throw "No effective DNS policy for $namespace." }
            foreach ($entry in $policy) {
                if (@($entry.NameServers).Count -ne 1 -or $entry.NameServers -notcontains '10.77.0.1') {
                    throw "The effective DNS policy for $namespace uses a different server."
                }
            }
        }
        $dns = @((Get-DnsClientServerAddress -InterfaceAlias rfvpn -AddressFamily IPv4 -ErrorAction Stop).ServerAddresses)
        if ($dns.Count) { throw 'The VPN adapter still has a global DNS server.' }
        $routes = @(Get-NetRoute -InterfaceAlias rfvpn -AddressFamily IPv4 -ErrorAction Stop |
            Select-Object -ExpandProperty DestinationPrefix)
        if ($routes -contains '0.0.0.0/0' -or $routes -notcontains '10.77.0.1/32') {
            throw 'Unexpected VPN routes.'
        }
        # Do not require a live server response: an offline VPN must not restore global DNS.
        foreach ($rule in $legacyRules) {
            Remove-DnsClientNrptRule -Name $rule.Name -Force -ErrorAction Stop
            $removedRules += $rule
        }
        if ($removedRules.Count) { Clear-DnsClientCache -ErrorAction Stop }
        return @{namespaces=$namespaces; nameServers=@('10.77.0.1'); dns=$dns; routes=$routes}
    } catch {
        $failure = $_.Exception.Message
        $rollbackErrors = @()
        foreach ($rule in $removedRules) {
            try {
                Add-DnsClientNrptRule -Namespace $rule.Namespace -NameServers $rule.NameServers `
                    -DisplayName $rule.DisplayName -Comment $rule.Comment -ErrorAction Stop | Out-Null
            } catch { $rollbackErrors += $_.Exception.Message }
        }
        if ($configWritten) {
            try {
                [IO.File]::WriteAllText($ConfigPath, $original)
                if (Get-Service -Name 'WireGuardTunnel$rfvpn' -ErrorAction SilentlyContinue) {
                    Restart-Service -Name 'WireGuardTunnel$rfvpn' -ErrorAction Stop
                }
            } catch { $rollbackErrors += $_.Exception.Message }
        }
        if ($createdRule) {
            try { Remove-DnsClientNrptRule -Name $createdRule.Name -Force -ErrorAction Stop }
            catch { $rollbackErrors += $_.Exception.Message }
        }
        Clear-DnsClientCache -ErrorAction SilentlyContinue
        if ($rollbackErrors.Count) { $failure += ' Rollback failed: ' + ($rollbackErrors -join '; ') }
        throw $failure
    } finally { $original = $updated = $null }
}
