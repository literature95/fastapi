from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class FileOut(BaseModel):
    id: int
    filename: str
    original_name: str
    file_type: str
    file_size: Optional[float] = None
    file_path: str
    content_type: Optional[str] = None
    category: str = "other"
    description: Optional[str] = None
    created_at: datetime

    class Config:
        orm_mode = True


class FileListParams(BaseModel):
    page: int = 1
    page_size: int = 20
    file_type: Optional[str] = None
    category: Optional[str] = None
    keyword: Optional[str] = None
