"""作品集的后端：静态文件 + 留言板。

1. 把 index.html / 404.html / assets 发出去，整站在 PythonAnywhere 或 Render 上能直接跑；
2. 留言板的读写接口，数据存在 instance/messages.db（SQLite）；
3. /admin 管理页，用口令看全部留言（含联系方式）、下架、导出 CSV。

本地跑：python flask_app.py  → http://127.0.0.1:5000
管理口令：设置环境变量 WALL_ADMIN_TOKEN，或写进 instance/admin_token.txt
"""

import csv
import hmac
import io
import mimetypes
import os
import re
import sqlite3
import time
from datetime import datetime, timedelta
from pathlib import Path, PurePosixPath

from flask import Flask, Response, abort, jsonify, redirect, request, send_from_directory
from markupsafe import escape

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = (BASE_DIR / "assets").resolve()
PUBLIC_FILES = {"index.html", "design.html", "404.html", "robots.txt", "sitemap.xml"}

# 留言库放在 instance/ 下：Render 的免费实例磁盘是临时的，重启会丢；
# PythonAnywhere 的磁盘是持久的，推荐部署在那里。
INSTANCE_DIR = BASE_DIR / "instance"
DB_PATH = Path(os.environ.get("WALL_DB", INSTANCE_DIR / "messages.db"))
TOKEN_FILE = INSTANCE_DIR / "admin_token.txt"

# 允许调用接口的站点（GitHub Pages 上的页面 + 本地调试）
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
MAX_LINKS = 2

POST_INTERVAL = 20  # 同一 IP 两次留言的最小间隔（秒）

app = Flask(__name__, static_folder=None)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 3600
app.config["JSON_AS_ASCII"] = False
app.config["JSON_SORT_KEYS"] = False


# ---------------------------------------------------------------- 数据库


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
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_ip ON messages(ip)")


def admin_token() -> str:
    """口令优先读环境变量，其次读 instance/admin_token.txt。"""
    token = os.environ.get("WALL_ADMIN_TOKEN", "").strip()
    if token:
        return token
    if TOKEN_FILE.exists():
        try:
            return TOKEN_FILE.read_text(encoding="utf-8").strip()
        except OSError:
            return ""
    return ""


def token_ok(candidate: str) -> bool:
    expected = admin_token()
    if not expected or not candidate:
        return False
    return hmac.compare_digest(candidate, expected)


def clean(text: str, limit: int) -> str:
    """去掉标签和多余空白，并截断到上限。"""
    text = re.sub(r"<[^>]*>", "", text or "")
    text = text.replace("\r\n", "\n").strip()
    return text[:limit]


# ---------------------------------------------------------------- 接口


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
    if request.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
        return cors(response)
    return response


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

    # 蜜罐填了就当成功，什么都不存，也不给机器人任何反馈
    if str(payload.get("website", "")).strip():
        return jsonify({"message": {"id": 0, "name": "", "message": "", "created_at": ""}}), 201

    name = clean(str(payload.get("name", "")), MAX_NAME)
    contact = clean(str(payload.get("contact", "")), MAX_CONTACT)
    message = clean(str(payload.get("message", "")), MAX_MESSAGE)

    if not name:
        return jsonify({"error": "留个称呼吧"}), 400
    if len(message) < 4:
        return jsonify({"error": "留言太短了，至少 4 个字"}), 400
    if len(re.findall(r"https?://|www\.", message)) > MAX_LINKS:
        return jsonify({"error": "链接有点多，先去掉几个吧"}), 400

    ip = (request.headers.get("X-Forwarded-For", request.remote_addr or "") or "").split(",")[0].strip()

    with db() as conn:
        if ip:
            last = conn.execute(
                "SELECT strftime('%s', created_at) AS ts FROM messages "
                "WHERE ip = ? ORDER BY id DESC LIMIT 1",
                (ip,),
            ).fetchone()
            if last and last["ts"] and time.time() - int(last["ts"]) < POST_INTERVAL:
                return jsonify({"error": "刚发过一条，歇口气再发"}), 429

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
    if not token_ok(request.headers.get("X-Admin-Token", "")):
        abort(403)
    with db() as conn:
        conn.execute("UPDATE messages SET hidden = 1 WHERE id = ?", (message_id,))
    return jsonify({"ok": True})


# ---------------------------------------------------------------- 管理页


