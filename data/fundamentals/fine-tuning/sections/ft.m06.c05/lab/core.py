"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    relevance=p['relevance'];rankings=p['rankings'];k=p['k']
    if not isinstance(k,int) or k<1 or not relevance:raise ValueError('Invalid k/relevance')
    metrics={}
    for name,ids in rankings.items():
        if len(set(ids))!=len(ids):raise ValueError('Duplicate document IDs')
        hits=[i for i,v in enumerate(ids[:k],1) if v in relevance]
        metrics[name]={'recall_at_k':round(len(hits)/len(relevance),4),'reciprocal_rank':round(1/hits[0],4) if hits else 0.0}
    return {'metrics':metrics,'must_reindex_after_embedding_change':True}
