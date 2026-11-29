"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    required=['model_revision','tokenizer_revision','dataset_hash','seed','trainer_version','learning_rate','train_split','validation_split']
    missing=[k for k in required if not p.get(k) and p.get(k)!=0]
    if not missing and p['train_split']==p['validation_split']:raise ValueError('Train and validation splits identical')
    return {'reproducible_config':not missing,'missing':missing,'gpu_training_executed':False}
