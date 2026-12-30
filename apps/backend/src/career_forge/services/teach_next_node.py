"""Fixed skill for the Next Node or the open Node she chose (ADR-011).

Career Forge fills this template. It does not call a model and it does not
write the lesson. The Coding agent does that, in a directory she names.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import ForbiddenError, NotFoundError
from career_forge.output_locale import forge_output_locale
from career_forge.schemas.common import SkillStatus
from career_forge.schemas.roadmap import RoadmapNode, RoadmapResponse
from career_forge.services.agent_roadmap import read_active_roadmap
from career_forge.services.continuity import SpineNode
from career_forge.services.open_assessments import require_assistance
from career_forge.services.roadmap import learner_roadmap
from career_forge.services.roadmap.progression import next_node


def teach_next_node(
    session: Session, external_id: str, client_name: str, node_id: str | None = None,
) -> dict[str, str]:
    """The skill for the Next Node, or for the open Node she chose.

    Her choice leaves the recommendation alone. A locked Node is refused. A Node
    with no Tasks is taught from its outcomes. No lesson during an official attempt.
    """
    roadmap = read_active_roadmap(session, external_id)
    require_assistance(session, learner_roadmap(session, external_id), who="Lessons")
    node = roadmap.find(node_id) if node_id else _next(roadmap)
    if node is None:
        raise NotFoundError(f"Node {node_id} not found" if node_id else "No Next Node")
    if node.status == SkillStatus.BLOQUEADO:
        raise ForbiddenError("A locked Node is refused", code="locked_node")
    skill = _render(
        node,
        _tasks(node) or _tasks_from_outcomes(node),
        client_name.strip() or "unknown",
        _lesson_language(session, external_id),
    )
    return {"skill": skill}


def _next(roadmap: RoadmapResponse) -> RoadmapNode | None:
    ordered = sorted(roadmap.nodes, key=lambda node: node.sort_order)
    found = next_node(
        [SpineNode(node.node_id, node.title, node.status.value) for node in ordered],
    )
    return roadmap.find(found.node_id) if found else None


def _lesson_language(session: Session, external_id: str) -> str:
    user = get_by_external_id(session, external_id)
    stored = user.ui_locale if user is not None else None
    if forge_output_locale(stored) == "pt-BR":
        return "Brazilian Portuguese (português do Brasil)"
    return "English"


def _tasks(node: RoadmapNode) -> list[dict[str, str]]:
    tasks: list[dict[str, str]] = []
    for item in node.tasks:
        title = str(item.get("title") or "").strip()
        outcome = str(item.get("outcome") or "").strip()
        if not title and not outcome:
            continue
        tasks.append(
            {
                "title": title,
                "outcome": outcome,
                "evidence": str(item.get("evidence_prompt") or "").strip(),
            },
        )
    return tasks


def _tasks_from_outcomes(node: RoadmapNode) -> list[dict[str, str]]:
    aims = [item.strip() for item in node.outcomes if item.strip()] or [node.title]
    evidence = "A small piece of work that shows it, and its result"
    return [{"title": aim, "outcome": "", "evidence": evidence} for aim in aims]


def _filename(node_id: str) -> str:
    cleaned = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in node_id).strip("-")
    return f"{cleaned or 'next-node'}.md"


def _render(node: RoadmapNode, tasks: list[dict[str, str]], client_name: str, language: str) -> str:
    filename = _filename(node.node_id)
    return "\n".join(
        [
            _intro(node, filename, language, client_name),
            _task_section(tasks),
            _reference_section(node),
            _how_to_teach(node.node_id, filename),
            _clients(),
        ],
    )


def _intro(node: RoadmapNode, filename: str, language: str, client_name: str) -> str:
    prerequisites = [item.strip() for item in node.prerequisites if item.strip()]
    assumed = ", ".join(prerequisites) if prerequisites else "None."
    return "\n".join(
        [
            "# teach_next_node",
            "",
            "The learner asked to be taught this Node. Follow this skill.",
            "Career Forge does not write the lesson. You write one markdown lesson.",
            "",
            f"Node id: {node.node_id}",
            f"Title: {node.title}",
            f"Lesson file: {filename}",
            f"Write the lesson she reads in {language}.",
            f"This credential is named {client_name}.",
            f"Prerequisites, already behind her: {assumed}",
            "Do not reteach those prerequisite Nodes.",
            "",
        ],
    )


def _task_section(tasks: list[dict[str, str]]) -> str:
    lines = ["## Tasks", ""]
    for index, task in enumerate(tasks, start=1):
        lines.append(f"{index}. {task['title'] or task['outcome']}")
        if task["outcome"]:
            lines.append(f"   Outcome: {task['outcome']}")
        if task["evidence"]:
            lines.append(f"   Evidence: {task['evidence']}")
    lines.append("")
    return "\n".join(lines)


def _reference_section(node: RoadmapNode) -> str:
    lines = ["## References", ""]
    wrote = False
    for item in node.references:
        title = str(item.get("title") or "").strip()
        url = str(item.get("url") or "").strip()
        if not title and not url:
            continue
        wrote = True
        lines.append(f"- {title} {url}".rstrip())
    if not wrote:
        lines.append("None.")
    lines.append("")
    return "\n".join(lines)


def _how_to_teach(node_id: str, filename: str) -> str:
    return "\n".join(
        [
            "## How to teach",
            "",
            "Ask her once in this conversation which directory holds the lesson.",
            "Write nothing before she answers.",
            f"The lesson file is {filename}.",
            f"Its first line is `Node id: {node_id}`.",
            "When that file is already there, continue it.",
            "When the Node is a different one, ask before you write a new file, and leave the earlier file where it is.",
            "Read each Reference URL before you write a claim. Use your client's fetch tool.",
            "Do not search for other sources.",
            "Every claim cites a Reference you read.",
            "Name a Reference you could not read, and leave that part out.",
            "The lesson is one file. One section per Task, in the order above.",
            "Each section teaches that Task's outcome, then she produces the evidence, and you correct that work in this same lesson.",
            "Do not mark a Task or a Reference done.",
            "Do not change Node status. Do not run Validate mastery.",
            "Do not write an HTML lesson.",
            "",
        ],
    )


def _clients() -> str:
    return "\n".join(
        [
            "## Clients",
            "",
            "Follow the section whose name matches this credential.",
            "When the name is not one of these four, follow the section for the client you are.",
            "",
            "### Cursor",
            "",
            "Edit the markdown file. She reads it in Markdown preview.",
            "Put diagrams in a mermaid fence in that file.",
            "On Cursor 3.1 or later, a canvas may show the same lesson beside the chat.",
            "The file stays the copy she keeps.",
            "The terminal runs the Task's commands.",
            "Use the browser only when the Task is itself a running page.",
            "",
            "### Claude Code",
            "",
            "Write the file with Write, then revise it with Edit.",
            "Read each Reference with WebFetch.",
            "AskUserQuestion is the practice check, one question at a time.",
            "Bash runs a command.",
            "A mermaid fence stays source in the terminal.",
            "Do not publish an Artifact.",
            "",
            "### Codex",
            "",
            "Write the file with apply_patch.",
            "Read each Reference with live web search. Cached search does not open the page.",
            "The shell runs the practice.",
            "Mermaid in the reply is drawn when the terminal can draw it.",
            "The file stays the copy she keeps.",
            "",
            "### OpenCode",
            "",
            "Create the file with write, then revise it with edit.",
            "Read each Reference with webfetch.",
            "question is the practice check. The shell checks her work.",
            "A mermaid fence is drawn in the chat.",
            "",
        ],
    )
