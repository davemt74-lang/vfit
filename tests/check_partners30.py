"""Partner enrollment, separate consent and one-record-per-member API checks."""
import json
import secrets
import time
from check_gates import Client, fixture, site_dir

KEY = 'vp3.fitness.r4.sessions'


def run_pair(db, port):
    def register(name):
        client = Client(port)
        user = client.api('register', dict(name=name, email=secrets.token_hex(10)+'@example.test',
                                         password=secrets.token_hex(18), mode='workout'))['user']
        client.uid = user['id']
        return client

    def call(c, op, status=200, **args):
        return c.api('partners30-'+op, {'account': c.uid, **args}, status)

    def journal(c):
        return c.api('journal-list', dict(account=c.uid))['items'].get(KEY, dict(rows=[], version=0))

    a, b, c = [register(name) for name in ('Host A', 'Member B', 'Member C')]
    guest = Client(port)
    guest.api('partners30-inbox', {}, 401)
    guest.api('partners30-join', dict(account=b.uid, code='ABCD1234CCCC', consent=True), 401)
    guest.api('partners30-invite', dict(account=a.uid, mode='workout', session=secrets.token_hex(16)), 401)
    a.request('fitness-api.php?action=partners30-inbox', dict(account=a.uid), 403, {'X-CSRF-Token': 'stale'})
    a.api('partners30-inbox', dict(account=b.uid), 409)
    call(a, 'invite', 403, mode='coach', session=secrets.token_hex(16))
    call(a, 'invite', 403, mode='training', session=secrets.token_hex(16))
    call(a, 'invite', 422, mode='workout', session='bad')
    assert call(a, 'host', mode='workout', session=secrets.token_hex(16))['state'] == 'guest'
    assert journal(a)['rows'] == journal(b)['rows'] == []
    print('PASS guest has no partner capability, enrollment requires CSRF and matching member, Workout only by default')

    def pair(host=a, mode='workout'):
        key = dict(mode=mode, session=secrets.token_hex(16))
        invite = call(host, 'invite', **key)
        assert invite['state'] == 'invited'
        assert invite == call(host, 'invite', **key)  # re-open without rotating a live invitation
        claim = dict(code=invite['code'], consent=True)
        call(host, 'join', 404, **claim)
        call(b, 'join', 422, **dict(claim, consent=False))
        check = call(b, 'join', **claim)
        assert check['state'] == 'confirm'
        call(c, 'join', 404, **claim)
        assert call(c, 'inbox')['items'] == []
        assert call(b, 'inbox')['items'] == [dict((k,v) for k,v in check.items() if k != 'ok')]
        challenge = call(host, 'host', **key)
        assert challenge['match'] == check['match'] and 'code' not in challenge
        signed = dict(key, id=invite['id'])
        call(host, 'finish', 409, **signed, seconds=20, reps=5)
        call(host, 'confirm', 409, **signed, match='wrong')
        if mode == 'workout':
            call(c, 'confirm', 409, **signed, match=challenge['match'])
        assert call(host, 'confirm', **signed, match=challenge['match'])['state'] == 'joined'
        assert call(host, 'host', **key)['state'] == 'joined'
        assert call(b, 'inbox')['items'][0]['state'] == 'joined'
        return signed

    link = pair()
    b.api('admin-users', {}, 403)
    b.request('studio.php?mode=coach', code=403, extra={'Sec-Fetch-Dest': 'iframe'})
    b.request('studio.php?mode=training', code=403, extra={'Sec-Fetch-Dest': 'iframe'})
    assert not call(a, 'inbox')['items']
    print('PASS one-time invite, host verifies a matching code, no role escalation or cross-member visibility')

    own = dict(id=secrets.token_hex(12), start=int(time.time()*1000)-50000, kind=1, workspace='workout',
               total=30, plan='Private A', partner30=True, reps30=8, moves=[['Own activity', 30]], goals=[],
               active=[0]*24, sustained=[0]*24, longest=[0]*24)
    a.api('journal-save', dict(account=a.uid, key=KEY, version=0, rows=[own]))
    finish = dict(link, seconds=27.25, reps=7)
    call(a, 'finish', 422, **finish, media='video')
    call(a, 'finish', 422, **finish, calories=42)
    call(a, 'finish', 422, **dict(finish, seconds=-1))
    call(a, 'finish', 422, **dict(finish, reps=1201))
    call(a, 'finish', 422, **dict(finish, reps=True))
    call(a, 'finish', 409, **dict(finish, id=secrets.token_hex(16)))
    call(c, 'finish', 409, **finish)
    pending = call(a, 'finish', **finish)
    assert pending['state'] == 'pending'
    assert call(a, 'finish', **dict(finish, seconds=900, reps=123)) == pending
    assert journal(b)['rows'] == []  # proposal is not a workout
    review = call(b, 'inbox')['items'][0]
    assert review['seconds'] == 27.25 and review['reps'] == 7
    assert a.uid not in json.dumps(review) and link['session'] not in json.dumps(review)
    approval = dict(id=link['id'], consent=True, reps=6, activity='light')
    call(a, 'approve', 404, **approval)
    call(c, 'approve', 404, **approval)
    call(b, 'approve', 422, **dict(approval, consent=False))
    call(b, 'approve', 422, **dict(approval, reps=-1))
    call(b, 'approve', 422, **approval, recipient=a.uid)
    call(b, 'approve', 422, **approval)  # no profile
    assert not journal(b)['rows']
    for user, mass in ((a, 95), (b, 67)):
        user.api('body-save', dict(account=user.uid, version=0, profile={'mass': mass}))
    result = call(b, 'approve', **approval)
    assert result['state'] == 'saved'
    assert call(b, 'approve', **dict(approval, reps=82)) == result
    assert call(a, 'finish', **finish)['state'] == 'saved'
    assert not call(b, 'inbox')['items']
    assert journal(a)['rows'] == [own]
    history = journal(b)
    assert history['version'] == 1 and len(history['rows']) == 1
    entry, = history['rows']
    assert entry['reps30'] == 6 and entry['partner30'] and entry['total'] == 27.25
    assert entry['energy'] == [[0, round(2.8*67*27.25/3600, 3), 'light']]
    assert all(s not in json.dumps(entry) for s in (link['session'], link['id'], a.uid, b.uid, 'Private A'))
    assert not journal(c)['rows']
    call(a, 'revoke', 409, **link)
    call(b, 'decline', 409, id=link['id'])
    b.api('journal-save', dict(account=b.uid, key=KEY, rows=[], version=0), 409)
    b.api('journal-save', dict(account=b.uid, key=KEY, rows=[dict(entry, excluded28=True)], version=1))
    assert call(b, 'approve', **approval)['state'] == 'saved'
    assert journal(b)['rows'] == [dict(entry, excluded28=True)]
    print('PASS separate A=8 and B=6 records, recipient-only correction, own estimate, duplicate finish and approval, exclusion survives stale writes')

    for action in ('decline', 'revoke', 'cancel', 'leave', 'empty'):
        link=pair()
        if action == 'leave':
            assert call(b, 'decline', id=link['id'])['state'] == 'declined'
            call(a, 'finish', 409, **link, seconds=23, reps=5)
        elif action == 'empty':
            assert call(a, 'finish', **link, seconds=0, reps=0)['state'] == 'empty'
        else:
            assert call(a, 'finish', **link, seconds=23, reps=5)['state'] == 'pending'
            if db is not None:
                box = db.execute('SELECT proposal FROM fit_partners30 WHERE ticket=?', (link['id'],)).fetchone()[0]
                assert box.startswith('v1.') and '"reps"' not in box
            if action == 'cancel':
                sent, = call(a, 'inbox')['sent']
                assert set(sent) == {'id', 'state', 'started'} and sent['state'] == 'pending'
                call(b, 'cancel', 404, id=link['id'])
                call(c, 'cancel', 404, id=link['id'])
                call(a, 'cancel', id=link['id'])
            elif action == 'decline':
                call(b, action, id=link['id'])
            else:
                call(a, action, **link)
        call(b, 'approve', 409, **dict(approval, id=link['id']))
        assert not call(b, 'inbox')['items']
        assert journal(b)['version'] == 2 and journal(a)['version'] == 1
        if db is not None:
            assert db.execute('SELECT proposal FROM fit_partners30 WHERE ticket=?', (link['id'],)).fetchone() == (None,)
    print('PASS decline before or after finish, delayed approval blocked after withdrawal, no credit for visible-only time')

    link=pair()
    assert call(a,'finish',**link,seconds=0,reps=2)['state']=='pending'
    count_only=dict(approval,id=link['id'],reps=2,activity='none')
    call(b,'approve',422,**dict(count_only,activity='light'))
    call(b,'approve',422,**dict(count_only,reps=0))
    assert call(b,'approve',**count_only)['state']=='saved'
    assert call(b,'approve',**count_only)['state']=='saved'
    count_row,=[row for row in journal(b)['rows'] if row['total']==0]
    assert count_row['reps30']==2 and 'energy' not in count_row
    assert not call(b,'inbox')['items']
    print('PASS explicit count-only approval adds no fictional time or energy')

    if db is not None:
        db.execute("INSERT INTO fit_member_roles(user_id,member_role) VALUES(?,'coach')", (a.uid,))
        db.commit()
        link=pair(mode='coach')
        call(a, 'finish', **link, seconds=12, reps=3)
        db.execute('DELETE FROM fit_member_roles WHERE user_id=?',(a.uid,))
        db.commit()
        call(b, 'approve', 409, **dict(approval, id=link['id']))
        assert not call(b, 'inbox')['items']
        link=pair()
        db.execute('UPDATE fit_partners30 SET expires=0 WHERE ticket=?',(link['id'],))
        db.commit()
        call(a, 'finish', 409, **link, seconds=23, reps=5)
        link=pair()
        db.execute('UPDATE fit_users SET version=version+1 WHERE id=?', (b.uid,))
        db.commit()
        call(a, 'finish', 409, **link, seconds=23, reps=5)
        call(b, 'inbox', 403)  # version change rotated the session CSRF
        print('PASS Coach downgrade, expiry and recipient credential reset prevent stale partner credit')


if __name__ == '__main__':
    with fixture(site_dir()) as (database, port):
        run_pair(database, port)
