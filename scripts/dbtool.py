#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, sys, urllib.request, subprocess

BACKEND = "http://127.0.0.1:8080"
TOK = subprocess.check_output(
    ["sudo", "sed", "-n", "s/^BRIDGE_TOKEN=//p", "/opt/companion-backend/backend.env"],
    text=True).strip()

def q(sql, args=None):
    body = json.dumps({"sql": sql, "args": args or []}).encode()
    req = urllib.request.Request(BACKEND + "/api/data/query", data=body, headers={
        "authorization": "Bearer " + TOK, "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)

def read_backup():
    out = {}
    for k in ["system_prompt", "user_mask", "temperature", "top_p", "memory_profile_cap"]:
        rows = q("SELECT value FROM app_settings WHERE key=?", [k])["rows"]
        out[k] = rows[0]["value"] if rows else None
    mem_ids = [191,187,132,189,194,28,188,139,154,141,119]
    out["memory"] = q("SELECT id,kind,importance,status,title,content,expires_at FROM memory_items WHERE id IN (%s)" % ",".join("?"*len(mem_ids)), mem_ids)["rows"]
    wb_ids = [1,2,3,4,5,6,7,8,9]
    out["worldbook"] = q("SELECT id,title,content FROM worldbook WHERE id IN (%s)" % ",".join("?"*len(wb_ids)), wb_ids)["rows"]
    with open("/tmp/companion-backup-20261201.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("backup saved /tmp/companion-backup-20261201.json")
    print("system_prompt len:", len(out["system_prompt"] or ""))
    print("user_mask len:", len(out["user_mask"] or ""))
    print("--- user_mask ---")
    print(out["user_mask"])

if __name__ == "__main__":
    read_backup()
