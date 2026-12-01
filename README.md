# companion-space · 专属陪伴空间

单人自用的私人 AI 陪伴 Web 应用。前端纯静态产物，后端 Go 受控写库服务，数据存自有 VPS 的 SQLite，对话推理走作者自配的 OpenAI 兼容中转站。对话角色固定为漫威 **Tony Stark（钢铁侠）**。

> **接手开发先读**：[`docs/HANDOFF.md`](docs/HANDOFF.md)（背景、目的、现状架构、遗留问题、卡点、部署备忘、待拍板选项）；开工提示词见 [`docs/PROMPT.md`](docs/PROMPT.md)；线上 DB 脱敏快照见 [`docs/snapshot/companion-snapshot.json`](docs/snapshot/companion-snapshot.json)。

## 目录结构

```
backend/    Go 后端现网版本快照（main.go + mcp_client/tool_catalog/bridge_*，go.mod/sum，tests/）
frontend/   现网前端产物快照（index.html + assets/app.js、app.css）；src/ 为早期 Vite 原型
docs/       交接手册、开工提示词、需求定稿、交付记录、DB 脱敏快照
scripts/    运维/数据脚本（经后端 /api/data/query 直连 SQLite）
```

## 关键约束

- **仅作者一人使用**：不做多租户、注册登录、公开分享；高敏感项（人设/家规/世界书/删记录/密码）走"提议 → 作者确认"闸门。
- **保密**：上游 key、后端桥 token、MCP PAT/secret、密码只存 VPS `backend.env` 与线上 DB，不进仓库与产物；快照已脱敏。
- 后端需在 VPS 编译（本地无 Go）；前端产物发布与核验步骤见 HANDOFF 第 9 节。

## 当前状态（2026-12-01）

- 温度 0.9；人设卡/面具/世界书已按锁定人设调整；旧感冒病况记忆已归档，记忆判定已修（病况不常驻、不被反复抬权）。
- 已知硬卡点：当前渠道不透传 function calling 与图片输入（详见 HANDOFF 7.1 / 7.2）；头像 404 为前端 URL 缺域名兜底（7.3）。
- voice-mcp、cove-sensory-mcp 已调研未接入，前置条件与选项见 HANDOFF 第 8、10 节。
