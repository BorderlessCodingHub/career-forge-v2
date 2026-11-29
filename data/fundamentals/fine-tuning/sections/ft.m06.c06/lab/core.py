"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    recs=p['records'];bad=[]
    if not isinstance(recs,list) or not recs:raise ValueError('No records')
    for idx,rec in enumerate(recs):
        if not all(rec.get(x) for x in ('image_id','text','license','processor_revision','source_hash')) or rec.get('consent')!=True:bad.append(idx)
    return {'valid_count':len(recs)-len(bad),'invalid_indices':bad,'vision_model_executed':False}
