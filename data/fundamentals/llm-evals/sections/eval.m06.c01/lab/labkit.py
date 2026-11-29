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

TOPIC='bootstrap'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    require(len(cases) >= 2, 'need at least two paired cases')
    deltas = [float(c['candidate']) - float(c['baseline']) for c in cases]
    rng = random.Random(fixture.get('seed', 2026))
    n = len(deltas)
    sims = [sum((rng.choice(deltas) for _ in range(n))) / n for _ in range(int(fixture.get('resamples', 2000)))]
    require(len(sims) >= 100, 'resamples must be >=100')
    sims.sort()
    lo = sims[int(0.025 * (len(sims) - 1))]
    hi = sims[int(0.975 * (len(sims) - 1))]
    return {'n_pairs': n, 'mean_delta': round(statistics.mean(deltas), 6), 'bootstrap_percentile_95': [round(lo, 6), round(hi, 6)], 'method': 'seeded paired percentile bootstrap; no population claim'}
