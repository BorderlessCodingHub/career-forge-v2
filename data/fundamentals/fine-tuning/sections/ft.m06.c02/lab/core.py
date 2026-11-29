"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    samples=p['latencies_ms'];max_p95=p['p95_limit_ms'];max_cost=p['cost_limit_units'];cost=p['cost_units']
    if not samples or any(v<0 for v in samples) or max_p95<=0 or max_cost<0:raise ValueError('Bad service metrics')
    ordered=sorted(samples);p95=ordered[math.ceil(.95*len(samples))-1]
    return {'p95_ms':p95,'latency_pass':p95<=max_p95,'cost_pass':cost<=max_cost,'latency_sample_count':len(samples),'real_service_not_measured':True}
