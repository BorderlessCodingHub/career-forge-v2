"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    pairs=p['pairs'];issues=[]
    if not isinstance(pairs,list) or not pairs:raise ValueError('Need examples')
    for i,row in enumerate(pairs):
        if any(not isinstance(row.get(k),str) or not row[k].strip() for k in ('prompt','chosen','rejected')):issues.append(i);continue
        if row['chosen'].strip()==row['rejected'].strip():issues.append(i)
    return {'valid_pairs':len(pairs)-len(issues),'invalid_indices':issues,'needs_reviewer_provenance':True}
