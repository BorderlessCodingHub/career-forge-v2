"""Career Forge standalone laboratory. A real, deterministic evaluator for one chapter.
No LLM inference, external service, SDK, or live customer data.
"""
from __future__ import annotations
import hashlib, json, math, random, re, statistics
from collections import Counter, defaultdict

class InvalidEvidence(ValueError):
    pass

def require(condition, message):
    if not condition:
        raise InvalidEvidence(message)

def fraction(n, denominator):
    require(denominator > 0, 'undefined metric: no judged denominator')
    return round(n / denominator, 6)

def percentile(xs, p):
    require(xs and 0 <= p <= 1, 'invalid percentile')
    values = sorted(xs)
    index = math.ceil(p * len(values)) - 1
    return values[max(0, index)]

def exact_route(value, allowed):
    return value in allowed

def normalize(text):
    return ' '.join(re.findall('[\\w-]+', str(text).casefold()))

def stable_hash(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def choose_experiment(data):
    require(all((k in data for k in ('cases', 'task'))), 'dataset task/cases required')
    task = data['task']
    cases = data['cases']
    require(isinstance(cases, list) and cases, 'cases required')
    require(len({c['id'] for c in cases}) == len(cases), 'duplicate case ID')
    return (task, cases)

TOPIC='sampling'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    groups = defaultdict(lambda: {'n': 0, 'passes': 0})
    for c in cases:
        require(c['group'] and isinstance(c['pass'], bool), 'bad stratum')
        groups[c['group']]['n'] += 1
        groups[c['group']]['passes'] += int(c['pass'])
    weights = fixture.get('weights', {})
    require(set(weights) == set(groups) and all((v >= 0 for v in weights.values())) and (abs(sum(weights.values()) - 1) < 1e-08), 'invalid sampling weights')
    raw = fraction(sum((x['pass'] for x in cases)), len(cases))
    adjusted = sum((weights[g] * v['passes'] / v['n'] for g, v in groups.items()))
    return {'naive_rate': raw, 'stratified_rate': round(adjusted, 6), 'groups': dict(groups), 'weights_are_assumptions': True}
