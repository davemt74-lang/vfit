"""R28 against a disposable full site, the real encrypted journal and a signed-in studio."""
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect
from check_gates import fixture, site_dir
from qa_members import browser, settled, auth, click, check_widths, logout


def verify_retry(p):
    """The PHP suite checks real signatures. Inject a lost reply here to exercise the UI."""
    attempts, tickets = [], []

    def respond(route):
        req = route.request
        action = parse_qs(urlsplit(req.url).query)['action'][0]
        body = req.post_data_json
        payload = dict(ok=True, state='ready', automatic=False)
        if action == 'reports-preview':
            tickets.append('preview' + str(len(tickets) + 1))
            payload.update(state='preview', preview=tickets[-1],
                           summary=dict(moves=[['Seated curl', 60, None]], seconds=60, started=body['start']//1000))
        elif action == 'reports-send':
            attempts.append(body)
            if len(attempts) == 1:
                return route.fulfill(status=502, json=dict(ok=False, error='No receipt'))
            payload.update(state='sent')
        else:
            assert action == 'reports-status'
        return route.fulfill(json=payload)

    p.route('**/fitness-api.php?action=reports-*', respond)
    p.evaluate('fitnessAccount.user.vp3 = fitnessAccount.session.vp3Ready = true')
    click(p, '[data-route=account]')
    expect(p.locator('#reportEntry option')).to_have_count(1)
    click(p, '[data-action=reports-send]')
    click(p, '#preview23 button.primary')
    expect(p.locator('#unconfirmed28')).to_contain_text('unconfirmed')
    expect(p.locator('#notice')).to_have_text('No receipt')
    click(p, '[data-action=reports-send]')
    click(p, '#preview23 button.outline')
    expect(p.locator('#preview23')).to_have_count(0)
    assert len(attempts) == 1
    click(p, '[data-action=reports-send]')
    click(p, '#preview23 button.primary')
    expect(p.locator('#reportNote')).to_contain_text('received')
    expect(p.locator('#unconfirmed28')).to_be_hidden()
    assert len(tickets) == 3 and len(attempts) == 2
    assert attempts[0]['start'] == attempts[1]['start']
    assert all(a['id'] == 'id28' and a['confirm'] and not a['detail'] for a in attempts)
    assert [a['preview'] for a in attempts] == [tickets[0], tickets[2]]
    assert p.evaluate("fitnessAccount.read('report-receipts28', [])") == []
    print('PASS R28 unconfirmed delivery, fresh preview, cancel, same reference and acknowledgement')


def verify_personal_report30(p):
    # Browser exercises the real journal, duplicate equipment updates and
    # disclosure controls. The signed two-server test covers the receiver.
    p.unroute('**/fitness-api.php?action=reports-*')
    withdrawals = []

    def respond(route):
        req = route.request
        action = parse_qs(urlsplit(req.url).query)['action'][0]
        payload = dict(ok=True, state='ready', automatic=False, canDetail=True,
                       detailed=True, workoutRevisions=True)
        if action == 'reports-withdraw':
            withdrawals.append(req.post_data_json)
            payload['state'] = 'removed'
        else:
            assert action == 'reports-status'
        return route.fulfill(json=payload)

    p.route('**/fitness-api.php?action=reports-*', respond)
    click(p, '[data-route=home]')
    click(p, '[data-route=progress]')
    p.get_by_text('Review or exclude a workout', exact=True).click()
    p.get_by_text('Correct start time', exact=True).click()
    before = p.evaluate('fitnessAccount.completedWorkouts()[0].start')
    corrected = p.evaluate("""() => {
        const t=Date.now()-3600000
        return new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16)
    }""")
    p.locator('#start30').fill(corrected)
    p.locator('#saveStart30').click()
    expect(p.locator('#result28')).to_contain_text('Time updated in Fitness')
    current = p.evaluate('fitnessAccount.completedWorkouts()[0].start')
    assert before != current
    assert p.evaluate("""async ([before,current])=>Object.values((await fitnessAccount.api('journal-list',
        {account:fitnessAccount.user.id})).items).filter(v=>v.rows[0]?.originalStart30===before&&
        v.rows[0]?.start===current).length""", [before, current]) == 2
    assert not withdrawals
    p.locator('#excludeCloud30').check()
    p.locator('#toggle28').click()
    expect(p.locator('#result28')).to_contain_text('VP3 report withdrawn.')
    assert len(withdrawals) == 1 and withdrawals[0]['confirm'] and withdrawals[0]['start'] == current
    click(p, '[data-route=account]')
    expect(p.locator('#reportEntry')).to_have_count(0)
    p.get_by_text('Withdraw one VP3 report', exact=True).click()
    p.once('dialog', lambda d: d.accept())
    click(p, '[data-action=reports-withdraw]')
    expect(p.locator('#reportNote')).to_contain_text('Report withdrawn.')
    assert len(withdrawals) == 2 and withdrawals[0] == withdrawals[1]
    print('PASS R30 time correction in both journals, explicit exclusion withdrawal and retry for excluded workouts')


def check(src):
    with fixture(src) as (db, port), browser() as (ctx, errors):
        url = f'http://127.0.0.1:{port}/'
        p = ctx.new_page()
        sent = []
        p.on('request', lambda r: sent.append(r.url) if 'action=reports-' in r.url or 'action=ai-' in r.url else None)
        p.goto(url+'#plan-review')
        settled(p)
        expect(p.locator('[data-form=login]')).to_be_visible()
        auth(p, True)
        expect(p.locator('#b15Main')).to_contain_text('Choose your own routine')
        assert p.evaluate('fitnessBody.link().recommendation') is None
        assert not p.locator('#room iframe').count()
        p.evaluate("""async () => {
            const a=fitnessAccount, owner=a.user.id
            await a.api('body-save',{account:owner,profile:{goal:'core',minutes:8,equipment:'chair',
                specialist:true,mobility:'Private note for test'},version:0})
            const row={id:'id28',kind:1,workspace:'workout',start:Date.now()-120000,total:60,
                plan:'Private plan 28',goals:[],active:Array(24).fill(22),sustained:Array(24).fill(5),
                longest:Array(24).fill(15),moves:[['Seated curl',60]],station28:['chair','chair','chair'],
                auto18:[2,4,6].map(t=>[t,'Seated curl','both',15,2,70,60,null,'manual']),
                guide28:{version:1,steps:[{move:'Seated curl',station:'chair',target:60,seconds:60,state:'complete',reason:'fixed'}]},
                strength19:{reps:[1,2,3].map(()=>[5,10,null,null,null,null,0,1,1]),
                    sets21:[1,2,3].map(i=>[+(i===1),2000,70,70])}}
            for(const prefix of ['r4','chair.r5'])
                await a.api('journal-save',{account:owner,key:'vp3.fitness.'+prefix+'.sessions',version:0,rows:[row]})
            await a.pull()
        }""")
        p.reload()
        settled(p)
        expect(p.locator('.plan28')).to_contain_text('8 min')
        expect(p.locator('#b15Main')).to_contain_text('1 camera workout')
        expect(p.locator('#b15Main')).to_contain_text('1m this week')
        assert 'Private note for test' not in p.locator('#b15Main').inner_text()
        assert p.evaluate('fitnessBody.link().recommendation.equipment') == 'chair'
        check_widths(p, 'R28 weekly review')
        click(p, '[data-route=progress]')
        expect(p.locator('#sets28')).to_contain_text('3 reps')
        expect(p.locator('#sets28')).to_contain_text('L 5 lb / R 10 lb')
        expect(p.locator('#workload28')).to_contain_text('Longest hold 15s')
        assert p.locator('#history28 option').count() == 1
        p.get_by_text('Review or exclude a workout', exact=True).click()
        p.get_by_text('Guide steps and outcomes', exact=True).click()
        expect(p.locator('#guide28')).to_contain_text('complete')
        check_widths(p, 'R28 progress and history')
        p.locator('#toggle28').click()
        expect(p.locator('#result28')).to_contain_text('Workout updated.')
        expect(p.locator('#toggle28')).to_have_text('Include again')
        expect(p.locator('#sets28')).to_be_empty()
        assert p.evaluate('fitnessAccount.completedWorkouts().length') == 0
        assert p.evaluate("""async()=>Object.values((await fitnessAccount.api('journal-list',
          {account:fitnessAccount.user.id})).items).filter(v=>v.rows[0]?.excluded28).length""") == 2
        p.locator('#toggle28').click()
        expect(p.locator('#sets28')).to_contain_text('3 reps')
        assert p.evaluate('fitnessAccount.completedWorkouts().length') == 1
        p.locator('#feel28').select_option(label='About usual')
        p.locator('#saveFeel28').click()
        expect(p.locator('#feelResult28')).to_have_text('Saved to your diary.')
        assert b'About usual' not in db.execute("SELECT record FROM fit_body_entries").fetchone()[0].encode()
        p.reload()
        settled(p)
        expect(p.locator('#recentFeel28')).to_contain_text('About usual')
        expect(p.locator('#sets28')).to_contain_text('3 reps')
        assert not sent, sent
        print('PASS R28 duplicate sessions, comparable records, private diary check-in, synced exclusion, undo and guide history')
        logout(p)
        p.goto(url+'#plan-review')
        settled(p)
        auth(p)
        expect(p.locator('.plan28')).to_contain_text('8 min')
        click(p,'[data-launch="workout:smart"]')
        studio=p.frame_locator('#room iframe')
        expect(studio.locator('#r14Minutes')).to_be_visible(timeout=25000)
        expect(studio.locator('#r14Minutes')).to_have_value('8')
        expect(studio.locator('#r14Goal')).to_have_value('core')
        expect(studio.locator('#r14Station')).to_have_value('chair')
        before = p.evaluate('fitnessAccount.rows("plans")')
        studio.locator('#r14Cancel').click()
        assert p.evaluate('fitnessAccount.rows("plans")') == before
        assert not sent, sent
        print('PASS R28 login return, editable plan handoff and cancellation without AI or report requests')
        studio.locator('#modeHome').click()
        p.locator('#room iframe').wait_for(state='detached')
        verify_retry(p)
        if p.locator('#legacyWarning30').count():
            expect(p.locator('#legacyWarning30')).to_be_visible()
            expect(p.locator('#reportEntry')).to_be_visible()
            verify_personal_report30(p)
        assert not errors,errors


if __name__=='__main__':
    check(site_dir())
