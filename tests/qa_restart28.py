"""R28 lifecycle regression. Use local PHP, an isolated account and generated camera input."""
import os
from playwright.sync_api import sync_playwright
from check_gates import fixture, site_dir
from qa_members import auth, settled, studio


def main(site):
    with fixture(site) as (db, port), sync_playwright() as pl:
        b = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,
            args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
                  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle'])
        ctx = b.new_context(viewport={'width':1280,'height':850},permissions=['camera'], reduced_motion='reduce')
        ctx.route('**/*', lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
        ctx.set_default_timeout(25000)
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda msg:print(msg.text[:200]) if msg.type=='error' else None)
        p.goto(f'http://127.0.0.1:{port}/#register')
        settled(p)
        auth(p,True)
        studio(p)
        f=p.locator('#room iframe').element_handle().content_frame()
        assert f.evaluate("fitnessBuild===320")
        assert f.evaluate('''()=>{
            const steps=['Arm sweep','Side reach'].map(move=>({station:'free',move,kind:'move',seconds:30}))
            const plan={total:30,rules:steps,sequence:steps}
            const short=workoutSequence.build(plan,'free')
            const long=workoutSequence.build({...plan,total:90},'free')
            return short.length===2&&short[0].seconds===15&&short[1].seconds===15&&steps[0].seconds===30&&
                long.reduce((t,s)=>t+s.seconds,0)===90
        }''')
        print('PASS guide preserves order, originals and advertised time for edited R27 plans')
        p.evaluate("()=>{window.reports28=[]; fitnessHost.workoutComplete=(win,id,start)=>reports28.push([id,start])}")
        def wait_live():
            f.wait_for_function("live&&tracker.running&&mainCamera173.locked")
        def advance(seconds):
            # Exercise real log and persistence paths while avoiding fake claims of human inference.
            return f.evaluate("""n=>{
               const l=logs[mode]
               for(let i=0;i<n*5;i++)count(.2,l,'Bicycle',Array(24).fill(.8),[0,0,0,0])
               randomWorkout.update(l)
               saveWorkout(l)
               return [l.id,l.start]
             }""",seconds)

        f.locator('#wdStart').click()
        wait_live()
        original=advance(3)
        f.locator('#pauseWorkout28').click()
        f.locator('#continue28').wait_for()
        assert p.evaluate('[reports28,fitnessAccount.completedWorkouts()]')==[[],[]],p.evaluate('[reports28,fitnessAccount.completedWorkouts()]')
        assert f.evaluate('!mainCamera173.locked&&!tracker.running')
        assert f.locator('#wdStart').is_hidden()
        f.locator('#continue28').click()
        wait_live()
        assert advance(2)==original
        f.evaluate("""()=>{
            Object.defineProperty(document,'hidden',{value:true,configurable:true})
            document.dispatchEvent(new Event('visibilitychange'))
            delete document.hidden
            document.dispatchEvent(new Event('visibilitychange'))
        }""")
        f.locator('#continue28').wait_for()
        assert p.evaluate('!reports28.length')
        print('PASS Pause and hidden tab preserve identity and suppress upload')
        f.locator('#continue28').click()
        wait_live()
        assert advance(2)==original
        f.locator('#wdStart').click()
        assert p.evaluate('reports28')==[original]
        assert p.evaluate('fitnessAccount.completedWorkouts().map(r=>r.total)')==[7]
        assert p.evaluate("async()=>{await fitnessAccount.flush();return fitnessAccount.sync}")=='synced'
        print('PASS Resume twice, Finish once, one encrypted journal session, one completion')
        f.locator('#wdStart').click()
        wait_live()
        second=advance(2)
        assert second!=original
        f.evaluate("session28.interrupt()")
        f.locator('#checkpoint28').get_by_text('Finish',exact=True).click()
        assert p.evaluate("reports28")==[original,second]
        print('PASS fresh workout and finish from a checkpoint')
        f.evaluate("randomWorkout.start('moderate')")
        wait_live()
        third=advance(4)
        f.evaluate('randomWorkout.skip()')
        advance(2)
        f.locator('#pauseWorkout28').click()
        f.locator('#continue28').wait_for()
        f.locator('#continue28').click()
        wait_live()
        assert f.evaluate('randomWorkout.active')
        assert advance(2)==third
        f.locator('#wdStart').click()
        assert p.evaluate('reports28')==[original,second,third]
        assert p.evaluate('fitnessAccount.completedWorkouts().find(r=>r.id===reports28[2][0]).guide28.steps.map(x=>x.state)')==['skipped','partial']
        assert p.evaluate("async()=>{await fitnessAccount.flush();return fitnessAccount.sync}")=='synced'
        print('PASS adaptive guide resume, skip and bounded history')
        f.locator('#wdStart').click()
        wait_live()
        advance(1)
        f.locator('#pauseWorkout28').click()
        p.once('dialog',lambda d:d.accept())
        f.locator('#checkpoint28').get_by_text('Discard',exact=True).click()
        assert p.evaluate('reports28.length===3&&fitnessAccount.completedWorkouts().length===3')
        assert f.locator('#checkpoint28').is_hidden()
        print('PASS discard neither emits a completion nor removes another session')
        f.evaluate("fitnessRoutines.open()")
        f.locator('#r14Plan').wait_for()
        f.locator('#r14Steps details summary').first.click()
        f.get_by_label('Left lb for step 1',exact=True).fill('5')
        f.get_by_label('Rest (s) for step 1',exact=True).fill('30')
        f.get_by_label('Reps for step 1',exact=True).fill('8')
        f.locator('#r14Save').click()
        assert f.evaluate('plans.at(-1).sequence[0].targets28')=={'left':5,'right':None,'rest':30,'reps':8}
        assert p.evaluate("async()=>{await fitnessAccount.flush();return fitnessAccount.sync}")=='synced'
        print('PASS editable per-side loads, reps and rest sync')
        # The virtual camera is blank. Keep its actual video track and
        # MediaRecorder but supply one visible torso, then a bystander.
        f.evaluate("""()=>{
          // Synthetic observations represent a 10 Hz camera. The renderer
          // may be much slower than that in software. Keep the real video,
          // light, occupancy and MediaRecorder clocks. calibration32.cjs
          // checks the independent low-rate warning with slow samples.
          const monitor=Calibration32.monitor
          Calibration32.monitor=()=>{
            const sample=monitor()
            let at=0
            return (canvas,t,motion)=>sample(canvas,at+=.1,motion)
          }
          window.present30=0
          const person=x=>Array.from({length:33},(_,i)=>({x:x+(i%2?.05:-.05),y:i<13?.25:i<23?.44:i<25?.55:i<27?.72:.93,z:0,visibility:.99}))
          window.createSceneDetector30=async()=>({close(){},detectForVideo(){
            const landmarks=[person(.3),person(.7)].slice(0,present30)
            return {landmarks,worldLandmarks:landmarks}
          }})
        }""")
        f.locator('#workRecord').click()
        f.locator('#wdStart').click()
        wait_live()
        f.wait_for_function('()=>tracker.video.currentTime>.5',timeout=40000)
        assert f.evaluate('waitUntil===Infinity')
        assert f.evaluate('sessionCamera.clipStart===null&&sessionCamera.recording')
        f.evaluate('window.present30=1')
        f.wait_for_function('sessionCamera.clipStart!==null')
        p.wait_for_timeout(1500)
        f.evaluate('window.present30=2')
        f.wait_for_function('!sessionCamera.recording&&!workoutRecordings.busy')
        assert f.evaluate('live&&tracker.running')
        print('PASS empty room not recorded, solo clip ended automatically on bystander')
        f.locator('#wdStart').click()
        f.wait_for_function('!live&&!workoutRecordings.busy')
        f.locator('#wdStart').click()
        wait_live()
        f.locator('#wdStart').click()
        f.wait_for_function('!live&&!mainCamera173.locked')
        f.locator('#workRecordings').click()
        f.locator('dialog[open]').first.get_by_text('Delete',exact=True).wait_for()
        assert f.locator('dialog[open]').first.get_by_text('Delete',exact=True).count()==1
        print('PASS recording finalized once, followed by a new session without reloading')
        assert not errors,errors
        b.close()


if __name__=='__main__':
    main(site_dir())
