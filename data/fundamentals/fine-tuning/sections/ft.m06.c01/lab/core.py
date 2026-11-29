"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    adapter=p['adapter'];runtime=p['runtime'];fields=['base_revision','tokenizer_revision','chat_template_hash']
    missing=[f for f in fields if not adapter.get(f) or not runtime.get(f)]
    mismatch=sorted(f for f in fields if f not in missing and adapter[f]!=runtime[f])
    return {'compatible':not missing and not mismatch,'missing':missing,'mismatched':mismatch,'merge_performed':False}
