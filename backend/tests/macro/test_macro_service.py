from __future__ import annotations
from unittest.mock import AsyncMock, patch

import pytest

import app.macro.service as macro_service


def _reset_cache():
    macro_service._cache = None
    macro_service._cache_at = None


@pytest.mark.asyncio
async def test_get_rates_success():
    _reset_cache()
    with patch("app.macro.service._fetch_series", new=AsyncMock(side_effect=[10.5, 10.4, 4.23])):
        rates = await macro_service.get_rates()
    assert rates["selic"] == 10.5
    assert rates["cdi"] == 10.4
    assert rates["ipca_12m"] == 4.23
    assert "updated_at" in rates


@pytest.mark.asyncio
async def test_get_rates_uses_cache():
    _reset_cache()
    mock = AsyncMock(side_effect=[10.5, 10.4, 4.23])
    with patch("app.macro.service._fetch_series", new=mock):
        await macro_service.get_rates()
        await macro_service.get_rates()  # segunda chamada deve usar cache
    assert mock.call_count == 3  # 3 séries buscadas só na primeira chamada


@pytest.mark.asyncio
async def test_get_rates_source_down_returns_nulls():
    _reset_cache()
    with patch("app.macro.service._fetch_series", new=AsyncMock(return_value=None)):
        rates = await macro_service.get_rates()
    assert rates["selic"] is None
    assert rates["cdi"] is None
    assert rates["ipca_12m"] is None
