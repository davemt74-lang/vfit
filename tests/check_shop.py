"""Store, appointment and admin inbox integration checks on disposable data."""
import json
import secrets
import time

from check_gates import Client, fixture, site_dir


def request(kind='inquiry', **overrides):
    return dict({
        'kind': kind, 'name': 'Alice Example', 'email': 'alice@example.test',
        'message': 'Can you confirm delivery?', 'phone': '+1 (602) 555-0114',
        'items': [], 'token': secrets.token_hex(16), 'website': '',
        'requestedAt': None, 'timezone': '', 'revision': 1
    }, **overrides)


def register(port, email):
    client = Client(port)
    user = client.api('register', {'name': 'Member', 'email': email, 'password': secrets.token_hex(15)})['user']
    return client, user['id']


def check(app):
    with fixture(app) as (db, port):
        guest = Client(port)
        staff, uid = register(port, 'owner@example.test')
        member, _ = register(port, 'alice@example.test')
        other, _ = register(port, 'other@example.test')
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?', (uid,))
        db.commit()
        for op in ('shop-settings', 'shop-list', 'shop-update'):
            guest.api(op, code=401)
            member.api(op, code=403)
        guest.api('shop-mine', code=401)
        guest.request('fitness-api.php?action=shop-submit', request(), 403, {'X-CSRF-Token': ''})
        catalog = guest.api('shop-catalog')
        assert [p['id'] for p in catalog['products']] == ['frame', 'chair']
        assert all(p['cents'] is None and p['available'] for p in catalog['products'])
        assert guest.api('shop-catalog') == catalog
        assert staff.api('shop-list')['counts'] == dict(new=0, open=0, appointments=0)
        print('PASS first-use shop schema, empty catalog prices, CSRF and admin access')

        cart = [{'id': 'chair', 'qty': 2}, {'id': 'frame', 'qty': 1}]
        quote = request('order', items=cart)
        receipt = guest.api('shop-submit', quote)
        assert receipt['totalCents'] is None and receipt['kind'] == 'order'
        assert guest.api('shop-submit', quote) == receipt
        guest.api('shop-submit', dict(quote, name='Changed'), 409)
        assert not member.api('shop-mine')['rows']  # Same email cannot claim a guest record.
        assert staff.api('shop-list')['total'] == 1
        for bad in (dict(website='bot.example'), dict(name=''), dict(email='missing'),
                    dict(message=' '), dict(message='a' * 2001), dict(phone='123'),
                    dict(kind='payment'), dict(owner=uid), dict(status='confirmed'),
                    dict(kind='order', items=[]), dict(kind='order', items=cart + cart),
                    dict(kind='order', items=[dict(id='chair', qty=0)]),
                    dict(kind='order', items=[dict(id='chair', qty=1, cents=0)]),
                    dict(kind='order', items=[dict(id='typo', qty=1)]),
                    dict(kind='order', items=cart, totalCents=0)):
            guest.api('shop-submit', request(**bad), 422)
        print('PASS quote, safe retry, guest isolation, contact validation and forged prices refused')

        frame = dict(id='frame', cents=10101, available=True)
        chair = dict(id='chair', cents=20304, available=False)
        settings = dict(products=[chair, frame], revision=catalog['revision'])
        for value in (-1, 1.1, False, 100000000, '100'):
            staff.api('shop-settings', dict(settings, products=[chair, dict(frame, cents=value)]), 422)
        disabled = staff.api('shop-settings', settings)
        assert disabled['revision'] == settings['revision'] + 1
        staff.api('shop-settings', settings, 409)
        member.api('shop-submit', request('order', items=cart, revision=disabled['revision']), 409)
        chair['available'] = True
        settings['revision'] = disabled['revision']
        priced = staff.api('shop-settings', settings)
        assert priced == member.api('shop-catalog')
        member.api('shop-submit', request('order', items=cart, revision=disabled['revision']), 409)
        sale = request('order', items=cart, revision=priced['revision'])
        order = member.api('shop-submit', sale)
        assert order['totalCents'] == 50709
        frame['cents'] = None
        staff.api('shop-settings', dict(settings, revision=priced['revision']))
        assert member.api('shop-submit', sale) == order
        mine = member.api('shop-mine')['rows']
        assert [r['id'] for r in mine] == [order['id']]
        assert mine[0]['totalCents'] == 50709 and mine[0]['items'][0]['cents'] == 10101
        assert not other.api('shop-mine', {'owner': uid})['rows']
        print('PASS unavailable equipment, stale revisions, server totals, price snapshots and account isolation')

        start = (int(time.time()) // 1800 + 4) * 1800
        def appointment(at, zone='America/Phoenix'):
            return request('appointment', requestedAt=at, timezone=zone, email='book@example.test')

        for invalid in (appointment(start, 'invalid'), appointment(start - 86400), appointment(start + 1),
                        appointment(start + 400 * 86400), request('appointment')):
            guest.api('shop-submit', invalid, 422)
        ids = [guest.api('shop-submit', appointment(start + offset))['id'] for offset in (0, 900, 1800)]
        data = staff.api('shop-list', {'kind': 'appointment', 'status': 'new', 'search': 'BOOK@'})
        assert data['total'] == 3
        assert data['counts'] == dict(new=5, open=5, appointments=3)
        assert all(row['timezone'] == 'America/Phoenix' for row in data['rows'])
        print('PASS appointment time and zone checks, admin filters and workload totals')

        def update(ident, status='confirmed', version=1):
            return dict(id=ident, status=status, version=version, notes='Internal staff note', followUp='2028-02-29')

        staff.api('shop-update', dict(update(ids[0]), followUp='2027-02-29'), 422)
        staff.api('shop-update', update(ids[0], 'nonexistent'), 422)
        first = staff.api('shop-update', update(ids[0]))['row']
        assert first['version'] == 2 and first['notes'] == 'Internal staff note' and first['followUp'] == '2028-02-29'
        staff.api('shop-update', update(ids[0]), 409)
        staff.api('shop-update', update(ids[1]), 409)
        staff.api('shop-update', update(ids[2]))
        staff.api('shop-update', update(ids[0], 'closed', 2))
        staff.api('shop-update', update(ids[1]), 409)  # Still overlaps the next appointment.
        staff.api('shop-update', update(ids[2], 'closed', 2))
        staff.api('shop-update', update(ids[1]))
        staff.api('shop-update', update(order['id'], 'contacted'))
        public = member.api('shop-mine')['rows'][0]
        assert public['status'] == 'contacted'
        assert not set(public).intersection(['notes', 'followUp', 'digest', 'version', 'owner'])
        data = staff.api('shop-list', {'status': 'closed'})
        assert data['total'] == 2 and data['counts'] == dict(new=1, open=3, appointments=1)
        assert staff.api('shop-list', {'search': 'Internal staff note'})['total'] == 4
        table = json.dumps(db.execute('SELECT * FROM fit_shop_requests').fetchall())
        for value in ('alice@example.test', 'Internal staff note', '2028-02-29', 'Alice Example', 'confirm delivery'):
            assert value not in table
        print('PASS conflicting appointment blocks, stale admin edits, private notes and encrypted contact history')

        # Test pagination and the contact throttle independently of the IP bucket.
        db.execute('DELETE FROM fit_limits')
        db.commit()
        for idx in range(21):
            guest.api('shop-submit', request(email=f'store{idx}@example.test', message='Delivery area?'))
        first = staff.api('shop-list', dict(kind='inquiry', page=0, search='delivery area'))
        second = staff.api('shop-list', dict(kind='inquiry', page=1, search='delivery area'))
        assert first['total'] == second['total'] == 21
        assert len(first['rows']) == 20 and len(second['rows']) == 1
        assert len({r['id'] for r in first['rows'] + second['rows']}) == 21
        for _ in range(6):
            guest.api('shop-submit', request(email='testlimit@example.test'))
        guest.api('shop-submit', request(email='testlimit@example.test'), 429)
        assert staff.api('shop-list', {'kind': 'inquiry'})['total'] == 27
        print('PASS inquiry search, pagination and spam limit')


if __name__ == '__main__':
    check(site_dir())
