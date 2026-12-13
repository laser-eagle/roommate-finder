"""Check public webmail access controls without sending email."""
import argparse
from html.parser import HTMLParser
import http.cookiejar
import json
from pathlib import Path
import re
import urllib.error
import urllib.parse
import urllib.request

ORIGIN = 'https://mail.roommatefinder.eu'


class Inputs(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.values = {}
        self.feed(body)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'input' and attrs.get('name'):
            self.values[attrs['name']] = attrs.get('value', '')


def client():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar)), jar


def request(opener, path='/', data=None):
    url = path if path.startswith('http') else ORIGIN + path
    encoded = urllib.parse.urlencode(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=encoded)
    try:
        response = opener.open(req, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.read().decode('utf-8', errors='replace'), response.headers, response.url


def main(credentials, negative=False):
    opener, jar = client()
    status, body, headers, _ = request(opener)
    assert status == 200 and 'rcmloginuser' in body, 'Login page unavailable'
    assert 'includeSubDomains' not in headers.get('Strict-Transport-Security', '')
    assert headers.get('X-Content-Type-Options') == 'nosniff'
    assert 'no-store' in headers.get('Cache-Control', '')
    cookie = next(item for item in jar if item.name == 'rfmail_session')
    assert cookie.secure and cookie.has_nonstandard_attr('HttpOnly')
    assert cookie.get_nonstandard_attr('SameSite') == 'Lax'
    assert all(urllib.parse.urljoin(ORIGIN, url).startswith(ORIGIN + '/')
               for url in re.findall(r'(?:src|href)="([^"]+)"', body)
               if not url.startswith(('#', 'javascript:')))
    _, _, _, target = request(opener, 'http://mail.roommatefinder.eu/')
    assert target.startswith(ORIGIN), 'HTTP does not redirect to HTTPS'
    for path in ('/config/config.inc.php', '/installer.php', '/installer/', '/.git/config',
                 '/SQL/sqlite.initial.sql', '/bin/gc.sh', '/vendor/autoload.php',
                 '/static.php/config/config.inc.php', '/static.php/plugins/roommate_branding/roommate_branding.php'):
        status, _, _, _ = request(opener, path)
        assert status in (403, 404), f'Private path accessible: {path}'
    print('PASS: HTTPS, private cookies, local assets, and private-file restrictions')
    if negative:
        values = Inputs(body).values
        values.update(_user='admin@roommatefinder.eu', _pass='invalid-webmail-check-password')
        _, denied, _, _ = request(opener, '/?_task=login', values)
        assert 'rcmloginuser' in denied, 'Invalid password accepted'
        print('PASS: incorrect password rejected')
    passwords = json.loads(Path(credentials).read_text())['accounts']
    for name in ('admin', 'vpn'):
        account = name + '@roommatefinder.eu'
        opener, _ = client()
        _, page, _, _ = request(opener)
        values = Inputs(page).values
        values.update(_user=account, _pass=passwords[account])
        if negative and name == 'admin':
            values['_token'] = 'invalid-csrf-token'
            status, rejected, _, _ = request(opener, '/?_task=login', values)
            assert status in (400, 403) or 'rcmloginuser' in rejected, 'CSRF token not enforced'
            print('PASS: invalid CSRF token rejected')
            # A rejected token can replace the anonymous session.
            _, page, _, _ = request(opener)
            values = Inputs(page).values
            values.update(_user=account, _pass=passwords[account])
        _, mailbox, _, _ = request(opener, '/?_task=login', values)
        assert 'rcmloginuser' not in mailbox and account in mailbox, f'{name} login failed'
        token = re.search(r'"request_token":"([^"]+)"', mailbox)
        assert token, 'Authenticated request token missing'
        _, _, _, _ = request(opener, '/?_task=logout&_token=' + token[1])
        _, logged_out, _, _ = request(opener, '/?_task=mail')
        assert 'rcmloginuser' in logged_out, 'Logout did not invalidate session'
        print(f'PASS: {name} login and logout')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--credentials', required=True)
    parser.add_argument('--negative', action='store_true', help='Adds two failures. Avoid repeated runs within ten minutes.')
    args = parser.parse_args()
    main(args.credentials, args.negative)
