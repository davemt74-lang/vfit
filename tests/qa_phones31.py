"""Two concurrent QR video links on loopback. Cameras are synthetic, WebRTC and the API are real."""
import os
import secrets
from check_gates import Client, fixture, site_dir
from qa_members import auth, settled, studio
from playwright.sync_api import sync_playwright


def signaling(port):
    host, other, guest = Client(port), Client(port), Client(port)
    for client, name in ((host, 'one'), (other, 'two')):
        client.api('register', dict(name=name, email=name+'@example.test', password=secrets.token_hex(16), mode='workout'))
    video = "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=fingerprint:sample\r\n"
    guest.api('phone-new', dict(slot='side', offer=video), 401)
    host.api('phone-new', dict(slot='side', offer='pose17'), 422)
    host.api('phone-new', dict(slot='third', offer=video), 422)
    main = host.api('phone-new', dict(offer=video))
    side = host.api('phone-new', dict(slot='side', offer=video))
    host.api('phone-poll', dict(id=side['id']), 403)
    other.api('phone-poll', dict(id=side['id'], slot='side'), 403)
    guest.api('phone-join', dict(id=main['id'], invite=side['invite'], answer=video), 410)
    old = side
    side = host.api('phone-new', dict(slot='side', offer=video))
    guest.api('phone-offer', dict(id=old['id'], invite=old['invite']), 410)
    approvals = []
    for link, slot in ((main, 'main'), (side, 'side')):
        claim = dict(id=link['id'], invite=link['invite'], answer=video)
        response = guest.api('phone-join', claim)
        guest.api('phone-join', claim, 410)
        approvals.append(host.api('phone-poll', dict(id=link['id'], slot=slot)))
        assert response['code'] == approvals[-1]['code']
    assert len(approvals[0]['sourceTag']) == 64 and approvals[0]['sourceTag'] == approvals[1]['sourceTag']
    host.api('phone-close', dict(id=side['id'], slot='side'))
    assert host.api('phone-poll', dict(id=main['id'])) == approvals[0]
    host.api('phone-close', dict(id=main['id']))
    print('PASS independent invite slots, expiry, cancellation, owner-only approval and duplicate guest detection', flush=True)


