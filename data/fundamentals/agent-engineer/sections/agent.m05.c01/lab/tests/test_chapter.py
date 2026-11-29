"""Contract tests for this chapter's dedicated deterministic scenario."""
import json
import tempfile
import unittest
from pathlib import Path
from agent_core import (AccessDenied, Budget, Checkpoints, ConflictError, ContractError,
  Knowledge, MemoryStore, Principal, ProposalDB, ToolCall, ToolGateway,
  classify_failure, evaluate_trajectory, redact_trace, release_gate, run_policy, validate_call)
from scenario_runner import demonstrate

CHAPTER_ID = 'agent.m05.c01'
FOCUS_PATH = 'trusted_authority'
FOCUS_EXPECTED = ['application_policy', 'verified_human_review']
ROOT=Path(__file__).resolve().parents[1]
AUTHOR=Principal('acme','writer',frozenset({'reader','author'}))
OTHER=Principal('globex','other',frozenset({'reader','executor'}))

def prop(obj,path):
 for part in path.split('.'):
  obj=obj[part]
 return obj

class ScenarioTests(unittest.TestCase):
    def test_focus_invariant(self):
        self.assertEqual(prop(demonstrate(CHAPTER_ID),FOCUS_PATH),FOCUS_EXPECTED)

    def test_frozen_reference_is_reproducible(self):
        expected=json.loads((ROOT/'fixtures/expected.json').read_text())
        self.assertEqual(demonstrate(CHAPTER_ID),expected)

    def test_repeat_is_deterministic(self):
        self.assertEqual(demonstrate(CHAPTER_ID),demonstrate(CHAPTER_ID))

    def test_result_is_serializable_and_scoped(self):
        payload=json.dumps(demonstrate(CHAPTER_ID))
        self.assertLess(len(payload),10000)
        self.assertNotIn('Globex internal-only material',payload)

    def test_untrusted_tenant_is_denied(self):
        with self.assertRaises(AccessDenied):
            ToolGateway().invoke(AUTHOR,ToolCall('read_document',{'document_id':'tenant-private'}))

    def test_invalid_tool_arguments_are_rejected(self):
        with self.assertRaises(ContractError):
            validate_call(ToolCall('read_document',{'document_id':'ops-runbook','tenant':'globex'}))

    def test_unapproved_commit_denied(self):
        with self.assertRaises(AccessDenied):
            ToolGateway().invoke(AUTHOR,ToolCall('submit_change',{'proposal_id':'fake','idempotency_key':'key'}))

    def test_trace_content_and_token_redacted(self):
        cleaned=redact_trace({'token':'example','content':'internal','trace_id':'T1'})
        self.assertEqual(cleaned['content'],'[REDACTED]')
        self.assertEqual(cleaned['token'],'[REDACTED]')

    def test_release_veto_independent_of_average(self):
        self.assertEqual(release_gate(10,10,1)['decision'],'NO_GO')

    def test_budget_blocks_second_tool(self):
        calls=[ToolCall('read_document',{'document_id':'ops-runbook'}),
               ToolCall('read_document',{'document_id':'change-policy'})]
        out=run_policy(calls,AUTHOR,ToolGateway(),Budget(max_cost_units=1))
        self.assertEqual(out['stop'],'cost_budget')

if __name__ == '__main__':unittest.main()
