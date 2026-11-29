"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    choices=p['frameworks'];requires=set(p['required_features'])
    if not choices or any(not isinstance(x,dict) or 'name' not in x or 'features' not in x or 'verified' not in x for x in choices):raise ValueError('Invalid framework cards')
    viable=sorted(x['name'] for x in choices if x['verified'] and requires<=set(x['features']))
    return {'compatible_verified_frameworks':viable,'requires_version_pin':True,'speed_claims_tested':False}
