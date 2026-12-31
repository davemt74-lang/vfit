"""Coach scheduling integration tests against a disposable Fitness install."""
import json
import os
import secrets
import socket
import sqlite3
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from threading import Barrier
from zoneinfo import ZoneInfo

from check_gates import Client, fixture, site_dir


def register(port, name):
    client = Client(port)
    credentials = dict(name=name, email=name.lower() + '@example.test', password=secrets.token_hex(16))
    uid = client.api('register', credentials)['user']['id']
    return client, uid, credentials


def request(profile, start, **changes):
    return dict(dict(name='Taylor Member', email='member@example.test', phone='+1 623-555-5432',
                     message='First coaching session', zone='America/New_York',
                     token=secrets.token_hex(16), website='', version=profile['version'],
                     coachId=profile['id'], start=start, minutes=30, format='virtual'), **changes)


def move(client, row, action, code=200, **changes):
    result = client.api('schedule-change', dict(id=row['id'], version=row['version'], action=action, **changes), code)
    return result.get('booking')


def book(client, profile, start, code=200, **changes):
    return client.api('schedule-book', request(profile, start, **changes), code).get('booking')


def save(client, p, code=200, **changes):
    return client.api('schedule-save', dict(profile=dict(p, **changes)), code).get('profile')


def check_race(app, db, port, profile, start):
    """Two independent PHP servers share the same SQLite file, racing for one slot."""
    directory = str(Path(db.execute('PRAGMA database_list').fetchone()[2]).parent)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        mirror = sock.getsockname()[1]
    cmd = [os.environ.get('PHP_BINARY') or 'php', '-S', f'127.0.0.1:{mirror}', '-t', str(app)]
    env = {**os.environ, 'FITNESS_DATA_DIR': directory, 'TMPDIR': directory}
    with subprocess.Popen(cmd, env=env, stderr=subprocess.DEVNULL) as server:
        try:
            for _ in range(80):
                with socket.socket() as sock:
                    if sock.connect_ex(('127.0.0.1', mirror)) == 0:
                        break
                time.sleep(.05)
            barrier = Barrier(2)

            def claim(n):
                c = Client([port, mirror][n])
                payload = request(profile, start + n * 900, email=f'race{n}@example.test')
                barrier.wait(timeout=5)
                try:
                    c.api('schedule-book', payload)
                except AssertionError as e:
                    assert e.args[0][1] == 409, e
                    return 'occupied'
                return 'booked'

            with ThreadPoolExecutor(2) as pool:
                assert sorted(pool.map(claim, [0, 1])) == ['booked', 'occupied']
        finally:
            server.terminate()
    print('PASS concurrent overlapping reservations on two independent PHP servers')


def check_dst(coach, p, guest):
    # At least one of these regions normally changes clocks within 180 days.
    # Compare advertised slots with all actual quarter hours on that day,
    # including both occurrences of the repeated hour in autumn.
    for name in ('America/New_York', 'Europe/London', 'Australia/Sydney', 'Pacific/Auckland'):
        z = ZoneInfo(name)
        today = datetime.now(z).replace(hour=0, minute=0, second=0, microsecond=0)
        for delta in range(2, 180):
            d = today + timedelta(days=delta)
            if d.utcoffset() == (d + timedelta(days=1)).utcoffset():
                continue
            date = d.date().isoformat()
            profile = save(coach, p, zone=name, notice=0, horizon=180, step=15, buffer=0,
                           services=[dict(minutes=15, cents=None)], weekly=[],
                           exceptions=[dict(date=date, windows=[dict(start='00:00', end='05:00')])])
            slots = guest.api('schedule-slots', dict(coachId=p['id'], date=date, days=1,
                              zone=name, format='virtual', minutes=15))['slots']
            expected = list(range(int(d.timestamp()), int(d.replace(hour=5).timestamp()), 900))
            assert [s['start'] for s in slots] == expected
            assert len(expected) in (16, 24)
            print('PASS local daylight saving transition, time zone and slot arithmetic')
            return profile
    raise AssertionError('No daylight saving test case inside booking window')


