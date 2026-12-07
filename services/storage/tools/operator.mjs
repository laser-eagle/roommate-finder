import { secret } from '@roommate/storage';
const [action, ...args] = process.argv.slice(2);
let path, body;
switch (action) {
  case 'status':
    path = 'status';
    break;
  case 'invite': {
    const [role, zone, bytes] = args;
    path = 'invitations';
    body = { role, zone, capacity: Number(bytes) };
    break;
  }
  case 'retire':
    if (!/^[a-f0-9-]{36}$/.test(args[0] ?? '')) throw Error('Specify a device UUID');
    path = 'devices/' + args[0] + '/retire';
    break;
  case 'backup':
  case 'migrate':
    path = action;
    break;
  default:
    throw Error('Usage: status | invite ROLE ZONE BYTES | retire DEVICE | backup | migrate');
}
const base = process.env.STORAGE_OPERATOR_URL || 'http://127.0.0.1:' + (process.env.PORT || '3024');
const response = await fetch(new URL('/admin/' + path, base), {
  method: action === 'status' ? 'GET' : 'POST',
  redirect: 'error',
  headers: {
    authorization: 'Bearer ' + secret(process.env, 'STORAGE_ADMIN_TOKEN'),
    'content-type': 'application/json',
  },
  body: body ? JSON.stringify(body) : undefined,
});
if (!response.ok) throw new Error('Storage returned ' + response.status + ': ' + (await response.text()));
console.log(JSON.stringify(await response.json(), null, 2));
