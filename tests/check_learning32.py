"""Private learning is independent of the journal, Training and Specialist."""
from secrets import token_hex
from check_gates import Client, fixture, site_dir


def run_learning(db, port):
    def account(name):
        c = Client(port)
        data = dict(name=name, email=token_hex(8)+'@example.test', password=token_hex(16), mode='workout')
        c.uid = c.api('register', data)['user']['id']
        other = Client(port)
        other.uid = other.api('login', dict(email=data['email'], password=data['password']))['user']['id']
        assert other.uid == c.uid
        return c, other

    a, second = account('Account A')
    b, stale = account('Account B')
    cue = dict(drill='Squat', range=45, tempo=2.5, side='legs', station='partner')
    sample = dict(cue, workout='my-workout', id='rep-001', start=1, end=3.5)

    def learn(client, op='read', code=200, category='pairs', **fields):
        return client.api('learning32-'+op, {'account': client.uid, 'category': category, **fields}, code)

    guest = Client(port)
    guest.api('learning32-read', dict(account=a.uid, category='pairs'), 401)
    assert not learn(a)['enabled'] and not learn(b)['rows']
    learn(b, 'read', 409, account=a.uid)
    initial = dict(consent=True, rows=[sample], version=0)
    learn(a, 'enable', 403, **dict(initial, consent=False))
    learn(a, 'save', 409, **initial)
    for row in (dict(sample, image='private'), dict(sample, side='other'), dict(sample, station='video'),
                dict(sample, person='B'), dict(sample, tempo=False), dict(sample, end=0)):
        learn(a, 'enable', 422, **dict(initial, rows=[row]))
    learn(a, 'enable', 422, **dict(initial, rows=[sample, sample]))
    learn(a, 'enable', 422, **dict(initial, rows=[sample]*73))
    assert learn(a, 'enable', **initial)['version'] == 1
    assert learn(second)['rows'] == [sample] and not learn(b)['rows']
    if db is not None:
        saved, = db.execute("SELECT content FROM fit_learning32 WHERE owner=? AND category='pairs'", (a.uid,)).fetchone()
        assert saved.startswith('v1.') and 'my-workout' not in saved
    assert learn(second, 'save', version=1, rows=[], consent=True)['version'] == 2
    learn(a, 'save', 409, **dict(initial, version=1))
    assert not learn(a)['rows']
    assert not learn(a, 'delete', version=2, consent=True)['enabled']
    learn(second, 'save', 409, **dict(initial, version=2))
    learn(second, 'save', 409, **dict(initial, version=3))
    learn(second, 'enable', 409, **initial)
    assert learn(a)['version'] == 3
    room = dict(id=token_hex(16), name='Studio', width=5, depth=4, items=[['Chair', 'c1', [2, 1]]],
                boundary=[[0, 0], [5, 0], [5, 4], [0, 4]], revision=1)
    load = dict(name='Blue', lb=10)
    move = dict(seq=[[0]*20]*9, station='frame', seconds=1.5, lb=[0, 10], targets=[1, 4], name='Lift')
    corrected = dict(name='Lift', id='local-1', frames=[[i/5]+[0]*7 for i in range(6)], hold=False)
    for name, entry in [('rooms', room), ('loads', load), ('movesChair', move), ('correctFrame', corrected)]:
        learn(a, 'enable', 422, name, **dict(initial, rows=[dict(entry, camera='raw')]))
        assert learn(a, 'enable', 200, name, **dict(initial, rows=[entry]))['version'] == 1
        assert learn(second, category=name)['rows'] == [entry]
        assert not learn(b, category=name)['rows']
    learn(a, 'save', 422, 'rooms', consent=True, version=1, rows=[dict(room, items=[['Person', 'A', [1, 1]]])])
    for polygon in ([[0, 0], [3, 2], [0, 2], [3, 0]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 1]]):
        learn(a, 'save', 422, 'rooms', consent=True, version=1, rows=[dict(room, boundary=polygon)])
    learn(a, 'save', 422, 'loads', consent=True, version=1, rows=[dict(load, sample=[0]*10)])
    assert not a.api('journal-list', dict(account=a.uid))['items']
    print('PASS private learning consent, encrypted storage, stale browser, tombstone, category isolation and payload allowlists')

    def partner(c, op, expected=200, **data):
        return c.api('partners30-'+op, dict(account=c.uid, **data), expected)

    for consent in (False, True):
        session = dict(mode='workout', session=token_hex(16))
        link = partner(a, 'invite', **session)
        approval = partner(b, 'join', code=link['code'], consent=True, learn32=consent)
        args = dict(session, id=link['id'])
        joined = partner(a, 'confirm', **args, match=approval['match'])
        assert joined.get('learn32', False) == consent
        if not consent:
            partner(a, 'finish', 403, **args, seconds=0, reps=1, cues32=[cue])
            partner(b, 'decline', id=args['id'])
            continue
        partner(a, 'finish', 422, **args, seconds=0, reps=1, cues32=[dict(cue, identity='A')])
        assert 'cues32' not in partner(a, 'finish', **args, seconds=0, reps=1, cues32=[cue])
        assert partner(b, 'inbox')['items'][0]['cues32'] == [cue]
        assert 'cues32' not in partner(a, 'inbox')['sent'][0]
        save = dict(id=args['id'], consent=True, reps=1, activity='none')
        result = partner(b, 'approve', **save)
        assert result['workout32'].startswith('p30-')
        assert 'workout32' not in partner(b, 'approve', **save)
        record, = b.api('journal-list', dict(account=b.uid))['items']['vp3.fitness.r4.sessions']['rows']
        assert record['total'] == 0 and record['reps30'] == 1 and record['id'] == result['workout32']
        assert not {'cues32', 'range', 'tempo'}.intersection(record)
        assert not learn(b)['enabled'] and not learn(a)['rows']
    if db is not None:
        db.execute('UPDATE fit_users SET version=version+1 WHERE id=?', (b.uid,))
        db.commit()
        learn(stale, 'enable', 403, **initial)
    a.api('logout', {})
    learn(a, 'read', 401)
    print('PASS member B private rep review, count-only history, no implicit learning or duplicate approvals, credential change and logout')


if __name__ == '__main__':
    with fixture(site_dir()) as (database, port):
        run_learning(database, port)
