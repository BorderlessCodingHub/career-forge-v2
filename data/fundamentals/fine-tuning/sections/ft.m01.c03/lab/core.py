"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    import math
    probs=p['correct_token_probs'];labels=p['labels']
    if len(probs)!=len(labels) or not probs:raise ValueError('Length mismatch')
    active=[-math.log(prob) for prob,label in zip(probs,labels) if label!=-100]
    if any(not 0<prob<=1 for prob in probs):raise ValueError('Invalid probability')
    if not active:raise ValueError('No supervised tokens')
    return {'active_tokens':len(active),'masked_tokens':len(labels)-len(active),'mean_nll':round(sum(active)/len(active),6)}
