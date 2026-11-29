from pathlib import Path
import json
from quality_dimensions.evaluator import read_json,signature,evaluate,compare
ROOT=Path(__file__).resolve().parent

def run():
    files={name: ROOT/'fixtures'/f'{name}.json' for name in ['cases','baseline','candidate']}
    dataset=read_json(files['cases']); baseline=evaluate(dataset,read_json(files['baseline'])); candidate=evaluate(dataset,read_json(files['candidate']))
    return {'experiment':'four_dimensions_structured_proxy', 'dataset_hashes':{k:signature(f) for k,f in files.items()},'baseline':baseline,'candidate':candidate,'comparison':compare(baseline,candidate),'limitations':['synthetic hand-authored cases and outputs','no LLM or semantic judge','intent, facts and action presence are preannotated','faithfulness only checks one exact recorded claim against one context fact']}
if __name__=='__main__':
    result=run(); path=ROOT/'results'/'comparison.json'
    path.write_text(json.dumps(result,indent=2,ensure_ascii=False,sort_keys=True)+'\n',encoding='utf-8')
    for title in ['baseline','candidate']:
        print(title, {k:(v['passed'],v['evaluated']) for k,v in result[title]['dimensions'].items()})
    print('risk_gate',result['comparison']['risk_gate'])
