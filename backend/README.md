# 后端（Go 受控写库函数）

后端源码托管在平台 Git 与云主机，**不在本仓库**；本文件仅记录接口契约与放权边界，供前端对接与后续拉回源码对照。

## 托管位置

- 函数名「陪伴空间后端」，source-dir `/services/companion`；Go 模块 `companion-backend`，依赖平台 sdk-go、sdk-go-sqlite、`gorilla/websocket v1.5.3`。
- 编译在云主机环境；Windows 本地无 Go 工具链。
- 源码拉回与发布按平台 function 流程；本仓库不保存数据库 token、上游密钥与连接 endpoint。

## 接口契约（前端经平台 `functions.fetch` / `functions.websocket` 调用）

- `POST /api/chat`：body `{ messages: [{ role, content }] }`；响应 `{ reply, actions: [{ tool, title, record_id, ok, message }] }`，actions 可空 / 空数组。
- `GET /api/models`：透传上游模型列表，密钥不回传前端。
- `GET /health`：`{ "status": "ok" }`，连通性探测。
- `WS /api/chat/ws`：首帧 `{ messages }`；后端逐字回 `{ "type": "delta", "text" }`，流末 `{ "type": "actions", "actions" }`、`{ "type": "done" }`，出错 `{ "type": "error", "message" }`；`POST /api/chat` 非流式接口完整保留作兜底。

## 受控白名单（仅此七工具可直写）

| 工具 | 表 | 说明 |
|---|---|---|
| `add_memory` | memory_items | 长期有效的偏好 / 事实 / 约定 / 承诺 / 事件；`expires_at` 留空 = 长期 |
| `add_today_note` | memory_items | 当天或一段时期的临时状态 / 心情 / 安排 / 课表；带 `expires_at` 到期归档 |
| `add_health` | health_records | 身体不适 / 症状 / 当前身体状态，持续置顶不过期 |
| `add_diary` | diary | 恋爱日记（event / view） |
| `add_reminder` | reminders | 待办提醒 |
| `add_study_task` | study_tasks | 学习 / 截止任务 |
| `add_anniversary` | anniversaries | 纪念日；他提纪念日直接上板，不经提议闸门 |

每次写库同步写 `audit_log`，`operator = assistant-tool`。字段细节见 `docs/交付记录.md`。

## 不在工具集（必须走「提议 → 用户点头」闸门，后端不提供直写）

改人设 / 性格、核心家规、世界书、删记录、密码与权限分级。

## 未决

- `/api/chat` 当前只校验「存在可信调用来源」，未强制按作者粒度收口；是否区分 root / visitor 写库权限，待产品拍板。
