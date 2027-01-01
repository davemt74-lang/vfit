"""R30. Two assigned participants in the signed-in Workout and Coach studios."""
import os
from check_gates import fixture, site_dir
from qa_members import settled, auth, studio
from playwright.sync_api import sync_playwright


def check(src):
    with fixture(src) as (db, port), sync_playwright() as pl:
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
            db.execute("UPDATE fit_users SET admin=1")
            db.commit()
            page.reload()
            settled(page)
            studio(page)
            frame = page.locator('#room iframe').element_handle().content_frame()
            js = frame.evaluate
            wait = frame.wait_for_function
            wait("() => !!window.mainCamera173 && document.querySelectorAll('#primaryCamera option').length>=3")
            def inject():
                js("""() => {
                 // Isolate synthetic motion timing from software rasterization.
                 // The actual comparison rigs, counters and camera loops run.
                 renderer.render=()=>{}
                 const Render=THREE.WebGLRenderer
                 THREE.WebGLRenderer=class extends Render {
                  constructor(...args){super(...args);this.render=()=>{}}
                 }
                 window.sceneInput='pair'
                 window.createSceneDetector30=async()=>({close(){},detectForVideo:()=>window.sample30()})
                 window.sample30=()=>{
                  const body=(x,bend=false)=>{
                   const landmarks=Array.from({length:33},(_,i)=>({x:x+(i%2?.04:-.04),y:.55,z:0,visibility:.98}))
                   for(const j of [0,1]){
                    landmarks[11+j].y=.28
                    landmarks[13+j].y=.4
                    landmarks[25+j].y=.71
                    for(const k of [27,29,31])landmarks[k+j].y=.92
                   }
                   const world=landmarks.map(p=>({...p,x:p.x-x,y:p.y-.55}))
                   for(let j=0;j<2;j++)if(bend){world[27+j].z=.25;world[27+j].y=.16}
                   return {landmarks,world}
                  }
                  const input=window.sceneInput
                  const views=input==='crowd'?[body(.2),body(.5),body(.8)]:input==='overlap'?[body(.48),body(.52)]:
                     input==='empty'?[]:[body(.29,input==='down'),body(.71,input==='down')]
                  return {landmarks:views.map(v=>v.landmarks),worldLandmarks:views.map(v=>v.world)}
                 }
                }""")
            inject()
            js("document.querySelector('#wdAddCoach').click()")
            frame.select_option('#wdCoachMode', 'real')
            # The lab uses a separate camera session before any workout begins.
            history = page.evaluate('fitnessAccount.completedWorkouts().length')
            frame.locator('#lab31').click()
            frame.locator('#previewLab31').click()
            assert 'agree' in frame.locator('#labState31').inner_text()
            assert js("!pair30.running")
            frame.check('#agreeA31')
            frame.check('#agreeB31')
            frame.check('#keepLab31')
            frame.locator('#previewLab31').click()
            wait("()=>document.getElementById('labFeed31').width>320")
            wait("""()=>{
             const text=document.querySelector('#health30').textContent
             if(text.includes('Video off'))return true
             if(!text.includes('Confirming two'))document.querySelector('#confirm30').click()
             return false
            }""")
            frame.uncheck('#voice31')
            frame.click('#startLab31')
            wait("()=>document.getElementById('timer31').value>.5")
            assert js("!tracker.running&&pair30.running")
            frame.click('#finishLab31')
            frame.locator('#review31').wait_for()
            frame.select_option('#truth31','Missed action')
            frame.click('#note31')
            frame.click('#saveTrial31')
            assert 'approve' in frame.locator('#labState31').inner_text()
            frame.check('#exportA31')
            frame.check('#exportB31')
            frame.click('#saveTrial31')
            assert 'Summary saved' in frame.locator('#labState31').inner_text()
            with page.expect_download() as dl:
                frame.click('#exportTrial31')
            import json
            body=dl.value.path().read_text()
            result=json.loads(body)
            assert result['labels'][0]['review']=='Missed action' and not result['complete']
            assert result['samples'] and result['prompts'] and not any(key in body for key in ('landmarks','data:image','account','profile','cameraId','email','roomId','worldLandmarks'))
            frame.click('#exitLab31')
            assert js("!pair30.running&&!tracker.running")
            assert page.evaluate('fitnessAccount.completedWorkouts().length')==history
            assert not errors,errors
            print('PASS guided Lab, explicit opt-in, misses, incomplete trial, independent tracking and private diagnostic export')
            frame.locator('#wdStart').click()
            wait('()=>tracker.video?.currentTime>.4')
            assert not js('sessionCamera.prepare()')
            def assign():
                # First-time shader compilation can interrupt the simulated camera.
                # Reconfirm explicitly after startup, as the interface requires.
                frame.wait_for_function("""()=>{
                 const text=document.querySelector('#health30').textContent
                 if(text.includes('Video off'))return true
                 if(!text.includes('Confirming two'))document.querySelector('#confirm30').click()
                 return false
                }""")
            wait("()=>waitUntil<=performance.now()")
            assign()
            # Drive a timed burst on the real controller. A long software
            # render between two Playwright calls must not finish a rep.
            js("""()=>{
             document.getElementById('confirm30').click()
             const ctx=document.getElementById('preview').getContext('2d')
             const q=VP3Scene30.tracker()
             let t=tracker.video.currentTime
             for(const input of ['pair','pair','down','down','down','pair']){
              window.sceneInput=input
              const r=window.sample30()
              t+=.12
              const m=q.update(r,t,ctx.canvas.width/ctx.canvas.height)
              if(!pair30.frame(tracker,ctx,r,m,t).out[0])throw Error('Unexpected hold')
             }
             window.sceneInput='overlap'
            }""")
            assert frame.locator('#events30').text_content().count('Together')==1
            wait("()=>document.querySelector('#health30').textContent.includes('Paused')")
            assert js('''()=>{
             const el=id=>document.getElementById(id)
             const buttons=()=>Array.from(el('events30').querySelectorAll('button'))
             if(el('learn31').checked||buttons().some(b=>b.textContent==='Learn this rep'))return false
             el('learn31').click()
             for(const b of Array.from(el('events30').children)){
              if(/(A|B) Rep/.test(b.textContent))Array.from(b.querySelectorAll('button')).find(x=>x.textContent==='Accept')?.click()
             }
             const actions=buttons().filter(b=>b.textContent==='Learn this rep')
             if(actions.length!==1)return false
             actions[0].click()
             const saved=JSON.parse(fitnessAccount.storage.getItem('pair31.examples'))
             if(saved.length!==1||!saved[0].workout||el('samples31').children.length!==1)return false
             el('samples31').querySelector('button').click()
             return fitnessAccount.storage.getItem('pair31.examples')==='[]'
            }''')
            js("window.sceneInput='pair'")
            page.wait_for_timeout(350)
            assert 'Paused' in frame.locator('#health30').inner_text()
            frame.select_option('#side30','right')
            assign()
            js("window.sceneInput='crowd'")
            wait("()=>document.querySelector('#health30').textContent.includes('Extra person')")
            js("document.querySelector('#end30').click()")
            wait("()=>!tracker.running&&!pair30.running")
            assert not errors,errors
            print('PASS signed-in two-actor Workout, timed rep, overlap, explicit reassignment, bystander and recording block',flush=True)
            frame.locator('#modeHome').click()
            page.locator('#room iframe').wait_for(state='detached')
            page.locator('[data-route=home]:visible').first.click()
            assert page.evaluate("fitnessAccount.user.allowedModes.includes('coach')")
            studio(page,'coach')
            frame=page.locator('#room iframe').element_handle().content_frame()
            js=frame.evaluate
            wait=frame.wait_for_function
            inject()
            page.on('dialog',lambda d:d.accept())
            frame.check('#keepPair')
            frame.click('#pairStart')
            wait("()=>pairCoach.running && document.querySelector('#pairFlag').textContent==='Waiting for both people'")
            assign()
            wait("""()=>{
              if(document.querySelector('#health30').textContent.includes('Paused'))document.querySelector('#confirm30').click()
              return document.querySelector('#pairFlag').textContent==='Comparing'
                && parseFloat(document.querySelector('#pairBoth').textContent)>0
            }""")
            page.wait_for_timeout(700)
            frame.click('#pairStop')
            wait("()=>!pairCoach.running&&!document.querySelector('#pairTimeline').hidden")
            frame.click('#pairClear')
            assert js("document.querySelector('#pairTimeline').hidden && !document.querySelector('#events30').children.length")
            assert not errors,errors
            print('PASS Coach two-body renderer, explicit replay approval, timeline, clear and exit')
        except Exception:
            print('Dashboard',page.url, page.locator("body").inner_text()[:170],errors,flush=True)
            if frame.is_detached():
                raise
            print('Scene state',frame.evaluate("""()=>['health30','counts30','captureState','wdCoachNote','pairFlag','setupFlag'].map(id=>document.getElementById(id)?.textContent)"""),errors,flush=True)
            raise
        finally:
            browser.close()


if __name__=='__main__':
    check(site_dir())
