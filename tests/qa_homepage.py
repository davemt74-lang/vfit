"""Public homepage and index.php compatibility checks on a disposable install."""
import re
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect

from check_gates import fixture, site_dir
from qa_members import browser


def button(root, text):
    return root.get_by_role('button', name=re.compile(text, re.I))


def check_home(page):
    page.locator('#loader').wait_for(state='hidden')
    hero = page.locator('#cover')
    expect(hero).to_be_visible()
    expect(hero.get_by_role('heading', level=1)).to_have_text(
        re.compile(r'See how\s*you move', re.I), use_inner_text=True)
    assert not page.locator('#picker, [data-theme], #room iframe, [data-launch]:visible').count()
    assert not page.locator('form[data-form]:visible').count()
    # The old dashboard hero would paint a solid panel over the photograph.
    expect(hero.locator('.home-hero')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(hero.locator('.hero-img')).to_have_css('background-image', re.compile('motion.webp'))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')


def check_demo(page):
    button(page.locator('#cover'), 'Watch 3D demo').click()
    dialog = page.get_by_role('dialog')
    video = dialog.locator('video')
    for name, move in [('Frame.*ball', 'Bicycle'), ('chair', 'Seated curl'), ('standing', 'Side reach')]:
        button(dialog, name).click()
        expect(dialog).to_have_accessible_name(move)
        expect(video).to_be_visible()
        # Play actual media. Some Linux builds need the WebM fallback.
        if video.evaluate('v => v.paused'):
            button(dialog, '^Play$').click()
        page.wait_for_function('v => v.videoWidth > 0 && v.currentTime > 0',
                               arg=video.element_handle(), timeout=10000)
        button(dialog, 'half speed').click()
        expect(video).to_have_js_property('playbackRate', 0.5)
        button(dialog, 'normal speed').click()
        expect(video).to_have_js_property('playbackRate', 1)
        button(dialog, '^Pause$').click()
        expect(video).to_have_js_property('paused', True)
        dialog.get_by_role('slider').press('Home')
        page.wait_for_function('v=>!v.seeking && v.paused && v.currentTime===0',
                               arg=video.element_handle(), timeout=8000)
        expect(dialog.get_by_role('slider')).to_have_value('0')

        # Also check local alternatives that this particular browser skipped.
        assets = video.evaluate("v => [v.poster, ...Array.from(v.querySelectorAll('source'), s => s.src)]")
        assert len(assets) >= 2
        for asset in assets:
            assert urlsplit(asset).netloc == urlsplit(page.url).netloc, asset
            response = page.request.head(asset)
            assert response.ok and int(response.headers['content-length']) > 0, asset
    button(dialog, '^Close$').click()
    expect(dialog).not_to_be_visible()


def check_sample(page):
    routines = page.locator('#routines')
    button(routines, '^Mobility$').click()
    expect(button(routines, 'Upper body')).not_to_be_visible()
    button(routines, 'Morning reset').click()
    dialog = page.get_by_role('dialog')
    button(dialog, 'Start sample').click()
    expect(dialog).to_have_accessible_name('Arm sweep')
    progress = dialog.get_by_role('progressbar')
    expect(progress).not_to_have_js_property('value', 0)
    button(dialog, '^Pause$').click()
    button(dialog, 'Next move').click()
    expect(dialog).to_have_accessible_name('Side reach')
    expect(button(dialog, 'Resume')).to_be_visible()
    button(dialog, 'Resume').click()
    expect(button(dialog, '^Pause$')).to_be_visible()
    button(dialog, 'End sample').click()
    expect(button(dialog, 'Start sample')).to_be_visible()
    button(dialog, '^Close$').click()


def check_setup(src):
    # Simulate a fresh setup on an unclaimed, empty local database.
    with fixture(src) as (db, port), browser() as (ctx, errors):
        db.execute('DELETE FROM fit_installed')
        db.commit()
        p = ctx.new_page()
        with p.expect_response(lambda r: 'install.php?action=check' in r.url) as check:
            p.goto(f'http://127.0.0.1:{port}/')
        p.wait_for_url('**/install.php')
        result = check.value.json()
        assert not result['installed']
        files = next(item for item in result['checks'] if item['label'] == 'Application files')
        assert files['pass'], files['detail']
        assert not errors, errors
        print('PASS unclaimed site reaches the installer and all PHP entry and homepage files are present')


def check(src):
    assert 'DirectoryIndex index.php' in (src / '.htaccess').read_text().splitlines()
    with fixture(src) as (_, port), browser() as (ctx, errors):
        site = f'http://127.0.0.1:{port}/'
        page = ctx.new_page()
        for path in ('', 'index.php'):
            response = page.request.get(site + path)
            assert response.ok and 'id="publicHome"' in response.text()
            assert 'no-store' in response.headers['cache-control']
            assert page.request.head(site + path).ok
            blocked = page.request.post(site + path)
            assert blocked.status == 405 and blocked.headers['allow'] == 'GET, HEAD'
        assert page.request.post(site + 'install.php?action=check', data={}).json()['installed']
        print('PASS PHP front page, read-only methods, cache headers and existing install')
        documents, camera_calls = [], []
        page.on('request', lambda req: documents.append(urlsplit(req.url)) if req.resource_type == 'document' else None)
        page.expose_function('captureAttempt', lambda: camera_calls.append(True))
        page.add_init_script("""if (navigator.mediaDevices) {
          navigator.mediaDevices.getUserMedia = async () => {
            await window.captureAttempt()
            throw new Error('Public preview must never request a camera')
          }
        }""")
        for width, height in [(390, 844), (1360, 820)]:
            page.set_viewport_size({'width': width, 'height': height})
            page.goto(site)
            check_home(page)
            check_demo(page)
            check_sample(page)
            if width < 600:
                button(page, 'Open menu').click()
                page.locator('#navigation a[href="#how"]').click()
                expect(page.locator('#how')).to_be_in_viewport()
            page.locator('#modes button').first.click()
            page.get_by_role('dialog').get_by_role('link', name='Create account').click()
            page.locator('form[data-form="register"]').wait_for()
            expect(page.get_by_role('dialog')).not_to_be_visible()
            assert not page.locator('#publicHome video').count()
            page.go_back()
            check_home(page)
            print('PASS public homepage, three playable demos and sample timer', width)

        for name in ('equipment', 'routines', 'membership'):
            page.goto(site + '#' + name)
            check_home(page)
            expect(page.locator('#' + name)).to_be_in_viewport()
        for route in ('login', 'register'):
            page.goto(site + '#' + route)
            page.locator(f'form[data-form="{route}"]').wait_for()
            expect(page.locator('#cover')).not_to_be_visible()
        print('PASS public section links, sign-in and registration')

        # Capture the document request before the client clears the query.
        page.goto(site + 'index.html?ref=a%2Bb&source=old#register')
        page.locator('form[data-form="register"]').wait_for()
        assert documents[-1].path == '/index.php', documents[-1]
        assert parse_qs(documents[-1].query) == {'ref': ['a+b'], 'source': ['old']}, documents[-1]
        assert not camera_calls
        assert not any(d.path.endswith('/studio.php') for d in documents)
        assert not errors, errors
        print('PASS legacy PHP entry preserves query and registration, no studio or camera access')


if __name__ == '__main__':
    check_setup(site_dir())
    check(site_dir())
