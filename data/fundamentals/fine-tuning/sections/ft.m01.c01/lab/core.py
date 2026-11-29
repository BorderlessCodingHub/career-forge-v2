"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    stage=p['stage']; data=p['data']; target=p['target']
    admissible={
      'pretrain':('unlabeled_text','next_token'),
      'continued_pretrain':('domain_text','next_token'),
      'sft':('instruction_response','supervised_response'),
      'preference':('chosen_rejected','preference_loss')}
    if stage not in admissible:raise ValueError('Unknown training stage')
    fmt,objective=admissible[stage]
    return {'valid':data==fmt and target==objective,'objective':objective,'data_type':fmt}
