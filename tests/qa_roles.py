"""Fixture-only second account check. Uses the same unmodified site and isolated private store."""
import secrets
from check_gates import fixture, site_dir
from qa_members import browser, settled, auth, seed, logout, click, require_member


def roles(src):
    with fixture(src) as (db, port), browser() as (c, err):
        url = f'http://127.0.0.1:{port}'
        p = c.new_page()
        p.goto(url + '/#register')
        settled(p)
        auth(p, True)
        seed(p)
        logout(p)
        click(p, '[data-route=register]')
        f = p.locator('form[data-form=register]')
        f.locator('[name=name]').fill('Second QA')
        f.locator('[name=email]').fill('another.qa@example.test')
        f.locator('[name=password]').fill(secrets.token_hex(16))
        f.locator('[type=submit]').click()
        p.locator('#recentWorkout24').wait_for()
        assert p.evaluate('fitnessAccount.user.name') == 'Second QA'
        assert 'QA private routine' not in p.locator('body').inner_text()
        assert p.evaluate('fitnessAccount.rows("sessions").length') == 0
        assert p.locator('[data-route=admin]').count() == 0
        print('PASS same-browser second account shows independent empty stats')
        with db:
            db.execute("UPDATE fit_users SET admin=1 WHERE name='Second QA'")
        p.reload()
        settled(p)
        click(p, '[data-route=admin]')
        p.locator('[data-route=admin-vp3]').wait_for()
        click(p, '[data-route=admin-vp3]')
        p.locator('[data-action=shared]').wait_for()
        p.locator('a[href="https://vp3.me/upgrade.php"]').wait_for()
        p.locator('a[href="https://vp3.me/connections.php?app=fitness#connections-app-fitness"]').wait_for()
        assert p.locator('form[data-form=vp3-config] input[name=clientSecret]').count() == 1
        assert not p.locator('[data-action=bridge],[data-action=bridge23]').count()
        print('PASS admin sees Cloud upgrade, Connections and both hosting options without legacy downloads')
        logout(p)
        auth(p)
        click(p, '[data-route=home]')
        p.locator('#recentWorkout24').wait_for()
        assert 'QA private routine' in p.locator('#recentWorkout24').text_content()
        assert not p.locator('[data-route=admin]').count()
        assert not p.locator('[data-action=shared],form[data-form=vp3-config]').count()
        print('PASS switching back restores owner-specific workout data and non-admin access')
        p.goto(url + '/index.html#training')
        settled(p)
        assert not p.locator('[data-launch="training:"]').count()
        assert p.locator('#recentWorkout24').count()==1
        blocked = '**/fitness-api.php?action=session'
        p.route(blocked, lambda r: r.abort())
        p.reload()
        settled(p)
        assert p.locator('[data-launch]:visible,[data-action=logout]:visible,[data-route=admin]:visible').count() == 0
        assert not p.locator('#recentWorkout24').count()
        assert 'QA private routine' not in p.locator('body').inner_text()
        assert p.locator('[data-action=reload]:visible').count() > 0
        print('PASS disconnected session service closed off member views and offered retry')
        p.unroute(blocked)
        click(p, '[data-action=reload]')
        p.locator('[data-route=account]:visible').first.wait_for()
        settled(p)
        require_member(p)
        print('PASS retry restored current member after service recovery')
        assert not err, err


if __name__ == '__main__':
    roles(site_dir())
