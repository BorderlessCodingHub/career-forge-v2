"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    b=p['micro_batch'];g=p['grad_accum'];n=p['devices'];examples=p['examples'];drop=p.get('drop_last',False)
    if any(not isinstance(x,int) or x<1 for x in (b,g,n,examples)):raise ValueError('Positive integers required')
    effective=b*g*n;steps=examples//effective if drop else math.ceil(examples/effective)
    return {'effective_batch':effective,'optimizer_steps_per_epoch':steps,'examples_processed':steps*effective if drop else examples}
