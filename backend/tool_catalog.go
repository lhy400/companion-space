package main

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"
)

// 工具目录下发：把已登记的「外部 HTTP 工具」与「MCP 工具」清单返回前端，
// 用于中间功能宫格上屏。内置桥工具（PermKey bridge_*）属于本机桥能力，不在此列。

type catalogTool struct {
	Name        string          `json:"name"`
	Title       string          `json:"title"`
	Description string          `json:"description"`
	Source      string          `json:"source"` // ext = 外部 HTTP 工具；mcp = 标准 MCP 服务
	Server      string          `json:"server,omitempty"`
	ReadOnly    bool            `json:"read_only"`
	Parameters  json.RawMessage `json:"parameters,omitempty"`
}

func toolCatalogHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}

	// 按库内最新配置即时刷新动态 HTTP 工具；MCP 工具沿用对话入口已握手登记的清单。
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	if db, err := openDB(ctx); err == nil {
		if settings, err := loadSettings(ctx, db); err == nil {
			syncDynamicTools(settings)
			syncMcpTools(settings)
		}
	} else {
		// 数据库不可用时仍按环境变量内置兜底刷新一次 MCP，避免内置服务隐身。
		syncMcpTools(map[string]string{})
	}

	externalRegistryMu.RLock()
	tools := make([]catalogTool, 0, len(externalRegistry))
	for _, t := range externalRegistry {
		// 内置桥工具不上屏到外部接入宫格。
		if strings.HasPrefix(t.PermKey, "bridge_") {
			continue
		}
		name, desc := parseSchemaMeta(t.Schema)
		if name == "" {
			name = t.Name
		}
		source := "ext"
		server := ""
		if strings.HasPrefix(name, "mcp__") {
			source = "mcp"
			parts := strings.SplitN(strings.TrimPrefix(name, "mcp__"), "__", 2)
			if len(parts) == 2 {
				server = parts[0]
				if desc == "" {
					desc = parts[1]
				}
			}
		}
		title := strings.TrimSpace(desc)
		if title == "" {
			title = name
		}
		tools = append(tools, catalogTool{
			Name:        name,
			Title:       title,
			Description: strings.TrimSpace(desc),
			Source:      source,
			Server:      server,
			ReadOnly:    t.ReadOnly,
			Parameters:  parseSchemaParams(t.Schema),
		})
	}
	externalRegistryMu.RUnlock()

	json.NewEncoder(w).Encode(map[string]any{"tools": tools})
}

// parseSchemaMeta 从 OpenAI function 形式的 schema 里取出工具名与描述。
func parseSchemaMeta(schema json.RawMessage) (name, desc string) {
	var f struct {
		Function struct {
			Name        string `json:"name"`
			Description string `json:"description"`
		} `json:"function"`
	}
	if json.Unmarshal(schema, &f) == nil {
		name = f.Function.Name
		desc = f.Function.Description
	}
	return
}

// parseSchemaParams 从 OpenAI function schema 里取出 parameters（含 properties/required），
// 供前端生成填参表单；无参数时返回 nil。
func parseSchemaParams(schema json.RawMessage) json.RawMessage {
	var f struct {
		Function struct {
			Parameters json.RawMessage `json:"parameters"`
		} `json:"function"`
	}
	if json.Unmarshal(schema, &f) != nil {
		return nil
	}
	if len(f.Function.Parameters) == 0 || string(f.Function.Parameters) == "null" {
		return nil
	}
	var params struct {
		Properties json.RawMessage `json:"properties"`
	}
	if json.Unmarshal(f.Function.Parameters, &params) == nil && len(params.Properties) == 0 {
		return nil
	}
	return f.Function.Parameters
}
