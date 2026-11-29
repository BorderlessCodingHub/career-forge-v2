"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    required=('id','revision','license','context_length','chat_template','gated')
    missing=[x for x in required if x not in p]
    if missing:raise ValueError('Missing fields: '+','.join(missing))
    if not isinstance(p['context_length'],int) or p['context_length']<1:raise ValueError('Invalid context length')
    blockers=[]
    if p['license'] in (None,'unknown','unverified'):blockers.append('license_unverified')
    if p['gated'] and not p.get('access_approved',False):blockers.append('gated_access_not_approved')
    if not p['chat_template']:blockers.append('missing_chat_template')
    return {'eligible_for_review':not blockers,'blockers':blockers,'id':p['id'],'revision':p['revision']}
