import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import shutil
import sqlite3
import threading
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http import HTTPStatus, cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

_SYNC_LOCK = threading.Lock()
_TURSO_SYNCED_SHA = None
IS_VERCEL = bool(os.environ.get("VERCEL"))
TURSO_URL = os.environ.get("TURSO_DATABASE_URL", "").strip()
TURSO_TOKEN = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
IS_TURSO = bool(TURSO_URL and TURSO_TOKEN)
SESSION_SECRET = os.environ.get("SESSION_SECRET", "uleam-biometrico-secret-2026").encode("utf-8")
WEB_DIR = Path(__file__).resolve().parent
SQL_PATH = WEB_DIR.parent / "Biometrico.sql"
STATIC_DIR = WEB_DIR / "static"
RUNTIME_DIR = Path("/tmp/uleam_biometrico") if IS_VERCEL else WEB_DIR
DB_PATH = RUNTIME_DIR / "biometrico.db"
SYNC_STATE_PATH = RUNTIME_DIR / ".sql_sync_state.json"
FOTOS_DIR = (RUNTIME_DIR / "fotos") if IS_VERCEL else (STATIC_DIR / "fotos")
FACES_PATH = RUNTIME_DIR / "faces.json"


def _ensure_runtime_files():
    if not IS_VERCEL:
        return
    RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
    if not DB_PATH.exists() and (WEB_DIR / "biometrico.db").exists():
        shutil.copy2(WEB_DIR / "biometrico.db", DB_PATH)
    if not FACES_PATH.exists() and (WEB_DIR / "faces.json").exists():
        shutil.copy2(WEB_DIR / "faces.json", FACES_PATH)
    if not FOTOS_DIR.exists() and (STATIC_DIR / "fotos").exists():
        shutil.copytree(STATIC_DIR / "fotos", FOTOS_DIR, dirs_exist_ok=True)


