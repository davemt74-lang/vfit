"""R29.3, .4 and .6 exercise a disposable account and the actual PHP diary."""
from playwright.sync_api import expect
from check_gates import fixture, site_dir
from qa_members import auth, browser, check_widths, click, seed, settled


def check(src):
    with fixture(src) as (db, port), browser() as (ctx, errors):
        page = ctx.new_page()
        page.goto(f'http://127.0.0.1:{port}/')
        settled(page)
        auth(page, True)
        seed(page)
        page.evaluate("""async () => {
            const a=fitnessAccount,account=a.user.id,call=(op,data)=>a.api(op,{account,...data})
            const profile={unit:'metric',height:178,mass:80,waist:90,
                calibration:{v:1,time:Date.now(),views:1,frames:12,quality:.9,standKnee:10,standLean:5,noise:1}}
            const entry={date:'2024-01-01',metrics:{height:178,mass:79,waist:90},measured:['height','mass','waist']}
            await call('body-save',{profile,version:0,entry})
            async function rejected(op,data,status){
                try{await call(op,data)}catch(e){if(e.status===status)return;throw e}
                throw Error('Unexpected success for '+op)
            }
            await rejected('body-history',{version:1,profile,entry},422)
            await rejected('body-history',{version:0,entry},409)
            await rejected('body-history',{version:1,entry:{...entry,measured:['mass','mass']}},422)
            await rejected('body-history',{version:1,entry:{...entry,estimated:['waist']}},422)
            await rejected('body-history',{version:1,entry:{...entry,measured:['leg']}},422)
            await call('body-history',{version:1,entry:{...entry,date:'2024-01-02',metrics:{height:178,mass:78,waist:89}}})
            await call('body-save',{profile,version:2,entry:{...entry,date:'2024-01-23',metrics:{height:178,mass:80,waist:89},measured:['mass']}})
            const now=new Date(),day=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
            const meal={day,time:'12:00',zone:'UTC',meal:'lunch',id:'1'.repeat(32),version:0,schema:29,
              ingredients:[{name:'Diary-only ingredient',grams:200,kcal:200,ml:150,sugar:0}]}
            await call('food-save',meal)
            const image=document.createElement('canvas').toDataURL('image/jpeg')
            await call('food-save',{...meal,id:'2'.repeat(32),meal:'dinner',ingredients:[],photo:image})
            const result=await call('food-range',{from:day,to:day})
            if(JSON.stringify(result).includes('Diary-only')||JSON.stringify(result).includes('image/jpeg'))throw Error('Range leaked details')
            await a.pull()
        }""")
        page.reload()
        settled(page)
        click(page, '[data-route=food]')
        card = page.locator('.n29Card')
        expect(card).to_contain_text('1 meal awaiting review')
        expect(card).to_contain_text('400 kcal')
        expect(card).to_contain_text('1 of 2 rows known')
        click(page, '#n29Water summary')
        page.select_option('#n29Water select', 'oz')
        page.fill('#n29Water [name=volume]', '8')
        click(page, '#n29Water button')
        expect(card).to_contain_text('237 mL')
        expect(card).to_contain_text('387 mL')
        click(page, '#n29Goals summary')
        page.fill('#n29Goals [name=sugar]', '0')
        page.fill('#n29Goals [name=waterMl]', '1000')
        click(page, '#n29Goals button')
        expect(card).to_contain_text('Goals for')
        expect(card).to_contain_text('Goal 0 g')
        page.select_option('#n29Period', '7')
        expect(card).to_contain_text('1 of 7 days with meals')
        expect(card).to_contain_text('1 of 7 days with values')
        click(page, '[data-compare] summary')
        expect(card).to_contain_text('0 of 7 days with meals')
        check_widths(page, 'Nutrition dashboard')
        click(page, '[data-route=body]')
        page.locator('#b15Date').fill('2024-01-23')
        expect(page.locator('#b15History')).to_be_checked()
        page.fill('#bp-mass', '77')
        click(page, '#b15Save')
        expect(page.locator('#n29Diary')).to_contain_text('0 of 7 days with meals')
        data = page.evaluate("""async () => fitnessAccount.api('body-list',{account:fitnessAccount.user.id})""")
        assert data['profile']['mass'] == 80 and data['profile']['calibration']['quality'] == .9
        assert len(data['entries']) == 4 and data['entries'][0]['historyOnly']
        assert data['entries'][0]['metrics'] == {'mass': 77}
        assert data['entries'][0]['measured'] == ['mass']
        assert page.evaluate('fitnessAccount.completedWorkouts()[0].energy[0][1]') == 89
        click(page, '[data-route=progress]')
        expect(page.locator('#n29Progress')).to_contain_text('1 meal awaiting review')
        page.select_option('#b15Period', '0')
        points = page.locator('#b15Measurements circle').evaluate_all('xs=>xs.map(x=>+x.getAttribute("cx"))')
        assert len(points) == 4 and points[2] == points[3]
        assert abs((points[2]-points[1])/(points[1]-points[0])-21) < 1e-6
        page.select_option('#b15Measure', 'waist')
        expect(page.locator('#b15Measurements')).to_contain_text('Carried forward')
        expect(page.locator('#b15Measurements')).to_contain_text('2 measurements')
        check_widths(page, 'Physical progress')
        click(page, '[data-launch="workout:changes"]')
        studio = page.frame_locator('#room iframe')
        expect(studio.locator('#chMeals')).to_contain_text('0 of 7 days with meals', timeout=25000)
        expect(studio.locator('#chNumbers')).to_contain_text('Carried forward')
        studio.locator('#chDate1').select_option('2')
        expect(studio.locator('#chMeals')).to_contain_text('Overlapping dates')
        studio.locator('#chLayer').select_option('3')
        expect(studio.locator('#chMsg1')).to_contain_text('No shared angle')
        studio.locator('#chClose').click()
        studio.locator('#modeHome').click()
        page.locator('#room iframe').wait_for(state='detached')
        page.on('dialog', lambda d: d.accept())
        page.goto(f'http://127.0.0.1:{port}/#body')
        page.locator('#b15Erase').evaluate('e=>e.closest("details").open=true')
        click(page, '#b15Erase')
        expect(page.locator('#bp-mass')).to_have_value('')
        assert db.execute('SELECT COUNT(*) FROM fit_body_entries').fetchone()[0] == 0
        assert db.execute('SELECT COUNT(*) FROM fit_food_entries').fetchone()[0] == 2
        assert not errors, errors
        print('PASS R29 ranges, water and goals, history-only check-ins, chart dates, twin comparison and separate deletion')


if __name__ == '__main__':
    check(site_dir())
