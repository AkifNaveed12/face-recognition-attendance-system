import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text

from . import face
from .config import FRONTEND_ORIGINS, ON_RENDER
from .db import create_tables, engine
from .routers import analytics, attendance, auth, kiosk, members, org


@asynccontextmanager
async def lifespan(_: FastAPI):
    create_tables()
    threading.Thread(target=face.warm_up, daemon=True).start()  # keeps the port bind fast
    yield


app = FastAPI(title="Rollcall API", lifespan=lifespan,
              docs_url=None if ON_RENDER else "/docs", redoc_url=None, openapi_url=None if ON_RENDER else "/openapi.json")

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=FRONTEND_ORIGINS, allow_credentials=False,
                   allow_methods=["*"], allow_headers=["Authorization", "Content-Type"])

for r in (auth, org, members, attendance, analytics, kiosk):
    app.include_router(r.router)


@app.get("/health")
def health():
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "database": db_ok, "face_model": face._recognizer is not None}
