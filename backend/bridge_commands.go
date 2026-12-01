package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"
)

const defaultCommandTTL = 600 * time.Second

// 命令信封状态机：pending → delivered → completed/failed；cancelled/expired 为终止态。
const (
	cmdPending   = "pending"
	cmdDelivered = "delivered"
	cmdCompleted = "completed"
	cmdFailed    = "failed"
	cmdCancelled = "cancelled"
	cmdExpired   = "expired"
)

// bridgeCommand 桥指令信封；回执持久化落库，完成回执不删除。
type bridgeCommand struct {
	ID          string          `json:"id"`
	DeviceID    string          `json:"device_id"`
	Type        string          `json:"type"`
	Args        json.RawMessage `json:"args,omitempty"`
	Status      string          `json:"status"`
	OK          bool            `json:"ok"`
	Result      json.RawMessage `json:"result,omitempty"`
	Error       string          `json:"error,omitempty"`
	Artifact    json.RawMessage `json:"artifact,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
	ExpiresAt   time.Time       `json:"expires_at"`
	DeliveredAt *time.Time      `json:"delivered_at,omitempty"`
	CompletedAt *time.Time      `json:"completed_at,omitempty"`
}

func cmdTerminal(status string) bool {
	switch status {
	case cmdCompleted, cmdFailed, cmdCancelled, cmdExpired:
		return true
	}
	return false
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

const commandColumns = `id, device_id, type, args, status, ok, result, error, artifact, created_at, expires_at, delivered_at, completed_at`

// createBridgeCommand 新建一条 pending 命令并落库。
func createBridgeCommand(ctx context.Context, db *sql.DB, deviceID, ctype string, args json.RawMessage, ttl time.Duration) (*bridgeCommand, error) {
	if strings.TrimSpace(deviceID) == "" || strings.TrimSpace(ctype) == "" {
		return nil, fmt.Errorf("device_id 与 type 必填")
	}
	if ttl <= 0 {
		ttl = defaultCommandTTL
	}
	id, err := randomHex(16)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	expires := now.Add(ttl)
	argJSON := args
	if len(argJSON) == 0 || string(argJSON) == "null" {
		argJSON = json.RawMessage(`{}`)
	}
	_, err = db.ExecContext(ctx,
		`INSERT INTO bridge_commands (id, device_id, type, args, status, ok, result, error, artifact, created_at, expires_at, delivered_at, completed_at)
		 VALUES (?,?,?,?,?,0,NULL,NULL,NULL,?,?,NULL,NULL)`,
		id, deviceID, ctype, string(argJSON), cmdPending, now.Format(time.RFC3339), expires.Format(time.RFC3339))
	if err != nil {
		return nil, err
	}
	return &bridgeCommand{ID: id, DeviceID: deviceID, Type: ctype, Args: argJSON, Status: cmdPending, CreatedAt: now, ExpiresAt: expires}, nil
}

func scanCommand(s interface{ Scan(...any) error }) (*bridgeCommand, error) {
	var c bridgeCommand
	var args, result, artifact, errMsg sql.NullString
	var created, expires string
	var deliveredAt, completedAt sql.NullString
	var ok int
	if err := s.Scan(&c.ID, &c.DeviceID, &c.Type, &args, &c.Status, &ok, &result, &errMsg, &artifact, &created, &expires, &deliveredAt, &completedAt); err != nil {
		return nil, err
	}
	c.Args = json.RawMessage(args.String)
	c.Result = json.RawMessage(result.String)
	c.Artifact = json.RawMessage(artifact.String)
	c.Error = errMsg.String
	c.OK = ok != 0
	c.CreatedAt, _ = time.Parse(time.RFC3339, created)
	c.ExpiresAt, _ = time.Parse(time.RFC3339, expires)
	if deliveredAt.Valid {
		t, _ := time.Parse(time.RFC3339, deliveredAt.String)
		c.DeliveredAt = &t
	}
	if completedAt.Valid {
		t, _ := time.Parse(time.RFC3339, completedAt.String)
		c.CompletedAt = &t
	}
	return &c, nil
}

func getBridgeCommand(ctx context.Context, db *sql.DB, id string) (*bridgeCommand, error) {
	row := db.QueryRowContext(ctx, "SELECT "+commandColumns+" FROM bridge_commands WHERE id=?", id)
	c, err := scanCommand(row)
	if err != nil {
		return nil, err
	}
	c.expireIfStale(time.Now().UTC())
	return c, nil
}

func listBridgeCommands(ctx context.Context, db *sql.DB, deviceID string) ([]*bridgeCommand, error) {
	q := "SELECT " + commandColumns + " FROM bridge_commands"
	args := []any{}
	if strings.TrimSpace(deviceID) != "" {
		q += " WHERE device_id=?"
		args = append(args, deviceID)
	}
	q += " ORDER BY created_at DESC LIMIT 50"
	rows, err := db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []*bridgeCommand{}
	now := time.Now().UTC()
	for rows.Next() {
		c, err := scanCommand(rows)
		if err != nil {
			return nil, err
		}
		c.expireIfStale(now)
		out = append(out, c)
	}
	return out, rows.Err()
}

// expireIfStale 过期的 pending/delivered 命令判定为 expired。
func (c *bridgeCommand) expireIfStale(now time.Time) {
	if (c.Status == cmdPending || c.Status == cmdDelivered) && now.After(c.ExpiresAt) {
		c.Status = cmdExpired
	}
}

// cancelBridgeCommand 取消未终结命令；delivered 后动作不可撤销，回执仍保留。
func cancelBridgeCommand(ctx context.Context, db *sql.DB, id string) (*bridgeCommand, error) {
	c, err := getBridgeCommand(ctx, db, id)
	if err != nil {
		return nil, err
	}
	if cmdTerminal(c.Status) {
		return c, nil
	}
	_, err = db.ExecContext(ctx,
		"UPDATE bridge_commands SET status=? WHERE id=? AND status IN (?,?)",
		cmdCancelled, id, cmdPending, cmdDelivered)
	if err != nil {
		return nil, err
	}
	return getBridgeCommand(ctx, db, id)
}

// markCommandDelivered 命令已送达在线桥；仅 pending 可转 delivered。
func markCommandDelivered(ctx context.Context, db *sql.DB, id string) {
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = db.ExecContext(ctx,
		"UPDATE bridge_commands SET status=?, delivered_at=? WHERE id=? AND status=?",
		cmdDelivered, now, id, cmdPending)
}

// 回执结果与产物体积上限：结果文本落命令记录；截图等画面产物不落库，仅本次中转。
const (
	maxResultBytes   = 32 * 1024
	maxArtifactBytes = 2 * 1024 * 1024
)

// fillCommandResult 回填指令回执。终态命令不覆盖：重复相同结果返回已有回执，不同结果拒绝改写。
// artifact（截图/画面）不持久化到库，仅随本次回执中转。
func fillCommandResult(ctx context.Context, db *sql.DB, id string, ok bool, result, artifact json.RawMessage, errMsg string) (*bridgeCommand, error) {
	if len(result) > maxResultBytes {
		return nil, fmt.Errorf("结果超出 %d 字节上限", maxResultBytes)
	}
	if len(artifact) > maxArtifactBytes {
		return nil, fmt.Errorf("产物超出 %d 字节上限", maxArtifactBytes)
	}
	c, err := getBridgeCommand(ctx, db, id)
	if err != nil {
		return nil, err
	}
	if cmdTerminal(c.Status) {
		return c, nil
	}
	now := time.Now().UTC()
	status := cmdCompleted
	if !ok {
		status = cmdFailed
	}
	resJSON := result
	if len(resJSON) == 0 || string(resJSON) == "null" {
		resJSON = json.RawMessage(`{}`)
	}
	_, err = db.ExecContext(ctx,
		`UPDATE bridge_commands SET status=?, ok=?, result=?, error=?, completed_at=? WHERE id=? AND status IN (?,?)`,
		status, boolToInt(ok), string(resJSON), errMsg, now.Format(time.RFC3339), id, cmdPending, cmdDelivered)
	if err != nil {
		return nil, err
	}
	filled, err := getBridgeCommand(ctx, db, id)
	if err == nil {
		notifyCommand(filled)
	}
	return filled, err
}

// ---------- 命令回执等待器 ----------
// 桥工具同步下发命令后，在此等待桥端异步回传的 result 回执。

var (
	bridgeWaitMu     sync.Mutex
	bridgeWaiters    = map[string]chan *bridgeCommand{}
)

func waitCommand(id string, timeout time.Duration) (*bridgeCommand, bool) {
	ch := make(chan *bridgeCommand, 1)
	bridgeWaitMu.Lock()
	bridgeWaiters[id] = ch
	bridgeWaitMu.Unlock()
	defer func() {
		bridgeWaitMu.Lock()
		delete(bridgeWaiters, id)
		bridgeWaitMu.Unlock()
	}()
	select {
	case cmd := <-ch:
		return cmd, true
	case <-time.After(timeout):
		return nil, false
	}
}

func notifyCommand(cmd *bridgeCommand) {
	bridgeWaitMu.Lock()
	ch, ok := bridgeWaiters[cmd.ID]
	bridgeWaitMu.Unlock()
	if ok {
		select {
		case ch <- cmd:
		default:
		}
	}
}

// dispatchCommand 向在线桥下发命令帧；通道不可达返回 false。
func dispatchCommand(c *bridgeConn, cmd *bridgeCommand) bool {
	payload, _ := json.Marshal(map[string]any{"type": cmd.Type, "args": cmd.Args})
	msg, _ := json.Marshal(bridgeMessage{Type: "command", ID: cmd.ID, Payload: payload})
	select {
	case c.send <- msg:
		return true
	default:
		return false
	}
}

// sweepExpiredCommands 定时把已过 TTL 仍处于 pending/delivered 的命令落库为 expired。
// 查询时的内存判定作为兜底；此清扫保证过期状态持久化，不依赖有人来查。
func sweepExpiredCommands(ctx context.Context) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			db, err := openDB(ctx)
			if err != nil {
				log.Printf("sweep expired openDB: %v", err)
				continue
			}
			now := time.Now().UTC().Format(time.RFC3339)
			_, _ = db.ExecContext(ctx,
				`UPDATE bridge_commands SET status=? WHERE status IN (?,?) AND expires_at < ?`,
				cmdExpired, cmdPending, cmdDelivered, now)
		}
	}
}

// ---------- 命令管理接口（operator 鉴权） ----------

// bridgeCommandCreateHandler 创建并尝试下发一条命令。
func bridgeCommandCreateHandler(w http.ResponseWriter, r *http.Request) {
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
		DeviceID   string          `json:"device_id"`
		Type       string          `json:"type"`
		Args       json.RawMessage `json:"args"`
		TTLSeconds int             `json:"ttl_seconds"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求格式错误", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		log.Printf("command create openDB: %v", err)
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	cmd, err := createBridgeCommand(ctx, db, req.DeviceID, req.Type, req.Args, time.Duration(req.TTLSeconds)*time.Second)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// 在线则立即下发并标记 delivered；离线留 pending，待重连后由工具回路重发。
	bridgeRegMu.RLock()
	c, online := bridgeReg[cmd.DeviceID]
	bridgeRegMu.RUnlock()
	delivered := false
	if online && dispatchCommand(c, cmd) {
		markCommandDelivered(ctx, db, cmd.ID)
		cmd.Status = cmdDelivered
		delivered = true
	}
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "command": cmd, "delivered": delivered})
}

