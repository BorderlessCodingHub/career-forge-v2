# Fundamentals ingestion

LABS01-224. A **section** is one chapter. Publish tickets copy that chapter into the layout below and leave the prose unchanged. [ADR-010](../decisions/ADR-010-fundamentals.md) still holds: one reading per Goal. `GET /fundamentals/{goal_id}/guide` serves the locale edition (`en.md`, `pt-BR.md`).

## Blueprint

Every section has four parts.

| Part | Path in the section directory | Volume source |
|------|-------------------------------|---------------|
| Chapter | `chapter.md` | `chapters/{id}.md` |
| Lab | `lab/` with at least one file, or a non-empty `lab.zip` | `labs/{id}/` or `lab-archives/{id}.zip` |
| Study guide | `study-guide.md` | `study-guides/{id}.md` |
| Checkpoint | `checkpoint_id` in `meta.json` | the module id in that volume's `MODULE-CHECKPOINTS.md` |

Chapter, lab, and study guide are files. The checkpoint is the module id (`rag.m01`, and the same shape on the other tracks). Checkpoint prose stays in the volume checkpoint file.

## Canonical source

`chapter.md` is the published theory. `source_chapter` is `chapters/{id}.md`. `manifest.json` sets `canonical_source` to `chapters`.

`VOLUME-CONSOLIDATED.md` stays in the volume package as an audit copy. It is not a `source_chapter`. `canonical_source` has no other value.

## Metadata

`data/fundamentals/{goal_id}/manifest.json`

| Field | Value |
|-------|--------|
| `goal_id` | `rag-engineer`, `agent-engineer`, `llm-evals`, or `fine-tuning` |
| `canonical_source` | `chapters` |
| `sections` | Ordered rows: `id`, `title`, `order` (from 1), `module`, `checkpoint_id`. Empty until that goal is published |

`data/fundamentals/{goal_id}/sections/{id}/meta.json` adds:

| Field | Value |
|-------|--------|
| `source_chapter` | `chapters/{id}.md` |
| `lab_path` | `lab/` or `lab.zip` |
| `study_guide_path` | `study-guide.md` |
| `study_session_count` | positive integer, optional |

`id`, `title`, `module`, and `study_session_count` are copied from the chapter frontmatter. Markdown bodies are not metadata fields.

Schema: `FundamentalsManifest` and `FundamentalsSectionMeta` in `career_forge.schemas.fundamentals_ingestion`.

## Section ready

`assess_section(section_dir)` in `career_forge.services.fundamentals_ingestion` returns `ready: true` when every condition below holds. Otherwise `ready` is false and `missing` lists the absent parts, in this order: `chapter`, `lab`, `study_guide`, `checkpoint`, `canonical_source`.

| Token | Set when |
|-------|----------|
| `chapter` | `chapter.md` is missing or blank |
| `lab` | `lab/` contains no file, and `lab.zip` is missing or empty |
| `study_guide` | `study-guide.md` is missing or blank |
| `checkpoint` | `meta.json` is missing, unreadable, or `checkpoint_id` is blank |
| `canonical_source` | `source_chapter` is not a markdown file directly under `chapters/` |

A section is ready when that call returns `ready: true`. The call validates `meta.json` as `FundamentalsSectionMeta`. A manifest is valid when `FundamentalsManifest` accepts it. An empty `sections` list is valid: no chapter of that goal is published yet.

## Directory layout

```
data/fundamentals/{goal_id}/
  en.md
  pt-BR.md                 # when that edition exists
  manifest.json
  sections/{chapter_id}/
    chapter.md
    study-guide.md
    lab/                   # or lab.zip beside these files
    meta.json
```

`rag-engineer/manifest.json` is the skeleton: `canonical_source` is `chapters` and `sections` is `[]`. The locale files remain the guide the API serves.

## Publishing a section

1. Copy `chapters/{id}.md` to `sections/{id}/chapter.md`, the matching study guide to `study-guide.md`, and the lab to `lab/` or `lab.zip`. Leave the bytes unchanged.
2. Write `meta.json` with the fields above. `source_chapter` is `chapters/{id}.md`. `checkpoint_id` is the module id.
3. Append that section's row to `manifest.json` in chapter order.
4. Done when `FundamentalsManifest` accepts the manifest and `assess_section` returns `ready: true` for the section.

Locale editions stay in place until a later ticket changes what the guide endpoint returns.

## Go-live checklist

LABS01-229. `apps/backend/tests/test_fundamentals_parity_audit.py` is the check. It passes when `rag-engineer`, `llm-evals`, `agent-engineer`, and `fine-tuning` each have:

- a manifest `FundamentalsManifest` accepts, with `canonical_source` set to `chapters`
- 30 sections, one per file in that volume's `chapters/` directory, and none of them is `VOLUME-CONSOLIDATED`
- `assess_section` returning `ready: true` for every section
- a non-empty `chapter.md`, a non-empty `study-guide.md`, and a lab on disk
- `source_chapter` set to `chapters/{id}.md`, unique across the four goals

When the unpacked volume is on disk, published `chapter.md` bytes match `chapters/{id}.md`. Study-guide bytes match only when that volume ships `study-guides/{id}.md`. Agent Engineering does not ship that directory; a non-empty `study-guide.md` is the ready contract there.
