import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const docker = async (...args) => (await promisify(execFile)('docker',args,{timeout:20000,windowsHide:true})).stdout.trim();
const admin = fileURLToPath(new URL('../',import.meta.url));
test('private nginx gates storage assets and API while public onboarding returns 404', async t => {
  const dir = await mkdtemp(join(tmpdir(),'rf-storage-routes-'));
  const name = 'rf-storage-routes-' + randomUUID();
  t.after(() => rm(dir,{recursive:true,force:true}));
  async function fixture(file, port) {
    return (await readFile(join(admin,'nginx',file),'utf8'))
      .replace(/listen (?:10\.77\.0\.1:)?443 ssl/g,'listen ' + port)
      .replace(/listen 10\.77\.0\.1:/g,'listen ')
      .replace(/^\s*ssl_(?:certificate|certificate_key|protocols) .*?;/gm,'')
      .replace('/etc/nginx/snippets/roommate-admin-public.conf','/tmp/public.inc')
      .replaceAll('/opt/roommate-finder/admin/panel','/tmp/panel');
  }
  const config = 'events {} http { include /etc/nginx/mime.types; ' + await fixture('private.conf',8443) +
    await fixture('public-https.conf',8444) +
    'server { listen 127.0.0.1:9088; location = /internal/web-access { if ($http_cookie != "fixture=admin") { return 403; } return 204; } ' +
    'location = /api/storage/status { return 200 "fixture coordinator"; } } }';
  await writeFile(join(dir,'nginx.conf'),config);
  await docker('create','--name',name,'-p','127.0.0.1::8443','-p','127.0.0.1::8444',
    'nginx:1.30.8-alpine','nginx','-g','daemon off;','-c','/tmp/nginx.conf');
  t.after(()=>docker('rm','-fv',name));
  await docker('cp',join(dir,'nginx.conf'),name+':/tmp/nginx.conf');
  await docker('cp',join(admin,'nginx','public.conf'),name+':/tmp/public.inc');
  await docker('cp',join(admin,'panel'),name+':/tmp/panel');
  await docker('start',name);
  const stage='http://'+await docker('port',name,'8443/tcp'), pub='http://'+await docker('port',name,'8444/tcp');
  for (const path of ['/admin/storage','/storage.js','/storage.css','/api/storage/status']) {
    assert.equal((await fetch(pub+path,{headers:{host:'admin.roommatefinder.eu'}})).status,404);
    const headers={host:'admin.roommatefinder.staging'};
    assert.equal((await fetch(stage+path,{headers})).status,403);
    const response=await fetch(stage+path,{headers:{...headers,cookie:'fixture=admin'}});
    assert.equal(response.status,200,path);
    if(path==='/admin/storage') assert.match(await response.text(),/<h1>Storage<\/h1>/);
  }
});
