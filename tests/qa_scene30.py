"""R32. Signed-in solo and partner Lab exports, shared Workout and Coach."""
import json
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
        frame = None
        # Run the live controllers, geometry, pose and export paths. Avoid
        # variable GPU rasterization delays on headless software renderers.
        page.add_init_script('''(() => {
          for(const fn of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced']){
            for(const ctx of [WebGLRenderingContext,WebGL2RenderingContext])ctx.prototype[fn]=()=>{}
          }
        })()''')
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
                 // Keep the fixture's 10 Hz detector rate independent of CI
                 // load. Real light/framing checks still use the camera feed.
                 const monitor=Calibration32.monitor
                 Calibration32.monitor=()=>{
                  const sample=monitor()
                  let at=0
                  return (canvas,t,motion)=>{
                   const q=sample(canvas,at+=.1,motion)
                   if(window.rotation32){
                    q.issue='Camera rotated. Check the view again.'
                    window.rotationFrames32=(window.rotationFrames32||0)+1
                   }
                   return q
                  }
                 }
                 const create=window.createPairTracker
                 window.createPairTracker=options=>{
                  const api=create(options)
                  if(options.canvas.id==='labFeed31')window.labAPI32=api
                  return api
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
                     input==='empty'?[]:input.startsWith('solo')?[body(.5,input==='soloDown')]:
                     [body(.29,input==='down'),body(.71,input==='down')]
                  return {landmarks:views.map(v=>v.landmarks),worldLandmarks:views.map(v=>v.world)}
                 }
                }""")
            inject()
            history = page.evaluate('fitnessAccount.completedWorkouts().length')
            frame.click('#wdLab32')
            assert frame.input_value('#type32')=='solo' and frame.is_hidden('#agreeB31')
            frame.click('#previewLab31')
            assert 'agree' in frame.inner_text('#labState31') and not js("pair30.running")
            frame.check('#agreeA31')
            frame.click('#previewLab31')
            # The second participant is intentionally in frame during setup.
            wait("()=>document.getElementById('health30').textContent.includes('Extra person')")
            frame.uncheck('#voice31')
            frame.click('#startLab31')
            assert 'clear solo view' in frame.inner_text('#labState31')
            assert js("document.getElementById('timer31').value===0&&!tracker.running&&pair30.running")
            js("window.sceneInput='solo'")
            wait("""()=>{
              const text=document.getElementById('health30').textContent
              if(text.includes('Solo'))return true
              document.getElementById('confirm30').click()
              return false
            }""")
            # Reproduce a complete 120 s scripted trial on the real controller
            # with deterministic clock ticks. One squat is visible, another
            # takes place during a deliberate five-frame loss. The observer
            # labels below come from this script, never from predicted events.
            js("""()=>{
              const el=id=>document.getElementById(id),ctx=el('labFeed31').getContext('2d')
              const origin=performance.now(),prior=window.setInterval
              let ms=0,tick
              const frame=input=>{
               window.sceneInput=input
               pair30.frame(labAPI32,ctx,sample30(),null,ms/1000)
              }
              try{
               Object.defineProperty(performance,'now',{value:()=>origin+ms,configurable:true})
               window.setInterval=(fn,delay,...args)=>{
                if(delay===175)tick=fn
                return prior(fn,delay,...args)
               }
               frame('solo')
               el('startLab31').click()
               if(!tick||!el('startLab31').disabled)throw Error('Solo start failed: '+el('labState31').textContent)
               for(ms=100;ms<120000;ms+=100){
                if(ms%200===0)tick()
                frame(ms>=31000&&ms<31500?'soloDown':ms>=33500&&ms<34000?'empty':'solo')
               }
               tick()
              }finally{
               window.setInterval=prior
               delete performance.now
               window.sceneInput='pair'
              }
            }""")
            frame.locator('#review31').wait_for()
            assert frame.is_hidden('#exportB31') and frame.is_disabled('#actor31')
            assert frame.input_value('#actor31')=='A'
            frame.select_option('#truth31','Missed action')
            frame.select_option('#action31','Squat')
            js("document.getElementById('seek31').value='34'")
            frame.click('#note31')
            frame.click('#exportTrial31')
            assert 'approve' in frame.inner_text('#labState31')
            frame.check('#exportA31')
            with page.expect_download() as solo_download:
                frame.click('#exportTrial31')
            assert solo_download.value.suggested_filename=='Solo-test-R32.json'
            raw=solo_download.value.path().read_text()
            trial=json.loads(raw)
            assert trial['mode']=='solo' and trial['version']==32 and trial['target']==trial['duration']==120
            assert trial['complete'] and not trial['invalid'] and trial['requiresObserver'], trial['invalid']
            assert len(trial['prompts'])==7 and trial['tracked']>119 and trial['gaps']
            assert trial['matched']==0 and trial['pass']=='none' and trial['lost']==0
            assert trial['samples'] and all(len(r['joints'])==1 and not r['two'] for r in trial['samples'])
            assert trial['labels']==[dict(at=34,actor='A',action='Squat',review='Missed action')]
            assert len(trial['events'])==1 and trial['events'][0]['person']=='A' and trial['events'][0]['kind']=='Rep',trial['events']
            assert not any(k in raw for k in ('landmarks','data:image','account','profile','cameraId','email','roomId','worldLandmarks'))
            manifest=dict(partition='evaluation', intervals=[[0,33.5,'A','A'],[33.5,34,'A',''],[34,120,'A','A']],
                          recovery=[.5], crossings=0,identityErrors=0,ambiguous=0,
                          events=[dict(person='A',kind='Rep',side='legs',drill='Squat',end=t) for t in (31.5,34)])
            from score31 import score
            observed=score(trial,manifest)
            assert observed['mode']=='solo' and observed['eligible'] and not observed['ineligibleReasons']
            assert observed['repTotals']=={'A':dict(matches=1, misses=1, extra=0, score=.5)}
            assert observed['coverage']['A']['correctSeconds']==119.5
            assert len(observed['events'])==1 and observed['events'][0]['matches']==1 and observed['events'][0]['misses']==1
            assert observed['events'][0]['recall']==.5 and observed['events'][0]['precision']==1
            assert observed['reviewFlags']==1 and observed['recoverySeconds']['median']==.5
            print('PASS independent scoring of the downloaded solo trial with a known missed repetition')
            frame.click('#exitLab31')
            assert js("!tracker.running&&!pair30.running")
            assert page.evaluate('fitnessAccount.completedWorkouts().length')==history
            assert not errors,errors
            print('PASS solo consent, bystander, full simulated timeline and downloaded trial',flush=True)
            js("document.querySelector('#wdAddCoach').click()")
            frame.select_option('#wdCoachMode', 'real')
            # The lab uses a separate camera session before any workout begins.
            frame.locator('#lab31').click()
            frame.locator('#previewLab31').click()
            assert 'agree' in frame.locator('#labState31').inner_text()
            assert js("!pair30.running")
            frame.check('#agreeA31')
            frame.check('#agreeB31')
            frame.check('#keepLab31')
            frame.locator('#previewLab31').click()
            wait("()=>document.getElementById('labFeed31').width>320")
            frame.uncheck('#voice31')
            # Assignment and Start both expire between two Playwright calls
            # on a busy software renderer. Click only on a fresh preview and
            # explicitly reconfirm if the camera went stale before starting.
            wait("""()=>{
             const text=document.getElementById('health30').textContent
             const start=document.getElementById('startLab31')
             if(text.includes('Video off')&&!start.disabled)start.click()
             else if(!text.includes('Confirming two')&&!text.includes('Video off'))document.getElementById('confirm30').click()
             return start.disabled&&document.getElementById('timer31').value>.5&&!!document.getElementById('accuracy31').textContent
            }""")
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
            body=dl.value.path().read_text()
            result=json.loads(body)
            assert result['mode']=='pair' and result['version']==32 and result['target']==300
            assert all(len(r['joints'])==2 for r in result['samples'])
            assert result['labels'][0]['review']=='Missed action' and not result['complete']
            assert result['samples'] and result['prompts'] and not any(key in body for key in ('landmarks','data:image','account','profile','cameraId','email','roomId','worldLandmarks'))
            partner_score=score(result,dict(partition='evaluation',intervals=[[0,result['duration'],'AB','AB']],
                                          recovery=[], crossings=0, identityErrors=0, ambiguous=0, events=[]))
            assert partner_score['mode']=='pair' and not partner_score['eligible']
            assert 'Incomplete trial or dropped events' in partner_score['ineligibleReasons']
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
              const health=document.getElementById('health30').textContent
              // A confirmation pressed while stale needs another explicit
              // confirmation after live pictures arrive.
              if(/Paused|Waiting for a fresh camera/.test(health))document.getElementById('confirm30').click()
              return document.querySelector('#pairFlag').textContent==='Comparing'
                && parseFloat(document.querySelector('#pairBoth').textContent)>0
            }""")
            page.wait_for_timeout(700)
            # An untrusted source still supplies visible joints. Coach must
            # keep rendering without advancing either personal or shared time.
            js('window.rotation32=true')
            # Snapshot label and timers in the same frame. A long wait
            # between remote reads may independently interrupt the camera.
            preview='''minimum=>{
              const el=id=>document.getElementById(id)
              if(/Paused|Waiting for a fresh camera/.test(el('health30').textContent))el('confirm30').click()
              if(!(window.rotationFrames32>=minimum)||el('pairFlag').textContent!=='Preview only')return false
              return {seen:window.rotationFrames32,flag:el('pairFlag').textContent,
                      times:['pairTimeA','pairTimeB','pairBoth'].map(id=>el(id).textContent)}
            }'''
            frozen=wait(preview,arg=1).json_value()
            page.wait_for_timeout(800)
            still=wait(preview,arg=frozen['seen']+1).json_value()
            assert still['seen']>=2 and still['flag']=='Preview only' and still['times']==frozen['times'],(frozen,still)
            js('window.rotation32=false')
            wait('''t=>{
              if(/Paused|Waiting for a fresh camera/.test(document.getElementById('health30').textContent))
                document.getElementById('confirm30').click()
              return document.getElementById('pairFlag').textContent==='Comparing'&&document.getElementById('pairBoth').textContent!==t
            }''',arg=frozen['times'][2])
            frame.click('#pairStop')
            wait("()=>!pairCoach.running&&!document.querySelector('#pairTimeline').hidden")
            frame.click('#pairClear')
            assert js("document.querySelector('#pairTimeline').hidden && !document.querySelector('#events30').children.length")
            assert not errors,errors
            print('PASS Coach two-body renderer, explicit replay approval, timeline, clear and exit')
        except Exception:
            print('Dashboard',page.url, page.locator("body").inner_text()[:170],errors,flush=True)
            if frame is None or frame.is_detached():
                raise
            print('Scene state',frame.evaluate("""()=>['health30','counts30','captureState','wdCoachNote','pairFlag','setupFlag','labState31','accuracy31','cue31','wdView32'].map(id=>document.getElementById(id)?.textContent)"""),errors,flush=True)
            raise
        finally:
            browser.close()


if __name__=='__main__':
    check(site_dir())
