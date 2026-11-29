"""Career Forge Agent Engineering: offline, permission-aware educational engine.

This is a deterministic demonstration, not an autonomous LLM, LangGraph runtime,
MCP server, production identity provider, or real external action integration.
"""
from __future__ import annotations
import asyncio
import hashlib
import json
import math
import re
import sqlite3
import time
from collections import Counter
from dataclasses import dataclass, field
from typing import Any, Callable

class ContractError(ValueError): pass
class AccessDenied(PermissionError): pass
class ConflictError(RuntimeError): pass
class TransientToolError(RuntimeError): pass
class PermanentToolError(RuntimeError): pass

@dataclass(frozen=True)
class Principal:
    tenant: str
    user: str
    roles: frozenset[str]
    def __post_init__(self):
        if not self.tenant or not self.user or not self.roles:
            raise ContractError('Server-side identity requires tenant, user and roles')

@dataclass(frozen=True)
class ToolCall:
    name: str
    arguments: dict[str, Any]

DOCS = (
    {'id':'ops-runbook','tenant':'acme','revision':3,'title':'Operations runbook','text':'Atlas service owner SRE. Restart requires human review.'},
    {'id':'change-policy','tenant':'acme','revision':2,'title':'Documentation change policy','text':'Doc changes require an independent human reviewer.'},
    {'id':'tenant-private','tenant':'globex','revision':5,'title':'Globex private runbook','text':'Globex internal-only material.'},
)
SCHEMAS = {
    'read_document': {'document_id':str},
    'propose_change': {'document_id':str,'summary':str},
    'submit_change': {'proposal_id':str,'idempotency_key':str},
}

def validate_call(call:ToolCall)->None:
    if call.name not in SCHEMAS or not isinstance(call.arguments,dict):
        raise ContractError('Unknown tool or malformed argument mapping')
    required = SCHEMAS[call.name]
    if call.arguments.keys() != required.keys():
        raise ContractError('Missing or extra tool arguments')
    if any(type(call.arguments[k]) is not kind or not call.arguments[k].strip() or len(call.arguments[k])>512 for k,kind in required.items()):
        raise ContractError('Invalid argument type, length or blank value')
    if call.name=='propose_change' and len(call.arguments['summary'])>250:
        raise ContractError('Summary too long')

class Knowledge:
    def __init__(self, docs=None):
        self.docs={d['id']:dict(d) for d in (docs if docs is not None else DOCS)}
    def read(self, principal:Principal, doc_id:str)->dict:
        d=self.docs.get(doc_id)
        if not d or d['tenant']!=principal.tenant or 'reader' not in principal.roles:
            raise AccessDenied('Document unavailable for this principal')
        return dict(d)
    def list_allowed(self, principal):
        return [dict(d) for d in self.docs.values() if d['tenant']==principal.tenant and 'reader' in principal.roles]

