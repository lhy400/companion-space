import json, os, urllib.request, urllib.error

# 从后端数据代理读上游配置
tok = os.popen("sudo cat /opt/companion-backend/backend.env").read()
br = ""
for line in tok.splitlines():
    if line.startswith("BRIDGE_TOKEN="):
        br = line.split("=", 1)[1].strip()

def q(sql):
    req = urllib.request.Request(
        "http://127.0.0.1:8080/api/data/query",
        data=json.dumps({"sql": sql, "args": []}).encode(),
        headers={"authorization": "Bearer " + br, "content-type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)["rows"]

rows = {r["key"]: r["value"] for r in q("SELECT key,value FROM app_settings WHERE key IN ('api_base','api_model','api_key')")}
base = rows["api_base"].rstrip("/")
key = rows["api_key"]

candidates = ["开阳-gemini-3.1-pro-preview", "天玑-gemini-4-argon", "grok-4.7"]
tool = [{
    "type": "function",
    "function": {
        "name": "get_weather",
        "description": "查询某城市当前天气",
        "parameters": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]},
    },
}]
for model in candidates:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "北京现在天气怎么样？请调用工具查询。"}],
        "tools": tool,
        "tool_choice": "auto",
        "temperature": 0.3,
    }
    req = urllib.request.Request(
        base + "/chat/completions",
        data=json.dumps(payload).encode(),
        headers={"authorization": "Bearer " + key, "content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            out = json.load(r)
        msg = out["choices"][0]["message"]
        tc = msg.get("tool_calls")
        print(f"[{model}] tool_calls={'YES' if tc else 'null'}  content={repr((msg.get('content') or '')[:60])}")
    except urllib.error.HTTPError as e:
        print(f"[{model}] HTTP {e.code} {e.read().decode()[:160]}")
    except Exception as e:
        print(f"[{model}] ERR {type(e).__name__} {e}")
