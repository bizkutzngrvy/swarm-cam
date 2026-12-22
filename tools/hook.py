"""Optional local build hook. One JSON event on stdin. See docs/stack.md."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import sys
from tempfile import NamedTemporaryFile

try:
    import fcntl
except ImportError:  # Windows. Run one hook call at a time there.
    fcntl = None

BOARD = Path(__file__).resolve().parents[1] / "package" / "board"
MARK = "/* Swarm Cam build hook */\n"
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,62}\.js")
MEDIA = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.(png|jpg|jpeg|webp|webm|mp4)")
LIMITS = {"id": 58, "project": 80, "project_type": 48, "stack": 80, "feature": 120,
          "thread": 160, "platform": 80, "model": 80, "progress": 200, "state": 12,
          "question": 300, "preview": 85, "preview_label": 120}
GAP = r"(?:\s|/\*(?:[^*]|\*(?!/))*\*/|//[^\n]*\n)*"
LIST = re.compile(GAP + r"CC\.agents\(\s*(\[[^]]*\])\s*\)(?:\s*;)?" + GAP + r"(?://[^\n]*)?")


def size(text):
    """Count like the browser does, where most emoji take two."""
    return len(text.encode("utf-16-le", "surrogatepass")) // 2


def event(board, raw):
    if not isinstance(raw, dict):
        raise ValueError("Expected one JSON object")
    if raw.keys() - LIMITS.keys():
        raise ValueError("Unsupported report field")
    data = {}
    for key, limit in LIMITS.items():
        value = raw.get(key)
        if value is None and key not in ("id", "project", "thread", "state"):
            data[key] = None
        elif isinstance(value, str) and value.strip() and size(value.strip()) <= limit:
            data[key] = value.strip()
        else:
            raise ValueError(f"{key} needs text of 1 to {limit} characters")
    if not re.fullmatch("[a-z0-9][a-z0-9-]*", data["id"]):
        raise ValueError("Use a lowercase ID with letters, numbers and dashes")
    if data["state"] not in ("working", "asks", "stuck", "done", "unknown"):
        raise ValueError("Use working, asks, stuck, done or unknown for state")
    if (data["state"] == "asks") != bool(data["question"]):
        raise ValueError("Use a question exactly when state is asks")
    item = {k: data[k] for k in ("project", "project_type", "stack", "feature", "model", "state")}
    item.update(id="hook-" + data["id"], title=data["thread"], tool=data["platform"],
                doing=data["progress"], seen_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                question={"text": data["question"]} if data["question"] else None, makes=[])
    file = data["preview"]
    if file:
        folder = board / "pictures"
        if (not MEDIA.fullmatch(file) or folder.is_symlink() or (folder / file).is_symlink()
                or not (folder / file).is_file()):
            raise ValueError("preview needs a simple file name that is already in board/pictures")
        kind = "video" if file.endswith((".webm", ".mp4")) else "picture"
        item["makes"].append(dict(id=item["id"] + "-view", kind=kind,
                                  src="board/pictures/" + file,
                                  label=data["preview_label"] or item["title"][:120]))
    return item


@contextmanager
def turn(board):
    """Overlapping hook calls wait here. The system frees the lock if a call dies."""
    if fcntl is None:
        yield
        return
    handle = os.open(board, os.O_RDONLY)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield
    finally:
        os.close(handle)


def write(path, body, like):
    """Replace a file in one step and give it the permissions of another."""
    temp = NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False)
    try:
        with temp:
            temp.write(body)
        shutil.copymode(like, temp.name)
        os.replace(temp.name, path)
    except BaseException:
        os.unlink(temp.name)
        raise


def registered(source):
    """Return where the list sits in agents.js and the names in it."""
    match = LIST.fullmatch(source)
    if not match:
        raise ValueError("agents.js needs one CC.agents([...]) call and nothing else")
    try:
        names = json.loads(match[1])
    except ValueError:
        raise ValueError("agents.js needs names in double quotes with no comma after the last") from None
    if len(names) > 100:
        raise ValueError("agents.js lists more than 100 reports")
    if any(not isinstance(n, str) or not NAME.fullmatch(n) for n in names) or len(names) != len(set(names)):
        raise ValueError("agents.js has an invalid or repeated name")
    return match.span(1), names


def report(board, raw):
    """Use one owner for registration. Existing agent files are never evaluated."""
    registry = board / "agents.js"
    if board.parent.is_symlink() or board.is_symlink() or registry.is_symlink() or not registry.is_file():
        raise ValueError("Expected a local board with a regular agents.js")
    with turn(board):
        item = event(board, raw)
        name = item["id"] + ".js"
        target = board / name
        if target.is_symlink() or (target.exists() and not target.read_text(encoding="utf-8").startswith(MARK)):
            raise ValueError("That file belongs to another writer")
        source = registry.read_text(encoding="utf-8-sig")
        (start, end), names = registered(source)
        if name not in names and len(names) == 100:
            raise ValueError("The board already has 100 reports")
        write(target, MARK + "CC.thread(" + json.dumps(item, ensure_ascii=True) + ");\n", registry)
        if name not in names:
            write(registry, source[:start] + json.dumps(names + [name]) + source[end:], registry)


if __name__ == "__main__":
    try:
        data = sys.stdin.buffer.read(65537)
        if len(data) > 65536:
            raise ValueError("Report exceeds 64 KiB")
        try:
            event_data = json.loads(data.decode('utf-8-sig'))
        except (ValueError, RecursionError):
            raise ValueError("Expected a UTF-8 JSON event") from None
        report(BOARD, event_data)
    except (OSError, ValueError) as error:
        sys.exit(f"Report rejected. {error}")
