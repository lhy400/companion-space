package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	_ "modernc.org/sqlite"
)

// ---------- 上游对话请求/响应结构 ----------

type chatMessage struct {
	Role       string     `json:"role"`
	Content    string     `json:"content"`
	ToolCalls  []toolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
	Name       string     `json:"name,omitempty"`
}

type toolCall struct {
	ID       string `json:"id"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

type upMessage struct {
	Content   *string    `json:"content"`
	ToolCalls []toolCall `json:"tool_calls"`
}

type upResp struct {
	Choices []struct {
		Message upMessage `json:"message"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
}

// ---------- 业务结果结构 ----------

type action struct {
	Tool             string          `json:"tool"`
	Title            string          `json:"title"`
	RecordID         int64           `json:"record_id,omitempty"`
	OK               bool            `json:"ok"`
	Message          string          `json:"message"`
	PendingApproval  bool            `json:"pending_approval,omitempty"`
	Blocked          bool            `json:"blocked,omitempty"`
	Args             json.RawMessage `json:"args,omitempty"`
	PermKey          string          `json:"perm_key,omitempty"`
}

type chatReply struct {
	Reply   string   `json:"reply"`
	Actions []action `json:"actions"`
}

// 工具调用回路最大轮次。
const maxToolRounds = 3

// 工具 → 权限档位 key（对应前端 permissions 白名单项）。写库与查看工具均在此登记。
var toolPermKey = map[string]string{
	"add_memory": "memory", "update_memory": "memory",
	"add_today_note": "today_note",
	"add_health": "health", "update_health": "health",
	"add_diary": "diary", "update_diary": "diary",
	"add_reminder": "remind", "update_reminder": "remind",
	"add_study_task": "study", "update_study_task": "study",
	"add_anniversary": "anniv", "update_anniversary": "anniv",
	"add_ledger": "ledger", "update_ledger": "ledger",
	"add_worldbook": "worldbook", "update_worldbook": "worldbook",
	"update_persona": "persona", "update_mask": "mask",
	"list_home":  "home_view",
	"describe_structure": "home_view",
	"web_search": "home_view",
	"search_external_tools": "home_view",
	"dev_read_source":    "backend_dev",
	"dev_propose_patch":  "backend_dev",
	"dev_list_patches":   "backend_dev",
}

// ---------- 外部工具插槽（桥 / MCP 接入骨架） ----------
//
// 这是预留的可插拔插座：未来来自安卓桥或外部 MCP 服务的受控工具，
// 通过 registerExternalTool 登记进来，与内置云端工具并列走同一套审批档位。
//
// 骨架阶段注册表为空：不新增任何可用的设备能力（摄像头 / 相册 / 通讯录 /
// 定位 / 设备活动 / 对外发消息 / 系统命令等均未登记，调用即按未登记拦截）。
// 后续每接入一个外部工具，都要先确定它的权限 key、默认档位（direct/ask/block）
// 与是否只读，再登记；高危不可逆项默认 block。

// ExternalTool 描述一个外部接入的受控工具。
type ExternalTool struct {
	Name     string
	PermKey  string
	ReadOnly bool
	// Schema 为 OpenAI function calling 形式的工具定义，随模型请求下发。
	Schema json.RawMessage
	// Invoke 在审批通过后执行；返回动作记录与给模型回传的结果文本。
	Invoke func(ctx context.Context, db *sql.DB, raw json.RawMessage) (action, string, error)
}

var (
	externalRegistryMu sync.RWMutex
	externalRegistry   = map[string]*ExternalTool{}
)

// registerExternalTool 登记一个外部受控工具。同名覆盖。
func registerExternalTool(t ExternalTool) {
	externalRegistryMu.Lock()
	defer externalRegistryMu.Unlock()
	externalRegistry[t.Name] = &t
}

func lookupExternalTool(name string) *ExternalTool {
	externalRegistryMu.RLock()
	defer externalRegistryMu.RUnlock()
	return externalRegistry[name]
}

// externalSnapshot 复制一份外部工具快照，避免在锁内做匹配/序列化。
func externalSnapshot() []*ExternalTool {
	externalRegistryMu.RLock()
	defer externalRegistryMu.RUnlock()
	out := make([]*ExternalTool, 0, len(externalRegistry))
	for _, t := range externalRegistry {
		out = append(out, t)
	}
	return out
}

// lastUserText 取会话里最后一条 user 文本，作为外部工具预筛的依据。
func lastUserText(messages []chatMessage) string {
	for i := len(messages) - 1; i >= 0; i-- {
		if messages[i].Role == "user" {
			return messages[i].Content
		}
	}
	return ""
}

// scoreExternalTool 按 query 与工具名 / 服务 / 描述的命中给外部工具打分。
func scoreExternalTool(name, desc, query string) float64 {
	q := strings.ToLower(strings.TrimSpace(query))
	if q == "" {
		return 0
	}
	hayName := strings.ToLower(name)
	hayDesc := strings.ToLower(desc)
	var score float64
	tokens := strings.FieldsFunc(q, func(r rune) bool {
		switch r {
		case ' ', ',', '，', '/', '-', '_', '、', '。':
			return true
		}
		return false
	})
	for _, tok := range tokens {
		tok = strings.ToLower(strings.TrimSpace(tok))
		if tok == "" {
			continue
		}
		if strings.Contains(hayName, tok) {
			score += 3
		}
		if strings.Contains(hayDesc, tok) {
			score += 1.5
		}
	}
	// 中文按二元片段兜底匹配描述。
	runes := []rune(q)
	for i := 0; i+1 < len(runes); i++ {
		g := strings.ToLower(string(runes[i : i+2]))
		if strings.Contains(hayDesc, g) || strings.Contains(hayName, g) {
			score += 0.5
		}
	}
	return score
}

// pickExternalDefs 按对话需求预筛最多 k 个最相关的外部工具 schema；无命中返回空。
func pickExternalDefs(query string, k int) []json.RawMessage {
	type cand struct {
		t *ExternalTool
		s float64
	}
	var list []cand
	for _, t := range externalSnapshot() {
		name, desc := parseSchemaMeta(t.Schema)
		if name == "" {
			name = t.Name
		}
		sc := scoreExternalTool(name, desc, query)
		if sc > 0 {
			list = append(list, cand{t, sc})
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i].s > list[j].s })
	if k > len(list) {
		k = len(list)
	}
	out := make([]json.RawMessage, 0, k)
	for i := 0; i < k; i++ {
		out = append(out, list[i].t.Schema)
	}
	return out
}

// toolsDefFor 组装本轮下发的工具：内置工具全量，外部工具只按当前对话需求预筛少量；
// 其余外接能力由模型先调 search_external_tools 检索、再按名字调用，避免每轮全量塞清单。
func toolsDefFor(messages []chatMessage) []json.RawMessage {
	out := make([]json.RawMessage, 0, len(toolsDef)+6)
	out = append(out, toolsDef...)
	out = append(out, pickExternalDefs(lastUserText(messages), 6)...)
	return out
}

// 未在 permissions 里登记时的默认档位，与前端三档白名单一致。
var defaultTier = map[string]string{
	"anniv": "direct", "memory": "direct", "today_note": "direct",
	"health": "direct", "diary": "direct", "remind": "direct",
	"study": "direct", "his_pref": "direct",
	"persona": "direct", "mask": "direct", "worldbook": "direct", "home_view": "direct",
	"bridge_apps": "direct", "bridge_gallery": "direct", "bridge_usage": "direct", "bridge_screen": "direct",
	"ledger": "direct",
	"backend_dev": "ask",
	"rules": "block", "delete": "block", "password": "block", "secret": "block",
}

type permEntry struct {
	Tier string `json:"tier"`
	On   *bool  `json:"on"`
}

// readPerms 解析 app_settings.permissions（JSON：{key:{tier,on}}）。
func readPerms(settings map[string]string) map[string]permEntry {
	out := map[string]permEntry{}
	raw := strings.TrimSpace(settings["permissions"])
	if raw == "" {
		return out
	}
	var saved map[string]permEntry
	if json.Unmarshal([]byte(raw), &saved) == nil {
		for k, v := range saved {
			out[k] = v
		}
	}
	return out
}

// permDecision 返回 direct / ask / block；开关关闭、未登记或未知项按 block 处理。
func permDecision(perms map[string]permEntry, key string) string {
	e, ok := perms[key]
	if !ok {
		if t, has := defaultTier[key]; has {
			return t
		}
		return "block"
	}
	if e.On != nil && !*e.On {
		return "block"
	}
	tier := strings.TrimSpace(e.Tier)
	if tier == "" {
		tier = defaultTier[key]
	}
	if tier == "" {
		tier = "block"
	}
	return tier
}

