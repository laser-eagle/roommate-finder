#Requires -RunAsAdministrator
param([Parameter(Mandatory)][string]$EnvironmentFile)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$protectedRoot = Join-Path $env:ProgramFiles 'Roommate Storage Agent'
if ($root -ne $protectedRoot) { throw "Extract the agent distribution to $protectedRoot before installation" }
$privateDir = Join-Path $protectedRoot 'private'
& (Join-Path $PSScriptRoot 'protect-state.ps1') -Path $privateDir
$node = (Get-Command node.exe).Source
$source = (Resolve-Path -LiteralPath $EnvironmentFile).Path
$conf = Join-Path $privateDir 'agent.env'
if ($source -ne $conf) { Copy-Item -LiteralPath $source -Destination $conf -Force }
$env:STORAGE_AGENT_STATE = Join-Path $privateDir 'state'
$lines = Get-Content -LiteralPath $conf | Where-Object { $_ -notmatch '^\s*(export\s+)?STORAGE_AGENT_STATE\s*=' }
[IO.File]::WriteAllLines($conf, [string[]](@($lines) + ('STORAGE_AGENT_STATE="' + $env:STORAGE_AGENT_STATE + '"')), [Text.UTF8Encoding]::new($false))
$env:Path += ";$env:ProgramFiles\WireGuard"
Push-Location $root
try {
  & $node "--env-file=$conf" src/main.mjs enroll
  if ($LASTEXITCODE -ne 0) { throw 'Storage enrollment failed' }
  $script = Join-Path $root 'src\main.mjs'
  $action = New-ScheduledTaskAction -Execute $node -WorkingDirectory $root -Argument ('"--env-file={0}" "{1}"' -f $conf,$script)
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName 'Roommate Storage Agent' -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $settings -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
  Start-ScheduledTask -TaskName 'Roommate Storage Agent'
} finally { Pop-Location }