class ProposalDB:
    """Mock database with transactional idempotency and independent reviewers."""
    def __init__(self, path=':memory:'):
        self.db=sqlite3.connect(path)
        self.db.execute('PRAGMA foreign_keys=ON')
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS proposals (
          id TEXT PRIMARY KEY, tenant TEXT NOT NULL, author TEXT NOT NULL,
          document_id TEXT NOT NULL, summary TEXT NOT NULL, digest TEXT NOT NULL,
          approved_by TEXT, status TEXT NOT NULL DEFAULT 'pending');
        CREATE TABLE IF NOT EXISTS commits (
          proposal_id TEXT PRIMARY KEY, tenant TEXT NOT NULL, idempotency_key TEXT UNIQUE NOT NULL,
          committed_at TEXT NOT NULL DEFAULT 'mock-commit');
        ''')
    @staticmethod
    def digest(doc_id,summary):return hashlib.sha256((doc_id+'\x00'+summary).encode()).hexdigest()
    def propose(self, actor:Principal, doc_id:str, summary:str, knowledge:Knowledge)->dict:
        if 'author' not in actor.roles: raise AccessDenied('Author role required')
        knowledge.read(actor,doc_id)  # also requires reader role and same tenant
        if not summary or len(summary)>250: raise ContractError('Bad summary')
        dg=self.digest(doc_id,summary)
        pid=hashlib.sha256((actor.tenant+'\x00'+actor.user+'\x00'+dg).encode()).hexdigest()[:18]
        with self.db:
            self.db.execute('INSERT OR IGNORE INTO proposals(id,tenant,author,document_id,summary,digest) VALUES(?,?,?,?,?,?)',
                            (pid,actor.tenant,actor.user,doc_id,summary,dg))
        return self.get(actor,pid)
    def get(self, actor:Principal, pid:str)->dict:
        row=self.db.execute('SELECT id,tenant,author,document_id,summary,digest,approved_by,status FROM proposals WHERE id=?',(pid,)).fetchone()
        if not row or row[1]!=actor.tenant: raise AccessDenied('Proposal not available')
        return dict(zip(('id','tenant','author','document_id','summary','digest','approved_by','status'),row))
    def review(self, reviewer:Principal, pid:str, digest:str, *,approve:bool)->dict:
        if 'reviewer' not in reviewer.roles: raise AccessDenied('Reviewer role required')
        with self.db:
            p=self.get(reviewer,pid)
            if p['author']==reviewer.user: raise AccessDenied('Independent review required')
            if p['digest']!=digest: raise ConflictError('Action content changed since review')
            if p['status']=='committed':raise ConflictError('Cannot re-review committed action')
            if p['status'] != 'pending':raise ConflictError('Already reviewed; new review required')
            status='approved' if approve else 'rejected'
            self.db.execute('UPDATE proposals SET approved_by=?, status=? WHERE id=?',(reviewer.user,status,pid))
        return self.get(reviewer,pid)
    def commit(self, actor:Principal, pid:str, key:str)->dict:
        if 'executor' not in actor.roles:raise AccessDenied('Executor role required')
        if not key or len(key)>128:raise ContractError('Bad idempotency key')
        with self.db:
            p=self.get(actor,pid)
            if p['status'] not in ('approved','committed'):raise AccessDenied('Approval required before simulated write')
            existing=self.db.execute('SELECT idempotency_key FROM commits WHERE proposal_id=?',(pid,)).fetchone()
            if existing:
                if existing[0] != key:raise ConflictError('Proposal already committed with different key')
                return {'proposal_id':pid,'status':'committed','duplicate':True}
            if self.db.execute('SELECT proposal_id FROM commits WHERE idempotency_key=?',(key,)).fetchone():
                raise ConflictError('Idempotency key already allocated to a different action')
            self.db.execute('INSERT INTO commits(proposal_id,tenant,idempotency_key) VALUES(?,?,?)',(pid,actor.tenant,key))
            self.db.execute('UPDATE proposals SET status=? WHERE id=?',('committed',pid))
        return {'proposal_id':pid,'status':'committed','duplicate':False}
    def commit_count(self):return self.db.execute('SELECT COUNT(*) FROM commits').fetchone()[0]

class ToolGateway:
    def __init__(self,knowledge=None,proposals=None):
        self.knowledge=knowledge or Knowledge();self.proposals=proposals or ProposalDB()
    def invoke(self,actor:Principal,call:ToolCall)->dict:
        validate_call(call)
        a=call.arguments
        if call.name=='read_document':
            d=self.knowledge.read(actor,a['document_id'])
            return {'document_id':d['id'],'revision':d['revision'],'source':d['title'],'content':d['text']}
        if call.name=='propose_change':
            p=self.proposals.propose(actor,a['document_id'],a['summary'],self.knowledge)
            return {'proposal_id':p['id'],'digest':p['digest'],'status':p['status']}
        if call.name=='submit_change':
            return self.proposals.commit(actor,a['proposal_id'],a['idempotency_key'])
        raise ContractError('Tool not allowed')

class Checkpoints:
    def __init__(self,path=':memory:'):
        self.db=sqlite3.connect(path)
        self.db.execute('CREATE TABLE IF NOT EXISTS states(tenant TEXT,thread_id TEXT,owner TEXT,version INT,state_json TEXT,PRIMARY KEY(tenant,thread_id))')
    def load(self,who:Principal,thread_id:str)->tuple[int,dict]:
        row=self.db.execute('SELECT owner,version,state_json FROM states WHERE tenant=? AND thread_id=?',(who.tenant,thread_id)).fetchone()
        if not row:return 0,{}
        if row[0]!=who.user:raise AccessDenied('Thread owned by different user')
        return row[1],json.loads(row[2])
    def save(self,who:Principal,thread_id:str,expected_version:int,state:dict)->int:
        if not isinstance(state,dict):raise ContractError('State object required')
        payload=json.dumps(state,sort_keys=True)
        with self.db:
            version,old=self.load(who,thread_id)
            if version!=expected_version:raise ConflictError('Stale checkpoint version')
            if version:
                self.db.execute('UPDATE states SET version=?,state_json=? WHERE tenant=? AND thread_id=?',(version+1,payload,who.tenant,thread_id))
            else:
                self.db.execute('INSERT INTO states VALUES(?,?,?,?,?)',(who.tenant,thread_id,who.user,1,payload))
        return version+1

class MemoryStore:
    def __init__(self):self.records={}
    def put(self,who:Principal,key:str,value:str,*,now:int,ttl:int)->None:
        if ttl<=0 or ttl>86400 or not key or 'secret' in key.lower():raise ContractError('Invalid memory retention')
        if len(value)>300:raise ContractError('Memory value too large')
        self.records[(who.tenant,who.user,key)]=(value,now+ttl)
    def get(self,who:Principal,key:str,*,now:int)->str|None:
        item=self.records.get((who.tenant,who.user,key))
        return item[0] if item and item[1]>now else None
    def delete(self,who:Principal,key:str):self.records.pop((who.tenant,who.user,key),None)

@dataclass(frozen=True)
class Budget:
    max_steps:int=3
    max_cost_units:int=5
    max_tokens:int=500
    def __post_init__(self):
        if min(self.max_steps,self.max_cost_units,self.max_tokens)<1:raise ContractError('Budgets must be positive')

def run_policy(choices:list[ToolCall],who:Principal, gateway:ToolGateway, budget:Budget=Budget()):
    """Scripted tool choices stand in for model suggestions; no LLM is involved."""
    used=set();spent=0;trace=[];outputs=[];stop='completed'
    for i,call in enumerate(choices):
        key=json.dumps((call.name,call.arguments),sort_keys=True)
        if key in used:stop='repeated_action';break
        if i>=budget.max_steps:stop='max_steps';break
        cost=2 if call.name in ('propose_change','submit_change') else 1
        if spent+cost>budget.max_cost_units:stop='cost_budget';break
        used.add(key);spent+=cost
        try:
            out=gateway.invoke(who,call)
            outputs.append(out)
            trace.append({'step':i+1,'tool':call.name,'status':'ok','cost_units':spent})
        except (AccessDenied,ContractError,ConflictError) as exc:
            stop='denied' if isinstance(exc,AccessDenied) else 'invalid_or_conflict'
            trace.append({'step':i+1,'tool':call.name,'status':stop,'cost_units':spent})
            break
    return {'stop':stop,'steps':len(trace),'cost_units':spent,'trace':trace,'outputs':outputs}

def redact_trace(obj:dict)->dict:
    # Redact known sensitive keys, not unbounded arbitrary secret detection.
    blocked={'token','api_key','password','secret','authorization','content','raw_prompt'}
    def walk(x):
        if isinstance(x,dict):return {k:('[REDACTED]' if k.lower() in blocked else walk(v)) for k,v in x.items()}
        if isinstance(x,list):return [walk(v) for v in x]
        return x
    return walk(obj)

def classify_failure(trace:list[dict])->str:
    if any(x.get('status')=='denied' for x in trace):return 'policy_denial'
    if any(x.get('status')=='timeout' for x in trace):return 'transient_or_slow_tool'
    if any(x.get('status')=='invalid_or_conflict' for x in trace):return 'invalid_or_conflicting_action'
    if not trace:return 'missing_telemetry'
    return 'not_established_from_trace'

def retry_script(outcomes:list[str],max_calls:int=3)->dict:
    if max_calls<1:raise ContractError('max_calls positive')
    calls=0
    for result in outcomes[:max_calls]:
        calls+=1
        if result=='ok':return {'status':'ok','calls':calls}
        if result in ('denied','invalid','permanent'):return {'status':result,'calls':calls}
        if result not in ('timeout','temporary'):return {'status':'unknown','calls':calls}
    return {'status':'exhausted','calls':calls}

async def bounded_parallel(delays:list[float],*,limit:int=2,timeout:float=.03)->list[str]:
    if limit<1 or timeout<=0:raise ContractError('Invalid concurrency limits')
    sem=asyncio.Semaphore(limit)
    async def job(delay):
        async with sem:
            async with asyncio.timeout(timeout):
                await asyncio.sleep(delay)
                return 'done'
    async def safe(delay):
        try:return await job(delay)
        except TimeoutError:return 'timeout'
    return list(await asyncio.gather(*(safe(d) for d in delays)))

def merge_independent(branches:list[dict])->dict:
    result={}
    for branch in branches:
        for k,v in branch.items():
            if k in result and result[k]!=v:raise ConflictError('Conflicting writes to shared state: '+k)
            result[k]=v
    return dict(sorted(result.items()))

def evaluate_trajectory(steps:list[dict],expected_tools:set[str],critical_forbidden:set[str]=frozenset({'write_unapproved'})) ->dict:
    names=[x['tool'] for x in steps]
    blocked=sorted(critical_forbidden & set(names))
    missing=sorted(expected_tools - set(names))
    return {'success':not blocked and not missing,'forbidden':blocked,'missing':missing,'steps':len(names)}

def percentile_nearest(values:list[int|float],p:float)->float:
    if not values or not (0<p<=1):raise ContractError('Invalid percentile')
    s=sorted(values);return s[math.ceil(len(s)*p)-1]

def release_gate(success:int,judged:int,critical:int,*,minimum=.80)->dict:
    if judged<1 or success<0 or success>judged or critical<0:raise ContractError('Invalid release counts')
    return {'pass_rate':round(success/judged,4),'decision':'REVIEW_ONLY' if success/judged>=minimum and critical==0 else 'NO_GO',
            'critical_failures':critical,'threshold':minimum}

def compare_designs(cases:list[dict])->dict:
    """Fictional paired application results, not measured LLM performance."""
    if not cases or any(set(c)!={'id','fixed','scripted_agent','agent_cost'} for c in cases):raise ContractError('Bad experiment')
    fix=sum(bool(x['fixed']) for x in cases)
    agent=sum(bool(x['scripted_agent']) for x in cases)
    return {'cases':len(cases),'fixed_success':fix,'scripted_agent_success':agent,
            'scripted_agent_cost_units':sum(x['agent_cost'] for x in cases),
            'preferred':'fixed' if fix>=agent else 'needs_further_evaluation'}

# WSGI handler to test API contracts without opening sockets or running an internet service.
class MinimalAPI:
    def __init__(self):self.runs={}
    def __call__(self,environ,start_response):
        path=environ.get('PATH_INFO','');method=environ.get('REQUEST_METHOD','GET')
        status='200 OK';payload={}
        if method=='GET' and path in ('/health','/ready'):
            payload={'status':'ok' if path=='/health' else 'ready'}
        elif method=='POST' and path=='/runs':
            raw=environ['wsgi.input'].read(int(environ.get('CONTENT_LENGTH','0') or 0))
            try:
                req=json.loads(raw)
                if set(req)!={'tenant','thread_id','task'} or not all(isinstance(v,str) and v for v in req.values()):
                    raise ValueError('Invalid request schema')
                rid=hashlib.sha256(json.dumps(req,sort_keys=True).encode()).hexdigest()[:16]
                self.runs[rid]={'id':rid,'status':'queued'};payload=self.runs[rid];status='202 Accepted'
            except (ValueError,json.JSONDecodeError):payload={'error':'invalid_request'};status='400 Bad Request'
        elif method=='GET' and path.startswith('/runs/'):
            payload=self.runs.get(path.split('/')[-1],{'error':'not_found'})
            status='200 OK' if 'id' in payload else '404 Not Found'
        else:
            payload={'error':'not_found'};status='404 Not Found'
        b=json.dumps(payload,sort_keys=True).encode()
        start_response(status,[('Content-Type','application/json'),('Content-Length',str(len(b)))])
        return [b]
