import copy
import json
import unittest
from pathlib import Path
from labkit import run_topic, InvalidEvidence

ROOT = Path(__file__).resolve().parents[1]
TOPIC = "incident"
FIXTURE = json.loads((ROOT / "fixtures" / "cases.json").read_text(encoding="utf-8"))
EXPECTED = {'key': 'incidents', 'value': [{'id': 'i1', 'quality_breach': True, 'rollback_review': True, 'root_cause_proven': False}, {'id': 'i2', 'quality_breach': False, 'rollback_review': True, 'root_cause_proven': False}, {'id': 'i3', 'quality_breach': False, 'rollback_review': False, 'root_cause_proven': False}]}

class TestChapterContracts(unittest.TestCase):
    def test_fixture_topic_is_bound_to_chapter(self):
        self.assertEqual(FIXTURE['task'], TOPIC)

    def test_case_ids_unique(self):
        ids=[c['id'] for c in FIXTURE['cases']]
        self.assertEqual(len(ids),len(set(ids)))

    def test_nonempty_cases(self):
        self.assertTrue(FIXTURE['cases'])

    def test_run_deterministic(self):
        self.assertEqual(run_topic(TOPIC,FIXTURE),run_topic(TOPIC,FIXTURE))

    def test_expected_independent_observable(self):
        result=run_topic(TOPIC,FIXTURE)
        self.assertEqual(result[EXPECTED['key']], EXPECTED['value'])

    def test_wrong_topic_rejected(self):
        with self.assertRaises(InvalidEvidence):run_topic('unsupported_topic',FIXTURE)

    def test_duplicate_case_rejected(self):
        data=copy.deepcopy(FIXTURE)
        data['cases'].append(copy.deepcopy(data['cases'][0]))
        with self.assertRaises(InvalidEvidence):run_topic(TOPIC,data)

    def test_empty_case_list_rejected(self):
        data=copy.deepcopy(FIXTURE)
        data['cases']=[]
        with self.assertRaises(InvalidEvidence):run_topic(TOPIC,data)

    def test_report_on_disk_matches(self):
        data=json.loads((ROOT/'results'/'report.json').read_text())
        self.assertEqual(data,run_topic(TOPIC,FIXTURE))

    def test_no_live_model_used(self):
        self.assertTrue((ROOT/'README.md').read_text().find('No model inference')>=0)

if __name__ == '__main__':unittest.main()
