const API = "/api";

const state = {
    page: 1,
    pageSize: 20,
    total: 0,
    category: "",
    keyword: "",
    categories: [],
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function formatSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function formatTime(ts) {
    if (!ts) return "-";
    const d = new Date(ts + "Z");
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function showToast(msg, type = "success") {
    const t = $("#toast");
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2500);
}

async function request(url, options = {}) {
    const res = await fetch(url, options);
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "请求失败" }));
        throw new Error(err.detail || `HTTP ${res.status}`);
    }
    return res.json();
}

async function loadCategories() {
    try {
        state.categories = await request(`${API}/categories`);
        const sel = $("#categoryFilter");
        sel.innerHTML = '<option value="">全部分类</option>';
        state.categories.forEach(c => {
            sel.innerHTML += `<option value="${c}">${c}</option>`;
        });
        const upSel = $("#uploadCategory");
        upSel.innerHTML = state.categories.map(c => `<option value="${c}">${c}</option>`).join("")
            || '<option value="other">其他</option>';
    } catch (e) {
        console.error("加载分类失败", e);
    }
}

async function loadFiles() {
    const params = new URLSearchParams({
        page: state.page,
        page_size: state.pageSize,
    });
    if (state.category) params.set("category", state.category);
    if (state.keyword) params.set("keyword", state.keyword);

    try {
        const data = await request(`${API}/files?${params}`);
        state.total = data.total;
        renderTable(data.files);
        renderPagination();
    } catch (e) {
        showToast(e.message, "error");
        $("#fileTableBody").innerHTML = '<tr><td colspan="7" class="empty-tip">加载失败</td></tr>';
    }
}

function renderTable(files) {
    const tbody = $("#fileTableBody");
    if (!files.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-tip">暂无文件</td></tr>';
        return;
    }
    tbody.innerHTML = files.map(f => `
        <tr>
            <td>${f.id}</td>
            <td><span class="file-name" onclick="viewDetail(${f.id})" title="${f.original_name}">${f.original_name}</span></td>
            <td class="file-size">${formatSize(f.file_size)}</td>
            <td><span class="category-tag ${f.category}">${f.category}</span></td>
            <td class="file-desc" title="${f.description || ''}">${f.description || '-'}</td>
            <td class="file-time">${formatTime(f.created_at)}</td>
            <td class="actions">
                <button class="btn btn-outline btn-sm" onclick="downloadFile(${f.id})">下载</button>
                <button class="btn btn-outline btn-sm" onclick="viewDetail(${f.id})">详情</button>
                <button class="btn btn-danger btn-sm" onclick="deleteFile(${f.id})">删除</button>
            </td>
        </tr>
    `).join("");
}

function renderPagination() {
    const totalPages = Math.ceil(state.total / state.pageSize);
    const pg = $("#pagination");
    if (totalPages <= 1) {
        pg.innerHTML = "";
        return;
    }
    let html = `<button ${state.page <= 1 ? "disabled" : ""} onclick="goPage(${state.page - 1})">上一页</button>`;
    for (let i = 1; i <= totalPages; i++) {
        if (totalPages > 7 && i > 2 && i < totalPages - 1 && Math.abs(i - state.page) > 1) {
            if (i === 3 || i === totalPages - 2) html += "<span>...</span>";
            continue;
        }
        html += `<button class="${i === state.page ? 'active' : ''}" onclick="goPage(${i})">${i}</button>`;
    }
    html += `<button ${state.page >= totalPages ? "disabled" : ""} onclick="goPage(${state.page + 1})">下一页</button>`;
    html += `<span>共 ${state.total} 条</span>`;
    pg.innerHTML = html;
}

function goPage(p) {
    state.page = p;
    loadFiles();
}

async function uploadFile() {
    const input = $("#fileInput");
    const file = input.files[0];
    if (!file) {
        showToast("请先选择文件", "error");
        return;
    }

    const formData = new FormData();
    formData.append("file", file);

    const category = $("#uploadCategory").value;
    const desc = $("#uploadDesc").value;
    const url = `${API}/upload?category=${encodeURIComponent(category)}&description=${encodeURIComponent(desc)}`;

    $("#uploadProgress").classList.remove("hidden");
    $("#progressFill").style.width = "0%";
    $("#progressText").textContent = "上传中...";

    try {
        const xhr = new XMLHttpRequest();
        const promise = new Promise((resolve, reject) => {
            xhr.upload.addEventListener("progress", (e) => {
                if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 100);
                    $("#progressFill").style.width = pct + "%";
                    $("#progressText").textContent = `上传中 ${pct}%`;
                }
            });
            xhr.addEventListener("load", () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(JSON.parse(xhr.responseText));
                } else {
                    reject(new Error(JSON.parse(xhr.responseText).detail || "上传失败"));
                }
            });
            xhr.addEventListener("error", () => reject(new Error("网络错误")));
        });

        xhr.open("POST", url);
        xhr.send(formData);

        await promise;
        showToast("上传成功");
        $("#fileInput").value = "";
        $("#uploadDesc").value = "";
        $("#uploadProgress").classList.add("hidden");
        await loadCategories();
        state.page = 1;
        await loadFiles();
    } catch (e) {
        showToast(e.message, "error");
        $("#uploadProgress").classList.add("hidden");
    }
}