// bridgeCommandListHandler 命令列表（可按设备过滤）。
func bridgeCommandListHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	list, err := listBridgeCommands(ctx, db, r.URL.Query().Get("device_id"))
	if err != nil {
		http.Error(w, "读取命令列表失败", http.StatusInternalServerError)
		return
	}
	json.NewEncoder(w).Encode(map[string]any{"commands": list, "count": len(list)})
}

// bridgeCommandGetHandler 单条命令回执查询。
func bridgeCommandGetHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	id := r.PathValue("id")
	if strings.TrimSpace(id) == "" {
		http.Error(w, "缺少命令 ID", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	cmd, err := getBridgeCommand(ctx, db, id)
	if err != nil {
		http.Error(w, "命令不存在", http.StatusNotFound)
		return
	}
	json.NewEncoder(w).Encode(map[string]any{"command": cmd})
}

// bridgeCommandCancelHandler 取消未终结命令；已送达的动作不可撤销，回执保留。
func bridgeCommandCancelHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if !authorized(r) {
		http.Error(w, "未授权", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "仅支持 POST", http.StatusMethodNotAllowed)
		return
	}
	id := r.PathValue("id")
	if strings.TrimSpace(id) == "" {
		http.Error(w, "缺少命令 ID", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	db, err := openDB(ctx)
	if err != nil {
		http.Error(w, "数据库暂不可用", http.StatusServiceUnavailable)
		return
	}

	cmd, err := cancelBridgeCommand(ctx, db, id)
	if err != nil {
		http.Error(w, "命令不存在", http.StatusNotFound)
		return
	}
	json.NewEncoder(w).Encode(map[string]any{"ok": true, "command": cmd})
}
