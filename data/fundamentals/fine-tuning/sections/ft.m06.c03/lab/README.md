# ft.m06.c03 — chapter laboratory

**Scope:** deterministic, independent teaching calculation with Python 3.10+ standard library. No pretrained model is downloaded and **no LLM, LoRA adapter, DPO trainer, GPU, OCR or service** is executed unless explicitly stated elsewhere; this lab executes only the logic in `core.py`.

```bash
python run_lab.py
python -m unittest discover -s tests -q
```

Inspect `fixtures.json` to understand the expected evidence and counterexamples. Study `core.py` before changing the inputs. Add at least one useful negative case and explain what an actual model-training or deployment experiment would require. The saved `results/report.json` is deterministic and generated from these synthetic inputs.

The chapter's conceptual training claims must be validated separately on a version-pinned optional GPU track with actual rights-cleared data and a frozen holdout. Do not call the outputs model-performance metrics.
