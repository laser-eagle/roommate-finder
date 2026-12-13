'use strict';
const el = id => document.getElementById(id);
const views = ['overview', 'devices', 'backends', 'backups', 'files'];
const local = ['localhost', '127.0.0.1', 'admin.roommatefinder.local'].includes(location.hostname);
el('environment').textContent = local ? 'Developer' : 'Testing/Staging';
let profiles = [], destinations = [], primary, vault, editing, next, positions = [''], query = '', revision = 0;
let jobs = [], lastStatus, pending = false;
const view = () => views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
const label = id => profiles.find(p => p.id === id)?.name || id || 'Unconfigured';
const time = value => value ? new Date(Number(value)).toLocaleString() : 'No report';
function size(bytes) {
  if (bytes == null) return 'Unknown';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return Number(bytes.toFixed(1)) + ' ' + units[i];
}
function node(tag, value) {
  const item = document.createElement(tag);
  if (value != null) item.textContent = value;
  return item;
}
function notice(message, error = false) {
  el('notice').textContent = message;
  el('notice').className = error ? 'notice error' : 'notice';
  el('notice').hidden = !message;
}
async function api(path, body) {
  const response = await fetch('/api/storage/' + path, {
    method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
    headers: body ? { 'X-Requested-With': 'RoommateAdmin', 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || result.message || 'Storage request failed'), { status: response.status });
  return result;
}
function table(id, headings, rows, empty) {
  const target = el(id);
  target.replaceChildren();
  if (!rows.length) { target.append(node('p', empty)); return; }
  const wrap = node('div'), t = node('table'), tr = node('tr'), body = node('tbody');
  wrap.className = 'table-scroll'; wrap.tabIndex = 0;
  for (const h of headings) { const th = node('th', h); th.scope = 'col'; tr.append(th); }
  t.createTHead().append(tr);
  for (const row of rows) {
    const line = node('tr');
    for (const value of row) {
      const cell = node('td');
      if (value instanceof Node) cell.append(value); else cell.textContent = value ?? '—';
      line.append(cell);
    }
    body.append(line);
  }
  t.append(body); wrap.append(t); target.append(wrap);
}
function button(text, callback) {
  const b = node('button', text); b.type = 'button'; b.className = 'button compact';
  b.onclick = () => run(b, callback);
  return b;
}
async function run(control, callback) {
  if (pending) return;
  pending = true; control.disabled = true; notice('');
  try { await callback(); } catch (e) { notice(e.message, true); }
  finally { pending = false; control.disabled = false; }
}
async function job(kind, id) {
  const question = kind === 'backup' ? 'Back up ' + label(primary) + ' to ' + label(id) + '?' :
    'Migrate ' + label(primary) + ' to ' + label(id) + '? Writes pause until verification finishes.';
  if (!confirm(question)) return;
  await api('jobs', { kind, source: primary, destination: id, requestId: crypto.randomUUID() });
  if (view() !== 'backups') location.hash = 'backups';
  await refresh();
  notice('Job submitted. Follow its progress in Maintenance activity.');
}
function renderJobs() {
  const rows = jobs.map(j => [j.kind === 'migrate' ? 'Migration' : 'Backup', label(j.source), label(j.destination),
    time(j.started), j.status, j.detail || j.copied + ' objects copied']);
  for (const id of ['jobs', 'backup-jobs']) table(id, ['Operation','Source','Destination','Started','Status','Result'], rows, 'No maintenance jobs yet.');
}
function render(s) {
  const metrics = [['Active backend',label(primary)], ['Devices online', s.devices.filter(d => d.online && d.phase !== 'retired').length +
    ' of ' + s.devices.filter(d => d.phase !== 'retired').length], ['Garage replication', s.cluster?.status || 'No report'],
    ['Last successful backup',time(s.lastBackupTime)], ['Last restore drill',time(s.lastDrill)]];
  el('metrics').replaceChildren(...metrics.map(([k,v]) => { const m = node('div',k); m.append(node('strong',v)); return m; }));
  el('schedule').textContent = s.backupEnabled ? 'Every ' + s.intervalHours + ' hours to ' + label(vault) +
    '. Retains ' + s.retentionDays + ' backup days. Last successful backup: ' + time(s.lastBackupTime) +
    '. Last restore drill: ' + time(s.lastDrill) + '.' : 'Choose a backup destination in Backends to enable automatic backups.';
  if (s.backupError) el('schedule').textContent += ' Latest backup failed. Check the coordinator log.';
  if (s.backupOnPrimaryVolume) el('schedule').textContent += ' The primary and backup share a filesystem volume.';
  el('backup').disabled = !vault || jobs.some(j => j.status === 'running');
  el('agent-bundle').hidden = !s.agentBundle;
  el('node-image').hidden = !s.nodeImageArchive;
  const devHub = local && s.garageJoinEnabled && s.localJoinUrl;
  el('local-node-setup').hidden = !devHub;
  el('local-node-url').value = devHub || '';
  if (!devHub) hideJoinKey();
  el('garage-setup-status').textContent = devHub
    ? 'Use the Compose download on this Docker engine. It connects to the local hub and trusts its HTTPS certificate.'
    : s.garageJoinEnabled
    ? 'The coordinator accepts Garage nodes with the shared join key.'
    : 'To enable Docker nodes, configure the WireGuard hub, Garage seed, and STORAGE_GARAGE_JOIN_KEY on the coordinator.';
  table('fleet', ['Device','Role / zone','State','Heartbeat','Allocation','Reported free','Fault',''], s.devices.map(d =>
    [d.id, d.role + ' / ' + d.zone, d.phase + (d.phase === 'retired' ? '' : d.online ? ' · online' : d.lastSeen ? ' · offline' : ' · awaiting heartbeat'),
      time(d.lastSeen),size(d.capacity),d.lastSeen ? size(d.free) + (d.online ? '' : ' (last report)') : 'Unknown',d.fault,
      ['retired','draining'].includes(d.phase) ? null : button('Retire', async () => {
        if (confirm('Retire device ' + d.id + ' in ' + d.zone + '?')) { await api('devices/' + d.id + '/retire', {}); await refresh(); }
      })]), 'No storage devices have connected.');
  const adapter = el('profile').elements.DEVICE_ID, selected = adapter.value;
  adapter.replaceChildren(...s.devices.filter(d => d.role === 'adapter' && !['retired','draining'].includes(d.phase))
    .map(d => new Option(d.zone + ' · ' + d.id, d.id)));
  if (selected) adapter.value = selected;
  table('connections', ['Connection','Backend','Role','Actions'], profiles.map(p => {
    const a = node('div');
    a.append(button('Test', async () => { await api('profiles/' + p.id + '/test', {}); notice('Connection can list objects.'); }));
    if (p.managed) a.append(button('Edit', () => edit(p)));
    if (p.id !== primary && p.id !== vault) {
      a.append(button('Use for backups', async () => {
        if (confirm('Send future backups to ' + p.name + '?')) { await api('profiles/' + p.id + '/backup', {}); await refresh(); }
      }), button('Migrate here', () => job('migrate', p.id)));
    }
    return [p.name, p.config.BACKEND, p.id === primary ? 'Active primary' : p.id === vault ? 'Backup destination' : 'Available',a];
  }), 'No configured connections.');
  renderJobs();
}
function fields() {
  const f = el('profile');
  for (const l of f.querySelectorAll('[data-kind]')) {
    l.hidden = l.dataset.kind !== f.elements.BACKEND.value;
    l.firstElementChild.disabled = l.hidden;
  }
}
function edit(p) {
  const f = el('profile'); f.reset(); editing = p?.id; f.elements.BACKEND.disabled = false;
  if (p) {
    f.elements.name.value = p.name;
    for (const [key,v] of Object.entries(p.config)) if (f.elements[key]) f.elements[key].value = v;
    f.elements.BACKEND.disabled = true; el('editor').open = true;
  }
  fields(); f.elements.name.focus();
}
el('approved').onchange = () => {
  if (el('approved').value === '') return;
  const config = destinations[Number(el('approved').value)], f = el('profile');
  for (const key of ['BACKEND','ROOT','BUCKET','REGION','ENDPOINT','PREFIX','DEVICE_ID'])
    f.elements[key].value = config[key] || '';
  fields();
};
function bindForm(id, fn) {
  el(id).onsubmit = event => {
    event.preventDefault(); const f = event.currentTarget;
    run(event.submitter || f.querySelector('button'), () => fn(f, Object.fromEntries(new FormData(f))));
  };
}
bindForm('profile', async (f, data) => {
  const name = data.name; delete data.name;
  const resetCredentials = data.credentialMode === 'replace'; delete data.credentialMode;
  data.BACKEND = f.elements.BACKEND.value;
  const config = Object.fromEntries(Object.entries(data).filter(([,v]) => v !== ''));
  await api('profiles', { id: editing, name, config, resetCredentials }); edit(); el('editor').open = false;
  await refresh(); notice('Connection tested and saved.');
});
bindForm('invite', async (_, data) => {
  el('invitation-result').hidden = true;
  const result = await api('invitations', { ...data, capacity: Math.round(Number(data.capacity) * 1024 ** 3) });
  el('invitation').value = result.invitation; el('invitation-result').hidden = false; el('invitation').select();
});
function clearCatalog() {
  el('catalog').replaceChildren(); el('previous').hidden = el('next').hidden = true;
}
async function files() {
  const current = ++revision; clearCatalog(); el('file-status').textContent = 'Loading files…';
  try {
    const result = await api('files?' + new URLSearchParams({ after: positions.at(-1), q: query }));
    if (current !== revision || view() !== 'files') return;
    next = result.next; el('unlock').hidden = true;
    el('file-status').textContent = result.state === 'ready' ? '' : 'Catalog ' + result.state + '. Results may be incomplete.';
    table('catalog', ['File','Version','Size','Scan','SHA-256',''], result.files.map(f => {
      const link = node('a','Download'); link.href = '/api/storage/files/' + encodeURIComponent(f.key);
      link.className = 'button compact'; link.download = '';
      return [f.name || f.key, f.version, size(f.size), f.scan || 'Standalone', f.sha256, f.eligible === false ? null : link];
    }), 'No matching files.');
    el('previous').hidden = positions.length === 1; el('next').hidden = !next;
  } catch (e) {
    if (current !== revision) return;
    el('file-status').textContent = e.message; el('unlock').hidden = !local || e.status !== 403;
  }
}
bindForm('unlock', async (f, data) => { try { await api('unlock',data); await files(); } finally { f.reset(); } });
bindForm('search', async (_,data) => { query = data.q; positions = ['']; await files(); });
el('previous').onclick = () => { positions.pop(); files(); };
el('next').onclick = () => { if (next) { positions.push(next); files(); } };
el('clear-profile').onclick = () => edit();
el('profile').elements.BACKEND.onchange = fields;
el('backup').onclick = () => run(el('backup'), () => job('backup',vault));
let refreshId = 0;
async function refresh() {
  const id = ++refreshId, page = view();
  try {
    const [status, config, history] = await Promise.all([api('status'),api('profiles'),api('jobs')]);
    if (id !== refreshId) return;
    lastStatus = status; profiles = config.profiles; primary = config.primary; vault = config.backup; jobs = history;
    destinations = config.destinations || [];
    const selected = el('approved').value;
    el('approved').replaceChildren(new Option('Choose a destination',''), ...destinations.map((d,i) =>
      new Option(d.ROOT || d.DEVICE_ID || [d.ENDPOINT || 'AWS',d.BUCKET,d.PREFIX].join(' / '),String(i))));
    el('approved').value = selected;
    render(status);
    if (page === 'files') await files();
    if (page === 'backups') {
      const vaults = await api('points');
      if (id !== refreshId) return;
      table('points', ['Destination','Created','Recovery point'], vaults.flatMap(v => v.unavailable ?
        [[label(v.id),'Unavailable','Could not list this destination']] : v.points.map(key => [label(v.id) + ' · ' + v.id,time(key.split('-')[1]),key])),
        'No recovery points yet.');
    }
  } catch (e) {
    if (id !== refreshId) return;
    notice(e.message + (lastStatus ? ' Showing the last received status.' : ''), true);
    if (page === 'files') { clearCatalog(); el('file-status').textContent = 'File catalog unavailable.'; }
  }
}
function navigate() {
  hideJoinKey();
  ++revision; clearCatalog(); notice('');
  el('invitation').value = ''; el('invitation-result').hidden = true;
  for (const name of views) el(name).hidden = name !== view();
  for (const a of el('sections').children) {
    if (a.hash === '#' + view()) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  refresh();
}
function hideJoinKey() {
  el('local-node-key').value = '';
  el('local-key-result').hidden = true;
  el('show-join-key').textContent = 'Show join key';
}
el('show-join-key').onclick = () => run(el('show-join-key'), async () => {
  if (!el('local-key-result').hidden) return hideJoinKey();
  const { joinKey } = await api('local-join-key', {});
  if (view() !== 'devices' || el('local-node-setup').hidden) return;
  el('local-node-key').value = joinKey;
  el('local-key-result').hidden = false;
  el('show-join-key').textContent = 'Hide join key';
  el('local-node-key').select();
});
el('refresh').onclick = () => { notice(''); refresh(); };
window.addEventListener('hashchange',navigate);
setInterval(() => {
  if (!document.hidden && !pending && ['overview','backups','devices'].includes(view())) refresh();
}, 15000);
fields(); navigate();
