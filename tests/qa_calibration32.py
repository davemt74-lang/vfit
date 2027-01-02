"""Use a real signed-in Workout, deterministic poses and a disposable body profile."""
import os
from playwright.sync_api import sync_playwright
from check_gates import fixture, site_dir
from qa_members import auth, settled, studio


def run(site):
    with fixture(site) as (db, port), sync_playwright() as pl:
        browser = pl.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=[
            '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle'])
        page = browser.new_page(viewport={'width':1280, 'height':850}, service_workers='block')
        base = f'http://127.0.0.1:{port}/'
        page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        # The test exercises profile and pose state only. Avoid drawing meshes
        # while the software renderer is sharing a CI worker.
        page.add_init_script('''(() => {
          for(const fn of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced']){
            for(const ctx of [WebGLRenderingContext,WebGL2RenderingContext])ctx.prototype[fn]=()=>{}
          }
        })()''')
        page.goto(base+'#register')
        settled(page)
        auth(page, True)
        studio(page)
        frame = page.locator('#room iframe').element_handle().content_frame()
        js = frame.evaluate
        js("""()=>{
          renderer.render=()=>{}
          window.createCoreTracker=options=>{
            if(!options.workoutReady()||!options.workoutSolo())throw Error('Unprotected scan')
            window.input32=options.onPresence
            return {start(){},stop(){}}
          }
          window.clock32=0
          window.frames32=(n,mode='stand')=>{
            const world=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:.99}))
            for(let i=0;i<2;i++){
              const sign=i===0?1:-1
              for(const [j,x,y] of [[11,.187,-.47],[13,.187,-.16],[15,.187,.094],[23,.0885,0],[25,.0885,.446],
                                  [27,.0885,.882],[29,.0885,.892],[31,.09,.90]]){
                Object.assign(world[j+i],{x:x*sign,y})
              }
              if(mode==='arms')for(const j of [13,15])Object.assign(world[j+i],{x:(j===13?.497:.751)*sign,y:-.47})
            }
            const landmarks=world.map(v=>({...v,x:.5+v.x*.46,y:.45+v.y*.52}))
            if(mode==='knees')landmarks[25].visibility=landmarks[26].visibility=0
            for(let i=0;i<n;i++)window.input32({world,landmarks,state:'person',t:(++clock32)/10,aspect:1.25,
              people32:mode==='two'?2:1,source32:'camera'})
          }
          fitnessCalibration.open()
        }""")
        assert js("fitnessBodyLink.active")
        frame.check('#cal16Fit')
        frame.fill('#cal16Height','70' if js("fitnessBodyLink.profile.unit==='us'") else '178')
        frame.click('#cal16Start')
        js("frames32(62); frames32(1,'two'); frames32(28); frames32(1,'knees'); frames32(10)")
        assert 'Stand naturally' in frame.inner_text('#cal16Step'), frame.inner_text('#cal16')
        assert not js("!!fitnessBodyLink.profile.calibration")
        js("frames32(15)")
        assert 'Raise both arms' in frame.inner_text('#cal16Step'), frame.inner_text('#cal16')
        frame.click('#cal16Next')
        assert not js("!!fitnessBodyLink.profile.height")
        frame.click('#cal16Save')
        frame.wait_for_function("!document.getElementById('cal16').inert")
        prior = js('fitnessBodyLink.profile')
        assert prior.get('shoulders') and prior['calibration']['v']==2, frame.inner_text('#cal16')
        assert js("fitnessBodyLink.checkins.length") == 0
        frame.select_option('#cal16Target','2')
        frame.click('#cal16Start')
        js("frames32(76,'arms')")
        assert 'Review your baseline' in frame.inner_text('#cal16Step'), frame.inner_text('#cal16')
        frame.click('#cal16Save')
        frame.wait_for_function("!document.getElementById('cal16').inert")
        result = js('fitnessBodyLink.profile.calibration')
        assert result.get('armRaise')==90 and prior['calibration']['steps']['Stand']==result['steps']['Stand'], result
        assert js("fitnessBodyLink.checkins.length") == 0
        page.once('dialog', lambda d:d.accept())
        frame.click('#cal16Reset')
        frame.wait_for_function("!document.getElementById('cal16').inert")
        assert js("!fitnessBodyLink.profile.calibration&&!!fitnessBodyLink.profile.height")
        assert not errors, errors
        print('PASS signed-in camera eligibility, bystander and knee reset, explicit combined fit, partial retake, clear and no check-ins')
        browser.close()


if __name__ == '__main__':
    run(site_dir())
