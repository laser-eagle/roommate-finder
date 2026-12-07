[CmdletBinding()]
param(
    [string]$GuestUser = $env:ROOMMATE_VIDEO_GUEST_USER,
    [string]$PasswordFile = $env:ROOMMATE_VIDEO_GUEST_PASSWORD_FILE
)
$ErrorActionPreference = 'Stop'
if (-not $GuestUser -or -not $PasswordFile) { throw 'Set -GuestUser and -PasswordFile for the Win11VM test account.' }
$auth = @('--username', $GuestUser, '--passwordfile', (Resolve-Path -LiteralPath $PasswordFile).Path)
$vbox = Join-Path $env:ProgramFiles 'Oracle/VirtualBox/VBoxManage.exe'
$vm = 'Win11VM'
function Invoke-VBox([string[]]$Command) {
    & $vbox @Command
    if ($LASTEXITCODE -ne 0) { throw "VirtualBox command failed: $($Command[0]) $($Command[2])" }
}
$state = & $vbox showvminfo $vm --machinereadable
if ($LASTEXITCODE -ne 0 -or $state -notcontains 'VMState="running"') { throw 'Start Win11VM in VirtualBox.' }

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$base = Join-Path $root '.temp/workflow-videos'
$id = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$stage = Join-Path $base ('.work-' + $id)
$kit = Join-Path $stage 'kit'
$output = Join-Path $stage 'export'
$destination = Join-Path $base $id
[void](New-Item -ItemType Directory -Path $kit,$output -Force)
$kitShare = 'RFKit' + $id.Split('-')[-1]
$outputShare = 'RFVideos' + $id.Split('-')[-1]
$shares = @()
$previousCache = $env:PLAYWRIGHT_BROWSERS_PATH
Push-Location -LiteralPath $root
try {
    if (-not $env:PLAYWRIGHT_BROWSERS_PATH) { $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $root '.temp/registration-browsers' }
    & pnpm.cmd exec playwright install firefox
    if ($LASTEXITCODE -ne 0) { throw 'Playwright Firefox installation failed.' }
    & node (Join-Path $PSScriptRoot 'pack.mjs') $kit
    if ($LASTEXITCODE -ne 0) { throw 'Could not package the guest runtime.' }
    Invoke-VBox @('sharedfolder','add',$vm,'--name',$kitShare,'--hostpath',$kit,'--transient','--readonly')
    $shares += $kitShare
    Invoke-VBox @('sharedfolder','add',$vm,'--name',$outputShare,'--hostpath',$output,'--transient')
    $shares += $outputShare
    $ps = 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe'
    $source = '\\VBOXSVR\' + $kitShare
    $target = '\\VBOXSVR\' + $outputShare
    Invoke-VBox (@('guestcontrol',$vm,'run') + $auth + @('--exe',$ps,'--timeout','600000','--wait-stdout','--wait-stderr',
        '--','powershell.exe','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',
        ($source + '\run-guest.ps1'),'-Kit',$source,'-Output',$target))
    $manifest = Get-Content -LiteralPath (Join-Path $output 'manifest.json') -Raw | ConvertFrom-Json
    if ($manifest.clips.Count -ne 6) { throw 'The guest did not finish all six workflows.' }
    foreach ($clip in $manifest.clips) {
        if ($clip.file -notmatch '^[0-9]{2}-[a-z-]+\.webm$') { throw 'Unexpected video filename.' }
        $file = Get-Item -LiteralPath (Join-Path $output $clip.file)
        if ($file.Length -ne $clip.bytes -or $file.Length -eq 0) { throw 'Incomplete guest video transfer.' }
    }
    [IO.Directory]::Move($output,$destination)
    Write-Output "Video library: $destination\index.html"
} finally {
    $env:PLAYWRIGHT_BROWSERS_PATH = $previousCache
    Pop-Location
    foreach ($share in $shares) { Invoke-VBox @('sharedfolder','remove',$vm,'--name',$share,'--transient') }
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetFullPath($base) -and [IO.Path]::GetFileName($resolved) -eq ('.work-' + $id)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
