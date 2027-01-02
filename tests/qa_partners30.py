"""Two separate signed-in browser contexts exercise a real studio enrollment."""
import secrets
from check_gates import fixture, site_dir
from qa_members import browser, settled, studio


def member(ctx, url, name):
    page = ctx.new_page()
    page.set_default_timeout(18000)
    page.goto(url + '/#register')
    settled(page)
    form = page.locator('form[data-form=register]')
    form.locator('[name=name]').fill(name)
    form.locator('[name=email]').fill(secrets.token_hex(10)+'@example.test')
    form.locator('[name=password]').fill(secrets.token_hex(18))
    form.locator('[type=submit]').click()
    page.locator('#joinPartner30').wait_for()
    return page


def run(app):
    with fixture(app) as (_, port), browser() as (ctx, errors):
        url = f'http://127.0.0.1:{port}'
        mobile = ctx.browser.new_context(viewport={'width': 360, 'height': 700}, service_workers='block')
        mobile.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        mobile.on('page', lambda page: page.on('pageerror', lambda e: errors.append(str(e))))
        host = member(ctx, url, 'HostQA')
        partner = member(mobile, url, 'PartnerQA')
        partner.locator('#joinPartner30').click()
        studio(host)
        session = secrets.token_hex(16)
        def command(action, args=''):
            return host.evaluate("""() => partners30.%s(document.querySelector('#room iframe').contentWindow,'%s'%s)""" % (action, session, args))
        assert command('status') == {'state': 'guest', 'joined': False}
        assert command('finish', ',{reps:9,activeSeconds:33}')['state'] == 'guest'
        assert host.evaluate("partners30.status(window,'"+session+"').state") == 'guest'
        command('open')
        panel = host.locator('#partnerDialog30')
        panel.get_by_text('Create one-time code').click()
        code = panel.locator('output').inner_text()
        other = partner.locator('#partnerDialog30')
        other.locator('[name=partnerCode30]').fill(code)
        required = other.get_by_role('checkbox', name='I am the second participant.')
        learn = other.get_by_role('checkbox', name='Optional. Send up to 12 of my')
        assert not required.is_checked() and not learn.is_checked()
        required.check()
        assert not learn.is_checked()
        other.get_by_text('Join as partner').click()
        match = other.locator('output').inner_text()
        panel.get_by_text("Matches · confirm partner").wait_for()
        assert match == panel.locator('output').inner_text() and match != code
        panel.get_by_text('Matches · confirm partner').click()
        panel.wait_for(state='hidden')
        other.get_by_text('Joined as partner').wait_for()
        assert command('status') == {'state': 'joined', 'joined': True}
        host.goto(url + '/?reopen=1')
        settled(host)
        studio(host)
        assert command('status')['joined'] is False
        assert command('refresh')['joined'] is True
        result = ',{title:"Private",reps:7,activeSeconds:22.5,visibleSeconds:90,comparableSeconds:78,synchronizedReps:5}'
        # Drop only the first response, after the server has committed.
        def lose_receipt(route):
            assert route.fetch().ok
            route.abort()
        host.route('**/fitness-api.php?action=partners30-finish', lose_receipt, times=1)
        assert host.evaluate("""() => partners30.finish(document.querySelector('#room iframe').contentWindow,
                              '%s'%s).catch(()=>false)""" % (session, result)) is False
        panel.get_by_text('Retry', exact=True).click()
        panel.get_by_text('Withdraw proposal').wait_for()
        panel.get_by_text('Your partner can review their result', exact=False).wait_for()
        panel.get_by_text('Done').click()
        assert command('finish',result)['state'] == 'pending'
        other.get_by_text('22.5 active seconds').wait_for()
        assert not any(v in other.inner_text() for v in ['Private','HostQA','90 active','78 active'])
        assert other.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        assert partner.evaluate('fitnessAccount.completedWorkouts().length') == 0
        other.locator('input[type=number]').fill('6')
        other.get_by_text('Save to my history').click()
        other.get_by_text('Saved to your workout history.').wait_for()
        summary, = partner.evaluate('fitnessAccount.completedWorkouts()')
        assert summary['total'] == 22.5 and summary['reps30'] == 6 and summary['partner30']
        assert command('refresh')['state'] == 'saved'
        assert host.evaluate('fitnessAccount.completedWorkouts().length') == 0
        assert not errors, errors
        print('PASS desktop Workout + mobile member consent, refresh after reload, correction and separate history')
        mobile.close()


if __name__ == '__main__':
    run(site_dir())
