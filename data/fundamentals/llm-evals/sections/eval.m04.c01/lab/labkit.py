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

TOPIC='trace'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    byid = {c['id']: c for c in cases}
    bad = []
    for c in cases:
        parent = c.get('parent_id')
        require(c['end_ms'] >= c['start_ms'], 'negative span duration')
        if parent:
            if parent not in byid:
                bad.append({'id': c['id'], 'problem': 'orphan'})
            else:
                p = byid[parent]
                if c['trace_id'] != p['trace_id'] or c['start_ms'] < p['start_ms'] or c['end_ms'] > p['end_ms']:
                    bad.append({'id': c['id'], 'problem': 'context_or_time_mismatch'})
    return {'span_count': len(cases), 'invalid_spans': bad, 'traces': sorted({c['trace_id'] for c in cases})}
