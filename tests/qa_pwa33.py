"""Exercise installed-app navigation, real worker registration and R33 footer shortcuts."""
import os
import secrets
from http.cookies import SimpleCookie
from playwright.sync_api import sync_playwright
from check_gates import Client, fixture, site_dir


def check(site):
    with fixture(site) as (_, port), sync_playwright() as app:
        base = f'http://127.0.0.1:{port}/'
        browser = app.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        try:
            context = browser.new_context(viewport={'width':390,'height':844}, reduced_motion='reduce')
            page = context.new_page()
            errors, posts = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda req: posts.append(req.url) if req.method == 'POST' else None)
            page.add_init_script("""{
                window.cameraCalls=0
                if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=async()=>{
                    window.cameraCalls++
                    throw new DOMException('Test camera blocked','NotAllowedError')
                }
            }""")
            page.goto(base+'#quick-meal')
            page.wait_for_selector('form[data-form=login]')
            assert not page.locator('#fitnessNav:visible,.mealLens').count()
            assert page.locator('link[rel=manifest]').get_attribute('href') == 'manifest.php'
            manifest = context.request.get(base+'manifest.php').json()
            assert manifest['display'] == 'standalone'
            assert [s['url'] for s in manifest['shortcuts']] == ['./#quick-meal','./#quick-photo','./#workout']
            page.wait_for_function('navigator.serviceWorker.controller !== null')
            assert page.evaluate('navigator.serviceWorker.controller.scriptURL') == base+'meal-worker29.js'
            client = Client(port)
            client.api('register', dict(name='Tester',email='pwa@example.test',password=secrets.token_hex(20)))
            client.api('admin-pwa',{},403)
            context.add_cookies([dict(url=base,name=k,value=v.value) for k,v in SimpleCookie(client.cookie).items()])
            page.reload()
            page.wait_for_selector('#fdForm')
            page.wait_for_selector('#fitnessNav')
            assert page.url == base+'#food' and not page.locator('.mealLens').count()
            for w,h in ((320,568),(390,844),(844,390),(1360,820)):
                page.set_viewport_size(dict(width=w,height=h))
                page.click('#quickAddButton')
                page.wait_for_selector('#quickAddMenu')
                assert page.evaluate("""()=>{
                    const nav=document.querySelector('#fitnessNav').getBoundingClientRect()
                    const plus=document.querySelector('#quickAddButton').getBoundingClientRect()
                    const menu=document.querySelector('#quickAddMenu').getBoundingClientRect()
                    return Math.abs(nav.bottom-innerHeight)<1 && Math.abs(plus.left+plus.width/2-innerWidth/2)<2 &&
                        menu.top>=0 && menu.bottom<=innerHeight && menu.left>=0 && menu.right<=innerWidth+1
                }""")
                page.keyboard.press('ArrowDown')
                assert page.evaluate('document.activeElement.dataset.route') == 'quick-photo'
                page.keyboard.press('Escape')
                assert page.locator('#quickAddMenu').is_hidden()
            page.click('#quickAddButton')
            page.click('#quickAddMenu [data-route=quick-photo]')
            page.wait_for_selector('#fc15Cancel')
            assert page.url == base+'#body' and page.locator('#fitnessNav').is_hidden()
            page.click('#fc15Cancel')
            page.click('#quickAddButton')
            page.click('#quickAddMenu [data-route=quick-meal]')
            page.wait_for_selector('#fdForm')
            assert page.locator('#fitnessNav').is_visible() and not page.locator('.mealLens').count()
            assert page.evaluate('window.cameraCalls') == 0
            assert not any('food-save' in url or 'ai-food' in url for url in posts)
            assert not errors, errors
            print('PASS manifest, signed-out gate, worker, footer, Meal and private progress Photo shortcuts')
        finally:
            browser.close()


if __name__=='__main__':
    check(site_dir())
