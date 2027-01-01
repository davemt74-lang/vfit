"""Test member-only access and invitation pairing against a temporary local install."""
import json
import os
import secrets
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing, contextmanager
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from pathlib import Path

SCHEMA = """
CREATE TABLE fit_users(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE COLLATE NOCASE NOT NULL,
 password_hash TEXT, admin INTEGER NOT NULL DEFAULT 0, vp3_id TEXT UNIQUE,
 mode TEXT NOT NULL DEFAULT 'training',created INTEGER NOT NULL, last_login INTEGER NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,disabled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE fit_installed(done INTEGER PRIMARY KEY,site TEXT, owner TEXT);
INSERT INTO fit_installed VALUES(1,'qa','seed');
CREATE TABLE fit_limits(k TEXT PRIMARY KEY,tries INTEGER NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE fit_vp3(singleton INTEGER PRIMARY KEY,client TEXT NOT NULL,secret TEXT NOT NULL,shared INTEGER NOT NULL DEFAULT 0);
"""


def site_dir():
    root = Path(__file__).resolve().parents[1]
    app = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root / 'dist' / 'site'
    if not (app / 'studio.php').is_file():
        raise SystemExit(f'No assembled Fitness site at {app}. Run the build or pass the site directory.')
    if not __debug__:
        raise SystemExit('Enable Python assertions before running the checks.')
    return app


@contextmanager
def fixture(app):
    """Bind to loopback and keep session files, test data and relay packets outside the web root."""
    with tempfile.TemporaryDirectory(prefix='vfit-') as td, \
            closing(sqlite3.connect(Path(td) / 'fitness.sqlite')) as db:
        (Path(td) / 'encryption.key').write_text(secrets.token_hex(32))
        db.executescript(SCHEMA)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        env = {**os.environ, 'FITNESS_DATA_DIR': td, 'TMPDIR': td}
        cmd = [os.environ.get('PHP_BINARY') or 'php', '-S', f'127.0.0.1:{port}', '-t', str(app)]
        with subprocess.Popen(cmd, env=env, stderr=subprocess.DEVNULL) as server:
            try:
                for _ in range(100):
                    if server.poll() is not None:
                        raise RuntimeError('PHP test server exited during startup')
                    with socket.socket() as sock:
                        if sock.connect_ex(('127.0.0.1', port)) == 0:
                            break
                    time.sleep(0.05)
                else:
                    raise RuntimeError('PHP test server failed to start')
                yield (db, port)
            finally:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()


