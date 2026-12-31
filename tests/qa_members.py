"""Browser checks for login, dashboard metrics and logout across tabs."""
import os
import secrets
from contextlib import contextmanager
from playwright.sync_api import sync_playwright
from check_gates import fixture, site_dir

PASSWORD = secrets.token_hex(16)


@contextmanager
def browser():
    with sync_playwright() as pl:
        b = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 850}, reduced_motion='reduce', service_workers='block')
        ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
        ctx.set_default_timeout(25000)
        errors = []
        ctx.on('page', lambda pg: pg.on('pageerror', lambda e: errors.append(str(e))))
        try:
            yield (ctx, errors)
        finally:
            b.close()


def require_public(p):
    p.wait_for_selector('[data-route=login]:visible, [data-form=login]:visible, [data-form=register]:visible')
    assert p.locator('#room iframe,[data-launch]:visible,[data-action=logout]:visible,[data-route=training]:visible,[data-route=workout]:visible,[data-route=coach]:visible').count() == 0
    assert not p.evaluate('!!window.fitnessAccount?.user')
    assert 'MemberQA' not in p.locator('body').inner_text()


def require_member(p):
    p.locator('[data-route=account]:visible').first.wait_for()
    p.locator('form[data-form=register],form[data-form=login]').first.wait_for(state='hidden')
    assert p.evaluate('window.fitnessAccount.user.name') == 'MemberQA'
    assert p.locator('#publicHome').is_hidden()


def settled(p):
    p.locator('#loader').wait_for(state='hidden', timeout=25000)
    p.locator('#shell:visible, #publicHome:visible, #fitnessStore:visible').first.wait_for()


def click(p, selector):
    p.locator(selector + ':visible').first.click()


def auth(p, create=False):
    op = 'register' if create else 'login'
    if not p.locator(f'form[data-form={op}]').count():
        click(p, f'[data-route={op}]')
    f = p.locator('form[data-form=' + op + ']')
    if create:
        f.locator('[name=name]').fill('MemberQA')
        if f.locator('[name=mode]').count():
            f.locator('[name=mode]').select_option('workout')
    f.locator('[name=email]').fill('member.qa@example.test')
    f.locator('[name=password]').fill(PASSWORD)
    with p.expect_response('**/fitness-api.php?action=' + op) as resp:
        f.locator('[type=submit]').click()
    assert resp.value.ok, resp.value.status
    require_member(p)


def logout(p):
    if not p.locator('[data-action=logout]:visible').count():
        click(p, '[data-route=account]')
    with p.expect_response('**/fitness-api.php?action=logout') as resp:
        click(p, '[data-action=logout]')
    assert resp.value.ok
    require_public(p)


def seed(p):
    result = p.evaluate("""async () => {
        const a = fitnessAccount
        const rows = [{
            id: 'qa1', workspace: 'workout', start: Date.now() - 1200000,
            kind: 1, total: 740, plan: 'QA private routine', goals: [],
            active: Array(24).fill(28), sustained: Array(24).fill(4),
            longest: Array(24).fill(15), moves: [['Bicycle', 740]],
            energy: [[0, 89, 'ball']],
            auto18: Array.from({length: 6}, (_, i) =>
                [(i + 1) * 3, 'Bicycle', 'both', 0, 2, 70, 80, null, 'none'])
        }]
        return a.api('journal-save', {
            account: a.user.id, key: 'vp3.fitness.r4.sessions', rows, version: 0
        })
    }""")
    assert result['ok']


def check_widths(p, stage):
    for w, h in [(320, 610), (390, 844), (768, 850), (1360, 820)]:
        p.set_viewport_size({'width': w, 'height': h})
        p.wait_for_timeout(100)
        width = p.evaluate('document.documentElement.scrollWidth')
        assert width <= w + 1, (stage, w, width)
    print('PASS', stage, 'mobile and desktop widths 320/390/768/1360')


def check_api(p, guest):
    actions = ['journal-list', 'cloud-list', 'body-list', 'admin-users', 'reports-status', 'ai-settings', 'phone-new']
    codes = p.evaluate("""async names => {
        const out = {}
        for (const name of names) {
            try {
                await fitnessAccount.api(name, {account: fitnessAccount.user?.id || ''})
                out[name] = 200
            } catch (e) {
                out[name] = e.status
            }
        }
        return out
    }""", actions if guest else ['journal-list', 'admin-users'])
    if guest:
        assert all((v == 401 for v in codes.values())), codes
    else:
        assert codes == {'journal-list': 200, 'admin-users': 403}, codes


def studio(p, mode='workout'):
    click(p, '[data-route=' + mode + ']')
    with p.expect_response(lambda r: 'studio.php?' in r.url, timeout=25000) as req:
        click(p, '[data-launch="' + mode + ':"]')
    assert req.value.ok, (req.value.status, req.value.url)
    assert 'no-store' in req.value.headers['cache-control']
    p.wait_for_selector('#room iframe', timeout=24000)
    p.locator('#loader').wait_for(state='hidden', timeout=40000)
    room = p.locator('#room iframe').element_handle().content_frame()
    assert room.evaluate('window.studioBridge?.mode()') == mode, room.url
    print('PASS signed-in', mode, 'studio loads and private endpoint noncacheable')


