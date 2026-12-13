param([Parameter(Mandatory)][string]$Kit, [Parameter(Mandatory)][string]$Output)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ((Get-CimInstance Win32_ComputerSystem).Model -notmatch 'VirtualBox') {
    throw 'Run this entry point inside the VirtualBox guest.'
}
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$id = 'roommate-video-' + [guid]::NewGuid().ToString('N')
$work = Join-Path $tempRoot $id
[void](New-Item -ItemType Directory -Path $work)
Push-Location -LiteralPath $work
try {
    Write-Output "Preparing Firefox on $env:COMPUTERNAME"
    & tar.exe -xzf (Join-Path $Kit 'runtime.tar.gz')
    if ($LASTEXITCODE -ne 0) { throw 'Cannot extract the recording runtime.' }
    [void](New-Item -ItemType Directory -Path node_modules)
    Move-Item -LiteralPath 'playwright-core' -Destination 'node_modules/playwright-core'
    $env:PLAYWRIGHT_BROWSERS_PATH = $work
    $env:MOZ_HEADLESS = '1'
    $ca = Join-Path $work 'local-ca.pem'
    Copy-Item -LiteralPath (Join-Path $Kit 'local-ca.pem') -Destination $ca
    # Playwright Firefox only loads policies from its explicit automation policy path.
    $env:PLAYWRIGHT_FIREFOX_POLICIES_JSON = Join-Path $work 'policies.json'
    $policy = @{policies=@{Certificates=@{Install=@($ca)}}} | ConvertTo-Json -Depth 6
    [IO.File]::WriteAllText($env:PLAYWRIGHT_FIREFOX_POLICIES_JSON, $policy, [Text.UTF8Encoding]::new($false))
    & .\node.exe record.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Workflow recording or playback check failed.' }
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $work 'videos') -File) {
        Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $Output $file.Name)
    }
} finally {
    Pop-Location
    $resolved = (Resolve-Path -LiteralPath $work).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq $tempRoot -and [IO.Path]::GetFileName($resolved) -eq $id) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
