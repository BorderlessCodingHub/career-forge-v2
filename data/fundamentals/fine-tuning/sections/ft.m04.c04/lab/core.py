"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    count=p['parameters'];bits=p['weight_bits'];budget=p['vram_gb'];overhead=p['additional_gb']
    if count<=0 or bits not in (4,8,16,32) or budget<=0 or overhead<0:raise ValueError('Invalid resource plan')
    weights=count*bits/8/1e9;lower=weights+overhead
    return {'weight_gb_decimal':round(weights,3),'estimated_lower_bound_gb':round(lower,3),'fits_estimate':lower<=budget,'real_peak_unmeasured':True}
