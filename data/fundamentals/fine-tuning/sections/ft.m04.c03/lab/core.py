"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    vals=p['weights'];bits=p.get('bits',4)
    if not vals or bits not in (4,8) or any(not isinstance(v,(int,float)) for v in vals):raise ValueError('Unsupported toy quantizer')
    scale=max(abs(v) for v in vals);qmax=2**(bits-1)-1
    codes=[round(v/scale*qmax) if scale else 0 for v in vals]
    recovered=[code*scale/qmax for code in codes]
    return {'codes':codes,'max_absolute_error':round(max(abs(a-b) for a,b in zip(vals,recovered)),6),'toy_uniform_quantizer_not_nf4':True}
