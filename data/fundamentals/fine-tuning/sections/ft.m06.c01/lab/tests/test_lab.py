from __future__ import annotations
import unittest, json, copy
from pathlib import Path
from core import evaluate
ROOT=Path(__file__).resolve().parents[1]
FIXTURES=json.loads((ROOT/'fixtures.json').read_text())['cases']
class LabTests(unittest.TestCase):
    def test_fixtures_count(self): self.assertGreaterEqual(len(FIXTURES),2)
    def test_exercise_id(self): self.assertEqual(ROOT.name, "ft.m06.c01")
    def test_repeatability(self):
        for case in FIXTURES:
            if not case['raises']:self.assertEqual(evaluate(copy.deepcopy(case['input'])),evaluate(copy.deepcopy(case['input'])))
    def test_inputs_untouched(self):
        for case in FIXTURES:
            inp=copy.deepcopy(case['input'])
            try:evaluate(inp)
            except ValueError:pass
            self.assertEqual(inp,case['input'])
    def test_report_matches_saved(self):
        from run_lab import make_report
        self.assertEqual(make_report(), json.loads((ROOT/'results'/'report.json').read_text()))
    def test_no_llm_or_gpu_claim(self):
        from run_lab import make_report
        self.assertFalse(make_report()['llm_inference_executed'])
        self.assertFalse(make_report()['gpu_training_executed'])

def make_case(case):
    def run(self):
        if case['raises']:
            with self.assertRaises(ValueError):evaluate(copy.deepcopy(case['input']))
        else:self.assertEqual(evaluate(copy.deepcopy(case['input'])),case['expected'])
    return run
for i,case in enumerate(FIXTURES):setattr(LabTests,f'test_case_{i:02d}_{case["name"].replace(" ","_")}',make_case(case))
if __name__=='__main__':unittest.main()
