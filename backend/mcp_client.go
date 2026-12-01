package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

// ---------- 标准 MCP 客户端（Streamable HTTP 远程传输，Bearer PAT 鉴权） ----------
//
// 配置存 settings.mcp_servers，JSON 数组：
//
//	[{"name":"readme_health","url":"https://host/mcp","token":"PAT...","enabled":true}]
//
// 流程：initialize 握手 → tools/list 拉取工具清单 → 注册进 externalRegistry，
// 对话需要时 tools/call，结果回填给模型。单个 MCP 服务连不上只跳过、不阻断对话。
// 第一版支持远程 HTTP；stdio 本地子进程暂不接。

type mcpServerCfg struct {
	Name    string `json:"name"`
	URL     string `json:"url"`
	Token   string `json:"token"`
	Enabled bool   `json:"enabled"`
}

type mcpRPCRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id,omitempty"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type mcpRPCResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      int             `json:"id"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

type mcpToolsList struct {
	Tools []struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		InputSchema json.RawMessage `json:"inputSchema"`
	} `json:"tools"`
}

type mcpCallResult struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	IsError bool `json:"isError"`
}

var mcpHTTPClient = &http.Client{Timeout: 15 * time.Second}

var (
	mcpSessionMu sync.Mutex
	mcpSessions  = map[string]*mcpSession{}
	mcpIDMu      sync.Mutex
	mcpNextID    = 1

	mcpSyncMu   sync.Mutex
	lastMcpSync time.Time
	mcpSyncTTL  = 120 * time.Second
)

type mcpSession struct {
	baseURL   string
	token     string
	sessionID string
}

func nextMcpID() int {
	mcpIDMu.Lock()
	defer mcpIDMu.Unlock()
	id := mcpNextID
	mcpNextID++
	return id
}

func getMcpSession(cfg mcpServerCfg) *mcpSession {
	mcpSessionMu.Lock()
	defer mcpSessionMu.Unlock()
	if s, ok := mcpSessions[cfg.Name]; ok {
		return s
	}
	s := &mcpSession{baseURL: cfg.URL, token: cfg.Token}
	mcpSessions[cfg.Name] = s
	return s
}

// rpc 发起一次 JSON-RPC 调用；兼容纯 JSON 与 text/event-stream 两种响应。
func (c *mcpSession) rpc(ctx context.Context, method string, params any) (json.RawMessage, error) {
	reqBody, _ := json.Marshal(mcpRPCRequest{JSONRPC: "2.0", ID: nextMcpID(), Method: method, Params: params})

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL, bytes.NewReader(reqBody))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json, text/event-stream")
	if c.token != "" {
		httpReq.Header.Set("Authorization", "Bearer "+c.token)
	}
	if c.sessionID != "" {
		httpReq.Header.Set("Mcp-Session-Id", c.sessionID)
	}

	resp, err := mcpHTTPClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if sid := resp.Header.Get("Mcp-Session-Id"); sid != "" {
		c.sessionID = sid
	}

	body, _ := io.ReadAll(io.LimitReader(resp.Body, maxResultBytes*4))

	var rpc mcpRPCResponse
	ct := resp.Header.Get("Content-Type")
	if strings.Contains(ct, "text/event-stream") {
		rpc, err = parseSSERPC(body)
	} else {
		err = json.Unmarshal(body, &rpc)
	}
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, &mcpErr{status: resp.StatusCode, message: rpcErrMessage(rpc)}
	}
	if rpc.Error != nil {
		return nil, &mcpErr{status: resp.StatusCode, message: rpc.Error.Message}
	}
	return rpc.Result, nil
}

type mcpErr struct {
	status  int
	message string
}

func (e *mcpErr) Error() string {
	if e.message != "" {
		return e.message
	}
	return http.StatusText(e.status)
}

func rpcErrMessage(rpc mcpRPCResponse) string {
	if rpc.Error != nil {
		return rpc.Error.Message
	}
	return ""
}

func parseSSERPC(body []byte) (mcpRPCResponse, error) {
	var lastData string
	for _, line := range strings.Split(string(body), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "data:") {
			lastData = strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		}
	}
	var rpc mcpRPCResponse
	if lastData == "" {
		return rpc, io.ErrUnexpectedEOF
	}
	err := json.Unmarshal([]byte(lastData), &rpc)
	return rpc, err
}

func (c *mcpSession) initialize(ctx context.Context) error {
	_, err := c.rpc(ctx, "initialize", map[string]any{
		"protocolVersion": "2024-11-05",
		"capabilities":    map[string]any{},
		"clientInfo":      map[string]any{"name": "companion-backend", "version": "0.1.0"},
	})
	if err != nil {
		return err
	}
	// initialized 通知（无 id 的 JSON-RPC 通知）。
	notice, _ := json.Marshal(mcpRPCRequest{JSONRPC: "2.0", Method: "notifications/initialized"})
	httpReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL, bytes.NewReader(notice))
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json, text/event-stream")
	if c.token != "" {
		httpReq.Header.Set("Authorization", "Bearer "+c.token)
	}
	if c.sessionID != "" {
		httpReq.Header.Set("Mcp-Session-Id", c.sessionID)
	}
	notifyResp, err := mcpHTTPClient.Do(httpReq)
	if err == nil {
		notifyResp.Body.Close()
	}
	return nil
}

