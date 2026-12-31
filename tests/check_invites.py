"""Exercise QR and coach invitation flows using a simulated Chromium camera."""
import os
import secrets
from check_gates import fixture, Client, site_dir
from playwright.sync_api import sync_playwright


def check(app):
    with fixture(app) as (db, port), sync_playwright() as tool:
        site = f'http://127.0.0.1:{port}/'
        host = Client(port)
        host.api('register', {'name': 'Member', 'email': 'member@example.test', 'password': secrets.token_hex(16), 'mode': 'training'})
        b = tool.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        g = b.new_page(permissions=['camera'])
        g.route('**/*', lambda r: r.continue_() if r.request.url.startswith(site) else r.abort())
        g.set_default_timeout(45000)
        errors = []
        g.on('pageerror', lambda error: errors.append(str(error)))
        g.goto(site + 'dashboard.css')
        g.evaluate("()=>{window.expired=false;window.addEventListener('fitness-expired',()=>window.expired=true);const f=document.createElement('iframe');f.src='studio.php?mode=workout';document.body.append(f)}")
        g.wait_for_function('()=>window.expired')
        print('PASS when the host session expires before a studio frame is ready', flush=True)
        inv = host.api('phone-new', {'offer': 'pose17'})
        endpoint = f"phone.html#{inv['id']}.{inv['invite']}.{secrets.token_hex(32)}"
        guest = g
        guest.goto(site + endpoint)
        try:
            guest.locator('#preview').click()
            guest.locator('#join').click()
            guest.locator('#code').wait_for()
            code = guest.locator('#code').text_content()
            answer = host.api('phone-poll', {'id': inv['id']})
            assert code == answer['code']
            host.api('phone-accept', {'id': inv['id'], 'code': code})
            guest.wait_for_function("()=>document.querySelector('#tag').textContent==='Motion live'")
            for _ in range(50):
                data = host.api('phone-receive', {'id': inv['id']})
                if data.get('seq', 0) > 0 and data.get('packet'):
                    break
                guest.wait_for_timeout(200)
            assert data['seq'] > 0 and data['packet']
            print('PASS phone invitation guest, virtual camera, MediaPipe, encrypted motion relay', flush=True)
            guest.locator('#stop').click()
        except Exception:
            print(errors)
            raise
        host.motion('create',403)
        db.execute("UPDATE fit_users SET admin=1 WHERE name='Member'")
        db.commit()
        room = host.motion('create')
        guest.goto(site + 'coach.html#vp3=' + '.'.join([room['id'], room['guest'], secrets.token_hex(32)]))
        try:
            guest.locator('#consent').check()
            guest.locator('#start').click()
            guest.wait_for_function("()=>document.querySelector('#signal').textContent==='Connected' || document.querySelector('#signal').textContent==='Waiting'")
            sent = False
            for _ in range(50):
                result = host.motion('read', id=room['id'], key=room['owner'])
                if result.get('frame'):
                    sent = True
                    break
                guest.wait_for_timeout(200)
            assert sent
            guest.locator('#stop').click()
            print('PASS remote coach invitation, virtual camera, pose stream', flush=True)
        except Exception:
            print(errors)
            raise
        assert not errors, errors
        b.close()


if __name__ == '__main__':
    check(site_dir())
