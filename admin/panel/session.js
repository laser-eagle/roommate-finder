function showAccessRequired(message = 'Connect to the VPN with administration access.') {
  $('workspace').hidden = true
  $('access-status').hidden = false
  $('access-message').textContent = message
  $('access-retry').hidden = false
  latest = null
  clearSecurityActivity()
  clearTraces()
  for (const id of ['emails', 'tokens', 'devices', 'requests', 'mail', 'audit']) $(id).replaceChildren()
}

async function showWorkspace() {
  $('access-status').hidden = true
  $('workspace').hidden = false
  $('notice').hidden = true
  await (isTracesPage ? refreshTraces() : isSecurityPage ? refreshSecurityView() : refresh())
}

async function checkAccess() {
  $('access-retry').hidden = true
  $('access-message').textContent = 'Checking VPN access…'
  try {
    const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })
    if (response.status === 403) {
      showAccessRequired()
      return
    }
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (data.authenticated) await showWorkspace()
    else showAccessRequired()
  } catch { showAccessRequired('Could not connect. Check your VPN connection and try again.') }
}
$('access-retry').addEventListener('click', checkAccess)
checkAccess()
