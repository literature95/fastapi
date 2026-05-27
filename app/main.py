import os
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from app.database import engine, Base
from app.routers import files
from app.video import router as video_router
from app.subtitle import router as subtitle_router

Base.metadata.create_all(bind=engine)

app = FastAPI(title="FastAPI 文件与视频合成服务", version="1.0.0")

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
VIDEOS_DIR = os.path.join(BASE_DIR, "videos")
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
SUBTITLES_DIR = os.path.join(BASE_DIR, "subtitles")
os.makedirs(VIDEOS_DIR, exist_ok=True)
os.makedirs(SUBTITLES_DIR, exist_ok=True)

app.mount("/videos", StaticFiles(directory=VIDEOS_DIR), name="videos")
app.mount("/subtitles", StaticFiles(directory=SUBTITLES_DIR), name="subtitles")
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

app.include_router(files.router, prefix="/api")
app.include_router(video_router, prefix="/api")
app.include_router(subtitle_router, prefix="/api")


@app.get("/")
def root():
    return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))
