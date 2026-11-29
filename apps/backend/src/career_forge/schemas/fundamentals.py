"""Fundamentals — one published reading per Goal (ADR-010)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

FundamentalsLocale = Literal["en", "pt-BR"]


class FundamentalsGuideSection(BaseModel):
    """One published chapter in the guide, in reading order."""

    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    order: int = Field(ge=1)
    body_markdown: str = Field(min_length=1)
    lab_available: bool = False


class FundamentalsGuide(BaseModel):
    """The edition a learner reads for one Goal."""

    goal_id: str
    locale: FundamentalsLocale
    body_markdown: str = Field(min_length=1)
    sections: list[FundamentalsGuideSection] = Field(default_factory=list)


class PublishedGoal(BaseModel):
    """One Goal that has an edition a learner can open."""

    goal_id: str


class FundamentalsCatalog(BaseModel):
    """Published Goals in catalog order. A Goal with no edition is absent."""

    goals: list[PublishedGoal]
