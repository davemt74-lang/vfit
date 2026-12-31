"""Guest, customer, administrator and elevated roles on one disposable installation."""
from datetime import date, timedelta
import os
import secrets

from playwright.sync_api import expect
from check_gates import fixture, site_dir, Client
from qa_members import browser, settled, auth, logout, click, check_widths


def capture(p, name):
    if os.getenv('VP3_QA_IMAGES'):
        p.screenshot(path=os.path.join(os.environ['VP3_QA_IMAGES'], name+'.png'))


def submit(p, kind, fill=True):
    form = p.locator(f'#fitnessStore form[data-kind={kind}]')
    if fill:
        form.locator('[name=name]').fill('Casey Test')
        form.locator('[name=email]').fill('casey@example.test')
    if kind == 'appointment':
        form.locator('[name=date]').fill((date.today()+timedelta(days=2)).isoformat())
        form.locator('[name=time]').select_option('14:30')
    form.locator('[name=message]').fill('Delivery <test> & support')
    form.locator('[type=submit]').click()
    p.locator('.store-receipt').wait_for()


def check(src):
    with fixture(src) as (db, port), browser() as (ctx, errors):
        site = f'http://127.0.0.1:{port}/'
        p = ctx.new_page()
        p.goto(site)
        settled(p)
        check_widths(p,'public store navigation')
        click(p,'#navigation [data-route=shop]')
        click(p,'[data-add=chair]')
        click(p,'[data-add=frame]')
        click(p,'[data-cart]')
        submit(p,'order')
        expect(p.locator('.store-receipt')).to_contain_text('Quote requested')
        click(p,'#fitnessStore nav [data-route=contact]')
        submit(p,'inquiry')
        print('PASS guest quote and contact forms in the integrated app')

        p.goto(site+'#register')
        auth(p,True)
        uid=p.evaluate('fitnessAccount.user.id')
        assert p.evaluate('fitnessAccount.user.role')=='customer'
        click(p,'.services26 [data-route=appointment]')
        click(p,'#fitnessStore [data-route=consultation]')
        submit(p,'appointment',False)
        click(p,'#fitnessStore nav [data-route=requests]')
        expect(p.locator('.store-record')).to_have_count(1)
        click(p,'.store-logo')
        logout(p)
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?',(uid,))
        db.commit()
        other=Client(port)
        details={'name':'Staff QA','email':'staff@example.test','password':secrets.token_hex(16)}
        staff=other.api('register',details)['user']
        auth(p)
        click(p,'[data-route=admin]')
        click(p,'[data-route=admin-users]')
        select=p.locator('[data-role-id="'+staff['id']+'"]')
        expect(select).to_have_value('customer')
        p.on('dialog',lambda dialog:dialog.accept())
        for role in ['trainer','coach']:
            with p.expect_response('**/fitness-api.php?action=admin-role') as res:
                select.select_option(role)
            assert res.value.ok
            expect(select).to_have_attribute('data-was',role)
            assert other.api('session')['user'] is None
            assert other.api('login',details)['user']['role']==role
        check_widths(p,'member administration')
        print('PASS customer appointment, account-scoped history and admin role changes')

        click(p,'[data-route=admin-shop]')
        p.locator('#price26 input[name=frame]').fill('345.25')
        with p.expect_response('**/fitness-api.php?action=shop-settings') as res:
            p.locator('#price26 [type=submit]').click()
        assert res.value.ok
        check_widths(p,'shop settings')
        click(p,'[data-route=admin-crm]')
        expect(p.locator('.lead26')).to_have_count(3)
        check_widths(p,'inquiry inbox')
        capture(p,'inbox26')
        p.locator('.filter26 [name=kind]').select_option('appointment')
        expect(p.locator('.lead26')).to_have_count(1)
        p.locator('.lead26').click()
        d=p.locator('#request26')
        expect(d).to_contain_text('Delivery <test> & support')
        assert not d.locator('test').count()
        d.locator('select').select_option('confirmed')
        d.locator('[name=notes]').fill('Private admin note')
        d.locator('[name=followUp]').fill((date.today()+timedelta(days=1)).isoformat())
        capture(p,'appointment26')
        d.locator('[type=submit]').click()
        expect(p.locator('.lead26')).to_contain_text('Confirmed')
        p.locator('.lead26').click()
        expect(d.locator('textarea')).to_have_value('Private admin note')
        d.locator('[data-close]').click()
        click(p,'[data-route=home]')
        click(p,'.services26 [data-route=shop]')
        click(p,'[data-add=frame]')
        click(p,'[data-cart]')
        submit(p,'order',False)
        click(p,'#fitnessStore nav [data-route=requests]')
        expect(p.locator('.store-record')).to_have_count(2)
        assert 'Confirmed' in p.locator('#fitnessStore main').inner_text()
        assert '$345.25' in p.locator('#fitnessStore main').inner_text()
        assert 'Private admin note' not in p.locator('#fitnessStore').inner_text()
        assert not errors,errors
        print('PASS CRM filtering, confirmed appointment, private notes, priced order and status history')


if __name__=='__main__':
    check(site_dir())
