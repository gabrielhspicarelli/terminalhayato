from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from app.watchlist.router import router as watchlist_router

app = FastAPI(title="Terminal Hayato API")
app.include_router(watchlist_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
