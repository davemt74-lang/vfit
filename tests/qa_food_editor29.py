"""R29.0–2. Real local diary and storage. No real images sent to third parties."""
import secrets
from http.cookies import SimpleCookie
from playwright.sync_api import expect
from check_gates import Client, fixture, site_dir
from qa_members import browser, settled


def check(site):
    with fixture(site) as (_, port), browser() as (ctx, errors):
        member = Client(port)
        uid = member.api('register', dict(name='Editor', email='editor@example.test',
                                         password=secrets.token_hex(16)))['user']['id']
        url = f'http://127.0.0.1:{port}/'
        ctx.add_cookies([dict(name=m.key, value=m.value, url=url)
                         for m in SimpleCookie(member.cookie).values()])
        page = ctx.new_page()
        page.set_viewport_size(dict(width=390, height=844))
        calls = []
        def ai(route):
            packet = route.request.post_data_json
            assert packet['consent'] and packet['account'] == uid
            assert packet['photo'].startswith('data:image/jpeg;base64,')
            assert not {'notes', 'title', 'ingredients'} & set(packet)
            calls.append(packet.get('kind', 'meal'))
            label = calls[-1] == 'label'
            row = dict(name='Granola' if label else 'Rice', kcal=500 if label else 100,
                       grams=30 if label else 100 if len(calls) == 3 else 300,
                       sodium=0, sugar=None)
            route.fulfill(json=dict(ok=True, ingredients=[row], title=row['name'], remaining=12))
        page.route('**/fitness-api.php?action=ai-food', ai)
        page.route('**/fitness-api.php?action=ai-status', lambda r: r.fulfill(json=dict(
            ok=True, provider='openai', model='test-only', revision='qa',
            foodRemaining=12, remaining=12, foodVision=True)))
        page.goto(url + '#food')
        settled(page)
        page.set_default_timeout(5500)
        click, fill, field = page.click, page.fill, page.locator
        click('#fdNew')
        day = page.input_value('#fdDate')
        history = lambda: member.api('food-list', dict(account=uid, day=day))
        photo = site / 'home/media/food.webp'
        def analyze(role):
            if role != 'before':
                click('#fdAddView')
            page.select_option('#fdRole', role)
            page.set_input_files('#fdFile', photo)
            expect(field('#fdConsent')).not_to_be_checked()
            expect(field('#fdAnalyze')).to_be_disabled()
            page.check('#fdConsent')
            click('#fdAnalyze')
        analyze('before')
        click('#fdApply')
        click('.fdItem summary')
        fill('[data-field=kcal]', '120')
        fill('[data-field=method]', 'Steamed')
        analyze('angle')
        expect(field('#fdProposal input')).not_to_be_checked()
        click('#fdDismiss')
        analyze('after')
        page.check('#fdProposal input')
        click('#fdApply')
        expect(field('.fdItem')).to_have_count(1)
        expect(field('[data-field=grams]')).to_have_value('200')
        expect(field('#fdSummary .fdTotals strong').first).to_have_text('240')
        analyze('label')
        expect(field('#fdLabel_kcal')).to_have_value('150')
        expect(field('#fdLabel_sodium')).to_have_value('0')
        expect(field('#fdLabel_sugar')).to_have_value('')
        expect(field('#fdAte')).to_have_value('')
        fill('#fdCode', '036000291453')
        click('#fdLookup')
        expect(field('#fdCodeStatus')).to_contain_text('final digit')
        # Synthetic UPC-A input JPEG tests the local scanner, including browsers
        # without BarcodeDetector. No extra speech, camera or cloud calls.
        click('#fdAddView')
        page.evaluate("""async () => {
            Object.defineProperty(window,'BarcodeDetector',{value:undefined})
            const bits='10100011010111101010111100011010001101000110101010110110011101001100110101110010011101101100101'
            const c=document.createElement('canvas')
            c.width=480;c.height=240
            const g=c.getContext('2d')
            g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black'
            for(let i=0;i<bits.length;i++)if(bits[i]==='1')g.fillRect(50+i*4,20,4,200)
            const file=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg'))
            const list=new DataTransfer()
            list.items.add(new File([file],'test.jpg',{type:'image/jpeg'}))
            const input=document.querySelector('#fdFile')
            input.files=list.files;input.dispatchEvent(new Event('change'))
        }""")
        page.wait_for_selector('#fdPreview img')
        click('#fdScan')
        expect(field('#fdCode')).to_have_value('036000291452')
        expect(field('#fdCodeStatus')).to_contain_text('No match')
        click('#fdRemove')
        fill('#fdRegion', 'US')
        fill('#fdPackage', '60 g')
        fill('#fdAte', '45')
        click('#fdCheckLabel')
        expect(field('#fdCompare')).to_contain_text('225 kcal')
        click('#fdUseLabel')
        expect(field('#fdSummary .fdTotals strong').first).to_have_text('465')
        assert calls == ['meal', 'meal', 'meal', 'label'] and history()['entries'] == []
        click('#fdLibrary summary')
        page.select_option('#fdFavorite', index=1)
        click('#fdRemember')
        expect(field('#fdLibStatus')).to_contain_text('Saved')
        assert history()['library'][0]['ingredients'][0]['code'] == '036000291452'
        click('#fdUndo')
        expect(field('#fdLibStatus')).to_contain_text('undone')
        assert not history()['library']
        click('#fdRemember')
        expect(field('#fdLibStatus')).to_contain_text('Saved')
        click('#fdLabelTool summary')
        fill('#fdCode', '036000291452')
        click('#fdLookup')
        click('#fdProducts button')
        expect(field('#fdServing')).to_have_value('30')
        expect(field('#fdLabel_kcal')).to_have_value('150')
        expect(field('#fdRegion')).to_have_value('US')
        expect(field('#fdPackage')).to_have_value('60 g')
        fill('#fdAte', '45')
        click('#fdCheckLabel')
        click('#fdUseLabel')
        expect(field('.fdItem')).to_have_count(2)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        click('#fdSave')
        page.wait_for_selector('[data-entry] img')
        saved = history()['entries'][0]
        rice, granola = saved['ingredients']
        assert rice['grams'] == 200 and rice['served'] == 300 and rice['kcal'] == 120
        assert rice['method'] == 'Steamed'
        assert granola['grams'] == 45 and granola['kcal'] == 500 and granola['servingGrams'] == 30
        assert [v['role'] for v in saved['views']] == ['angle', 'after', 'label']
        click('[data-entry]')
        click('[data-shot="2"]')
        page.wait_for_selector('#fdPreview img')
        assert page.input_value('#fdRole') == 'after'
        click('#fdRemove')
        click('#fdSave')
        page.wait_for_selector('[data-entry]')
        updated = history()['entries'][0]
        assert len(updated['views']) == 2 and updated['ingredients'][0]['id'] == rice['id']
        click('#fdRepeatNow')
        assert not field('#fdPreview img').count()
        expect(field('.fdItem')).to_have_count(2)
        page.once('dialog', lambda d: d.accept())
        click('#fdCancel')
        click('#fdNew')
        fill('#fdSearch', 'Rice')
        field('#fdMatches button').filter(has_text='FDC').first.click()
        fill('[data-field=grams]', '400')
        click('#fdLibrary summary')
        page.select_option('#fdKind', 'recipe')
        fill('#fdSaveName', 'My four portions')
        fill('#fdYield', '800')
        fill('#fdCount', '4')
        click('#fdRemember')
        expect(field('#fdLibStatus')).to_contain_text('Saved')
        click('.fdItem .fdRemove')
        click('#fdInsert')
        expect(field('[data-field=grams]')).to_have_value('200')
        click('#fdQuantities summary')
        for _ in range(2):
            fill('#fdPhrase', 'I ate half my portion')
            click('#fdTry')
            click('#fdUse')
            expect(field('[data-field=grams]')).to_have_value('100')
        fill('#fdPhrase', '2 cups')
        click('#fdTry')
        expect(field('#fdSpoken')).to_contain_text('grams per cup')
        fill('#fdCup', '80')
        click('#fdTry')
        click('#fdUse')
        expect(field('[data-field=grams]')).to_have_value('160')
        # A real browser media stream generated from canvas, no device permission.
        page.evaluate("""() => {
            window.tracks=[]
            Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async options=>{
              if(options.audio!==false)throw Error('Unexpected audio')
              const c=document.createElement('canvas');c.width=c.height=300
              c.getContext('2d').fillRect(20,20,70,70)
              const stream=c.captureStream(15);tracks.push(stream.getVideoTracks()[0])
              return stream
            }}})
        }""")
        click('#fdLive')
        expect(field('#fdShutter')).to_be_enabled()
        click('#fdFlip')
        expect(field('#fdShutter')).to_be_enabled()
        assert page.evaluate("tracks.length===2 && tracks[0].readyState==='ended'")
        click('#fdStop')
        click('#fdLive')
        click('#fdShutter')
        page.wait_for_selector('#fdPreview img')
        assert page.evaluate("tracks.every(t=>t.readyState==='ended')")
        assert 'Captured' in page.inner_text('#fdStamp')
        click('#fdSave')
        page.wait_for_selector('[data-entry]')
        copy = next(e for e in history()['entries'] if e['id'] != saved['id'])
        assert 'FDC' in copy['ingredients'][0]['source']
        assert copy['capturedAt'] and copy['ingredients'][0]['cupGrams'] == 80
        assert not errors, errors
        print('PASS reviewed multi-view estimates, leftovers, label and barcode reconciliation, library undo, repeat, recipe portions, camera flip/stop and persistence')


if __name__ == '__main__':
    check(site_dir())