function downloadFile(id) {
    const a = document.createElement("a");
    a.href = `${API}/download/${id}`;
    a.click();
}

async function viewDetail(id) {
    try {
        const f = await request(`${API}/files/${id}`);
        $("#modalBody").innerHTML = `
            <div class="detail-row"><span class="detail-label">ID</span><span class="detail-value">${f.id}</span></div>
            <div class="detail-row"><span class="detail-label">文件名</span><span class="detail-value">${f.original_name}</span></div>
            <div class="detail-row"><span class="detail-label">大小</span><span class="detail-value">${formatSize(f.file_size)}</span></div>
            <div class="detail-row"><span class="detail-label">类型</span><span class="detail-value">${f.content_type || '-'}</span></div>
            <div class="detail-row"><span class="detail-label">分类</span><span class="detail-value"><span class="category-tag ${f.category}">${f.category}</span></span></div>
            <div class="detail-row"><span class="detail-label">描述</span><span class="detail-value">${f.description || '-'}</span></div>
            <div class="detail-row"><span class="detail-label">时间</span><span class="detail-value">${formatTime(f.created_at)}</span></div>
            <div style="margin-top:16px;display:flex;gap:8px;">
                <button class="btn btn-primary btn-sm" onclick="downloadFile(${f.id})">下载</button>
                <button class="btn btn-danger btn-sm" onclick="deleteFile(${f.id});closeModal();">删除</button>
            </div>
        `;
        $("#detailModal").classList.remove("hidden");
    } catch (e) {
        showToast(e.message, "error");
    }
}

function closeModal() {
    $("#detailModal").classList.add("hidden");
}

async function deleteFile(id) {
    if (!confirm("确定要删除该文件吗？此操作不可撤销。")) return;
    try {
        await request(`${API}/files/${id}`, { method: "DELETE" });
        showToast("删除成功");
        await loadCategories();
        if (state.page > 1 && (state.total - 1) <= (state.page - 1) * state.pageSize) {
            state.page--;
        }
        await loadFiles();
    } catch (e) {
        showToast(e.message, "error");
    }
}

