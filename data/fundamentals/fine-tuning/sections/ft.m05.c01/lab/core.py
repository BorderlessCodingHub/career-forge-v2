"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    data=p['feedback'];dimensions=set(p['dimensions'])
    if not data or not dimensions or any(not 0<=x['rating']<=5 or x['dimension'] not in dimensions for x in data):raise ValueError('Invalid ratings')
    coverage={d:sum(x['dimension']==d for x in data) for d in sorted(dimensions)}
    return {'covered_dimensions':sorted(d for d,n in coverage.items() if n),'uncovered_dimensions':sorted(d for d,n in coverage.items() if not n),'preference_is_not_truth':True}
