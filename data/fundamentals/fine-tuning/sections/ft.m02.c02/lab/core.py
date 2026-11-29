"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    msgs=p['messages'];allow=('system','user','assistant','tool')
    if not isinstance(msgs,list) or not msgs:raise ValueError('Empty messages')
    if any(not isinstance(m,dict) or set(m)!={'role','content'} for m in msgs):raise ValueError('Invalid message structure')
    if any(m['role'] not in allow or not isinstance(m['content'],str) for m in msgs):raise ValueError('Invalid role/content')
    if msgs[-1]['role']!='assistant':raise ValueError('Training example missing assistant completion')
    return {'roles':[m['role'] for m in msgs],'assistant_turns':sum(m['role']=='assistant' for m in msgs),'needs_model_template':True}
