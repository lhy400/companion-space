import json, os, urllib.request, urllib.error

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

rows = {r["key"]: r["value"] for r in q("SELECT key,value FROM app_settings WHERE key IN ('api_base','api_key')")}
base = rows["api_base"].rstrip("/")
key = rows["api_key"]

# 1x1 透明 png
img = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

for model in ["开阳-gemini-3.1-pro-preview", "天玑-gemini-4-argon"]:
    payload = {
        "model": model,
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": "这张图里有什么颜色？一句话说。"},
                {"type": "image_url", "image_url": {"url": img}},
            ],
        }],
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
        print(f"[{model}] OK content={repr((msg.get('content') or '')[:80])}")
    except urllib.error.HTTPError as e:
        print(f"[{model}] HTTP {e.code} {e.read().decode()[:200]}")
    except Exception as e:
        print(f"[{model}] ERR {type(e).__name__} {e}")
