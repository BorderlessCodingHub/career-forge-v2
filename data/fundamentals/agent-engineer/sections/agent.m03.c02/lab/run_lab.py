"""Execute one deterministic Career Forge teaching scenario."""
from pathlib import Path
import json
from scenario_runner import demonstrate
CHAPTER_ID = 'agent.m03.c02'
if __name__ == '__main__':
    result = {'chapter_id': CHAPTER_ID, 'fixture_kind':'synthetic', 'llm_calls':0,
              'framework_runtime':'Python standard library', 'result': demonstrate(CHAPTER_ID)}
    output = Path(__file__).resolve().parent / 'results' / 'report.json'
    output.write_text(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2) + '\n',encoding='utf-8')
    print(json.dumps({'chapter_id':CHAPTER_ID, 'result':result['result']},ensure_ascii=False,indent=2))
