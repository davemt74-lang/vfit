"""R28 main-camera, guide and restart checks on an isolated synthetic Chromium webcam."""
import os
from check_gates import fixture, site_dir
from qa_members import settled, auth, studio
from playwright.sync_api import sync_playwright


def check(src):
    with fixture(src) as (_, port), sync_playwright() as pl:
        base = f'http://127.0.0.1:{port}/'
        browser = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=[
            '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle',
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        page = browser.new_page(permissions=['camera'], viewport={'width': 1280, 'height': 850},
                                reduced_motion='reduce', service_workers='block')
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        page.set_default_timeout(45000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            page.goto(base+'#register')
            settled(page)
            auth(page, True)
            studio(page)
            frame = page.locator('#room iframe').element_handle().content_frame()
            js = frame.evaluate
            wait = frame.wait_for_function
            wait("() => !!window.mainCamera173 && document.querySelectorAll('#primaryCamera option').length>=3")
            js("""() => {
                const media=navigator.mediaDevices
                const get=media.getUserMedia.bind(media),list=media.enumerateDevices.bind(media)
                const qa=window.captureQA28={calls:0,displays:0,cameras:[],defer:false,missing:false}
                media.enumerateDevices=async()=>qa.missing?[]:list()
                media.getUserMedia=async opts=>{
                    qa.calls++
                    if(qa.defer)await new Promise(resolve=>qa.grant=resolve)
                    const s=await get(opts)
                    qa.cameras.push(s)
                    return s
                }
                media.getDisplayMedia=async ()=>{
                    qa.displays++
                    if(qa.cancelChooser)throw new DOMException('Canceled','NotAllowedError')
                    const s=await get({video:true,audio:false})
                    const track=s.getVideoTracks()[0]
                    const settings=track.getSettings.bind(track)
                    track.getSettings=()=>({...settings(),displaySurface:'window'})
                    qa.cameras.push(s)
                    return s
                }
                qa.choose=id=>{const el=document.querySelector('#primaryCamera')
                    el.value=id
                    if(el.value!==id)throw Error('Source not listed '+id)
                    el.dispatchEvent(new Event('change'))
                }
            }""")
            js("() => {captureQA28.defer=true;document.querySelector('#mainToggle').click()}")
            wait("() => captureQA28.grant && document.querySelector('#wdStart').disabled")
            assert js("document.querySelector('#mainToggle').textContent") == 'Cancel'
            js("() => {document.querySelector('#mainToggle').click();captureQA28.defer=false;captureQA28.grant()}")
            wait("() => captureQA28.cameras.length===1 && !captureQA28.cameras[0].active && !document.querySelector('#wdStart').disabled")
            print('PASS slow permission can be canceled and the late track closes', flush=True)

            for n in (1, 2):
                js("captureQA28.choose('__window__')")
                wait("n=>captureQA28.displays===n && !document.querySelector('#primaryCamera').disabled && document.querySelector('#mainView').srcObject===captureQA28.cameras[n]", arg=n)
                assert js(f"!captureQA28.cameras[{n-1}].active")
            js("() => {captureQA28.cancelChooser=true;captureQA28.choose('__window__')}")
            wait("() => captureQA28.displays===3 && !document.querySelector('#primaryCamera').disabled")
            assert js("captureQA28.cameras[2].active && document.querySelector('#mainView').srcObject===captureQA28.cameras[2]")
            print('PASS HDMI re-pick replaces the stream and Cancel retains the active preview', flush=True)

            js("""async () => {
                const list=await navigator.mediaDevices.enumerateDevices()
                const id=list.find(x=>x.kind==='videoinput'&&x.deviceId).deviceId
                captureQA28.choose(id)
            }""")
            wait("() => !document.querySelector('#primaryCamera').disabled && captureQA28.cameras.length===4 && captureQA28.cameras[3].active")
            js("document.querySelector('#mainToggle').click()")
            js("() => {captureQA28.missing=true; navigator.mediaDevices.dispatchEvent(new Event('devicechange'))}")
            wait("() => document.querySelector('#wdStart').disabled && document.querySelector('#primaryCamera').selectedOptions[0].text.includes('Unavailable')")
            js("document.querySelector('#wdStart').click()")
            assert js("!mainCamera173.locked && captureQA28.calls===2")
            js("() => {captureQA28.missing=false;navigator.mediaDevices.dispatchEvent(new Event('devicechange'))}")
            wait("() => !document.querySelector('#wdStart').disabled")
            print('PASS missing physical ID blocks Start and restores after devicechange', flush=True)

            # A fake camera exercises real browser stream acquisition, model startup,
            # coach state changes and cleanup. No claim about human pose accuracy.
            for i in range(10):
                js("document.querySelector('#wdStart').click()")
                wait("() => mainCamera173.locked && tracker.video?.readyState>=2 && tracker.video.currentTime>0")
                assert js("document.querySelector('#primaryCamera').disabled")
                if i == 0:
                    js("document.querySelector('#wdAddCoach').click()")
                    frame.select_option('#wdCoachMode', 'real')
                    assert js('workoutCoach.paired')
                    frame.select_option('#wdCoachMode', 'auto')
                    assert js('!workoutCoach.paired && !workoutCoach.independent')
                    frame.select_option('#wdCoachMode', 'real')
                    js("document.querySelector('#wdAddCoach').click()")
                    assert js('!workoutCoach.visible && !workoutCoach.paired && !workoutCoach.independent')
                    print('PASS human-to-automated and coach removal clear lane assignment', flush=True)
                if i == 1:
                    js("tracker.video.srcObject.getVideoTracks()[0].dispatchEvent(new Event('ended'))")
                else:
                    js("document.querySelector('#wdStart').click()")
                wait("""() => !mainCamera173.locked && !tracker.running && !document.querySelector('#wdStart').disabled
                         && !document.querySelector('#primaryCamera').disabled && captureQA28.cameras.every(s=>!s.active)""")
                assert js("document.querySelector('#setupFlag').textContent!=='Starting'")
            assert not errors, errors
            print('PASS ten virtual camera cycles including a forced track disconnect, no reload or stale stream')
            # Use the generated invitation from the real QR dialog in a separate
            # guest context, never transferring it outside the local fixture.
            js("""() => {
                const qa=window.captureQA28
                Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{qa.invite=url}}})
                qa.choose('__phone__')
            }""")
            wait("() => !!document.querySelector('#p17Copy').onclick")
            if js("document.querySelector('#p17Mode').textContent.includes('Use motion')"):
                js("document.querySelector('#p17Mode').click()")
            wait("""() => document.querySelector('#p17Mode').textContent.includes('Try direct') &&
                        !!document.querySelector('#p17Copy').onclick""")
            js("document.querySelector('#p17Copy').click()")
            url = js("captureQA28.invite")
            assert url.startswith(base+'phone.html') and len(url.split('#',1)[1].split('.')) == 3
            guest = browser.new_page(permissions=['camera'])
            guest.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            guest.set_default_timeout(45000)
            guest.on('pageerror', lambda e: errors.append(str(e)))
            guest.goto(url)
            guest.locator('#preview').click()
            guest.locator('#join').click()
            guest.locator('#code').wait_for()
            wait("() => document.querySelector('#p17Code').textContent.length===6")
            assert js("document.querySelector('#p17Code').textContent") == guest.locator('#code').inner_text()
            js("document.querySelector('#p17Approve').click()")
            wait("() => fitnessPhone17.motion && !document.querySelector('#mainMotion').hidden")
            assert js("!document.querySelector('#pair17').open")
            assert js("!document.querySelector('#p17Dock')")
            js("document.querySelector('#wdStart').click()")
            wait("() => mainCamera173.locked && tracker.running")
            js("document.querySelector('#wdAddCoach').click()")
            frame.select_option('#wdCoachMode', 'real')
            assert js("document.querySelector('#wdCoachMode').value==='auto' && !workoutCoach.paired")
            js("document.querySelector('#wdAddCoach').click()")
            js("document.querySelector('#wdStart').click()")
            wait("() => !mainCamera173.locked && !document.querySelector('#mainMotion').hidden")
            assert js("fitnessPhone17.motion")
            guest.locator('#stop').click()
            guest.close()
            assert not errors, errors
            print('PASS phone invitation handoff, motion-only coach guard and pairing reuse')
        finally:
            browser.close()


if __name__ == '__main__':
    check(site_dir())