class Client:
    def __init__(self, port):
        self.port = port
        self.cookie = ''
        self.csrf = ''
        self.api('session')

    def request(self, uri, payload=None, code=200, extra=None, method=None):
        c = HTTPConnection('127.0.0.1', self.port, timeout=12)
        headers = {'Cookie': self.cookie}
        if payload is not None:
            headers.update({'Origin': 'http://127.0.0.1:' + str(self.port), 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json', 'X-CSRF-Token': self.csrf, 'X-VP3-Fitness': '9'})
        c.request(method or ('GET' if payload is None else 'POST'), '/' + uri, body=None if payload is None else json.dumps(payload), headers={**headers, **(extra or {})})
        r = c.getresponse()
        b = r.read()
        c.close()
        if r.getheader('Set-Cookie'):
            cookies = SimpleCookie(r.getheader('Set-Cookie'))
            self.cookie = cookies.output(header='', attrs=[]).strip()
        assert r.status == code, (uri, r.status, code)
        return (r, b)

    def api(self, action, data=None, code=200):
        r, b = self.request('fitness-api.php?action=' + action, None if action == 'session' else data or {}, code)
        out = json.loads(b)
        self.csrf = out.get('csrf', self.csrf)
        return out

    def motion(self, op, code=200, **kw):
        r, b = self.request('vp3-motion.php', dict(op=op, **kw), code)
        return json.loads(b)


def run(app):
    with fixture(app) as (db, port):
        a = Client(port)
        guest = Client(port)
        other = Client(port)
        r, b = a.request('studio.html?mode=workout')
        assert len(b) < 3000 and b'location.replace' in b and (b'fitnessBuild' not in b)

        def signed_out(c):
            for m in ('training', 'workout', 'coach'):
                r, b = c.request('studio.php?mode=' + m, code=303)
                assert r.getheader('Location') == './#login' and (not b) and ('no-store' in r.getheader('Cache-Control'))
            r, b = c.request('studio.php?mode=coach', code=401, extra={'Sec-Fetch-Dest': 'iframe'})
            assert b'fitness-expired' in b and b'fitnessBuild' not in b
            c.request('studio.php', payload={}, code=405)
            c.request('studio.php', method='HEAD', code=303)
            for op in ['phone-new', 'phone-accept', 'phone-receive', 'phone-close', 'phone-poll', 'cloud-list', 'admin-users', 'body-list', 'journal-list', 'reports-status', 'ai-review']:
                c.api(op, code=401)
            for op in ('create', 'read', 'close'):
                c.motion(op, 401)
        signed_out(guest)
        print('PASS signed-out direct, iframe, legacy URL, private feature APIs, phone and coach host gates')

        def register(c, mail):
            data = dict(name='Example', email=mail, password=secrets.token_hex(16), mode='coach')
            user = c.api('register', data)['user']
            assert user and (not user['admin'])
            return (user['id'], data)
        uid, credentials = register(a, 'one@example.test')
        second_id, _ = register(other, 'two@example.test')
        a.api('admin-users', code=403)
        a.motion('create',403)
        a.api('cloud-examples',{'account':uid},403)
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?',(uid,))
        db.commit()
        for client in (guest, a):
            _, denied = client.request('studio-view.php', code=404)
            assert not denied
        expected = (app / 'studio-view.php').read_bytes().split(b'?>\n', 1)[1]
        assert expected.startswith(b'<!doctype html>') and b'<?' not in expected
        for m in ('training', 'workout', 'coach'):
            r, b = a.request('studio.php?mode=' + m, extra={'Sec-Fetch-Dest': 'document'}, code=303)
            assert r.getheader('Location') == './#' + m and (not b)
            r, b = a.request('studio.php?mode=' + m)
            assert b == expected
            r, b = a.request('studio.php?mode=' + m, extra={'Sec-Fetch-Dest': 'iframe'})
            assert b == expected and b'window.fitnessBuild=' in b
            assert 'no-store' in r.getheader('Cache-Control') and 'private' in r.getheader('Cache-Control')
            assert r.getheader('X-Frame-Options') == 'SAMEORIGIN' and "frame-ancestors 'self'" in r.getheader('Content-Security-Policy')
        print('PASS all 3 administrator modes streamed byte-for-byte with private cache and frame restrictions')
        inv = a.api('phone-new', {'offer': 'pose17'})
        key = {k: inv[k] for k in ['id', 'invite']}
        info = guest.api('phone-offer', key)
        assert info['offer'] == 'pose17'
        join = guest.api('phone-join', dict(**key, answer='pose17'))
        ident = {'id': key['id']}
        other.api('phone-poll', ident, 403)
        answer = a.api('phone-poll', ident)
        assert answer['code'] == join['code']
        a.api('phone-accept', dict(**ident, code=join['code']))
        assert guest.api('phone-status', ident)['accepted']
        guest.api('phone-send', dict(**ident, seq=1, packet='a' * 60))
        assert a.api('phone-receive', ident)['packet'] == 'a' * 60
        a.api('phone-close', ident)
        guest.api('phone-status', ident, 410)
        print('PASS phone QR invite, join, accept, isolated motion packet, close')
        room = a.motion('create')
        host = {'id': room['id'], 'key': room['owner']}
        invite = {'id': room['id'], 'key': room['guest'], 'client': secrets.token_hex(24)}
        guest.motion('join', **invite)
        guest.motion('post', **invite, frame='b' * 50)
        assert a.motion('read', **host)['frame'] == 'b' * 50
        other.motion('read', 403, **host)
        other.motion('close', 403, **host)
        guest.motion('leave', **invite)
        a.motion('close', **host)
        print('PASS remote coach invitation, guest pose, host-only reads, close')
        old_cookie = a.cookie
        a.api('logout')
        signed_out(a)
        a.cookie = old_cookie
        a.request('studio.php', code=303)
        a.api('session')
        a.api('login', credentials)
        a.request('studio.php', method='HEAD')
        db.execute('UPDATE fit_users SET disabled=1 WHERE id=?', (uid,))
        db.commit()
        assert not a.api('session')['user']
        signed_out(a)
        db.execute('UPDATE fit_users SET version=version+1 WHERE id=?', (second_id,))
        db.commit()
        other.request('studio.php', code=303)
        print('PASS logout and prior cookie, re-login, suspension, version invalidation')


if __name__ == '__main__':
    run(site_dir())
