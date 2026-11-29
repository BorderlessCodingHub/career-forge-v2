"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    splits=p['splits'];d={name:set(values) for name,values in splits.items()}
    if not {'train','validation','test'}<=set(d):raise ValueError('Missing split')
    for values in splits.values():
        if len(set(values))!=len(values):raise ValueError('Repeated ID within split')
    intersections=sorted((k+'_'+j) for k in d for j in d if k<j and d[k]&d[j])
    return {'no_exact_id_leakage':not intersections,'overlapping_pairs':intersections,'holdout_size':len(d['test'])}
