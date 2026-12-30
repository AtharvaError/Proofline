"""Build vercel-package/: the read-only public site, with individual contractors' names replaced by codes.   Usage: python scripts/package_vercel.py

Build the data and the website first. Deploy the folder with `vercel deploy vercel-package`. Never deploy the project folder itself: data/processed holds real names.
"""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

import duckdb
import pyarrow as pa

ROOT = Path(__file__).parent.parent
SOURCE, OUT = ROOT / "data" / "processed", ROOT / "vercel-package"
COPY = ("backend", "engine", "pipeline", "config", "docs/demo", "frontend/dist")
PRIVATE = re.compile(r"contactpoint|telephone|phone|email|fax", re.I)
squash = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())  # noqa: E731  source party IDs are built from the name

ENTRY = '''"""Vercel entry point, written by scripts/package_vercel.py."""
import os

os.environ.update(PROOFLINE_READ_ONLY="1", PROOFLINE_HOSTS="*.vercel.app")
from backend.app.main import app  # noqa: E402, F401
'''


def coder(names, others=frozenset()):
    """A function that puts codes in place of the people named in one record. `others` are squashed names of people from other records:
    a value that is exactly one of them, such as an officer's name in the office field, is withheld."""
    codes = {**names, **{squash(n): c for n, c in names.items() if squash(n)}}
    found = re.compile("|".join(rf"(?<!\w){re.escape(n)}(?!\w)" for n in sorted(names, key=len, reverse=True) if len(squash(n)) > 5) or r"(?!)", re.I)
    lower = {n.lower(): c for n, c in names.items()}

    def clean(o, key=""):
        if PRIVATE.search(key):
            return "[withheld: contact detail]"
        if isinstance(o, dict):
            return {k: clean(v, k) for k, v in o.items()}
        if isinstance(o, list):
            return [clean(v, key) for v in o]
        if not isinstance(o, str):
            return o
        return codes.get(o) or ("[name withheld]" if squash(o) in others else found.sub(lambda m: lower[m[0].lower()], o))
    return clean


def main():
    if not (SOURCE / "run.json").exists() or not (ROOT / "frontend/dist/index.html").exists():
        sys.exit("Build the data (python -m pipeline.run) and the website (npm --prefix frontend run build) first")
    keep = OUT / ".vercel"  # the link to the Vercel project
    for old in OUT.glob("*"):
        if old != keep:
            shutil.rmtree(old) if old.is_dir() else old.unlink()
    for name in COPY:
        shutil.copytree(ROOT / name, OUT / name, ignore=shutil.ignore_patterns("__pycache__"))
    (OUT / "labels").mkdir()
    shutil.copy(ROOT / "labels/accuracy.json", OUT / "labels")
    data = OUT / "data" / "processed"
    data.mkdir(parents=True)

    db = duckdb.connect()
    for f in SOURCE.glob("*.parquet"):
        db.execute(f"create table {f.stem} as select * from '{f.as_posix()}'")
    # A person's name can also be in the title or description of the same tender, so each record is cleaned with the names it holds.
    people = {}
    for ocid, name, code in db.execute("""select distinct r.ocid, n.name_raw, n.display from (select ocid, name_raw from bid union select ocid, name_raw from award) x
            join raw_record r using (ocid) join name n on n.name_raw = x.name_raw and n.source = r.source where n.kind = 'person'""").fetchall():
        people.setdefault(ocid, {})[name] = code
    # Short ones such as "nil" are placeholders, and a firm's name is not a person's
    others = {squash(n) for n, in db.execute("select name_raw from name where kind = 'person'").fetchall() if len(squash(n)) > 5} - {
        squash(n) for n, in db.execute("select name_raw from name where kind = 'firm'").fetchall()}
    cleaners, nobody = {ocid: coder(names, others) for ocid, names in people.items()}, coder({}, others)
    coded = []
    for ocid, raw in db.execute("select ocid, raw from raw_record").fetchall():
        text = json.dumps(cleaners.get(ocid, nobody)(json.loads(raw)), ensure_ascii=False, sort_keys=True)
        if text != raw:
            coded.append((ocid, hashlib.sha256(text.encode()).hexdigest(), text))
    changed = pa.table(dict(zip(("ocid", "sha256", "raw"), map(list, zip(*coded)))))  # noqa: F841  read by DuckDB
    db.execute("update raw_record set sha256 = c.sha256, raw = c.raw from changed c where raw_record.ocid = c.ocid")
    for table in ("bid", "award"):
        db.execute(f"""update {table} set name_raw = n.display from name n, raw_record r
            where r.ocid = {table}.ocid and n.source = r.source and n.name_raw = {table}.name_raw and n.kind = 'person'""")
    # Other text columns of a tender with people in it
    has_people = pa.table({"ocid": list(people)})  # noqa: F841  read by DuckDB
    wide = ("tender", "family_membership", "cppp")  # an officer or place can carry a person's name in any tender
    for table, columns in {"tender": ("title", "description", "office", "place"), "family_membership": ("title", "description", "title_prefix", "office", "place"), "cppp": ("title",),
                           "indicator": ("calculation", "explanation", "inputs", "problems"), "ledger": ("original", "normalized", "reason")}.items():
        for c in columns:
            found = db.execute(f"select ocid, {c} from {table} where {c} is not null and ({table in wide} or ocid in (select ocid from has_people)) group by all").fetchall()
            new = [(ocid, old, cleaners.get(ocid, nobody)(old)) for ocid, old in found]
            new = [r for r in new if r[1] != r[2]]
            if new:
                texts = pa.table(dict(zip(("ocid", "old", "new"), map(list, zip(*new)))))  # noqa: F841  read by DuckDB
                db.execute(f"update {table} set {c} = x.new from texts x where x.ocid = {table}.ocid and x.old = {table}.{c}")
    # One row for each code: several spellings can share one
    db.execute("""create or replace table name as select distinct on (name_raw, source) * from (
        select case when kind = 'person' then display else name_raw end name_raw, * exclude (name_raw) from name)""")
    for f in SOURCE.glob("*.parquet"):
        db.execute(f"copy {f.stem} to '{(data / f.name).as_posix()}' (format parquet, compression zstd)")
    shutil.copy(SOURCE / "run.json", data)

    (OUT / "app.py").write_text(ENTRY, encoding="utf-8")
    (OUT / ".python-version").write_text("3.14\n")
    shutil.copy(ROOT / "requirements-app.txt", OUT / "requirements.txt")
    print(f"{len(coded):,} records coded. Ready: {OUT}")


if __name__ == "__main__":
    main()
