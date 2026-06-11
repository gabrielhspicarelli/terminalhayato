from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI


app = FastAPI(title="Terminal Hayato API")


@app.get("/health")
def health():
    return {"status": "ok"}
