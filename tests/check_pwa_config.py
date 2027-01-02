"""R33 branding and per-device reminder consent on loopback. No outbound pushes."""
import base64
import json
import secrets
import struct
import zlib

from check_gates import Client, fixture, site_dir


def icon(size):
    """Generate a truecolor PNG with metadata that must not be published."""
    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))

    pixels = (b'\0' + b'\x14\x80\x70' * size) * size
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
           + chunk(b'tEXt', b'Comment\0private-test-metadata')
           + chunk(b'IDAT', zlib.compress(pixels)) + chunk(b'IEND', b''))
    return 'data:image/png;base64,' + base64.b64encode(png).decode('ascii')


def manifest(guest):
    response, payload = guest.request('manifest.php')
    assert response.getheader('Content-Type').startswith('application/manifest+json')
    assert not response.getheader('Set-Cookie')
    data = json.loads(payload)
    assert data['scope'] == data['start_url'] == './' and data['display'] == 'standalone'
    assert {'./#quick-meal', './#quick-photo', './#workout'} <= {item['url'] for item in data['shortcuts']}
    assert 'notifications' not in data and 'revision' not in data
    return data


def check(site):
    with fixture(site) as (db, port):
        guest, admin, member = Client(port), Client(port), Client(port)

        def register(client, name):
            return client.api('register', dict(name=name, email=name.lower() + '@example.test',
                                               password=secrets.token_hex(18)))['user']['id']

        aid, uid = register(admin, 'Owner'), register(member, 'Member')
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?', (aid,))
        db.commit()
        for action in ('admin-pwa', 'admin-pwa-save'):
            guest.api(action, code=401)
            member.api(action, code=403)
        initial = manifest(guest)
        old = admin.api('admin-pwa')['pwa']
        assert not old['notifications'] and not old['customIcon']
        images = {str(size): icon(size) for size in (180, 192, 512)}
        save = 'admin-pwa-save'
        update = dict(old, name='Fitness QA', shortName='Fit QA', theme='#145670', icon=images)
        admin.request('fitness-api.php?action=' + save, update, 403, {'X-CSRF-Token': 'invalid'})
        admin.api(save, dict(update, theme='red'), 422)
        admin.api(save, dict(update, icon={**images, '192': images['180']}), 422)
        assert admin.api('admin-pwa')['pwa'] == old
        saved = admin.api(save, update)['pwa']
        assert saved['customIcon'] and saved['revision'] != old['revision']
        admin.api(save, update, 409)
        published = manifest(guest)
        assert published['name'] == update['name'] and published['theme_color'] == update['theme']
        assert published['icons'] != initial['icons']
        for size in images:
            response, photo = guest.request('app-icon.php?size=' + size)
            assert response.getheader('Content-Type') == 'image/png' and not response.getheader('Set-Cookie')
            assert struct.unpack('>II', photo[16:24]) == (int(size), int(size))
            assert b'private-test-metadata' not in photo
        print('PASS protected branding, stale edits, public manifest, three validated icons and metadata removal')

        guest.request('fitness-reminders.php', code=404)
        guest.api('push-status', code=401)
        # Only subscribe, inspect and revoke. Never invoke push-test or the scheduler.
        endpoint = 'https://fcm.googleapis.com/fcm/send/' + secrets.token_urlsafe(48)
        fields = dict(account=uid, endpoint=endpoint, time='16:30', zone='America/Phoenix')
        state = member.api('push-status')
        assert not state['enabled'] and not state['subscribed'] and not state['publicKey']
        assert 'command' not in state and 'lastRun' not in state
        member.api('push-subscribe', fields, 403)
        enabled = admin.api(save, dict(saved, notifications=True, icon=None))['pwa']
        assert not enabled['customIcon'] and manifest(guest)['icons'] == initial['icons']
        member.api('push-subscribe', dict(fields, account=aid), 409)
        member.api('push-subscribe', dict(fields, endpoint='https://example.test/unsupported'), 422)
        member.api('push-subscribe', dict(fields, time='25:00'), 422)
        on = member.api('push-subscribe', fields)
        assert on['subscribed'] and on['time'] == fields['time'] and on['zone'] == fields['zone']
        assert 'endpoint' not in on and not admin.api('push-status', dict(endpoint=endpoint))['subscribed']
        admin.api('push-unsubscribe', dict(endpoint=endpoint))
        assert member.api('push-status', fields)['subscribed']
        member.api('push-subscribe', dict(fields, time='17:00'))
        rows = db.execute('SELECT owner,content FROM fit_push_devices').fetchall()
        assert len(rows) == 1 and rows[0][0] == uid and endpoint not in rows[0][1]
        member.api('logout', dict(pushEndpoint=endpoint))
        assert db.execute('SELECT COUNT(*) FROM fit_push_devices').fetchone()[0] == 0
        member.api('push-status', code=401)
        print('PASS reminders disabled by default, explicit enrollment, device isolation, time update and logout')


if __name__ == '__main__':
    check(site_dir())
