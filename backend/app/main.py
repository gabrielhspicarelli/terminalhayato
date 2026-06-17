from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

import asyncio
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.watchlist.router import router as watchlist_router
from app.market_data.router import router as market_router, market_broadcast_loop
from app.history.router import router as history_router
from app.macro.router import router as macro_router
from app.news.router import router as news_router


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    task = asyncio.create_task(market_broadcast_loop())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(title="Terminal Hayato API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(watchlist_router)
app.include_router(market_router)
app.include_router(history_router)
app.include_router(macro_router)
app.include_router(news_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
