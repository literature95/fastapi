# FastAPI 文件与视频合成服务

## 项目简介

基于 FastAPI 构建的文件管理与视频合成服务，支持通过图片 URL 和音频 URL 合成视频，并提供文件上传、下载、删除、列表等管理功能。

## 项目结构

```
data/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI 入口，挂载路由，创建数据库表
│   ├── database.py          # 数据库引擎、会话（默认使用 SQLite）
│   ├── models.py            # SQLAlchemy 模型 – FileMeta
│   ├── schemas.py           # Pydantic 模型 – FileOut, FileListParams
│   └── routers/
│       ├── __init__.py
│       └── files.py         # 文件上传/下载/删除/列表接口
├── uploads/                 # 文件上传存储目录
├── videos/                  # 视频输出目录
├── .env.example             # 环境变量示例
├── .gitignore               # 忽略规则
├── requirements.txt         # 项目依赖
├── README.md                # 项目说明
├── run.py                   # 启动脚本
├── video.py                 # 视频合成路由与 Pydantic 模型
└── video_service.py         # 视频合成核心逻辑
```

## 快速开始

### 1. 安装依赖

```bash
pip install -r requirements.txt
```

### 2. 启动服务

```bash
# 开发环境（单进程，热重载）
python run.py

# 生产环境（4 个工作进程）
set UVICORN_WORKERS=4
python run.py
```

服务默认运行在 `http://localhost:5000`

### 3. 访问 API 文档

- Swagger UI: http://localhost:5000/docs
- ReDoc: http://localhost:5000/redoc

## 生产部署

### 系统要求

- Ubuntu 20.04 64 位
- Python 3.8+
- FFmpeg

### 1. 安装系统依赖

```bash
apt update && apt install -y ffmpeg libsm6 libxext6 libgl1-mesa-glx
```

### 2. 创建并激活虚拟环境

```bash
# 创建虚拟环境
python3 -m venv venv

# 激活虚拟环境
source venv/bin/activate

# 退出虚拟环境（可选）
# deactivate
```

### 3. 安装项目依赖

```bash
# 确保已激活虚拟环境
pip install -r requirements.txt
```

### 4. 创建 systemd 服务文件

创建服务配置文件 `/etc/systemd/system/fastapi.service`：

```bash
cat > /etc/systemd/system/fastapi.service << 'EOF'
[Unit]
Description=FastAPI Video Service
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/www/wwwroot/fastapi
Environment="PATH=/www/wwwroot/fastapi/venv/bin"
Environment="UVICORN_WORKERS=4"
ExecStart=/www/wwwroot/fastapi/venv/bin/python run.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
```

### 5. 启动服务并设置开机自启

```bash
# 重新加载 systemd 配置
systemctl daemon-reload

# 设置开机自启
systemctl enable fastapi

# 启动服务
systemctl start fastapi
```

### 6. 确认服务已正常运行

```bash
# 查看服务状态
systemctl status fastapi

# 查看服务日志
journalctl -u fastapi -f

# 测试 API
curl http://localhost:5000/docs
```

### 7. 宝塔面板配置反向代理

1. **登录宝塔面板**，进入网站管理
2. **添加站点**，设置域名和根目录
3. **配置反向代理**：
   - 点击左侧「网站」→ 选择站点 → 点击「设置」
   - 选择「反向代理」→ 点击「添加反向代理」
   - 填写代理名称，如 `FastAPI`
   - 目标 URL：`http://127.0.0.1:5000`
   - 保存配置

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `UVICORN_WORKERS` | uvicorn 工作进程数 | `1` |

## API 接口

### 视频合成

- **POST** `/api/video/generate` - 通过图片 URL 和音频 URL 合成视频

请求体：
```json
{
  "image_url": "https://example.com/image.png",
  "audio_url": "https://example.com/audio.mp3",
  "output_filename": "optional_custom_name.mp4"
}
```

响应：
```json
{
  "success": true,
  "video_url": "/videos/xxx.mp4",
  "message": "视频合成成功"
}
```

### 文件管理

- **POST** `/api/files/upload` - 上传文件
- **GET** `/api/files/download/{file_id}` - 下载文件
- **DELETE** `/api/files/{file_id}` - 删除文件
- **GET** `/api/files/list` - 文件列表（支持分页和类型筛选）

## 技术栈

- Python 3.8+
- FastAPI
- SQLAlchemy + SQLite
- MoviePy + FFmpeg
