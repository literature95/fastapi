from sqlalchemy import Column, Integer, String, DateTime, Float
from datetime import datetime

from app.database import Base


class FileMeta(Base):
    __tablename__ = "file_meta"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    filename = Column(String(255), nullable=False, index=True)
    original_name = Column(String(255), nullable=False)
    file_type = Column(String(50), nullable=False)
    file_size = Column(Float, nullable=True)
    file_path = Column(String(512), nullable=False)
    content_type = Column(String(100), nullable=True)
    category = Column(String(50), nullable=False, default="other")
    description = Column(String(500), nullable=True, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
