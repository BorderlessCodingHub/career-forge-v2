"""The export as a page to read. The JSON beside it is complete (LABS01-251)."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from career_forge.services.forge_locale import is_portuguese

_EN = {
    "title": "Your Career Forge data", "made": "Copy made on", "note":
    "career-forge.json, in the same archive, has every field.",
    "profile": "Profile", "name": "Name", "email": "Email", "phone": "Phone",
    "goal": "Goal", "motivation": "Motivation", "strengths": "Strengths", "gaps": "To develop",
    "cv": "Kept from your résumé", "roadmaps": "Roadmaps", "earlier": "Earlier history",
    "assessments": "Assessments", "passed": "approved", "failed": "below the cutoff",
    "answer": "Your answer", "evidence": "Evidence", "conversations": "Conversations",
    "user": "You", "none": "Nothing here.",
    "aprovado": "approved", "recomendado": "recommended", "em_estudo": "in study",
    "revisar": "to review", "bloqueado": "locked",
}
_PT = {
    "title": "Seus dados no Career Forge", "made": "Cópia feita em", "note":
    "O arquivo career-forge.json, no mesmo pacote, tem todos os campos.",
    "profile": "Perfil", "name": "Nome", "email": "E-mail", "phone": "Telefone",
    "goal": "Objetivo", "motivation": "Motivação", "strengths": "Pontos fortes",
    "gaps": "A desenvolver", "cv": "Mantido do seu currículo", "roadmaps": "Trilhas",
    "earlier": "Histórico anterior", "assessments": "Avaliações", "passed": "aprovada",
    "failed": "abaixo do corte", "answer": "Sua resposta", "evidence": "Evidências",
    "conversations": "Conversas", "user": "Você", "none": "Nada por aqui.",
    "aprovado": "aprovado", "recomendado": "recomendado", "em_estudo": "em estudo",
    "revisar": "a revisar", "bloqueado": "bloqueado",
}


def _quote(text: str) -> str:
    """Her text as written. A quote keeps it from changing the page around it."""
    return "\n".join(f"> {line}" for line in str(text).splitlines())


def _profile(data: dict[str, Any], t: dict[str, str]) -> Iterator[str]:
    record = data["diagnosis"] or {}
    intake, diagnosis = record.get("intake") or {}, record.get("diagnosis") or {}
    signals = intake.get("cv_signals") or {}
    lines = [
        ("name", data["name"]), ("email", data["email"]), ("phone", data["phone"]),
        ("goal", intake.get("goal_id")), ("motivation", intake.get("motivation")),
        ("strengths", "; ".join(diagnosis.get("strengths") or [])),
        ("gaps", "; ".join(diagnosis.get("gaps") or [])),
        ("cv", ", ".join([*(signals.get("skills") or []), *(signals.get("roles") or [])])),
    ]
    yield "\n".join(f"- {t[label]}: {value}" for label, value in lines if value)


def _roadmaps(items: list[dict[str, Any]], t: dict[str, str]) -> Iterator[str]:
    for item in items:
        yield f"### {item['title'] or t['earlier']}"
        yield "\n".join(
            f"- {node['title']}: {t.get(node['status'], node['status'])}, {node['mastery_score']}"
            for node in item["nodes"]
        )


def _assessments(items: list[dict[str, Any]], t: dict[str, str]) -> Iterator[str]:
    for item in items:
        result = t["passed" if item["passed"] else "failed"]
        yield f"### {item['node_id']}: {item['score']} ({result}), {item['created_at'][:10]}"
        yield _quote(item["feedback"] or "")
        prompts = {entry["id"]: entry["prompt"] for entry in item["questions"] or []}
        for answer in item["answers"] or []:
            yield str(prompts.get(answer.get("question_id"), ""))
            yield f"{t['answer']}:\n\n{_quote(answer.get('answer') or '')}"


def _evidence(items: list[dict[str, Any]], _t: dict[str, str]) -> Iterator[str]:
    for item in items:
        yield f"### {item['title'] or item['node_id']}, {item['updated_at'][:10]}"
        yield _quote(item["body"])


def _conversations(items: list[dict[str, Any]], t: dict[str, str]) -> Iterator[str]:
    for item in items:
        about = item["node_title"] or item["roadmap_title"] or t["earlier"]
        yield f"### {item['assistant'].capitalize()}: {about}"
        for message in item["messages"]:
            who = t["user"] if message["role"] == "user" else item["assistant"].capitalize()
            yield f"{who}:\n\n{_quote(message['content'])}"


_SECTIONS = {
    "profile": _profile, "roadmaps": _roadmaps, "assessments": _assessments,
    "evidence": _evidence, "conversations": _conversations,
}


def readable_copy(data: dict[str, Any], locale: str | None) -> str:
    t = _PT if is_portuguese(locale) else _EN
    parts = [f"# {t['title']}", f"{t['made']} {data['exported_at'][:10]}. {t['note']}"]
    for name, write in _SECTIONS.items():
        body = [part for part in write(data[name], t) if part]
        parts += [f"## {t[name]}", *(body or [t["none"]])]
    return "\n\n".join(parts) + "\n"
