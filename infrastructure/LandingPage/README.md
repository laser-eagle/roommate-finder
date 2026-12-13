# Server landing page

Nginx serves a static HTML page that displays only `Roommate Finder`.
The page uses HTTP port 80 and requires no application process.
The server must already have nginx installed and running.

Copy this directory to `/opt/roommate-finder/infrastructure/LandingPage` on the server.
Run the installer as root:

```sh
cd /opt/roommate-finder/infrastructure/LandingPage
bash install.sh
```

The installer copies the HTML to `/var/www/roommate-finder/index.html`.
It installs `/etc/nginx/conf.d/roommate-landing.conf` and disables the standard Ubuntu welcome site.
It checks the nginx configuration before reloading nginx.
The VPN enrollment and administration configurations remain separate.

Open [the landing page](http://164.92.93.199/) to view the result.
HTTPS is not configured for this placeholder.
