"""Offline scoring of one consented Lab export against an independent observer.
No upload. Scores describe this trial. Never pool tuning and evaluation pairs.
"""
import json
from collections import defaultdict
from math import ceil
from pathlib import Path
from sys import argv


def ratio(n, d):
    return round(n/d, 5) if d else None


def stats(values):
    v = sorted(values)
    return dict(n=len(v), median=v[ceil(len(v)*.5)-1] if v else None,
                p95=v[ceil(len(v)*.95)-1] if v else None, worst=max(v, default=None))


def key(e):
    # Unilateral events must keep their side. Bilateral squats always use "legs",
    # including older observer sheets that omitted the side.
    kind = e['kind'].removesuffix(' · 2D review')
    drill = e['drill']
    side = e.get('side') or ''
    if not side and kind == 'Rep' and drill in ('Squat', 'Alternate', 'Spot'):
        side = 'legs'
    identity = (e.get('person') or 'Both', drill, kind, str(side))
    if kind == 'Equipment':
        return identity + tuple(str(e.get(k, '')) for k in ('itemNumber', 'from', 'to', 'handPair'))
    return identity + (str(e.get('handPair') or ''),)


def compare(predicted, actual):
    # Monotone one-to-one matching for a fixed tolerance, within a single class.
    a, b = sorted(predicted), sorted(actual)
    i = j = hit = 0
    while i < len(a) and j < len(b):
        if abs(a[i]-b[j]) <= .5:
            hit += 1
            i += 1
            j += 1
        elif a[i] < b[j]:
            i += 1
        else:
            j += 1
    return dict(matches=hit, misses=len(b)-hit, extra=len(a)-hit,
                precision=ratio(hit, len(a)), recall=ratio(hit, len(b)),
                score=ratio(hit, len(a)+len(b)-hit))


def score(trial, truth):
    if trial['version'] not in (31, 32) or truth['partition'] not in ('tuning', 'evaluation'):
        raise ValueError('Unknown trial or partition')
    result = dict(partition=truth['partition'], complete=trial['complete'],
                  duration=trial['duration'], dropped=trial['lost'], unknowns=len(trial['gaps']),
                  tracked=trial['tracked'], matchedSeconds=trial['matched'],
                  reviewFlags=len(trial['labels']), ambiguous=truth['ambiguous'],
                  identityErrors=truth['identityErrors'], crossings=truth['crossings'])
    # An annotation interval records independent visible and correctly assigned
    # roles. Count pauses and errors against eligible time, even with no frames.
    visible, ok = defaultdict(float), defaultdict(float)
    solo = trial.get('mode') == 'solo'
    allowed = set('A' if solo else 'AB')
    previous = 0
    for start, end, seen, correct in truth['intervals']:
        if not (previous == start < end <= trial['duration'] and set(correct) <= set(seen) <= allowed):
            raise ValueError('Use consecutive visible-time intervals from 0 through the end')
        previous = end
        for actor in ('A', 'B', 'AB'):
            if set(actor) <= set(seen):
                visible[actor] += end-start
                if set(actor) <= set(correct):
                    ok[actor] += end-start
    if previous != trial['duration']:
        raise ValueError('Incomplete labels')
    result['coverage'] = {a:dict(visibleSeconds=visible[a], correctSeconds=ok[a],
                                  fraction=ratio(ok[a], visible[a])) for a in ('A','B','AB')}
    result['recoverySeconds'] = stats([v for v in truth['recovery'] if v is not None])
    result['neverRecovered'] = truth['recovery'].count(None)
    result['errorsMetres'] = {name: stats([v['metres'] for v in trial['checks'] if
                              v['type']==kind and v['side']==side]) for kind in ('test','height')
                              for side,name in [(False,'main_'+kind),(True,'side_'+kind)]}
    pred, actual = defaultdict(list), defaultdict(list)
    for e in trial['events']:
        if e['status'] not in ('manual','expired'):
            pred[key(e)].append(e['end'])
    for e in truth['events']:
        actual[key(e)].append(e['end'])
    result['events'] = [{'class':k, **compare(pred[k], actual[k])} for k in sorted(pred.keys()|actual.keys())]
    # Eligibility is only permission to include the trial in an evaluation set.
    # A single clean run cannot establish population-level accuracy.
    reasons = list(trial.get('invalid', []))
    if trial['version'] == 31:
        reasons.append('Historical control')
    if truth['partition'] != 'evaluation':
        reasons.append('Tuning session')
    if not trial['complete'] or trial['lost'] or trial['duration'] != (120 if solo else 300):
        reasons.append('Incomplete trial or dropped events')
    if trial['tracked'] < trial['duration'] * .75 or not trial.get('samples'):
        reasons.append('Insufficient samples')
    if not solo and trial.get('pass') != 'prepared':
        reasons.append('Handoff setup missing')
    if not visible['A'] or not solo and not visible['AB']:
        reasons.append('Missing visible time')
    if not truth['events']:
        reasons.append('No positive reference events')
    if truth['identityErrors']:
        reasons.append('Identity error')
    if not solo and not truth['crossings']:
        reasons.append('No observed crossings')
    for e in truth['events']:
        if e['kind'] == 'Equipment' and any(k not in e for k in ('from','to','handPair','itemNumber')):
            reasons.append('Incomplete handoff reference')
        if not 0 <= e['end'] <= trial['duration']:
            raise ValueError('Reference event outside trial')
    result['eligible'] = not reasons
    result['ineligibleReasons'] = sorted(set(reasons))
    result['mode'] = trial.get('mode', 'pair')
    result['repTotals'] = {}
    for person in sorted(allowed):
        rows = [x for x in result['events'] if x['class'][0] == person and x['class'][2] == 'Rep']
        counts = {k: sum(r[k] for r in rows) for k in ('matches','misses','extra')}
        result['repTotals'][person] = dict(**counts, score=ratio(counts['matches'],sum(counts.values())))
    return result


