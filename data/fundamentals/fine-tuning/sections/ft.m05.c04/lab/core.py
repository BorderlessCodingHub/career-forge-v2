"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    ratio=p['policy_ratio'];adv=p['advantage'];eps=p['clip_epsilon']
    if ratio<=0 or eps<=0 or eps>=1:raise ValueError('Invalid PPO toy configuration')
    unclipped=ratio*adv; clipped=max(1-eps,min(1+eps,ratio))*adv
    return {'clipped_surrogate':round(min(unclipped,clipped),6),'ratio_was_clipped':ratio<(1-eps) or ratio>(1+eps),'full_rlhf_not_executed':True}
