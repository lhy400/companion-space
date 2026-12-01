#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, subprocess, urllib.request, re
BACKEND = "http://127.0.0.1:8080"
TOK = subprocess.check_output(["sudo","sed","-n","s/^BRIDGE_TOKEN=//p","/opt/companion-backend/backend.env"], text=True).strip()
def q(sql, args=None):
    body=json.dumps({"sql":sql,"args":args or []}).encode()
    req=urllib.request.Request(BACKEND+"/api/data/query",data=body,headers={"authorization":"Bearer "+TOK,"content-type":"application/json"})
    with urllib.request.urlopen(req,timeout=20) as r: return json.load(r)

SENSITIVE = re.compile(r"key|token|secret|password|pat", re.I)
REDACT = "<redacted: 存于 VPS app_settings / backend.env，不入库仓库>"

def deep_redact(obj):
    if isinstance(obj, dict):
        return {k: (REDACT if SENSITIVE.search(str(k)) else deep_redact(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [deep_redact(x) for x in obj]
    return obj

def redact_json_string(v):
    try:
        return json.dumps(deep_redact(json.loads(v)), ensure_ascii=False)
    except Exception:
        return v

settings = {}
for row in q("SELECT key,value FROM app_settings")["rows"]:
    k, v = row["key"], row["value"]
    if v is None:
        settings[k] = None
    elif SENSITIVE.search(k):
        settings[k] = REDACT
    elif k in ("api_profiles", "mcp_servers"):
        settings[k] = redact_json_string(v)
    else:
        settings[k] = v

def rows(sql, args=None):
    return q(sql, args)["rows"]

snap = {
    "exported_at": "2026-12-01",
    "settings": settings,
    "memory_items": rows("SELECT id,kind,importance,status,title,content,emotion_tag,pain_tag,tags,expires_at,created_at FROM memory_items ORDER BY id"),
    "worldbook": rows("SELECT id,title,category,content FROM worldbook ORDER BY id"),
    "core_rules": rows("SELECT id,category,title,content FROM core_rules ORDER BY id"),
    "health_records": rows("SELECT id,body_part,symptom,severity,duration,status,created_at FROM health_records ORDER BY id"),
}
# mcp_servers 脱敏 token
try:
    mcps = json.loads(settings.get("mcp_servers") or "[]")
    for m in mcps:
        if m.get("token"): m["token"] = "<redacted>"
    snap["mcp_servers"] = mcps
except Exception:
    snap["mcp_servers"] = []

with open("/tmp/companion-snapshot.json", "w", encoding="utf-8") as f:
    json.dump(snap, f, ensure_ascii=False, indent=2)
print("settings keys:", len(settings), "| memory:", len(snap["memory_items"]),
      "| worldbook:", len(snap["worldbook"]), "| core_rules:", len(snap["core_rules"]),
      "| health:", len(snap["health_records"]), "| mcp:", len(snap["mcp_servers"]))
