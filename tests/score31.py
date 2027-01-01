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
    return (e.get('person') or 'Both', e['drill'], e['kind'], str(e.get('side', '')))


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
    if trial['version'] != 31 or truth['partition'] not in ('tuning', 'evaluation'):
        raise ValueError('Unknown trial or partition')
    result = dict(partition=truth['partition'], complete=trial['complete'],
                  duration=trial['duration'], dropped=trial['lost'], unknowns=len(trial['gaps']),
                  tracked=trial['tracked'], matchedSeconds=trial['matched'],
                  reviewFlags=len(trial['labels']), ambiguous=truth['ambiguous'],
                  identityErrors=truth['identityErrors'], crossings=truth['crossings'])
    # An annotation interval records independent visible and correctly assigned
    # roles. Count pauses and errors against eligible time, even with no frames.
    visible, ok = defaultdict(float), defaultdict(float)
    previous = 0
    for start, end, seen, correct in truth['intervals']:
        if not (previous == start < end <= trial['duration'] and set(correct) <= set(seen) <= set('AB')):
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
    print('PASS independent observer scoring, wrong actor, unknowns, duplicate and missed events')


if __name__ == '__main__':
    if len(argv)==1:
        test()
    else:
        print(json.dumps(score(*(json.loads(Path(p).read_text()) for p in argv[1:])), indent=2))
