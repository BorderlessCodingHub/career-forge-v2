"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    a=p['reviewer_a'];b=p['reviewer_b'];options=p['labels']
    if not a or len(a)!=len(b) or len(set(options))!=len(options) or any(x not in options for x in a+b):raise ValueError('Invalid paired labels')
    n=len(a);observed=sum(x==y for x,y in zip(a,b))/n
    expected=sum((a.count(x)/n)*(b.count(x)/n) for x in options)
    k=(observed-expected)/(1-expected) if expected<1 else None
    return {'agreement':round(observed,4),'cohen_kappa':round(k,4) if k is not None else None,'review_needed':observed<1}
