# Refresh an existing local panel after VPN setup renews its certificate.
function Invoke-RoommateDocker {
    param([string[]]$Arguments, [string]$InputText = '', [int]$TimeoutSeconds = 15)
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = 'docker.exe'
    # Apply Windows argv quoting, including trailing backslashes and embedded quotes.
    $info.Arguments = ($Arguments | ForEach-Object {
        '"' + ([regex]::Replace([regex]::Replace($_, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1')) + '"'
    }) -join ' '
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = [Diagnostics.Process]::new()
    $process.StartInfo = $info
    try {
        [void]$process.Start()
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if ($InputText) { $process.StandardInput.WriteLine($InputText) }
        $process.StandardInput.Close()
        if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
            $process.Kill()
            throw 'The local Docker operation timed out. Start Docker Desktop and retry the VPN update.'
        }
        # Never print Docker inspection output: it can contain backend credentials.
        return @{Code=$process.ExitCode; Output=$stdout.GetAwaiter().GetResult(); Error=$stderr.GetAwaiter().GetResult()}
    } finally { $process.Dispose() }
}

function Sync-RoommateDeveloperPanel {
    param([string]$TlsDirectory = (Join-Path $env:LOCALAPPDATA 'RoommateFinder\developer-tls'))
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
        Write-Host 'Local HTTPS is ready. The local stack will load it on first startup.'
        return 'not-installed'
    }
    $context = Invoke-RoommateDocker -Arguments @('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}')
    if ($context.Code -ne 0) { throw 'Could not inspect the Docker context.' }
    $endpoint = $context.Output.Trim()
    if ($env:DOCKER_HOST -and -not $env:DOCKER_CONTEXT) { $endpoint = $env:DOCKER_HOST }
    $uri = [Uri]$endpoint
    if ($uri.Scheme -notin @('npipe', 'unix') -and $uri.Host -notin @('127.0.0.1', 'localhost', '[::1]', '::1')) {
        Write-Host 'Local HTTPS is ready. The remote Docker context was left unchanged.'
        return 'remote-context'
    }
    $engine = Invoke-RoommateDocker -Arguments @('info', '--format', '{{.OSType}}')
    if ($engine.Code -ne 0 -or $engine.Output.Trim() -ne 'linux') {
        Write-Host 'Local HTTPS is ready. The local stack will load it when Linux containers are available.'
        return 'engine-unavailable'
    }
    $listing = Invoke-RoommateDocker -Arguments @('ps', '-aq', '--filter', 'label=com.docker.compose.project=roommate_finder',
        '--filter', 'label=com.docker.compose.service=developer-panel')
    if ($listing.Code -ne 0) { throw 'Could not find the local Developer panel.' }
    $ids = @($listing.Output -split '\s+' | Where-Object { $_ })
    if (-not $ids.Count) {
        Write-Host 'Local HTTPS is ready. The local stack will load it on first startup.'
        return 'not-installed'
    }
    if ($ids.Count -ne 1 -or $ids[0] -notmatch '^[a-f0-9]+$') { throw 'Expected one local Developer panel container.' }
    $details = Invoke-RoommateDocker -Arguments @('inspect', $ids[0])
    if ($details.Code -ne 0) { throw 'Could not inspect the local Developer panel.' }
    $container = @($details.Output | ConvertFrom-Json)[0]
    $mount = @($container.Mounts | Where-Object { $_.Destination -eq '/tls' -and $_.Type -eq 'volume' })
    if ($mount.Count -ne 1 -or $mount[0].Name -ne 'roommate_finder_developer-panel-tls' -or
        $container.Config.User -notmatch '^(\d+):(\d+)$' -or $container.Image -notmatch '^sha256:[a-f0-9]{64}$') {
        throw 'The local panel uses an unsupported TLS configuration. Update the checkout and start the local stack.'
    }
    $owner = $container.Config.User -split ':'
    $files = @{}
    foreach ($name in @('server.pfx', 'certificate.pem')) {
        $files[$name] = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $TlsDirectory $name)))
    }
    $payload = @{files=$files; uid=[int]$owner[0]; gid=[int]$owner[1]} | ConvertTo-Json -Compress
    $script = @'
import base64,json,os,sys
from pathlib import Path
data=json.load(sys.stdin)
certificate=Path('/tls/certificate.pem')
changed=not certificate.exists() or certificate.read_bytes()!=base64.b64decode(data['files']['certificate.pem'])
for name in ('server.pfx','certificate.pem'):
 path=Path('/tls')/name
 content=base64.b64decode(data['files'][name])
 temporary=path.with_suffix('.new')
 temporary.write_bytes(content)
 os.chmod(temporary,0o600 if name=='server.pfx' else 0o644)
 os.chown(temporary,data['uid'],data['gid'])
 temporary.replace(path)
print('changed' if changed else 'unchanged')
'@
    $sync = Invoke-RoommateDocker -Arguments @('run', '--rm', '-i', '--pull', 'never', '--network', 'none', '--read-only',
        '--cap-drop', 'ALL', '--cap-add', 'CHOWN', '--user', '0:0', '--mount',
        'type=volume,source=roommate_finder_developer-panel-tls,target=/tls', '--entrypoint', 'python', $container.Image,
        '-c', $script) -InputText $payload
    if ($sync.Code -ne 0) { throw 'Could not synchronize the local HTTPS certificate. Retry the VPN update.' }
    # Restart on repeat updates too, so retrying a failed reload repairs it.
    if ($container.State.Running) {
        $restart = Invoke-RoommateDocker -Arguments @('restart', '--time', '5', $ids[0])
        if ($restart.Code -ne 0) { throw 'Could not reload local HTTPS. Retry the VPN update.' }
    }
    Write-Host 'The local Developer panel has the current HTTPS certificate.'
    return $sync.Output.Trim()
}
