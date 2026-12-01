#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, subprocess, urllib.request
BACKEND = "http://127.0.0.1:8080"
TOK = subprocess.check_output(["sudo","sed","-n","s/^BRIDGE_TOKEN=//p","/opt/companion-backend/backend.env"], text=True).strip()
def q(sql, args=None):
    body=json.dumps({"sql":sql,"args":args or []}).encode()
    req=urllib.request.Request(BACKEND+"/api/data/query",data=body,headers={"authorization":"Bearer "+TOK,"content-type":"application/json"})
    with urllib.request.urlopen(req,timeout=15) as r: return json.load(r)

print("temperature:", q("SELECT value FROM app_settings WHERE key='temperature'")["rows"][0]["value"])
sp=q("SELECT value FROM app_settings WHERE key='system_prompt'")["rows"][0]["value"]
print("system_prompt len:", len(sp), "| 含自毁:", "自毁" in sp, "| 含压迫感:", "压迫感" in sp, "| 含AI认知:", "代码" in sp)
um=q("SELECT value FROM app_settings WHERE key='user_mask'")["rows"][0]["value"]
print("user_mask 含暗面:", "自毁" in um)
wb=q("SELECT id,title,length(content) len FROM worldbook ORDER BY id")["rows"]
for w in wb:
    if w["id"] in (1,29) or "情绪惯性" in w["title"]: print("  WB", w["id"], w["title"], w["len"])
arch=q("SELECT id,title,status FROM memory_items WHERE id IN (132,187,191,189,194)")["rows"]
print("归档:", [(x["id"],x["status"]) for x in arch])
dem=q("SELECT id,importance FROM memory_items WHERE id IN (188,139,154)")["rows"]
print("降权:", [(x["id"],x["importance"]) for x in dem])
rows=q("SELECT id,title FROM memory_items WHERE status!='已归档' AND kind IN ('偏好','事实','注意事项') AND (pinned=1 OR importance>=4)")["rows"]
sick=[x["title"] for x in rows if any(k in x["title"] for k in ["感冒","发烧","嗓子","咳嗽","头痛","鼻涕"])]
print("常驻画像数:", len(rows), "| 残留病况:", sick)
