"""R33 app installation, shortcuts, branding and opt-in on an isolated local site."""
import os

from playwright.sync_api import expect, sync_playwright
from check_gates import fixture, site_dir
from qa_members import auth, logout, settled


# Keep the actual worker, API and storage. Avoid OS prompts and provider traffic.
DEVICES = """(() => {
    window.asks = {push: 0, camera: 0}
    let permission = 'default', device = null
    Object.defineProperty(Notification, 'permission', {get: () => permission})
    Notification.requestPermission = async () => {
        asks.push++
        return permission = 'granted'
    }
    PushManager.prototype.getSubscription = async () => device
    PushManager.prototype.subscribe = async options => {
        if (!options.userVisibleOnly || options.applicationServerKey.length !== 65)
            throw Error('Invalid subscription options')
        return device = {
            endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefghij1234567890mockLOCAL',
            unsubscribe: async () => { device = null; return true }
        }
    }
    navigator.mediaDevices.getUserMedia = async () => {
        asks.camera++
        throw Error('Unexpected camera request')
    }
})()"""


def check_install(page, base):
    page.goto(base)
    settled(page)
    assert not page.locator('#fitnessNav:visible').count()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    assert page.evaluate('navigator.serviceWorker.ready.then(reg => reg.scope)') == base
    assert page.evaluate('navigator.serviceWorker.getRegistrations().then(all => all.length)') == 1
    cdp = page.context.new_cdp_session(page)
    cdp.send('Page.enable')
    result = cdp.send('Page.getAppManifest')
    assert not result['errors'], result['errors']
    issues = cdp.send('Page.getInstallabilityErrors')['installabilityErrors']
    assert not issues, issues
    manifest = page.request.get(base + 'manifest.php').json()
    assert manifest['display'] == 'standalone'
    assert {'./#quick-meal', './#quick-photo', './#workout'} <= {s['url'] for s in manifest['shortcuts']}
    assert page.evaluate('asks') == dict(push=0, camera=0)
    page.context.set_offline(True)
    page.goto(base)
    expect(page.locator('h1')).to_have_text('You’re offline')
    expect(page.locator('form')).to_be_hidden()
    page.context.set_offline(False)
    page.locator('#retry').click()
    settled(page)
    print('PASS installable manifest, single worker, offline launch and retry without permission requests')


def check_menu(page, base):
    page.goto(base + 'index.php#quick-meal')
    settled(page)
    expect(page.locator('form[data-form=login]')).to_be_visible()
    auth(page, True)
    expect(page.locator('#fdForm')).to_be_visible()
    page.locator('#fdBack').click()
    nav = page.locator('#fitnessNav')
    nav.locator('[data-route=home]').click()
    add, menu = page.locator('#quickAddButton'), page.locator('#quickAddMenu')
    for width in (320, 390, 768, 1360):
        page.set_viewport_size({'width': width, 'height': 844})
        page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
        add.click()
        expect(menu).to_be_visible()
        assert page.evaluate("""() => [...document.querySelectorAll('#fitnessNav button')].every(b => {
          const r = b.getBoundingClientRect()
          return r.x >= -1 && r.right <= innerWidth + 1 && r.y >= 0 && r.bottom <= innerHeight + 1 && r.height >= 43
        })"""), width
        page.keyboard.press('ArrowDown')
        expect(menu.locator('[data-route=quick-photo]')).to_be_focused()
        page.keyboard.press('Escape')
        expect(add).to_be_focused()
        expect(menu).to_be_hidden()
    add.click()
    menu.locator('[data-route=quick-meal]').click()
    expect(page.locator('#fdForm')).to_be_visible()
    page.locator('#fdBack').click()
    add.click()
    menu.locator('[data-route=quick-photo]').click()
    expect(page.locator('#fc15')).to_be_visible()
    expect(page.locator('#b15History')).to_be_checked()
    expect(nav).to_be_hidden()
    expect(page.locator('#fc15Start')).to_have_text('Start camera')
    assert page.evaluate('asks') == dict(push=0, camera=0)
    page.locator('#fc15Cancel').click()
    expect(nav).to_be_visible()
    print('PASS shortcut through sign-in, responsive bottom bar, keyboard, meal editor and private photo check-in')


def app_settings(page):
    page.locator('#fitnessNav [data-route=account]').click()
    page.locator('#view [data-route=app-settings]').click()


def check_branding(page, site, base, db):
    app_settings(page)
    expect(page.locator('#pushStatus')).to_contain_text('off for this site')
    expect(page.locator('#pushOn')).to_be_hidden()
    assert page.evaluate('asks.push') == 0
    db.execute('UPDATE fit_users SET admin=1')
    db.commit()
    page.reload()
    settled(page)
    page.locator('#mastRight [data-route=admin]').click()
    page.locator('[data-route=admin-pwa]').click()
    form = page.locator('#appIdentity')
    expect(form).to_be_visible()
    for width in (320, 390, 768, 1360):
        page.set_viewport_size({'width': width, 'height': 844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), width
    form.locator('[name=shortName]').fill('Train')
    form.locator('[name=name]').fill('VP3 Training')
    form.locator('[name=notifications]').check()
    form.locator('#appIconUpload').set_input_files(site / 'home/pwa/icon-512.png')
    expect(form.locator('#appSaveMessage')).to_contain_text('Icon ready')
    form.locator('[type=submit]').click()
    expect(form.locator('#appSaveMessage')).to_contain_text('saved')
    manifest = page.request.get(base + 'manifest.php').json()
    assert manifest['short_name'] == 'Train' and 'default' not in manifest['icons'][0]['src']
    assert page.request.get(base + manifest['icons'][0]['src']).ok
    form.locator('#resetIcon').click()
    form.locator('[type=submit]').click()
    expect(form.locator('#appSaveMessage')).to_contain_text('saved')
    assert 'default' in page.request.get(base + 'manifest.php').json()['icons'][0]['src']
    print('PASS default-off reminders, responsive admin branding, icon upload and reset')


def check_consent(page, db):
    def devices():
        return db.execute('SELECT count(*) FROM fit_push_devices').fetchone()[0]

    app_settings(page)
    enable = page.locator('#pushOn')
    expect(enable).to_be_visible()
    assert page.evaluate('asks.push') == 0
    page.locator('#reminderTime').fill('16:05')
    enable.click()
    expect(page.locator('#pushStatus')).to_contain_text('16:05')
    expect(page.locator('#pushStatus')).to_contain_text('waiting for the site scheduler')
    assert page.evaluate('asks.push') == 1 and devices() == 1
    page.locator('#pushOff').click()
    expect(page.locator('#pushStatus')).to_contain_text('Off on this device')
    assert devices() == 0
    enable.click()
    expect(page.locator('#pushOff')).to_be_visible()
    assert devices() == 1
    logout(page)
    assert devices() == 0
    print('PASS device opt-in, time, scheduler warning, opt-out and logout with simulated push enrollment')


def check(site):
    with fixture(site) as (db, port), sync_playwright() as pl:
        base = f'http://127.0.0.1:{port}/'
        browser = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844},
                                  timezone_id='America/Phoenix', reduced_motion='reduce')
        page = ctx.new_page()
        page.set_default_timeout(30000)
        expect.set_options(timeout=25000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(DEVICES)
        check_install(page, base)
        check_menu(page, base)
        check_branding(page, site, base, db)
        check_consent(page, db)
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    check(site_dir())
