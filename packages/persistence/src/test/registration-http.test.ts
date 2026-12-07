import test from 'node:test';
import assert from 'node:assert/strict';
import {NestFactory} from '@nestjs/core';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {createHash, generateKeyPairSync, sign} from 'node:crypto';
import {repository} from '../dev/workspace.js';
import {serviceIdentities} from './service-identities.js';
import {postgresFixture,uuid} from './helpers.js';

const load=(path:string)=>import(pathToFileURL(join(repository,path)).href);
test('public HTTP registration provisions Profiles and Authentication over authenticated binary Protobuf and retries safely', {timeout:60000}, async t=>{
  const pg=await postgresFixture();
  const names=['AUTHORIZATION_URL','SERVICE_CONTEXT_PRIVATE_KEY','SERVICE_CONTEXT_PUBLIC_KEYS','POSTGRES_RUNTIME_URL','ACCOUNT_EMAIL_PROOF_SECRET','ACCOUNTS_HTTP_URL','PROFILES_RPC_URL','AUTHENTICATION_RPC_URL','GOOGLE_SIGNUP_ENABLED','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','REGISTRATION_PUBLIC_ORIGIN'];
  const before=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const apps=[];
  const messages = new Map<string, string[]>();
  let wireType='',authWireType='',profileCredential='';
  try {
    const identities = serviceIdentities(['gateway', 'accounts', 'authentication', 'profiles']);
    const gatewaySigner = identities.signer('gateway');
    const accountsSigner = identities.signer('accounts');
    async function delegated(audience: string) {
      const parent = await identities.verifier('accounts')('Bearer ' + await gatewaySigner.service('accounts'));
      return accountsSigner.delegate(audience, parent);
    }
    process.env.POSTGRES_RUNTIME_URL = pg.url;
    process.env.ACCOUNT_EMAIL_PROOF_SECRET = 'isolated-email-proof-test-secret-at-least-32-characters';
    identities.activate('accounts');
    const authorization = await NestFactory.create((await load('services/authorization/dist/app.module.js')).AppModule,
      { logger: false, abortOnError: false });
    const edges = new Map<string, string>();
    const reader = authorization.get((await load('services/authorization/dist/graph-reader.js')).GraphReader);
    t.mock.method(reader, 'hasRelationship', async (from: string, type: string, to: string) =>
      type === 'owned_by' && edges.get(from) === to);
    apps.push(authorization);
    await authorization.listen(0, '127.0.0.1');
    process.env.AUTHORIZATION_URL = await authorization.getUrl();
    identities.activate('profiles');
    const profileModule=await load('services/profiles/dist/app.module.js');
    const profiles=await NestFactory.create(profileModule.AppModule,{logger:false,abortOnError:false});apps.push(profiles);
    profiles.use((request:any,_response:any,next:()=>void)=>{
      if (request.url.includes('EnsurePersonalProfile')) {
        wireType = request.headers['content-type'];
        profileCredential = request.headers.authorization;
      }
      next();
    });
    (await load('services/profiles/dist/profiles-rpc.js')).configureProfilesRpc(profiles);
    await profiles.listen(0,'127.0.0.1');
    const profileUrl=await profiles.getUrl();process.env.PROFILES_RPC_URL=profileUrl;
    identities.activate('authentication');
    const authentication=await NestFactory.create((await load('services/authentication/dist/app.module.js')).AppModule,{logger:false,abortOnError:false});apps.push(authentication);
    authentication.use((request:any,_response:any,next:()=>void)=>{
      if (request.url.includes('EnsurePasswordCredential')) authWireType=request.headers['content-type'];next();
    });
    (await load('services/authentication/dist/authentication-rpc.js')).configureAuthenticationRpc(authentication);
    await authentication.listen(0,'127.0.0.1');const authUrl=await authentication.getUrl();process.env.AUTHENTICATION_RPC_URL=authUrl;
    identities.activate('accounts');
    const accounts=await NestFactory.create((await load('services/accounts/dist/app.module.js')).AppModule,{logger:false,abortOnError:false});apps.push(accounts);
    const mailer=accounts.get((await load('services/accounts/dist/email/activation-mailer.js')).ActivationMailer);
    mailer.send=async (email:string, token:string) => messages.set(email,[...(messages.get(email) ?? []), token]);
    await accounts.listen(0,'127.0.0.1');process.env.ACCOUNTS_HTTP_URL=await accounts.getUrl();
    identities.activate('gateway');
    const gateway=await NestFactory.create((await load('services/gateway/dist/app.module.js')).AppModule,{logger:false,abortOnError:false});apps.push(gateway);
    await gateway.listen(0,'127.0.0.1');const publicUrl=await gateway.getUrl();
    delete process.env.SERVICE_CONTEXT_PRIVATE_KEY; // Each running app captured only its own signing key.
    process.env.REGISTRATION_PUBLIC_ORIGIN=publicUrl;
    const post=(body:unknown,key:string=uuid())=>fetch(publicUrl+'/registration',{method:'POST',headers:{'content-type':'application/json','idempotency-key':key},body:JSON.stringify(body)});
    const key=uuid(),body={email:' New.Person@Example.Test ',fullName:'Person Name',roles:['renter','landlord'],password:'A long test passphrase 🏠'};
    const capture = t.mock.method(console, 'log', () => {});
    let response=await post(body,key);assert.equal(response.status,202,await response.clone().text());
    const traceId = response.headers.get('x-trace-id');
    assert.match(traceId ?? '', /^[0-9a-f]{32}$/);
    const lines = capture.mock.calls.map(call => String(call.arguments[0])).filter(line => line.startsWith('{'));
    capture.mock.restore();
    const events = lines.map(line => JSON.parse(line)).filter(event => event.traceId === traceId);
    assert.ok(events.some(event => event.event === 'http.request.completed' && event.status === 202));
    for (const service of ['accounts', 'authentication', 'profiles']) {
      assert.ok(events.some(event => event.service === 'authorization' && event.audience === service && event.event === 'policy.evaluated' && event.outcome === 'allow'), service);
    }
    assert.ok(events.some(event => event.service === 'authorization' && event.audience === 'profiles' && event.caller === 'accounts' &&
      event.origin === 'gateway' && event.action === 'provision' && event.rule === 'rule 1'));
    assert.ok(profileCredential);
    const output = lines.join('\n');
    for (const value of [body.email.trim(), body.password, body.fullName, profileCredential]) assert.ok(!output.includes(value));
    const created=await response.json();assert.equal(created.status,'pending_activation');
    assert.deepEqual(Object.keys(created).sort(),['accountUuid','personalProfileUuid','status','uuid']);
    assert.equal(wireType,'application/proto');assert.equal(authWireType,'application/proto');
    const forwarded = await identities.verifier('profiles')(profileCredential);
    assert.equal(forwarded.origin, 'gateway');
    assert.equal(forwarded.caller, 'accounts');
    assert.equal(forwarded.actor, null);
    const credential=(await pg.db.query<any>('SELECT * FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[created.accountUuid])).rows[0];
    assert.match(credential.password_hash,/^\$scrypt\$131072\$8\$1\$/);
    assert.equal(credential.registration_uuid,created.uuid);assert.equal(credential.credential_version,1);
    const principal=(await pg.db.query<any>('SELECT * FROM auth.auth_principal WHERE account_uuid=$1',[created.accountUuid])).rows[0];
    assert.ok(Number.isSafeInteger(principal.id));assert.ok(Number.isSafeInteger(credential.id));assert.equal(credential.principal_id,principal.id);assert.equal(principal.account_uuid,created.accountUuid);assert.equal(principal.provisioning_status,'pending');assert.equal(principal.failed_login_count,0);
    assert.equal((await pg.db.query<any>('SELECT count(*)::int n FROM auth.account_session')).rows[0].n,0);
    const storedRequest=(await pg.db.query<any>('SELECT * FROM accounts.registration_request WHERE uuid=$1',[created.uuid])).rows[0];
    assert.ok(!JSON.stringify(storedRequest).includes(body.password));assert.ok(!JSON.stringify(storedRequest).includes(credential.password_hash));
    const steps=(await pg.db.query<any>('SELECT * FROM accounts.provisioning_step WHERE registration_id=$1',[storedRequest.id])).rows;
    assert.equal(steps.length,2);assert.ok(steps.every(step=>step.status==='completed'));

    const profile=(await pg.db.query<any>('SELECT * FROM profiles.personal_profile WHERE uuid=$1',[created.personalProfileUuid])).rows[0];
    assert.equal(profile.full_name,'Person Name');assert.ok(Number.isSafeInteger(profile.id));assert.equal(profile.account_uuid,created.accountUuid);
    const account=(await pg.db.query<any>('SELECT * FROM accounts.account WHERE uuid=$1',[created.accountUuid])).rows[0];
    assert.equal(account.status,'pending');assert.ok(Number.isSafeInteger(account.id));assert.equal(account.uuid,created.accountUuid);
    assert.equal(Object.hasOwn(account,'personal_profile_uuid'),false);
    const roles=(await pg.db.query<any>('SELECT * FROM accounts.account_role WHERE account_id=$1',[account.id])).rows;
    assert.equal(roles.length,2);assert.ok(roles.every(role=>role.status==='pending'));
    const email=(await pg.db.query<any>('SELECT * FROM accounts.account_email WHERE account_id=$1',[account.id])).rows[0];
    assert.equal(email.normalized_email,'new.person@example.test');assert.equal(email.verified_at,null);
    assert.equal((await pg.db.query<any>("SELECT column_name FROM information_schema.columns WHERE table_schema='accounts' AND table_name='registration_request' AND column_name='full_name'")).rows.length,0);
    response=await post(body,key);assert.equal(response.status,202);assert.deepEqual(await response.json(),created);
    assert.equal(messages.get('new.person@example.test')?.length,1);
    assert.equal((await post({...body,fullName:'Changed'},key)).status,409);
    assert.equal((await post({...body,roles:['admin']})).status,400);
    assert.equal((await post({...body,password:'short'})).status,400);
    assert.equal((await post({...body,password:''})).status,400);
    assert.equal((await post({...body,password:'x'.repeat(129)})).status,400);
    assert.equal((await post({...body,password:'Different long password'},key)).status,409);
    assert.equal((await post({...body,unexpected:'unknown'})).status,400);
    assert.equal((await pg.db.query<any>('SELECT password_hash FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[created.accountUuid])).rows[0].password_hash,credential.password_hash);

    assert.equal((await post({...body,email:'bad'})).status,400);
    assert.equal((await post(body,'short')).status,400);
    assert.equal((await post(body)).status,409);
    response=await fetch(process.env.ACCOUNTS_HTTP_URL+'/registration',{method:'POST',headers:{'content-type':'application/json','idempotency-key':uuid()},body:JSON.stringify(body)});
    assert.equal(response.status,401);
    response=await fetch(profileUrl+'/roommate.v1.ProfilesService/EnsurePersonalProfile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({accountUuid:uuid()})});
    assert.equal(response.status,401);
    const retryKey=uuid(),retryBody={...body,email:'retry@example.test'};
    process.env.PROFILES_RPC_URL='http://127.0.0.1:1';
    assert.equal((await post(retryBody,retryKey)).status,503);
    const request=(await pg.db.query<any>('SELECT * FROM accounts.registration_request WHERE idempotency_key=$1',[retryKey])).rows[0];
    assert.equal((await pg.db.query<any>('SELECT * FROM accounts.account WHERE uuid=$1',[request.account_uuid])).rows.length,0);
    process.env.PROFILES_RPC_URL=profileUrl;
    response=await post(retryBody,retryKey);assert.equal(response.status,202);
    assert.equal((await response.json()).accountUuid,request.account_uuid);
    assert.equal((await pg.db.query<any>('SELECT count(*)::int n FROM profiles.personal_profile WHERE account_uuid=$1',[request.account_uuid])).rows[0].n,1);
    // Authentication can fail after account/profile creation. The same key resumes that reserved account.
    const authRetryKey=uuid(),authRetryBody={email:'auth-retry@example.test',fullName:body.fullName,password:body.password};
    process.env.AUTHENTICATION_RPC_URL='http://127.0.0.1:1';
    assert.equal((await post(authRetryBody,authRetryKey)).status,503);
    const authRequest=(await pg.db.query<any>('SELECT * FROM accounts.registration_request WHERE idempotency_key=$1',[authRetryKey])).rows[0];
    assert.equal((await pg.db.query<any>('SELECT status FROM accounts.account WHERE uuid=$1',[authRequest.account_uuid])).rows[0].status,'pending');
    assert.equal((await pg.db.query<any>('SELECT * FROM auth.auth_principal WHERE account_uuid=$1',[authRequest.account_uuid])).rows.length,0);
    const failedSteps=(await pg.db.query<any>('SELECT step_name,status FROM accounts.provisioning_step WHERE registration_id=$1 ORDER BY step_name',[authRequest.id])).rows;
    assert.deepEqual(failedSteps,[{step_name:'account_and_profile',status:'completed'},{step_name:'password_credential',status:'failed'}]);
    process.env.AUTHENTICATION_RPC_URL=authUrl;
    response=await post({...authRetryBody,roles:[]},authRetryKey);assert.equal(response.status,202);
    const registered = await response.json();
    assert.equal(registered.accountUuid,authRequest.account_uuid);
    const assignedRoles = await pg.db.query('SELECT role_code FROM accounts.account_role WHERE account_id=(SELECT id FROM accounts.account WHERE uuid=$1)', [registered.accountUuid]);
    assert.deepEqual(assignedRoles.rows, []);
    edges.set('Profile/' + registered.personalProfileUuid, 'Account/' + registered.accountUuid);
    const secondCredential=(await pg.db.query<any>('SELECT * FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[authRequest.account_uuid])).rows[0];
    assert.notEqual(secondCredential.password_hash,credential.password_hash);

    // Simulate losing the Authentication response after its transaction commits.
    const authClient=accounts.get((await load('services/accounts/dist/registration/authentication-client.js')).AuthenticationClient);
    const ensure=authClient.ensurePasswordCredential.bind(authClient);
    authClient.ensurePasswordCredential=async (...args:any[])=>{await ensure(...args);throw new Error('Simulated lost response');};
    const lostKey=uuid(),lostBody={...body,email:'lost-response@example.test'};
    response=await post(lostBody,lostKey);assert.equal(response.status,503);
    authClient.ensurePasswordCredential=ensure;
    const lostRequest=(await pg.db.query<any>('SELECT * FROM accounts.registration_request WHERE idempotency_key=$1',[lostKey])).rows[0];
    const committed=(await pg.db.query<any>('SELECT * FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[lostRequest.account_uuid])).rows[0];
    response=await post(lostBody,lostKey);assert.equal(response.status,202);assert.equal((await response.json()).accountUuid,lostRequest.account_uuid);
    assert.deepEqual((await pg.db.query<any>('SELECT * FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[lostRequest.account_uuid])).rows[0],committed);

    const directAuth = await delegated('authentication');
    const rpc=(input:unknown,token:string=directAuth)=>fetch(authUrl+'/roommate.v1.AuthenticationService/EnsurePasswordCredential',{
      method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(input),
    });
    const credentialInput={accountUuid:created.accountUuid,registrationUuid:created.uuid,password:body.password};
    assert.equal((await rpc(credentialInput,'')).status,401);
    assert.equal((await rpc(credentialInput, await gatewaySigner.service('authentication'))).status,403);
    assert.equal((await rpc(credentialInput, await accountsSigner.service('authentication'))).status,200);
    assert.equal((await rpc({...credentialInput,accountUuid:String(account.id)})).status,400);
    assert.equal((await rpc({...credentialInput,registrationUuid:String(storedRequest.id)})).status,400);
    const invalidProfile=await fetch(profileUrl+'/roommate.v1.ProfilesService/EnsurePersonalProfile',{
      method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+await delegated('profiles')},body:JSON.stringify({accountUuid:String(account.id)}),
    });
    assert.equal(invalidProfile.status,400);
    assert.equal((await rpc({...credentialInput,password:'short'})).status,400);
    assert.equal((await rpc({...credentialInput,registrationUuid:uuid()})).status,409);
    const conflictingId=uuid();
    assert.equal((await rpc({...credentialInput,accountUuid:conflictingId})).status,409);
    assert.equal((await pg.db.query<any>('SELECT * FROM auth.auth_principal WHERE account_uuid=$1',[conflictingId])).rows.length,0);
    await pg.db.query("UPDATE auth.auth_principal SET provisioning_status='ready',failed_login_count=3 WHERE account_uuid=$1",[created.accountUuid]);
    assert.equal((await rpc(credentialInput)).status,409);
    assert.equal((await pg.db.query<any>('SELECT failed_login_count FROM auth.auth_principal WHERE account_uuid=$1',[created.accountUuid])).rows[0].failed_login_count,3);
    assert.equal((await pg.db.query<any>('SELECT password_hash FROM auth.password_credential WHERE principal_id=(SELECT id FROM auth.auth_principal WHERE account_uuid=$1)',[created.accountUuid])).rows[0].password_hash,credential.password_hash);

    const verify = (token: string) => fetch(`${publicUrl}/registration/verify-email`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }),
    });
    const authRetryToken = messages.get(authRetryBody.email)?.[0];
    assert.ok(authRetryToken);
    const login = (email: string, password: string, cookie?: string) => fetch(`${publicUrl}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: publicUrl, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ email, password }),
    });
    const current = (cookie?: string) => fetch(`${publicUrl}/auth/session`, { headers: cookie ? { cookie } : {} });
    const logout = (cookie: string, origin = publicUrl) => fetch(`${publicUrl}/auth/logout`, {
      method: 'POST', headers: { origin, cookie },
    });
    assert.equal((await current()).status, 401);
    const invalidPassword = await login(authRetryBody.email, 'Wrong password');
    const unknownEmail = await login('unknown-user@example.test', authRetryBody.password);
    assert.equal(invalidPassword.status, 401);
    assert.deepEqual(await invalidPassword.json(), await unknownEmail.json());

    const unverifiedLogin = await login(authRetryBody.email.toUpperCase(), authRetryBody.password);
    assert.equal(unverifiedLogin.status, 204, await unverifiedLogin.clone().text());
    const firstCookieHeader = unverifiedLogin.headers.get('set-cookie')!;
    assert.match(firstCookieHeader, /; HttpOnly/);
    assert.match(firstCookieHeader, /; SameSite=Lax/);
    const firstCookie = firstCookieHeader.split(';')[0];
    const tokenHash = createHash('sha256').update(firstCookie.slice('roommate_session='.length)).digest('hex');
    assert.equal((await pg.db.query<any>('SELECT count(*)::int n FROM auth.account_session WHERE token_hash=$1',[tokenHash])).rows[0].n,1);
    assert.deepEqual(await (await current(firstCookie)).json(), {
      accountUuid: authRequest.account_uuid, email: authRetryBody.email, fullName: authRetryBody.fullName, emailVerified: false,
      permissions: ['profile.updateFullName', 'emails.add', 'emails.read', 'emails.makePrimary'],
    });
    const emailListUrl = publicUrl + '/account/emails';
    assert.equal((await fetch(emailListUrl)).status, 401);
    const emailList = await fetch(emailListUrl, { headers: { cookie: firstCookie } });
    assert.equal(emailList.status, 200, await emailList.clone().text());
    const { emails } = await emailList.json();
    assert.deepEqual(emails.map(({ email, primary }) => ({ email, primary })), [
      { email: authRetryBody.email, primary: true },
    ]);
    const updateProfile = (headers: Record<string, string>) => fetch(profileUrl + '/roommate.v1.ProfilesService/UpdatePersonalProfileName', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ accountUuid: authRequest.account_uuid, fullName: 'Unauthorized change' }),
    });
    assert.equal((await updateProfile({ 'x-internal-token': 'old-service-credential' })).status, 401);
    assert.equal((await updateProfile({ authorization: 'Bearer ' + await gatewaySigner.actor('accounts', authRequest.account_uuid) })).status, 401);
    assert.equal((await updateProfile({ authorization: 'Bearer ' + await gatewaySigner.actor('profiles', uuid()) })).status, 403);
    assert.equal((await (await current(firstCookie)).json()).fullName, authRetryBody.fullName);
    const rename = await fetch(publicUrl + '/profile/name', {
      method: 'PATCH', headers: { cookie: firstCookie, origin: publicUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: ' New Profile Name ' }),
    });
    assert.equal(rename.status, 200, await rename.clone().text());
    assert.deepEqual(await rename.json(), { fullName: 'New Profile Name' });
    assert.equal((await (await current(firstCookie)).json()).fullName, 'New Profile Name');
    assert.equal((await verify('A'.repeat(43))).status,410);
    const challenge = (await pg.db.query<any>('SELECT token_hash,sent_at FROM accounts.activation_challenge WHERE registration_id=$1',[authRequest.id])).rows[0];
    assert.equal(challenge.token_hash,createHash('sha256').update(authRetryToken).digest('hex'));
    assert.ok(challenge.sent_at);
    const authenticationRpc = accounts.get((await load('services/accounts/dist/registration/authentication-client.js')).AuthenticationClient);
    const activate=authenticationRpc.activateRegistration.bind(authenticationRpc);
    authenticationRpc.activateRegistration=async()=>{throw new Error('Simulated unavailable Authentication');};
    assert.equal((await verify(authRetryToken)).status,503);
    await pg.db.query("UPDATE accounts.activation_challenge SET created_at=now()-interval '2 hours', expires_at=now()-interval '1 hour' WHERE registration_id=$1",[authRequest.id]);
    authenticationRpc.activateRegistration=activate;
    response=await verify(authRetryToken);
    assert.equal(response.status,200,await response.clone().text());
    assert.deepEqual(await response.json(),{status:'active'});
    const after = (await pg.db.query<any>(`SELECT a.status,e.verified_at,p.provisioning_status
      FROM accounts.account a JOIN accounts.account_email e ON e.id=a.primary_email_id
      JOIN auth.auth_principal p ON p.account_uuid=a.uuid WHERE a.uuid=$1`,[authRequest.account_uuid])).rows[0];
    assert.equal(after.status,'active');assert.ok(after.verified_at);assert.equal(after.provisioning_status,'ready');
    assert.equal((await verify(authRetryToken)).status,410);

    assert.equal((await (await current(firstCookie)).json()).emailVerified, true);
    assert.equal((await logout(firstCookie, 'https://unrelated.example.test')).status, 403);
    assert.equal((await current(firstCookie)).status, 200);
    const rotated = await login(authRetryBody.email, authRetryBody.password, firstCookie);
    assert.equal(rotated.status,204);
    const cookie = rotated.headers.get('set-cookie')!.split(';')[0];
    assert.equal((await current(firstCookie)).status,401);
    await pg.db.query("UPDATE accounts.account SET status='suspended' WHERE uuid=$1", [authRequest.account_uuid]);
    assert.equal((await current(cookie)).status,401);
    assert.equal((await login(authRetryBody.email, authRetryBody.password)).status,401);
    await pg.db.query("UPDATE accounts.account SET status='active' WHERE uuid=$1", [authRequest.account_uuid]);
    const signedOut = await logout(cookie);
    assert.equal(signedOut.status,204);
    assert.match(signedOut.headers.get('set-cookie')!, /^roommate_session=;/);
    assert.equal((await current(cookie)).status,401);

    for (let attempt = 0; attempt < 5; attempt++) assert.equal((await login(authRetryBody.email,'Wrong password')).status,401);
    assert.equal((await login(authRetryBody.email,authRetryBody.password)).status,401);
    await pg.db.query("UPDATE auth.auth_principal SET locked_until=now()-interval '1 second' WHERE account_uuid=$1", [authRequest.account_uuid]);
    assert.equal((await login(authRetryBody.email,authRetryBody.password)).status,204);

    await verifyGoogleSignup(gateway, publicUrl, pg, messages, verify);
  } finally {
    for (const app of apps.reverse()) await app.close();
    for (const name of names) {if (before[name]===undefined) delete process.env[name];else process.env[name]=before[name];}
    await pg.close();
  }
});

async function verifyGoogleSignup(gateway, url: string, pg, messages: Map<string, string[]>, verify: (token: string) => Promise<Response>) {
  const oidc = await load('services/gateway/node_modules/openid-client/build/index.js');
  const clientId = 'registration-google-test';
  const issuer = 'https://accounts.google.com';
  process.env.GOOGLE_CLIENT_ID = clientId;
  process.env.GOOGLE_CLIENT_SECRET = 'test-only-client-secret';
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = { ...publicKey.export({ format: 'jwk' }), kid: 'test' };
  const config = new oidc.Configuration({ issuer, authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/keys`, token_endpoint_auth_methods_supported: ['client_secret_post'],
    id_token_signing_alg_values_supported: ['RS256'], code_challenge_methods_supported: ['S256'] }, clientId, 'test-only-client-secret');
  oidc.enableNonRepudiationChecks(config);
  const subject = uuid();
  const email = 'oidc-registration@example.test';
  let nonce = '', challenge = '';
  config[oidc.customFetch] = async (input: string, options: { body?: URLSearchParams }) => {
    if (input.endsWith('/keys')) return Response.json({ keys: [key] });
    assert.equal(input,`${issuer}/token`);
    const form = new URLSearchParams(options.body);
    assert.equal(form.get('code'),'code-from-provider');
    assert.equal(createHash('sha256').update(form.get('code_verifier')!).digest('base64url'),challenge);
    assert.equal(form.get('redirect_uri'),`${url}/api/registration/oauth/google/callback`);
    const now = Math.floor(Date.now()/1000);
    const claims = { iss: issuer, aud: clientId, sub: subject, nonce, iat: now, exp: now+600, name:'OAuth Test', email, email_verified:true };
    const encoded = [{ alg:'RS256', kid:'test' }, claims].map((value) => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
    const id_token = `${encoded}.${sign('RSA-SHA256',Buffer.from(encoded),privateKey).toString('base64url')}`;
    return Response.json({ id_token, access_token:'test-access-token', token_type:'Bearer' });
  };
  const google = gateway.get((await load('services/gateway/dist/google-signup.js')).GoogleSignup);
  google.config = Promise.resolve(config);

  const options = () => fetch(`${url}/registration/options`);
  const begin = () => fetch(`${url}/registration/oauth/google`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({roles:[]}) });
  delete process.env.GOOGLE_SIGNUP_ENABLED;
  assert.deepEqual(await (await options()).json(), { google:false });
  assert.equal((await begin()).status,503);
  process.env.GOOGLE_SIGNUP_ENABLED = 'true';
  assert.deepEqual(await (await options()).json(), { google:true });
  const start = await begin();
  assert.equal(start.status,200,await start.clone().text());
  const authorization = new URL((await start.json()).authorizationUrl);
  assert.equal(authorization.origin,issuer);
  const cookie = start.headers.get('set-cookie')!.split(';')[0];
  nonce = authorization.searchParams.get('nonce')!;
  challenge = authorization.searchParams.get('code_challenge')!;
  const callback = `${url}/registration/oauth/google/callback?code=code-from-provider&state=${authorization.searchParams.get('state')}`;
  const finish = (withCookie: boolean) => fetch(callback, { redirect:'manual', headers: withCookie ? { cookie } : {} });
  process.env.GOOGLE_SIGNUP_ENABLED = 'false';
  assert.equal((await finish(true)).headers.get('location'),'/signup?google=failed');
  process.env.GOOGLE_SIGNUP_ENABLED = 'true';
  assert.equal((await finish(false)).headers.get('location'),'/signup?google=failed');
  const result = await finish(true);
  assert.equal(result.headers.get('location'),'/signup?google=check-email');
  assert.equal((await finish(true)).headers.get('location'),'/signup?google=failed');
  const identity = (await pg.db.query(`SELECT i.registration_uuid,p.provisioning_status,c.id as password_id
    FROM auth.oauth_identity i JOIN auth.auth_principal p ON p.id=i.principal_id
    LEFT JOIN auth.password_credential c ON c.principal_id=p.id WHERE i.subject=$1`,[subject])).rows[0];
  assert.equal(identity.provisioning_status,'pending');assert.equal(identity.password_id,null);
  const token = messages.get(email)?.[0];
  assert.ok(token);
  assert.equal((await verify(token)).status,200);
  assert.equal((await verify(token)).status,200);
  assert.equal((await pg.db.query(`SELECT p.provisioning_status FROM auth.oauth_identity i
    JOIN auth.auth_principal p ON p.id=i.principal_id WHERE i.registration_uuid=$1`,[identity.registration_uuid])).rows[0].provisioning_status,'ready');
}
