# companion-space · 专属陪伴空间

用户和角色 tony 的私人 AI 陪伴空间。前端为纯静态 Web（ES 模块 + Vite 构建），后端为 Go 受控写库函数，数据存云端绑定 SQLite，模型推理走用户自配的 OpenAI 兼容中转站。

## 目录结构

```
frontend/   前端静态工程（本仓库主体）
  src/      main.js 主逻辑 / db.js SQLite 连接 / files.js 文件存储 / mem3d.js 3D 记忆原型 / style.css / markup.html
  scripts/  build.mjs Vite 内联构建
  schema.sql 表结构
backend/    后端契约说明（Go 源码托管在平台 Git，不在本仓库，见 backend/README.md）
docs/       需求定稿与交付记录
```

## 构建

```
cd frontend
npm install
npm run build   # 产物落 dist/
```

## 保密边界

- 上游中转站地址 / 密钥只由后端运行时从 `app_settings` 读取，不进前端源码与产物；浏览器不持久存储密钥。
- 高敏感项（改人设 / 性格、核心家规、世界书、删记录、密码与权限）不开放模型直写，走「提议 → 用户点头」闸门。
- 本仓库不含任何明文密钥、数据库 token、上游地址与 endpoint。

## 状态

- 前端线上版本归档 SHA256 前缀 `623cd233…`，state=running。
- 详细需求与落地清单见 `docs/`。
