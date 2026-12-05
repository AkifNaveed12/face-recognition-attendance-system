import os
import warnings

from dotenv import load_dotenv

load_dotenv()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ON_RENDER = bool(os.getenv("RENDER"))


def _database_url() -> str:
    url = os.getenv("DATABASE_URL")
    if not url:
        os.makedirs(os.path.join(ROOT, "database"), exist_ok=True)
        return "sqlite:///" + os.path.join(ROOT, "database", "rollcall.db").replace("\\", "/")
    # Neon/Heroku style URLs -> SQLAlchemy psycopg3 driver
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _database_url()

JWT_SECRET = os.getenv("JWT_SECRET_KEY")
if not JWT_SECRET:
    if ON_RENDER:
        raise RuntimeError("JWT_SECRET_KEY must be set in production")
    warnings.warn("JWT_SECRET_KEY not set; using an insecure development secret")
    JWT_SECRET = "dev-only-insecure-secret"

FRONTEND_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"] + [
    o.strip() for o in os.getenv("FRONTEND_URL", "").split(",") if o.strip()
]

MODELS_DIR = os.getenv("MODELS_DIR") or os.path.join(ROOT, "backend_api", "models_onnx")
