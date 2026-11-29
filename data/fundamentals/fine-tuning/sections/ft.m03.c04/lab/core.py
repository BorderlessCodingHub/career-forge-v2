"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    train=p['train_loss'];validation=p['validation_loss'];gap_limit=p.get('gap_limit',.4)
    if not train or len(train)!=len(validation) or any(x<0 for x in train+validation):raise ValueError('Invalid loss series')
    best=min(range(len(validation)),key=lambda i:validation[i]);gap=validation[-1]-train[-1]
    return {'best_checkpoint_index':best,'final_generalization_gap':round(gap,4),'overfit_signal':gap>gap_limit and best<len(validation)-1}