const apiDocs = [
    {
        method: "POST",
        path: "/api/upload",
        summary: "上传文件",
        params: [
            { name: "file", type: "form-data (file)", required: true, desc: "要上传的文件" },
            { name: "category", type: "query (string)", required: false, desc: "文件分类，默认 \"other\"" },
            { name: "description", type: "query (string)", required: false, desc: "文件描述，默认空字符串" },
        ],
        response: `{
  "id": 1,
  "filename": "a1b2c3d4.pdf",
  "original_name": "报告.pdf",
  "file_size": 204800,
  "content_type": "application/pdf",
  "category": "document",
  "description": "季度报告",
  "created_at": "2026-05-11 08:30:00"
}`,
    },
    {
        method: "GET",
        path: "/api/files",
        summary: "获取文件列表（分页、筛选、搜索）",
        params: [
            { name: "page", type: "query (int)", required: false, desc: "页码，从 1 开始，默认 1" },
            { name: "page_size", type: "query (int)", required: false, desc: "每页条数，1~100，默认 20" },
            { name: "category", type: "query (string)", required: false, desc: "按分类筛选，如 document、image" },
            { name: "keyword", type: "query (string)", required: false, desc: "关键词搜索，匹配文件名和描述" },
        ],
        response: `{
  "total": 42,
  "files": [
    {
      "id": 1,
      "filename": "a1b2c3d4.pdf",
      "original_name": "报告.pdf",
      "file_size": 204800,
      "content_type": "application/pdf",
      "category": "document",
      "description": "季度报告",
      "created_at": "2026-05-11 08:30:00"
    }
  ]
}`,
    },
    {
        method: "GET",
        path: "/api/files/{file_id}",
        summary: "获取单个文件详情",
        params: [
            { name: "file_id", type: "path (int)", required: true, desc: "文件 ID" },
        ],
        response: `{
  "id": 1,
  "filename": "a1b2c3d4.pdf",
  "original_name": "报告.pdf",
  "file_size": 204800,
  "content_type": "application/pdf",
  "category": "document",
  "description": "季度报告",
  "created_at": "2026-05-11 08:30:00"
}`,
    },
    {
        method: "PUT",
        path: "/api/files/{file_id}",
        summary: "更新文件信息（分类、描述）",
        params: [
            { name: "file_id", type: "path (int)", required: true, desc: "文件 ID" },
            { name: "category", type: "body (string)", required: false, desc: "新的分类" },
            { name: "description", type: "body (string)", required: false, desc: "新的描述" },
        ],
        response: `{
  "id": 1,
  "filename": "a1b2c3d4.pdf",
  "original_name": "报告.pdf",
  "file_size": 204800,
  "content_type": "application/pdf",
  "category": "image",
  "description": "更新后的描述",
  "created_at": "2026-05-11 08:30:00"
}`,
    },
    {
        method: "DELETE",
        path: "/api/files/{file_id}",
        summary: "删除文件（同时删除磁盘文件和数据库记录）",
        params: [
            { name: "file_id", type: "path (int)", required: true, desc: "文件 ID" },
        ],
        response: `{
  "message": "删除成功"
}`,
    },
    {
        method: "GET",
        path: "/api/download/{file_id}",
        summary: "下载文件（返回文件流，浏览器自动下载）",
        params: [
            { name: "file_id", type: "path (int)", required: true, desc: "文件 ID" },
        ],
        response: `二进制文件流
Content-Disposition: attachment; filename="原始文件名"
Content-Type: 文件的 MIME 类型`,
    },
    {
        method: "GET",
        path: "/api/categories",
        summary: "获取所有文件分类列表",
        params: [],
        response: `["document", "image", "video", "audio", "archive", "other"]`,
    },
    {
        method: "POST",
        path: "/api/video/generate",
        summary: "合成视频（图片+音频 → MP4）",
        params: [
            { name: "image_url", type: "body (string)", required: true, desc: "图片 URL" },
            { name: "audio_url", type: "body (string)", required: true, desc: "音频 URL" },
            { name: "output_filename", type: "body (string)", required: false, desc: "输出文件名，默认随机UUID" },
        ],
        response: `{
  "success": true,
  "video_url": "http://localhost:5000/videos/abc123.mp4",
  "message": "视频合成成功"
}`,
    },
    {
        method: "POST",
        path: "/api/subtitle/generate",
        summary: "视频生成字幕（SRT / VTT）",
        params: [
            { name: "source", type: "body (string)", required: true, desc: "视频 URL" },
            { name: "subtitle_type", type: "body (string)", required: false, desc: "字幕格式，srt 或 vtt，默认 srt" },
        ],
        response: `{
  "message": "",
  "req_id": "d84b88c23c2648a890024ffd3f100de5",
  "url": "https://cdn.example.com/subtitles/output.srt",
  "bill_info": {
    "duration": 62,
    "ratio": 7
  }
}`,
    },
];