def check(app):
    with fixture(app) as (db, port):
        guest = Client(port)
        assert not guest.api('schedule-directory')['coaches']
        admin, aid, _ = register(port, 'Manager')
        coach, cid, credentials = register(port, 'Coach')
        member, mid, _ = register(port, 'Member')
        visitor, _, _ = register(port, 'Visitor')
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?', (aid,))
        db.commit()
        admin.api('admin-role', dict(id=cid, previousRole='customer', role='coach'))
        coach.api('session')
        coach.api('login', credentials)
        for action in ('schedule-list', 'schedule-change', 'schedule-profile', 'schedule-save'):
            guest.api(action, code=401)
        for action in ('schedule-profile', 'schedule-save'):
            member.api(action, code=403)
        member.api('schedule-list', dict(scope='coach'), 403)
        coach.api('schedule-list', dict(scope='admin'), 403)
        guest.request('fitness-api.php?action=schedule-book', {}, 403, {'X-CSRF-Token': ''})
        p = coach.api('schedule-profile')['profile']
        assert p['id'] == cid and not p['published'] and p['version'] == 0
        print('PASS upgrade, CSRF, private-by-default profile and role gates')

        tz = ZoneInfo('America/Phoenix')
        first = (datetime.now(tz) + timedelta(days=4)).replace(hour=9, minute=0, second=0, microsecond=0)
        t = int(first.timestamp())
        dates = [(first + timedelta(days=i)).date().isoformat() for i in range(8)]
        hours = [dict(day=day, start=a, end=b) for day in range(7)
                 for a, b in [('09:00', '11:00'), ('14:00', '16:00')]]
        exceptions = [dict(date=dates[1], windows=[]),
                      dict(date=dates[2], windows=[dict(start='10:00', end='11:00')])]
        services = [dict(minutes=30, cents=3600), dict(minutes=60, cents=None)]
        for bad in [dict(id=aid), dict(published=True), dict(zone='Invalid'), dict(photo='https://example.test/fake'),
                    dict(notice=169), dict(buffer=-1), dict(horizon=181), dict(step=45), dict(formats=['test']),
                    dict(weekly=hours + [hours[0]]), dict(weekly=[dict(day=1, start='10:10', end='11:00')]),
                    dict(exceptions=[dict(date='2029-02-29', windows=[])]),
                    dict(services=[dict(minutes=17)]), dict(services=[dict(minutes=30, cents=-1)]),
                    dict(services=[services[0]] * 2)]:
            save(coach, p, 422, **bad)
        p = save(coach, p, name='Alex Coach', bio='Movement and strength', zone=tz.key,
                 services=services, weekly=hours, exceptions=exceptions, notice=1, buffer=15,
                 horizon=7, location='Phoenix', formats=['virtual', 'in_person'])
        assert not guest.api('schedule-directory')['coaches']
        old = p
        p = save(coach, p, published=True)
        save(coach, old, 409)
        assert coach.api('schedule-profile')['profile'] == p
        public = guest.api('schedule-directory')['coaches']
        assert len(public) == 1 and public[0]['id'] == cid
        assert not set(public[0]).intersection(['email', 'weekly', 'exceptions', 'sealed'])
        a = save(admin, admin.api('schedule-profile')['profile'], published=True,
                 weekly=hours, zone=tz.key, autoConfirm=True)
        q = dict(coachId=cid, format='virtual', date=dates[0], days=1, zone=tz.key, minutes=30)

        def slots(client=guest, **params):
            return client.api('schedule-slots', dict(q, **params))['slots']

        starts = lambda **params: [s['start'] for s in slots(**params)]
        assert starts() == [t + i * 900 for i in [*range(7), *range(20, 27)]]
        assert not starts(date=dates[1]) and not starts(date=dates[7])
        assert starts(date=dates[2]) == [t + 2 * 86400 + 3600 + n * 900 for n in range(3)]
        assert starts(zone='Asia/Tokyo', date=dates[1])[0] == t
        assert len(starts(minutes=60)) == 10
        assert not starts(minutes=45)
        assert {s['coachId'] for s in slots(coachId='any')} == {cid, aid}
        assert not slots(coach)
        print('PASS publication, public directory, dates off, overrides, split shifts, any coach and viewer zones')

        for bad in [dict(cents=1), dict(owner=mid), dict(website='bot'), dict(email='bad'),
                    dict(token='bad'), dict(phone='123'), dict(message='x' * 1601)]:
            book(guest, p, t, 422, **bad)
        for unavailable in [t + 7 * 900, t + 86400, t + 7 * 86400, t - 10 * 86400]:
            book(guest, p, unavailable, 409)
        book(guest, p, t, 409, version=p['version'] - 1)
        submission = request(p, t, format='in_person')
        b = guest.api('schedule-book', submission)['booking']
        assert b['owner'] is None and b['status'] == 'pending' and b['location'] == 'Phoenix'
        assert b['cents'] == 3600 and 'digest' not in b
        assert guest.api('schedule-book', submission)['booking'] == b
        guest.api('schedule-book', dict(submission, name='New name'), 409)
        assert not member.api('schedule-list', dict(scope='mine'))['rows']
        move(member, b, 'cancel', 404)
        book(visitor, p, t + 900, 409)
        book(visitor, p, t + 1800, 409)
        assert starts()[0] == t + 2700
        b = move(coach, b, 'decline', reply='Unavailable')
        assert b['status'] == 'declined' and t in starts()
        move(coach, b, 'confirm', 409)
        print('PASS server-side pricing, stale quote, retry, guest isolation, overlap, break and release')

        b = book(member, p, t + 2700)
        assert b['owner'] == mid
        book(member, a, t + 2700, 409)
        assert t + 2700 not in starts(client=member, coachId=aid)
        assert t + 2700 in starts(client=visitor, coachId=aid)
        assert t + 900 not in starts()  # A new appointment also needs its own break before b.
        move(visitor, b, 'confirm', 404)
        move(member, b, 'confirm', 403)
        move(member, b, 'cancel', 403, reply='forged')
        b2 = move(coach, b, 'confirm', reply='Private meeting link')
        move(coach, b, 'cancel', 409)
        move(admin, b2, 'complete', 409)
        move(coach, b2, 'no_show', 409)
        assert member.api('schedule-list')['rows'] == [b2]
        assert not visitor.api('schedule-list', {'owner': mid})['rows']
        assert admin.api('schedule-list', dict(scope='admin'))['total'] == 2
        assert not admin.api('schedule-list', dict(scope='coach'))['rows']
        assert coach.api('schedule-list', dict(scope='coach', status='confirmed', **{'from': b2['start'],
                                 'until': b2['start'] + 1}))['rows'] == [b2]
        guest.api('schedule-slots', dict(q, bookingId=b2['id']), 401)
        visitor.api('schedule-slots', dict(q, bookingId=b2['id']), 404)
        assert t + 900 in starts(client=member, bookingId=b2['id'])
        p = save(coach, p, services=[dict(minutes=30, cents=4500)])
        b = move(member, b2, 'reschedule', start=t + 900)
        assert b['status'] == 'pending' and b['cents'] == 3600
        b = move(admin, b, 'confirm')
        b = move(coach, b, 'reply', reply='Updated meeting link')
        assert b['reply'] == 'Updated meeting link'
        b = move(member, b, 'cancel')
        assert b['status'] == 'cancelled'
        assert db.execute('SELECT COUNT(*) FROM fit_schedule_events WHERE booking_id=?', (b['id'],)).fetchone()[0] == b['version']
        table = json.dumps(db.execute('SELECT * FROM fit_schedule_bookings').fetchall())
        for value in ('member@example.test', 'Taylor Member', 'coaching session', 'meeting link'):
            assert value not in table
        print('PASS coach actions, customer ownership, cross-coach conflicts, rescheduling, audit and encryption')

        for event, state in [('no_show', 'no_show'), ('complete', 'completed')]:
            row = book(guest, a, t)
            assert row['status'] == 'confirmed'
            db.execute('UPDATE fit_schedule_bookings SET starts=starts-864000,ends=ends-864000,'
                       'blocked_until=blocked_until-864000 WHERE id=?', (row['id'],))
            db.commit()
            assert move(admin, row, event)['status'] == state
        if isinstance(db, sqlite3.Connection):
            check_race(app, db, port, p, t + 18000)
        # A repeated email cannot reserve every slot by changing the browser token.
        limited = [s for s in starts(coachId=aid, date=dates[3]) if s % 1800 == 0]
        assert len(limited) == 8
        for start in limited:
            book(guest, a, start, email='limited@example.test')
        book(guest, a, t + 4 * 86400, 429, email='limited@example.test')
        assert t + 4 * 86400 in starts(coachId=aid, date=dates[4])
        print('PASS booking rate limit and no abandoned reservation after rejection')

        p = check_dst(coach, p, guest)
        admin.api('admin-role', dict(id=cid, previousRole='coach', role='trainer'))
        assert coach.api('session')['user'] is None
        coach.api('login', credentials)
        coach.api('schedule-profile', code=403)
        coach.api('schedule-list', dict(scope='coach'), 403)
        assert [c['id'] for c in guest.api('schedule-directory')['coaches']] == [aid]
        assert not slots()
        book(guest, p, t, 409)
        print('PASS completed and no-show lifecycle, demoted coach removed immediately')


if __name__ == '__main__':
    check(site_dir())
