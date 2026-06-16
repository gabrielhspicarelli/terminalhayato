from __future__ import annotations
import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from .service import fetch_all_prices, fetch_macro_prices

router = APIRouter(tags=["market_data"])


class ConnectionManager:
    def __init__(self) -> None:
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict) -> None:
        dead: list[WebSocket] = []
        for ws in self.active:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active.remove(ws)


manager = ConnectionManager()


@router.websocket("/ws/market")
async def websocket_endpoint(ws: WebSocket) -> None:
    await manager.connect(ws)
    tickers = await fetch_all_prices()
    macro = await fetch_macro_prices()
    await ws.send_json({
        "tickers": tickers,
        "macro": macro,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)


async def market_broadcast_loop() -> None:
    while True:
        await asyncio.sleep(15)
        tickers = await fetch_all_prices()
        macro = await fetch_macro_prices()
        await manager.broadcast({
            "tickers": tickers,
            "macro": macro,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
