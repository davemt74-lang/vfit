"""Verify the role-specific dashboard and real studio launches."""
import secrets
from check_gates import fixture, site_dir, Client
from qa_members import browser, settled, auth, studio, click


def check(src):
    with fixture(src) as (db, port), browser() as (ctx, errors):
        site = f'http://127.0.0.1:{port}/'
        admin = Client(port)
        admin.api('register', dict(name='Admin QA', email='qa-admin@example.test', password=secrets.token_hex(16)))
        db.execute("UPDATE fit_users SET admin=1 WHERE name='Admin QA'")
        db.commit()
        p = ctx.new_page()
        p.goto(site+'#register')
        settled(p)
        auth(p, True)
        uid = p.evaluate('fitnessAccount.user.id')
        previous = 'customer'
        for role, permitted, denied in [('trainer','training','coach'),('coach','coach','training')]:
            admin.api('admin-role', {'id':uid, 'previousRole':previous, 'role':role})
            p.goto(site+'?via='+role+'#login')
            settled(p)
            auth(p)
            assert p.evaluate('fitnessAccount.user.role')==role
            assert not p.locator('[data-route="admin"],[data-route="'+denied+'"]').count()
            click(p,'[data-route=account]')
            options = p.locator('select[name=mode] option').evaluate_all('rows=>rows.map(row=>row.value)')
            assert set(options)=={'workout',permitted}
            click(p,'[data-route=home]')
            assert not p.locator('[data-route=training]').count()
            assert p.locator('[data-mode=food]').is_visible()
            if permitted=='training':
                click(p,'[data-route=account]')
            studio(p, permitted)
            frame = p.locator('#room iframe').element_handle().content_frame()
            assert frame.evaluate('document.body.dataset.workspace')==permitted
            assert not errors,errors
            print('PASS',role,'preferences and studio authorization')
            frame.locator('#modeHome').click()
            p.locator('#room iframe').wait_for(state='detached')
            previous=role


if __name__=='__main__':
    check(site_dir())
