"""Execute fixed educational examples with an explicit validity report."""
from pathlib import Path
import json
from core import evaluate
ROOT=Path(__file__).resolve().parent

def make_report():
    items=json.loads((ROOT/'fixtures.json').read_text())['cases']
    results=[]
    for item in items:
        try:
            output=evaluate(item['input'])
            valid=not item['raises'] and output==item['expected']
            results.append({'name':item['name'],'passed':valid,'result':output,'expected_failure':False})
        except ValueError as exc:
            results.append({'name':item['name'],'passed':bool(item['raises']),'result':'ValueError','expected_failure':True})
    return {'chapter_id':'ft.m05.c02','llm_inference_executed':False,'gpu_training_executed':False,
            'fixtures_synthetic':True,'passed':sum(r['passed'] for r in results),'total':len(results),'cases':results}

if __name__=='__main__':
    result=make_report()
    (ROOT/'results'/'report.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({'chapter':result['chapter_id'],'passed':result['passed'],'total':result['total']},indent=2))
    if result['passed']!=result['total']:raise SystemExit(1)
