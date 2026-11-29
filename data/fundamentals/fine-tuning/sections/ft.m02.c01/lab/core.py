"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    task=p['task']; objective=p['objective'];format=p['format']
    plans={'domain_continuation':('next_token','raw_documents'),'instruction_behavior':('supervised_response','prompt_completion')}
    if task not in plans:raise ValueError('Unknown task')
    obj,fmt=plans[task]
    return {'compatible':(objective,format)==(obj,fmt),'requires_domain_continuation':False,'target':obj}
