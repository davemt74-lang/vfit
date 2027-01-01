"""End-to-end coach, client and administrator workflows on a disposable installation."""
import os
from pathlib import Path
from playwright.sync_api import expect
from check_gates import fixture, site_dir
from check_schedule import register
from qa_members import browser, settled, auth, click, check_widths


def capture(p, name):
    if os.getenv('VP3_QA_IMAGES'):
        p.screenshot(path=os.path.join(os.environ['VP3_QA_IMAGES'], name+'.png'))


def check(app):
    with fixture(app) as (db, port), browser() as (ctx, errors):
        url = f'http://127.0.0.1:{port}/'
        admin, aid, _ = register(port, 'Owner')
        db.execute('UPDATE fit_users SET admin=1 WHERE id=?', (aid,))
        db.commit()
        _, uid, credentials = register(port, 'CoachQA')
        admin.api('admin-role', dict(id=uid, role='coach', previousRole='customer'))
        coach = ctx.new_page()
        coach.goto(url+'#login')
        settled(coach)
        for name in ['email','password']:
            coach.locator(f'form[data-form=login] [name={name}]').fill(credentials[name])
        click(coach,'form[data-form=login] [type=submit]')
        click(coach,'.coachLinks27 [data-route=availability]')
        editor=coach.locator('form[data-bk-profile]')
        editor.locator('[name=published]').check()
        editor.locator('[name=autoConfirm]').uncheck()
        for idx in range(7):
            editor.locator(f'[data-bk-day="{idx}"]').check()
        check_widths(coach,'Coach schedule editor')
        with coach.expect_response('**/fitness-api.php?action=schedule-save') as saved:
            editor.locator('[type=submit]').click()
        assert saved.value.ok, saved.value.text()
        click(coach,'.top27 [data-route=schedule]')
        coach.locator('.cards27').wait_for()

        member_ctx=ctx.browser.new_context(viewport={'width':1360,'height':850}, reduced_motion='reduce', service_workers='block')
        member_ctx.route('**/*', lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        member_ctx.on('page',lambda pg:pg.on('pageerror',lambda e:errors.append(str(e))))
        p=member_ctx.new_page()
        p.on('dialog',lambda d:d.accept())
        p.goto(url+'#register')
        settled(p)
        auth(p,True)
        click(p,'.services26 [data-route=appointment]')
        click(p,f'[data-bk-coach="{uid}"]')
        click(p,'[data-bk-minutes="60"]')
        p.locator('[data-bk-slot]').first.wait_for()
        check_widths(p,'Coach selection')
        capture(p,'booking27')
        click(p,'[data-bk-slot]')
        click(p,'[data-bk-continue]')
        p.locator('[data-bk-request] [name=message]').fill('QA <test> & details')
        click(p,'[data-bk-request] [type=submit]')
        click(p,'[data-bk-success] [data-route=appointments]')
        expect(p.locator('.slot27')).to_contain_text('Pending')
        click(p,'.slot27')
        click(p,'[data-cmd=reschedule]')
        click(p,'dialog [data-bk-slot]')
        with p.expect_response('**/fitness-api.php?action=schedule-change') as res:
            click(p,'dialog [data-bk-continue]')
        assert res.value.ok, res.value.text()
        p.locator('#calendar27 dialog').wait_for(state='hidden')
        click(coach,'[data-route=home]')
        click(coach,'#calendarNotice27 [data-cmd=pending]')
        expect(coach.locator('select[name=status]')).to_have_value('pending')
        coach.locator('select[name=status]').select_option('')
        click(coach,'[data-key=week]')
        expect(coach.locator('.slot27')).to_contain_text('60 min')
        check_widths(coach,'Coach appointment list')
        capture(coach,'schedule27')
        click(coach,'.slot27')
        expect(coach.locator('#calendar27 dialog')).to_contain_text('QA <test> & details')
        coach.locator('[name=reply]').fill('Join the virtual session')
        click(coach,'[data-key=confirm]')
        expect(coach.locator('dialog .state27')).to_have_text('Confirmed')
        with coach.expect_download() as download:
            click(coach,'[data-cmd=ics]')
        ics=Path(download.value.path()).read_text()
        assert 'BEGIN:VALARM' in ics and 'QA <test>' not in ics
        click(coach,'[data-cmd=convert]')
        click(coach,'[data-cmd=notes]')
        coach.locator('[name=notes]').fill('Client private')
        click(coach,'dialog [type=submit]')
        expect(coach.locator('aside')).to_contain_text('Client private')
        print('PASS coach approval, reschedule, calendar reminder, client conversion and private profile')

        click(coach,'[data-cmd=log]')
        form=coach.locator('form[data-edit27=workout]')
        form.locator('[name=title]').fill('Balance practice')
        form.locator('[name=minutes]').fill('40')
        form.locator('[name=effort]').fill('7')
        click(coach,'[data-cmd=add]')
        for key,value in dict(exercise='Weighted march',sets='2',reps='8',weight='10',seconds='60',shared='Well done',notes='Session private').items():
            form.locator(f'[name={key}]').fill(value)
        check_widths(coach,'Workout editor')
        click(coach,'dialog [type=submit]')
        expect(coach.locator('.fig27')).to_contain_text('160')
        click(coach,'.entry27 summary')
        click(coach,'[data-cmd=edit]')
        form.locator('[name=reps]').fill('10')
        click(coach,'dialog [type=submit]')
        expect(coach.locator('.fig27')).to_contain_text('200')
        click(coach,'.entry27 summary')
        check_widths(coach,'Client history and stats')
        capture(coach,'record27')
        click(p,'[data-cmd=refresh]')
        expect(p.locator('.slot27')).to_contain_text('Confirmed')
        click(p,'.entry27 summary')
        expect(p.locator('.entry27')).to_contain_text('Well done')
        assert 'private' not in p.locator('#calendar27').inner_text().lower()
        assert not p.locator('[data-cmd=edit]').count()
        click(p,'.slot27')
        expect(p.locator('#calendar27 dialog')).to_contain_text('Join the virtual session')
        click(p,'dialog [data-key=cancel]')
        expect(p.locator('dialog .state27')).to_have_text('Cancelled')
        print('PASS workout logging, editing, recomputed totals, member summary and cancellation')
        click(coach,'[data-cmd=studio]')
        click(coach,'form[data-edit27=studio] [type=submit]')
        coach.locator('#room iframe').wait_for()
        coach.locator('#loader').wait_for(state='hidden',timeout=45000)
        frame=coach.locator('#room iframe').element_handle().content_frame()
        assert frame.evaluate('window.studioBridge.mode()')=='coach'
        # Simulate a measured interval at the studio boundary without opening a camera.
        frame.evaluate('parent.fitnessHost.coachInterval(window, 12.5)')
        frame.locator('#modeHome').click()
        expect(coach.locator('#dlgTitle27')).to_have_text('Review live session')
        expect(form.locator('[name=seconds]')).to_have_value('13')
        click(coach,'[data-cmd=close]')
        expect(coach.locator('.entry27')).to_have_count(1)
        print('PASS client-specific launch and review of simulated tracked time with no autosave')
        coach.on('dialog',lambda d:d.accept())
        click(coach,'[data-cmd=archive]')
        click(coach,'[data-cmd=roster][data-mode="1"]')
        click(coach,'.person27')
        expect(coach.locator('[data-cmd=archive]')).to_have_text('Restore client')
        click(coach,'[data-cmd=archive]')
        click(coach,'[data-cmd=roster][data-mode="0"]')
        click(coach,'.person27')
        expect(coach.locator('[data-cmd=log]')).to_be_visible()
        p.goto(url+'#clients')
        settled(p)
        p.locator('.services26').wait_for()
        assert not p.locator('#calendar27').count()
        assert not errors,errors
        print('PASS archive, restore and coach-only routing')
        member_ctx.close()


if __name__=='__main__':
    check(site_dir())
