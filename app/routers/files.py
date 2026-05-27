import os
import uuid
import shutil
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import Optional

from app.database import get_db
from app.models import FileMeta
from app.schemas import FileOut

router = APIRouter(tags=["文件管理"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("/upload", response_model=FileOut)
def upload_file(
    file: UploadFile = File(...),
    category: str = Query("other"),
    description: str = Query(""),
    db: Session = Depends(get_db),
):
    ext = os.path.splitext(file.filename)[1] if "." in file.filename else ""
    unique_name = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_name)

    try:
        with open(file_path, "wb") as f:
            shutil.copyfileobj(file.file, f)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"文件保存失败: {str(e)}")

    file_size = os.path.getsize(file_path)
    file_type = ext.lower().lstrip(".") if ext else "unknown"

    db_record = FileMeta(
        filename=unique_name,
        original_name=file.filename,
        file_type=file_type,
        file_size=file_size,
        file_path=file_path,
        content_type=file.content_type,
        category=category,
        description=description,
    )
    db.add(db_record)
    db.commit()
    db.refresh(db_record)

    return db_record


@router.get("/categories")
def get_categories(db: Session = Depends(get_db)):
    categories = db.query(FileMeta.category).distinct().all()
    return [c[0] for c in categories]


@router.get("/files")
def list_files(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    category: Optional[str] = None,
    keyword: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(FileMeta)

    if category:
        query = query.filter(FileMeta.category == category)

    if keyword:
        like = f"%{keyword}%"
        query = query.filter(
            (FileMeta.original_name.like(like)) | (FileMeta.description.like(like))
        )

    total = query.count()
    records = query.order_by(desc(FileMeta.created_at)).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "files": [FileOut.from_orm(r) for r in records],
    }


@router.get("/files/{file_id}", response_model=FileOut)
def get_file(file_id: int, db: Session = Depends(get_db)):
    record = db.query(FileMeta).filter(FileMeta.id == file_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="文件不存在")
    return record


@router.put("/files/{file_id}", response_model=FileOut)
def update_file(
    file_id: int,
    category: Optional[str] = None,
    description: Optional[str] = None,
    db: Session = Depends(get_db),
):
    record = db.query(FileMeta).filter(FileMeta.id == file_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="文件不存在")

    if category is not None:
        record.category = category
    if description is not None:
        record.description = description

    db.commit()
    db.refresh(record)
    return record


@router.get("/download/{file_id}")
def download_file(file_id: int, db: Session = Depends(get_db)):
    record = db.query(FileMeta).filter(FileMeta.id == file_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="文件不存在")

    if not os.path.exists(record.file_path):
        raise HTTPException(status_code=404, detail="文件已丢失")

    return FileResponse(
        path=record.file_path,
        filename=record.original_name,
        media_type="application/octet-stream",
    )


@router.delete("/files/{file_id}", response_model=dict)
def delete_file(file_id: int, db: Session = Depends(get_db)):
    record = db.query(FileMeta).filter(FileMeta.id == file_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="文件不存在")

    if os.path.exists(record.file_path):
        os.remove(record.file_path)

    db.delete(record)
    db.commit()

    return {"message": "文件已删除", "id": file_id}
