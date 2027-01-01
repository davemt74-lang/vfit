"""Check R26 membership rules using disposable Fitness sessions and the real PHP gate."""
import secrets

from check_gates import Client, fixture, site_dir


MODES = {
    'customer': {'workout'},
    'coach': {'workout', 'coach'},
    'trainer': {'training', 'workout'},
    'admin': {'training', 'workout', 'coach'},
}


def check_modes(client, role):
    user = client.api('session')['user']
    allowed = MODES[role]
    assert user['role'] == role
    assert user['admin'] is (role == 'admin')
    assert set(user['allowedModes']) == allowed and user['mode'] in allowed
    for mode in sorted(MODES['admin']):
        path = 'studio.php?mode=' + mode
        r, _ = client.request(path, extra={'Sec-Fetch-Dest': 'document'}, code=303)
        assert r.getheader('Location') == './#' + (mode if mode in allowed else 'home')
        r, _ = client.request(path, method='HEAD', code=200 if mode in allowed else 403,
                              extra={'Sec-Fetch-Dest': 'iframe'})
        assert 'no-store' in r.getheader('Cache-Control')
        if mode not in allowed:
            for headers in ({}, {'Sec-Fetch-Dest': 'iframe'}):
                _, data = client.request(path, code=403, extra=headers)
                assert len(data) < 1024 and b'fitnessBuild' not in data
        result = client.api('preference', {'mode': mode, 'admin': True, 'role': 'admin'})['user']
        assert result['role'] == role
        assert result['mode'] == (mode if mode in allowed else 'workout')


def run(app):
    with fixture(app) as (db, port):
        owner, member, other = Client(port), Client(port), Client(port)

        def register(client, name):
            credentials = dict(name=name, email=name.lower() + '@example.test',
                               password=secrets.token_hex(16))
            result = client.api('register', dict(credentials, role='admin', admin=True,
                                                 allowedModes=['training'], mode='training'))['user']
            assert result['role'] == 'customer' and not result['admin']
            assert result['mode'] == 'workout' and result['allowedModes'] == ['workout']
            return result['id'], credentials

        admin_id, _ = register(owner, 'Owner')
        uid, credentials = register(member, 'Member')
        second, _ = register(other, 'Other')
        # Mimic an R25 site without a role table, including old start-mode preferences.
        db.execute('DROP TABLE fit_member_roles')
        db.execute("UPDATE fit_users SET admin=1,mode='training' WHERE id=?", (admin_id,))
        db.execute("UPDATE fit_users SET mode='training' WHERE id=?", (uid,))
        db.execute('UPDATE fit_installed SET owner=?', (admin_id,))
        db.commit()
        assert owner.api('session')['user']['role'] == 'admin'
        assert member.api('session')['user']['mode'] == 'workout'
        users = {row['id']: row for row in owner.api('admin-users')['users']}
        assert users[admin_id]['owner'] and not users[uid]['owner']
        assert users[uid]['role'] == 'customer' and users[uid]['mode'] == 'workout'
        print('PASS R25 upgrade, owner access, registration defaults and legacy preferences')

        for payload in ({}, {'package': 'report23'}):
            assert 'archive' not in owner.api('admin-bridge', payload, code=404)
        _, contents = owner.request('vp3-bridge.php', code=410)
        assert not contents
        print('PASS obsolete Cloud downloads retired for both package requests and direct access')

        def change(client, target, old, new, expected=200):
            result = client.api('admin-role', dict(id=target, role=new, previousRole=old), code=expected)
            if expected == 200:
                assert result['id'] == target and result['role'] == new

        change(owner, admin_id, 'admin', 'customer', 400)
        change(owner, uid, 'customer', 'superadmin', 422)
        change(owner, uid, 'customer', 'customer', 409)
        change(owner, uid, 'trainer', 'coach', 409)
        owner.api('admin-access', {'id': second, 'disabled': True})
        change(owner, second, 'customer', 'coach', 409)
        for query in ['?mode=unknown', '?mode=training&mode=workout', '?mode[]=workout', '']:
            member.request('studio.php' + query, code=403, extra={'Sec-Fetch-Dest': 'iframe'})
        print('PASS self, suspended, stale and invalid role changes blocked, ambiguous modes refused')

        previous = 'customer'
        check_modes(member, previous)
        for role in ['coach', 'trainer', 'admin', 'customer']:
            if previous != 'admin':
                change(member, second, 'customer', 'admin', 403)
            change(owner, uid, previous, role)
            assert member.api('session')['user'] is None
            member.request('studio.php?mode=workout', code=401, extra={'Sec-Fetch-Dest': 'iframe'})
            member.api('login', credentials)
            check_modes(member, role)
            if role == 'admin':
                change(member, admin_id, 'admin', 'customer', 403)
            else:
                member.api('admin-users', code=403)
            users = {row['id']: row for row in owner.api('admin-users')['users']}
            assert users[uid]['role'] == role
            previous = role
        assert db.execute('SELECT COUNT(*) FROM fit_member_roles').fetchone()[0] == 0
        print('PASS role assignments, studio gates, session invalidation and protected owner')


if __name__ == '__main__':
    run(site_dir())