def check(src):
    with fixture(src) as (_, port), sync_playwright() as pl:
        signaling(port)
        base = f'http://127.0.0.1:{port}/'
        # Host-only peer connections without external STUN/TURN or a physical camera.
        browser = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=[
            '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle',
            '--allow-loopback-in-peer-connection', '--disable-features=WebRtcHideLocalIpsWithMdns',
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        errors = []
        def page():
            p = browser.new_context(permissions=['camera'], viewport={'width': 1280, 'height': 850},
                                 reduced_motion='reduce', service_workers='block').new_page()
            p.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            p.set_default_timeout(45000)
            p.on('pageerror', lambda e: errors.append(str(e)))
            return p

        try:
            desktop = page()
            desktop.goto(base+'#register')
            settled(desktop)
            auth(desktop, True)
            studio(desktop)
            f = desktop.locator('#room iframe').element_handle().content_frame()
            js, wait = f.evaluate, f.wait_for_function
            wait("() => !!window.partnerPhone31 && !!window.mainCamera173")
            js("""() => {
                // Keep software rasterization of the idle 3D scene out of RTC timing.
                renderer.render=()=>{}
                Object.defineProperty(navigator, 'clipboard', {value:{writeText:async link=>{window.link31=link}}})
                window.sideRequest=()=>{window.issue31='';partnerPhone31.connect().then(s=>window.side31=s,e=>window.issue31=e.name)}
            }""")
            assert js("!partnerPhone31.online&&!fitnessPhone17.online")
            js("sideRequest()")
            js("document.querySelector('#p31Close').click()")
            wait("() => issue31==='AbortError'&&!partnerPhone31.online")
            print('PASS cancel before side video permission', flush=True)

            def connect(tag, target, duplicate=False, lab=False):
                js("""tag=>{
                    window.link31=''
                    if(tag==='p17'){
                        const pick=document.querySelector('#primaryCamera')
                        pick.value='__phone__'
                        pick.dispatchEvent(new Event('change'))
                    }else if(tag==='p31')sideRequest()
                }""", None if lab else tag)
                if lab:
                    f.locator('dialog[open] #phoneAux31').click()
                wait("tag=>!!document.getElementById(tag+'Copy').onclick", arg=tag)
                js("tag=>document.getElementById(tag+'Copy').click()", tag)
                link = js("link31")
                assert link.startswith(base+'phone.html') and len(link.split('#')[1].split('.')) == 2
                assert ('angle=side' in link) == (tag=='p31')
                target.goto(link)
                target.locator('#preview').click()
                target.locator('#join').wait_for()
                assert ('side' in target.locator('#privacy').inner_text().lower()) == (tag=='p31')
                assert not target.evaluate("location.hash") and not js("partnerPhone31.online" if tag=='p31' else "fitnessPhone17.online")
                target.locator('#join').click()
                target.locator('#code').wait_for()
                wait("tag=>document.getElementById(tag+'Code').textContent.length===6", arg=tag)
                assert js("tag=>document.getElementById(tag+'Code').textContent",tag) == target.locator('#code').text_content()
                js("tag=>document.getElementById(tag+'Approve').click()", tag)
                if duplicate:
                    wait("()=>document.querySelector('#p31Note').textContent.includes('already connected')")
                    assert js("!partnerPhone31.online && fitnessPhone17.online")
                    js("document.querySelector('#p31Close').click()")
                    wait("() => issue31==='AbortError'")
                    target.close()
                    return
                target.wait_for_function("()=>document.querySelector('#tag').textContent==='Video live'")
                if tag=='p17':
                    wait("()=>fitnessPhone17.online&&!document.querySelector('#pair17').open")
                elif lab:
                    wait("""()=>partnerPhone31.online&&!document.querySelector('#pairAux31').open&&
                        !document.querySelector('#auxView31').hidden&&window.sideFrame31""")
                else:
                    wait("()=>partnerPhone31.online&&!document.querySelector('#pairAux31').open&&window.side31?.active")
                assert target.evaluate("document.querySelector('#local').srcObject.getAudioTracks().length===0")

            phone1, phone2 = page(), page()
            connect('p17', phone1)
            main = js("fitnessPhone17.camera")
            duplicate = phone1.context.new_page()
            duplicate.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            connect('p31', duplicate, duplicate=True)
            print('PASS same-browser duplicate camera refused while primary remains live', flush=True)
            connect('p31', phone2)
            side = js("partnerPhone31.camera")
            assert main and side and main != side
            wait("()=>[fitnessPhone17,partnerPhone31].every(p=>Number.isFinite(p.uncertainty))")
            assert js("""() => {
                const t=performance.now()
                return [fitnessPhone17,partnerPhone31].every(p=>
                  p.stamp({})===undefined && p.stamp({captureTime:t-500})===undefined &&
                  p.stamp({captureTime:t+200})===undefined && p.stamp({captureTime:t})===t/1000 &&
                  p.stamp({captureTime:t})===undefined && p.clockReady)
            }""")
            assert js("fitnessPhone17.selected()&&side31.getVideoTracks().length===1&&!side31.getAudioTracks().length")
            print('PASS two concurrent QR direct-video connections, code checks, latency sampling and clock rejection', flush=True)
            phone2.locator('#stop').click()
            wait("()=>!partnerPhone31.online&&!side31.active")
            assert js("fitnessPhone17.online&&fitnessPhone17.camera") == main
            # Reconnect through the user-visible angle selector. The empty-room
            # detector isolates transport from pose quality. Both videos are live.
            js("""()=>{
                const create=window.createPairTracker
                window.createPairTracker=options=>(window.labCamera31=create(options))
                let count=0
                window.createSceneDetector30=async()=>{
                    const second=++count===2
                    return {close(){},detectForVideo(image){
                        if(second&&image.width&&image.height)window.sideFrame31=true
                        return {landmarks:[],worldLandmarks:[]}
                    }}
                }
                document.querySelector('#wdAddCoach').click()
            }""")
            f.select_option('#wdCoachMode', 'real')
            f.locator('#lab31').click()
            f.locator('#agreeA31').check()
            f.locator('#agreeB31').check()
            f.locator('#previewLab31').click()
            wait("()=>window.labCamera31?.video?.currentTime>.4&&pair30.running&&labCamera31.deviceId")
            assert js("labCamera31.source31===fitnessPhone17.id&&fitnessPhone17.camera") == main
            f.locator('dialog[open] #partners30 > details > summary').first.click()
            connect('p31', phone2, lab=True)
            assert js("partnerPhone31.camera") != side
            print('PASS Motion Lab live main and side phone videos with independent camera identities', flush=True)
            phone2.evaluate("""()=>{
                const t=document.querySelector('#local').srcObject.getVideoTracks()[0]
                const old=t.getSettings()
                t.getSettings=()=>({...old,zoom:99})
            }""")
            wait("()=>!partnerPhone31.online&&document.querySelector('#auxView31').hidden")
            assert js("fitnessPhone17.online&&fitnessPhone17.camera") == main
            f.locator('#exitLab31').click()
            wait("()=>!pair30.running&&!mainCamera173.locked&&!labCamera31.running")
            if js("fitnessPhone17.online"):
                js("fitnessPhone17.reset()")
            phone1.wait_for_function("()=>!document.querySelector('#local').srcObject")
            assert not errors, errors
            print('PASS side camera disconnect, fresh pairing, framing change and independent teardown', flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    check(site_dir())
