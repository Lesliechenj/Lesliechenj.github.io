"""个人作品集的 Flask 后端。

两件事：
1. 把静态页（index.html / 404.html / assets）发出去，方便在 PythonAnywhere 或 Render 上直接跑；
2. 提供留言板的读写接口，数据存在同目录的 instance/messages.db（SQLite）。

本地跑：python flask_app.py  → http://127.0.0.1:5000
"""

import mimetypes
import os
import re
import sqlite3
import time
from pathlib import Path, PurePosixPath

from flask import Flask, abort, jsonify, request, send_from_directory

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = (BASE_DIR / "assets").resolve()
PUBLIC_FILES = {"index.html", "404.html", "robots.txt", "sitemap.xml"}

# 留言库放在 instance/ 下：Render 的免费实例磁盘是临时的，重启会丢；
# PythonAnywhere 的磁盘是持久的，推荐部署在那里。
DB_PATH = Path(os.environ.get("WALL_DB", BASE_DIR / "instance" / "messages.db"))

# 允许调用接口的站点（GitHub Pages 上的页面 + 本机调试）
ALLOWED_ORIGINS = {
    "https://lesliechenj.github.io",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:5000",
    "http://localhost:5000",
}

MAX_NAME = 24
MAX_CONTACT = 60
MAX_MESSAGE = 400

app = Flask(__name__, static_folder=None)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 3600
app.config["JSON_AS_ASCII"] = False

_last_post: dict[str, float] = {}
POST_INTERVAL = 20  # 同一 IP 两次留言的最小间隔（秒）


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                contact TEXT NOT NULL DEFAULT '',
                message TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                hidden INTEGER NOT NULL DEFAULT 0,
                ip TEXT NOT NULL DEFAULT ''
            )
            """
        )


def clean(text: str, limit: int) -> str:
    """去掉标签和多余空白，并截断到上限。"""
    text = re.sub(r"<[^>]*>", "", text or "")
    text = text.replace("\r\n", "\n").strip()
    return text[:limit]


def cors(response):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Max-Age"] = "86400"
    return response


@app.after_request
def add_cors(response):
    return cors(response)


@app.route("/api/messages", methods=["OPTIONS"])
def messages_preflight():
    return ("", 204)


@app.get("/api/messages")
def list_messages():
    limit = max(1, min(int(request.args.get("limit", 30)), 100))
    with db() as conn:
        rows = conn.execute(
            "SELECT id, name, message, created_at FROM messages "
            "WHERE hidden = 0 ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return jsonify({"messages": [dict(row) for row in rows]})


@app.post("/api/messages")
def create_message():
    payload = request.get_json(silent=True) or {}
    name = clean(str(payload.get("name", "")), MAX_NAME)
    contact = clean(str(payload.get("contact", "")), MAX_CONTACT)
    message = clean(str(payload.get("message", "")), MAX_MESSAGE)

    if not name:
        return jsonify({"error": "留个称呼吧"}), 400
    if len(message) < 4:
        return jsonify({"error": "留言太短了，至少 4 个字"}), 400

    ip = (request.headers.get("X-Forwarded-For", request.remote_addr or "") or "").split(",")[0].strip()
    now = time.time()
    if ip and now - _last_post.get(ip, 0) < POST_INTERVAL:
        return jsonify({"error": "刚发过一条，歇口气再发"}), 429
    _last_post[ip] = now

    with db() as conn:
        cur = conn.execute(
            "INSERT INTO messages (name, contact, message, ip) VALUES (?, ?, ?, ?)",
            (name, contact, message, ip),
        )
        row = conn.execute(
            "SELECT id, name, message, created_at FROM messages WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
    return jsonify({"message": dict(row)}), 201


@app.post("/api/messages/<int:message_id>/hide")
def hide_message(message_id: int):
    """下架一条留言。需要管理口令：环境变量 WALL_ADMIN_TOKEN。"""
    token = os.environ.get("WALL_ADMIN_TOKEN", "")
    if not token or request.headers.get("X-Admin-Token", "") != token:
        abort(403)
    with db() as conn:
        conn.execute("UPDATE messages SET hidden = 1 WHERE id = ?", (message_id,))
    return jsonify({"ok": True})


def public_file(filename: str):
    if filename in PUBLIC_FILES:
        return send_from_directory(BASE_DIR, filename)

    parts = PurePosixPath(filename).parts
    if not parts or parts[0] != "assets" or any(part in {"", ".", ".."} for part in parts):
        abort(404)

    target = (BASE_DIR.joinpath(*parts)).resolve()
    if target.is_file() and ASSETS_DIR in target.parents:
        return send_from_directory(BASE_DIR, filename)

    abort(404)


@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/<path:filename>")
def file_route(filename: str):
    return public_file(filename)


@app.errorhandler(404)
def not_found(_error):
    return send_from_directory(BASE_DIR, "404.html"), 404


init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
