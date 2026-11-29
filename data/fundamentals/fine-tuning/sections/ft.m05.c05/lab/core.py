"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    before=p['baseline'];after=p['candidate'];crit=set(p['critical_ids'])
    if set(before)!=set(after) or not before:raise ValueError('Unequal evaluation keys')
    if any(type(x) is not bool for x in list(before.values())+list(after.values())):raise ValueError('Boolean scoring only')
    failures=sorted(cid for cid in crit if before.get(cid,False) and not after.get(cid,False))
    return {'delta':round((sum(after.values())-sum(before.values()))/len(after),4),'critical_regressions':failures,'release':'NO_GO' if failures else 'REVIEW_REQUIRED'}
