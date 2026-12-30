"""Point out what looks like a secret or personal data, and hide it (LABS01-251).

A best effort, not a guarantee: it knows common shapes only. It runs before
evidence goes to a model or into a shared copy. She can choose to reveal it.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass

from career_forge.schemas.study import SensitiveFinding, SensitiveKind

HIDDEN = "•••••"

# Bounded repetitions: this reads up to 20,000 characters she controls.
_KNOWN_KEYS = re.compile(
    r"""\b(?:
        [spr]k[-_](?=[\w-]{0,200}\d)[\w-]{16,200}
      | gh[pousr]_\w{20,255} | github_pat_\w{20,255} | glpat-[\w-]{16,200}
      | xox[abeprs]-[\w-]{10,255} | (?:AKIA|ASIA)[A-Z0-9]{16} | AIza[\w-]{30,60}
      | cfag_[\w-]{16,200} | cfvisit_[\w-]{16,200} | (?<=/resume/)[\w-]{24,200}
      | whsec_[\w+/=-]{16,200} | hf_\w{20,100} | npm_\w{30,100} | lsv2_\w{20,200}
      | eyJ[\w-]{8,2000}\.[\w-]{8,4000}\.[\w-]{0,1000}
    )""",
    re.VERBOSE,
)
_PRIVATE_KEY = re.compile(
    r"-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----.*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|\Z)",
    re.DOTALL,
)
_URL_PASSWORD = re.compile(r"://[^\s/:@]{0,200}:([^\s/@]{1,200})@")
_AUTHORIZATION = re.compile(
    r"""\bBearer\s+(?=\S{0,200}\d)([\w.~+/=-]{8,4000})
      | \bAuthorization["']?\s{0,5}[:=]\s{0,5}["']?Basic\s+([\w+/=-]{4,4000})""",
    re.IGNORECASE | re.VERBOSE,
)
# SECRET_KEY, JWT_SECRET_KEY and DB_PASS too. The value is quoted or goes up to a space.
_ASSIGNED = re.compile(
    r"""(password|passwd|pwd|(?<=_)pass|senha|secret|api[_-]?key|access[_-]?key|private[_-]?key|token)
        (?:[_-](?:key|base|token|value|access)){0,3}
        ["']?\s{0,5}[:=]\s{0,5}
        (?:"([^"\n]{6,4000})"|'([^'\n]{6,4000})'|([^\s"'{}]{6,4000}))""",
    re.IGNORECASE | re.VERBOSE,
)
# Code that reads a value from somewhere else, a placeholder, or a type.
_NOT_A_VALUE = re.compile(
    r"""(?:os\.environ|os\.getenv|process\.env|settings\.)\S*
      | [A-Za-z_][\w.]*[(\[](?:.*[)\]])?[,;:]?
      | \$(?:[A-Za-z_]+[,;]?|[({].*) | <[^>]*>?
      | (?:string|boolean|number|undefined|optional|required|secretstr)\b\W?""",
    re.IGNORECASE | re.VERBOSE,
)
_EMAIL = re.compile(r"[\w.+-]{1,64}@(?:[\w-]{1,63}\.){1,5}[A-Za-z]{2,24}\b")
_DOCUMENT = re.compile(
    r"""\b(?:
        \d{3}\.\d{3}\.\d{3}-\d{2}
      | \d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}
      | \d{2}\.\d{3}\.\d{3}-[\dXx]
      | \d{3}-\d{2}-\d{4}
    )\b""",
    re.VERBOSE,
)
_BARE_CPF = re.compile(r"\bcpf\W{0,3}(\d{11})\b", re.IGNORECASE)
_CARD = re.compile(r"(?<![\w.])[3-6](?:[ -]?\d){14,15}(?![\w.]?\d)")
_PHONE = re.compile(
    r"""\(\d{2}\)\s?9?\d{4}[-\s]?\d{4}(?!\d)
      | \b\d{2}\s?9\d{4}-\d{4}\b
      | (?<![\w.])[1-9]{2}9\d{8}(?![\w.]?\d)
      | (?<![\w.])\+\d{1,3}(?:[\s-]?\(?\d{2,5}\)?){3,5}(?!\d)""",
    re.VERBOSE,
)

_Span = tuple[int, int]


def _whole(pattern: re.Pattern[str]) -> Callable[[str], Iterator[_Span]]:
    return lambda text: (found.span() for found in pattern.finditer(text))


def _groups(pattern: re.Pattern[str]) -> Callable[[str], Iterator[_Span]]:
    """The part of each match that some group caught."""
    return lambda text: (
        found.span(index)
        for found in pattern.finditer(text)
        for index, value in enumerate(found.groups(), start=1)
        if value is not None
    )


def _assigned(text: str) -> Iterator[_Span]:
    for found in _ASSIGNED.finditer(text):
        index = next(number for number in (2, 3, 4) if found[number] is not None)
        value = found[index]
        if _NOT_A_VALUE.fullmatch(value):
            continue
        # "token: palavra" is everyday language in this subject.
        if found[1].lower() == "token" and not any(char.isdigit() for char in value):
            continue
        yield found.span(index)


def _cards(text: str) -> Iterator[_Span]:
    for found in _CARD.finditer(text):
        digits = [int(char) for char in found.group() if char.isdigit()]
        doubled = (sum(divmod(2 * digit, 10)) for digit in digits[-2::-2])
        if (sum(digits[-1::-2]) + sum(doubled)) % 10 == 0:
            yield found.span()


_DETECTORS: list[tuple[SensitiveKind, Callable[[str], Iterator[_Span]]]] = [
    ("secret", _whole(_PRIVATE_KEY)),
    ("secret", _whole(_KNOWN_KEYS)),
    ("secret", _groups(_URL_PASSWORD)),
    ("secret", _groups(_AUTHORIZATION)),
    ("secret", _assigned),
    ("email", _whole(_EMAIL)),
    ("document", _whole(_DOCUMENT)),
    ("document", _groups(_BARE_CPF)),
    ("card", _cards),
    ("phone", _whole(_PHONE)),
]


@dataclass(frozen=True)
class _Found:
    start: int
    end: int
    kind: SensitiveKind


def _find(text: str, *, credentials_only: bool = False) -> list[_Found]:
    """In reading order, without overlaps. The earlier detector wins a tie."""
    every = [
        _Found(start, end, kind) for kind, detect in _DETECTORS
        if not credentials_only or kind == "secret"
        for start, end in detect(text)
    ]
    kept: list[_Found] = []
    for item in sorted(every, key=lambda found: (found.start, -found.end)):
        if kept and item.start < kept[-1].end:
            if item.end > kept[-1].end:
                kept[-1] = _Found(kept[-1].start, item.end, kept[-1].kind)
            continue
        kept.append(item)
    return kept


def find_sensitive(*texts: str) -> list[SensitiveFinding]:
    return [
        SensitiveFinding(kind=item.kind, text=text[item.start : item.end])
        for text in texts
        for item in _find(text)
    ]


def hide_sensitive(text: str, *, credentials_only: bool = False) -> str:
    parts: list[str] = []
    at = 0
    for item in _find(text, credentials_only=credentials_only):
        parts += [text[at : item.start], HIDDEN]
        at = item.end
    return "".join([*parts, text[at:]])
