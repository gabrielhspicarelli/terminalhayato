from fastapi import FastAPI

app = FastAPI(title="Terminal Hayato API")


@app.get("/health")
def health():
    return {"status": "ok"}
