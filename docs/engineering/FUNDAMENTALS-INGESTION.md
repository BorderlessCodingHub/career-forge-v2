# Fundamentals ingestion

LABS01-224. A **section** is one chapter. Publish tickets copy that chapter into the layout below and leave the prose unchanged. [ADR-010](../decisions/ADR-010-fundamentals.md) still holds: one reading per Goal. `GET /fundamentals/{goal_id}/guide` serves published `sections/{id}/chapter.md` bodies from `manifest.json` when present (LABS01-230). Locale editions (`en.md`, `pt-BR.md`) remain the fallback when a Goal has no usable published sections.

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
| `sections` | Ordered rows: `id`, `title`, `order` (from 1), `module`, `checkpoint_id`. Each published goal lists 30 sections |

`data/fundamentals/{goal_id}/sections/{id}/meta.json` adds:

| Field | Value |
|-------|--------|
| `source_chapter` | `chapters/{id}.md` |
| `lab_path` | `lab/` or `lab.zip` |
| `study_guide_path` | `study-guide.md` |
| `study_session_count` | optional positive integer. Taken from chapter frontmatter `study_session_count`, then `reading_sessions`, then `pedagogical_sessions`. Absence is allowed |

`id`, `title`, and `module` are copied from the chapter frontmatter. `study_session_count` uses the first of those three keys that holds a positive integer. Markdown bodies are not metadata fields.

Schema: `FundamentalsManifest` and `FundamentalsSectionMeta` in `career_forge.schemas.fundamentals_ingestion`.

## Section ready

`assess_section(section_dir)` in `career_forge.services.fundamentals_ingestion` returns `ready: true` when every condition below holds. Otherwise `ready` is false and `missing` lists the absent parts, in this order: `chapter`, `lab`, `study_guide`, `checkpoint`, `canonical_source`.

| Token | Set when |
|-------|----------|
| `chapter` | `chapter.md` is missing or blank |
| `lab` | `lab/` contains no file, and `lab.zip` is missing or empty |
| `study_guide` | `study-guide.md` is missing or blank |
| `checkpoint` | `checkpoint_id` is missing or invalid. Also set with `canonical_source` when `meta.json` is missing, unreadable, not an object, or fails the schema on some other field |
| `canonical_source` | `source_chapter` is not a markdown file directly under `chapters/`. Also set with `checkpoint` in those meta.json cases |

A section is ready when that call returns `ready: true`. The call reads `meta.json` as `FundamentalsSectionMeta` and does not raise `ValidationError` to the caller. A manifest is valid when `FundamentalsManifest` accepts it. An empty `sections` list is still valid for a goal that has not been published. `rag-engineer`, `agent-engineer`, `llm-evals`, and `fine-tuning` each list 30 sections.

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

Each goal manifest lists its 30 sections, and `canonical_source` is `chapters`. The guide API prefers those chapter bodies; locale files remain the fallback when sections are missing.

## Publishing a section

1. Copy `chapters/{id}.md` to `sections/{id}/chapter.md`, the matching study guide to `study-guide.md`, and the lab to `lab/` or `lab.zip`. Leave the bytes unchanged.
2. Write `meta.json` with the fields above. `source_chapter` is `chapters/{id}.md`. `checkpoint_id` is the module id.
3. Append that section's row to `manifest.json` in chapter order.
4. Done when `FundamentalsManifest` accepts the manifest and `assess_section` returns `ready: true` for the section.

Locale editions stay on disk as the fallback when a Goal has no published sections (or an incomplete section tree).

## Go-live checklist

LABS01-229. `apps/backend/tests/test_fundamentals_parity_audit.py` is the check. It passes when `rag-engineer`, `llm-evals`, `agent-engineer`, and `fine-tuning` each have:

- a manifest `FundamentalsManifest` accepts, with `canonical_source` set to `chapters`
- 30 sections in order 1–30, and none of them is `VOLUME-CONSOLIDATED`
- `assess_section` returning `ready: true` for every section
- a non-empty `chapter.md`, a non-empty `study-guide.md`, and a lab on disk
- `source_chapter` set to `chapters/{id}.md`, unique across the four goals

Volume roots are optional. `CAREER_FORGE_VOLUME_ROOTS` is a colon-separated list of directories (a volume root or a parent, up to two levels). When that variable is unset, the audit looks in `<repo>/volumes` and then `~/Downloads`. When a volume is on disk, the 30 section ids are exactly the files in that volume's `chapters/` directory, published `chapter.md` bytes match `chapters/{id}.md`, and study-guide bytes match only when that volume ships `study-guides/{id}.md`. When no volume is on disk, the 30 ids still have to match the goal pattern (`rag.mNN.cNN`, `eval.mNN.cNN`, `agent.mNN.cNN`, or `ft.mNN.cNN`) and every section still has to be ready. Agent Engineering does not ship `study-guides/`; a non-empty `study-guide.md` is the ready contract there.
