"""Exercise booking conversion, coach records and the member view on disposable data."""
import json
import secrets
import time
from datetime import datetime, timedelta, timezone

from check_gates import Client, fixture, site_dir


def check(app):
    with fixture(app) as (db, port):
        guest = Client(port)

        def member(name, role='customer'):
            user = Client(port)
            data = dict(name=name, email=name.lower() + '@example.test', password=secrets.token_hex(16))
            uid = user.api('register', data)['user']['id']
            if role == 'admin':
                db.execute('UPDATE fit_users SET admin=1 WHERE id=?', (uid,))
                db.commit()
            elif role != 'customer':
                admin.api('admin-role', dict(id=uid, role=role, previousRole='customer'))
                user.api('session')
                user.api('login', data)
            return user, uid

        admin, aid = member('Admin', 'admin')
        coach, cid = member('Host', 'coach')
        trainer, _ = member('Trainer', 'trainer')
        alice, uid = member('Alice')
        bob, _ = member('Bob')
        guest.api('clients-mine', code=401)
        for action in ('clients-convert', 'clients-list', 'clients-detail', 'clients-update', 'clients-session'):
            guest.api(action, code=401)
            alice.api(action, code=403)
            trainer.api(action, code=403)
        assert not coach.api('clients-list')['rows']
        assert not alice.api('clients-mine')['rows']
        coach.request('fitness-api.php?action=clients-update', {}, 403, {'X-CSRF-Token': ''})
        print('PASS client schema, coach-only actions, signed-in member view and CSRF')

        day = (datetime.now(timezone.utc) + timedelta(days=1)).replace(hour=8, minute=0, second=0, microsecond=0)
        start = int(day.timestamp())

        def publish(user):
            profile = user.api('schedule-profile')['profile']
            profile.update(published=True, autoConfirm=False, notice=0, zone='UTC',
                           weekly=[dict(day=day.isoweekday() % 7, start='08:00', end='20:00')])
            return user.api('schedule-save', {'profile': profile})['profile']['version']

        def book(who, index, host=coach, coach_id=cid, confirm=True):
            data = dict(coachId=coach_id, version=versions[coach_id], start=start + 3600 * index,
                        zone='UTC', minutes=30, format='virtual', token=secrets.token_hex(16),
                        name='Alice', email='alice@example.test', phone='+1 602 555 0145',
                        message='Booking information', website='')
            item = who.api('schedule-book', data)['booking']
            if confirm:
                item = host.api('schedule-change', dict(id=item['id'], version=item['version'],
                                                        action='confirm'))['booking']
            return item

        def convert(item, user=coach, code=200):
            return user.api('clients-convert', dict(bookingId=item['id']), code).get('client')

        versions = {cid: publish(coach), aid: publish(admin)}
        pending = book(alice, 0, confirm=False)
        convert(pending, code=404)
        coach.api('schedule-change', dict(id=pending['id'], version=pending['version'], action='decline'))
        convert(pending, code=404)
        first = book(alice, 1)
        second = book(alice, 2)
        guest_booking = book(guest, 3)
        other_guest = book(guest, 4)
        admin_booking = book(alice, 5, admin, aid)
        convert(first, admin, 404)
        convert(admin_booking, coach, 404)
        client = convert(first)
        assert client['owner'] == uid and client['coachId'] == cid
        assert client == convert(first) == convert(second)
        assert client['stats']['sessions'] == 0 and not client['archived']
        anon = convert(guest_booking)
        assert anon == convert(guest_booking) and anon['owner'] is None
        assert len({client['id'], anon['id'], convert(other_guest)['id']}) == 3
        assert len(coach.api('clients-list')['rows']) == 3
        assert len(alice.api('clients-mine')['rows']) == 1
        assert not bob.api('clients-mine', dict(owner=uid))['rows']
        other = convert(admin_booking, admin)
        assert other['id'] != client['id'] and other['coachId'] == aid
        key = dict(id=client['id'])

        def detail():
            return coach.api('clients-detail', key)

        assert {x['id'] for x in detail()['bookings']} == {first['id'], second['id']}
        assert [x['id'] for x in coach.api('clients-detail', dict(id=anon['id']))['bookings']] == [guest_booking['id']]
        admin.api('clients-detail', key, 404)
        admin.api('clients-update', dict(**key, notes='No', version=1), 404)
        print('PASS confirmed bookings only, repeat conversions, separate coaches and no guest email matching')

        changed = dict(**key, notes='Confidential client note', version=client['version'])
        updated = coach.api('clients-update', changed)['client']
        assert updated['notes'] == changed['notes']
        coach.api('clients-update', changed, 409)
        coach.api('clients-update', dict(**key, version=updated['version'], archived='true'), 422)
        coach.api('clients-update', dict(**key, version=updated['version'], notes='x' * 4001), 422)
        now = int(time.time())
        exercise = dict(name='Dumbbell row', sets=3, reps=8, weight=12.25, seconds=90)
        session = dict(clientId=client['id'], token=secrets.token_hex(16), start=now-7200,
                       title='Upper body', minutes=30, effort=7, exercises=[exercise],
                       notes='Confidential session note', shared='Shared coaching cue')
        admin.api('clients-session', session, 404)
        for changes in (dict(bookingId=first['id']), dict(bookingId=admin_booking['id']),
                        dict(bookingId=guest_booking['id']), dict(start=now+86400),
                        dict(minutes=481), dict(minutes=0), dict(effort=11), dict(effort=False),
                        dict(shared='a'*4001), dict(title='  '), dict(token='x'), dict(exercises=[exercise]*51)):
            coach.api('clients-session', dict(session, **changes), 422)
        for bad in (dict(name=''), dict(sets=-1), dict(reps=10.1), dict(weight='5'),
                    dict(weight=1.005), dict(weight=5001), dict(seconds=1801)):
            coach.api('clients-session', dict(session, exercises=[dict(exercise, **bad)]), 422)
        assert not detail()['sessions']
        print('PASS private note revisions, completed dates, appointment checks and exercise limits')

        # Shift only the test calendar to exercise the completion path without waiting a day.
        for item in [first, guest_booking, other_guest]:
            db.execute('UPDATE fit_schedule_bookings SET starts=starts-259200,ends=ends-259200,'
                       'blocked_until=blocked_until-259200 WHERE id=?', (item['id'],))
        db.commit()
        done = coach.api('schedule-change', dict(id=first['id'], action='complete', version=first['version']))['booking']
        assert convert(done) == updated
        coach.api('clients-session', dict(session, clientId=anon['id'], bookingId=other_guest['id']), 422)
        coach.api('clients-session', dict(session, clientId=anon['id'], bookingId=first['id']), 422)
        coach.api('clients-session', dict(session, bookingId=guest_booking['id']), 422)
        session.update(bookingId=done['id'], start=done['start'])
        saved = coach.api('clients-session', session)['session']
        assert coach.api('clients-session', session)['session'] == saved
        coach.api('clients-session', dict(session, title='Different'), 409)
        coach.api('clients-session', dict(session, token=secrets.token_hex(16)), 409)
        coach.api('clients-session', dict(saved, clientId=anon['id']), 404)
        coach.api('clients-session', dict(session, clientId=anon['id'], bookingId=guest_booking['id'],
                                           shared='Guest only cue'))
        linked = dict(id=guest_booking['id'], version=guest_booking['version'])
        for action in ('cancel', 'no_show', 'decline'):
            coach.api('schedule-change', dict(linked, action=action), 409)
        admin.api('schedule-change', dict(linked, action='reschedule', start=start+6*3600), 409)
        replied = coach.api('schedule-change', dict(linked, action='reply', reply='Thank you.'))['booking']
        linked['version'] = replied['version']
        assert coach.api('schedule-change', dict(linked, action='complete'))['booking']['status'] == 'completed'
        print('PASS linked workout prevents cancellation, rescheduling or no-show and still permits completion')

        manual = dict(session, token=secrets.token_hex(16), start=now-3600, title='Mobility',
                      bookingId='', minutes=20, exercises=[dict(name='Hold', seconds=20)])
        later = coach.api('clients-session', manual)['session']
        history = detail()
        assert history['sessions'] == [later, saved]
        assert history['client']['stats'] == dict(sessions=2, minutes=50, sets=3, reps=24, volume=294, last=later['start'])
        replacement = dict(later, minutes=15, start=done['start']-3600, exercises=[dict(exercise, sets=2, weight=10.5)])
        coach.api('clients-session', dict(replacement, bookingId=done['id']), 409)
        edited = coach.api('clients-session', replacement)['session']
        coach.api('clients-session', replacement, 409)
        history = detail()
        assert history['sessions'] == [saved, edited]
        assert history['client']['stats'] == dict(sessions=2, minutes=45, sets=5, reps=40, volume=462, last=saved['start'])
        assert history['client']['notes'] == changed['notes']
        assert history['client'] in coach.api('clients-list')['rows']
        assert not admin.api('clients-detail', dict(id=other['id']))['sessions']
        print('PASS linked and manual sessions, retry protection, one log per appointment, ordering and edited totals')

        member_view = alice.api('clients-mine')['rows']
        assert len(member_view) == 2 and 'Guest only cue' not in json.dumps(member_view)
        own = next(row for row in member_view if row['client']['id'] == client['id'])
        assert own['client']['stats'] == history['client']['stats']
        assert own['sessions'][0]['shared'] == session['shared']
        assert not {'notes', 'email', 'phone'} & own['client'].keys()
        assert 'Confidential' not in json.dumps(member_view)
        assert all('notes' not in row for row in own['sessions'])
        assert db.execute("SELECT COUNT(*) FROM fit_clients WHERE sealed LIKE '%Confidential%' "
                          "OR sealed LIKE '%example.test%' OR sealed NOT LIKE 'v1.%'").fetchone()[0] == 0
        assert db.execute("SELECT COUNT(*) FROM fit_client_sessions WHERE sealed LIKE '%Confidential%' "
                          "OR sealed LIKE '%Shared coaching%' OR sealed NOT LIKE 'v1.%'").fetchone()[0] == 0
        archive = coach.api('clients-update', dict(**key, version=updated['version'], archived=True))['client']
        assert archive['archived'] and archive['notes'] == changed['notes']
        assert coach.api('clients-list', dict(archived=True))['rows'] == [archive]
        assert archive not in coach.api('clients-list')['rows']
        assert convert(done) == archive
        coach.api('clients-session', dict(manual, token=secrets.token_hex(16)), 409)
        coach.api('clients-session', saved, 409)
        assert [row for row in alice.api('clients-mine')['rows'] if row['sessions']][0]['sessions'] == own['sessions']
        restored = coach.api('clients-update', dict(**key, version=archive['version'], archived=False))['client']
        assert not restored['archived'] and restored['stats'] == history['client']['stats']
        print('PASS encrypted notes, member-safe history, archived write protection and restoration')


if __name__ == '__main__':
    check(site_dir())
