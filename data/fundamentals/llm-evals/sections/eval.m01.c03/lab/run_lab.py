"""Offline reproducible example for eval.m01.c03."""
from pathlib import Path
from labkit import run_topic
import json
ROOT=Path(__file__).resolve().parent
FIXTURE=json.loads((ROOT/'fixtures/cases.json').read_text(encoding='utf-8'))
REPORT=run_topic('offline_online',FIXTURE)
if __name__=='__main__':
 (ROOT/'results/report.json').write_text(json.dumps(REPORT,indent=2,sort_keys=True,ensure_ascii=False)+'\n',encoding='utf-8')
 print(json.dumps(REPORT,indent=2,sort_keys=True,ensure_ascii=False))
