package main

import (
	"bufio"
	"context"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	tiana "github.com/tianacloud/sdk-go"
	tianasqlite "github.com/tianacloud/sdk-go-sqlite"
	"github.com/gorilla/websocket"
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
}

// 未在 permissions 里登记时的默认档位，与前端三档白名单一致。
var defaultTier = map[string]string{
	"anniv": "direct", "memory": "direct", "today_note": "direct",
	"health": "direct", "diary": "direct", "remind": "direct",
	"study": "direct", "his_pref": "direct",
	"persona": "ask", "mask": "ask", "worldbook": "ask", "home_view": "ask",
	"ledger": "direct",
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
}

// ---------- 访问鉴权 ----------

// bridgeToken 后端访问共享令牌；未配置时所有受保护接口拒绝访问。
func bridgeToken() string { return strings.TrimSpace(os.Getenv("BRIDGE_TOKEN")) }

// authorized 校验请求携带的 Bearer 令牌（WS 握手允许 ?token= 兜底）。
func authorized(r *http.Request) bool {
	want := bridgeToken()
	if want == "" {
		return false
	}
	got := ""
	if h := r.Header.Get("Authorization"); h != "" {
		parts := strings.SplitN(h, " ", 2)
		if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") {
			got = strings.TrimSpace(parts[1])
		}
	}
	if got == "" {
		got = strings.TrimSpace(r.URL.Query().Get("token"))
	}
	if got == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}

// ---------- 数据库 ----------

func openDB(ctx context.Context) (*sql.DB, error) {
	endpoint := strings.TrimSpace(os.Getenv("SQLITE_ENDPOINT"))
	if endpoint == "" {
		return nil, fmt.Errorf("SQLITE_ENDPOINT 未配置")
	}
	secret := strings.TrimSpace(os.Getenv("SQLITE_TOKEN"))
	if secret == "" {
		return nil, fmt.Errorf("SQLITE_TOKEN 未配置")
	}
	token, err := tiana.NewToken(secret)
	if err != nil {
		return nil, fmt.Errorf("数据库凭据无效: %w", err)
	}
	connector, err := tianasqlite.NewConnector(tianasqlite.Config{
		Gateway:        tiana.Config{Endpoint: endpoint, Token: token},
		RequestTimeout: 30 * time.Second,
	})
	if err != nil {
		return nil, fmt.Errorf("数据库连接失败: %w", err)
	}
	db := sql.OpenDB(connector)
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库连通性检查失败: %w", err)
	}
	if err := ensureMigration(ctx, db); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库结构迁移失败: %w", err)
	}
	return db, nil
}

// ensureMigration 幂等补齐老库缺失列；不删数据、不改既有值。
func ensureMigration(ctx context.Context, db *sql.DB) error {
	rows, err := db.QueryContext(ctx, "PRAGMA table_info(memory_items)")
	if err != nil {
		return err
	}
	defer rows.Close()
	hasExpires := false
	for rows.Next() {
		var cid int
		var name, typ string
		var notNull int
		var defVal sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &typ, &notNull, &defVal, &pk); err != nil {
			return err
		}
		if name == "expires_at" {
			hasExpires = true
		}
	}
	if !hasExpires {
		if _, err := db.ExecContext(ctx, "ALTER TABLE memory_items ADD COLUMN expires_at TEXT"); err != nil {
			return err
		}
	}

	// diary.mood：恋爱日记心情；老库缺列时幂等补齐。
	diaryRows, err := db.QueryContext(ctx, "PRAGMA table_info(diary)")
	if err != nil {
		return err
	}
	hasMood := false
	for diaryRows.Next() {
		var cid int
		var name, typ string
		var notNull int
		var defVal sql.NullString
		var pk int
		if err := diaryRows.Scan(&cid, &name, &typ, &notNull, &defVal, &pk); err != nil {
			diaryRows.Close()
			return err
		}
		if name == "mood" {
			hasMood = true
		}
	}
	diaryRows.Close()
	if !hasMood {
		if _, err := db.ExecContext(ctx, "ALTER TABLE diary ADD COLUMN mood TEXT"); err != nil {
			return err
		}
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
		return action{Tool: name, OK: false, Blocked: true, Message: "未登记的工具"}, `{"ok":false,"blocked":true,"error":"unknown tool"}`, nil
	}
	decision := permDecision(perms, permKey)
	readOnly := name == "list_home" || name == "web_search" || name == "describe_structure"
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

	default:
		return action{Tool: name, OK: false, Message: "该操作不在受控白名单内"}, "", fmt.Errorf("tool not allowed: %s", name)
	}

	act := action{Tool: name, Title: title, RecordID: recordID, OK: true, Message: "已记录"}
	result, _ := json.Marshal(map[string]any{"ok": true, "record_id": recordID, "title": title})
	return act, string(result), nil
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

// ---------- 上游调用 ----------

func callUpstream(ctx context.Context, cfg upstreamCfg, messages []chatMessage) (*upResp, error) {
	reqBody := map[string]any{
		"model":       cfg.Model,
		"messages":    messages,
		"temperature": cfg.Temperature,
		"tools":       toolsDef,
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
		"tools":       toolsDef,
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
	defer db.Close()

	settings, err := loadSettings(ctx, db)
	if err != nil {
		log.Printf("loadSettings: %v", err)
		writeWS(conn, wsOut{Type: "error", Message: "读取应用配置失败"})
		return
	}
	cfg, err := resolveUpstream(settings)
	if err != nil {
		log.Printf("resolveUpstream: %v", err)
		writeWS(conn, wsOut{Type: "error", Message: "对话上游未配置"})
		return
	}
	perms := readPerms(settings)

	conversation := make([]chatMessage, len(req.Messages))
	copy(conversation, req.Messages)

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
	defer db.Close()

	settings, err := loadSettings(ctx, db)
	if err != nil {
		log.Printf("loadSettings: %v", err)
		http.Error(w, "读取应用配置失败", http.StatusInternalServerError)
		return
	}
	cfg, err := resolveUpstream(settings)
	if err != nil {
		log.Printf("resolveUpstream: %v", err)
		http.Error(w, "对话上游未配置", http.StatusServiceUnavailable)
		return
	}
	perms := readPerms(settings)

	conversation := make([]chatMessage, len(req.Messages))
	copy(conversation, req.Messages)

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
	defer db.Close()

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
	defer db.Close()

	settings, err := loadSettings(ctx, db)
	if err != nil {
		http.Error(w, "读取应用配置失败", http.StatusInternalServerError)
		return
	}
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

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", healthHandler)
	mux.HandleFunc("/api/chat", chatHandler)
	mux.HandleFunc("/api/chat/ws", wsChatHandler)
	mux.HandleFunc("/api/models", modelsHandler)
	mux.HandleFunc("/api/approve", approveHandler)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("companion backend listening on :%s", port)
	if err := http.ListenAndServe(":"+port, corsMiddleware(mux)); err != nil {
		panic(err)
	}
}
