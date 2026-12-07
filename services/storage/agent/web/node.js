'use strict';
const el = id => document.getElementById(id);
const form = document.querySelector('form');
const labels = { starting: 'Starting', setup: 'Setup needed', joining: 'Joining', connecting: 'Connecting',
  connected: 'Connected', degraded: 'Needs attention', disconnected: 'Disconnected', denied: 'Access denied' };
let sending = false, revision = 0;
function fault(message) {
  el('fault').textContent = message || '';
  el('fault').hidden = !message;
}
function display(info) {
  el('state').textContent = labels[info.state] || 'Unknown';
  el('state').dataset.state = info.state;
  el('setup').hidden = !info.setupAllowed && info.state !== 'joining';
  form.querySelector('button').disabled = !info.setupAllowed || sending;
  el('details').hidden = !info.id;
  for (const field of ['phase', 'zone', 'address', 'id', 'nodeId']) el(field).textContent = info[field] || 'Awaiting report';
  for (const field of ['capacity', 'free'])
    el(field).textContent = info[field] == null ? 'Awaiting report' : (info[field] / 1024 ** 3).toLocaleString(undefined,
      { maximumFractionDigits: 2 }) + ' GiB';
  el('heartbeat').textContent = info.lastHeartbeat ? new Date(info.lastHeartbeat).toLocaleString() : 'Awaiting heartbeat';
  fault(info.fault);
}
async function refresh() {
  const current = ++revision;
  try {
    const response = await fetch('/api/status', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const info = await response.json();
    if (!sending && current === revision) display(info);
  } catch {
    if (!sending && current === revision) {
      el('state').textContent = 'Dashboard offline';
      el('state').dataset.state = 'disconnected';
      fault('Could not reach this node. Check that its container is running.');
    }
  }
}
form.onsubmit = async event => {
  event.preventDefault();
  if (sending) return;
  sending = true; ++revision;
  form.querySelector('button').disabled = true;
  fault('');
  try {
    const response = await fetch('/api/setup', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'GarageNode' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    form.reset();
    display(result);
  } catch (err) {
    fault(err.message);
    form.querySelector('button').disabled = false;
  } finally { sending = false; }
};
refresh();
setInterval(() => { if (!document.hidden && !sending) refresh(); }, 4000);
