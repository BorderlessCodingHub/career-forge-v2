"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    candidates=p['candidates'];min_quality=p['min_quality'];max_cost=p['max_cost']
    if not candidates or not 0<=min_quality<=1 or max_cost<=0:raise ValueError('Bad comparison')
    eligible=sorted([c for c in candidates if c['quality']>=min_quality and c['cost']<=max_cost],key=lambda c:(c['cost'],c['latency_ms'],c['id']))
    return {'recommended_for_pilot':eligible[0]['id'] if eligible else None,'comparison_is_fictional':True}
