"""Check public onboarding without requesting a real developer's token."""
import json
import secrets
import urllib.error
import urllib.request

ORIGIN = 'https://admin.roommatefinder.eu'


def request(path, data=None, headers=None):
    req = urllib.request.Request(ORIGIN + path, data=data, headers=headers or {})
    try:
        response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.read(), response.headers


def main():
    status, page, headers = request('/')
    assert status == 200 and b'id="token-request"' in page
    assert "connect-src 'self'" in headers.get('Content-Security-Policy', '')
    assert headers.get('Strict-Transport-Security')
    for asset in ('enrollment.css', 'enrollment.js'):
        assert request('/admin/' + asset)[0] == 200
    print('PASS: HTTPS onboarding page, security headers, and form assets')
    for path in ('/panel/index.html', '/admin/panel/index.html', '/api/vpn/state', '/api/traces', '/admin/traces', '/traces.js',
                 '/api/vpn/login', '/v1/enroll', '/admin/install.py'):
        assert request(path)[0] == 404, 'Private route exposed: ' + path
    print('PASS: private panel and APIs remain inaccessible')
    for platform in ('Windows',):
        req = urllib.request.Request(ORIGIN + '/admin/downloads/RoommateVPN-' + platform + '.zip', method='HEAD')
        with urllib.request.urlopen(req, timeout=15) as response:
            assert response.status == 200 and 'attachment' in response.headers.get('Content-Disposition', '')
    manifest = json.loads(request('/admin/downloads/SHA256SUMS.json')[1])
    assert set(manifest) == {'RoommateVPN-Windows.zip'}
    for platform in ('macOS', 'Linux'):
        assert request('/admin/downloads/RoommateVPN-' + platform + '.zip')[0] == 404
        assert platform.encode() not in page
    print('PASS: Windows download only; unverified installers are not published')
    # Reserved, random address cannot produce mail or enroll a real developer.
    data = json.dumps({'email': 'onboarding-' + secrets.token_hex(8) + '@example.invalid'}).encode()
    headers = {'Content-Type': 'application/json', 'X-Requested-With': 'RoommateEnrollment'}
    assert request('/admin/request-token', data, headers)[0] == 403
    assert request('/admin/request-token', data, {**headers, 'Origin': 'https://other.invalid'})[0] == 403
    assert request('/admin/request-token')[0] == 403
    status, body, _ = request('/admin/request-token', data, {**headers, 'Origin': ORIGIN})
    assert status == 200
    result = json.loads(body)
    assert set(result) == {'message'} and 'eligible' in result['message']
    print('PASS: same-origin token request, generic response, and cross-origin rejection')


if __name__ == '__main__':
    main()
