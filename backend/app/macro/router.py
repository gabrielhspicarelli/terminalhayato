from __future__ import annotations
from fastapi import APIRouter

from app.macro.service import get_rates

router = APIRouter(prefix="/macro", tags=["macro"])


@router.get("/rates")
async def rates() -> dict:
    return await get_rates()
