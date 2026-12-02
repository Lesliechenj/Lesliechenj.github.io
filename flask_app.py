import mimetypes
from pathlib import Path, PurePosixPath

from flask import Flask, abort, send_from_directory

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = (BASE_DIR / "assets").resolve()
PUBLIC_FILES = {"index.html", "404.html", "robots.txt", "sitemap.xml"}

app = Flask(__name__, static_folder=None)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 3600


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


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
