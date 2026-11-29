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

TOPIC='ranking'

def run_topic(topic, fixture):
    task, cases = choose_experiment(fixture)
    require(topic == task, 'topic mismatch')
    require(topic == TOPIC, 'wrong evaluator bound to this chapter')
    reports = []
    for c in cases:
        docs = c['ranking']
        qrels = c['relevance']
        k = c['k']
        require(0 < k <= len(docs) and len(docs) == len(set(docs)), 'invalid top-k')
        require(qrels and all((isinstance(v, int) and v >= 0 for v in qrels.values())), 'invalid qrels')
        relevant = {doc for doc, v in qrels.items() if v > 0}
        hits = [d for d in docs[:k] if qrels.get(d, 0) > 0]
        rrank = next((1 / (i + 1) for i, d in enumerate(docs[:k]) if d in relevant), 0)
        dcg = sum(((2 ** qrels.get(d, 0) - 1) / math.log2(i + 2) for i, d in enumerate(docs[:k])))
        ideal = sorted(qrels.values(), reverse=True)[:k]
        idcg = sum(((2 ** g - 1) / math.log2(i + 2) for i, g in enumerate(ideal)))
        reports.append({'id': c['id'], 'p_at_k': fraction(len(hits), k), 'recall_at_k': fraction(len(hits), len(relevant)), 'rr_at_k': round(rrank, 6), 'ndcg_at_k': round(dcg / idcg, 6) if idcg else None, 'unjudged_in_topk': [d for d in docs[:k] if d not in qrels]})
    return {'queries': reports, 'unjudged_assumption': 'missing judgments are scored as nonrelevant in this toy metric, but actual relevance is unknown; known-relevant denominator only from qrels'}
