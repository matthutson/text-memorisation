#!/usr/bin/env python3
"""Build The Repertoire's PocketBase collections and load the Supabase export.

Usage:
  PB_URL=http://192.168.1.171:8790 PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... \
    python3 setup.py schema
  ... python3 setup.py import ~/Backups/repertoire-supabase-2026-12-09

`schema` is safe to run again: collections that exist are updated in place.
`import` keeps every record's id, so song links and the settings each browser
keeps per song carry straight over. It skips records and files already there.
"""
import getpass
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

PB = os.environ.get("PB_URL", "http://192.168.1.171:8790").rstrip("/")
SUPABASE_PREFIX = "https://quxjesuarzbqqoahogma.supabase.co/storage/v1/object/public/stems/"

# Only the one signed-in user may read or change anything
SIGNED_IN = '@request.auth.collectionName = "users"'

# Records keep the ids they had in Supabase, e.g. text-1789045942261
ID_FIELD = {
    "name": "id", "type": "text", "system": True, "primaryKey": True, "required": True,
    "min": 1, "max": 64, "pattern": "^[a-z0-9-]+$", "autogeneratePattern": "[a-z0-9]{15}",
}


def text(name, max=0, **extra):
    return {"name": name, "type": "text", "max": max, **extra}


def big_text(name):
    return {"name": name, "type": "text", "max": 10_000_000}


def number(name):
    return {"name": name, "type": "number"}


def json_field(name):
    return {"name": name, "type": "json", "maxSize": 10_000_000}


def file_field(name, max_select=1, max_size=600_000_000, mime_types=None):
    return {"name": name, "type": "file", "maxSelect": max_select, "maxSize": max_size,
            "mimeTypes": mime_types or [], "protected": False}


