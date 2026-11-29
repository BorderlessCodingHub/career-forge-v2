"""LABS01-228 — Fine-tuning Volume 04 published as Fundamentals sections.

Seam: FundamentalsManifest accepts data/fundamentals/fine-tuning/manifest.json.
Seam: assess_section returns ready for every published section directory.

Expected titles and digests are literals from Volume 04 (chapter frontmatter,
chapter.md bytes, study-guide.md bytes, and the lab tree). They are not
recomputed from the published copies.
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

# id, title, module, chapter.md sha256, study-guide.md sha256, lab-tree fingerprint
_CHAPTERS: tuple[tuple[str, str, str, str, str, str], ...] = (
    (
        "ft.m01.c01",
        "Model Training Stages: Pretraining, SFT and Preference Optimization",
        "ft.m01",
        "bad570360e6492789170d9923b162e903e37386c3de63e8834dff401b89f2cfb",
        "7432094e3dd64526ac20dd6889540dea585d2c94520b243f559e15848e3f247b",
        "9947960940df1d1e11fa6068c06b8151b173b7f916c913519c7c84553fd14f95",
    ),
    (
        "ft.m01.c02",
        "Base vs Instruct Models: Suitability, Model Cards and Licenses",
        "ft.m01",
        "b0523903a7e1f5d7fa1647fb5063090798fb1c2534a2e7ce19a8aab3cba651b5",
        "d24b4fcdd83b1709ba3539c329d57b0e7734f99dbb027ed3d82f683ed159b4c8",
        "25707e8bef8dd62cb8af4bd6e28ccc1f1a3efb3dd08768b76a437b851eb2e152",
    ),
    (
        "ft.m01.c03",
        "Tokens, Causal Language Modeling, Labels and Loss",
        "ft.m01",
        "4c643d2708b0c308e434ba78607ec542ce9df64bbdb8cef7de6d2569157f2040",
        "2165dc8b2195e0c98ed5fc780c88174624aa5445cd342db9863096606119c646",
        "5bdf68a40818823f891ef446cbef5c6c39777f91de5fc090259b4b21baf6e6fd",
    ),
    (
        "ft.m01.c04",
        "When NOT to Fine-Tune: Prompting, RAG, Tools and Baselines",
        "ft.m01",
        "c9fa1d71ef07914b4e342670d8710a455906ec4ee51b19418e26f9d6d9a086b5",
        "fd6161841eab525f02d28688e904c618d7c48e6ee4bc9b56f0372afdaf27e505",
        "21d292dc15440e9a2838466c63441b83598f103ffcdaf17d043cea013c3a8dd0",
    ),
    (
        "ft.m02.c01",
        "Continued Pretraining vs Instruction Tuning: Choosing the Data Objective",
        "ft.m02",
        "be66a652c05feeeb66c234c5246be4a02637ae2f562a547f6f438ea771b18091",
        "2a84f64f10e33ad9aadc3e3f37474a14306b8021cfd5eeeff629040e09b8d227",
        "df8593bfa27a907ef2986938aab998ea55bf176286a8727bcb38c142c9c8fd1f",
    ),
    (
        "ft.m02.c02",
        "Instruction Schemas, Conversation Roles and Chat Templates",
        "ft.m02",
        "e098b68fd9623a2ddbfec7bdea798f071cddd221439c6e84391c79f7e6f7449c",
        "094e6bb88cf332157eb1cff60e0386fe0160e7a0b58eb9eff08eaf283f611988",
        "f5444dc95b8be06d84c70fe6b9cfbb7e9cc7f3962a0bf0779fec31461ab3a936",
    ),
    (
        "ft.m02.c03",
        "Human Annotation, Synthetic Data and Label Quality",
        "ft.m02",
        "fa9527b4704471b1ab1ffa424b6ca3868aa64a99c45b2bd316922c15d5656d56",
        "6918c0b2c55558453b75b171c7e068a83c9c5d9502586102ce94b51fad1de5c1",
        "57da7709c9136c8b4b458a02e55741a6d57874493ec454dc0b0cf0c652e8f316",
    ),
    (
        "ft.m02.c04",
        "Splits, Deduplication, Leakage and Data Quality Testing",
        "ft.m02",
        "d9211b1d718ea006222ebdde53756fb73a9739708060633a4126359785da3d4c",
        "14cea5d569162ee926aa5e8e4a36f53bfb61074cfc6ab1193f877c9ac1ab4019",
        "e1fcd1dc7630d64bfb1c1927c355508a9f46ff202753d34cda6e8d15a5ced001",
    ),
    (
        "ft.m02.c05",
        "Dataset Cards, Rights, Privacy and Acceptance Gates",
        "ft.m02",
        "9a23f52e5593c685b6cca047aed3a137d5c822564eabf68641f8044e0e8dc3e9",
        "e35201eb946eb348a62a7fcb5ea7b4635b340ab3639bf2689d0e60a01aa3de5b",
        "d31687345688baaaa2a41c4d59e0daa8ec8fac46588354c9ede8a4836c2bf9e3",
    ),
    (
        "ft.m03.c01",
        "Implementing an SFT Pipeline with Transformers and TRL",
        "ft.m03",
        "adacc96b36522923c9609ff332aae6c6d6bb85c4f7dea6fe3e1f343feaa0a1c6",
        "402f08e0f2d8d3887863dcd26d6adf7f46a66758c20c36df7728540342d4a45e",
        "d281c44b4f82c7a9c4a1fa9aba4cfe16aeddce36a574d5c0ba164b16e075ea97",
    ),
    (
        "ft.m03.c02",
        "Training Targets: Full-Sequence, Completion and Assistant-Only Loss",
        "ft.m03",
        "d331bd4f0bd73e9769cd8e390e7a6300d816beda85330de1b65e95707eb986b4",
        "87cf17da2177f52e301fbabf5d1f80520f6b64629dc980b976454feab8bedf66",
        "38bf5502002721a040d6960f5ecf9583499b1fea2e1b5591e51cccd9c983d2b2",
    ),
    (
        "ft.m03.c03",
        "Batch Size, Gradient Accumulation, Learning Rate and Checkpoints",
        "ft.m03",
        "b60e508ad580b3c3cff587050aefc29fa5bfbbd270473ecb915cb8959573a8e7",
        "45199aabce82297d4a903b6f3d8f04ec23255b6846fa80eb85538a077b042866",
        "f59e700dbf25fc62518bc7a3ce763604037decb5c6ad889ba036430d8dd6bb29",
    ),
    (
        "ft.m03.c04",
        "Overfitting, Forgetting and Training Failure Diagnosis",
        "ft.m03",
        "c2ad172cae93bf303b3f791d2fac4bd9a62e3b75b3216fb4e48be29949478291",
        "039ce22c2b053b0fe58cd1fdf33d2fc811c297b40564a436a7fe308091255f17",
        "e77e814d6769f0bd24dc103ce220db1c4db740fc0252dd18fd9a90a6dc23e380",
    ),
    (
        "ft.m03.c05",
        "Fair Base-vs-Tuned Evaluation: Holdouts, Cost and Failure Cases",
        "ft.m03",
        "e5d8d635a44097ab9d99309495c9abb483e9f90d890e100c031a557406e617a3",
        "78c764e16aad7f07b8b0463a26635142692661fdccab7312a0705d48bd6d48a7",
        "bd16c8109ec6bda5b4699955455320d2aed1ee295af31d619c6177edcff62db9",
    ),
    (
        "ft.m04.c01",
        "Full Fine-Tuning vs PEFT: Trainable Parameters and Constraints",
        "ft.m04",
        "08226dc6aff528d7f7000b4ace9179abf208b9110a868d84cf80d4033e3f5b87",
        "543d1a6751a21d7dcf206099911c7d8c970c0292103febce5f336d4e8e94bdf7",
        "8cd04d6b0f7053ef56718664f669d4cfca776289fe9724f838fab91bb47cfaf0",
    ),
    (
        "ft.m04.c02",
        "LoRA Internals: Rank, Scaling, Target Modules and Adapter Lifecycle",
        "ft.m04",
        "b02b908d287f9ca1a7a3380bd768ff84b5e465c81df3cbb5be8735041edf9ee7",
        "0483e1d85227eb323ec31e07e0fabb3ce3c5c6ff5a98c48c7009cd3820042a88",
        "ae8d43c55c65cd1584272d47537d9e14cd1428f90cc95374b3f0b5cb8359a341",
    ),
    (
        "ft.m04.c03",
        "Quantization and QLoRA: Correct Concepts and Limitations",
        "ft.m04",
        "9ec4749e957cc50a79c07236918feab238f18a88467048439957dbd602ee27a2",
        "862d1fdb5c40cb95799dc2643f0c287184c39208c1c2fa7969b77f60f85175ee",
        "ae06d795972cf661d426be2d267ea3b450227f8ea03970c20eca0477cdc0f7de",
    ),
    (
        "ft.m04.c04",
        "VRAM Planning, Compute Budgets and Reproducibility",
        "ft.m04",
        "24be347d7c8263009c2d8c41978dd7baefcf9534e42d76c984c0404139f06217",
        "c8bebf14878a173915f99eacddd2d9b2d26f2d50a4f309406d1199d09520ab9e",
        "4cd72ce87c52e12d292d3e8d21e00b7b1631720c4d86e6e101c201ed1a59c256",
    ),
    (
        "ft.m04.c05",
        "Optional Framework Path: Unsloth and LLaMA-Factory",
        "ft.m04",
        "9f25bfa78b25420965797ad65494db611e6748d83ded20f9ff396f59f5ee48ee",
        "4d75fd8c89cb8129f19314590182173d8c128ce361ab6072ce19dc83698f3232",
        "cfd6762a5ce0c7ef16622d2fdf1c004080f617f6dbbb84ffb58b918232b1c400",
    ),
    (
        "ft.m05.c01",
        "Why Preference Optimization? Scope and Alignment Objectives",
        "ft.m05",
        "fc1ddaebbece7d96fd6f10897e08de7e6b8d7ec38890b68971eb76dc435f554f",
        "8001151ccb018d4b0a80e19e371f97c8b2b8294d00c2f90d2d106ba07ccd882c",
        "ecc52cb5698460311d226fde08aa34e043958d335a3076e18a136dd5e173d4d6",
    ),
    (
        "ft.m05.c02",
        "Preference Datasets: Prompts, Chosen/Rejected and Pair Quality",
        "ft.m05",
        "72cc67ac986b9afe031e6e5c20b92f972c1ee3d29308539ae9d3a30e8f5fb91f",
        "860540e25874ac928bd29129906fb735e48755b907c630cb145da99b72a7eb85",
        "9697dd302f8e5c7f4382f4baa4775b8085e93353030db07a4080bfd8e42a59ae",
    ),
    (
        "ft.m05.c03",
        "DPO: Objective Intuition, Reference Policy and Trainer Workflow",
        "ft.m05",
        "573144320bb11833ae91c0d7c36364220800115681b0735b3ff13f48d2fa47ab",
        "8762a23845928c8ab626dd8cba30d973bb76185cee0ad86f6b64e7c115886253",
        "41c42b28ea5c9f9099c1dd0dae9cdcb8d8fc29d7477b168cccf96c81da5b09cb",
    ),
    (
        "ft.m05.c04",
        "RLHF, Reward Models and PPO: A Comparison to DPO",
        "ft.m05",
        "15fa4858c4c223475ad241f75fe9270a891665961fd063df6c155a935e876b5b",
        "88cdf8aed3b9bf640ce45f0ce6f64cb97ed0445cca42ccc1a30b94f4c3b4096b",
        "a9e9325c3498afbff6f5a81d35813984982d8e79e20dbbfe21d11d7500b7a16b",
    ),
    (
        "ft.m05.c05",
        "Alignment Evaluation: Helpfulness, Safety, Robustness and Trade-offs",
        "ft.m05",
        "e2786c3e1f5d33ffc0e420df40eb8f50e26dd6966cf8ab7722d7a730991654cf",
        "c7a34bc93751e60cbe5d2aeab3291bdd2b9c31e3705341c006674e9743cbe5ff",
        "4f69218329df81b446521557ceaa975a98c856b9a9670a6333897f3f23902e56",
    ),
    (
        "ft.m06.c01",
        "Adapter Artifacts: Save, Load, Merge and Compatibility",
        "ft.m06",
        "2da1fcae6f319092c73e0740573d0e2d4c2821a33a5ab2db59d64dde3c73ed9d",
        "be6de0bbba12a971eaceb1ce339e400cd13df66688fe51aa1bd04fe0431b47af",
        "a6f86136cd07fc6748554aec29ebf296073c43880c04e9f79e634172759cbd35",
    ),
    (
        "ft.m06.c02",
        "Serving Tuned Models: Latency, Throughput, Cost and Quality",
        "ft.m06",
        "133275e248ac6736b4456e626cf048d3ee298fdeea9fccfc908644efe2ee13c3",
        "be1d1be552956ccdf742bef9de8ce1674f1da1b4502bb4c216d69fd8a7193976",
        "d36d6e7b111652274ef4a27aab19056ada766f4ab6aabc733554903c0ad83d3c",
    ),
    (
        "ft.m06.c03",
        "Small Language Models: Specialization and Operating Trade-offs",
        "ft.m06",
        "34d8e9a3609029eac1301461283e7ab26730c23ac6a7c101ab119bf8fb90619b",
        "3064b29edbf290189fb5834ee0de39b58b770be02bc3086e76856fad7337f766",
        "762b75ed36744bf42498810f81576674334e0eeed05a580ab441158e395b65ea",
    ),
    (
        "ft.m06.c04",
        "Model Registry, Dataset Lineage, Permissions and Rollback",
        "ft.m06",
        "8c9a4940ed9798d42675a750caa03b9120c0f54da84867264b1e4ff53ce40bf7",
        "b54afaf544fba5ae0d1724608cb17ca5eb4a26984122052312d5c112e5366895",
        "ac5ca36409897f213e250ec6ca3a3f2edcbf579f62e0e8b4997adc8e40987057",
    ),
    (
        "ft.m06.c05",
        "Extension: Embedding-Model Fine-Tuning and Retrieval Quality",
        "ft.m06",
        "b4d658cf57e523a6e66fa9442361c13c5cf5ed083b21a34f0fd3f67748689c4d",
        "bdd81e239854ae2218a639aba9cf86c3ab392fc1899f0dda0218f513e98219a9",
        "44c3c0c8b223bd5c26dfc42ec01feaf9afc8555905c66418affc5f7c9cf3296e",
    ),
    (
        "ft.m06.c06",
        "Extension: Multimodal Fine-Tuning and Data/Compute Boundaries",
        "ft.m06",
        "225a8d64d5de89f4cb2f2147f272d8397dc5cad0b2ad28bad25e3f2358d4b6e1",
        "46dac52c445b629524f42abbad71a2520a280416511316db8bead2d10233841a",
        "f06b62686845a784f9099e569e1a94e11c6b1fe9891e563f5010bd56a15ea635",
    ),
)


def _lab_fingerprint(lab: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(p for p in lab.rglob("*") if p.is_file()):
        digest.update(path.relative_to(lab).as_posix().encode())
        digest.update(b"\0")
        digest.update(path.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def test_published_fine_tuning_sections_are_ready_and_the_manifest_validates() -> None:
    root = fundamentals_content_dir() / "fine-tuning"
    manifest = FundamentalsManifest.model_validate_json(
        (root / "manifest.json").read_text(encoding="utf-8")
    )

    assert manifest.goal_id == "fine-tuning"
    assert manifest.canonical_source == "chapters"
    assert len(manifest.sections) == 30

    for order, (chapter_id, title, module, chapter_sha, guide_sha, lab_sha) in enumerate(
        _CHAPTERS, start=1
    ):
        record = manifest.sections[order - 1]
        assert record.id == chapter_id
        assert record.title == title
        assert record.order == order
        assert record.module == module
        assert record.checkpoint_id == module

        section = root / "sections" / chapter_id
        report = assess_section(section)
        assert report.ready is True
        assert report.missing == []

        meta = FundamentalsSectionMeta.model_validate_json(
            (section / "meta.json").read_text(encoding="utf-8")
        )
        assert meta.id == chapter_id
        assert meta.title == title
        assert meta.order == order
        assert meta.module == module
        assert meta.checkpoint_id == module
        assert meta.source_chapter == f"chapters/{chapter_id}.md"
        assert meta.lab_path == "lab/"
        assert meta.study_guide_path == "study-guide.md"
        assert meta.study_session_count == 3
        assert hashlib.sha256((section / "chapter.md").read_bytes()).hexdigest() == chapter_sha
        assert hashlib.sha256((section / "study-guide.md").read_bytes()).hexdigest() == guide_sha
        assert _lab_fingerprint(section / "lab") == lab_sha

    english = load_fundamentals("fine-tuning", "en")
    assert english is not None
    assert english.locale == "en"
    assert len(english.sections) == 30
    assert english.sections[0].id == "ft.m01.c01"
    assert english.body_markdown.startswith(
        "# Model Training Stages: Pretraining, SFT and Preference Optimization\n"
    )
