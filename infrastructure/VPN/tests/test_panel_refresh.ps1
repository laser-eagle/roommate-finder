# All Docker calls are test doubles. No services or certificates are changed.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot '..\installers\Sync-DeveloperPanel.ps1')
function Assert-True($Value, [string]$Message) { if (-not $Value) { throw $Message } }
function Get-Command { param($Name, $ErrorAction) if ($script:installed) { 'docker.exe' } }
function Invoke-RoommateDocker {
    param([string[]]$Arguments, [string]$InputText = '', [int]$TimeoutSeconds = 15)
    $script:calls += ,$Arguments
    switch ($Arguments[0]) {
        'context' { return @{Code=0; Output=$script:endpoint} }
        'info' { return @{Code=$script:engineCode; Output='linux'} }
        'ps' { return @{Code=0; Output=$script:containerId} }
        'inspect' { return @{Code=0; Output=(@(@{
            Config=@{User='1000:1000'}; Image=('sha256:' + ('a' * 64)); State=@{Running=$script:running}
            Mounts=@(@{Destination='/tls'; Type='volume'; Name='roommate_finder_developer-panel-tls'})
        }) | ConvertTo-Json -Depth 5 -Compress)} }
        'run' {
            Assert-True ($Arguments -contains '--network' -and $Arguments -contains 'none') 'Certificate transfer needs an isolated container.'
            Assert-True ($Arguments -contains '--pull' -and $Arguments -contains 'never') 'Setup must not download a new image.'
            $data = $InputText | ConvertFrom-Json
            Assert-True ($data.uid -eq 1000 -and $data.gid -eq 1000) 'TLS file ownership must match the panel.'
            Assert-True ($data.files.'server.pfx' -eq [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('test key'))) 'The current certificate must travel through stdin.'
            return @{Code=$script:syncCode; Output=$script:syncStatus}
        }
        'restart' { $script:restarts++; return @{Code=0; Output='container'} }
        default { throw 'Unexpected Docker operation.' }
    }
}
function Reset-Scenario {
    $script:installed = $true
    $script:endpoint = 'npipe:////./pipe/dockerDesktopLinuxEngine'
    $script:engineCode = 0
    $script:containerId = 'abcdef1234'
    $script:running = $true
    $script:syncStatus = 'changed'
    $script:syncCode = 0
    $script:restarts = 0
    $script:calls = @()
}
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('vpn-panel-test-' + [guid]::NewGuid())
[void][IO.Directory]::CreateDirectory($temporary)
$priorHost = $env:DOCKER_HOST
$priorContext = $env:DOCKER_CONTEXT
try {
    $env:DOCKER_HOST = $null
    $env:DOCKER_CONTEXT = $null
    [IO.File]::WriteAllText((Join-Path $temporary 'server.pfx'), 'test key')
    [IO.File]::WriteAllText((Join-Path $temporary 'certificate.pem'), 'test certificate')
    Reset-Scenario
    $script:installed = $false
    Assert-True ((Sync-RoommateDeveloperPanel $temporary) -eq 'not-installed') 'Fresh setup must not require Docker.'
    Assert-True ($script:calls.Count -eq 0) 'Docker must not run when absent.'
    Reset-Scenario
    $script:containerId = ''
    Assert-True ((Sync-RoommateDeveloperPanel $temporary) -eq 'not-installed') 'Fresh setup must not create a panel without a checkout.'
    Reset-Scenario
    $script:engineCode = 1
    Assert-True ((Sync-RoommateDeveloperPanel $temporary) -eq 'engine-unavailable') 'Setup must support a stopped Docker engine.'
    foreach ($remote in @('ssh://developer@example.invalid', 'tcp://192.0.2.1:2376')) {
        Reset-Scenario
        $env:DOCKER_HOST = $remote
        Assert-True ((Sync-RoommateDeveloperPanel $temporary) -eq 'remote-context') 'Remote contexts must not receive local keys.'
        Assert-True ($script:calls.Count -eq 1) 'Remote contexts must not receive Docker operations.'
    }
    $env:DOCKER_HOST = $null
    foreach ($status in @('changed', 'unchanged')) {
        Reset-Scenario
        $script:syncStatus = $status
        Assert-True ((Sync-RoommateDeveloperPanel $temporary) -eq $status) 'Synchronization status was lost.'
        Assert-True ($script:restarts -eq 1) 'An update must reload the running listener, including after a failed previous reload.'
    }
    Reset-Scenario
    $script:running = $false
    [void](Sync-RoommateDeveloperPanel $temporary)
    Assert-True ($script:restarts -eq 0) 'An explicitly stopped panel must stay stopped.'
    Reset-Scenario
    $script:syncCode = 1
    $failed = $false
    try { [void](Sync-RoommateDeveloperPanel $temporary) } catch { $failed = $true }
    Assert-True $failed 'Failed synchronization must not report success.'
    Assert-True ($script:restarts -eq 0) 'The listener must not restart after failed synchronization.'
    Write-Output 'PASS fresh setup, unavailable Docker, remote contexts, certificate transfer, reload, stopped panels, and failure handling'
} finally {
    $env:DOCKER_HOST = $priorHost
    $env:DOCKER_CONTEXT = $priorContext
    Remove-Item -LiteralPath (Join-Path $temporary 'server.pfx'), (Join-Path $temporary 'certificate.pem')
    [IO.Directory]::Delete($temporary)
}
