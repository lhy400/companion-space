-- 专属陪伴空间 · 第一版表结构

-- 硬只读核心区
CREATE TABLE IF NOT EXISTS core_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  protected INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 结构化时间轴
CREATE TABLE IF NOT EXISTS timeline_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_title TEXT NOT NULL,
  event_date TEXT,
  emotion_tag TEXT,
  pain_tag TEXT,
  scene TEXT,
  body_reaction TEXT,
  logic TEXT,
  status TEXT NOT NULL DEFAULT '进行中',
  related_type TEXT,
  related_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 恋爱日记
CREATE TABLE IF NOT EXISTS diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT,
  title TEXT NOT NULL,
  content TEXT,
  tags TEXT,
  image_ref TEXT,
  timeline_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 健康档案
CREATE TABLE IF NOT EXISTS health_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body_part TEXT,
  symptom TEXT NOT NULL,
  severity TEXT,
  duration TEXT,
  source TEXT NOT NULL DEFAULT '主动报备',
  onset_time TEXT,
  status TEXT NOT NULL DEFAULT '急性',
  medication TEXT,
  follow_up TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 周期记录
CREATE TABLE IF NOT EXISTS cycle_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  last_period_date TEXT,
  cycle_length INTEGER,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 学习/课程计划
CREATE TABLE IF NOT EXISTS study_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT '任务',
  due_date TEXT,
  status TEXT NOT NULL DEFAULT '未完成',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 纪念日
CREATE TABLE IF NOT EXISTS anniversaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  repeat TEXT NOT NULL DEFAULT '每年',
  type TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 履约账本
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reason TEXT,
  agreement TEXT,
  time TEXT,
  execution TEXT,
  care_followup TEXT,
  settled INTEGER NOT NULL DEFAULT 0,
  settled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 聊天历史
CREATE TABLE IF NOT EXISTS chat_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  content TEXT,
  attachment_ref TEXT,
  is_temporary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 审计日志
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT,
  entity_id INTEGER,
  action TEXT,
  detail TEXT,
  operator TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 世界书条目（人设补充设定，可多条，可批量导入）
CREATE TABLE IF NOT EXISTS worldbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT,
  content TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 体征记录（手动录入；阈值仅用于页面标记告警，不自动采集、不自动记账）
CREATE TABLE IF NOT EXISTS vital_signs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT '体温',
  value TEXT NOT NULL,
  unit TEXT,
  measured_at TEXT,
  threshold_low TEXT,
  threshold_high TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 待办提醒（到点弹窗提示；不监控设备活动）
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  remind_at TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  reminded INTEGER NOT NULL DEFAULT 0,
  proactive_sent INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 分层长期记忆（从对话沉淀的事实/偏好/约定/情绪事件/注意事项；检索回填上下文）
CREATE TABLE IF NOT EXISTS memory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT '事实',
  title TEXT NOT NULL,
  content TEXT,
  importance INTEGER NOT NULL DEFAULT 3,
  emotion_tag TEXT,
  pain_tag TEXT,
  tags TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  source_ref INTEGER,
  status TEXT NOT NULL DEFAULT '进行中',
  pinned INTEGER NOT NULL DEFAULT 0,
  access_count INTEGER NOT NULL DEFAULT 0,
  last_accessed TEXT,
  summary TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 周期摘要层：把较早对话压缩成阶段小结，避免只留最近几轮；检索时按需回填
CREATE TABLE IF NOT EXISTS memory_summaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_label TEXT,
  kind TEXT NOT NULL DEFAULT '周期小结',
  content TEXT,
  source_ref INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 应用设置（API 配置、角色名、人设卡、权限密码等键值对）
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 剧情场次：sync_memory 控制剧情是否并入日常聊天记忆（1 同步 / 0 仅剧情存档）
CREATE TABLE IF NOT EXISTS scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  premise TEXT,
  status TEXT NOT NULL DEFAULT '进行中',
  sync_memory INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 剧情回合：kind=speech 台词 / action 动作舞台描写；role=user/his
CREATE TABLE IF NOT EXISTS scene_turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scene_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'speech',
  content TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
