"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    m=p['out_features'];n=p['in_features'];r=p['rank'];alpha=p['alpha'];x=p['input'];a=p['A'];b=p['B']
    if not 0<r<=min(m,n) or len(x)!=n or len(a)!=r or any(len(row)!=n for row in a) or len(b)!=m or any(len(row)!=r for row in b):raise ValueError('Invalid LoRA dimensions')
    inner=[sum(row[j]*x[j] for j in range(n)) for row in a]
    output=[alpha/r*sum(row[k]*inner[k] for k in range(r)) for row in b]
    return {'lora_delta':[round(v,5) for v in output],'trainable_parameters':r*(m+n)}
