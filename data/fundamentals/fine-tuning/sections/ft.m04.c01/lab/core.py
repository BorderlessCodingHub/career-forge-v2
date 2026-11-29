"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    params=p['total_params'];train=p['trainable_params'];bytes_per=p.get('weight_bytes',2)
    if any(not isinstance(x,int) or x<0 for x in (params,train)) or params==0 or train>params or bytes_per<1:raise ValueError('Invalid sizes')
    return {'trainable_fraction':round(train/params,6),'frozen_params':params-train,'weight_storage_bytes':params*bytes_per}
