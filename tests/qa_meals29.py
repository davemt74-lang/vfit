"""R29 PHP persistence, grocery planner, and write-only offline capture on loopback."""
import base64
import os
import secrets
from http.cookies import SimpleCookie

from playwright.sync_api import sync_playwright, expect
from check_gates import Client, fixture, site_dir
from qa_members import settled


def run(site):
    with fixture(site) as (db, port), sync_playwright() as app:
        client=Client(port)
        owner=client.api('register',dict(name='Diner',email='test@vp3.example',password=secrets.token_hex(21)))['user']['id']
        def send(action,fields,code=200):
            return client.api('food-'+action,dict(fields,account=owner),code)
        def uid():
            return secrets.token_hex(16)
        jpeg='data:image/jpeg;base64,'+base64.b64encode((site/'home/media/bicycle.jpg').read_bytes()).decode()
        day='2026-12-31'
        view=uid()
        base=dict(id=uid(),version=0)
        stage=dict(base,view=view,photo=jpeg)
        send('stage',stage)
        send('stage',stage)
        assert db.execute('SELECT COUNT(*) FROM fit_food_views29').fetchone()[0]==1
        row=dict(name='Oats',grams=45,served=60,kcal=500,source='Label',id=uid(),code='12345670',servingGrams=30)
        payload=dict(base,day=day,meal='dinner',time='20:30',zone='America/Phoenix',photo=jpeg,
                     photoRole='before',schema=29,ingredients=[row],requestId=uid(),
                     views=[dict(id=view,role='after',capturedAt=1000000000000)])
        for change in (dict(ingredients=[row,row]),dict(ingredients=[dict(row,served=20)]),
                       dict(ingredients=[dict(row,code='12345677')]),dict(views=[dict(id=uid(),role='after')])):
            send('save',{**payload,**change},409 if 'views' in change else 422)
        result=send('save',payload)['entry']
        assert result['views'][0]['photoAt'] and result['ingredients'][0]['servingGrams']==30
        send('stage',stage)
        assert send('save',payload)['entry']==result
        old=dict(id=base['id'],version=1)
        send('save',dict(payload,version=1,schema=28),409)
        assert send('photo',dict(old,view=view))['data'].startswith('data:image/jpeg;base64,')
        send('delete',dict(old,schema=29))
        send('save',payload,404)
        assert not db.execute('SELECT 1 FROM fit_food_views29').fetchone()
        print('PASS multi-view staging, retries, protected snapshots, receipt after reconnect, delete replay')
        recipe=dict(name='Oats for two',kind='recipe',servings=2,meal='breakfast',ingredients=[row],
                    yieldGrams=60,restaurant='',id=uid(),version=0)
        send('library-save',recipe)
        send('library-save',recipe,409)
        browser=app.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        ctx=browser.new_context(viewport={'width':390,'height':844},reduced_motion='reduce')
        ctx.set_default_timeout(13000)
        url=f'http://127.0.0.1:{port}/'
        ctx.add_cookies([dict(name=c.key,value=c.value,url=url) for c in SimpleCookie(client.cookie).values()])
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url+'#food')
        settled(p)
        p.locator('.plan29 > summary').click()
        form=p.locator('.plan29 form')
        form.locator('[name=count]').fill('2')
        form.locator('button[type=submit]').click()
        p.locator('.meal29name').wait_for()
        p.locator('.plan29 details summary').click()
        cart=p.locator('[data-lines]')
        expect(cart).to_have_value('45 g Oats')
        p.locator('[data-item]').fill('10')
        expect(cart).to_have_value('35 g Oats')
        p.locator('[data-stock]').click()
        expect(p.locator('[data-status]').last).to_have_text('Pantry updated.')
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        date=form.locator('[name=day]').input_value()
        assert not send('list',{'day':date})['entries']
        p.get_by_text('Review & log',exact=True).click()
        p.locator('#fdSave').click()
        p.locator('[data-entry]').wait_for()
        summary=send('range',{'from':date,'to':date})['days'][0]
        assert summary['totals']['kcal']['value']==225 and summary['meals']==1,summary
        print('PASS meal planning, raw quantities, pantry deduction, cooked yield, explicit diary conversion')
        p.on('dialog',lambda d:d.accept())
        p.get_by_text('Enable offline meals',exact=True).click()
        p.locator('.device29 a').wait_for()
        p.evaluate('navigator.serviceWorker.ready')
        ctx.set_offline(True)
        p.goto(url)
        assert p.title().startswith('Offline meal'),p.title()
        p.fill('#name','Private pending meal')
        p.set_input_files('#photo',site/'home/media/bicycle.jpg')
        p.locator('canvas').wait_for()
        p.locator('form button').click()
        expect(p.locator('[role=status]')).to_contain_text('Pending')
        # Keep the pending meal if the interface comes up before Fitness responds.
        p.evaluate("window.dispatchEvent(new Event('online'))")
        expect(p.locator('[role=status]')).to_contain_text('Pending')
        assert p.evaluate("""async()=>{const c=await caches.open('vfit-meal-shell-v33.0');
            const keys=await c.keys();return keys.length===4&&keys.every(r=>r.url.includes('meal-')&&!r.url.includes('?'))}""")
        ctx.set_offline(False)
        p.wait_for_url(url+'#food')
        p.get_by_text('Private pending meal',exact=True).wait_for()
        p.reload()
        p.get_by_text('Private pending meal',exact=True).wait_for()
        assert db.execute('SELECT count(*) FROM fit_food_entries').fetchone()[0]==2
        assert not db.execute("SELECT 1 FROM fit_food_entries WHERE details LIKE '%Private pending%'").fetchone()
        p.evaluate("fitnessAccount.auth('logout',{})")
        assert p.evaluate('mealStore29.active()') is None
        assert not errors,errors
        browser.close()
        print('PASS offline cache isolation, fresh navigation, encrypted photo save, reconnect once and logout cleanup')


if __name__=='__main__':
    run(site_dir())
