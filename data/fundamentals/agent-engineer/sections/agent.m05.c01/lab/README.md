# Career Forge Agent Engineering — agent.m05.c01

**Chapter:** Threat Modeling Agentic Systems and Trust Boundaries  
**Lab type:** deterministic, permission-aware synthetic teaching fixture  
**Python:** 3.10+ standard library; **no API key, network call or LLM inference**.

## Objective

Map trust boundaries across user input, model decisions, tools, memory and external observations.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -q
```

The CLI writes `results/report.json`; `fixtures/expected.json` is a hand-reviewed example output. The independent contract suite tests the topic-specific focus invariant plus safety boundaries. Tool suggestions are scripted. A green run is **not evidence of live model, LangGraph framework or production security correctness**.

## Mechanism and evidence

Focus assertion: `result.trusted_authority` equals `['application_policy', 'verified_human_review']`. Inspect `scenario_runner.py` for the topic-specific scenario. `agent_core.py` contains the shared mock architecture. The outcome is compared to a frozen reference, not a newly generated expected value.

The reference project is an approval-gated Technical Documentation Operations Assistant. `read_document` only returns permitted synthetic sources; `propose_change` records a draft; `submit_change` is a **local SQLite mock commit** that requires an independent reviewer and stable idempotency key. It neither edits a real document nor publishes anything.

## Student task

Produce a threat model distinguishing trusted instructions from untrusted retrieved content.

Describe the exact state transition that proves the contract, a negative case that is denied, and a limitation of the mock implementation. Verify you did not confuse an application-owned decision with a model suggestion.

## Optional extension

Implement the same flow with a current version-pinned LangGraph/Pydantic/tool adapter **in a separate environment**. Compare the new integration against the frozen fixtures, audit permissions independently, and record exact dependencies. No framework API is exercised by the included tests.
