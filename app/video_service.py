import requests
import tempfile
import os
import uuid
import threading
import time
from typing import Optional

try:
    from moviepy.video.VideoClip import ImageClip
    from moviepy.audio.io.AudioFileClip import AudioFileClip
    from imageio_ffmpeg import get_ffmpeg_exe
    import moviepy.config as moviepy_config
    moviepy_config.change_settings({"FFMPEG_BINARY": get_ffmpeg_exe()})
    MOVIEPY_AVAILABLE = True
except ImportError as e:
    print(f"moviepy导入失败: {e}")
    MOVIEPY_AVAILABLE = False

VIDEOS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "videos")
os.makedirs(VIDEOS_DIR, exist_ok=True)


def download_file(url: str, filename: str) -> bool:
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        response = requests.get(url, headers=headers, stream=True, timeout=30)
        response.raise_for_status()
        with open(filename, 'wb') as f:
            for chunk in response.iter_content(chunk_size=8192):
                f.write(chunk)
        return True
    except Exception as e:
        print(f"下载文件失败: {str(e)}")
        return False


def combine_image_audio(image_path: str, audio_path: str, output_path: str) -> bool:
    if not MOVIEPY_AVAILABLE:
        raise ImportError("moviepy库未安装")

    audio = AudioFileClip(audio_path)
    audio_duration = audio.duration

    image_clip = ImageClip(image_path)
    image_clip = image_clip.set_duration(audio_duration)
    image_clip = image_clip.set_audio(audio)

    image_clip.write_videofile(
        output_path,
        fps=1,
        codec='libx264',
        audio_codec='aac',
        logger=None,
        preset='ultrafast',
        threads=2
    )

    image_clip.close()
    audio.close()

    return True


def generate_video(image_url: str, audio_url: str, output_filename: Optional[str] = None) -> str:
    if not MOVIEPY_AVAILABLE:
        raise RuntimeError("moviepy库未安装，无法生成视频")

    if output_filename:
        if not output_filename.lower().endswith(('.mp4', '.avi', '.mov', '.mkv', '.webm')):
            output_filename += '.mp4'
    else:
        output_filename = f"{uuid.uuid4().hex}.mp4"
    output_path = os.path.join(VIDEOS_DIR, output_filename)

    temp_dir = tempfile.mkdtemp()
    try:
        image_path = os.path.join(temp_dir, "temp_image.png")
        audio_path = os.path.join(temp_dir, "temp_audio.mp3")

        if not download_file(image_url, image_path):
            raise RuntimeError(f"无法下载图片: {image_url}")

        if not download_file(audio_url, audio_path):
            raise RuntimeError(f"无法下载音频: {audio_url}")

        combine_image_audio(image_path, audio_path, output_path)
    finally:
        try:
            import shutil
            shutil.rmtree(temp_dir, ignore_errors=True)
        except Exception:
            pass

    return f"/videos/{output_filename}"
