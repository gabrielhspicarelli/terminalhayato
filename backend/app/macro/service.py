from __future__ import annotations
import logging
from datetime import datetime, timezone, timedelta

import httpx

_logger = logging.getLogger(__name__)

_SGS_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados/ultimos/1?formato=json"

# Códigos das séries no SGS (Sistema Gerenciador de Séries Temporais) do BCB.
# CDI usa a série 4389 (anualizada base 252, % a.a.) — a série diária seria
# enganosa ao lado da Selic anual.
_SERIES: dict[str, int] = {
    "selic": 432,       # Meta Selic definida pelo Copom (% a.a.)
    "cdi": 4389,        # CDI anualizado (% a.a.)
    "ipca_12m": 13522,  # IPCA acumulado em 12 meses (%)
}

_CACHE_TTL = timedelta(hours=24)
_cache: dict | None = None
_cache_at: datetime | None = None


async def _fetch_series(code: int) -> float | None:
    url = _SGS_URL.format(code=code)
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()
        return float(data[0]["valor"])
    except Exception:
        _logger.warning("BCB fetch falhou para série %s", code, exc_info=True)
        return None


async def get_rates() -> dict:
    global _cache, _cache_at
    now = datetime.now(timezone.utc)
    if _cache is not None and _cache_at is not None and now - _cache_at < _CACHE_TTL:
        return _cache

    rates: dict = {}
    for key, code in _SERIES.items():
        rates[key] = await _fetch_series(code)
    rates["updated_at"] = now.isoformat()

    # Só cacheia se ao menos uma série veio — evita "prender" uma falha por 24h.
    if any(rates[k] is not None for k in _SERIES):
        _cache = rates
        _cache_at = now
    return rates
