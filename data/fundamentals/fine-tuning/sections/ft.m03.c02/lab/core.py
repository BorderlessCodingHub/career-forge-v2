"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    roles=p['roles'];mode=p['mode']; special=p.get('pad_token','PAD')
    if mode not in ('full','assistant'):raise ValueError('Unsupported target mode')
    labels=[-100 if role==special or (mode=='assistant' and role!='assistant') else i for i,role in enumerate(roles)]
    if not any(x!=-100 for x in labels):raise ValueError('No supervised labels')
    return {'labels':labels,'trained_tokens':sum(x!=-100 for x in labels)}
