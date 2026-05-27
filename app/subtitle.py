import os
import uuid
import tempfile
import subprocess
import shutil
import requests
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/subtitle", tags=["字幕生成"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUBTITLES_DIR = os.path.join(BASE_DIR, "subtitles")
os.makedirs(SUBTITLES_DIR, exist_ok=True)

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "tiny")


class SubtitleRequest(BaseModel):
    source: str
    subtitle_type: str = "srt"


class SubtitleResponse(BaseModel):
    message: str = ""
    req_id: str = ""
    url: Optional[str] = None
    bill_info: Optional[dict] = None


def _download_file(url: str, dest: str) -> None:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    resp = requests.get(url, headers=headers, stream=True, timeout=300, verify=False)
    resp.raise_for_status()
    with open(dest, "wb") as f:
        shutil.copyfileobj(resp.raw, f)


def _extract_audio(video_path: str, audio_path: str) -> None:
    from imageio_ffmpeg import get_ffmpeg_exe

    ffmpeg = get_ffmpeg_exe()
    result = subprocess.run(
        [
            ffmpeg,
            "-y",
            "-i", video_path,
            "-vn",
            "-acodec", "libmp3lame",
            "-q:a", "2",
            audio_path,
        ],
        capture_output=True,
        text=True,
        timeout=300,
    )
    if result.returncode != 0:
        raise RuntimeError(f"音频提取失败: {result.stderr}")


def _format_timestamp(seconds: float, fmt: str = "srt") -> str:
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    millis = int((seconds - int(seconds)) * 1000)
    if fmt == "vtt":
        return f"{hours:02d}:{minutes:02d}:{secs:02d}.{millis:03d}"
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def _transcribe(audio_path: str, subtitle_type: str, output_path: str) -> float:
    import whisper

    model = whisper.load_model(WHISPER_MODEL)
    result = model.transcribe(audio_path, word_timestamps=True)

    duration = result.get("duration", 0)
    segments = result.get("segments", [])

    if subtitle_type in ("vtt", "webvtt"):
        lines = ["WEBVTT\n"]
        sep = "."
        for seg in segments:
            start = seg["start"]
            end = seg["end"]
            text = seg["text"].strip()
            lines.append(
                f"{_format_timestamp(start, 'vtt')} --> {_format_timestamp(end, 'vtt')}"
            )
            lines.append(text)
            lines.append("")
    else:
        lines = []
        sep = ","
        for i, seg in enumerate(segments, 1):
            start = seg["start"]
            end = seg["end"]
            text = seg["text"].strip()
            lines.append(str(i))
            lines.append(
                f"{_format_timestamp(start, 'srt')} --> {_format_timestamp(end, 'srt')}"
            )
            lines.append(text)
            lines.append("")

    with open(output_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    return duration


@router.post("/generate", response_model=SubtitleResponse)
def generate_subtitle(req: SubtitleRequest, http_req: Request):
    subtitle_type = req.subtitle_type
    if subtitle_type in ("webvtt",):
        subtitle_type = "vtt"
    if subtitle_type not in ("srt", "vtt"):
        raise HTTPException(status_code=400, detail="subtitle_type 仅支持 srt 或 vtt")

    req_id = uuid.uuid4().hex
    output_filename = f"{req_id}.{subtitle_type}"
    output_path = os.path.join(SUBTITLES_DIR, output_filename)

    temp_dir = tempfile.mkdtemp()
    try:
        video_path = os.path.join(temp_dir, "input_video")

        _download_file(req.source, video_path)

        audio_path = os.path.join(temp_dir, "audio.mp3")
        _extract_audio(video_path, audio_path)

        duration = _transcribe(audio_path, subtitle_type, output_path)

        base_url = str(http_req.base_url).rstrip("/")
        subtitle_url = f"{base_url}/subtitles/{output_filename}"

        return SubtitleResponse(
            message="字幕生成成功",
            req_id=req_id,
            url=subtitle_url,
            bill_info={"duration": int(duration), "video_source": req.source},
        )
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="whisper 未安装，请执行 pip install openai-whisper",
        )
    except requests.RequestException as e:
        raise HTTPException(status_code=502, detail=f"视频下载失败: {str(e)}")
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"字幕生成失败: {str(e)}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