def timestamps():
    return [number("created_at"), number("updated_at"),
            {"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False},
            {"name": "updated", "type": "autodate", "onCreate": True, "onUpdate": True}]


def rules(create=SIGNED_IN):
    return {"listRule": SIGNED_IN, "viewRule": SIGNED_IN, "createRule": create,
            "updateRule": SIGNED_IN, "deleteRule": SIGNED_IN}


COLLECTIONS = [
    {"name": "texts", "type": "base", **rules(), "fields": [
        ID_FIELD, text("title", 1000), text("artist", 1000), big_text("content"),
        text("youtube_url", 2000), text("ultimate_guitar_url", 2000), text("soundslice_url", 2000),
        text("strumming_pattern", 1000), big_text("image_data"), big_text("music_xml"),
        # MusicXML scores for the tune: plain .musicxml/.xml or compressed .mxl
        file_field("notation", max_select=20, max_size=20_000_000),
        json_field("stems"), json_field("bookmarks"), json_field("scroll_map"),
        text("status", 20), text("folder_id", 100),
        # How commonly it is played, where it came from, and notes and votes on its versions
        text("commonness", 20), json_field("origins"), json_field("tune_versions"), *timestamps()],
     "indexes": ["CREATE INDEX idx_texts_created_at ON texts (created_at)"]},
    # A session: what it says about itself, and its songs in sets
    {"name": "sessions", "type": "base", **rules(), "fields": [
        ID_FIELD, text("name", 200, required=True), json_field("details"), json_field("sets"), *timestamps()]},
    {"name": "tags", "type": "base", **rules(), "fields": [
        ID_FIELD, text("name", 200, required=True), *timestamps()]},
    {"name": "folders", "type": "base", **rules(), "fields": [
        ID_FIELD, text("name", 200), *timestamps()]},
    {"name": "text_tags", "type": "base", **rules(), "fields": [
        ID_FIELD, text("text_id", 64, required=True), text("tag_id", 64, required=True)],
     "indexes": ["CREATE UNIQUE INDEX idx_text_tags_pair ON text_tags (text_id, tag_id)"]},
    {"name": "jobs", "type": "base", **rules(), "fields": [
        ID_FIELD, text("text_id", 64), text("source_url", 2000), text("status", 40),
        text("stage", 400), text("message", 4000), *timestamps()]},
    # Usage counts are only ever written, never read back by the app
    {"name": "usage_events", "type": "base", "listRule": None, "viewRule": None,
     "createRule": SIGNED_IN, "updateRule": None, "deleteRule": None, "fields": [
        text("action", 200, required=True), text("detail", 2000),
        {"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False}]},
    # Backing-track audio, found by the path it had in Supabase's stems bucket
    {"name": "stem_files", "type": "base", **rules(), "fields": [
        text("path", 1000, required=True), text("text_id", 64), file_field("file"),
        {"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False}],
     "indexes": ["CREATE UNIQUE INDEX idx_stem_files_path ON stem_files (path)"]},
]


def request(method, path, token=None, body=None, raw=None, content_type=None):
    headers = {}
    if token:
        headers["Authorization"] = token
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    elif raw is not None:
        data = raw
        headers["Content-Type"] = content_type
    req = urllib.request.Request(PB + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=900) as res:
            payload = res.read()
            return res.status, json.loads(payload) if payload else None
    except urllib.error.HTTPError as err:
        payload = err.read()
        try:
            return err.code, json.loads(payload)
        except ValueError:
            return err.code, payload.decode(errors="replace")


def admin_token():
    status, body = request("POST", "/api/collections/_superusers/auth-with-password", body={
        "identity": os.environ.get("PB_ADMIN_EMAIL") or input("PocketBase admin email: "),
        "password": os.environ.get("PB_ADMIN_PASSWORD") or getpass.getpass("PocketBase admin password: ")})
    if status != 200:
        sys.exit(f"Could not sign in as the PocketBase admin: {status} {body}")
    return body["token"]


def schema(token):
    for spec in COLLECTIONS:
        status, existing = request("GET", f"/api/collections/{spec['name']}", token)
        if status == 200:
            # Keep the ids PocketBase gave existing fields, so nothing is dropped and re-added
            by_name = {f["name"]: f for f in existing["fields"]}
            listed = {f["name"] for f in spec["fields"]}
            # A field added by hand is not in the list above, and must not be dropped for it
            extra = [f for f in existing["fields"] if f["name"] not in listed]
            spec = {**spec, "fields": [{**by_name.get(f["name"], {}), **f} for f in spec["fields"]] + extra}
            status, body = request("PATCH", f"/api/collections/{existing['id']}", token, spec)
        else:
            status, body = request("POST", "/api/collections", token, spec)
        print(f"{spec['name']:13} {'ok' if status == 200 else status} {'' if status == 200 else body}")

    # Nobody signs up: the one account is made by hand
    status, users = request("GET", "/api/collections/users", token)
    fields = users["fields"]
    if not any(f["name"] == "username" for f in fields):
        fields = fields + [text("username", 60, required=True, pattern="^[a-z0-9_.-]+$")]
    request("PATCH", f"/api/collections/{users['id']}", token, {
        "fields": fields,
        "indexes": sorted(set(users["indexes"] + ["CREATE UNIQUE INDEX idx_users_username ON users (username)"])),
        "passwordAuth": {"enabled": True, "identityFields": ["username", "email"]},
        "createRule": None,
        "listRule": "id = @request.auth.id", "viewRule": "id = @request.auth.id",
        "updateRule": "id = @request.auth.id", "deleteRule": None,
        "authToken": {"duration": 60 * 60 * 24 * 365},
    })
    print("users         sign-ups closed, sign in by username")


def exists(token, collection, record_id):
    status, _ = request("GET", f"/api/collections/{collection}/records/{record_id}", token)
    return status == 200


def find_stem(token, path):
    q = urllib.parse.quote(f'path = "{path}"')
    _, body = request("GET", f"/api/collections/stem_files/records?filter={q}&perPage=1", token)
    return body["items"][0] if body and body.get("items") else None


def multipart(fields, file_field_name, file_path, file_name):
    boundary = uuid.uuid4().hex
    parts = []
    for key, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
    mime = mimetypes.guess_type(file_name)[0] or "application/octet-stream"
    with open(file_path, "rb") as fh:
        content = fh.read()
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{file_field_name}"; filename="{file_name}"\r\n'
        f"Content-Type: {mime}\r\n\r\n".encode() + content + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def import_all(token, backup):
    tables = os.path.join(backup, "tables")
    load = lambda name: json.load(open(os.path.join(tables, f"{name}.json")))
    # Tracks are stored by path alone; the app puts its database's address in front
    stem_base = "/stems/"

    # Audio first, so every track a song points at is already there
    files_dir = os.path.join(backup, "files")
    added = skipped = 0
    for root, _, names in os.walk(files_dir):
        for name in sorted(names):
            full = os.path.join(root, name)
            path = os.path.relpath(full, files_dir)
            if find_stem(token, path):
                skipped += 1
                continue
            body, ctype = multipart({"path": path, "text_id": path.split("/")[0]}, "file", full, name)
            status, res = request("POST", "/api/collections/stem_files/records", token, raw=body, content_type=ctype)
            if status != 200:
                sys.exit(f"Could not upload {path}: {status} {res}")
            added += 1
    print(f"stem files    {added} added, {skipped} already there")

    def put(collection, record):
        if exists(token, collection, record["id"]):
            return "skip"
        status, res = request("POST", f"/api/collections/{collection}/records", token, record)
        if status != 200:
            sys.exit(f"Could not add {collection} {record.get('id')}: {status} {res}")
        return "add"

    for collection in ("tags", "folders", "jobs"):
        results = [put(collection, row) for row in load(collection)]
        print(f"{collection:13} {results.count('add')} added, {results.count('skip')} already there")

    results = []
    for row in load("texts"):
        stems = []
        for stem in row.get("stems") or []:
            if isinstance(stem, dict) and str(stem.get("src", "")).startswith(SUPABASE_PREFIX):
                stem = {**stem, "src": stem_base + stem["src"][len(SUPABASE_PREFIX):]}
            stems.append(stem)
        results.append(put("texts", {**row, "stems": stems}))
    print(f"texts         {results.count('add')} added, {results.count('skip')} already there")

    added = 0
    for row in load("text_tags"):
        q = urllib.parse.quote(f'text_id = "{row["text_id"]}" && tag_id = "{row["tag_id"]}"')
        _, found = request("GET", f"/api/collections/text_tags/records?filter={q}&perPage=1", token)
        if found and found.get("items"):
            continue
        status, res = request("POST", "/api/collections/text_tags/records", token,
                              {"text_id": row["text_id"], "tag_id": row["tag_id"]})
        if status != 200:
            sys.exit(f"Could not link {row}: {status} {res}")
        added += 1
    print(f"text_tags     {added} added")


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else "schema"
    token = admin_token()
    if command == "schema":
        schema(token)
    elif command == "user":
        # setup.py user <username>  (the password comes from PB_USER_PASSWORD)
        name, password = sys.argv[2], os.environ["PB_USER_PASSWORD"]
        q = urllib.parse.quote(f'username = "{name}"')
        _, found = request("GET", f"/api/collections/users/records?filter={q}", token)
        body = {"username": name, "email": f"{name}@repertoire.local", "emailVisibility": False,
                "password": password, "passwordConfirm": password, "verified": True}
        if found["items"]:
            status, res = request("PATCH", f"/api/collections/users/records/{found['items'][0]['id']}", token, body)
        else:
            status, res = request("POST", "/api/collections/users/records", token, body)
        print("user", name, "ok" if status == 200 else f"{status} {res}")
    elif command == "import":
        import_all(token, os.path.expanduser(sys.argv[2]))
    else:
        sys.exit(__doc__)
