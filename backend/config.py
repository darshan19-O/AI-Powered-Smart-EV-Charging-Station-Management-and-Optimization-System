import os
from datetime import timedelta


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "ev-smart-charge-dev-secret-key-2026")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "ev-smart-charge-jwt-secret-2026")
    JWT_EXPIRATION = timedelta(hours=24)

    # Supports MySQL (e.g. mysql+pymysql://root:password@localhost:3306/ev_charging)
    # Falls back to local SQLite file if DATABASE_URL is not configured.
    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    DEFAULT_SQLITE = f"sqlite:///{os.path.join(BASE_DIR, 'ev_charging.db')}"
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL", DEFAULT_SQLITE)
    SQLALCHEMY_TRACK_MODIFICATIONS = False
