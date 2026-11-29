"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    need=['license','consent_basis','source','pii_review','intended_use','holdout_hash']
    missing=[k for k in need if not p.get(k)]
    blocked=[k for k in ('license','consent_basis','pii_review') if k in missing]
    return {'ready_for_dataset_review':not missing,'missing':missing,'blocking':blocked}
