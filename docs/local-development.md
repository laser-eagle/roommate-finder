# Run Roommate Finder locally

Start the web app, backend services, and developer tools from the repository root.

## First-time setup

With Git and Python 3.10 or later installed, run the setup command from the repository root. [Development setup](../README.md#development-setup)

```sh
python setup.py
```

Open a new terminal if setup installed tools, start Docker with Linux containers, and build the services.

```sh
pnpm build
```

## Start the stack

```sh
pnpm dev
```

The launcher starts the local databases and Mailpit, runs the services with PM2, and starts the developer tools. On first startup, the local HTTPS setup can ask for permission to configure hostnames and certificate trust.

Open the [web app](https://roommatefinder.local/) to use the application. Open the [Developer panel](https://admin.roommatefinder.local/) to inspect services and request traces. Registration emails appear in [Mailpit](http://127.0.0.1:38025/).

## Local HTTPS certificates on Windows

**Roommate Finder Local Development CA** is the certificate authority (CA) that signs the certificate for `roommatefinder.local`. Setup installs the public CA in **Trusted Root Certification Authorities** for the current Windows user. The CA itself is self-signed. The website certificate lists the local CA as its issuer.

**Roommate Finder VPN Enrollment CA** signs certificates for VPN enrollment and private staging services. Older Windows installations used a self-signed website certificate for local development.

### Firefox certificate warning

1. On the warning page, select **Advanced**. Open the certificate details. [How to view a certificate in Firefox](https://support.mozilla.org/en-US/kb/secure-website-certificate)
2. Check the website certificate. Its **Subject** common name is `roommatefinder.local`. Its **Issuer** common name is **Roommate Finder Local Development CA**.
3. If the website certificate names itself as issuer, run `pnpm dev:panel` from the repository root. This updates local certificate trust and loads the new certificate into the HTTPS listener.
4. If Firefox was open during certificate installation or renewal, exit Firefox completely. Reopen [the local website](https://roommatefinder.local/) in your regular Firefox profile. The homepage opens without a security exception.

If the warning persists, check HTTPS from PowerShell with the local stack running. This command tells Node.js to use the Windows trust store.

```powershell
node --use-system-ca -e "fetch('https://roommatefinder.local/').then(r => console.log('HTTP', r.status))"
```

`HTTP 200` means Node.js accepted the certificate and the homepage responded. If Node.js reports a certificate error, run `pnpm dev:panel` under the Windows account you use for Firefox. If the command succeeds but Firefox still warns, check whether your Firefox profile trusts third-party roots from Windows. Keep certificate validation enabled. [Firefox certificate trust settings](https://support.mozilla.org/en-US/kb/automatically-trust-third-party-certificates)

## Verify a change

After editing the web app, run `pnpm --filter web build` and refresh `https://roommatefinder.local/`.

After editing a backend service, rebuild the affected package. For example, to rebuild Accounts and check the running services, use these commands.

```sh
pnpm --filter accounts build
pnpm exec pm2 status
```

To follow a request across services, use the [registration guide](service-design/registration.md) or choose a [browser authentication workflow](../services/authentication/docs/flowcharts/authentication-process.md).

## Record workflow videos

Watch the [workflow videos](workflow-videos/index.html) to see registration, email activation, sign-in, housing search, saved homes, and sign-in email changes. To make a new set with Firefox in Win11VM, follow the [workflow recording guide](../tools/workflow-videos/README.md).

## Stop the stack

```sh
pnpm dev:stop
```
