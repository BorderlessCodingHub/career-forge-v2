"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    release=p['candidate'];champion=p['champion'];checks=p['checks']
    need=['model_hash','dataset_hash','base_revision','license_approved','holdout_pass','critical_failures']
    absent=[k for k in need if k not in checks]
    if absent:raise ValueError('Missing release evidence')
    acceptable=bool(checks['license_approved'] and checks['holdout_pass'] and checks['critical_failures']==0 and all(checks[k] for k in need[:3]))
    return {'result':'STAGE_FOR_REVIEW' if acceptable else 'NO_GO','active_version':champion,'candidate_version':release,'promotion_performed':False}
