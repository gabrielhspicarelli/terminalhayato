from fastapi import APIRouter, HTTPException

from app.history.service import get_history

router = APIRouter(prefix="/history", tags=["history"])

_VALID_PERIODS = {"1D", "1M", "3M", "1A"}


@router.get("/{ticker}")
async def history(ticker: str, period: str = "1M"):
    if period not in _VALID_PERIODS:
        raise HTTPException(status_code=400, detail=f"período inválido: {period}")
    result = await get_history(ticker.upper(), period)
    if result is None:
        raise HTTPException(status_code=404, detail=f"dados não encontrados para {ticker}")
    return result
