"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    b=p['beta']; piw=p['policy_chosen_logp'];pil=p['policy_rejected_logp'];rw=p['reference_chosen_logp'];rl=p['reference_rejected_logp']
    if b<=0 or any(not math.isfinite(v) for v in (piw,pil,rw,rl)):raise ValueError('Bad DPO inputs')
    z=b*((piw-pil)-(rw-rl))
    loss=max(0,-z)+math.log1p(math.exp(-abs(z)))
    return {'logit':round(z,6),'loss':round(loss,6),'requires_reference_policy':True}
