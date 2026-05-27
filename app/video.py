import os
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from app.database import get_db
from app.models import FileMeta
from app.video_service import generate_video

router = APIRouter(prefix="/video", tags=["视频合成"])


class VideoRequest(BaseModel):
    image_url: str
    audio_url: str
    output_filename: Optional[str] = None


class VideoResponse(BaseModel):
    success: bool
    video_url: Optional[str] = None
    message: str


@router.post("/generate", response_model=VideoResponse)
def generate_video_endpoint(request: VideoRequest, req: Request, db: Session = Depends(get_db)):
    try:
        video_path = generate_video(
            image_url=request.image_url,
            audio_url=request.audio_url,
            output_filename=request.output_filename,
        )
        output_filename = os.path.basename(video_path)
        full_output_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "videos",
            output_filename,
        )

        if os.path.exists(full_output_path):
            file_size = os.path.getsize(full_output_path)
            db_record = FileMeta(
                filename=output_filename,
                original_name=output_filename,
                file_type=os.path.splitext(output_filename)[1].lstrip("."),
                file_size=file_size,
                file_path=full_output_path,
                content_type="video/mp4",
                category="video",
                description=f"合成视频: 图片+音频",
            )
            db.add(db_record)
            db.commit()

        base_url = str(req.base_url).rstrip("/")
        full_video_url = f"{base_url}{video_path}"
        return VideoResponse(
            success=True,
            video_url=full_video_url,
            message="视频合成成功",
        )
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except ImportError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"视频合成失败: {str(e)}")
