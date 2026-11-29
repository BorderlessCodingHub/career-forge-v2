"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    before=p['before'];after=p['after'];critical=set(p.get('critical_indices',[]))
    if not before or len(before)!=len(after) or any(type(v) is not bool for v in before+after):raise ValueError('Boolean aligned labels required')
    if any(not isinstance(i,int) or i<0 or i>=len(after) for i in critical):raise ValueError('Bad critical indices')
    wins=sum(not x and y for x,y in zip(before,after));losses=sum(x and not y for x,y in zip(before,after))
    return {'wins':wins,'regressions':losses,'accuracy_delta':round((sum(after)-sum(before))/len(before),4),'no_go':any(before[i] and not after[i] for i in critical)}
