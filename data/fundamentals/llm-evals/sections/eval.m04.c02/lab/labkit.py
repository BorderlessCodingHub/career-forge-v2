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

TOPIC='ops'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    times = [c['duration_ms'] for c in cases]
    require(all((v >= 0 for v in times)), 'negative latency')
    errs = sum((c['error'] for c in cases))
    token_total = sum((c['tokens'] for c in cases if c['tokens'] is not None))
    unknown = sum((c['tokens'] is None for c in cases))
    rate = fixture.get('usd_per_thousand_tokens')
    require(isinstance(rate, (int, float)) and rate >= 0, 'missing rate assumption')
    return {'count': len(cases), 'p95_ms': percentile(times, 0.95), 'error_rate': fraction(errs, len(cases)), 'known_tokens': token_total, 'usage_unknown_count': unknown, 'partial_cost_usd': round(token_total / 1000 * rate, 6), 'total_cost_usd': None if unknown else round(token_total / 1000 * rate, 6)}