def _sign_session(user: dict) -> str:
    payload = base64.urlsafe_b64encode(json.dumps(user, ensure_ascii=False).encode("utf-8")).decode("ascii")
    sig = hmac.new(SESSION_SECRET, payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def _verify_session(token: str):
    if not token or "." not in token:
        return None
    payload, sig = token.rsplit(".", 1)
    expected = hmac.new(SESSION_SECRET, payload.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        return json.loads(base64.urlsafe_b64decode(payload.encode("ascii")).decode("utf-8"))
    except Exception:
        return None

CATALOG_CONFIG = {
    "area": ("AREA", "IDAREA"),
    "carrera": ("CARRERA", "IDCARRERA"),
    "extension_facultad": ("EXTENSION_FACULTAD", "IDEXTENFACU"),
    "rol": ("ROL", "IDROL"),
    "semestre": ("SEMESTRE", "IDSEMESTRE"),
    "tipo_biometrico": ("TIPO_BIOMETRICO", "IDTBIOMETRICO"),
    "estado_biometrico": ("ESTADO_BIOMETRICO", "IDESTADO"),
    "punto_de_acceso": ("PUNTO_DE_ACCESO", "IDPACCESO"),
    "credencial_biometrica": ("CREDENCIAL_BIOMETRICA", "IDCREDENCIAL"),
    "usuario_ti": ("USUARIO_TI", "CIPERSONA"),
}

RESOURCE_TABLE_MAP = {
    "personas": "PERSONA",
    "biometricos": "BIOMETRICO",
    "accesos": "DETALLESBIOMETRICO",
    "reportes": "REPORTE_MENSUAL",
}


def _split_tokens(text: str, sep: str) -> list[str]:
    out, buf, depth, in_s, in_d = [], [], 0, False, False
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "'" and not in_d:
            if in_s and i + 1 < len(text) and text[i + 1] == "'":
                buf.append("''")
                i += 2
                continue
            in_s = not in_s
        elif ch == '"' and not in_s:
            in_d = not in_d
        elif not in_s and not in_d:
            if sep == "," and ch == "(":
                depth += 1
            elif sep == "," and ch == ")":
                depth = max(0, depth - 1)
            elif ch == sep and depth == 0:
                part = "".join(buf).strip()
                if part:
                    out.append(part)
                buf = []
                i += 1
                continue
        buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        out.append(tail)
    return out


def _map_type(col_type: str) -> str:
    t = col_type.upper()
    if any(k in t for k in ("INT", "BOOL")):
        return "INTEGER"
    if any(k in t for k in ("DECIMAL", "NUMERIC", "FLOAT", "DOUBLE", "REAL")):
        return "REAL"
    return "TEXT"


def parse_mysql_to_sqlite(sql_text: str):
    cleaned = re.sub(r"/\*.*?\*/|--[^\n]*", "", sql_text, flags=re.S)
    tables, order, inserts = {}, [], []

    create_re = re.compile(r"^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`\"]?(\w+)[`\"]?\s*\((.*)\)\s*$", re.I | re.S)
    fk_re = re.compile(
        r"^ALTER\s+TABLE\s+[`\"]?(\w+)[`\"]?\s+ADD\s+(?:CONSTRAINT\s+[`\"]?\w+[`\"]?\s+)?"
        r"FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+[`\"]?(\w+)[`\"]?\s*\(([^)]+)\)"
        r"(?:\s+ON\s+DELETE\s+(RESTRICT|CASCADE|SET\s+NULL|NO\s+ACTION))?"
        r"(?:\s+ON\s+UPDATE\s+(RESTRICT|CASCADE|SET\s+NULL|NO\s+ACTION))?",
        re.I | re.S,
    )

    for stmt in _split_tokens(cleaned, ";"):
        if m := create_re.match(stmt):
            tname = m.group(1).upper()
            tables[tname] = {"body": m.group(2).strip(), "fks": []}
            if tname not in order:
                order.append(tname)
        elif m := fk_re.match(stmt):
            tname, ref = m.group(1).upper(), m.group(3).upper()
            on_del = f" ON DELETE {m.group(5).upper()}" if m.group(5) else ""
            on_upd = f" ON UPDATE {m.group(6).upper()}" if m.group(6) else ""
            if tname in tables:
                tables[tname]["fks"].append(f"FOREIGN KEY ({m.group(2).strip()}) REFERENCES {ref} ({m.group(4).strip()}){on_del}{on_upd}")
        elif re.match(r"^INSERT\s+INTO\s+", stmt, re.I):
            inserts.append(stmt)

    ddls = []
    for tname in order:
        lines, auto_cols = [], set()
        raw_items = _split_tokens(tables[tname]["body"], ",")
        for raw in raw_items:
            if re.match(r"^(KEY|INDEX)\b", raw, re.I):
                continue
            if m_pk := re.match(r"^PRIMARY\s+KEY\s*\(([^)]+)\)$", raw, re.I):
                pk_col = m_pk.group(1).strip().upper()
                if pk_col in auto_cols:
                    lines = [
                        f"{pk_col} INTEGER PRIMARY KEY AUTOINCREMENT" if ln.upper().startswith(f"{pk_col} ") else ln
                        for ln in lines
                    ]
                    continue
                lines.append(raw)
            elif re.match(r"^(PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|CONSTRAINT)\b", raw, re.I):
                lines.append(raw)
            elif m := re.match(r"^([`\"]?\w+[`\"]?)\s+([a-zA-Z]+(?:\s*\([^)]*\))?)(.*)$", raw, re.I | re.S):
                col = m.group(1).strip('`"')
                if re.search(r"\bAUTO_INCREMENT\b", m.group(3), re.I):
                    auto_cols.add(col.upper())
                rest = re.sub(r"\bAUTO_INCREMENT\b", "", m.group(3), flags=re.I).strip()
                lines.append(f"{col} {_map_type(m.group(2))} {rest}".strip())
            else:
                lines.append(raw)
        lines.extend(fk for fk in tables[tname]["fks"] if re.search(r"REFERENCES\s+(\w+)", fk, re.I).group(1).upper() in tables)
        ddls.append(f"CREATE TABLE {tname} (\n    " + ",\n    ".join(lines) + "\n);")
    return order, ddls, inserts


class TursoRow(dict):
    def __init__(self, cols, values):
        super().__init__(zip(cols, values))
        self._vals = values

    def __getitem__(self, key):
        return self._vals[key] if isinstance(key, int) else super().__getitem__(key)


class TursoCursor:
    def __init__(self, cols=None, rows=None):
        self.description = [(c,) for c in (cols or [])]
        self._rows = [TursoRow(cols, r) for r in (rows or [])]
        self._idx = 0

    def fetchall(self):
        return self._rows

    def __iter__(self):
        return iter(self._rows)

    def fetchone(self):
        if self._idx >= len(self._rows):
            return None
        row = self._rows[self._idx]
        self._idx += 1
        return row


class TursoConnection:
    def __init__(self, url: str, token: str):
        self.endpoint = url.replace("libsql://", "https://").rstrip("/") + "/v2/pipeline"
        self.token = token

    @staticmethod
    def _encode_arg(v):
        if v is None:
            return {"type": "null"}
        if isinstance(v, bool):
            return {"type": "integer", "value": "1" if v else "0"}
        if isinstance(v, int):
            return {"type": "integer", "value": str(v)}
        if isinstance(v, float):
            return {"type": "float", "value": v}
        return {"type": "text", "value": str(v)}

    @staticmethod
    def _decode_val(cell):
        t = cell.get("type")
        if t == "null":
            return None
        if t == "integer":
            return int(cell["value"])
        if t == "float":
            return float(cell["value"])
        return cell.get("value")

    def _pipeline(self, stmts):
        reqs = [{"type": "execute", "stmt": s} for s in stmts] + [{"type": "close"}]
        req = urllib.request.Request(
            self.endpoint,
            data=json.dumps({"requests": reqs}).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        out = []
        for res in data.get("results", []):
            if res.get("type") == "error":
                msg = res.get("error", {}).get("message", "Error Turso")
                if any(k in msg.upper() for k in ("UNIQUE", "FOREIGN KEY", "CONSTRAINT")):
                    raise sqlite3.IntegrityError(msg)
                raise sqlite3.OperationalError(msg)
            if res.get("type") == "ok" and res.get("response", {}).get("type") == "execute":
                r = res["response"]["result"]
                cols = [c["name"] for c in r.get("cols", [])]
                rows = [[self._decode_val(c) for c in row] for row in r.get("rows", [])]
                out.append(TursoCursor(cols, rows))
        return out

    def execute(self, sql, params=()):
        stmt = {"sql": sql}
        if params:
            stmt["args"] = [self._encode_arg(p) for p in params]
        return self._pipeline([stmt])[0]

    def executemany(self, sql, seq):
        stmts = [{"sql": sql, "args": [self._encode_arg(p) for p in params]} for params in seq]
        if stmts:
            self._pipeline(stmts)

    def commit(self):
        pass

    def close(self):
        pass


def _sync_turso(force=False) -> bool:
    global _TURSO_SYNCED_SHA
    if not SQL_PATH.exists():
        return False
    raw_bytes = SQL_PATH.read_bytes()
    sha = hashlib.sha256(raw_bytes).hexdigest()
    if not force and _TURSO_SYNCED_SHA == sha:
        return False
    conn = TursoConnection(TURSO_URL, TURSO_TOKEN)
    res_list = conn._pipeline([
        {"sql": "CREATE TABLE IF NOT EXISTS _META_SYNC (ID INTEGER PRIMARY KEY, SHA256 TEXT);"},
        {"sql": "CREATE TABLE IF NOT EXISTS _BIOMETRIC_FACES (CIPERSONA TEXT PRIMARY KEY, PHOTO_B64 TEXT, DESCRIPTOR TEXT);"},
        {"sql": "SELECT SHA256 FROM _META_SYNC WHERE ID=1"},
    ])
    row = res_list[2].fetchone()
    if not force and row and row[0] == sha:
        _TURSO_SYNCED_SHA = sha
        return False

    sql_text = raw_bytes.decode("utf-8", errors="replace")
    order, ddls, inserts = parse_mysql_to_sqlite(sql_text)
    if not ddls:
        return False

    stmts = [{"sql": "PRAGMA foreign_keys = OFF;"}]
    for tname in order:
        stmts.append({"sql": f"DROP TABLE IF EXISTS {tname};"})
    for ddl in ddls:
        stmts.append({"sql": ddl})
    for ins in inserts:
        stmts.append({"sql": ins})
    stmts.append({"sql": "INSERT OR REPLACE INTO _META_SYNC (ID, SHA256) VALUES (1, ?);", "args": [TursoConnection._encode_arg(sha)]})
    conn._pipeline(stmts)
    _TURSO_SYNCED_SHA = sha

    # Seed initial bundled faces if _BIOMETRIC_FACES is empty
    cnt = conn.execute("SELECT COUNT(*) FROM _BIOMETRIC_FACES").fetchone()[0]
    if cnt == 0 and (WEB_DIR / "faces.json").exists():
        faces = json.loads((WEB_DIR / "faces.json").read_text(encoding="utf-8"))
        face_stmts = []
        for ci, info in faces.items():
            fp = STATIC_DIR / "fotos" / f"{ci}.jpg"
            b64 = base64.b64encode(fp.read_bytes()).decode("ascii") if fp.is_file() else ""
            face_stmts.append({
                "sql": "INSERT OR REPLACE INTO _BIOMETRIC_FACES (CIPERSONA, PHOTO_B64, DESCRIPTOR) VALUES (?, ?, ?)",
                "args": [TursoConnection._encode_arg(ci), TursoConnection._encode_arg(b64), TursoConnection._encode_arg(json.dumps(info.get("descriptor") or []))],
            })
        if face_stmts:
            conn._pipeline(face_stmts)
    return True


def sync_from_sql(force=False) -> bool:
    if IS_TURSO:
        with _SYNC_LOCK:
            return _sync_turso(force=force)
    _ensure_runtime_files()
    if not SQL_PATH.exists():
        return False
    with _SYNC_LOCK:
        raw_bytes = SQL_PATH.read_bytes()
        sha = hashlib.sha256(raw_bytes).hexdigest()
        if not force and DB_PATH.exists() and SYNC_STATE_PATH.exists():
            try:
                if json.loads(SYNC_STATE_PATH.read_text(encoding="utf-8")).get("sha256") == sha:
                    return False
            except Exception:
                pass

        sql_text = raw_bytes.decode("utf-8", errors="replace")
        order, ddls, inserts = parse_mysql_to_sqlite(sql_text)
        if not ddls:
            return False

        sql_manages_data = bool(inserts) or (DATA_MARKER in sql_text)
        backup = {}
        if not sql_manages_data and DB_PATH.exists():
            old = sqlite3.connect(DB_PATH)
            old.row_factory = sqlite3.Row
            try:
                for (t,) in old.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"):
                    cols = [r[1] for r in old.execute(f"PRAGMA table_info({t})")]
                    backup[t.upper()] = (cols, [dict(r) for r in old.execute(f"SELECT * FROM {t}")])
            except Exception:
                backup = {}
            finally:
                old.close()

        tmp_db = DB_PATH.with_suffix(".db.tmp")
        if tmp_db.exists():
            tmp_db.unlink()

        conn = sqlite3.connect(tmp_db)
        try:
            conn.execute("PRAGMA foreign_keys = OFF;")
            for ddl in ddls:
                conn.execute(ddl)

            if sql_manages_data:
                for ins in inserts:
                    try:
                        conn.execute(ins)
                    except sqlite3.IntegrityError:
                        pass
            else:
                for tname in order:
                    if tname in backup and backup[tname][1]:
                        old_cols, old_rows = backup[tname]
                        new_cols = {r[1].upper() for r in conn.execute(f"PRAGMA table_info({tname})")}
                        common = [c for c in old_cols if c.upper() in new_cols]
                        if common:
                            sql_ins = f"INSERT OR IGNORE INTO {tname} ({','.join(common)}) VALUES ({','.join('?' * len(common))})"
                            conn.executemany(sql_ins, [[r[c] for c in common] for r in old_rows])

            conn.commit()
        except Exception:
            conn.close()
            if tmp_db.exists():
                tmp_db.unlink()
            return False
        conn.close()

        tmp_db.replace(DB_PATH)
        SYNC_STATE_PATH.write_text(json.dumps({"sha256": sha}), encoding="utf-8")
        return True


DATA_MARKER = "-- === DATOS (INSERT) ==="


def _sql_literal(val) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, (int, float)):
        return str(val)
    return "'" + str(val).replace("'", "''") + "'"


def export_inserts_to_sql(conn):
    if IS_VERCEL or IS_TURSO or not SQL_PATH.exists():
        return
    raw_sql = SQL_PATH.read_text(encoding="utf-8", errors="replace")
    base_sql = raw_sql.split(DATA_MARKER)[0].rstrip()

    order, _, _ = parse_mysql_to_sqlite(base_sql)
    existing = {r[0].upper() for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    lines = [DATA_MARKER]
    for tname in order:
        if tname not in existing:
            continue
        rows = conn.execute(f"SELECT * FROM {tname}").fetchall()
        if not rows:
            continue
        cols = [d[0] for d in conn.execute(f"SELECT * FROM {tname} LIMIT 0").description]
        col_list = ", ".join(cols)
        for row in rows:
            vals = ", ".join(_sql_literal(row[i]) for i in range(len(cols)))
            lines.append(f"INSERT INTO {tname} ({col_list}) VALUES ({vals});")

    new_sql = base_sql + "\n\n" + "\n".join(lines) + "\n"
    SQL_PATH.write_text(new_sql, encoding="utf-8")
    sha = hashlib.sha256(SQL_PATH.read_bytes()).hexdigest()
    SYNC_STATE_PATH.write_text(json.dumps({"sha256": sha}), encoding="utf-8")


def get_connection():
    sync_from_sql()
    if IS_TURSO:
        return TursoConnection(TURSO_URL, TURSO_TOKEN)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def rows_to_dicts(rows):
    return [dict(r) for r in rows]


def _safe_count(conn, existing, table, where=""):
    return conn.execute(f"SELECT COUNT(*) FROM {table} {where}").fetchone()[0] if table in existing else 0


def _safe_query(conn, sql, params=()):
    try:
        return rows_to_dicts(conn.execute(sql, params).fetchall())
    except sqlite3.OperationalError:
        return []


class BiometricoHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _get_session_token(self):
        raw = self.headers.get("Cookie", "")
        if not raw:
            return None
        jar = cookies.SimpleCookie()
        try:
            jar.load(raw)
        except Exception:
            return None
        morsel = jar.get("biometrico_session")
        return morsel.value if morsel else None

    def _require_auth(self):
        user = _verify_session(self._get_session_token())
        if not user:
            self._send_error_json("No autorizado. Inicia sesión como administrador TI.", HTTPStatus.UNAUTHORIZED)
            return None
        return user

    def _send_json(self, data, status=HTTPStatus.OK, extra_headers=None):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra_headers or []):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_error_json(self, message, status=HTTPStatus.BAD_REQUEST):
        self._send_json({"error": message}, status=status)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        return json.loads(self.rfile.read(length).decode("utf-8")) if length else {}

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/"):
            self._handle_api_get(parsed.path, urllib.parse.parse_qs(parsed.query))
            return
        if parsed.path.startswith("/fotos/"):
            fname = Path(parsed.path).name
            content = None
            if IS_TURSO:
                ci = Path(fname).stem
                conn = get_connection()
                row = conn.execute("SELECT PHOTO_B64 FROM _BIOMETRIC_FACES WHERE CIPERSONA=?", (ci,)).fetchone()
                if row and row[0]:
                    content = base64.b64decode(row[0])
            if content is None:
                _ensure_runtime_files()
                fp = (FOTOS_DIR / fname)
                if not fp.is_file():
                    fp = STATIC_DIR / "fotos" / fname
                if fp.is_file():
                    content = fp.read_bytes()
            if content is not None:
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(content)))
                self.send_header("Cache-Control", "public, max-age=300")
                self.end_headers()
                self.wfile.write(content)
                return
        rel = "index.html" if parsed.path in ("/", "") else parsed.path.lstrip("/")
        fp = (STATIC_DIR / rel).resolve()
        if not str(fp).startswith(str(STATIC_DIR.resolve())) or not fp.is_file():
            fp = STATIC_DIR / "index.html"
        mime, _ = mimetypes.guess_type(str(fp))
        content = fp.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{mime or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        self._handle_api_write("POST", urllib.parse.urlparse(self.path).path)

    def do_PUT(self):
        self._handle_api_write("PUT", urllib.parse.urlparse(self.path).path)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        cascade = urllib.parse.parse_qs(parsed.query).get("cascade", ["false"])[0].lower() == "true"
        self._handle_api_delete(parsed.path, cascade=cascade)

    def _build_bootstrap(self, conn, existing):
        queries = {}
        if "PERSONA" in existing:
            p_cols, p_joins = ["p.*"], []
            for tbl, alias, col, fk in [
                ("ROL", "r", "NOMBREROL", "IDROL"),
                ("SEMESTRE", "s", "NOMBRESEMESTRE", "IDSEMESTRE"),
                ("CARRERA", "c", "NOMBRECARRERA", "IDCARRERA"),
                ("EXTENSION_FACULTAD", "ef", "NOMBREEXTENFACU", "IDEXTENFACU"),
                ("CREDENCIAL_BIOMETRICA", "cb", "NOMBREPERSONAASIGNADA", "IDCREDENCIAL"),
            ]:
                if tbl in existing:
                    p_cols.append(f"{alias}.{col}")
                    p_joins.append(f"LEFT JOIN {tbl} {alias} ON {alias}.{fk} = p.{fk}")
            queries["personas"] = f"SELECT {', '.join(p_cols)} FROM PERSONA p {' '.join(p_joins)} ORDER BY p.APELLIDOPERSONA, p.NOMBREPERSONA"

        if "BIOMETRICO" in existing:
            b_cols = ["b.*"]
            b_joins = []
            if "TIPO_BIOMETRICO" in existing:
                b_cols.extend(["t.NOMBRETBIOMETRICO", "t.DESCTBIOMETRICO"])
                b_joins.append("LEFT JOIN TIPO_BIOMETRICO t ON t.IDTBIOMETRICO = b.IDTBIOMETRICO")
            if "ESTADO_BIOMETRICO" in existing:
                b_cols.extend(["e.NOMBREESTADO", "e.DESCRIPCION AS DESCESTADO"])
                b_joins.append("LEFT JOIN ESTADO_BIOMETRICO e ON e.IDESTADO = b.IDESTADO")
            queries["biometricos"] = f"SELECT {', '.join(b_cols)} FROM BIOMETRICO b {' '.join(b_joins)} ORDER BY b.IDBIOMETRICO"

        if "DETALLESBIOMETRICO" in existing:
            d_cols, d_joins = ["d.*"], []
            if "PERSONA" in existing:
                d_cols.extend(["p.NOMBREPERSONA", "p.APELLIDOPERSONA"])
                d_joins.append("LEFT JOIN PERSONA p ON p.CIPERSONA = d.CIPERSONA")
            if "BIOMETRICO" in existing:
                d_joins.append("LEFT JOIN BIOMETRICO b ON b.IDBIOMETRICO = d.IDBIOMETRICO")
                if "TIPO_BIOMETRICO" in existing:
                    d_cols.append("tb.NOMBRETBIOMETRICO")
                    d_joins.append("LEFT JOIN TIPO_BIOMETRICO tb ON tb.IDTBIOMETRICO = b.IDTBIOMETRICO")
                if "ESTADO_BIOMETRICO" in existing:
                    d_cols.append("eb.NOMBREESTADO")
                    d_joins.append("LEFT JOIN ESTADO_BIOMETRICO eb ON eb.IDESTADO = b.IDESTADO")
            if "PUNTO_DE_ACCESO" in existing:
                d_cols.append("pa.NOMBREPACCESO")
                d_joins.append("LEFT JOIN PUNTO_DE_ACCESO pa ON pa.IDPACCESO = d.IDPACCESO")
            queries["accesos"] = f"SELECT {', '.join(d_cols)} FROM DETALLESBIOMETRICO d {' '.join(d_joins)} ORDER BY d.rowid DESC"

        if "REPORTE_MENSUAL" in existing:
            queries["reportes"] = "SELECT * FROM REPORTE_MENSUAL ORDER BY NROREPORTE DESC"

        for key, (tbl, pk) in CATALOG_CONFIG.items():
            if tbl not in existing:
                continue
            if key == "carrera" and "AREA" in existing:
                queries[f"cat:{key}"] = "SELECT c.*, a.NOMBREAREA FROM CARRERA c LEFT JOIN AREA a ON a.IDAREA = c.IDAREA ORDER BY c.IDCARRERA"
            else:
                queries[f"cat:{key}"] = f"SELECT * FROM {tbl} ORDER BY {pk}"

        if IS_TURSO:
            queries["faces_rows"] = "SELECT CIPERSONA, DESCRIPTOR FROM _BIOMETRIC_FACES"

        keys = list(queries.keys())
        results = {}
        if IS_TURSO and keys:
            cursors = conn._pipeline([{"sql": queries[k]} for k in keys])
            for k, cur in zip(keys, cursors):
                results[k] = rows_to_dicts(cur.fetchall())
        else:
            for k in keys:
                results[k] = _safe_query(conn, queries[k])

        personas = results.get("personas", [])
        biometricos = results.get("biometricos", [])
        accesos = results.get("accesos", [])
        reportes = results.get("reportes", [])
        catalogos = {k[4:]: v for k, v in results.items() if k.startswith("cat:")}

        if IS_TURSO:
            faces = {r["CIPERSONA"]: {"photo": f"/fotos/{r['CIPERSONA']}.jpg", "descriptor": json.loads(r.get("DESCRIPTOR") or "[]")} for r in results.get("faces_rows", [])}
        else:
            _ensure_runtime_files()
            faces = json.loads(FACES_PATH.read_text(encoding="utf-8")) if FACES_PATH.exists() else {}

        est_counts = {}
        for b in biometricos:
            est_counts[b.get("IDESTADO")] = est_counts.get(b.get("IDESTADO"), 0) + 1
        por_estado = [
            {"IDESTADO": e["IDESTADO"], "NOMBREESTADO": e["NOMBREESTADO"], "TOTAL": est_counts.get(e["IDESTADO"], 0)}
            for e in catalogos.get("estado_biometrico", [])
        ]

        tip_counts = {}
        for b in biometricos:
            tip_counts[b.get("IDTBIOMETRICO")] = tip_counts.get(b.get("IDTBIOMETRICO"), 0) + 1
        por_tipo = sorted(
            [
                {"IDTBIOMETRICO": t["IDTBIOMETRICO"], "NOMBRETBIOMETRICO": t["NOMBRETBIOMETRICO"], "TOTAL": tip_counts.get(t["IDTBIOMETRICO"], 0)}
                for t in catalogos.get("tipo_biometrico", [])
            ],
            key=lambda x: x["TOTAL"],
            reverse=True,
        )

        dashboard = {
            "counts": {
                "personas": len(personas),
                "biometricos": len(biometricos),
                "biometricos_activos": sum(1 for b in biometricos if b.get("IDESTADO") == 1),
                "puntos_acceso": len(catalogos.get("punto_de_acceso", [])),
                "detalles": len(accesos),
                "reportes": len(reportes),
                "credenciales": len(catalogos.get("credencial_biometrica", [])),
                "carreras": len(catalogos.get("carrera", [])),
            },
            "por_estado": por_estado,
            "por_tipo": por_tipo,
            "ultimos_accesos": accesos[:8],
        }

        return {
            "table_count": len(existing),
            "dashboard": dashboard,
            "personas": personas,
            "biometricos": biometricos,
            "accesos": accesos,
            "reportes": reportes,
            "catalogos": catalogos,
            "faces": faces,
        }

    def _ecuador_now(self):
        return datetime.now(timezone(timedelta(hours=-5)))

    def _generate_consolidated_report(self, conn, existing, tipo="MANUAL", obs_extra=""):
        if "REPORTE_MENSUAL" not in existing:
            return None
        now = self._ecuador_now()
        total_accesos = 0
        personas_unicas = 0
        puntos_txt = ""
        if "DETALLESBIOMETRICO" in existing:
            total_accesos = conn.execute("SELECT COUNT(*) FROM DETALLESBIOMETRICO").fetchone()[0]
            personas_unicas = conn.execute("SELECT COUNT(DISTINCT CIPERSONA) FROM DETALLESBIOMETRICO").fetchone()[0]
            if "PUNTO_DE_ACCESO" in existing:
                top_pts = conn.execute(
                    "SELECT COALESCE(pa.NOMBREPACCESO, d.IDPACCESO) AS PT, COUNT(*) AS C FROM DETALLESBIOMETRICO d LEFT JOIN PUNTO_DE_ACCESO pa ON pa.IDPACCESO = d.IDPACCESO GROUP BY PT ORDER BY C DESC LIMIT 3"
                ).fetchall()
                if top_pts:
                    puntos_txt = " · Puntos: " + ", ".join(f"{r[0]} ({r[1]})" for r in top_pts)
        periodo = now.strftime("%Y-%m")
        fecha = now.strftime("%Y-%m-%d %H:%M:%S")
        alcance = f"Todos ({personas_unicas} personas)"
        obs = f"Consolidado {tipo.lower()}: {total_accesos} accesos de {personas_unicas} personas{puntos_txt}"
        if obs_extra:
            obs = f"{obs} | {obs_extra}"
        conn.execute(
            "INSERT INTO REPORTE_MENSUAL (PERIODO, TIPO, FECHAREPORTE, TOTALACCESOS, OBSERVACIONESREPORTE, NOMBREPERSONAACCESO) VALUES (?, ?, ?, ?, ?, ?)",
            (periodo, tipo, fecha, total_accesos, obs[:500], alcance),
        )
        conn.commit()
        with _SYNC_LOCK:
            export_inserts_to_sql(conn)
        return {"PERIODO": periodo, "TIPO": tipo, "TOTALACCESOS": total_accesos}

    def _ensure_monthly_auto_report(self, conn, existing):
        if "REPORTE_MENSUAL" not in existing:
            return
        now = self._ecuador_now()
        if now.day != 1:
            return
        periodo = now.strftime("%Y-%m")
        already = conn.execute(
            "SELECT 1 FROM REPORTE_MENSUAL WHERE PERIODO=? AND TIPO='AUTOMATICO'", (periodo,)
        ).fetchone()
        if not already:
            self._generate_consolidated_report(conn, existing, tipo="AUTOMATICO")

    def _handle_api_get(self, path, query):
        if path == "/api/reportes/auto":
            conn = get_connection()
            try:
                existing = {r[0].upper() for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'")}
                self._ensure_monthly_auto_report(conn, existing)
                return self._send_json({"ok": True})
            finally:
                conn.close()
        if path == "/api/auth/me":
            user = _verify_session(self._get_session_token())
            if not user:
                return self._send_json({"authenticated": False}, HTTPStatus.UNAUTHORIZED)
            return self._send_json({"authenticated": True, "user": user})
        if not self._require_auth():
            return
        conn = get_connection()
        try:
            existing = {r[0].upper() for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'")}

            if path == "/api/bootstrap":
                self._ensure_monthly_auto_report(conn, existing)
                return self._send_json(self._build_bootstrap(conn, existing))

            if path == "/api/schema":
                tables = []
                for tname in sorted(existing):
                    tables.append({
                        "name": tname,
                        "columns": rows_to_dicts(conn.execute(f"PRAGMA table_info({tname})").fetchall()),
                        "foreign_keys": rows_to_dicts(conn.execute(f"PRAGMA foreign_key_list({tname})").fetchall()),
                        "count": conn.execute(f"SELECT COUNT(*) FROM {tname}").fetchone()[0],
                    })
                return self._send_json({"tables": tables})

            if path.startswith("/api/table/"):
                tname = urllib.parse.unquote(path.split("/api/table/")[1]).strip("/").upper()
                if tname not in existing:
                    return self._send_error_json("Tabla no encontrada", HTTPStatus.NOT_FOUND)
                return self._send_json(rows_to_dicts(conn.execute(f"SELECT * FROM {tname}").fetchall()))

            if path == "/api/dashboard":
                counts = {
                    "personas": _safe_count(conn, existing, "PERSONA"),
                    "biometricos": _safe_count(conn, existing, "BIOMETRICO"),
                    "biometricos_activos": _safe_count(conn, existing, "BIOMETRICO", "WHERE IDESTADO = 1"),
                    "puntos_acceso": _safe_count(conn, existing, "PUNTO_DE_ACCESO"),
                    "detalles": _safe_count(conn, existing, "DETALLESBIOMETRICO"),
                    "reportes": _safe_count(conn, existing, "REPORTE_MENSUAL"),
                    "credenciales": _safe_count(conn, existing, "CREDENCIAL_BIOMETRICA"),
                    "carreras": _safe_count(conn, existing, "CARRERA"),
                }
                por_estado = _safe_query(conn, "SELECT e.IDESTADO, e.NOMBREESTADO, COUNT(b.IDBIOMETRICO) AS TOTAL FROM ESTADO_BIOMETRICO e LEFT JOIN BIOMETRICO b ON b.IDESTADO = e.IDESTADO GROUP BY e.IDESTADO, e.NOMBREESTADO ORDER BY e.IDESTADO")
                por_tipo = _safe_query(conn, "SELECT t.IDTBIOMETRICO, t.NOMBRETBIOMETRICO, COUNT(b.IDBIOMETRICO) AS TOTAL FROM TIPO_BIOMETRICO t LEFT JOIN BIOMETRICO b ON b.IDTBIOMETRICO = t.IDTBIOMETRICO GROUP BY t.IDTBIOMETRICO, t.NOMBRETBIOMETRICO ORDER BY TOTAL DESC")
                ultimos = _safe_query(conn, "SELECT d.CIPERSONA, p.NOMBREPERSONA, p.APELLIDOPERSONA, d.IDBIOMETRICO, tb.NOMBRETBIOMETRICO, d.IDPACCESO, pa.NOMBREPACCESO, d.FECHA FROM DETALLESBIOMETRICO d LEFT JOIN PERSONA p ON p.CIPERSONA = d.CIPERSONA LEFT JOIN BIOMETRICO b ON b.IDBIOMETRICO = d.IDBIOMETRICO LEFT JOIN TIPO_BIOMETRICO tb ON tb.IDTBIOMETRICO = b.IDTBIOMETRICO LEFT JOIN PUNTO_DE_ACCESO pa ON pa.IDPACCESO = d.IDPACCESO ORDER BY d.rowid DESC LIMIT 8")
                return self._send_json({"counts": counts, "por_estado": por_estado, "por_tipo": por_tipo, "ultimos_accesos": ultimos})

            if path == "/api/personas":
                if "PERSONA" not in existing:
                    return self._send_json([])
                q = query.get("q", [""])[0].strip()
                cols, joins = ["p.*"], []
                for tbl, alias, col, fk in [
                    ("ROL", "r", "NOMBREROL", "IDROL"),
                    ("SEMESTRE", "s", "NOMBRESEMESTRE", "IDSEMESTRE"),
                    ("CARRERA", "c", "NOMBRECARRERA", "IDCARRERA"),
                    ("EXTENSION_FACULTAD", "ef", "NOMBREEXTENFACU", "IDEXTENFACU"),
                    ("CREDENCIAL_BIOMETRICA", "cb", "NOMBREPERSONAASIGNADA", "IDCREDENCIAL"),
                ]:
                    if tbl in existing:
                        cols.append(f"{alias}.{col}")
                        joins.append(f"LEFT JOIN {tbl} {alias} ON {alias}.{fk} = p.{fk}")
                sql = f"SELECT {', '.join(cols)} FROM PERSONA p {' '.join(joins)}"
                params = []
                if q:
                    like = f"%{q}%"
                    where = ["p.CIPERSONA LIKE ?", "p.NOMBREPERSONA LIKE ?", "p.APELLIDOPERSONA LIKE ?", "p.CORREOINSTITUCIONAL LIKE ?"]
                    params = [like] * 4
                    if "CARRERA" in existing:
                        where.append("c.NOMBRECARRERA LIKE ?")
                        params.append(like)
                    sql += " WHERE " + " OR ".join(where)
                return self._send_json(_safe_query(conn, sql + " ORDER BY p.APELLIDOPERSONA, p.NOMBREPERSONA", params))

            if path == "/api/biometricos":
                return self._send_json(_safe_query(conn, "SELECT b.*, t.NOMBRETBIOMETRICO, t.DESCTBIOMETRICO, e.NOMBREESTADO, e.DESCRIPCION AS DESCESTADO FROM BIOMETRICO b LEFT JOIN TIPO_BIOMETRICO t ON t.IDTBIOMETRICO = b.IDTBIOMETRICO LEFT JOIN ESTADO_BIOMETRICO e ON e.IDESTADO = b.IDESTADO ORDER BY b.IDBIOMETRICO"))

            if path == "/api/accesos":
                return self._send_json(_safe_query(conn, "SELECT d.*, p.NOMBREPERSONA, p.APELLIDOPERSONA, p.IDCREDENCIAL, tb.NOMBRETBIOMETRICO, eb.NOMBREESTADO, pa.NOMBREPACCESO FROM DETALLESBIOMETRICO d LEFT JOIN PERSONA p ON p.CIPERSONA = d.CIPERSONA LEFT JOIN BIOMETRICO b ON b.IDBIOMETRICO = d.IDBIOMETRICO LEFT JOIN TIPO_BIOMETRICO tb ON tb.IDTBIOMETRICO = b.IDTBIOMETRICO LEFT JOIN ESTADO_BIOMETRICO eb ON eb.IDESTADO = b.IDESTADO LEFT JOIN PUNTO_DE_ACCESO pa ON pa.IDPACCESO = d.IDPACCESO ORDER BY d.rowid DESC"))

            if path == "/api/reportes":
                return self._send_json(_safe_query(conn, "SELECT * FROM REPORTE_MENSUAL ORDER BY NROREPORTE DESC"))

            if path == "/api/faces":
                if IS_TURSO:
                    rows = conn.execute("SELECT CIPERSONA, DESCRIPTOR FROM _BIOMETRIC_FACES").fetchall()
                    out = {}
                    for r in rows:
                        out[r[0]] = {"photo": f"/fotos/{r[0]}.jpg", "descriptor": json.loads(r[1] or "[]")}
                    return self._send_json(out)
                _ensure_runtime_files()
                if FACES_PATH.exists():
                    try:
                        return self._send_json(json.loads(FACES_PATH.read_text(encoding="utf-8")))
                    except Exception:
                        pass
                return self._send_json({})

            if path == "/api/catalogos":
                bundle = {}
                for key, (tbl, pk) in CATALOG_CONFIG.items():
                    if tbl not in existing:
                        continue
                    if key == "carrera" and "AREA" in existing:
                        bundle[key] = _safe_query(conn, "SELECT c.*, a.NOMBREAREA FROM CARRERA c LEFT JOIN AREA a ON a.IDAREA = c.IDAREA ORDER BY c.IDCARRERA")
                    else:
                        bundle[key] = _safe_query(conn, f"SELECT * FROM {tbl} ORDER BY {pk}")
                return self._send_json(bundle)

            self._send_error_json("Ruta API no encontrada", HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self._send_error_json(str(exc), HTTPStatus.INTERNAL_SERVER_ERROR)
        finally:
            conn.close()

    def _resolve_table(self, path):
        parts = [p for p in path.split("/") if p]
        if len(parts) >= 2 and parts[0] == "api":
            if parts[1] in RESOURCE_TABLE_MAP:
                return RESOURCE_TABLE_MAP[parts[1]], urllib.parse.unquote(parts[2]) if len(parts) > 2 else None
            if parts[1] == "catalogos" and len(parts) >= 3 and parts[2] in CATALOG_CONFIG:
                return CATALOG_CONFIG[parts[2]][0], urllib.parse.unquote(parts[3]) if len(parts) > 3 else None
            if parts[1] == "table" and len(parts) >= 3:
                return urllib.parse.unquote(parts[2]).upper(), urllib.parse.unquote(parts[3]) if len(parts) > 3 else None
        return None, None

    def _handle_api_write(self, method, path):
        if path == "/api/auth/logout" and method == "POST":
            return self._send_json({"ok": True}, extra_headers=[("Set-Cookie", "biometrico_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax")])

        if path == "/api/auth/login" and method == "POST":
            try:
                data = self._read_json()
            except Exception:
                return self._send_error_json("JSON inválido")
            ci = str(data.get("CIPERSONA", "")).strip()
            pwd = str(data.get("CONTRASENA", ""))
            if not ci or not pwd:
                return self._send_error_json("Ingresa tu cédula y contraseña", HTTPStatus.BAD_REQUEST)
            conn = get_connection()
            try:
                row = conn.execute(
                    "SELECT CIPERSONA, CONTRASENA, NOMBREADMIN, CARGO, ACTIVO FROM USUARIO_TI WHERE CIPERSONA=?",
                    (ci,),
                ).fetchone()
            except sqlite3.OperationalError:
                row = None
            finally:
                conn.close()

            is_active = row and (row["ACTIVO"] is None or str(row["ACTIVO"]).strip().upper() in ("1", "SI", "SÍ", "TRUE"))
            if not is_active:
                return self._send_error_json("Credenciales inválidas o usuario inactivo", HTTPStatus.UNAUTHORIZED)

            stored = str(row["CONTRASENA"] or "")
            valid = (
                secrets.compare_digest(stored, pwd)
                or (stored.startswith("sha256:") and secrets.compare_digest(stored[7:], hashlib.sha256(pwd.encode()).hexdigest()))
            )
            if not valid:
                return self._send_error_json("Cédula o contraseña incorrecta", HTTPStatus.UNAUTHORIZED)

            user = {
                "CIPERSONA": row["CIPERSONA"],
                "NOMBREADMIN": row["NOMBREADMIN"] or "Administrador TI",
                "CARGO": row["CARGO"] or "TI",
            }
            token = _sign_session(user)
            return self._send_json(
                {"ok": True, "user": user},
                extra_headers=[("Set-Cookie", f"biometrico_session={token}; HttpOnly; Path=/; SameSite=Lax")],
            )

        if not self._require_auth():
            return

        if path == "/api/sync" and method == "POST":
            return self._send_json({"ok": True, "synced": sync_from_sql(force=True)})
        if path == "/api/reportes/generar" and method == "POST":
            try:
                body = self._read_json()
            except Exception:
                body = {}
            conn = get_connection()
            try:
                existing = {r[0].upper() for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'")}
                rep = self._generate_consolidated_report(conn, existing, tipo="MANUAL", obs_extra=str(body.get("OBSERVACIONESREPORTE", "")).strip())
                return self._send_json({"ok": True, "reporte": rep}, HTTPStatus.CREATED)
            finally:
                conn.close()
        if path == "/api/faces" and method == "POST":
            try:
                data = self._read_json()
                ci = re.sub(r"[^a-zA-Z0-9_-]", "", str(data.get("CIPERSONA", "")))
                if not ci:
                    return self._send_error_json("CIPERSONA obligatorio")
                img_data = data.get("image", "")
                if "," in img_data:
                    img_data = img_data.split(",", 1)[1]
                desc = data.get("descriptor") or []
                if IS_TURSO:
                    conn = get_connection()
                    conn.execute(
                        "INSERT OR REPLACE INTO _BIOMETRIC_FACES (CIPERSONA, PHOTO_B64, DESCRIPTOR) VALUES (?, ?, ?)",
                        (ci, img_data, json.dumps(desc)),
                    )
                else:
                    FOTOS_DIR.mkdir(parents=True, exist_ok=True)
                    (FOTOS_DIR / f"{ci}.jpg").write_bytes(base64.b64decode(img_data))
                    faces = json.loads(FACES_PATH.read_text(encoding="utf-8")) if FACES_PATH.exists() else {}
                    faces[ci] = {"photo": f"/fotos/{ci}.jpg", "descriptor": desc}
                    FACES_PATH.write_text(json.dumps(faces), encoding="utf-8")
                return self._send_json({"ok": True, "photo": f"/fotos/{ci}.jpg"})
            except Exception as exc:
                return self._send_error_json(str(exc))
        try:
            data = self._read_json()
        except Exception:
            return self._send_error_json("JSON inválido")

        tname, _ = self._resolve_table(path)
        if not tname:
            return self._send_error_json("Ruta API no encontrada", HTTPStatus.NOT_FOUND)

        conn = get_connection()
        try:
            if not conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND UPPER(name)=?", (tname,)).fetchone():
                return self._send_error_json("Tabla no encontrada", HTTPStatus.NOT_FOUND)
            cols_info = rows_to_dicts(conn.execute(f"PRAGMA table_info({tname})").fetchall())
            col_names = [c["name"] for c in cols_info]
            pk_info = next((c for c in cols_info if c["pk"] > 0), cols_info[0])
            pk = pk_info["name"]
            auto_pk = method == "POST" and pk_info["type"].upper() == "INTEGER" and data.get(pk) in (None, "")

            if not auto_pk and data.get(pk) in (None, ""):
                return self._send_error_json(f"El campo {pk} es obligatorio")

            if method == "POST":
                cols = [c for c in col_names if c in data and not (c == pk and auto_pk)]
                vals = [data[c] if data[c] != "" else None for c in cols]
                conn.execute(f"INSERT INTO {tname} ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", vals)
            else:
                cols = [c for c in col_names if c != pk and c in data]
                vals = [data[c] if data[c] != "" else None for c in cols] + [data[pk]]
                conn.execute(f"UPDATE {tname} SET {','.join(f'{c}=?' for c in cols)} WHERE {pk}=?", vals)
            conn.commit()
            with _SYNC_LOCK:
                export_inserts_to_sql(conn)
            self._send_json({"ok": True}, HTTPStatus.CREATED if method == "POST" else HTTPStatus.OK)
        except sqlite3.IntegrityError as exc:
            self._send_error_json(f"Error de integridad referencial o clave duplicada: {exc}", HTTPStatus.CONFLICT)
        except Exception as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:
            self._send_error_json(str(exc), HTTPStatus.INTERNAL_SERVER_ERROR)
        finally:
            conn.close()

    def _cascade_delete(self, conn, table, pk_col, pk_val, visited=None):
        visited = visited or set()
        key = (table.upper(), str(pk_val))
        if key in visited:
            return
        visited.add(key)
        for (child,) in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall():
            for fk in conn.execute(f"PRAGMA foreign_key_list({child})").fetchall():
                if fk["table"].upper() == table.upper() and fk["to"].upper() == pk_col.upper():
                    child_col = fk["from"]
                    child_pks = [c["name"] for c in conn.execute(f"PRAGMA table_info({child})").fetchall() if c["pk"] > 0]
                    child_pk = child_pks[0] if child_pks else child_col
                    for (cr,) in conn.execute(f"SELECT {child_pk} FROM {child} WHERE {child_col}=?", (pk_val,)).fetchall():
                        self._cascade_delete(conn, child, child_pk, cr, visited)
                    conn.execute(f"DELETE FROM {child} WHERE {child_col}=?", (pk_val,))
        conn.execute(f"DELETE FROM {table} WHERE {pk_col}=?", (pk_val,))

    def _handle_api_delete(self, path, cascade=False):
        if not self._require_auth():
            return
        tname, item_id = self._resolve_table(path)
        if not tname or item_id is None:
            return self._send_error_json("Ruta no encontrada", HTTPStatus.NOT_FOUND)
        conn = get_connection()
        try:
            cols_info = rows_to_dicts(conn.execute(f"PRAGMA table_info({tname})").fetchall())
            if not cols_info:
                return self._send_error_json("Tabla no encontrada", HTTPStatus.NOT_FOUND)
            pk = next((c["name"] for c in cols_info if c["pk"] > 0), cols_info[0]["name"])
            if cascade:
                self._cascade_delete(conn, tname, pk, item_id)
            else:
                conn.execute(f"DELETE FROM {tname} WHERE {pk}=?", (item_id,))
            conn.commit()
            with _SYNC_LOCK:
                export_inserts_to_sql(conn)
            self._send_json({"ok": True})
        except sqlite3.IntegrityError as exc:
            self._send_error_json(f"No se puede eliminar porque está referenciado en otra tabla ({exc})", HTTPStatus.CONFLICT)
        except Exception as exc:
            self._send_error_json(str(exc), HTTPStatus.INTERNAL_SERVER_ERROR)
        finally:
            conn.close()


def main():
    sync_from_sql()
    server = ThreadingHTTPServer(("127.0.0.1", 8080), BiometricoHandler)
    print("Servidor de Gestión Biométrica Universitaria activo en http://127.0.0.1:8080")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