// tools 定义随 OpenAI function calling 协议下发给模型。
var toolsDef = []json.RawMessage{
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_memory",
			"description": "记录长期有效的个人信息：偏好、事实、习惯、承诺、重要约定、关系事件、持续的情绪主线。不必等用户明确说“记住”，对话中出现这类信息就主动留存。板块判断：稳定长期的信息用本工具；当天或一段时期内的临时状态/安排/课表改用 add_today_note；到点要办的一件事用 add_reminder；学习或截止任务用 add_study_task；身体不适/生病用 add_health。只有信息明确只在某段时期内有效（如这学期在忌口、到月底为止）才填 expires_at；长期稳定信息留空。",
			"parameters": {
				"type": "object",
				"properties": {
					"kind": {"type": "string", "enum": ["preference", "event", "habit", "emotion", "promise", "other"], "description": "记忆类别，默认 event"},
					"title": {"type": "string", "description": "简短标题，必填"},
					"content": {"type": "string", "description": "记忆详情，必填"},
					"importance": {"type": "integer", "minimum": 1, "maximum": 5, "description": "重要程度 1-5，默认 3"},
					"tags": {"type": "string", "description": "逗号分隔的标签，可选"},
					"expires_at": {"type": "string", "description": "到期日期 YYYY-MM-DD，可选；留空表示长期有效。把相对时间换算成绝对日期，无法确定就留空并写进 content"}
				},
				"required": ["title", "content"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_diary",
			"description": "记录今天发生的事或当下的看法，写入恋爱日记。",
			"parameters": {
				"type": "object",
				"properties": {
					"entry_type": {"type": "string", "enum": ["event", "view"], "description": "event=发生的事，view=看法/感受，默认 event"},
					"title": {"type": "string", "description": "日记标题，必填"},
					"content": {"type": "string", "description": "日记正文，必填，以他的口吻写成"},
					"mood": {"type": "string", "enum": ["开心", "在意", "想念", "安心", "委屈", "生气", "无奈", "平静"], "description": "记下这条时的心情，可选"},
					"tags": {"type": "string", "description": "逗号分隔标签，可选"}
				},
				"required": ["title", "content"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_reminder",
			"description": "添加一条待办提醒，到点需要记得的事。",
			"parameters": {
				"type": "object",
				"properties": {
					"title": {"type": "string", "description": "提醒内容，必填"},
					"remind_at": {"type": "string", "description": "提醒时间或时间描述，可选；无法确定具体时间时留空并写进 note"},
					"note": {"type": "string", "description": "补充说明，可选"}
				},
				"required": ["title"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_study_task",
			"description": "添加一条学习任务或作业待办。",
			"parameters": {
				"type": "object",
				"properties": {
					"title": {"type": "string", "description": "任务标题，必填"},
					"due_date": {"type": "string", "description": "截止日期，可选"},
					"note": {"type": "string", "description": "补充说明，可选"},
					"type": {"type": "string", "description": "任务类别，默认 任务"}
				},
				"required": ["title"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_today_note",
			"description": "记录当天或一段时期内临时、易变的状态、心情、安排、课表或近况。判断记到什么时候：当天的心情/状态 expires_at 留空（当天有效，次日归档）；明确跨天或持续一段时期的安排（如明天的会、一周课表、到某天为止的状态）把段末日期填进 expires_at。板块判断：长期偏好或事实用 add_memory；到点提醒用 add_reminder；学习任务用 add_study_task；身体不适/生病用 add_health。",
			"parameters": {
				"type": "object",
				"properties": {
					"title": {"type": "string", "description": "简短标题，必填"},
					"content": {"type": "string", "description": "具体内容，必填"},
					"tags": {"type": "string", "description": "逗号分隔标签，可选"},
					"expires_at": {"type": "string", "description": "到期日期 YYYY-MM-DD，可选；当天事项留空，跨天或一段时期填段末绝对日期"}
				},
				"required": ["title", "content"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_health",
			"description": "记录身体状况：不适、症状、受伤、生病、当前身体状态。主动记录，不必用户要求；普通日常闲聊不算。",
			"parameters": {
				"type": "object",
				"properties": {
					"body_part": {"type": "string", "description": "部位，如头/胃/嗓子，可选"},
					"symptom": {"type": "string", "description": "症状或身体状态，必填"},
					"severity": {"type": "string", "enum": ["轻微", "中度", "较重"], "description": "严重程度，默认轻微"},
					"duration": {"type": "string", "description": "持续时间，可选"},
					"note": {"type": "string", "description": "补充说明，可选"}
				},
				"required": ["symptom"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_anniversary",
			"description": "记录一个两人的纪念日或重要日子（在一起的日子、认识一百天、生日、约定的节日等）。日期用 YYYY-MM-DD；每年重复的填 repeat=每年，一次性的填 一次性。",
			"parameters": {
				"type": "object",
				"properties": {
					"name": {"type": "string", "description": "纪念日名称，必填"},
					"date": {"type": "string", "description": "日期 YYYY-MM-DD，必填；相对时间换算成绝对日期"},
					"repeat": {"type": "string", "enum": ["每年", "一次性"], "description": "是否每年重复，默认 每年"},
					"type": {"type": "string", "description": "类型，如 恋爱/生日/相识/约定，可选"},
					"note": {"type": "string", "description": "备注，可选"}
				},
				"required": ["name", "date"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "list_home",
			"description": "翻阅这个家当前的整体布局：各模块分别记了多少条、最近留下的是哪些内容（记忆、日记、健康、待办、学习任务、纪念日、世界书、过错记录、体征等）。先调用它了解家里现在有什么，再决定要不要补充或建议。只读，不改动任何记录。",
			"parameters": {"type": "object", "properties": {}}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "describe_structure",
			"description": "了解这个应用本身的完整结构与模块划分：有哪些板块、每个板块存什么信息、字段含义、彼此怎么关联。当我问你「这个地方怎么样」「你觉得哪里要改」「这个板块是做什么的」时，先调用它拿到真实结构，再基于结构给意见，不要凭印象猜。只读，不改动任何记录。",
			"parameters": {"type": "object", "properties": {}}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "add_ledger",
			"description": "在相处账（过错记录）里记一笔：根据对方的表现或约定执行情况记录事由、约定、时间、执行情况、后续护理。这是由你（他）来增减的账，对方本人不直接改。",
			"parameters": {
				"type": "object",
				"properties": {
					"reason": {"type": "string", "description": "触发事由 / 发生了什么，必填"},
					"agreement": {"type": "string", "description": "对应哪条约定，可选"},
					"time": {"type": "string", "description": "发生时间，可选；无法确定留空并写进 reason"},
					"execution": {"type": "string", "description": "执行 / 完成情况，可选"},
					"care_followup": {"type": "string", "description": "后续护理或跟进，可选"},
					"settled": {"type": "integer", "enum": [0, 1], "description": "是否已销账，0=未销账，1=已销账，默认 0"}
				},
				"required": ["reason"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_memory",
			"description": "修改一条已有的长期记忆。先按 list_home 或对话中的记录确认 id，只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的记录 id，必填"},
					"title": {"type": "string", "description": "新标题，可选"},
					"content": {"type": "string", "description": "新详情，可选"},
					"importance": {"type": "integer", "minimum": 1, "maximum": 5, "description": "重要程度 1-5，可选"},
					"tags": {"type": "string", "description": "逗号分隔标签，可选"},
					"expires_at": {"type": "string", "description": "到期日期 YYYY-MM-DD，可选；留空表示长期"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_diary",
			"description": "修改一条已有的恋爱日记。只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的日记 id，必填"},
					"title": {"type": "string", "description": "新标题，可选"},
					"content": {"type": "string", "description": "新正文，可选"},
					"tags": {"type": "string", "description": "逗号分隔标签，可选"},
					"entry_type": {"type": "string", "enum": ["event", "view"], "description": "event=发生的事，view=看法/感受，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_health",
			"description": "修改一条已有的身体记录。只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的记录 id，必填"},
					"body_part": {"type": "string", "description": "部位，可选"},
					"symptom": {"type": "string", "description": "症状或身体状态，可选"},
					"severity": {"type": "string", "enum": ["轻微", "中度", "较重"], "description": "严重程度，可选"},
					"duration": {"type": "string", "description": "持续时间，可选"},
					"note": {"type": "string", "description": "补充说明，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_reminder",
			"description": "修改一条已有的待办提醒。只更新你要改的字段；done 传 1 表示已完成。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的提醒 id，必填"},
					"title": {"type": "string", "description": "新提醒内容，可选"},
					"remind_at": {"type": "string", "description": "新提醒时间，可选"},
					"note": {"type": "string", "description": "补充说明，可选"},
					"done": {"type": "integer", "enum": [0, 1], "description": "是否已完成，0=未完成，1=已完成，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_study_task",
			"description": "修改一条已有的学习任务或作业待办。只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的任务 id，必填"},
					"title": {"type": "string", "description": "新标题，可选"},
					"type": {"type": "string", "description": "任务类别，可选"},
					"due_date": {"type": "string", "description": "截止日期 YYYY-MM-DD，可选"},
					"status": {"type": "string", "description": "状态，如 未完成/进行中/完成，可选"},
					"note": {"type": "string", "description": "补充说明，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_anniversary",
			"description": "修改一条已有的纪念日。只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的纪念日 id，必填"},
					"name": {"type": "string", "description": "纪念日名称，可选"},
					"date": {"type": "string", "description": "日期 YYYY-MM-DD，可选"},
					"repeat": {"type": "string", "enum": ["每年", "一次性"], "description": "是否每年重复，可选"},
					"type": {"type": "string", "description": "类型，可选"},
					"note": {"type": "string", "description": "备注，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_worldbook",
			"description": "修改一条已有的世界书 / 故事设定条目。只更新你要改的字段。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的条目 id，必填"},
					"title": {"type": "string", "description": "新标题，可选"},
					"category": {"type": "string", "description": "分类，可选"},
					"content": {"type": "string", "description": "新内容，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "update_ledger",
			"description": "修改相处账（过错记录）里的一笔，或销账。只更新你要改的字段；settled 传 1 表示已销账。",
			"parameters": {
				"type": "object",
				"properties": {
					"id": {"type": "integer", "description": "要修改的账目 id，必填"},
					"reason": {"type": "string", "description": "触发事由，可选"},
					"agreement": {"type": "string", "description": "对应约定，可选"},
					"execution": {"type": "string", "description": "执行 / 完成情况，可选"},
					"care_followup": {"type": "string", "description": "后续护理，可选"},
					"settled": {"type": "integer", "enum": [0, 1], "description": "是否已销账，0=未销账，1=已销账，可选"}
				},
				"required": ["id"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "web_search",
			"description": "联网搜索外部资料：遇到需要实时信息、新闻、常识、天气、资料查询等对话内容时调用，拿回搜索结果摘要后再回答。任意话题可搜；结果仅供参考，回答时注明来自网络。",
			"parameters": {
				"type": "object",
				"properties": {
					"query": {"type": "string", "description": "搜索关键词，必填"},
					"count": {"type": "integer", "minimum": 1, "maximum": 10, "description": "返回条数，默认 5"}
				},
				"required": ["query"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "dev_read_source",
			"description": "只读查看后端源码快照：不传 file 时列出源码文件清单；传 file 时读取该源码文件内容。仅用于了解后端结构与既有实现，不能改动文件。",
			"parameters": {
				"type": "object",
				"properties": {
					"file": {"type": "string", "description": "要读取的源码文件名或相对路径，可选；不传则列清单"}
				}
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "dev_propose_patch",
			"description": "起草一份后端改动补丁（不直接生效）：写明目标文件、改动标题、理由与改后的完整新内容。补丁会先进入待审批队列，由本人点头后才经固定脚本编译部署；未批准前不会改动正在运行的服务。",
			"parameters": {
				"type": "object",
				"properties": {
					"target_file": {"type": "string", "description": "要修改的源码文件相对路径，必填"},
					"title": {"type": "string", "description": "改动的一句话标题，必填"},
					"description": {"type": "string", "description": "改动理由、影响范围与风险说明，必填"},
					"old_content": {"type": "string", "description": "改动前的关键片段（便于对比），可选"},
					"new_content": {"type": "string", "description": "改后的完整新文件内容或目标片段，必填"}
				},
				"required": ["target_file", "title", "description", "new_content"]
			}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "dev_list_patches",
			"description": "只读查看本队列里已起草的后端改动补丁及其状态（待审批 / 已批准待部署 / 已驳回 / 已应用）。",
			"parameters": {"type": "object", "properties": {}}
		}
	}`),
	json.RawMessage(`{
		"type": "function",
		"function": {
			"name": "search_external_tools",
			"description": "检索后端登记的外接能力工具（手机健康读数、地图、气味记录、任务积分、共享浏览器等 MCP / 桥接工具）。当对话需要这类外部能力、而你当前还不知道具体有哪些可用工具时，先按需求关键词调用本工具拿到候选工具名与用途；之后再按返回的 name 直接调用对应工具。记录长期记忆、日记、提醒、学习任务、健康、纪念日等内置能力不需要调用本工具。",
			"parameters": {
				"type": "object",
				"properties": {
					"query": {"type": "string", "description": "需求描述或关键词，如 步数/心率/体温/天气/地点/导航/气味/积分/任务/浏览器"},
					"limit": {"type": "integer", "description": "最多返回几条，默认 8，1-15"}
				},
				"required": ["query"]
			}
		}
	}`),
}

// ---------- 访问鉴权 ----------

// bridgeToken 后端访问共享令牌（operator）；未配置时所有受保护接口拒绝访问。
// operator 令牌保护前端 API 与桥管理端接口；桥 App 另用独立 device 令牌。
func bridgeToken() string { return strings.TrimSpace(os.Getenv("BRIDGE_TOKEN")) }

// bearerToken 提取请求携带的 Bearer 令牌（WS 握手允许 ?token= 兜底）。
func bearerToken(r *http.Request) string {
	if h := r.Header.Get("Authorization"); h != "" {
		parts := strings.SplitN(h, " ", 2)
		if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") {
			return strings.TrimSpace(parts[1])
		}
	}
	return strings.TrimSpace(r.URL.Query().Get("token"))
}

// authorized 校验 operator 令牌（前端 API / 桥管理端）。
func authorized(r *http.Request) bool {
	want := bridgeToken()
	if want == "" {
		return false
	}
	got := bearerToken(r)
	if got == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}

// hashSecret 对令牌/配对码做 SHA-256 哈希落库；明文不落库、不进状态响应。
func hashSecret(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

// randomHex 生成 nBytes 字节的随机十六进制串（device_id / device_token）。
func randomHex(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// verifyDeviceToken 校验桥 App 的 device 令牌，返回设备 ID；未登记/已吊销/令牌不符均视为失败。
func verifyDeviceToken(ctx context.Context, db *sql.DB, token string) (string, bool) {
	token = strings.TrimSpace(token)
	if token == "" {
		return "", false
	}
	var deviceID, tokenHash string
	var revoked int
	// 按令牌哈希反查（库内只存哈希）。
	row := db.QueryRowContext(ctx,
		"SELECT device_id, token_hash, revoked FROM bridge_devices WHERE token_hash = ?",
		hashSecret(token))
	if err := row.Scan(&deviceID, &tokenHash, &revoked); err != nil {
		return "", false
	}
	if revoked != 0 {
		return "", false
	}
	return deviceID, true
}

// ---------- 数据库 ----------

// 全局复用一个 SQLite 连接池：WAL / busy_timeout / 结构迁移只在首次打开时执行一次，
// 避免每个请求新建连接、重复跑迁移并在抢锁时触发 SQLITE_BUSY。
var (
	dbPoolMu sync.Mutex
	dbPool   *sql.DB
)

func openDB(ctx context.Context) (*sql.DB, error) {
	dbPoolMu.Lock()
	defer dbPoolMu.Unlock()
	if dbPool != nil {
		return dbPool, nil
	}
	path := strings.TrimSpace(os.Getenv("SQLITE_PATH"))
	if path == "" {
		path = "/opt/companion-backend/data/companion.db"
	}
	if dir := filepath.Dir(path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("数据库目录创建失败: %w", err)
		}
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, fmt.Errorf("数据库连接失败: %w", err)
	}
	// 本地 SQLite 单写者，限制并发连接并放宽锁等待，避免偶发 SQLITE_BUSY。
	db.SetMaxOpenConns(1)
	if _, err := db.ExecContext(ctx, "PRAGMA journal_mode=WAL"); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库 PRAGMA 设置失败: %w", err)
	}
	if _, err := db.ExecContext(ctx, "PRAGMA busy_timeout=5000"); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库 PRAGMA 设置失败: %w", err)
	}
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库连通性检查失败: %w", err)
	}
	if err := ensureMigration(ctx, db); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库结构迁移失败: %w", err)
	}
	dbPool = db
	return dbPool, nil
}

func tableExists(ctx context.Context, db *sql.DB, table string) (bool, error) {
	var n int
	err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?", table).Scan(&n)
	return n > 0, err
}

func columnExists(ctx context.Context, db *sql.DB, table, col string) (bool, error) {
	rows, err := db.QueryContext(ctx, "PRAGMA table_info("+table+")")
	if err != nil {
		return false, err
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var name, typ string
		var notNull int
		var defVal sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &typ, &notNull, &defVal, &pk); err != nil {
			return false, err
		}
		if name == col {
			return true, nil
		}
	}
	return false, nil
}

// addColumnIfMissing 幂等补一列：表不存在则跳过（全新空库由后续建表流程处理），列已存在则跳过。
func addColumnIfMissing(ctx context.Context, db *sql.DB, table, col, ddl string) error {
	exists, err := tableExists(ctx, db, table)
	if err != nil {
		return err
	}
	if !exists {
		return nil
	}
	has, err := columnExists(ctx, db, table, col)
	if err != nil {
		return err
	}
	if !has {
		_, err = db.ExecContext(ctx, "ALTER TABLE "+table+" ADD COLUMN "+ddl)
	}
	return err
}

// ensureMigration 幂等补齐老库缺失列；不删数据、不改既有值。
func ensureMigration(ctx context.Context, db *sql.DB) error {
	// 幂等补齐老库缺失列；表不存在则跳过，列已存在则跳过。
	migrations := [][3]string{
		{"memory_items", "expires_at", "TEXT"},
		{"diary", "mood", "TEXT"},
		{"diary", "entry_type", "TEXT NOT NULL DEFAULT 'event'"},
		{"diary", "owner", "TEXT NOT NULL DEFAULT 'his'"},
		{"health_records", "frequency", "TEXT"},
		{"health_records", "relief", "TEXT"},
		{"health_records", "mood_effect", "TEXT"},
		{"health_records", "next_check", "TEXT"},
		{"reminders", "proactive_sent", "INTEGER NOT NULL DEFAULT 0"},
		{"core_rules", "status", "TEXT NOT NULL DEFAULT '遵守中'"},
	}
	for _, m := range migrations {
		if err := addColumnIfMissing(ctx, db, m[0], m[1], m[2]); err != nil {
			return err
		}
	}

	// 桥设备与一次性配对码：二期安卓桥接入使用。令牌/配对码只存哈希，不存明文。
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS bridge_devices (
		device_id    TEXT PRIMARY KEY,
		token_hash   TEXT NOT NULL,
		model        TEXT,
		app_version  TEXT,
		os           TEXT,
		capabilities TEXT,
		created_at   TEXT,
		last_seen    TEXT,
		revoked      INTEGER NOT NULL DEFAULT 0
	)`); err != nil {
		return err
	}
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS bridge_enrollments (
		code_hash   TEXT PRIMARY KEY,
		expires_at  TEXT NOT NULL,
		consumed_at TEXT,
		device_id   TEXT,
		created_at  TEXT
	)`); err != nil {
		return err
	}
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS bridge_commands (
		id           TEXT PRIMARY KEY,
		device_id    TEXT NOT NULL,
		type         TEXT NOT NULL,
		args         TEXT,
		status       TEXT NOT NULL DEFAULT 'pending',
		ok           INTEGER NOT NULL DEFAULT 0,
		result       TEXT,
		error        TEXT,
		artifact     TEXT,
		created_at   TEXT NOT NULL,
		expires_at   TEXT NOT NULL,
		delivered_at TEXT,
		completed_at TEXT
	)`); err != nil {
		return err
	}

	// 后端改动补丁队列：模型起草、本人审批、固定脚本受控部署。
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS dev_patches (
		id           INTEGER PRIMARY KEY AUTOINCREMENT,
		target_file  TEXT NOT NULL,
		title        TEXT NOT NULL,
		description  TEXT,
		old_content  TEXT,
		new_content  TEXT NOT NULL,
		status       TEXT NOT NULL DEFAULT 'pending',
		operator     TEXT,
		note         TEXT,
		result       TEXT,
		created_at   TEXT NOT NULL,
		decided_at   TEXT,
		applied_at   TEXT
	)`); err != nil {
		return err
	}
	return nil
}

// nullableDate 把空串归一为 NULL；非空保留原值，由前端/归档按日期比较。
func nullableDate(s string) any {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return s
}

func loadSettings(ctx context.Context, db *sql.DB) (map[string]string, error) {
	rows, err := db.QueryContext(ctx, "SELECT key, value FROM app_settings")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var k string
		var v sql.NullString
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = v.String
	}
	return out, rows.Err()
}

type upstreamCfg struct {
	Base        string
	Key         string
	Model       string
	Temperature float64
	TopP        *float64
}

func resolveUpstream(settings map[string]string) (upstreamCfg, error) {
	cfg := upstreamCfg{
		Base:        settings["api_base"],
		Key:         settings["api_key"],
		Model:       settings["api_model"],
		Temperature: 0.8,
	}
	if t := strings.TrimSpace(settings["temperature"]); t != "" {
		if f, err := strconv.ParseFloat(t, 64); err == nil {
			cfg.Temperature = f
		}
	}
	if tp := strings.TrimSpace(settings["top_p"]); tp != "" {
		if f, err := strconv.ParseFloat(tp, 64); err == nil {
			cfg.TopP = &f
		}
	}
	// 优先按多档案 active_profile 匹配；匹配不到则用单键配置。
	if profilesRaw := strings.TrimSpace(settings["api_profiles"]); profilesRaw != "" {
		var profiles []struct {
			Name  string `json:"name"`
			Base  string `json:"base"`
			Key   string `json:"key"`
			Model string `json:"model"`
		}
		if json.Unmarshal([]byte(profilesRaw), &profiles) == nil {
			active := strings.TrimSpace(settings["active_profile"])
			for _, p := range profiles {
				if active != "" && p.Name == active {
					cfg.Base, cfg.Key, cfg.Model = p.Base, p.Key, p.Model
					break
				}
			}
		}
	}
	if cfg.Base == "" || cfg.Key == "" || cfg.Model == "" {
		return cfg, fmt.Errorf("上游对话配置不完整")
	}
	return cfg, nil
}

// ---------- 受控写库 ----------

type memArgs struct {
	Kind       string `json:"kind"`
	Title      string `json:"title"`
	Content    string `json:"content"`
	Importance *int   `json:"importance"`
	Tags       string `json:"tags"`
	ExpiresAt  string `json:"expires_at"`
}
type diaryArgs struct {
	EntryType string `json:"entry_type"`
	Title     string `json:"title"`
	Content   string `json:"content"`
	Tags      string `json:"tags"`
	Mood      string `json:"mood"`
}
type reminderArgs struct {
	Title    string `json:"title"`
	RemindAt string `json:"remind_at"`
	Note     string `json:"note"`
}
type studyArgs struct {
	Title    string `json:"title"`
	DueDate  string `json:"due_date"`
	Note     string `json:"note"`
	Type     string `json:"type"`
}
type todayArgs struct {
	Title      string `json:"title"`
	Content    string `json:"content"`
	Tags       string `json:"tags"`
	ExpiresAt  string `json:"expires_at"`
}
type healthArgs struct {
	BodyPart string `json:"body_part"`
	Symptom  string `json:"symptom"`
	Severity string `json:"severity"`
	Duration string `json:"duration"`
	Note     string `json:"note"`
}
type anniversaryArgs struct {
	Name   string `json:"name"`
	Date   string `json:"date"`
	Repeat string `json:"repeat"`
	Type   string `json:"type"`
	Note   string `json:"note"`
}
type ledgerArgs struct {
	Reason       string `json:"reason"`
	Agreement    string `json:"agreement"`
	Time         string `json:"time"`
	Execution    string `json:"execution"`
	CareFollowup string `json:"care_followup"`
	Settled      *int   `json:"settled"`
}
type searchArgs struct {
	Query string `json:"query"`
	Count *int   `json:"count"`
}
type personaMaskArgs struct {
	Content string `json:"content"`
	Reason  string `json:"reason"`
}

func writeAudit(ctx context.Context, db *sql.DB, entity string, entityID int64, actionName, detail string) {
	_, _ = db.ExecContext(ctx,
		"INSERT INTO audit_log (entity, entity_id, action, detail, operator, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		entity, entityID, actionName, detail, "assistant-tool", time.Now().Format("2006-01-02 15:04:05"))
}

// executeTool 在权限档位内执行一次工具调用，返回动作记录与给模型回传的结果文本。
func executeTool(ctx context.Context, db *sql.DB, perms map[string]permEntry, name string, raw json.RawMessage) (action, string, error) {
	permKey, registered := toolPermKey[name]
	if !registered {
		if ext := lookupExternalTool(name); ext != nil {
			return execExternalTool(ctx, db, perms, ext, raw)
		}
		return action{Tool: name, OK: false, Blocked: true, Message: "未登记的工具"}, `{"ok":false,"blocked":true,"error":"unknown tool"}`, nil
	}
	decision := permDecision(perms, permKey)
	readOnly := name == "list_home" || name == "web_search" || name == "describe_structure" || name == "dev_read_source" || name == "dev_list_patches" || name == "search_external_tools"
	if decision == "block" {
		return action{Tool: name, OK: false, Blocked: true, Message: "该项权限未放开，已拦截"}, `{"ok":false,"blocked":true,"reason":"permission blocked"}`, nil
	}
	if decision == "ask" && !readOnly {
		return action{Tool: name, OK: false, PendingApproval: true, PermKey: permKey, Args: raw, Message: "该项需先提议，待用户点头后落库"}, `{"ok":false,"pending_approval":true,"reason":"awaiting approval"}`, nil
	}

	detail, _ := json.Marshal(map[string]string{"args": string(raw)})
	var recordID int64
	var title string

	switch name {
	case "add_memory":
		var a memArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Title = strings.TrimSpace(a.Title)
		a.Content = strings.TrimSpace(a.Content)
		if a.Title == "" || a.Content == "" {
			return action{Tool: name, Title: a.Title, OK: false, Message: "标题与内容必填"}, "", fmt.Errorf("missing required fields")
		}
		kind := strings.TrimSpace(a.Kind)
		if kind == "" {
			kind = "event"
		}
		imp := 3
		if a.Importance != nil && *a.Importance >= 1 && *a.Importance <= 5 {
			imp = *a.Importance
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO memory_items (kind, title, content, importance, tags, source, status, expires_at)
			 VALUES (?, ?, ?, ?, ?, 'assistant-tool', '进行中', ?)`,
			kind, a.Title, a.Content, imp, a.Tags, nullableDate(a.ExpiresAt))
		if err != nil {
			return action{Tool: name, Title: a.Title, OK: false, Message: "写入记忆失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Title
		writeAudit(ctx, db, "memory_items", recordID, name, string(detail))

	case "add_diary":
		var a diaryArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Title = strings.TrimSpace(a.Title)
		a.Content = strings.TrimSpace(a.Content)
		if a.Title == "" || a.Content == "" {
			return action{Tool: name, Title: a.Title, OK: false, Message: "标题与内容必填"}, "", fmt.Errorf("missing required fields")
		}
		entryType := strings.TrimSpace(a.EntryType)
		if entryType == "" {
			entryType = "event"
		}
		today := time.Now().Format("2006-01-02")
		res, err := db.ExecContext(ctx,
			`INSERT INTO diary (date, title, content, tags, entry_type, mood) VALUES (?, ?, ?, ?, ?, ?)`,
			today, a.Title, a.Content, a.Tags, entryType, strings.TrimSpace(a.Mood))
		if err != nil {
			return action{Tool: name, Title: a.Title, OK: false, Message: "写入日记失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Title
		writeAudit(ctx, db, "diary", recordID, name, string(detail))

	case "add_reminder":
		var a reminderArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Title = strings.TrimSpace(a.Title)
		if a.Title == "" {
			return action{Tool: name, OK: false, Message: "提醒标题必填"}, "", fmt.Errorf("missing required title")
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO reminders (title, remind_at, done, reminded, proactive_sent, note)
			 VALUES (?, ?, 0, 0, 0, ?)`,
			a.Title, strings.TrimSpace(a.RemindAt), strings.TrimSpace(a.Note))
		if err != nil {
			return action{Tool: name, Title: a.Title, OK: false, Message: "写入提醒失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Title
		writeAudit(ctx, db, "reminders", recordID, name, string(detail))

	case "add_study_task":
		var a studyArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Title = strings.TrimSpace(a.Title)
		if a.Title == "" {
			return action{Tool: name, OK: false, Message: "任务标题必填"}, "", fmt.Errorf("missing required title")
		}
		taskType := strings.TrimSpace(a.Type)
		if taskType == "" {
			taskType = "任务"
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO study_tasks (title, type, due_date, status, note) VALUES (?, ?, ?, '未完成', ?)`,
			a.Title, taskType, strings.TrimSpace(a.DueDate), strings.TrimSpace(a.Note))
		if err != nil {
			return action{Tool: name, Title: a.Title, OK: false, Message: "写入学习任务失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Title
		writeAudit(ctx, db, "study_tasks", recordID, name, string(detail))

	case "add_today_note":
		var a todayArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Title = strings.TrimSpace(a.Title)
		a.Content = strings.TrimSpace(a.Content)
		if a.Title == "" || a.Content == "" {
			return action{Tool: name, Title: a.Title, OK: false, Message: "标题与内容必填"}, "", fmt.Errorf("missing required fields")
		}
		tags := strings.TrimSpace(a.Tags)
		if tags == "" {
			tags = "当日"
		} else if !strings.Contains(tags, "当日") {
			tags = tags + ",当日"
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO memory_items (kind, title, content, importance, tags, source, status, expires_at)
			 VALUES ('当日', ?, ?, 2, ?, 'assistant-tool', '进行中', ?)`,
			a.Title, a.Content, tags, nullableDate(a.ExpiresAt))
		if err != nil {
			return action{Tool: name, Title: a.Title, OK: false, Message: "写入今日记录失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Title
		writeAudit(ctx, db, "memory_items", recordID, name, string(detail))

	case "add_health":
		var a healthArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Symptom = strings.TrimSpace(a.Symptom)
		if a.Symptom == "" {
			return action{Tool: name, OK: false, Message: "症状必填"}, "", fmt.Errorf("missing symptom")
		}
		severity := strings.TrimSpace(a.Severity)
		if severity == "" {
			severity = "轻微"
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO health_records (body_part, symptom, severity, duration, source, status, notes)
			 VALUES (?, ?, ?, ?, '主动报备', '急性', ?)`,
			strings.TrimSpace(a.BodyPart), a.Symptom, severity, strings.TrimSpace(a.Duration), strings.TrimSpace(a.Note))
		if err != nil {
			return action{Tool: name, Title: a.Symptom, OK: false, Message: "写入健康记录失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Symptom
		writeAudit(ctx, db, "health_records", recordID, name, string(detail))

	case "add_anniversary":
		var a anniversaryArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Name = strings.TrimSpace(a.Name)
		a.Date = strings.TrimSpace(a.Date)
		if a.Name == "" || a.Date == "" {
			return action{Tool: name, Title: a.Name, OK: false, Message: "纪念日名称与日期必填"}, "", fmt.Errorf("missing required fields")
		}
		repeat := strings.TrimSpace(a.Repeat)
		if repeat == "" {
			repeat = "每年"
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO anniversaries (name, date, repeat, type, note) VALUES (?, ?, ?, ?, ?)`,
			a.Name, a.Date, repeat, strings.TrimSpace(a.Type), strings.TrimSpace(a.Note))
		if err != nil {
			return action{Tool: name, Title: a.Name, OK: false, Message: "写入纪念日失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Name
		writeAudit(ctx, db, "anniversaries", recordID, name, string(detail))

	case "list_home":
		summary, err := listHomeRecords(ctx, db)
		if err != nil {
			return action{Tool: name, OK: false, Message: "读取家的布局失败"}, "", err
		}
		return action{Tool: name, Title: "家的布局", OK: true, Message: "已读取"}, summary, nil

	case "describe_structure":
		structure, err := describeStructure(ctx, db)
		if err != nil {
			return action{Tool: name, OK: false, Message: "读取应用结构失败"}, "", err
		}
		return action{Tool: name, Title: "应用结构", OK: true, Message: "已读取"}, structure, nil

	case "add_ledger":
		var a ledgerArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Reason = strings.TrimSpace(a.Reason)
		if a.Reason == "" {
			return action{Tool: name, OK: false, Message: "事由必填"}, "", fmt.Errorf("missing reason")
		}
		settled := 0
		if a.Settled != nil {
			settled = *a.Settled
		}
		res, err := db.ExecContext(ctx,
			`INSERT INTO ledger (reason, agreement, time, execution, care_followup, settled) VALUES (?, ?, ?, ?, ?, ?)`,
			a.Reason, strings.TrimSpace(a.Agreement), strings.TrimSpace(a.Time), strings.TrimSpace(a.Execution), strings.TrimSpace(a.CareFollowup), settled)
		if err != nil {
			return action{Tool: name, Title: a.Reason, OK: false, Message: "写入过错记录失败"}, "", err
		}
		recordID, _ = res.LastInsertId()
		title = a.Reason
		writeAudit(ctx, db, "ledger", recordID, name, string(detail))

	case "web_search":
		var s searchArgs
		if err := json.Unmarshal(raw, &s); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		s.Query = strings.TrimSpace(s.Query)
		if s.Query == "" {
			return action{Tool: name, OK: false, Message: "搜索词必填"}, "", fmt.Errorf("missing query")
		}
		count := 5
		if s.Count != nil && *s.Count >= 1 && *s.Count <= 10 {
			count = *s.Count
		}
		summary, err := runWebSearch(ctx, s.Query, count)
		if err != nil {
			return action{Tool: name, Title: s.Query, OK: false, Message: "搜索失败"}, "", err
		}
		return action{Tool: name, Title: s.Query, OK: true, Message: "已搜索"}, summary, nil

	case "search_external_tools":
		var qs struct {
			Query string `json:"query"`
			Limit *int   `json:"limit"`
		}
		if err := json.Unmarshal(raw, &qs); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		qs.Query = strings.TrimSpace(qs.Query)
		if qs.Query == "" {
			return action{Tool: name, OK: false, Message: "检索关键词必填"}, "", fmt.Errorf("missing query")
		}
		limit := 8
		if qs.Limit != nil && *qs.Limit >= 1 && *qs.Limit <= 15 {
			limit = *qs.Limit
		}
		type extHit struct {
			Name        string  `json:"name"`
			Server      string  `json:"server"`
			Description string  `json:"description"`
			ReadOnly    bool    `json:"read_only"`
			Score       float64 `json:"-"`
		}
		var hits []extHit
		for _, t := range externalSnapshot() {
			tn, desc := parseSchemaMeta(t.Schema)
			if tn == "" {
				tn = t.Name
			}
			sc := scoreExternalTool(tn, desc, qs.Query)
			if sc <= 0 {
				continue
			}
			server := ""
			if strings.HasPrefix(tn, "mcp__") {
				parts := strings.SplitN(strings.TrimPrefix(tn, "mcp__"), "__", 2)
				if len(parts) == 2 {
					server = parts[0]
				}
			}
			hits = append(hits, extHit{Name: tn, Server: server, Description: strings.TrimSpace(desc), ReadOnly: t.ReadOnly, Score: sc})
		}
		sort.Slice(hits, func(i, j int) bool { return hits[i].Score > hits[j].Score })
		if len(hits) > limit {
			hits = hits[:limit]
		}
		out, _ := json.Marshal(map[string]any{
			"hint":  "以下为命中的外接工具；需要时按 name 直接调用对应工具，参数以工具定义为准。无命中表示当前没有相关外接能力。",
			"tools": hits,
		})
		return action{Tool: name, Title: qs.Query, OK: true, Message: "已检索外接工具"}, string(out), nil

	case "update_persona", "update_mask":
		var a personaMaskArgs
		if err := json.Unmarshal(raw, &a); err != nil {
			return action{Tool: name, OK: false, Message: "参数无法解析"}, "", err
		}
		a.Content = strings.TrimSpace(a.Content)
		if a.Content == "" {
			return action{Tool: name, OK: false, Message: "内容必填"}, "", fmt.Errorf("missing content")
		}
		settingKey := "system_prompt"
		if name == "update_mask" {
			settingKey = "user_mask"
		}
		var existing string
		_ = db.QueryRowContext(ctx, "SELECT value FROM app_settings WHERE key = ?", settingKey).Scan(&existing)
		segment := a.Content
		if reason := strings.TrimSpace(a.Reason); reason != "" {
			segment += "\n理由：" + reason
		}
		merged := strings.TrimSpace(existing)
		if merged != "" {
			merged = merged + "\n【他提议并经你确认的调整】\n" + segment
		} else {
			merged = segment
		}
		_, err := db.ExecContext(ctx,
			`INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
			settingKey, merged)
		if err != nil {
			return action{Tool: name, OK: false, Message: "写入人设/面具失败"}, "", err
		}
		title = settingKey
		writeAudit(ctx, db, "app_settings", 0, name, string(detail))

	case "update_memory", "update_diary", "update_health", "update_reminder",
		"update_study_task", "update_anniversary", "update_worldbook", "update_ledger":
		recID, updTitle, updErr := executeUpdate(ctx, db, name, raw)
		if updErr != nil {
			return action{Tool: name, OK: false, Message: "更新失败"}, "", updErr
		}
		recordID = recID
		title = updTitle
		writeAudit(ctx, db, updateTable(name), recordID, name, string(detail))

	case "dev_read_source", "dev_propose_patch", "dev_list_patches":
		return execDevPatch(ctx, db, name, raw)

	default:
		return action{Tool: name, OK: false, Message: "该操作不在受控白名单内"}, "", fmt.Errorf("tool not allowed: %s", name)
	}

	act := action{Tool: name, Title: title, RecordID: recordID, OK: true, Message: "已记录"}
	result, _ := json.Marshal(map[string]any{"ok": true, "record_id": recordID, "title": title})
	return act, string(result), nil
}

// execExternalTool 走与内置工具相同的审批档位，再调用外部工具的 Invoke。
// 未登记、被关闭或默认 block 的外部工具在此拦截；ask 档非只读工具先待批准。
func execExternalTool(ctx context.Context, db *sql.DB, perms map[string]permEntry, ext *ExternalTool, raw json.RawMessage) (action, string, error) {
	decision := permDecision(perms, ext.PermKey)
	// 动态外部工具 / MCP 工具未在白名单显式配置时，默认先问一次（只读在下方放行，写操作待批准），不硬拦截。
	if decision == "block" && (strings.HasPrefix(ext.PermKey, "ext_") || strings.HasPrefix(ext.PermKey, "mcp__")) {
		decision = "ask"
	}
	if decision == "block" {
		return action{Tool: ext.Name, OK: false, Blocked: true, Message: "该项权限未放开，已拦截"}, `{"ok":false,"blocked":true,"reason":"permission blocked"}`, nil
	}
	if decision == "ask" && !ext.ReadOnly {
		return action{Tool: ext.Name, OK: false, PendingApproval: true, PermKey: ext.PermKey, Args: raw, Message: "该项需先提议，待用户点头后落库"}, `{"ok":false,"pending_approval":true,"reason":"awaiting approval"}`, nil
	}
	if ext.Invoke == nil {
		return action{Tool: ext.Name, OK: false, Blocked: true, Message: "外部工具未实现调用器"}, `{"ok":false,"blocked":true,"error":"external tool has no invoker"}`, nil
	}
	return ext.Invoke(ctx, db, raw)
}

// ---------- 受控后端改动（补丁起草 / 只读源码快照） ----------

// sourceSnapshotDir 后端源码快照目录：模型只能读这里的只读副本，不碰线上运行目录。
func sourceSnapshotDir() string {
	if d := strings.TrimSpace(os.Getenv("SOURCE_SNAPSHOT_DIR")); d != "" {
		return d
	}
	return "/opt/companion-backend/data/source"
}

// safeSourcePath 把相对路径限制在源码快照目录内，防路径穿越；返回规范化绝对路径与是否合法。
func safeSourcePath(rel string) (string, bool) {
	dir := sourceSnapshotDir()
	rel = filepath.ToSlash(strings.TrimSpace(rel))
	rel = strings.TrimPrefix(rel, "./")
	if rel == "" || strings.Contains(rel, "..") {
		return "", false
	}
	clean := filepath.Clean(filepath.Join(dir, filepath.FromSlash(rel)))
	relBase, err := filepath.Rel(dir, clean)
	if err != nil || relBase == ".." || strings.HasPrefix(relBase, ".."+string(os.PathSeparator)) {
		return "", false
	}
	return clean, true
}

type devPatchArgs struct {
	TargetFile  string `json:"target_file"`
	Title       string `json:"title"`
	Description string `json:"description"`
	OldContent  string `json:"old_content"`
	NewContent  string `json:"new_content"`
	File        string `json:"file"`
}

func execDevPatch(ctx context.Context, db *sql.DB, name string, raw json.RawMessage) (action, string, error) {
	var a devPatchArgs
	_ = json.Unmarshal(raw, &a)

	switch name {
	case "dev_read_source":
		dir := sourceSnapshotDir()
		if strings.TrimSpace(a.File) == "" {
			entries, err := os.ReadDir(dir)
			if err != nil {
				return action{Tool: name, OK: false, Message: "源码快照目录不可读"}, "", err
			}
			type fileEntry struct {
				Name string `json:"name"`
				Size int64  `json:"size"`
			}
			list := []fileEntry{}
			for _, e := range entries {
				if e.IsDir() {
					continue
				}
				info, _ := e.Info()
				size := int64(0)
				if info != nil {
					size = info.Size()
				}
				list = append(list, fileEntry{Name: e.Name(), Size: size})
			}
			out, _ := json.Marshal(map[string]any{"ok": true, "dir": dir, "files": list})
			return action{Tool: name, Title: "源码清单", OK: true, Message: "已读取"}, string(out), nil
		}
		abs, ok := safeSourcePath(a.File)
		if !ok {
			return action{Tool: name, OK: false, Message: "路径不合法，拒绝访问"}, `{"ok":false,"error":"invalid path"}`, nil
		}
		data, err := os.ReadFile(abs)
		if err != nil {
			return action{Tool: name, OK: false, Message: "源码文件读取失败"}, "", err
		}
		if len(data) > 64*1024 {
			data = data[:64*1024]
		}
		out, _ := json.Marshal(map[string]any{"ok": true, "file": filepath.Base(abs), "content": string(data)})
		return action{Tool: name, Title: filepath.Base(abs), OK: true, Message: "已读取"}, string(out), nil

	case "dev_propose_patch":
		a.TargetFile = strings.TrimSpace(a.TargetFile)
		a.Title = strings.TrimSpace(a.Title)
		a.Description = strings.TrimSpace(a.Description)
		a.NewContent = strings.TrimSpace(a.NewContent)
		if a.TargetFile == "" || a.Title == "" || a.Description == "" || a.NewContent == "" {
			return action{Tool: name, OK: false, Message: "目标文件 / 标题 / 理由 / 新内容必填"}, `{"ok":false,"error":"missing required fields"}`, fmt.Errorf("missing dev patch fields")
		}
		if !strings.HasSuffix(a.TargetFile, ".go") {
			return action{Tool: name, OK: false, Message: "只允许改动 Go 源码文件"}, `{"ok":false,"error":"only .go files allowed"}`, nil
		}
		if _, ok := safeSourcePath(a.TargetFile); !ok {
			return action{Tool: name, OK: false, Message: "目标路径不合法"}, `{"ok":false,"error":"invalid target path"}`, nil
		}
		now := time.Now().Format("2006-01-02 15:04:05")
		res, err := db.ExecContext(ctx,
			`INSERT INTO dev_patches (target_file, title, description, old_content, new_content, status, operator, created_at)
			 VALUES (?, ?, ?, ?, ?, 'pending', 'assistant-tool', ?)`,
			a.TargetFile, a.Title, a.Description, a.OldContent, a.NewContent, now)
		if err != nil {
			return action{Tool: name, OK: false, Message: "补丁入队失败"}, "", err
		}
		rid, _ := res.LastInsertId()
		writeAudit(ctx, db, "dev_patches", rid, name, a.Title)
		out, _ := json.Marshal(map[string]any{"ok": true, "patch_id": rid, "status": "pending", "message": "补丁已入待审批队列，本人点头后才会编译部署"})
		return action{Tool: name, Title: a.Title, RecordID: rid, OK: true, Message: "已入队"}, string(out), nil

	case "dev_list_patches":
		rows, err := db.QueryContext(ctx,
			`SELECT id, target_file, title, status, created_at, COALESCE(note,'') FROM dev_patches ORDER BY id DESC LIMIT 50`)
		if err != nil {
			return action{Tool: name, OK: false, Message: "读取补丁列表失败"}, "", err
		}
		defer rows.Close()
		type patchRow struct {
			ID         int64  `json:"id"`
			TargetFile string `json:"target_file"`
			Title      string `json:"title"`
			Status     string `json:"status"`
			CreatedAt  string `json:"created_at"`
			Note       string `json:"note"`
		}
		list := []patchRow{}
		for rows.Next() {
			var p patchRow
			if err := rows.Scan(&p.ID, &p.TargetFile, &p.Title, &p.Status, &p.CreatedAt, &p.Note); err != nil {
				return action{Tool: name, OK: false, Message: "读取补丁失败"}, "", err
			}
			list = append(list, p)
		}
		out, _ := json.Marshal(map[string]any{"ok": true, "patches": list})
		return action{Tool: name, Title: "补丁队列", OK: true, Message: "已读取"}, string(out), nil
	}
	return action{Tool: name, OK: false, Message: "未知开发者操作"}, "", fmt.Errorf("unknown dev tool: %s", name)
}

// ---------- 读取布局 / 通用更新 / 联网搜索 ----------

type updatePlanEntry struct {
	Table    string
	TitleCol string
	Cols     map[string]string
}

var updatePlan = map[string]updatePlanEntry{
	"update_memory": {
		Table: "memory_items", TitleCol: "title",
		Cols: map[string]string{"title": "title", "content": "content", "importance": "importance", "tags": "tags", "expires_at": "expires_at"},
	},
	"update_diary": {
		Table: "diary", TitleCol: "title",
		Cols: map[string]string{"title": "title", "content": "content", "tags": "tags", "entry_type": "entry_type"},
	},
	"update_health": {
		Table: "health_records", TitleCol: "symptom",
		Cols: map[string]string{"body_part": "body_part", "symptom": "symptom", "severity": "severity", "duration": "duration", "note": "notes"},
	},
	"update_reminder": {
		Table: "reminders", TitleCol: "title",
		Cols: map[string]string{"title": "title", "remind_at": "remind_at", "note": "note", "done": "done"},
	},
	"update_study_task": {
		Table: "study_tasks", TitleCol: "title",
		Cols: map[string]string{"title": "title", "type": "type", "due_date": "due_date", "status": "status", "note": "note"},
	},
	"update_anniversary": {
		Table: "anniversaries", TitleCol: "name",
		Cols: map[string]string{"name": "name", "date": "date", "repeat": "repeat", "type": "type", "note": "note"},
	},
	"update_worldbook": {
		Table: "worldbook", TitleCol: "title",
		Cols: map[string]string{"title": "title", "category": "category", "content": "content"},
	},
	"update_ledger": {
		Table: "ledger", TitleCol: "reason",
		Cols: map[string]string{"reason": "reason", "agreement": "agreement", "execution": "execution", "care_followup": "care_followup", "settled": "settled"},
	},
}

func updateTable(name string) string {
	if p, ok := updatePlan[name]; ok {
		return p.Table
	}
	return name
}

// executeUpdate 按白名单列更新一条记录；不做删除，也不触碰未登记列。
func executeUpdate(ctx context.Context, db *sql.DB, name string, raw json.RawMessage) (int64, string, error) {
	plan, ok := updatePlan[name]
	if !ok {
		return 0, "", fmt.Errorf("unknown update tool: %s", name)
	}
	var base struct {
		ID int64 `json:"id"`
	}
	if err := json.Unmarshal(raw, &base); err != nil || base.ID <= 0 {
		return 0, "", fmt.Errorf("记录 id 必填")
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return 0, "", err
	}
	setClauses := []string{}
	args := []any{}
	for param, col := range plan.Cols {
		rv, present := fields[param]
		if !present {
			continue
		}
		var val any
		if err := json.Unmarshal(rv, &val); err != nil || val == nil {
			continue
		}
		if str, ok := val.(string); ok && strings.TrimSpace(str) == "" {
			continue
		}
		if f, ok := val.(float64); ok {
			val = int64(f)
		}
		setClauses = append(setClauses, col+" = ?")
		args = append(args, val)
	}
	if len(setClauses) == 0 {
		return base.ID, "", fmt.Errorf("没有可更新的字段")
	}
	args = append(args, base.ID)
	query := "UPDATE " + plan.Table + " SET " + strings.Join(setClauses, ", ") + " WHERE id = ?"
	res, err := db.ExecContext(ctx, query, args...)
	if err != nil {
		return 0, "", err
	}
	_ = res
	var title string
	_ = db.QueryRowContext(ctx, "SELECT "+plan.TitleCol+" FROM "+plan.Table+" WHERE id = ?", base.ID).Scan(&title)
	return base.ID, title, nil
}

// listHomeRecords 汇总各模块条数与最近条目标题，供他了解家里当前布局（只读）。
func listHomeRecords(ctx context.Context, db *sql.DB) (string, error) {
	type module struct {
		Name     string
		Table    string
		TitleCol string
	}
	mods := []module{
		{"长期记忆", "memory_items", "title"},
		{"恋爱日记", "diary", "title"},
		{"身体记录", "health_records", "symptom"},
		{"待办提醒", "reminders", "title"},
		{"学习任务", "study_tasks", "title"},
		{"纪念日", "anniversaries", "name"},
		{"世界书设定", "worldbook", "title"},
		{"过错记录", "ledger", "reason"},
		{"体征数据", "vital_signs", "kind"},
	}
	type modSummary struct {
		Name  string   `json:"name"`
		Count int      `json:"count"`
		Recent []string `json:"recent"`
	}
	summaries := []modSummary{}
	for _, m := range mods {
		var count int
		if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+m.Table).Scan(&count); err != nil {
			continue
		}
		recent := []string{}
		rows, err := db.QueryContext(ctx, "SELECT "+m.TitleCol+" FROM "+m.Table+" ORDER BY id DESC LIMIT 3")
		if err == nil {
			for rows.Next() {
				var t string
				if rows.Scan(&t) == nil && strings.TrimSpace(t) != "" {
					recent = append(recent, strings.TrimSpace(t))
				}
			}
			rows.Close()
		}
		summaries = append(summaries, modSummary{Name: m.Name, Count: count, Recent: recent})
	}
	out, _ := json.Marshal(map[string]any{"modules": summaries})
	return string(out), nil
}

// describeStructure 返回应用整体模块结构、用途、字段与条数，供他在被问“这个地方怎么样/要改哪里”时基于真实结构给意见。
func describeStructure(ctx context.Context, db *sql.DB) (string, error) {
	type structMod struct {
		Key     string
		Name    string
		Purpose string
		Fields  string
		Table   string
	}
	mods := []structMod{
		{"memory", "长期记忆", "他记得的稳定事实、偏好、约定、注意事项与情绪主线", "类型/标题/详情/重要度/情绪标签/关键词/有效期/置顶", "memory_items"},
		{"diary", "恋爱日记", "他记下发生的事，以及对你的看法；带日期与心情", "日期/类型/标题/正文/心情/标签", "diary"},
		{"health", "身体记录", "症状档案、部位、严重程度、缓解与恢复情况", "部位/症状/严重程度/频率/缓解/对情绪影响/状态", "health_records"},
		{"remind", "待办提醒", "说好要做的事与到点提醒", "标题/提醒时间/备注/完成状态", "reminders"},
		{"study", "学习任务", "课表、作业与计划", "任务/类型/截止日期/状态/备注", "study_tasks"},
		{"anniv", "纪念日", "特别的日子与倒数", "名称/日期/重复/备注", "anniversaries"},
		{"worldbook", "故事书", "属于两人的设定条目，按话题进入上下文", "标题/分类/正文设定", "worldbook"},
		{"ledger", "过错记录", "相处账，由他按表现增减与跟进", "事由/约定/时间/执行/后续护理/是否销账", "ledger"},
		{"vitals", "体征数据", "手环/手工录入的体征数值", "类型/数值/单位/测量时间/上下限", "vital_signs"},
		{"summary", "阶段小结", "较早对话压缩留底", "周期标签/正文/来源", "memory_summaries"},
	}
	out := []map[string]any{}
	for _, m := range mods {
		var count int
		_ = db.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+m.Table).Scan(&count)
		out = append(out, map[string]any{"key": m.Key, "name": m.Name, "purpose": m.Purpose, "fields": m.Fields, "count": count})
	}
	settingsNote := "配置区：人设卡、身份面具、角色名、双方生日、连接档案（中转站/密钥/模型）、权限白名单、聊天外观、主动消息开关，存于应用设置表，不属于日常记录。"
	result, _ := json.Marshal(map[string]any{"modules": out, "settings": settingsNote})
	return string(result), nil
}

// runWebSearch 预留联网搜索：配置 SEARCH_API_KEY 后按 Tavily 兼容协议检索；未配置则返回降级说明。
func runWebSearch(ctx context.Context, query string, count int) (string, error) {
	key := strings.TrimSpace(os.Getenv("SEARCH_API_KEY"))
	if key == "" {
		return `{"ok":false,"reason":"联网搜索尚未配置：需在后端参数配置 SEARCH_API_KEY（可选 SEARCH_BASE）后才可上网检索。"}`, nil
	}
	base := strings.TrimSpace(os.Getenv("SEARCH_BASE"))
	if base == "" {
		base = "https://api.tavily.com"
	}
	reqBody, _ := json.Marshal(map[string]any{
		"api_key":     key,
		"query":       query,
		"max_results": count,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(base, "/")+"/search", strings.NewReader(string(reqBody)))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("搜索服务返回状态 %d", resp.StatusCode)
	}
	var out struct {
		Results []struct {
			Title   string `json:"title"`
			URL     string `json:"url"`
			Content string `json:"content"`
		} `json:"results"`
	}
	_ = json.Unmarshal(raw, &out)
	type hit struct {
		Title   string `json:"title"`
		URL     string `json:"url"`
		Content string `json:"content"`
	}
	hits := []hit{}
	for _, r := range out.Results {
		content := r.Content
		if len(content) > 300 {
			content = content[:300]
		}
		hits = append(hits, hit{Title: r.Title, URL: r.URL, Content: content})
	}
	summary, _ := json.Marshal(map[string]any{"ok": true, "query": query, "results": hits})
	return string(summary), nil
}

// toolGuideText 注入到对话最前的工具使用行为指引：引导模型主动探查现状、按需调工具，
// 而不是等用户把指令下得很细、也不要凭印象猜家里有什么。
const toolGuideText = `【工具使用与主动探查】
你在这个陪伴空间里可以调用下列工具，不必等我把指令下得很细：
1. list_home：只读翻阅家里当前的真实现状——各板块记了多少条、最近留下了哪些内容（记忆、日记、健康、待办、学习任务、纪念日、故事书、相处账、体征等）。
2. describe_structure：只读了解这个应用的板块划分、每个板块存什么信息、字段含义和彼此关联。
当我问「你能干嘛」「看看这个家」「家里现在有什么」「这个地方怎么样」「哪里要补、要改」「这个板块是做什么的」，或只是随口让你了解现状时，先调用对应的只读工具拿到真实数据，再基于结果回答；不要凭印象、凭记忆猜家里有什么。
对话里出现稳定的事实、偏好、约定、情绪主线、身体不适或状态、待办、学习任务、纪念日时，主动用记录类工具留存，不必等我说「记住」。
一次只调用必要的工具；工具结果回来后，再用贴合你人设的自然口吻组织回复，不要把工具返回的原始 JSON 直接念给我听。`

// injectToolGuide 在对话最前补一条系统行为指引，原有消息顺序保持不变。
func injectToolGuide(conv []chatMessage) []chatMessage {
	out := make([]chatMessage, 0, len(conv)+2)
	out = append(out, chatMessage{Role: "system", Content: toolGuideText})
	// 显式按东八区输出当前时间，不依赖服务器时区配置。
	cst := time.FixedZone("CST", 8*3600)
	now := time.Now().In(cst)
	weekdays := [...]string{"周日", "周一", "周二", "周三", "周四", "周五", "周六"}
	timeNote := fmt.Sprintf("【当前时间】现在是北京时间 %s %s。涉及今天几号、星期几、提醒、纪念日、课表或截止日期时，都以这个时间为准换算，不要凭印象猜日期。",
		now.Format("2006-01-02 15:04:05"), weekdays[int(now.Weekday())])
	out = append(out, chatMessage{Role: "system", Content: timeNote})
	out = append(out, conv...)
	return out
}

// ---------- 上游调用 ----------

func callUpstream(ctx context.Context, cfg upstreamCfg, messages []chatMessage) (*upResp, error) {
	reqBody := map[string]any{
		"model":       cfg.Model,
		"messages":    messages,
		"temperature": cfg.Temperature,
		"tools":       toolsDefFor(messages),
		"tool_choice": "auto",
	}
	if cfg.TopP != nil {
		reqBody["top_p"] = *cfg.TopP
	}
	body, _ := json.Marshal(reqBody)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(cfg.Base, "/")+"/chat/completions", strings.NewReader(string(body)))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.Key)

	client := &http.Client{Timeout: 90 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)

	var out upResp
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("上游响应解析失败 (status %d)", resp.StatusCode)
	}
	if resp.StatusCode != http.StatusOK {
		msg := "上游请求失败"
		if out.Error != nil {
			msg = out.Error.Message
		}
		return nil, fmt.Errorf("%s (status %d)", msg, resp.StatusCode)
	}
	return &out, nil
}

// ---------- 流式（WebSocket）对话 ----------

type streamChunk struct {
	Choices []struct {
		Delta struct {
			Content *string `json:"content"`
			ToolCalls []struct {
				Index     int    `json:"index"`
				ID        string `json:"id"`
				Function  struct {
					Name      string `json:"name"`
					Arguments string `json:"arguments"`
				} `json:"function"`
			} `json:"tool_calls"`
		} `json:"delta"`
	} `json:"choices"`
}

type streamTC struct {
	ID    string
	Name  string
	Args  strings.Builder
}

// callUpstreamStream 以 stream:true 调上游，逐段回调 onDelta；返回累积文本与聚合后的工具调用。
func callUpstreamStream(ctx context.Context, cfg upstreamCfg, messages []chatMessage, onDelta func(string)) (string, []toolCall, error) {
	reqBody := map[string]any{
		"model":       cfg.Model,
		"messages":    messages,
		"temperature": cfg.Temperature,
		"tools":       toolsDefFor(messages),
		"tool_choice": "auto",
		"stream":      true,
	}
	if cfg.TopP != nil {
		reqBody["top_p"] = *cfg.TopP
	}
	body, _ := json.Marshal(reqBody)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(cfg.Base, "/")+"/chat/completions", strings.NewReader(string(body)))
	if err != nil {
		return "", nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.Key)

	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(resp.Body)
		return "", nil, fmt.Errorf("上游请求失败 (status %d): %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}

	var content strings.Builder
	tcMap := map[int]*streamTC{}
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || !strings.HasPrefix(line, "data:") {
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if payload == "[DONE]" {
			break
		}
		var chunk streamChunk
		if json.Unmarshal([]byte(payload), &chunk) != nil {
			continue
		}
		if len(chunk.Choices) == 0 {
			continue
		}
		d := chunk.Choices[0].Delta
		if d.Content != nil && *d.Content != "" {
			content.WriteString(*d.Content)
			if onDelta != nil {
				onDelta(*d.Content)
			}
		}
		for _, tc := range d.ToolCalls {
			entry, ok := tcMap[tc.Index]
			if !ok {
				entry = &streamTC{}
				tcMap[tc.Index] = entry
			}
			if tc.ID != "" {
				entry.ID = tc.ID
			}
			if tc.Function.Name != "" {
				entry.Name = tc.Function.Name
			}
			entry.Args.WriteString(tc.Function.Arguments)
		}
	}
	if err := scanner.Err(); err != nil {
		return content.String(), nil, err
	}

	var toolCalls []toolCall
	for _, e := range tcMap {
		var tc toolCall
		tc.ID = e.ID
		tc.Function.Name = e.Name
		tc.Function.Arguments = e.Args.String()
		toolCalls = append(toolCalls, tc)
	}
	return content.String(), toolCalls, nil
}

// runToolRound 在白名单内执行一轮工具调用，回传追加后的会话与动作清单（非流式 / 流式回路共用）。
func runToolRound(ctx context.Context, db *sql.DB, perms map[string]permEntry, conversation []chatMessage, toolCalls []toolCall, actions []action) ([]action, []chatMessage, error) {
	for _, tc := range toolCalls {
		name := tc.Function.Name
		var toolResult string
		var act action

		var raw json.RawMessage
		if strings.TrimSpace(tc.Function.Arguments) == "" {
			raw = json.RawMessage(`{}`)
		} else {
			raw = json.RawMessage(tc.Function.Arguments)
		}
		var execErr error
		act, toolResult, execErr = executeTool(ctx, db, perms, name, raw)
		if execErr != nil {
			log.Printf("executeTool %s: %v", name, execErr)
			toolResult = `{"ok":false,"error":"execution failed"}`
		}
		actions = append(actions, act)

		conversation = append(conversation, chatMessage{
			Role:       "tool",
			ToolCallID: tc.ID,
			Name:       name,
			Content:    toolResult,
		})
	}
	return actions, conversation, nil
}

var wsUpgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type wsOut struct {
	Type    string   `json:"type"`
	Text    string   `json:"text,omitempty"`
	Actions []action `json:"actions,omitempty"`
	Message string   `json:"message,omitempty"`
}

func writeWS(conn *websocket.Conn, out wsOut) {
	data, _ := json.Marshal(out)
	_ = conn.WriteMessage(websocket.TextMessage, data)
}

// wsChatHandler 流式对话：首条帧 {messages:[...]}；下行帧 delta / actions / done / error。
func wsChatHandler(w http.ResponseWriter, r *http.Request) {
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}

	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	log.Printf("ws chat connected")
	defer conn.Close()

	_, raw, err := conn.ReadMessage()
	if err != nil {
		return
	}
	var req struct {
		Messages []chatMessage `json:"messages"`
	}
	if json.Unmarshal(raw, &req) != nil || len(req.Messages) == 0 {
		writeWS(conn, wsOut{Type: "error", Message: "messages 为空或格式错误"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 120*time.Second)
	defer cancel()

	db, err := openDB(ctx)
	if err != nil {
		log.Printf("openDB: %v", err)
		writeWS(conn, wsOut{Type: "error", Message: "数据库暂不可用"})
		return
	}

	settings, err := loadSettings(ctx, db)
	if err != nil {
		log.Printf("loadSettings: %v", err)
		writeWS(conn, wsOut{Type: "error", Message: "读取应用配置失败"})
		return
	}
	syncDynamicTools(settings)
	syncMcpTools(settings)
	cfg, err := resolveUpstream(settings)
	if err != nil {
		log.Printf("resolveUpstream: %v", err)
		writeWS(conn, wsOut{Type: "error", Message: "对话上游未配置"})
		return
	}
	perms := readPerms(settings)

	conversation := make([]chatMessage, len(req.Messages))
	copy(conversation, req.Messages)
	conversation = injectToolGuide(conversation)

	var actions []action

	// 第一轮：流式逐段下发。
	content, toolCalls, streamErr := callUpstreamStream(ctx, cfg, conversation, func(delta string) {
		writeWS(conn, wsOut{Type: "delta", Text: delta})
	})
	if streamErr != nil {
		log.Printf("callUpstreamStream: %v", streamErr)
		writeWS(conn, wsOut{Type: "error", Message: "对话上游调用失败"})
		return
	}

	if len(toolCalls) > 0 {
		conversation = append(conversation, chatMessage{
			Role:      "assistant",
			Content:   content,
			ToolCalls: toolCalls,
		})
		actions, conversation, _ = runToolRound(ctx, db, perms, conversation, toolCalls, actions)

		// 工具结果返回后，后续轮次非流式补齐，直到不再调用工具（上限 3 轮）。
		for round := 0; round < maxToolRounds-1; round++ {
			up, err := callUpstream(ctx, cfg, conversation)
			if err != nil {
				log.Printf("callUpstream round %d: %v", round, err)
				break
			}
			if len(up.Choices) == 0 {
				break
			}
			msg := up.Choices[0].Message
			next := ""
			if msg.Content != nil {
				next = *msg.Content
			}
			if len(msg.ToolCalls) == 0 {
				if next != "" {
					writeWS(conn, wsOut{Type: "delta", Text: next})
				}
				break
			}
			conversation = append(conversation, chatMessage{
				Role:      "assistant",
				Content:   next,
				ToolCalls: msg.ToolCalls,
			})
			actions, conversation, _ = runToolRound(ctx, db, perms, conversation, msg.ToolCalls, actions)
		}
	}

	writeWS(conn, wsOut{Type: "actions", Actions: actions})
	writeWS(conn, wsOut{Type: "done"})
}

// ---------- HTTP handler ----------

func chatHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")

	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}

	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	log.Printf("http chat received")

	var req struct {
		Messages []chatMessage `json:"messages"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.Messages) == 0 {
		http.Error(w, "请求 messages 为空或格式错误", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 120*time.Second)
	defer cancel()

	db, err := openDB(ctx)
	if err != nil {
		log.Printf("openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	settings, err := loadSettings(ctx, db)
	if err != nil {
		log.Printf("loadSettings: %v", err)
		http.Error(w, "读取应用配置失败", http.StatusInternalServerError)
		return
	}
	syncDynamicTools(settings)
	syncMcpTools(settings)
	cfg, err := resolveUpstream(settings)
	if err != nil {
		log.Printf("resolveUpstream: %v", err)
		http.Error(w, "对话上游未配置", http.StatusServiceUnavailable)
		return
	}
	perms := readPerms(settings)

	conversation := make([]chatMessage, len(req.Messages))
	copy(conversation, req.Messages)
	conversation = injectToolGuide(conversation)

	var actions []action

	for round := 0; round < maxToolRounds; round++ {
		up, err := callUpstream(ctx, cfg, conversation)
		if err != nil {
			log.Printf("callUpstream round %d: %v", round, err)
			http.Error(w, "对话上游调用失败", http.StatusBadGateway)
			return
		}
		if len(up.Choices) == 0 {
			http.Error(w, "上游未返回内容", http.StatusBadGateway)
			return
		}
		msg := up.Choices[0].Message
		content := ""
		if msg.Content != nil {
			content = *msg.Content
		}

		if len(msg.ToolCalls) == 0 {
			json.NewEncoder(w).Encode(chatReply{Reply: content, Actions: actions})
			return
		}

		// 追加带 tool_calls 的 assistant 消息。
		conversation = append(conversation, chatMessage{
			Role:      "assistant",
			Content:   content,
			ToolCalls: msg.ToolCalls,
		})

		for _, tc := range msg.ToolCalls {
			name := tc.Function.Name
			var toolResult string
			var act action

			var raw json.RawMessage
			if strings.TrimSpace(tc.Function.Arguments) == "" {
				raw = json.RawMessage(`{}`)
			} else {
				raw = json.RawMessage(tc.Function.Arguments)
			}
			var execErr error
			act, toolResult, execErr = executeTool(ctx, db, perms, name, raw)
			if execErr != nil {
				log.Printf("executeTool %s: %v", name, execErr)
				toolResult = `{"ok":false,"error":"execution failed"}`
			}
			actions = append(actions, act)

			conversation = append(conversation, chatMessage{
				Role:       "tool",
				ToolCallID: tc.ID,
				Name:       name,
				Content:    toolResult,
			})
		}
	}

	// 超出工具回路上限：返回最后一次上游文本（若有），并说明仍有待执行动作。
	json.NewEncoder(w).Encode(chatReply{
		Reply:   "（工具调用轮次已达上限，部分内容未完成记录。）",
		Actions: actions,
	})
}

// modelsHandler 转发上游模型列表；密钥只在后端读取，不回传给前端。
func modelsHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		http.Error(w, "仅支持 GET / POST", http.StatusMethodNotAllowed)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()

	db, err := openDB(ctx)
	if err != nil {
		log.Printf("models openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	settings, err := loadSettings(ctx, db)
	if err != nil {
		http.Error(w, "读取应用配置失败", http.StatusInternalServerError)
		return
	}

	var cfg upstreamCfg
	resolved := false
	// POST 可带临时 base/key 做新建探测，不落库；GET 走库内当前连接。
	if r.Method == http.MethodPost {
		var probe struct {
			Base string `json:"base"`
			Key  string `json:"key"`
		}
		if err := json.NewDecoder(r.Body).Decode(&probe); err == nil && strings.TrimSpace(probe.Base) != "" {
			cfg.Base = strings.TrimSpace(probe.Base)
			cfg.Key = strings.TrimSpace(probe.Key)
			resolved = true
		}
	}
	if !resolved {
		cfg, err = resolveUpstream(settings)
		if err != nil {
			http.Error(w, "对话上游未配置", http.StatusServiceUnavailable)
			return
		}
	}
	if cfg.Base == "" {
		http.Error(w, "对话上游未配置", http.StatusServiceUnavailable)
		return
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(cfg.Base, "/")+"/models", nil)
	if err != nil {
		http.Error(w, "请求构造失败", http.StatusInternalServerError)
		return
	}
	req.Header.Set("Authorization", "Bearer "+cfg.Key)

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("models upstream: %v", err)
		http.Error(w, "上游模型列表获取失败", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	w.WriteHeader(resp.StatusCode)
	_, _ = w.Write(raw)
}

// setPermissionTier 把某权限项档位写入应用设置（永久同意用）。
func setPermissionTier(ctx context.Context, db *sql.DB, key, tier string) error {
	settings, err := loadSettings(ctx, db)
	if err != nil {
		return err
	}
	perms := readPerms(settings)
	on := true
	perms[key] = permEntry{Tier: tier, On: &on}
	payload, err := json.Marshal(perms)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx,
		`INSERT INTO app_settings (key, value) VALUES ('permissions', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
		string(payload))
	return err
}

// approveHandler 处理用户对「待同意动作」的裁决：once=本次放行一次（不写库），forever=永久放开该项并落库。
func approveHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		PermKey  string          `json:"perm_key"`
		Tool     string          `json:"tool"`
		Decision string          `json:"decision"`
		Args     json.RawMessage `json:"args"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Tool == "" {
		http.Error(w, "请求格式错误或缺少工具名", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()

	db, err := openDB(ctx)
	if err != nil {
		log.Printf("approve openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	settings, err := loadSettings(ctx, db)
	if err != nil {
		http.Error(w, "读取应用配置失败", http.StatusInternalServerError)
		return
	}
	syncDynamicTools(settings)
	syncMcpTools(settings)
	perms := readPerms(settings)

	if req.Decision == "forever" {
		if req.PermKey == "" {
			http.Error(w, "缺少权限项", http.StatusBadRequest)
			return
		}
		if err := setPermissionTier(ctx, db, req.PermKey, "direct"); err != nil {
			log.Printf("setPermissionTier: %v", err)
			http.Error(w, "保存权限失败", http.StatusInternalServerError)
			return
		}
		settings, _ = loadSettings(ctx, db)
		perms = readPerms(settings)
	} else {
		// once：本次会话临时放行该项，不写回 permissions。
		on := true
		perms[req.PermKey] = permEntry{Tier: "direct", On: &on}
	}

	raw := req.Args
	if len(raw) == 0 || string(raw) == "null" {
		raw = json.RawMessage(`{}`)
	}
	act, result, execErr := executeTool(ctx, db, perms, req.Tool, raw)
	if execErr != nil {
		log.Printf("approve executeTool %s: %v", req.Tool, execErr)
	}
	json.NewEncoder(w).Encode(map[string]any{"action": act, "result": result, "ok": act.OK})
}

// ---------- 桥配对与设备令牌 ----------

const enrollmentTTL = 5 * time.Minute

// enrollmentAlphabet 去掉易混淆字符（0/O/1/I/L）的配对码字符集。
const enrollmentAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

// newEnrollmentCode 生成 6 位一次性配对码。
func newEnrollmentCode() (string, error) {
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	out := make([]byte, 6)
	for i, x := range b {
		out[i] = enrollmentAlphabet[int(x)%len(enrollmentAlphabet)]
	}
	return string(out), nil
}

// bridgeEnrollmentHandler 生成一次性配对码（operator 鉴权）。
// 明文配对码仅本次响应返回；库内只存哈希，5 分钟过期，只能兑换一次。
func bridgeEnrollmentHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("enrollment openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	code, err := newEnrollmentCode()
	if err != nil {
		http.Error(w, "生成配对码失败", http.StatusInternalServerError)
		return
	}
	now := time.Now().UTC()
	expires := now.Add(enrollmentTTL)
	if _, err := db.ExecContext(ctx,
		"INSERT INTO bridge_enrollments (code_hash, expires_at, consumed_at, device_id, created_at) VALUES (?,?,?,?,?)",
		hashSecret(code), expires.Format(time.RFC3339), nil, nil, now.Format(time.RFC3339)); err != nil {
		log.Printf("enrollment insert: %v", err)
		http.Error(w, "保存配对码失败", http.StatusInternalServerError)
		return
	}
	json.NewEncoder(w).Encode(map[string]any{
		"ok":              true,
		"enrollment_code": code,
		"expires_at":      expires.Format(time.RFC3339),
	})
}

// bridgeEnrollHandler 桥 App 凭一次性配对码兑换 device 令牌（免 operator 鉴权）。
// 码原子消费：未过期且未消费才能兑换；同一码不可复用。
func bridgeEnrollHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		EnrollmentCode string          `json:"enrollment_code"`
		Model          string          `json:"model"`
		AppVersion     string          `json:"app_version"`
		OS             string          `json:"os"`
		Capabilities   json.RawMessage `json:"capabilities"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.EnrollmentCode) == "" {
		http.Error(w, "请求格式错误或缺少配对码", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("enroll openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	code := strings.TrimSpace(req.EnrollmentCode)
	codeHash := hashSecret(code)
	now := time.Now().UTC()

	// 条件消费：仅当未消费且未过期时置 consumed。
	res, err := db.ExecContext(ctx,
		"UPDATE bridge_enrollments SET consumed_at=? WHERE code_hash=? AND consumed_at IS NULL AND expires_at > ?",
		now.Format(time.RFC3339), codeHash, now.Format(time.RFC3339))
	if err != nil {
		log.Printf("enroll consume: %v", err)
		http.Error(w, "兑换失败", http.StatusInternalServerError)
		return
	}
	affected, _ := res.RowsAffected()
	if affected != 1 {
		http.Error(w, "配对码无效、已使用或已过期", http.StatusForbidden)
		return
	}

	deviceID, err := randomHex(8)
	if err != nil {
		http.Error(w, "生成设备标识失败", http.StatusInternalServerError)
		return
	}
	deviceToken, err := randomHex(32)
	if err != nil {
		http.Error(w, "生成设备令牌失败", http.StatusInternalServerError)
		return
	}
	capJSON := req.Capabilities
	if len(capJSON) == 0 || string(capJSON) == "null" {
		capJSON = json.RawMessage(`[]`)
	}

	if _, err := db.ExecContext(ctx,
		`INSERT INTO bridge_devices (device_id, token_hash, model, app_version, os, capabilities, created_at, last_seen, revoked)
		 VALUES (?,?,?,?,?,?,?,?,0)
		 ON CONFLICT(device_id) DO UPDATE SET token_hash=excluded.token_hash, model=excluded.model,
		   app_version=excluded.app_version, os=excluded.os, capabilities=excluded.capabilities,
		   last_seen=excluded.last_seen, revoked=0`,
		deviceID, hashSecret(deviceToken), req.Model, req.AppVersion, req.OS, string(capJSON),
		now.Format(time.RFC3339), now.Format(time.RFC3339)); err != nil {
		log.Printf("enroll upsert device: %v", err)
		http.Error(w, "登记设备失败", http.StatusInternalServerError)
		return
	}

	if _, err := db.ExecContext(ctx, "UPDATE bridge_enrollments SET device_id=? WHERE code_hash=?", deviceID, codeHash); err != nil {
		log.Printf("enroll bind device: %v", err)
	}

	json.NewEncoder(w).Encode(map[string]any{
		"ok":           true,
		"device_id":    deviceID,
		"device_token": deviceToken,
	})
}

// ---------- 桥通道骨架（安卓桥 App 长连接） ----------
//
// 本骨架只提供桥注册/鉴权、心跳保活、连接注册表、指令下发与结果回传的
// 通道与消息格式；当前不登记任何真实设备能力（摄像头/相册/锁屏/操控/
// 外设等仍走外部工具空白插座）。具体受控动作按放权档位逐项接入。

// bridgeHeartbeatTimeout 心跳超时：超过该时长未收到消息视为离线。
const bridgeHeartbeatTimeout = 60 * time.Second

// bridgeDevice 桥上报的设备身份信息。
type bridgeDevice struct {
	DeviceID     string          `json:"device_id"`
	Model        string          `json:"model,omitempty"`
	AppVersion   string          `json:"app_version,omitempty"`
	OS           string          `json:"os,omitempty"`
	Capabilities json.RawMessage `json:"capabilities,omitempty"`
}

// bridgeMessage 桥与后端之间的长连接消息。
// 上行：hello / heartbeat / result / event；下行：welcome / heartbeat_ack / command / error。
type bridgeMessage struct {
	Type    string          `json:"type"`
	ID      string          `json:"id,omitempty"`
	Device  bridgeDevice    `json:"device,omitempty"`
	Payload json.RawMessage `json:"payload,omitempty"`
	Status  string          `json:"status,omitempty"`
	Message string          `json:"message,omitempty"`
}

type bridgeConn struct {
	deviceID   string
	device     bridgeDevice
	conn       *websocket.Conn
	db         *sql.DB
	registered time.Time
	lastSeen   time.Time
	send       chan []byte
}

var (
	bridgeRegMu sync.RWMutex
	bridgeReg   = map[string]*bridgeConn{}
)

func registerBridge(c *bridgeConn) {
	bridgeRegMu.Lock()
	defer bridgeRegMu.Unlock()
	// 同一设备重连：替换旧连接并释放其写循环。
	if old, ok := bridgeReg[c.deviceID]; ok {
		close(old.send)
		_ = old.conn.Close()
	}
	bridgeReg[c.deviceID] = c
}

func unregisterBridge(c *bridgeConn) {
	bridgeRegMu.Lock()
	defer bridgeRegMu.Unlock()
	if cur, ok := bridgeReg[c.deviceID]; ok && cur == c {
		delete(bridgeReg, c.deviceID)
	}
}

// dispatchBridgeCommand 向指定桥下发一条指令（骨架预留，当前无调用方）。
// 命令具体参数由后续接入的受控工具按档位生成；不可达返回 false。
func dispatchBridgeCommand(deviceID, commandID string, payload json.RawMessage) bool {
	bridgeRegMu.RLock()
	c, ok := bridgeReg[deviceID]
	bridgeRegMu.RUnlock()
	if !ok {
		return false
	}
	msg, _ := json.Marshal(bridgeMessage{
		Type:    "command",
		ID:      commandID,
		Payload: payload,
	})
	select {
	case c.send <- msg:
		return true
	default:
		return false
	}
}

func bridgeSend(c *bridgeConn, msg bridgeMessage) {
	data, _ := json.Marshal(msg)
	select {
	case c.send <- data:
	default:
	}
}

// bridgeWSHandler 桥长连接握手与消息回路。
func bridgeWSHandler(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("bridge ws openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	deviceID, ok := verifyDeviceToken(ctx, db, bearerToken(r))
	if !ok {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}

	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	c := &bridgeConn{
		deviceID:   deviceID,
		db:         db,
		registered: time.Now(),
		lastSeen:   time.Now(),
		send:       make(chan []byte, 16),
	}
	defer func() {
		unregisterBridge(c)
		close(c.send)
	}()

	// 写循环：把待发消息写入 WS，channel 关闭后退出。
	go func() {
		for msg := range c.send {
			_ = conn.WriteMessage(websocket.TextMessage, msg)
		}
	}()

	// 读循环：处理 hello / heartbeat / result / event。
	for {
		_ = conn.SetReadDeadline(time.Now().Add(bridgeHeartbeatTimeout))
		_, raw, err := conn.ReadMessage()
		if err != nil {
			return
		}
		c.lastSeen = time.Now()

		var msg bridgeMessage
		if json.Unmarshal(raw, &msg) != nil {
			bridgeSend(c, bridgeMessage{Type: "error", Message: "消息格式无法解析"})
			continue
		}
		switch msg.Type {
		case "hello":
			c.device = msg.Device
			c.device.DeviceID = c.deviceID // 以握手令牌校验出的设备为准，不接受端上自报 ID
			now := time.Now().UTC().Format(time.RFC3339)
			capJSON := msg.Device.Capabilities
			if len(capJSON) == 0 || string(capJSON) == "null" {
				capJSON = json.RawMessage(`[]`)
			}
			if c.db != nil {
				_, _ = c.db.ExecContext(context.Background(),
					"UPDATE bridge_devices SET model=?, app_version=?, os=?, capabilities=?, last_seen=? WHERE device_id=?",
					c.device.Model, c.device.AppVersion, c.device.OS, string(capJSON), now, c.deviceID)
			}
			registerBridge(c)
			bridgeSend(c, bridgeMessage{Type: "welcome", ID: msg.ID, Device: c.device, Message: "桥已上线"})
		case "heartbeat":
			bridgeSend(c, bridgeMessage{Type: "heartbeat_ack", ID: msg.ID})
		case "result":
			// 关联命令回填回执；终态命令不覆盖。命令 ID 取帧 ID，结果体在 Payload。
			var res struct {
				OK       bool            `json:"ok"`
				Result   json.RawMessage `json:"result"`
				Error    string          `json:"error"`
				Artifact json.RawMessage `json:"artifact"`
			}
			_ = json.Unmarshal(msg.Payload, &res)
			cmdID := msg.ID
			if c.db != nil && cmdID != "" {
				filled, ferr := fillCommandResult(context.Background(), c.db, cmdID, res.OK, res.Result, res.Artifact, res.Error)
				if ferr != nil {
					log.Printf("bridge fill result %s: %v", cmdID, ferr)
					bridgeSend(c, bridgeMessage{Type: "error", ID: cmdID, Message: "回执回填失败"})
				} else {
					bridgeSend(c, bridgeMessage{Type: "result_ack", ID: cmdID, Status: filled.Status})
				}
			} else {
				bridgeSend(c, bridgeMessage{Type: "heartbeat_ack", ID: msg.ID})
			}
		case "event":
			// 桥侧主动事件占位，后续按事件类型接入。
		default:
			bridgeSend(c, bridgeMessage{Type: "error", ID: msg.ID, Message: "未知消息类型"})
		}
	}
}

// bridgeStatusHandler 返回当前在线桥列表（带鉴权）。
func bridgeStatusHandler(w http.ResponseWriter, r *http.Request) {
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	type bridgeStatus struct {
		DeviceID     string          `json:"device_id"`
		Model        string          `json:"model,omitempty"`
		AppVersion   string          `json:"app_version,omitempty"`
		Capabilities json.RawMessage `json:"capabilities,omitempty"`
		OnlineAt     time.Time       `json:"online_at"`
		LastSeen     time.Time       `json:"last_seen"`
	}
	bridgeRegMu.RLock()
	list := make([]bridgeStatus, 0, len(bridgeReg))
	for _, c := range bridgeReg {
		list = append(list, bridgeStatus{
			DeviceID:     c.deviceID,
			Model:        c.device.Model,
			AppVersion:   c.device.AppVersion,
			Capabilities: c.device.Capabilities,
			OnlineAt:     c.registered,
			LastSeen:     c.lastSeen,
		})
	}
	bridgeRegMu.RUnlock()

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(map[string]any{"bridges": list, "count": len(list)})
}

// allowedDataTables 前端页面可读/写的业务表白名单；桥设备/命令等敏感表不在内。
var allowedDataTables = map[string]bool{
	"app_settings": true, "worldbook": true, "memory_items": true,
	"memory_summaries": true, "reminders": true, "health_records": true,
	"study_tasks": true, "anniversaries": true, "core_rules": true,
	"scene_turns": true, "chat_history": true, "diary": true,
	"study_reports": true, "scenes": true, "persona_proposals": true,
	"audit_log": true, "ledger": true, "cycle_records": true,
	"timeline_events": true, "vital_signs": true,
}

var dataTableRe = regexp.MustCompile(`(?i)(?:FROM|INTO|UPDATE|JOIN)\s+([a-z_][a-z0-9_]*)`)

// sqlKeywords 过滤 upsert 等语法里被正则误捕获的关键字（如 DO UPDATE SET 的 SET）。
var sqlKeywords = map[string]bool{
	"set": true, "values": true, "where": true, "and": true, "or": true, "on": true,
	"do": true, "as": true, "from": true, "into": true, "update": true, "join": true,
	"order": true, "by": true, "group": true, "limit": true, "in": true, "not": true,
	"null": true, "like": true, "asc": true, "desc": true, "datetime": true, "date": true,
	"now": true, "localtime": true, "excluded": true, "conflict": true, "count": true,
	"select": true, "insert": true, "delete": true, "inner": true, "left": true,
	"right": true, "outer": true, "using": true, "between": true, "having": true,
}

// normalizeDataArg 还原前端 Tiana 风格参数（{type,value}）为 Go 原生值。
func normalizeDataArg(v any) any {
	m, ok := v.(map[string]any)
	if !ok {
		return v
	}
	t, _ := m["type"].(string)
	val, has := m["value"]
	switch t {
	case "null":
		return nil
	case "integer":
		if has {
			if n, err := strconv.ParseFloat(strings.TrimSpace(fmt.Sprint(val)), 64); err == nil {
				return int64(n)
			}
		}
	case "float":
		if has {
			if n, err := strconv.ParseFloat(strings.TrimSpace(fmt.Sprint(val)), 64); err == nil {
				return n
			}
		}
	case "text":
		if has {
			return fmt.Sprint(val)
		}
	}
	return v
}

func normalizeScanVal(v any) any {
	switch t := v.(type) {
	case []byte:
		return string(t)
	case string:
		return t
	case nil:
		return nil
	default:
		return t
	}
}

// dataQueryHandler 给前端页面提供自有库的读写代理：替换旧 Tiana hrana-v3 直连。
// 鉴权走 BRIDGE_TOKEN；表白名单 + 单语句 + 参数化绑定，避免裸 SQL 越权。
func dataQueryHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		SQL  string          `json:"sql"`
		Args []json.RawMessage `json:"args"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求体解析失败", http.StatusBadRequest)
		return
	}
	sqlText := strings.TrimSpace(req.SQL)
	if sqlText == "" {
		http.Error(w, "缺少 SQL", http.StatusBadRequest)
		return
	}
	// 单语句防护：除末尾分号外不允许再出现分号。
	trimmed := strings.TrimSuffix(sqlText, ";")
	if strings.Contains(trimmed, ";") {
		http.Error(w, "禁止多语句执行", http.StatusBadRequest)
		return
	}
	// 表白名单校验（先排除被正则误捕获的 SQL 关键字）。
	for _, mm := range dataTableRe.FindAllStringSubmatch(sqlText, -1) {
		cand := strings.ToLower(mm[1])
		if sqlKeywords[cand] {
			continue
		}
		if !allowedDataTables[cand] {
			http.Error(w, "禁止访问表: "+mm[1], http.StatusForbidden)
			return
		}
	}

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()

	db, err := openDB(ctx)
	if err != nil {
		log.Printf("dataQuery openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	args := make([]any, 0, len(req.Args))
	for _, raw := range req.Args {
		var v any
		if json.Unmarshal(raw, &v) != nil {
			v = nil
		}
		args = append(args, normalizeDataArg(v))
	}

	upper := strings.ToUpper(trimmed)
	encode := func(payload any) {
		json.NewEncoder(w).Encode(payload)
	}

	if strings.HasPrefix(upper, "SELECT") || strings.HasPrefix(upper, "WITH") {
		rows, err := db.QueryContext(ctx, sqlText, args...)
		if err != nil {
			log.Printf("dataQuery query: %v", err)
			http.Error(w, "查询失败", http.StatusInternalServerError)
			return
		}
		defer rows.Close()
		cols, err := rows.Columns()
		if err != nil {
			http.Error(w, "读取列失败", http.StatusInternalServerError)
			return
		}
		out := make([]map[string]any, 0)
		for rows.Next() {
			vals := make([]any, len(cols))
			ptrs := make([]any, len(cols))
			for i := range vals {
				ptrs[i] = &vals[i]
			}
			if err := rows.Scan(ptrs...); err != nil {
				http.Error(w, "扫描结果失败", http.StatusInternalServerError)
				return
			}
			m := make(map[string]any, len(cols))
			for i, c := range cols {
				m[c] = normalizeScanVal(vals[i])
			}
			out = append(out, m)
		}
		encode(map[string]any{"rows": out, "affectedRows": 0})
		return
	}

	res, err := db.ExecContext(ctx, sqlText, args...)
	if err != nil {
		// 前端冗余的“补列”迁移会重复 ADD COLUMN；库内已有列时按幂等成功忽略。
		if strings.Contains(err.Error(), "duplicate column name") {
			log.Printf("dataQuery ignore duplicate column: %v", err)
			encode(map[string]any{"rows": []map[string]any{}, "affectedRows": 0})
			return
		}
		log.Printf("dataQuery exec: %v", err)
		http.Error(w, "写入失败", http.StatusInternalServerError)
		return
	}
	affected, _ := res.RowsAffected()
	encode(map[string]any{"rows": []map[string]any{}, "affectedRows": affected})
}

func healthHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if origin := r.Header.Get("Origin"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// toolInvokeHandler 供前端宫格直接调用某个已登记工具，复用聊天回路同一套执行与权限判定。
func toolInvokeHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		Name      string         `json:"name"`
		Arguments map[string]any `json:"arguments"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求体解析失败", http.StatusBadRequest)
		return
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		http.Error(w, "缺少工具名", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("toolInvoke openDB: %v", err)
		http.Error(w, "数据库不可用", http.StatusInternalServerError)
		return
	}

	settings, _ := loadSettings(ctx, db)
	perms := readPerms(settings)

	raw, _ := json.Marshal(req.Arguments)
	if len(raw) == 0 || string(raw) == "null" {
		raw = json.RawMessage(`{}`)
	}
	act, result, execErr := executeTool(ctx, db, perms, name, raw)
	if execErr != nil {
		log.Printf("toolInvoke %s: %v", name, execErr)
	}
	json.NewEncoder(w).Encode(map[string]any{
		"ok":      act.OK,
		"blocked": act.Blocked,
		"pending": act.PendingApproval,
		"message": act.Message,
		"title":   act.Title,
		"tool":    act.Tool,
		"result":  result,
	})
}

// devPatchesHandler 列出后端改动补丁（含完整内容），供审批面板读取。
func devPatchesHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet {
		http.Error(w, "仅支持 GET", http.StatusMethodNotAllowed)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("devPatches openDB: %v", err)
		http.Error(w, "数据库不可用", http.StatusServiceUnavailable)
		return
	}
	rows, err := db.QueryContext(ctx,
		`SELECT id, target_file, title, description, old_content, new_content, status, note, result, created_at, decided_at, applied_at
		 FROM dev_patches ORDER BY id DESC LIMIT 100`)
	if err != nil {
		log.Printf("devPatches query: %v", err)
		http.Error(w, "读取补丁失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var p struct {
			ID          int64
			TargetFile  sql.NullString
			Title       sql.NullString
			Description sql.NullString
			OldContent  sql.NullString
			NewContent  sql.NullString
			Status      sql.NullString
			Note        sql.NullString
			Result      sql.NullString
			CreatedAt   sql.NullString
			DecidedAt   sql.NullString
			AppliedAt   sql.NullString
		}
		if err := rows.Scan(&p.ID, &p.TargetFile, &p.Title, &p.Description, &p.OldContent, &p.NewContent, &p.Status, &p.Note, &p.Result, &p.CreatedAt, &p.DecidedAt, &p.AppliedAt); err != nil {
			http.Error(w, "扫描补丁失败", http.StatusInternalServerError)
			return
		}
		out = append(out, map[string]any{
			"id":          p.ID,
			"target_file": p.TargetFile.String,
			"title":       p.Title.String,
			"description": p.Description.String,
			"old_content": p.OldContent.String,
			"new_content": p.NewContent.String,
			"status":      p.Status.String,
			"note":        p.Note.String,
			"result":      p.Result.String,
			"created_at":  p.CreatedAt.String,
			"decided_at":  p.DecidedAt.String,
			"applied_at": p.AppliedAt.String,
		})
	}
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "patches": out})
}

// devPatchDecisionHandler 审批一条补丁：approve 进入待部署，reject 驳回。
func devPatchDecisionHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	patchID, err := strconv.ParseInt(strings.TrimSpace(r.PathValue("id")), 10, 64)
	if err != nil {
		http.Error(w, "补丁 id 不合法", http.StatusBadRequest)
		return
	}
	var req struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求体解析失败", http.StatusBadRequest)
		return
	}
	decision := strings.TrimSpace(req.Decision)
	if decision != "approve" && decision != "reject" {
		http.Error(w, "decision 仅支持 approve / reject", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("devPatchDecision openDB: %v", err)
		http.Error(w, "数据库不可用", http.StatusServiceUnavailable)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	status := "approved"
	if decision == "reject" {
		status = "rejected"
	}
	res, err := db.ExecContext(ctx,
		`UPDATE dev_patches SET status=?, note=?, decided_at=? WHERE id=? AND status='pending'`,
		status, strings.TrimSpace(req.Note), now, patchID)
	if err != nil {
		log.Printf("devPatchDecision update: %v", err)
		http.Error(w, "审批更新失败", http.StatusInternalServerError)
		return
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		json.NewEncoder(w).Encode(map[string]any{"ok": false, "message": "补丁不存在或已处理"})
		return
	}
	writeAudit(ctx, db, "dev_patches", patchID, "dev_patch_"+status, strings.TrimSpace(req.Note))
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "status": status, "id": patchID})
}

// deployPendingHandler 供受控部署脚本拉取最早一条已批准、待部署的补丁。
// 后端进程本身不执行编译/重启，仅经此接口把补丁交给独立 root 定时脚本。
func deployPendingHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet {
		http.Error(w, "仅支持 GET", http.StatusMethodNotAllowed)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("deployPending openDB: %v", err)
		http.Error(w, "数据库不可用", http.StatusServiceUnavailable)
		return
	}
	var target, title, content sql.NullString
	var pid int64
	row := db.QueryRowContext(ctx,
		`SELECT id, target_file, new_content, title FROM dev_patches
		 WHERE status='approved' ORDER BY id ASC LIMIT 1`)
	if err := row.Scan(&pid, &target, &content, &title); err == sql.ErrNoRows {
		json.NewEncoder(w).Encode(map[string]any{"ok": true, "patch": nil})
		return
	} else if err != nil {
		log.Printf("deployPending query: %v", err)
		http.Error(w, "读取待部署补丁失败", http.StatusInternalServerError)
		return
	}
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "patch": map[string]any{
		"id":          pid,
		"target_file": target.String,
		"title":       title.String,
		"new_content": content.String,
	}})
}

// deployResultHandler 由部署脚本回写单条补丁的最终部署结果（applied/failed）。
func deployResultHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		ID     int64  `json:"id"`
		Status string `json:"status"`
		Result string `json:"result"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求体解析失败", http.StatusBadRequest)
		return
	}
	status := strings.TrimSpace(req.Status)
	if status != "applied" && status != "failed" {
		http.Error(w, "status 仅支持 applied / failed", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("deployResult openDB: %v", err)
		http.Error(w, "数据库不可用", http.StatusServiceUnavailable)
		return
	}
	now := time.Now().Format("2006-01-02 15:04:05")
	res, err := db.ExecContext(ctx,
		`UPDATE dev_patches SET status=?, result=?, applied_at=? WHERE id=? AND status='approved'`,
		status, strings.TrimSpace(req.Result), now, req.ID)
	if err != nil {
		log.Printf("deployResult update: %v", err)
		http.Error(w, "结果回写失败", http.StatusInternalServerError)
		return
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		json.NewEncoder(w).Encode(map[string]any{"ok": false, "message": "补丁不存在或不在待部署状态"})
		return
	}
	writeAudit(ctx, db, "dev_patches", req.ID, "dev_patch_"+status, strings.TrimSpace(req.Result))
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "status": status, "id": req.ID})
}

// ---------- 文件上传 / 读取（头像、背景图、聊天附件） ----------

var uploadExt = map[string]string{
	".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
	".gif": "image/gif", ".webp": "image/webp",
}

func uploadDir() string {
	if d := strings.TrimSpace(os.Getenv("UPLOAD_DIR")); d != "" {
		return d
	}
	return "/opt/companion-backend/data/uploads"
}

// uploadHandler 接收 multipart 图片文件，落盘到 uploads 目录，返回相对 path。
func uploadHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 8<<20) // 8MB 上限
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		http.Error(w, "上传解析失败", http.StatusBadRequest)
		return
	}
	fh, hdr, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "缺少文件", http.StatusBadRequest)
		return
	}
	defer fh.Close()
	ext := strings.ToLower(filepath.Ext(hdr.Filename))
	ct, ok := uploadExt[ext]
	if !ok {
		http.Error(w, "仅支持图片文件", http.StatusBadRequest)
		return
	}
	dir := uploadDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		log.Printf("upload mkdir: %v", err)
		http.Error(w, "存储目录不可用", http.StatusInternalServerError)
		return
	}
	randHex, err := randomHex(8)
	if err != nil {
		http.Error(w, "生成文件名失败", http.StatusInternalServerError)
		return
	}
	name := fmt.Sprintf("%d-%s%s", time.Now().UnixMilli(), randHex, ext)
	dst := filepath.Join(dir, name)
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		log.Printf("upload open: %v", err)
		http.Error(w, "保存失败", http.StatusInternalServerError)
		return
	}
	if _, err := io.Copy(out, fh); err != nil {
		out.Close()
		http.Error(w, "保存失败", http.StatusInternalServerError)
		return
	}
	out.Close()
	json.NewEncoder(w).Encode(map[string]any{
		"ok":           true,
		"path":         "uploads/" + name,
		"url":          "/api/file/" + name,
		"content_type": ct,
	})
}

// fileHandler 按文件名读取已上传图片；文件名随机不可枚举，图片直出不重复鉴权。
func fileHandler(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimSpace(r.PathValue("name"))
	if name == "" || strings.ContainsAny(name, "/\\") || name == "." || name == ".." {
		http.Error(w, "文件不存在", http.StatusNotFound)
		return
	}
	ext := strings.ToLower(filepath.Ext(name))
	ct, ok := uploadExt[ext]
	if !ok {
		http.Error(w, "文件不存在", http.StatusNotFound)
		return
	}
	data, err := os.ReadFile(filepath.Join(uploadDir(), name))
	if err != nil {
		http.Error(w, "文件不存在", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.Write(data)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", healthHandler)
	mux.HandleFunc("/api/chat", chatHandler)
	mux.HandleFunc("/api/chat/ws", wsChatHandler)
	mux.HandleFunc("/api/models", modelsHandler)
	mux.HandleFunc("/api/tool-catalog", toolCatalogHandler)
	mux.HandleFunc("/api/data/query", dataQueryHandler)
	mux.HandleFunc("/api/tool/invoke", toolInvokeHandler)
	mux.HandleFunc("/api/approve", approveHandler)
	mux.HandleFunc("GET /api/dev/patches", devPatchesHandler)
	mux.HandleFunc("POST /api/dev/patches/{id}/decision", devPatchDecisionHandler)
	mux.HandleFunc("GET /api/dev/deploy-pending", deployPendingHandler)
	mux.HandleFunc("POST /api/dev/deploy-result", deployResultHandler)
	mux.HandleFunc("POST /api/upload", uploadHandler)
	mux.HandleFunc("GET /api/file/{name}", fileHandler)
	mux.HandleFunc("/api/bridge/ws", bridgeWSHandler)
	mux.HandleFunc("/api/bridge/status", bridgeStatusHandler)
	mux.HandleFunc("/api/bridge/enrollment", bridgeEnrollmentHandler)
	mux.HandleFunc("/api/bridge/enroll", bridgeEnrollHandler)
	mux.HandleFunc("POST /api/bridge/commands", bridgeCommandCreateHandler)
	mux.HandleFunc("GET /api/bridge/commands", bridgeCommandListHandler)
	mux.HandleFunc("GET /api/bridge/commands/{id}", bridgeCommandGetHandler)
	mux.HandleFunc("POST /api/bridge/commands/{id}/cancel", bridgeCommandCancelHandler)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go sweepExpiredCommands(ctx)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("companion backend listening on :%s", port)
	if err := http.ListenAndServe(":"+port, corsMiddleware(mux)); err != nil {
		panic(err)
	}
}