function renderApiDocs() {
    const container = document.querySelector(".api-docs");
    container.innerHTML = apiDocs.map((api, i) => `
        <div class="api-card" data-api="${i}">
            <div class="api-card-header" onclick="toggleApiCard(this.parentElement)">
                <span class="api-method ${api.method.toLowerCase()}">${api.method}</span>
                <span class="api-path">${api.path}</span>
                <span class="api-summary">${api.summary}</span>
                <span class="api-arrow">▼</span>
            </div>
            <div class="api-card-body">
                ${api.params.length ? `
                <div class="api-section">
                    <h4>请求参数</h4>
                    <table class="api-params-table">
                        <thead>
                            <tr><th>参数名</th><th>类型</th><th>必填</th><th>说明</th></tr>
                        </thead>
                        <tbody>
                            ${api.params.map(p => `
                                <tr>
                                    <td>${p.name}</td>
                                    <td>${p.type}</td>
                                    <td>${p.required ? '<span class="param-required">必填</span>' : '<span class="param-optional">可选</span>'}</td>
                                    <td>${p.desc}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
                ` : ""}
                <div class="api-section">
                    <h4>响应示例</h4>
                    <div class="api-response">${escapeHtml(api.response)}</div>
                </div>
            </div>
        </div>
    `).join("");
}

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function toggleApiCard(card) {
    card.classList.toggle("open");
}

function switchTab(tabName) {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    document.querySelector(`[data-tab="${tabName}"]`).classList.add("active");
    document.getElementById(`tab-${tabName}`).classList.add("active");
}

async function generateVideo() {
    const imageUrl = $("#videoImageUrl").value.trim();
    const audioUrl = $("#videoAudioUrl").value.trim();
    const outputName = $("#videoOutputName").value.trim();

    if (!imageUrl || !audioUrl) {
        showToast("请填写图片 URL 和音频 URL", "error");
        return;
    }

    const body = {
        image_url: imageUrl,
        audio_url: audioUrl,
    };
    if (outputName) body.output_filename = outputName;

    $("#videoProgress").classList.remove("hidden");
    $("#videoResult").classList.add("hidden");
    $("#videoProgressFill").style.width = "30%";
    $("#videoProgressText").textContent = "正在下载资源并合成视频...";

    try {
        const data = await request(`${API}/video/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        $("#videoProgressFill").style.width = "100%";
        $("#videoProgressText").textContent = "合成完成！";
        $("#videoProgress").classList.add("hidden");
        $("#videoResult").classList.remove("hidden");
        $("#videoResultMsg").textContent = `✅ ${data.message}`;
        if (data.video_url) {
            const preview = $("#videoPreview");
            preview.src = data.video_url;
            preview.style.display = "block";
        }
        showToast("视频合成成功");

        await loadCategories();
        state.page = 1;
        await loadFiles();
    } catch (e) {
        $("#videoProgress").classList.add("hidden");
        showToast(e.message, "error");
    }
}

async function generateSubtitle() {
    const source = $("#subtitleSourceUrl").value.trim();
    const subtitleType = $("#subtitleType").value;

    if (!source) {
        showToast("请填写视频 URL", "error");
        return;
    }

    const body = {
        source: source,
        subtitle_type: subtitleType,
    };

    $("#subtitleProgress").classList.remove("hidden");
    $("#subtitleResult").classList.add("hidden");
    $("#subtitleProgressFill").style.width = "30%";
    $("#subtitleProgressText").textContent = "正在生成字幕...";

    try {
        const data = await request(`${API}/subtitle/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        $("#subtitleProgressFill").style.width = "100%";
        $("#subtitleProgressText").textContent = "生成完成！";
        setTimeout(() => $("#subtitleProgress").classList.add("hidden"), 800);
        $("#subtitleResult").classList.remove("hidden");
        if (data.url) {
            $("#subtitleResultMsg").innerHTML = `✅ 字幕生成成功 <a href="${data.url}" target="_blank" style="color:#4f46e5;">点击下载字幕文件</a>`;
        } else {
            $("#subtitleResultMsg").textContent = `✅ ${data.message || "字幕生成成功"}`;
        }
        if (data.req_id) {
            $("#subtitleBillInfo").textContent = `请求ID: ${data.req_id}`;
        }
        if (data.bill_info) {
            const bi = data.bill_info;
            $("#subtitleBillInfo").textContent += ` | 时长: ${bi.duration || "?"}秒 | 倍率: ${bi.ratio || "?"}`;
        }
        showToast("字幕生成成功");
    } catch (e) {
        $("#subtitleProgress").classList.add("hidden");
        showToast(e.message, "error");
    }
}

function init() {
    $("#uploadArea").addEventListener("click", (e) => {
        if (e.target.tagName === "BUTTON" || e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
        $("#fileInput").click();
    });

    $("#uploadArea").addEventListener("dragover", (e) => {
        e.preventDefault();
        $("#uploadArea").classList.add("drag-over");
    });

    $("#uploadArea").addEventListener("dragleave", () => {
        $("#uploadArea").classList.remove("drag-over");
    });

    $("#uploadArea").addEventListener("drop", (e) => {
        e.preventDefault();
        $("#uploadArea").classList.remove("drag-over");
        const files = e.dataTransfer.files;
        if (files.length) {
            $("#fileInput").files = files;
        }
    });

    $("#fileInput").addEventListener("change", () => {
        const f = $("#fileInput").files[0];
        if (f) {
            $("#uploadArea").querySelector("p").textContent = `已选择: ${f.name}`;
        }
    });

    $("#uploadBtn").addEventListener("click", uploadFile);
    $("#generateBtn").addEventListener("click", generateVideo);
    $("#subtitleGenBtn").addEventListener("click", generateSubtitle);
    $("#searchBtn").addEventListener("click", () => {
        state.keyword = $("#searchInput").value.trim();
        state.page = 1;
        loadFiles();
    });

    $("#searchInput").addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            state.keyword = $("#searchInput").value.trim();
            state.page = 1;
            loadFiles();
        }
    });

    $("#categoryFilter").addEventListener("change", () => {
        state.category = $("#categoryFilter").value;
        state.page = 1;
        loadFiles();
    });

    $("#refreshBtn").addEventListener("click", () => {
        state.page = 1;
        state.keyword = "";
        state.category = "";
        $("#searchInput").value = "";
        $("#categoryFilter").value = "";
        loadFiles();
    });

    $("#closeModal").addEventListener("click", closeModal);
    $("#detailModal").addEventListener("click", (e) => {
        if (e.target === $("#detailModal")) closeModal();
    });

    loadCategories();
    loadFiles();
    renderApiDocs();

    document.querySelectorAll(".tab").forEach(tab => {
        tab.addEventListener("click", () => switchTab(tab.dataset.tab));
    });
}

document.addEventListener("DOMContentLoaded", init);