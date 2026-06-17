from __future__ import annotations
from typing import Optional

from fastapi import APIRouter

from app.news.service import get_news

router = APIRouter(prefix="/news", tags=["news"])


@router.get("")
async def news(q: Optional[str] = None, ticker: Optional[str] = None) -> dict:
    return await get_news(q, ticker)
