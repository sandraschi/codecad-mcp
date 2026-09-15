"""Depot: SQLite metadata + versioned part files on disk.

Layout:
  parts/<part_id>/v1.py        source
  parts/<part_id>/v1.step      BREP export
  parts/codecad.db             metadata (id, name, version, paths, volume, watertight)
"""

from __future__ import annotations

import shutil
import sqlite3
import uuid
from pathlib import Path

from codecad_mcp.config import get_settings


def _db_path() -> Path:
    return Path(get_settings().parts_dir) / "codecad.db"


def _connect() -> sqlite3.Connection:
    Path(get_settings().parts_dir).mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(_db_path())
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS parts (
            id TEXT PRIMARY KEY,
            name TEXT,
            version INTEGER,
            source_path TEXT,
            step_path TEXT,
            volume_cm3 REAL,
            watertight INTEGER,
            mass_g REAL,
            created_at TEXT
        )"""
    )
    conn.commit()
    return conn


def next_id() -> str:
    return uuid.uuid4().hex[:12]


def part_dir(part_id: str) -> Path:
    return Path(get_settings().parts_dir) / part_id


def create_part(
    name: str,
    source: str,
    meta: dict,
    source_ext: str = "py",
    step_ext: str = "step",
) -> dict:
    """Persist a new version of a part. Returns the part record."""
    part_id = next_id()
    vdir = part_dir(part_id)
    vdir.mkdir(parents=True, exist_ok=True)
    src_path = vdir / f"v1.{source_ext}"
    step_path = vdir / f"v1.{step_ext}"
    src_path.write_text(source, encoding="utf-8")
    if meta.get("step") and Path(meta["step"]).exists():
        shutil.copy2(meta["step"], step_path)
    volume = float(meta.get("volume_cm3", 0.0))
    watertight = int(bool(meta.get("watertight", False)))
    mass = float(meta.get("mass_g", 0.0))

    conn = _connect()
    conn.execute(
        "INSERT INTO parts (id, name, version, source_path, step_path, "
        "volume_cm3, watertight, mass_g, created_at) "
        "VALUES (?, ?, 1, ?, ?, ?, ?, ?, datetime('now'))",
        (part_id, name, str(src_path), str(step_path), volume, watertight, mass),
    )
    conn.commit()
    conn.close()
    rec = get_part(part_id)
    if rec is None:
        raise RuntimeError(f"part {part_id} not readable immediately after insert")
    return rec


def get_part(part_id: str) -> dict | None:
    conn = _connect()
    row = conn.execute("SELECT * FROM parts WHERE id = ?", (part_id,)).fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    d["watertight"] = bool(d["watertight"])
    return d


def list_parts(limit: int = 100) -> list[dict]:
    conn = _connect()
    rows = conn.execute("SELECT * FROM parts ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    return [{**dict(r), "watertight": bool(r["watertight"])} for r in rows]


def update_version(part_id: str, source: str, meta: dict) -> dict | None:
    """Add a new version (vN+1) of an existing part. Returns the record."""
    existing = get_part(part_id)
    if not existing:
        return None
    new_version = existing["version"] + 1
    vdir = part_dir(part_id)
    src_path = vdir / f"v{new_version}.py"
    step_path = vdir / f"v{new_version}.step"
    src_path.write_text(source, encoding="utf-8")
    if meta.get("step") and Path(meta["step"]).exists():
        shutil.copy2(meta["step"], step_path)

    conn = _connect()
    conn.execute(
        "UPDATE parts SET version = ?, source_path = ?, step_path = ?, volume_cm3 = ?, "
        "watertight = ?, mass_g = ? WHERE id = ?",
        (
            new_version,
            str(src_path),
            str(step_path),
            float(meta.get("volume_cm3", 0.0)),
            int(bool(meta.get("watertight", False))),
            float(meta.get("mass_g", 0.0)),
            part_id,
        ),
    )
    conn.commit()
    conn.close()
    return get_part(part_id)


def delete_part(part_id: str) -> bool:
    conn = _connect()
    cur = conn.execute("DELETE FROM parts WHERE id = ?", (part_id,))
    conn.commit()
    conn.close()
    vdir = part_dir(part_id)
    if vdir.exists():
        shutil.rmtree(vdir, ignore_errors=True)
    return cur.rowcount > 0


def read_source(part_id: str) -> str | None:
    rec = get_part(part_id)
    if not rec:
        return None
    p = Path(rec["source_path"])
    return p.read_text(encoding="utf-8") if p.exists() else None
