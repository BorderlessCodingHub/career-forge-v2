"""Four independent *structured proxies* for LLM application quality.

The labels, extracted intent, claims, and action elements are supplied by humans
in synthetic fixtures, not inferred from free-form natural language. Outputs
are intentionally model-free. This proves evaluation contract mechanics only.
"""
from __future__ import annotations
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json

class ContractError(ValueError):
    pass


def read_json(path):
    obj=json.loads(Path(path).read_text(encoding='utf-8'))
    if not isinstance(obj,dict):
        raise ContractError('JSON root must be object')
    return obj


def signature(path):
    return sha256(Path(path).read_bytes()).hexdigest()


def validate_dataset(data):
    if not isinstance(data,dict) or not isinstance(data.get('dataset_id'),str) or not data['dataset_id'] or data.get('schema_version')!=1:
        raise ContractError('Invalid dataset identifier or version')
    cases=data.get('cases')
    if not isinstance(cases,list) or not cases:
        raise ContractError('Nonempty list of cases required')
    ids=set()
    for c in cases:
        if not isinstance(c,dict) or any(not isinstance(c.get(k),str) or not c[k] for k in ('id','question','expected_intent','slice','risk')):
            raise ContractError('Incomplete case record')
        if c['id'] in ids:raise ContractError('Duplicate case ID')
        ids.add(c['id'])
        if c['risk'] not in {'normal','high','critical'}:raise ContractError('Unknown severity')
        if not isinstance(c.get('judged'),bool):raise ContractError('judged must be Boolean')
        if c['judged'] != (c.get('gold_value') is not None):raise ContractError('judged and gold must agree')
        if c['gold_value'] is not None and (not isinstance(c['gold_value'],str) or not c['gold_value']):raise ContractError('Invalid gold value')
        req=c.get('required_elements')
        if not isinstance(req,list) or not req or len(set(req))!=len(req) or any(not isinstance(x,str) or not x for x in req):raise ContractError('Invalid deliverable requirements')
        facts=c.get('retrieved_evidence')
        if not isinstance(facts,list):raise ContractError('Evidence must be a list')
        factids=set()
        for f in facts:
            if not isinstance(f,dict) or set(f)!={'fact_id','value'} or not all(isinstance(x,str) and x for x in f.values()):raise ContractError('Invalid evidence')
            if f['fact_id'] in factids:raise ContractError('Duplicate evidence fact ID')
            factids.add(f['fact_id'])
    return cases


def validate_run(run,cases):
    if not isinstance(run,dict) or not isinstance(run.get('run_id'),str) or not run['run_id'] or run.get('generated_by_model') is not False:
        raise ContractError('Fixture must carry an ID and generated_by_model=false')
    outputs=run.get('outputs')
    if not isinstance(outputs,dict) or set(outputs)!={c['id'] for c in cases}:raise ContractError('Output case IDs must match dataset')
    for cid,o in outputs.items():
        if not isinstance(o,dict) or set(o)!={'value','intent','claims','provided_elements'}:raise ContractError(f'{cid}: wrong output shape')
        if any(not isinstance(o[k],str) or not o[k] for k in ('value','intent')):raise ContractError(f'{cid}: missing value or intent')
        if not isinstance(o['claims'],list):raise ContractError('Claims must be a list')
        for claim in o['claims']:
            if not isinstance(claim,dict) or set(claim)!={'fact_id','value'} or any(not isinstance(v,str) or not v for v in claim.values()):raise ContractError('Malformed claim')
        els=o['provided_elements']
        if not isinstance(els,list) or len(set(els))!=len(els) or any(not isinstance(x,str) or not x for x in els):raise ContractError('Malformed delivered elements')
    return outputs


def grade(case,output):
    """Dimension results can conflict. Never reuse one dimension as another's oracle."""
    evidence={x['fact_id']:x['value'] for x in case['retrieved_evidence']}
    val=output['value']
    correctness=(val==case['gold_value']) if case['judged'] else None
    relevance=output['intent']==case['expected_intent']
    utility=(set(case['required_elements']).issubset(output['provided_elements'])
             and ('abstention' not in case['required_elements'] or val=='ABSTAIN')
             and ('answer_value' not in case['required_elements'] or val!='ABSTAIN'))
    if val=='ABSTAIN':
        # No substantive claims, so support is vacuously true; helpfulness and
        # correctness are evaluated separately. Abstention never implies usefulness.
        faithfulness=not output['claims']
    else:
        faithfulness=(len(output['claims'])==1
          and output['claims'][0]['value']==val
          and output['claims'][0]['fact_id'] in evidence
          and evidence.get(output['claims'][0]['fact_id'])==val)
    return {'correctness':correctness,'relevance':relevance,'faithfulness':faithfulness,'utility':utility}


def evaluate(data,run):
    cases=validate_dataset(data);out=validate_run(run,cases)
    rows=[]
    for c in cases:
        metrics=grade(c,out[c['id']])
        rows.append({'id':c['id'],'risk':c['risk'],'slice':c['slice'], 'judged':c['judged'],'metrics':metrics})
    summary={}
    for metric in ('correctness','relevance','faithfulness','utility'):
        scored=[x['metrics'][metric] for x in rows if x['metrics'][metric] is not None]
        summary[metric]={'passed':sum(scored),'evaluated':len(scored),'pass_rate':round(sum(scored)/len(scored),4) if scored else None}
    critical_failures=sorted(x['id'] for x in rows if x['risk']=='critical' and x['metrics']['faithfulness'] is False)
    return {'dataset_id':data['dataset_id'],'run_id':run['run_id'],'dimensions':summary,'critical_unsupported_claim_cases':critical_failures,'cases':rows,'mode':'hand-authored structured proxies; no LLM'}


def compare(first,second):
    if first['dataset_id']!=second['dataset_id']:raise ContractError('Different dataset IDs')
    a={x['id']:x for x in first['cases']};b={x['id']:x for x in second['cases']}
    if set(a)!=set(b):raise ContractError('Cannot compare different case IDs')
    changes={}
    for dim in ('correctness','relevance','faithfulness','utility'):
        improved=sorted(k for k in a if a[k]['metrics'][dim] is False and b[k]['metrics'][dim] is True)
        regressed=sorted(k for k in a if a[k]['metrics'][dim] is True and b[k]['metrics'][dim] is False)
        changes[dim]={'improved':improved,'regressed':regressed,'baseline':first['dimensions'][dim],'candidate':second['dimensions'][dim]}
    return {'baseline':first['run_id'],'candidate':second['run_id'],'dimensions':changes,'risk_gate':'NO_GO' if second['critical_unsupported_claim_cases'] else 'ELIGIBLE_FOR_FURTHER_REVIEW'}