ADMIN_PAGE = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>留言管理</title>
<style>
  :root {
    --bg: #f6f4ef;
    --card: #fffdf9;
    --ink: #1b1a17;
    --ink-2: #4a4741;
    --ink-3: #8a857b;
    --line: #e2ddd2;
    --accent: #df3f27;
    --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #151412;
      --card: #1d1b18;
      --ink: #f0ece4;
      --ink-2: #b8b2a6;
      --ink-3: #807a70;
      --line: #302c26;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 32px 20px 80px;
    background: var(--bg);
    color: var(--ink);
    font: 15px/1.7 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  .wrap { max-width: 960px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; gap: 14px; align-items: baseline; justify-content: space-between; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 20px; letter-spacing: 0.01em; }
  .meta { font-family: var(--mono); font-size: 11px; color: var(--ink-3); letter-spacing: .06em; }
  .actions { display: flex; gap: 10px; flex-wrap: wrap; }
  a.btn, button.btn {
    display: inline-block; padding: 7px 14px; border: 1px solid var(--line);
    background: var(--card); color: var(--ink); text-decoration: none; cursor: pointer;
    font-family: var(--mono); font-size: 11px; letter-spacing: .06em; border-radius: 0;
  }
  a.btn:hover, button.btn:hover { border-color: var(--accent); color: var(--accent); }
  .msg { padding: 18px 0; border-bottom: 1px solid var(--line); }
  .msg.hidden { opacity: .45; }
  .msg-top { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; margin-bottom: 6px; }
  .who { font-weight: 600; }
  .time, .ip { font-family: var(--mono); font-size: 11px; color: var(--ink-3); }
  .contact { font-family: var(--mono); font-size: 12px; color: var(--accent); }
  .text { margin: 0 0 10px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .empty { padding: 40px 0; color: var(--ink-3); font-size: 14px; }
  form.login { max-width: 320px; display: grid; gap: 12px; margin: 60px auto; }
  form.login input {
    width: 100%; padding: 11px 13px; border: 1px solid var(--line); background: var(--card); color: var(--ink);
    font: inherit; font-size: 14px;
  }
  form.login input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  .warn { color: var(--accent); font-size: 13px; }
  .hint { color: var(--ink-3); font-size: 12px; font-family: var(--mono); }
</style>
</head>
<body>
<div class="wrap">__BODY__</div>
</body>
</html>
"""


def render_admin(body: str, status: int = 200) -> Response:
    # 模板里全是 CSS 花括号，走 Jinja 会被当成变量，所以直接做字符串替换
    html = ADMIN_PAGE.replace("__BODY__", body)
    return Response(html, status=status, mimetype="text/html; charset=utf-8")


def local_time(value: str) -> str:
    """库里的时间是 UTC，管理页按北京时间显示。"""
    try:
        stamp = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, ValueError):
        return value or "—"
    return (stamp + timedelta(hours=8)).strftime("%Y-%m-%d %H:%M")


def login_body(message: str = "") -> str:
    tag = '<p class="warn">%s</p>' % message if message else ""
    return """
    <form class="login" method="get" action="/admin">
      <h1>留言管理</h1>
      %s
      <input type="password" name="token" placeholder="管理口令" autofocus>
      <button class="btn" type="submit">进去</button>
      <p class="hint">口令来自环境变量 WALL_ADMIN_TOKEN<br>或 instance/admin_token.txt</p>
    </form>
    """ % tag


def admin_body(rows, token: str, show_hidden: bool) -> str:
    visible = [row for row in rows if not row["hidden"]]
    link = "/admin?token=%s%s" % (token, "" if show_hidden else "&all=1")
    label = "只看公开" if show_hidden else "含已下架"
    head = (
        '<header><div><h1>留言管理</h1>'
        '<p class="meta">%d 条公开 / %d 条总计</p></div>'
        '<div class="actions">'
        '<a class="btn" href="/admin/export.csv?token=%s">导出 CSV</a>'
        '<a class="btn" href="%s">%s</a>'
        '<a class="btn" href="/">回站点</a>'
        "</div></header>"
    ) % (len(visible), len(rows), token, link, label)

    if not rows:
        return head + '<p class="empty">还没有人留言。</p>'

    parts = [head]
    for row in rows:
        cls = "msg hidden" if row["hidden"] else "msg"
        if row["hidden"]:
            tail = '<span class="ip">已下架</span>'
        else:
            tail = (
                '<form method="post" action="/admin/hide/%d?token=%s" '
                'onsubmit="return confirm(\'下架这条？前台就看不到了\')">'
                '<button class="btn" type="submit">下架</button></form>'
            ) % (row["id"], token)
        contact = (
            '<span class="contact" title="只有你能看到">联系 · %s</span>' % escape(row["contact"])
            if row["contact"] else ""
        )
        parts.append(
            '<article class="%s">'
            '<div class="msg-top"><span class="who">%s</span>'
            '<span class="time">#%d · %s</span>%s'
            '<span class="ip">%s</span>%s</div>'
            '<p class="text">%s</p></article>'
            % (
                cls,
                escape(row["name"]),
                row["id"],
                local_time(row["created_at"]),
                contact,
                escape(row["ip"] or "—"),
                tail,
                escape(row["message"]),
            )
        )
    return "".join(parts)


@app.get("/admin")
def admin_home():
    if not admin_token():
        return render_admin(
            "<h1>还没设口令</h1><p class=\"hint\">设置环境变量 WALL_ADMIN_TOKEN，"
            "或在 instance/ 下新建 admin_token.txt 写一行口令。</p>", 500
        )
    token = request.args.get("token", "")
    if not token_ok(token):
        return render_admin(login_body("口令不对。" if token else ""), 401)

    show_hidden = request.args.get("all") == "1"
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM messages %s ORDER BY id DESC LIMIT 300"
            % ("" if show_hidden else "WHERE hidden = 0")
        ).fetchall()
    return render_admin(admin_body(rows, token, show_hidden))


@app.post("/admin/hide/<int:message_id>")
def admin_hide(message_id: int):
    token = request.args.get("token", "")
    if not token_ok(token):
        abort(403)
    with db() as conn:
        conn.execute("UPDATE messages SET hidden = 1 WHERE id = ?", (message_id,))
    return redirect("/admin?token=%s&all=1" % token)


@app.get("/admin/export.csv")
def admin_export():
    token = request.args.get("token", "")
    if not token_ok(token):
        abort(403)
    with db() as conn:
        rows = conn.execute("SELECT * FROM messages ORDER BY id DESC").fetchall()

    buf = io.StringIO()
    buf.write("\ufeff")  # Excel 认 BOM，中文不乱码
    writer = csv.writer(buf)
    writer.writerow(["id", "时间(UTC)", "称呼", "联系方式", "留言", "已下架", "IP"])
    for row in rows:
        writer.writerow([
            row["id"], row["created_at"], row["name"], row["contact"],
            row["message"], row["hidden"], row["ip"],
        ])
    return Response(
        buf.getvalue(),
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="messages.csv"'},
    )


# ---------------------------------------------------------------- 静态文件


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
