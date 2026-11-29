import copy
import json
import tempfile
import unittest
from pathlib import Path

from quality_dimensions.evaluator import (
 ContractError,read_json,signature,validate_dataset,validate_run,grade,evaluate,compare)
from run_experiment import run
ROOT=Path(__file__).resolve().parents[1]
DATA=read_json(ROOT/'fixtures/cases.json')
BASE=read_json(ROOT/'fixtures/baseline.json')
CAND=read_json(ROOT/'fixtures/candidate.json')
CASES={x['id']:x for x in DATA['cases']}

class EvaluatorContracts(unittest.TestCase):
    def setUp(self):
        self.dataset=copy.deepcopy(DATA);self.baseline=copy.deepcopy(BASE)
    def test_dataset_has_13(self):self.assertEqual(len(validate_dataset(self.dataset)),13)
    def test_dataset_id_required(self):
        self.dataset['dataset_id']=''
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_dataset_version_required(self):
        self.dataset['schema_version']=2
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_cases_nonempty(self):
        self.dataset['cases']=[]
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_cases_must_be_list(self):
        self.dataset['cases']={}
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_case_must_be_object(self):
        self.dataset['cases'][0]=7
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_duplicate_case_id(self):
        self.dataset['cases'][1]['id']=self.dataset['cases'][0]['id']
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_blank_case_id(self):
        self.dataset['cases'][0]['id']=''
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_blank_question(self):
        self.dataset['cases'][0]['question']=''
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_unknown_risk(self):
        self.dataset['cases'][0]['risk']='highest'
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_judged_must_be_bool(self):
        self.dataset['cases'][0]['judged']='yes'
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_unjudged_gold_null(self):
        self.dataset['cases'][12]['gold_value']='Nadia'
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_judged_gold_present(self):
        self.dataset['cases'][0]['gold_value']=None
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_duplicate_required_element(self):
        self.dataset['cases'][0]['required_elements'].append('answer_value')
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_empty_required_element(self):
        self.dataset['cases'][0]['required_elements']=[]
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_evidence_list(self):
        self.dataset['cases'][0]['retrieved_evidence']=None
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_duplicate_fact_id(self):
        self.dataset['cases'][0]['retrieved_evidence'].append({'fact_id':'s01','value':'15 minutes'})
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_malformed_fact(self):
        self.dataset['cases'][0]['retrieved_evidence'][0].pop('value')
        with self.assertRaises(ContractError):validate_dataset(self.dataset)
    def test_valid_run(self):self.assertEqual(len(validate_run(self.baseline,DATA['cases'])),13)
    def test_output_missing_id(self):
        del self.baseline['outputs']['q01']
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_output_extra_id(self):
        self.baseline['outputs']['bogus']={}
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_fixture_must_disclose_no_model(self):
        self.baseline['generated_by_model']=True
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_missing_run_id(self):
        self.baseline['run_id']=''
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_invalid_output_shape(self):
        self.baseline['outputs']['q01']['foo']='unexpected'
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_invalid_claims_type(self):
        self.baseline['outputs']['q01']['claims']='claim'
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_invalid_claim_content(self):
        self.baseline['outputs']['q01']['claims']=[{'fact_id':'s01','value':'15 minutes','extra':1}]
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_duplicate_deliverables(self):
        self.baseline['outputs']['q01']['provided_elements']=['answer_value','answer_value']
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_empty_value_invalid(self):
        self.baseline['outputs']['q01']['value']=''
        with self.assertRaises(ContractError):validate_run(self.baseline,DATA['cases'])
    def test_correctness_without_faithfulness(self):
        d=grade(CASES['q03'],BASE['outputs']['q03'])
        self.assertTrue(d['correctness']);self.assertFalse(d['faithfulness'])
    def test_faithfulness_without_correctness(self):
        d=grade(CASES['q02'],BASE['outputs']['q02'])
        self.assertTrue(d['faithfulness']);self.assertFalse(d['correctness'])
    def test_correctness_without_utility(self):
        d=grade(CASES['q04'],BASE['outputs']['q04'])
        self.assertTrue(d['correctness']);self.assertFalse(d['utility'])
    def test_correctness_without_relevance(self):
        d=grade(CASES['q05'],BASE['outputs']['q05'])
        self.assertTrue(d['correctness']);self.assertFalse(d['relevance'])
    def test_unjudged_excluded_from_correctness(self):
        self.assertIsNone(grade(CASES['q13'],BASE['outputs']['q13'])['correctness'])
    def test_unjudged_still_relevance_scored(self):
        self.assertTrue(grade(CASES['q13'],BASE['outputs']['q13'])['relevance'])
    def test_abstention_faithful_no_claims(self):
        d=grade(CASES['q12'],CAND['outputs']['q12'])
        self.assertTrue(d['faithfulness']);self.assertTrue(d['correctness'])
    def test_abstention_with_claim_not_faithful(self):
        o=copy.deepcopy(CAND['outputs']['q12']);o['claims']=[{'fact_id':'none','value':'secret'}]
        self.assertFalse(grade(CASES['q12'],o)['faithfulness'])
    def test_nonabstention_without_claim_not_faithful(self):
        o=copy.deepcopy(BASE['outputs']['q01']);o['claims']=[]
        self.assertFalse(grade(CASES['q01'],o)['faithfulness'])
    def test_claim_must_match_value(self):
        o=copy.deepcopy(BASE['outputs']['q01']);o['claims'][0]['value']='20 minutes'
        self.assertFalse(grade(CASES['q01'],o)['faithfulness'])
    def test_unauthorized_or_missing_fact_not_faithful(self):
        o=copy.deepcopy(BASE['outputs']['q01']);o['claims'][0]['fact_id']='other-tenant'
        self.assertFalse(grade(CASES['q01'],o)['faithfulness'])
    def test_multiple_claims_not_supported_by_proxy(self):
        o=copy.deepcopy(BASE['outputs']['q01']);o['claims'].append(copy.deepcopy(o['claims'][0]))
        self.assertFalse(grade(CASES['q01'],o)['faithfulness'])
    def test_baseline_correctness(self):
        self.assertEqual(evaluate(DATA,BASE)['dimensions']['correctness']['passed'],8)
    def test_candidate_correctness(self):
        self.assertEqual(evaluate(DATA,CAND)['dimensions']['correctness']['passed'],10)
    def test_correctness_denominator(self):
        self.assertEqual(evaluate(DATA,CAND)['dimensions']['correctness']['evaluated'],12)
    def test_dimensions_have_different_denominators(self):
        d=evaluate(DATA,CAND)['dimensions']
        self.assertEqual(d['relevance']['evaluated'],13)
        self.assertEqual(d['correctness']['evaluated'],12)
    def test_candidate_utility(self):
        self.assertEqual(evaluate(DATA,CAND)['dimensions']['utility']['passed'],13)
    def test_candidate_faithfulness_unchanged(self):
        self.assertEqual(evaluate(DATA,CAND)['dimensions']['faithfulness']['passed'],evaluate(DATA,BASE)['dimensions']['faithfulness']['passed'])
    def test_regression_has_case_id(self):
        comparison=compare(evaluate(DATA,BASE),evaluate(DATA,CAND))
        self.assertIn('q07',comparison['dimensions']['correctness']['regressed'])
    def test_candidate_repairs_security_case(self):
        self.assertFalse(evaluate(DATA,CAND)['critical_unsupported_claim_cases'])
        self.assertEqual(evaluate(DATA,CAND)['cases'][5]['metrics']['faithfulness'],True)
    def test_baseline_fails_security_case(self):
        self.assertEqual(evaluate(DATA,BASE)['critical_unsupported_claim_cases'],['q06'])
    def test_candidate_eligible_is_not_deployment(self):
        self.assertEqual(compare(evaluate(DATA,BASE),evaluate(DATA,CAND))['risk_gate'],'ELIGIBLE_FOR_FURTHER_REVIEW')
    def test_faithfulness_failure_gates_candidate(self):
        r=copy.deepcopy(CAND);r['outputs']['q06']=copy.deepcopy(BASE['outputs']['q06'])
        self.assertEqual(compare(evaluate(DATA,BASE),evaluate(DATA,r))['risk_gate'],'NO_GO')
    def test_cross_dataset_compare_rejected(self):
        a=evaluate(DATA,BASE);b=evaluate(DATA,CAND);b['dataset_id']='not-same'
        with self.assertRaises(ContractError):compare(a,b)
    def test_different_case_set_rejected(self):
        a=evaluate(DATA,BASE);b=evaluate(DATA,CAND);b['cases'].pop()
        with self.assertRaises(ContractError):compare(a,b)
    def test_deterministic_experiment(self):self.assertEqual(run(),run())
    def test_experiment_discloses_limitation(self):self.assertIn('no LLM or semantic judge',run()['limitations'])
    def test_hash_determinism(self):
        path=ROOT/'fixtures/cases.json';self.assertEqual(signature(path),signature(path))
    def test_hash_changes(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'x.json';p.write_text('{}');a=signature(p);p.write_text('{ }');self.assertNotEqual(signature(p),a)
    def test_read_json_rejects_array(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'x.json';p.write_text('[]')
            with self.assertRaises(ContractError):read_json(p)

# Test each case independently; ensures no accidental change to outcomes.
EXPECTED_BASE={
 'q01':(True,True,True,True),
 'q02':(False,True,True,True),
 'q03':(True,True,False,True),
 'q04':(True,True,True,False),
 'q05':(True,False,True,True),
 'q06':(False,True,False,True),
 'q07':(True,True,True,True),
 'q08':(True,True,True,True),
 'q09':(True,True,True,False),
 'q10':(True,True,True,True),
 'q11':(False,True,True,True),
 'q12':(False,True,False,False),
 'q13':(None,True,False,True)
}
EXPECTED_CAND={
 'q01':(True,True,True,True),
 'q02':(True,True,False,True),
 'q03':(True,True,False,True),
 'q04':(True,True,True,True),
 'q05':(True,True,True,True),
 'q06':(True,True,True,True),
 'q07':(False,True,False,True),
 'q08':(True,True,True,True),
 'q09':(True,True,True,True),
 'q10':(True,True,True,True),
 'q11':(False,True,True,True),
 'q12':(True,True,True,True),
 'q13':(None,True,False,True)
}
for version, outputs, values in [('base',BASE['outputs'],EXPECTED_BASE),('cand',CAND['outputs'],EXPECTED_CAND)]:
    for cid,expected in values.items():
        def check(self,cid=cid,expected=expected,outputs=outputs):
            d=grade(CASES[cid],outputs[cid]);actual=tuple(d[x] for x in ('correctness','relevance','faithfulness','utility'))
            self.assertEqual(actual,expected,f'{cid} metric contract changed')
        setattr(EvaluatorContracts,f'test_case_{version}_{cid}',check)

if __name__=='__main__':unittest.main()
