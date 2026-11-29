"""LABS01-226 — Volume 02 chapters published as Fundamentals sections.

Seam: FundamentalsManifest accepts data/fundamentals/llm-evals/manifest.json.
Seam: assess_section(section_dir) is ready for every published section.
Chapter and study-guide digests are the Volume 02 file bytes (verbatim).
"""

from __future__ import annotations

import hashlib
from pathlib import Path

from career_forge.paths import fundamentals_content_dir
from career_forge.schemas.fundamentals_ingestion import (
    FundamentalsManifest,
    FundamentalsSectionMeta,
)
from career_forge.services.fundamentals import load_fundamentals
from career_forge.services.fundamentals_ingestion import assess_section

# order, id, title, module, chapter sha256, study-guide sha256
_SECTIONS = (
    (1, "eval.m01.c01", "Why Evaluate LLM Applications?", "eval.m01", "2577abfb9dcdd930f8c619d8a7f9e59e3013c2f779613c49c110cff2b3ca0da1", "af4e9c54d8a4e0c71409338827ab534a473cba62f07e31dde601d78caa88818b"),
    (2, "eval.m01.c02", "Quality Dimensions: Correctness, Relevance, Faithfulness and Utility", "eval.m01", "347487aa3c8049b55b742b86b2179dc4e46256c8fab71bfd41f5da7e50a9590e", "456c18c4a50a73bae39dfab97fb4cb99cd6fe39f13319e70767e9d47d757401b"),
    (3, "eval.m01.c03", "Offline Evaluation, Online Evaluation and Monitoring", "eval.m01", "6f9f82ffbfdb6a02267ab174f98fff2bea6a49c5bbde6ffacffa9d9825a23e4e", "ff58c6311f3678ce048ce33d77d7df857a306c6177b2d58f6644ebfe30c0fc05"),
    (4, "eval.m01.c04", "Task Contracts, Rubrics and Acceptance Criteria", "eval.m01", "512039832555623520d78a7b6ace94bbb8897e498e9e04ac6fad5470800d743b", "8bb7334df550560f4cf5b38c8b72a160655b854ab855818ea83658c1cdd2de75"),
    (5, "eval.m01.c05", "Failure Taxonomy and Initial Evaluation Plan", "eval.m01", "65d078423fec1aa6eea2606b07194b4ca85d27acf20f4f18609481d2a231487c", "827459ee9e7e35fb01852d10c86586e91a6f97779cf5cde4e5e04ad0a0b817dc"),
    (6, "eval.m02.c01", "Golden Datasets, Reference Answers and Human Labels", "eval.m02", "d9df8c1e9e5b7ab7ae8ac5a0780afcdb06a7f5cb6348088d8926b684e06a34f6", "20efb8f60251fa62ba7d1a4f2b1e3dec55287ed8f36e5ccc1bc4a442f41f219f"),
    (7, "eval.m02.c02", "Coverage, Sampling and Representative Test Sets", "eval.m02", "f1e1287227da2c228e86ca21f50147479eb0ab59968bb3f43232b3fbe80355dc", "891e373c809c5b8527dcd9d45c7f3aa0dad941e3c67cb0117dbf29e7a4f01fea"),
    (8, "eval.m02.c03", "Leakage, Contamination and Split Integrity", "eval.m02", "1fb1d169d53fb7c387a276c5518f494904015abe1aec604fef5f54767113c8e4", "c47c39c1b079ce55514a91701f164427a30bf962e7970ff584476ac108867519"),
    (9, "eval.m02.c04", "Synthetic and Edge-Case Test Generation", "eval.m02", "332382ac7793ef692db7a0f61c5fedea2abc297a6ac5af53659568bfcaeb0b8c", "4edef2f3573b482e749cff54eab2ef7cc230a5d9fa35a382210dd2f718e2f2a1"),
    (10, "eval.m02.c05", "Dataset Versioning, Provenance and Review Workflow", "eval.m02", "f4af2dd3f25bf9072c5d52fb388905fc1a0585b1cfd0b260ecac4786aa53c86c", "c77493a4986346042a325415c37674cefb32dc4ded6482399959407704526970"),
    (11, "eval.m03.c01", "Deterministic Evaluators and Contract Tests", "eval.m03", "21e6ae920c475caecbf33ed871c293aaaadd74fe946864b8182c58cc14f71f18", "4a8a93c42e927ee476c5983fbff34773dec86559a7bedf7254210bdfed7c40dd"),
    (12, "eval.m03.c02", "Retrieval Metrics: Precision@k, Recall@k, MRR and nDCG", "eval.m03", "10a562edb666ad1550c04da3725c32c4103051888339301666f2e75727e35cbb", "dfd759366b03b9410d0c4d90886e1d93e14eaa499cb0a14dbaf12dbacbcf3ef5"),
    (13, "eval.m03.c03", "Generated-Answer Quality: Accuracy, Faithfulness and Coverage", "eval.m03", "4c7db17a96b914f1b0859f01de862e1f469204d4e351f114b276ad26e3fcab68", "db4247464ff851d833b2540036caa2fbfdfec8e065d712ab7d1cbbab418e202b"),
    (14, "eval.m03.c04", "LLM-as-a-Judge: Criteria, Scales and Pairwise Comparison", "eval.m03", "ae388c7e57c555013fac1b90fefe6d7a53da5b2c25dcd3dab1943c0076037452", "32052ab70bf4b8084245829dc3499b9d8c642f0a3daff6f187cd17d07ec70af8"),
    (15, "eval.m03.c05", "Judge Calibration, Bias, Disagreement and Human Adjudication", "eval.m03", "960007f9aea18baf9c597b5b84cca93007039081d67986adf483d2e2c5cf2218", "e08fcbd85926d02e59e36b084cd384a64b7472c941a0007d1ca748e73175ea13"),
    (16, "eval.m03.c06", "Aggregating Scores and Defining Quality Gates", "eval.m03", "32568936d83ae233437419ecfcd5f784c609bb3067cc0b67d52346cebd30c450", "1f9f92fc0b4506b07fe0c857d55cd61ba07f088b91b3b5f1c3c3349cc7aeed99"),
    (17, "eval.m04.c01", "Tracing Fundamentals: Traces, Spans and Context Propagation", "eval.m04", "2921bada427c2c7e4f111ad79a647ff46b94e13c5b4b0c69cb650980c6168380", "9330e35622e9a169a6b20868edec6d390276d3cab835974ce3948863bf53da1a"),
    (18, "eval.m04.c02", "Operational Signals: Latency, Tokens, Failures and Cost", "eval.m04", "617696da4a54acb787323e135ed80317430b3eca4445ba278354020eae145560", "b390c3322c5949f6a2aa9d2caf1f8cb9f097c741fe3e6a6b3cf0c95243daab18"),
    (19, "eval.m04.c03", "Tracing-Based Root-Cause Analysis for RAG", "eval.m04", "f735c50924bc748ae6ada4f99dedcb22272b354263a136f81c67d296ff68e502", "fab59d6c262e264b611bc5f80963932bf213f7a6f4e7b172e5cfa15fcedf6727"),
    (20, "eval.m04.c04", "Agent Trajectories and Tool-Use Evaluation", "eval.m04", "839965d037fee2a2b9d6e4647149a611568764170675f036f1f1da8eafb14ea6", "5aae536e0df8ab6fe9416e12d76848663ffd61d537db390d3f4d3d67eb96fc70"),
    (21, "eval.m04.c05", "Telemetry Hygiene: Redaction, Sampling and Observability Tools", "eval.m04", "ff4614f188c390ff751b9a196a0d2e55b3a163e9a94fda5b7caf706468c2cb46", "631bcb9294a676d5bd8d633f0c7aaa83ea3c99e11da08460f295540892af3b53"),
    (22, "eval.m05.c01", "Experiments: Baselines, Controlled Variants and Regressions", "eval.m05", "34c481f68748759d005fda0c760c71435665d27742856161a4707d2b2200ab34", "5cc7dd8edfed896abc32eb9bb42febde97077e123c25dbe0613cdb98deaeeade"),
    (23, "eval.m05.c02", "CI Evaluation Pipelines and Release Gates", "eval.m05", "df014fe03b379555e77f915e472e1db0c6bfa1071876d630a37a736269d343f5", "2bb1de956ef3e8a0a7737638908e580f249086b5521190e4fe858c7f8268209c"),
    (24, "eval.m05.c03", "Online Quality Monitoring, Drift and Feedback Sampling", "eval.m05", "88b787f58b2a5b4c19c52eff2f6713fd0ec610604440806927d2119707260b50", "7f49211db8ef2f630202043af2180934da9ddf8b7ba03518e51a6cab30ee1349"),
    (25, "eval.m05.c04", "Safety and Privacy Evaluation", "eval.m05", "03b010c1a97fa581218d5b81186f674a78d3c3b3fe3473c08c3016ea6e9a68a8", "17163f614b80f9e3de45e8e715e40105681f2cda4a3c18ca6db0ea380cd05152"),
    (26, "eval.m05.c05", "Human Feedback to Regression Dataset: Closing the Loop", "eval.m05", "49d296290665b432ef706bf91ee2a22c695be838022641d4c5158bf251dca750", "491c26a98e8ccbc72bb143cc45c78eace6a60b18cb414fd88a560489622bc5b7"),
    (27, "eval.m05.c06", "Incident Investigation, Dashboards and Release Decisions", "eval.m05", "7e7171d4da63913e46de01d2a5808f8a1df0196503c1813201c12a9b2fedf2d4", "69525fb3dbd4df5c1178f080fd06b52b5b7c7da71a8c1efd50fdb959cba7fcc4"),
    (28, "eval.m06.c01", "Sample Size, Bootstrap Confidence Intervals and Uncertainty", "eval.m06", "aefdfa256ccdd98d73620fd66ee8e64a080b122660b873662ca80cc7aa6e2e17", "43a2f2f793334c9d2492f9405a070da0ef456b8ed263626678df3720dc6531fb"),
    (29, "eval.m06.c02", "A/B Tests, Canary Releases and Causal Claims", "eval.m06", "599364e7ea4961b2de23ac89ea024fe3f207fe143b82b0075cc602c0a87ee80a", "bdad9bfc067e3192b7ad988883baec48ceb27608fb9685b164fd18691b3d2760"),
    (30, "eval.m06.c03", "Auditability, Evaluation Governance and Data Retention", "eval.m06", "d463d3357fd888660f57df668e16f86c33073aec5fb215d4b1394887c178127d", "6665020eff70d687b5dd832e7bbb8d7ab0f9bf4b232dff20048888fc0ea99c6e"),
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_published_llm_evals_sections_are_ready() -> None:
    root = fundamentals_content_dir() / "llm-evals"
    manifest = FundamentalsManifest.model_validate_json((root / "manifest.json").read_text(encoding="utf-8"))

    assert manifest.goal_id == "llm-evals"
    assert manifest.canonical_source == "chapters"
    assert [(row.order, row.id, row.title, row.module, row.checkpoint_id) for row in manifest.sections] == [
        (order, section_id, title, module, module) for order, section_id, title, module, _chapter, _guide in _SECTIONS
    ]

    for order, section_id, title, module, chapter_sha, guide_sha in _SECTIONS:
        section_dir = root / "sections" / section_id
        report = assess_section(section_dir)
        assert report.ready is True
        assert report.missing == []

        meta = FundamentalsSectionMeta.model_validate_json((section_dir / "meta.json").read_text(encoding="utf-8"))
        assert meta.id == section_id
        assert meta.title == title
        assert meta.order == order
        assert meta.module == module
        assert meta.checkpoint_id == module
        assert meta.source_chapter == f"chapters/{section_id}.md"
        assert meta.lab_path == "lab/"
        assert meta.study_guide_path == "study-guide.md"
        assert _sha256(section_dir / "chapter.md") == chapter_sha
        assert _sha256(section_dir / "study-guide.md") == guide_sha

    quality = FundamentalsSectionMeta.model_validate_json(
        (root / "sections" / "eval.m01.c02" / "meta.json").read_text(encoding="utf-8")
    )
    assert quality.study_session_count == 3


def test_llm_evals_guide_serves_published_chapters() -> None:
    english = load_fundamentals("llm-evals", "en")

    assert english is not None
    assert english.goal_id == "llm-evals"
    assert english.locale == "en"
    assert len(english.sections) == 30
    assert english.sections[0].id == "eval.m01.c01"
    assert english.body_markdown.startswith("# Why Evaluate LLM Applications?\n")
