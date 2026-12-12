"""
Dependency Injection
"""

from fastapi import Depends
from sqlalchemy.orm import Session
from app.db.session import get_db_session

def get_db() -> Session: # type: ignore
    """Get database session"""
    db = get_db_session()
    try:
        yield db
    finally:
        db.close()
