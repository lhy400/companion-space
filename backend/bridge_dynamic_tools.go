package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// 动态外部工具：前端在设置里填若干外部工具（名称 + URL + 说明 + 是否只读），
// 后端按库内 external_tools 配置注册成可被对话调用的工具，走与内置工具相同的审批档位。
// 第一版为通用 HTTP 端点代理（POST JSON）；标准 MCP 握手（initialize / tools/list）作为后续扩展。

type dynamicToolDef struct {
	Name        string `json:"name"`
	Title       string `json:"title"`
	URL         string `json:"url"`
	Description string `json:"description"`
	ReadOnly    bool   `json:"read_only"`
}

var dynamicToolNames = map[string]bool{}

func parseDynamicTools(raw string) []dynamicToolDef {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "null" {
		return nil
	}
	var defs []dynamicToolDef
	if json.Unmarshal([]byte(raw), &defs) != nil {
		return nil
	}
	out := make([]dynamicToolDef, 0, len(defs))
	for _, d := range defs {
		d.Name = strings.TrimSpace(d.Name)
		d.URL = strings.TrimSpace(d.URL)
		if d.Name == "" || d.URL == "" {
			continue
		}
		out = append(out, d)
	}
	return out
}

// syncDynamicTools 按库内配置刷新动态外部工具；静态桥工具保留不动。
func syncDynamicTools(settings map[string]string) {
	defs := parseDynamicTools(settings["external_tools"])

	externalRegistryMu.Lock()
	defer externalRegistryMu.Unlock()

	for n := range dynamicToolNames {
		delete(externalRegistry, n)
	}
	dynamicToolNames = map[string]bool{}

	for _, d := range defs {
		d := d
		label := d.Title
		if label == "" {
			label = d.Name
		}
		desc := d.Description
		if desc == "" {
			desc = label
		}
		schema := json.RawMessage(fmt.Sprintf(`{
			"type":"function",
			"function":{
				"name":%q,
				"description":%q,
				"parameters":{"type":"object","properties":{}}
			}
		}`, d.Name, desc))

		ext := ExternalTool{
			Name:     d.Name,
			PermKey:  "ext_" + d.Name,
			ReadOnly: d.ReadOnly,
			Schema:   schema,
			Invoke: func(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
				return invokeDynamicHTTP(ctx, d, raw)
			},
		}
		externalRegistry[d.Name] = &ext
		dynamicToolNames[d.Name] = true
	}
}

// invokeDynamicHTTP 把工具入参 POST 到外部 URL，响应文本回填给模型。
func invokeDynamicHTTP(ctx context.Context, d dynamicToolDef, raw json.RawMessage) (action, string, error) {
	payload, _ := json.Marshal(map[string]any{"tool": d.Name, "arguments": json.RawMessage(raw)})

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, d.URL, bytes.NewReader(payload))
	if err != nil {
		return action{Tool: d.Name, OK: false, Message: "外部工具请求构造失败"}, `{"ok":false,"error":"bad request"}`, nil
	}
	req.Header.Set("content-type", "application/json")

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return action{Tool: d.Name, OK: false, Message: "外部工具调用失败：" + err.Error()}, `{"ok":false,"error":"upstream unreachable"}`, nil
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, maxResultBytes))
	text := string(body)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return action{Tool: d.Name, OK: false, Message: fmt.Sprintf("外部工具返回状态 %d", resp.StatusCode)}, text, nil
	}
	return action{Tool: d.Name, Title: d.Title, OK: true, Message: "已调用外部工具"}, text, nil
}