def test():
    assert compare([1, 1.1], [1])['extra'] == 1
    assert compare([], [1])['recall'] == 0 and compare([], [])['precision'] is None
    assert compare([1], [1.7])['score'] == 0
    e = dict(person='A', drill='Squat', kind='Rep', end=1, status='rejected')
    r = score(dict(version=31, duration=2, complete=False, lost=0, tracked=1,
                   matched=0, gaps=[{}], events=[e], labels=[], checks=[]),
              dict(partition='tuning', intervals=[[0,1,'AB','AB'],[1,2,'AB','B']],
                   recovery=[None, .3], crossings=0, identityErrors=1, ambiguous=0, events=[dict(e,person='B')]))
    assert r['coverage']['AB']['fraction'] == .5 and r['neverRecovered'] == 1
    assert r['events'][0]['extra'] == 1 and r['events'][1]['misses'] == 1
    assert compare([.5],[1])['matches'] == 1 and compare([.499],[1])['misses'] == 1
    trial = dict(version=32, mode='solo', duration=120, complete=True, lost=0, tracked=115,
                 matched=0, gaps=[], events=[dict(e,side='legs')], labels=[], checks=[], samples=[{}])
    truth = dict(partition='evaluation', intervals=[[0,120,'A','A']], recovery=[],
                 crossings=0, identityErrors=0, ambiguous=0, events=[e])
    valid = score(trial,truth)
    assert valid['eligible'] and valid['repTotals']['A']['score'] == 1
    assert not score(dict(trial,tracked=4),truth)['eligible']
    assert not score(dict(trial,lost=1),truth)['eligible']
    transfer = {'kind':'Equipment','drill':'Pass','from':'A','to':'B','itemNumber':2,
                'handPair':'0-1','end':190,'status':'review'}
    pair = dict(trial, mode='pair', duration=300, tracked=275, events=[transfer], **{'pass':'prepared'})
    observer = dict(truth, intervals=[[0,300,'AB','AB']],crossings=2,events=[transfer])
    assert score(pair,observer)['events'][0]['matches']==1
    reverse = {**transfer,'from':'B','to':'A'}
    assert sum(x['matches'] for x in score(pair,dict(observer,events=[reverse]))['events']) == 0
    assert not score(dict(pair,**{'pass':'skipped'}),observer)['eligible']
    print('PASS R32 bilateral squat, transfer direction, solo protocol and trial eligibility')
    print('PASS independent observer scoring, wrong actor, unknowns, duplicate and missed events')


if __name__ == '__main__':
    if len(argv)==1:
        test()
    else:
        print(json.dumps(score(*(json.loads(Path(p).read_text()) for p in argv[1:])), indent=2))