def main(src):
    with fixture(src) as (db, port), browser() as (c, err):
        url = f'http://127.0.0.1:{port}'
        p = c.new_page()
        studios = []
        p.on('request', lambda r: studios.append(r.url) if 'studio.php' in r.url else None)
        p.goto(url + '/#home')
        settled(p)
        require_public(p)
        assert p.locator('#publicHome:visible #cover').count() == 1
        assert not p.locator('form[data-form=login]:visible').count()
        click(p, '[data-route=login]')
        assert p.locator('form[data-form=login]:visible').count() == 1
        click(p, '[data-route=home]')
        assert p.locator('#publicHome:visible').count() == 1
        check_widths(p, 'landing')
        check_api(p, True)
        for route in ['training', 'workout', 'coach', 'workout/studio', 'coach/studio', 'training/studio', 'account', 'admin', 'admin-vp3', 'ai', 'home']:
            p.evaluate('name=>location.hash=name', route)
            p.wait_for_timeout(80)
            require_public(p)
        assert studios == [], studios
        print('PASS logged out, hash navigation blocked, private API requires member')
        p.goto(url + '/index.html#workout/studio')
        settled(p)
        require_public(p)
        auth(p, True)
        p.locator('#recentWorkout24').wait_for()
        assert not p.locator('[data-route=admin]').count()
        check_api(p, False)
        check_widths(p, 'member-first')
        print('PASS member signup, role and new-account stats')
        seed(p)
        p.reload()
        settled(p)
        require_member(p)
        panel = p.locator('#recentWorkout24')
        panel.wait_for()
        assert 'QA private routine' in panel.text_content(), panel.text_content()
        assert '12m 20s' in panel.text_content(), panel.text_content()
        for key, val in [('time', '12m 20s'), ('reps', '6'), ('kcal', '89'), ('workouts', '1')]:
            metric = panel.locator('[data-metric24=' + key + ']')
            metric.click()
            assert val in metric.text_content(), metric.text_content()
            assert panel.get_attribute('data-metric') == key
        for span in ['30', '7']:
            panel.locator(f'[data-span24="{span}"]').click()
            assert panel.get_attribute('data-span') == span
        check_widths(p, 'member-active')
        print('PASS real encrypted workout persisted across reload, stats/period switches')
        for mode in ['training', 'coach']:
            assert not p.locator('[data-route='+mode+']:visible, [data-launch^="'+mode+':"]:visible').count()
        for mode in ['workout']:
            click(p, '[data-route=' + mode + ']')
            p.locator('[data-launch="' + mode + ':"]').first.wait_for()
            click(p, '[data-route=home]')
        print('PASS customer has Workout only')
        click(p, '[data-route=workout]')
        click(p, '[data-route=account]')
        logout(p)
        p.go_back(wait_until='commit')
        p.wait_for_timeout(250)
        require_public(p)
        p.go_forward(wait_until='commit')
        p.wait_for_timeout(250)
        require_public(p)
        assert not p.locator('#recentWorkout24').count()
        assert 'QA private routine' not in p.locator('body').inner_text()
        check_api(p, True)
        print('PASS sign out, Back/Forward private route and signed-out API checks')
        auth(p)
        if not p.locator('#recentWorkout24').count():
            click(p, '[data-route=home]')
        assert 'QA private routine' in panel.text_content()
        q = c.new_page()
        q.goto(url + '/#account')
        settled(q)
        require_member(q)
        p.bring_to_front()
        studio(p)
        q.bring_to_front()
        logout(q)
        p.bring_to_front()
        p.locator('[data-form=login]').wait_for(timeout=30000)
        settled(p)
        require_public(p)
        assert not p.locator('#room iframe').count()
        check_api(p, True)
        print('PASS signed-in studio closed on logout in another tab')
        q.close()
        p.goto(url + '/studio.html?mode=training')
        p.wait_for_selector('form[data-form=login]', timeout=16000)
        settled(p)
        require_public(p)
        p.goto(url + '/studio.php?mode=coach')
        p.wait_for_selector('form[data-form=login]', timeout=16000)
        settled(p)
        require_public(p)
        print('PASS legacy and current direct studio URLs return signed-out view')
        auth(p)
        p.locator('[data-route=account]:visible').first.wait_for()
        p.locator('form[data-form=register],form[data-form=login]').first.wait_for(state='hidden')
        with db:
            db.execute("UPDATE fit_users SET disabled=1 WHERE name='MemberQA'")
        p.reload()
        settled(p)
        require_public(p)
        print('PASS disabled account after refresh')
        assert not err, err
        print('PASS no uncaught browser exceptions')


if __name__ == '__main__':
    main(site_dir())
