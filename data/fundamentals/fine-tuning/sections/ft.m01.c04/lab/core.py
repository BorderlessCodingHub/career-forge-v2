"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    methods=('prompting','retrieval','tool','fine_tuning')
    if any(k not in p for k in ('freshness','behavior_consistency','authoritative_api')):raise ValueError('Missing decision fields')
    if p['authoritative_api']:method='tool'
    elif p['freshness']=='frequent':method='retrieval'
    elif p['behavior_consistency']=='low':method='prompting'
    elif p['behavior_consistency']=='high':method='fine_tuning'
    else:raise ValueError('Unsupported input')
    return {'recommended_first_experiment':method,'training_required_initially':False}