func parseMcpServers(raw string) []mcpServerCfg {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "null" {
		return nil
	}
	var out []mcpServerCfg
	if json.Unmarshal([]byte(raw), &out) != nil {
		return nil
	}
	return out
}

// builtinMcpServers 随后端内置的兜底 MCP 服务；凭据只从环境变量读取，不写进源码或安装包。
// 数据库 settings.mcp_servers 里同名服务优先，内置只作空库 / 未手填时的兜底叠加。
func builtinMcpServers() []mcpServerCfg {
	token := strings.TrimSpace(os.Getenv("HEALTH_MCP_PAT"))
	if token == "" {
		return nil
	}
	return []mcpServerCfg{{
		Name:    "health",
		URL:     "http://127.0.0.1:3135/mcp",
		Token:   token,
		Enabled: true,
	}}
}

// mergeBuiltinMcp 把内置兜底服务叠加到数据库配置之后；同名以数据库配置为准。
func mergeBuiltinMcp(cfgs []mcpServerCfg) []mcpServerCfg {
	known := make(map[string]bool, len(cfgs))
	for _, c := range cfgs {
		known[c.Name] = true
	}
	for _, b := range builtinMcpServers() {
		if !known[b.Name] {
			cfgs = append(cfgs, b)
		}
	}
	return cfgs
}

// syncMcpTools 按 settings.mcp_servers 握手并拉取清单，注册进外部工具插座。
// 旧的 MCP 工具先清掉再重建；静态桥工具与 HTTP 动态工具保留。
func syncMcpTools(settings map[string]string) {
	mcpSyncMu.Lock()
	fresh := !lastMcpSync.IsZero() && time.Since(lastMcpSync) < mcpSyncTTL
	mcpSyncMu.Unlock()
	if fresh {
		return
	}
	cfgs := mergeBuiltinMcp(parseMcpServers(settings["mcp_servers"]))

	externalRegistryMu.Lock()
	for n := range externalRegistry {
		if strings.HasPrefix(n, "mcp__") {
			delete(externalRegistry, n)
		}
	}
	externalRegistryMu.Unlock()

	for _, cfg := range cfgs {
		if !cfg.Enabled || strings.TrimSpace(cfg.URL) == "" {
			continue
		}
		sess := getMcpSession(cfg)

		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		if err := sess.initialize(ctx); err != nil {
			log.Printf("mcp %s initialize: %v", cfg.Name, err)
			cancel()
			continue
		}
		res, err := sess.rpc(ctx, "tools/list", map[string]any{})
		cancel()
		if err != nil {
			log.Printf("mcp %s tools/list: %v", cfg.Name, err)
			continue
		}

		var list mcpToolsList
		if json.Unmarshal(res, &list) != nil {
			log.Printf("mcp %s tools/list: 响应解析失败", cfg.Name)
			continue
		}

		for _, t := range list.Tools {
			t := t
			cfg := cfg
			sess := sess
			toolName := "mcp__" + cfg.Name + "__" + t.Name
			permKey := "mcp__" + cfg.Name + "__" + t.Name
			schema := mcpToolSchema(toolName, t.Description, t.InputSchema)

			registerExternalTool(ExternalTool{
				Name:     toolName,
				PermKey:  permKey,
				ReadOnly: true, // 第一版 MCP 工具按只读登记；后续可在配置标注可写
				Schema:   schema,
				Invoke: func(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error) {
					return invokeMcpTool(ctx, sess, cfg.Name, t.Name, toolName, raw)
				},
			})
		}
		log.Printf("mcp %s 已登记 %d 个工具", cfg.Name, len(list.Tools))
	}
	mcpSyncMu.Lock()
	lastMcpSync = time.Now()
	mcpSyncMu.Unlock()
}

func mcpToolSchema(name, desc string, inputSchema json.RawMessage) json.RawMessage {
	params := inputSchema
	if len(params) == 0 || string(params) == "null" {
		params = json.RawMessage(`{"type":"object","properties":{}}`)
	}
	def := map[string]any{
		"type": "function",
		"function": map[string]any{
			"name":        name,
			"description": desc,
			"parameters":  params,
		},
	}
	out, _ := json.Marshal(def)
	return out
}

func invokeMcpTool(ctx context.Context, sess *mcpSession, serverName, mcpName, toolName string, raw json.RawMessage) (action, string, error) {
	var args map[string]any
	if len(raw) > 0 && string(raw) != "null" {
		_ = json.Unmarshal(raw, &args)
	}

	res, err := sess.rpc(ctx, "tools/call", map[string]any{"name": mcpName, "arguments": args})
	if err != nil {
		return action{Tool: toolName, OK: false, Message: "MCP 调用失败：" + err.Error()}, `{"ok":false,"error":"mcp call failed"}`, nil
	}

	var cr mcpCallResult
	if json.Unmarshal(res, &cr) != nil {
		return action{Tool: toolName, OK: false, Message: "MCP 响应解析失败"}, string(res), nil
	}

	var text strings.Builder
	for _, c := range cr.Content {
		if c.Type == "text" {
			text.WriteString(c.Text)
		}
	}
	out := strings.TrimSpace(text.String())
	if out == "" {
		out = string(res)
	}

	if cr.IsError {
		return action{Tool: toolName, OK: false, Message: "MCP 返回错误"}, out, nil
	}
	return action{Tool: toolName, Title: serverName + " / " + mcpName, OK: true, Message: "已调用 MCP 工具"}, out, nil
}
