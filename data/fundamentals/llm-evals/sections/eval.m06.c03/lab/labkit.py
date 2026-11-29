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

TOPIC='governance'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    valid = []
    blocked = []
    for c in cases:
        required = ('dataset_sha256', 'model_version', 'judge_version', 'owner', 'approved_at', 'expires_at', 'decision')
        ok = all((c.get(k) for k in required)) and c['expires_at'] > c['approved_at'] and (c['decision'] in ('review', 'no-go'))
        (valid if ok else blocked).append(c['id'])
    return {'auditable_records': valid, 'quarantined_records': blocked, 'legal_compliance_not_certified': True}
