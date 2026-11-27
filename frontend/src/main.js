import markup from './markup.html?raw';
import './style.css';
import './load-style.js';
import { sql } from './db.js';
import { filesApi, filesSupported, bindImage, uploadFile, fileUrl, pickFile as pickFileAny, pickFiles } from './files.js';

document.getElementById('app').innerHTML = markup;

/* ---------------- 工具 ---------------- */
const $ = (id) => document.getElementById(id);
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function confirmDialog(text, okLabel) {
  return new Promise((resolve) => {
    $('confirm-text').textContent = text;
    $('confirm-ok').textContent = okLabel || '确定';
    $('confirm-modal').classList.remove('hidden');
    const done = (v) => {
      $('confirm-modal').classList.add('hidden');
      $('confirm-ok').removeEventListener('click', onOk);
      $('confirm-cancel').removeEventListener('click', onCancel);
      resolve(v);
    };
    const onOk = () => done(true);
    const onCancel = () => done(false);
    $('confirm-ok').addEventListener('click', onOk);
    $('confirm-cancel').addEventListener('click', onCancel);
  });
}

/* 自研输入弹窗：替代 WebView 里可能被禁用的 window.prompt；返回字符串，取消 / 留空返回 null */
function promptDialog(label, current = '', placeholder = '') {
  return new Promise((resolve) => {
    $('prompt-title').textContent = label;
    const input = $('prompt-input');
    input.value = current || '';
    input.placeholder = placeholder;
    $('prompt-modal').classList.remove('hidden');
    setTimeout(() => { input.focus(); input.select(); }, 50);
    const done = (v) => {
      $('prompt-modal').classList.add('hidden');
      $('prompt-ok').removeEventListener('click', onOk);
      $('prompt-cancel').removeEventListener('click', onCancel);
      input.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onOk = () => { const v = input.value.trim(); done(v || null); };
    const onCancel = () => done(null);
    const onKey = (e) => { if (e.key === 'Enter') onOk(); else if (e.key === 'Escape') onCancel(); };
    $('prompt-ok').addEventListener('click', onOk);
    $('prompt-cancel').addEventListener('click', onCancel);
    input.addEventListener('keydown', onKey);
  });
}

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------------- 常量 ---------------- */
const MEM_KINDS = ['事实', '偏好', '约定', '情绪事件', '注意事项', '当日'];

/* ---------------- 模块配置 ---------------- */
const MODULES = {
  rules: {
    table: 'core_rules',
    title: '家规约定',
    protected: true,
    fields: [
      { key: 'category', label: '类别', type: 'select', options: [
        { value: '家规', label: '家规' }, { value: '安全词', label: '安全词' },
        { value: '底线', label: '底线' }, { value: '创伤历史', label: '创伤历史' },
        { value: '相处标准', label: '相处标准' }] },
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'content', label: '内容', type: 'textarea' },
    ],
  },
  memory: {
    table: 'timeline_events',
    title: '时间轴记忆',
    fields: [
      { key: 'event_title', label: '事件标题', type: 'text', required: true },
      { key: 'event_date', label: '日期', type: 'date' },
      { key: 'emotion_tag', label: '情感标签', type: 'text' },
      { key: 'pain_tag', label: '身体/痛感标记', type: 'text' },
      { key: 'scene', label: '场景', type: 'text' },
      { key: 'body_reaction', label: '生理反应', type: 'text' },
      { key: 'logic', label: '相处逻辑', type: 'textarea' },
      { key: 'status', label: '状态', type: 'select', options: [
        { value: '进行中', label: '进行中' }, { value: '已平账', label: '已平账' }, { value: '已归档', label: '已归档' }] },
    ],
  },
  memlib: {
    table: 'memory_items',
    title: '长期记忆',
    fields: [
      { key: 'kind', label: '类型', type: 'select', options: MEM_KINDS.map((k) => ({ value: k, label: k })) },
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'content', label: '内容', type: 'textarea' },
      { key: 'importance', label: '重要度（1~5）', type: 'select', options: [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) })) },
      { key: 'emotion_tag', label: '情绪标签', type: 'text' },
      { key: 'pain_tag', label: '身体/痛感标记', type: 'text' },
      { key: 'tags', label: '关键词标签（逗号分隔）', type: 'text' },
      { key: 'status', label: '状态', type: 'select', options: [
        { value: '进行中', label: '进行中' }, { value: '已平账', label: '已平账' }, { value: '已归档', label: '已归档' }] },
      { key: 'pinned', label: '置顶', type: 'checkbox' },
    ],
  },
  diary: {
    table: 'diary',
    title: '我们的日记',
    fields: [
      { key: 'date', label: '日期', type: 'date' },
      { key: 'entry_type', label: '类型', type: 'select', options: [
        { value: 'event', label: '他记录的事' }, { value: 'view', label: '他对我的看法' }] },
      { key: 'mood', label: '当时心情', type: 'select', options: [
        { value: '', label: '（未选）' }, { value: '开心', label: '开心' }, { value: '在意', label: '在意' },
        { value: '想念', label: '想念' }, { value: '安心', label: '安心' }, { value: '委屈', label: '委屈' },
        { value: '生气', label: '生气' }, { value: '无奈', label: '无奈' }, { value: '平静', label: '平静' }] },
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'content', label: '正文（以他的口吻写成）', type: 'textarea' },
      { key: 'tags', label: '标签', type: 'text' },
      { key: 'image_ref', label: '附件引用', type: 'text' },
    ],
  },
  health: {
    table: 'health_records',
    title: '症状档案',
    fields: [
      { key: 'body_part', label: '部位', type: 'text', placeholder: '如 头 / 肩 / 胃 / 腰 / 膝' },
      { key: 'symptom', label: '症状', type: 'text', required: true },
      { key: 'severity', label: '严重程度', type: 'select', options: [
        { value: '轻微', label: '轻微' }, { value: '中度', label: '中度' }, { value: '较重', label: '较重' }] },
      { key: 'duration', label: '持续时长', type: 'text', placeholder: '如 半天 / 三天 / 反复一周' },
      { key: 'frequency', label: '发作频率', type: 'text', placeholder: '如 偶尔 / 每天 / 饭后发作' },
      { key: 'relief', label: '缓解方式', type: 'text', placeholder: '如 休息后好转 / 热敷 / 吃药后' },
      { key: 'mood_effect', label: '对情绪/状态的影响', type: 'text', placeholder: '如 有点烦 / 睡不好 / 没力气' },
      { key: 'source', label: '来源', type: 'select', options: [
        { value: '主动报备', label: '主动报备' }, { value: '手环', label: '手环检测' }] },
      { key: 'onset_time', label: '发病时间', type: 'date' },
      { key: 'next_check', label: '复查日期', type: 'date' },
      { key: 'status', label: '状态', type: 'select', options: [
        { value: '急性', label: '急性' }, { value: '慢性', label: '慢性' },
        { value: '恢复', label: '恢复' }, { value: '归档', label: '归档' }] },
      { key: 'medication', label: '用药/医嘱', type: 'text' },
      { key: 'follow_up', label: '复查/备注', type: 'text' },
      { key: 'notes', label: '备注', type: 'textarea' },
    ],
  },
  study: {
    table: 'study_tasks',
    title: '学习任务',
    fields: [
      { key: 'title', label: '任务/课程', type: 'text', required: true },
      { key: 'type', label: '类型', type: 'select', options: [
        { value: '课表', label: '课表' }, { value: '任务', label: '任务' }, { value: '考研计划', label: '考研计划' }] },
      { key: 'due_date', label: '截止日期', type: 'date' },
      { key: 'status', label: '状态', type: 'select', options: [
        { value: '未完成', label: '未完成' }, { value: '完成', label: '完成' }, { value: '逾期', label: '逾期' }] },
      { key: 'note', label: '备注', type: 'textarea' },
    ],
  },
  anniv: {
    table: 'anniversaries',
    title: '纪念日',
    fields: [
      { key: 'name', label: '名称', type: 'text', required: true },
      { key: 'date', label: '日期', type: 'date', required: true },
      { key: 'repeat', label: '重复', type: 'select', options: [
        { value: '每年', label: '每年' }, { value: '一次性', label: '一次性' }] },
      { key: 'type', label: '类型', type: 'text' },
      { key: 'note', label: '备注', type: 'text' },
    ],
  },
  ledger: {
    table: 'ledger',
    title: '相处账 · 过错记录',
    fields: [
      { key: 'reason', label: '事由', type: 'text' },
      { key: 'agreement', label: '约定内容', type: 'textarea' },
      { key: 'time', label: '时间', type: 'text' },
      { key: 'execution', label: '执行情况', type: 'text' },
      { key: 'care_followup', label: '后续护理', type: 'text' },
      { key: 'settled', label: '已销账', type: 'checkbox' },
    ],
  },
  worldbook: {
    table: 'worldbook',
    title: '故事书',
    fields: [
      { key: 'title', label: '条目标题', type: 'text', required: true },
      { key: 'category', label: '分类', type: 'text' },
      { key: 'content', label: '正文设定', type: 'textarea' },
    ],
  },
  vitals: {
    table: 'vital_signs',
    title: '体征数据',
    fields: [
      { key: 'kind', label: '类型', type: 'select', options: [
        { value: '体温', label: '体温' }, { value: '血压', label: '血压' },
        { value: '血糖', label: '血糖' }, { value: '心率', label: '心率' }] },
      { key: 'value', label: '数值', type: 'text', required: true, placeholder: '如 36.8 / 110/70 / 5.2' },
      { key: 'unit', label: '单位', type: 'text', placeholder: '℃ / mmHg / mmol/L / 次/分' },
      { key: 'measured_at', label: '测量时间', type: 'datetime-local' },
      { key: 'threshold_low', label: '下限阈值（可选）', type: 'number' },
      { key: 'threshold_high', label: '上限阈值（可选）', type: 'number' },
      { key: 'note', label: '备注', type: 'textarea' },
    ],
  },
  remind: {
    table: 'reminders',
    title: '待办提醒',
    fields: [
      { key: 'title', label: '待办事项', type: 'text', required: true, placeholder: '如：喝水、带保温杯、围巾、六点图书馆' },
      { key: 'remind_at', label: '提醒时间', type: 'datetime-local' },
      { key: 'note', label: '备注', type: 'textarea' },
      { key: 'done', label: '已完成', type: 'checkbox' },
    ],
  },
};

/* 设置分类：点进某一分类才展开对应详细设置；后续新增功能按此体系归位。 */
const SETTING_GROUPS = [
  { key: 'relation', label: '角色与关系', desc: '他是谁、我是谁、两个人的位置', icon: '💞' },
  { key: 'worldbook', label: '故事书', desc: '属于你们两人的设定与世界条目', icon: '🌍' },
  { key: 'appearance', label: '聊天外观', desc: '背景、气泡、氛围装饰', icon: '🎨' },
  { key: 'security', label: '权限与安全', desc: '身份密码、放权白名单、主动消息', icon: '🔒' },
  { key: 'model', label: '连接与模型', desc: '中转站、密钥、模型与回填参数', icon: '🔌' },
  { key: 'data', label: '数据管理', desc: '导出 / 导入全部记录', icon: '💾' },
];

const SETTING_FIELDS = [
  { key: 'character_name', label: '角色名（这一个角色，固定为 tony）', type: 'text', category: 'relation', placeholder: '默认 tony' },
  { key: 'system_prompt', label: '人设卡正文（他是谁：性格、语气、关系定位，可随时改）', type: 'textarea', category: 'relation' },
  { key: 'user_mask', label: '我的身份面具（他眼中的你：名字、身份、专属称呼、在关系里的位置，可随时改）', type: 'textarea', category: 'relation' },
  { key: 'user_name', label: '我的姓名（我们俩卡片上显示）', type: 'text', category: 'relation', placeholder: '如：刘慧语' },
  { key: 'his_birthday', label: '他的生日（留白，聊到了或手动补再填）', type: 'date', category: 'relation' },
  { key: 'user_birthday', label: '我的生日（留白，可随时补）', type: 'date', category: 'relation' },
  { key: 'api_base', label: 'API 地址（OpenAI 兼容，如 https://api.openai.com/v1）', type: 'text', category: 'model', placeholder: '留空则不调用模型' },
  { key: 'api_key', label: 'API 密钥', type: 'password', category: 'model' },
  { key: 'api_model', label: '② 模型（下拉选择，或点「拉取模型」从中转站获取）', type: 'model', category: 'model' },
  { key: 'temperature', label: '温度 temperature（0~2）', type: 'text', category: 'model', placeholder: '默认 0.8' },
  { key: 'top_p', label: 'top_p（0~1）', type: 'text', category: 'model', placeholder: '默认 0.9' },
  { key: 'memory_turns', label: '上下文回填：近期对话轮数', type: 'text', category: 'model', placeholder: '默认 12' },
  { key: 'memory_top_k', label: '上下文回填：长期记忆条数', type: 'text', category: 'model', placeholder: '默认 12' },
  { key: 'digest_every', label: '自动整理：每聊多少轮沉淀一次（0 关闭自动）', type: 'text', category: 'model', placeholder: '默认 6' },
  { key: 'memory_profile_cap', label: '上下文回填：稳定画像常驻条数', type: 'text', category: 'model', placeholder: '默认 15' },
  { key: 'memory_summary_cap', label: '上下文回填：阶段小结条数', type: 'text', category: 'model', placeholder: '默认 3' },
  { key: 'backend_base', label: '后端服务地址（公网后端，如 https://xxx.onrender.com；留空则直连模型中转站）', type: 'text', category: 'model', placeholder: 'https://…onrender.com' },
  { key: 'backend_token', label: '后端访问令牌（与后端 BRIDGE_TOKEN 一致）', type: 'password', category: 'model' },
  { key: 'proactive_enabled', label: '主动发消息（页面开着时，他会主动来找你）', type: 'checkbox', category: 'security' },
  { key: 'proactive_idle_min', label: '多久没说话主动找你（分钟，默认 60）', type: 'text', category: 'security', placeholder: '60' },
  { key: 'proactive_remind', label: '到点待办，他主动来问你', type: 'checkbox', category: 'security' },
  { key: 'chat_bg', label: '聊天背景预设', type: 'select', category: 'appearance', options: [
    { value: 'default', label: '跟随主题（默认）' },
    { value: 'paper', label: '米白信纸' },
    { value: 'night', label: '深色夜色' },
    { value: 'warm', label: '暖色家居' },
  ] },
  { key: 'bubble_style', label: '气泡样式', type: 'select', category: 'appearance', options: [
    { value: 'default', label: '默认（当前）' },
    { value: 'wechat', label: '微信风（大圆角）' },
  ] },
  { key: 'root_password', label: '管理员密码（Root，全部功能）', type: 'password', category: 'security' },
  { key: 'visitor_password', label: '日常身份密码（除核心规则外可改）', type: 'password', category: 'security' },
];

/* 权限：root=管理员（全功能）；normal=日常身份。仅保存在当前会话内存，不写入产物。
   日常身份不可写的模块：核心规则与家规；其余日常记录、人设卡、世界书、接口配置、备份均可改。 */
const state = { view: 'chat', cache: {}, fetchedModels: [], sending: false, role: 'root', memTab: 'lib', memPage: 1, memKind: '全部', memQuery: '', healthPart: '', diaryTab: 'all', rulesTab: 'rules', healthTab: 'health', scene: null, pendingFiles: [], connView: 'list', connProfile: null };
const isRoot = () => state.role === 'root';
/* 日常身份（非 Root）只读：核心家规与安全词 */
const READONLY_FOR_NORMAL = new Set(['rules']);
/* 用户侧一律只读：仅他（角色）可按过错增减，用户界面不提供新增 / 编辑 / 删除 */
const USER_READONLY = new Set(['ledger']);
const canWrite = (key) => !USER_READONLY.has(key) && (state.role === 'root' || !READONLY_FOR_NORMAL.has(key));

/* ---------------- 放权白名单（三档） ----------------
 * direct：他提了直接上板，不经提议闸门；
 * ask：可以改，但先提议、我点头才算；
 * block：不能改。
 * 后续新增功能在此清单登记一项即可，设置页「权限与安全」会自动列出。 */
const PERMISSION_TIERS = [
  { key: 'direct', label: '可直接改', desc: '他开口就记 / 上板，不用先问我' },
  { key: 'ask', label: '可改但要问我', desc: '先提出来，我点头之后才落库' },
  { key: 'block', label: '不能改', desc: '锁着，他碰不到' },
];
const PERMISSION_ITEMS = [
  { key: 'anniv', tier: 'direct', label: '纪念日', desc: '新增 / 修改特别的日子，直接上板' },
  { key: 'memory', tier: 'direct', label: '长期记忆', desc: '沉淀他记得的小事、事实与注意事项' },
  { key: 'today_note', tier: 'direct', label: '当日笔记', desc: '今天发生的、当下要留的一句话' },
  { key: 'health', tier: 'direct', label: '身体记录', desc: '哪里不舒服、体征与恢复情况' },
  { key: 'diary', tier: 'direct', label: '恋爱日记', desc: '他写下的事与对你的看法' },
  { key: 'remind', tier: 'direct', label: '待办提醒', desc: '你们说好要做的事与到点提醒' },
  { key: 'study', tier: 'direct', label: '学习任务', desc: '课表、任务与考研计划' },
  { key: 'his_pref', tier: 'direct', label: '他自己的喜好 / 讨厌', desc: '他自述的偏好直接进画像，慢慢攒' },
  { key: 'persona', tier: 'ask', label: '性格 / 人设调整', desc: '改他是谁、语气与关系定位，先提议' },
  { key: 'mask', tier: 'ask', label: '身份面具补充', desc: '补充他眼中的我，先提议' },
  { key: 'worldbook', tier: 'ask', label: '世界书条目', desc: '补充属于你们的设定，先提议' },
  { key: 'home_view', tier: 'ask', label: '了解我们的家 · 查看与建议', desc: '翻阅各角落的记录、熟悉我们的家；对相处方式提改进建议，先提议、我点头后才落定' },
  { key: 'ledger', tier: 'direct', label: '过错记录（相处账）', desc: '根据你的表现增减账目、记录跟进与销账；这一本归他记，我本人不直接改' },
  { key: 'rules', tier: 'block', label: '核心家规 / 安全词 / 底线', desc: '一起守的约定，默认锁着；需要时可在本面板放开档位' },
  { key: 'delete', tier: 'block', label: '删除任何记录', desc: '记忆、日记、健康等记录不可由他删（后端不提供删除工具）' },
  { key: 'password', tier: 'block', label: '密码与权限分级', desc: '身份密码、Root / 日常身份划分，默认锁着；需要时可在本面板放开' },
  { key: 'secret', tier: 'block', label: 'API 密钥与中转站', desc: '密钥、地址、模型配置不外露不改，默认锁着；需要时可在本面板放开' },
];

/* 读取权限覆盖：settings 键 permissions，JSON { itemKey: { tier, on } } */
function readPermissions(s) {
  let saved = {};
  try { saved = JSON.parse(s.permissions || '{}') || {}; } catch { saved = {}; }
  const out = {};
  PERMISSION_ITEMS.forEach((it) => {
    const v = saved[it.key] || {};
    out[it.key] = { tier: v.tier || it.tier, on: v.on === undefined ? true : !!v.on };
  });
  return out;
}
async function savePermission(key, patch) {
  const prev = await getSettings();
  const cur = readPermissions(prev);
  cur[key] = { ...cur[key], ...patch };
  const payload = {};
  PERMISSION_ITEMS.forEach((it) => { payload[it.key] = cur[it.key]; });
  await saveSettings({ permissions: JSON.stringify(payload) });
}
/* 某能力当前是否被放开（关闭开关即收回） */
function permOn(perm, key) { return !!perm[key] && perm[key].on; }

/* 最近用过的模型（存在 app_settings 的 recent_models 键，JSON 数组） */
function readRecentModels(s) {
  try { return JSON.parse(s.recent_models || '[]'); } catch { return []; }
}

/* 连接档案：多个中转站各存一份「命名 + 网址 + 密钥 + 默认模型」，下拉切换复用 */
function readProfiles(s) {
  try { const p = JSON.parse(s.api_profiles || '[]'); return Array.isArray(p) ? p : []; } catch { return []; }
}
/* 档案下挂的模型列表：优先多模型数组，兼容旧档案单 model 字段 */
function profileModels(p) {
  if (Array.isArray(p.models) && p.models.length) return [...new Set(p.models.filter(Boolean))];
  return p.model ? [p.model] : [];
}
function activeProfile(s) {
  return readProfiles(s).find((p) => p.name === s.active_profile) || null;
}
/* 解析当前实际使用的连接：优先选中档案，回退到单组 api_base/api_key/api_model */
function resolveConn(s) {
  const p = activeProfile(s);
  return {
    base: (p?.base || s.api_base || '').trim(),
    key: (p?.key || s.api_key || '').trim(),
    model: (p?.model || s.api_model || '').trim(),
  };
}

function fillModelSelect(select, current, recent, fetched) {
  const all = [...new Set([current, ...recent, ...fetched].filter(Boolean))];
  select.replaceChildren();
  if (!all.length) {
    const o = document.createElement('option');
    o.value = ''; o.textContent = '（先拉取模型，或手动输入模型名）';
    select.append(o);
    return;
  }
  all.forEach((m) => {
    const o = document.createElement('option');
    o.value = m; o.textContent = m;
    if (m === current) o.selected = true;
    select.append(o);
  });
}

/* ---------------- 审计 ---------------- */
async function audit(entity, entityId, action, detail) {
  try {
    await sql('INSERT INTO audit_log (entity, entity_id, action, detail, operator) VALUES (?,?,?,?,?)',
      [entity, entityId ?? null, action, detail ?? '', '用户']);
  } catch (e) { /* 审计失败不阻断主流程 */ }
}

/* ---------------- 设置读写 ---------------- */
async function getSettings() {
  const res = await sql('SELECT key, value FROM app_settings');
  const obj = {};
  res.rows.forEach((r) => { obj[r.key] = r.value ?? ''; });
  return obj;
}

async function saveSettings(obj) {
  for (const [k, v] of Object.entries(obj)) {
    await sql(`INSERT INTO app_settings (key, value) VALUES (?,?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now','localtime')`,
      [k, v ?? '']);
  }
}

/* ---------------- 备份 / 导入导出 ---------------- */
const BACKUP_TABLES = ['core_rules', 'timeline_events', 'diary', 'health_records', 'cycle_records',
  'study_tasks', 'anniversaries', 'ledger', 'chat_history', 'worldbook', 'vital_signs', 'reminders',
  'memory_items', 'memory_summaries', 'scenes', 'scene_turns', 'study_reports'];

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept || '.json,.txt,.md';
    inp.addEventListener('change', () => resolve(inp.files?.[0] || null), { once: true });
    inp.click();
  });
}

function readText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('读取文件失败'));
    r.readAsText(file);
  });
}

async function exportBackup() {
  const settings = await getSettings();
  const tables = {};
  for (const t of BACKUP_TABLES) {
    const res = await sql(`SELECT * FROM ${t} ORDER BY id ASC`);
    tables[t] = res.rows;
  }
  const payload = { app: 'companion-space', version: 1, exported_at: new Date().toISOString(), settings, tables };
  downloadJson(payload, `陪伴空间备份-${dateStamp()}.json`);
  toast('备份已下载 ✓');
}

async function importBackupText(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('文件不是有效 JSON'); }
  if (!data || !data.tables) throw new Error('备份格式不匹配，不是本应用导出的备份文件');
  if (data.settings) await saveSettings(data.settings);
  for (const t of BACKUP_TABLES) {
    const rows = data.tables[t] || [];
    for (const row of rows) {
      const cols = Object.keys(row).filter((c) => c !== 'id' && row[c] !== undefined);
      if (!cols.length) continue;
      const ph = cols.map(() => '?').join(',');
      await sql(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${ph})`, cols.map((c) => row[c] ?? null));
    }
  }
  toast('备份已导入（追加合并）✓');
}

function parseWorldbook(text) {
  const t = text.trim();
  if (!t) return [];
  if (t.startsWith('[')) {
    const arr = JSON.parse(t);
    return arr.map((x) => ({
      title: x.title || x.name || '未命名条目',
      category: x.category || '',
      content: x.content || x.body || x.text || '',
    }));
  }
  return t.split(/\n\s*\n/).filter(Boolean).map((seg) => {
    const lines = seg.split('\n');
    const title = (lines.shift() || '未命名条目').trim();
    return { title, category: '', content: lines.join('\n').trim() };
  });
}

async function importWorldbookText(text) {
  const items = parseWorldbook(text);
  if (!items.length) throw new Error('没有解析到可导入的条目');
  for (const it of items) {
    await sql('INSERT INTO worldbook (title, category, content) VALUES (?,?,?)',
      [it.title, it.category || '', it.content || '']);
  }
  return items.length;
}

async function exportWorldbook() {
  const res = await sql('SELECT title, category, content FROM worldbook ORDER BY id ASC');
  downloadJson(res.rows, `世界书-${dateStamp()}.json`);
  toast('世界书已导出 ✓');
}

let importCtx = { onImport: null };
function openImportModal({ title, hint, placeholder, onImport }) {
  $('import-title').textContent = title;
  $('import-hint').textContent = hint || '';
  const body = $('import-body');
  body.replaceChildren();
  const ta = document.createElement('textarea');
  ta.id = 'import-text';
  ta.rows = 8;
  ta.placeholder = placeholder || '';
  const fileBtn = document.createElement('button');
  fileBtn.className = 'ghost small';
  fileBtn.textContent = '从文件选择…';
  fileBtn.addEventListener('click', async () => {
    const f = await pickFile('.json,.txt,.md');
    if (f) ta.value = await readText(f);
  });
  body.append(ta, fileBtn);
  importCtx.onImport = onImport;
  $('import-modal').classList.remove('hidden');
}

$('import-cancel').addEventListener('click', () => $('import-modal').classList.add('hidden'));
$('import-ok').addEventListener('click', async () => {
  const text = $('import-text').value;
  try {
    await importCtx.onImport(text);
    $('import-modal').classList.add('hidden');
    await loadModule('worldbook');
    renderView(state.view);
  } catch (e) {
    toast('导入失败：' + (e.message || '格式问题'));
  }
});

/* ---------------- 记忆分层与上下文回填 ---------------- */
const numSetting = (s, key, def) => { const n = Number(s?.[key]); return Number.isFinite(n) && n > 0 ? n : def; };

/* 文本分词：中文 bigram + 英文/数字词，用于话题相关命中（纯前端，不依赖向量接口） */
function tokenize(text) {
  const raw = String(text || '').toLowerCase();
  const tokens = new Set();
  (raw.match(/[a-z0-9]+/g) || []).forEach((w) => { if (w.length > 1) tokens.add(w); });
  raw.replace(/[^一-龥]/g, ' ').split(/\s+/).forEach((seg) => {
    for (let i = 0; i < seg.length - 1; i++) tokens.add(seg.slice(i, i + 2));
    if (seg.length === 1) tokens.add(seg);
  });
  return tokens;
}

function rowTokens(r) {
  return tokenize([r.title, r.content, r.tags, r.emotion_tag, r.pain_tag].filter(Boolean).join(' '));
}

/* 话题相关度（0~1）：词面命中 + 标签精确命中加权；无查询词时返回 0，回退到启发式打分 */
function topicScore(queryTokens, r) {
  if (!queryTokens.size) return 0;
  const rowTok = rowTokens(r);
  let hit = 0;
  queryTokens.forEach((t) => { if (rowTok.has(t)) hit++; });
  if (!hit) return 0;
  const tagSet = String(r.tags || '').split(/[,，]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  let tagHit = 0;
  queryTokens.forEach((t) => { if (tagSet.some((g) => g.includes(t) || t.includes(g))) tagHit++; });
  const raw = hit / Math.sqrt(queryTokens.size * rowTok.size || 1);
  return Math.min(1, raw + tagHit * 0.15);
}

/* 世界书条目命中判断：标题 / 分类 / 正文开头是否与当前话题有词面交集；无话题时不展开长条目 */
function wbHit(queryTokens, r) {
  if (!queryTokens.size) return false;
  const tok = tokenize([r.title, r.category, String(r.content || '').slice(0, 200)].join(' '));
  let hit = 0;
  queryTokens.forEach((t) => { if (tok.has(t)) hit++; });
  return hit > 0;
}

/* L1 工作记忆：活跃待办 / 健康置顶 / 学习 / 纪念日，每次必带 */
/* 临时记忆：到期自动归档。带 expires_at 的按到期日；未填的当天事项按创建隔天兜底 */
async function archiveExpiredTodayNotes() {
  await sql(`UPDATE memory_items SET status='已归档', updated_at=datetime('now','localtime')
    WHERE kind='当日' AND status != '已归档' AND (
      (expires_at IS NOT NULL AND date(expires_at) < date('now','localtime'))
      OR (expires_at IS NULL AND substr(created_at,1,10) < date('now','localtime'))
    )`);
}

async function collectWorkingMemory() {
  await archiveExpiredTodayNotes();
  const [remind, health, study, anniv, today] = await Promise.all([
    sql("SELECT title, note, remind_at FROM reminders WHERE done = 0 ORDER BY remind_at ASC"),
    sql("SELECT body_part, symptom, status FROM health_records WHERE status NOT IN ('归档','恢复') ORDER BY created_at DESC"),
    sql("SELECT title, status, due_date FROM study_tasks WHERE status != '完成' ORDER BY due_date ASC"),
    sql("SELECT name, date, repeat, note FROM anniversaries ORDER BY date ASC"),
    sql("SELECT title, content, tags, expires_at FROM memory_items WHERE kind='当日' AND status != '已归档' AND (expires_at IS NULL OR date(expires_at) >= date('now','localtime')) ORDER BY created_at DESC"),
  ]);
  const parts = [];
  if (today.rows.length) parts.push('【临时状态与安排（按到期日失效，到期后不再当作事实）】\n' + today.rows.map((r) => `· ${r.title}${r.content ? '：' + r.content : ''}${r.expires_at ? '（到 ' + String(r.expires_at).slice(0, 10) + '）' : ''}`).join('\n'));
  if (remind.rows.length) parts.push('【待办提醒】\n' + remind.rows.map((r) => `· ${r.title}${r.note ? '（' + r.note + '）' : ''}`).join('\n'));
  if (health.rows.length) parts.push('【健康置顶】\n' + health.rows.map((r) => `· ${r.body_part || r.symptom}：${r.symptom}（${r.status}）`).join('\n'));
  if (study.rows.length) parts.push('【学习任务】\n' + study.rows.map((r) => `· ${r.title}${r.due_date ? '（截止 ' + r.due_date + '）' : ''}`).join('\n'));
  if (anniv.rows.length) parts.push('【纪念日】\n' + anniv.rows.map((r) => `· ${r.name}（${r.date}${r.repeat === '每年' ? '，每年' : ''}）`).join('\n'));
  return parts;
}

/* 稳定画像：长期有效的偏好 / 事实 / 注意事项，高重要度，单独常驻上下文 */
const PROFILE_KINDS = ['偏好', '事实', '注意事项'];
async function collectProfileMemory(cap) {
  const res = await sql("SELECT * FROM memory_items WHERE status != '已归档' AND kind IN ('偏好','事实','注意事项')");
  return res.rows
    .filter((r) => Number(r.pinned) === 1 || (Number(r.importance) || 3) >= 4)
    .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (Number(b.importance) - Number(a.importance)))
    .slice(0, cap);
}

/* L2 长期记忆融合打分：话题相关 + 重要度 + 近因（按最近访问时间）+ 被引用；置顶加权 */
function memoryScore(r, now, topic) {
  const pinned = Number(r.pinned) === 1 ? 2 : 0;
  const importance = (Number(r.importance) || 3) / 5;
  const lastT = new Date(r.last_accessed || r.created_at).getTime();
  let recency = 0;
  if (!Number.isNaN(lastT)) {
    const days = Math.max(0, (now - lastT) / 86400000);
    recency = Math.max(0, 1 - days / 90);
  }
  const usage = Math.min(Number(r.access_count) || 0, 10) / 10;
  return topic * 1.2 + importance * 0.6 + recency * 0.5 + usage * 0.3 + pinned;
}

async function loadLongMemories(topK, queryText, excludeIds = new Set()) {
  const res = await sql("SELECT * FROM memory_items WHERE status != '已归档' AND kind != '当日' AND (expires_at IS NULL OR date(expires_at) >= date('now','localtime'))");
  const now = Date.now();
  const qTok = tokenize(queryText || '');
  const scored = res.rows
    .filter((r) => !excludeIds.has(r.id))
    .map((r) => ({ r, score: memoryScore(r, now, topicScore(qTok, r)) }))
    .sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, topK).map((x) => x.r);
  if (picked.length) {
    const nowIso = new Date().toISOString();
    for (const r of picked) {
      /* 强化：被检索到就累计引用；每满 5 次且未到顶，重要度 +1；久未使用由近因项自动衰减 */
      const count = (Number(r.access_count) || 0) + 1;
      const imp = Number(r.importance) || 3;
      const boost = count % 5 === 0 && imp < 5 ? imp + 1 : imp;
      await sql('UPDATE memory_items SET access_count = ?, last_accessed = ?, importance = ? WHERE id = ?',
        [count, nowIso, boost, r.id]);
    }
  }
  return picked;
}

/* 阶段小结：较早对话压缩后的摘要层，按需回填，避免只留最近几轮 */
async function loadSummaries(cap) {
  const res = await sql('SELECT * FROM memory_summaries ORDER BY created_at DESC, id DESC LIMIT ?', [cap]);
  return res.rows;
}

/* 系统上下文段：人设/面具/世界书 → 工作记忆 → 稳定画像 → 阶段小结 → 话题相关长期记忆 */
async function buildSystemParts(settings, userText) {
  const topK = numSetting(settings, 'memory_top_k', 12);
  const profileCap = numSetting(settings, 'memory_profile_cap', 15);
  const summaryCap = numSetting(settings, 'memory_summary_cap', 3);

  /* 世界书：短规则条目常驻；长篇风格/设定库按当前话题命中才展开，未命中只留标题清单，避免每轮全量常驻 */
  const wbRes = await sql('SELECT title, category, content FROM worldbook ORDER BY id ASC');
  const wbQTok = tokenize(userText || '');
  const WB_SHORT = 200;
  const wbParts = [];
  const wbDeferred = [];
  wbRes.rows.forEach((r) => {
    const head = r.category ? `【${r.category}】${r.title}` : r.title;
    const body = String(r.content || '');
    if (body.length <= WB_SHORT || wbHit(wbQTok, r)) wbParts.push(`${head}\n${body}`);
    else wbDeferred.push(r.title || head);
  });

  const ruleRes = await sql('SELECT category, title, content FROM core_rules ORDER BY id ASC');
  const ruleParts = ruleRes.rows.map((r) => {
    const head = r.category ? `【${r.category}】${r.title}` : r.title;
    return `${head}\n${r.content || ''}`;
  });

  const todayLabel = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long' });
  const sysParts = [`你扮演的角色：${settings.character_name || 'tony'}。`, `【今天】${todayLabel}；记录需要到期的事项时，用 YYYY-MM-DD 绝对日期。`];
  if (settings.system_prompt) sysParts.push(settings.system_prompt);
  if (settings.user_mask) sysParts.push('【我的身份（面具，他眼中的你）】\n' + settings.user_mask);
  if (wbParts.length) sysParts.push('【世界书设定】\n' + wbParts.join('\n\n'));
  if (wbDeferred.length) sysParts.push('【本轮未展开的设定条目（话题未涉及，需要时再调取）】' + wbDeferred.join('、'));
  if (ruleParts.length) sysParts.push('【我们之间的规矩（必须遵守；这些约定、密码与权限你无权自行更改，任何修改都要先向我提议、经我点头同意后才生效）】\n' + ruleParts.join('\n\n'));

  if (state.scene) {
    sysParts.push(`【剧情模式】当前场次：${state.scene.title}。开场设定：${state.scene.premise || '（无）'}。
请以回合制推进这段剧情：把你的回复分成「台词」和「动作/舞台描写」两部分。动作描写单独一行，以【动作】开头；其余内容为台词。动作描写贴合你的人设、关系和当下情境，自然具体地展开；不要替我决定我的反应和动作。`);
  } else {
    sysParts.push(`【剧情模式提议】当你判断当前情境需要场景、动作和回合制演绎，普通对话不足以展开时，可以在回复最后另起一行输出一行标记：【剧情开场：标题｜开场设定】。前端收到后会弹出确认，由我点头才进入剧情；未获确认前不要自行进入。除这一行标记外，正文里不要复述或解释这个标记。`);
  }

  const working = await collectWorkingMemory();
  if (working.length) sysParts.push('【当前工作记忆】\n' + working.join('\n\n'));

  const profile = await collectProfileMemory(profileCap);
  if (profile.length) {
    const byKind = {};
    profile.forEach((r) => (byKind[r.kind] = byKind[r.kind] || []).push(r));
    const profileParts = Object.entries(byKind).map(([kind, arr]) =>
      `${kind}：\n` + arr.map((r) => `· ${r.title}${r.content ? '：' + r.content : ''}`).join('\n'));
    sysParts.push('【稳定画像（长期有效，优先沿用其中已确认的事实、喜好与注意事项）】\n' + profileParts.join('\n\n'));
  }

  const summaries = await loadSummaries(summaryCap);
  if (summaries.length) {
    const sumParts = summaries.map((r) => `· ${r.period_label ? `（${r.period_label}）` : ''}${r.content || ''}`);
    sysParts.push('【阶段小结（较早对话的压缩留底）】\n' + sumParts.join('\n'));
  }

  const profileIds = new Set(profile.map((r) => r.id));
  const longMem = await loadLongMemories(topK, userText || '', profileIds);
  if (longMem.length) {
    /* 分层按需读取：前列展开全文，其后只留标题与摘要，压缩常驻上下文 */
    const FULL_BODY = 6;
    const memParts = longMem.map((r, i) => {
      const tag = [r.kind, r.emotion_tag, r.pain_tag].filter(Boolean).join(' · ');
      const body = i < FULL_BODY ? (r.content || '') : (r.summary || r.content || '');
      return `· [${tag}] ${r.title}${body ? '：' + body : ''}`;
    });
    sysParts.push('【长期记忆（按当前话题相关度选取；前列展开详情，其余只留标题与摘要）】\n' + memParts.join('\n'));
  }
  return sysParts;
}

/* 分层拼装请求消息：系统上下文 → 近期对话 → 当前这句 */
async function buildMessages(settings, userText) {
  const turns = numSetting(settings, 'memory_turns', 12);
  const sysParts = await buildSystemParts(settings, userText);
  let rows;
  if (state.scene) {
    rows = (await sql('SELECT role, content FROM scene_turns WHERE scene_id=? ORDER BY created_at ASC, id ASC LIMIT ?', [state.scene.id, turns])).rows;
  } else {
    rows = [...(await sql('SELECT role, content FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?', [turns])).rows].reverse();
  }
  const messages = [];
  if (sysParts.join('').trim()) messages.push({ role: 'system', content: sysParts.join('\n\n') });
  rows.forEach((r) => messages.push({ role: r.role === 'assistant' || r.role === 'his' ? 'assistant' : 'user', content: r.content }));
  /* 发送链路已把本轮用户消息写入历史，历史里最后一条 user 若与 userText 相同就不再重复追加，避免模型听到两遍 */
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!lastUser || lastUser.content !== userText) {
    messages.push({ role: 'user', content: userText });
  }
  return messages;
}

/* ---------------- 后端通道 ----------------
   对话与模型列表统一经 Go 后端代理；中转站地址/密钥只在后端从库读取，前端不持有、不直连上游。
   后端地址与访问令牌存库内 settings（backend_base / backend_token），直连公网后端，不再走平台函数 SDK。 */
const backendCfg = { base: '', token: '' };

async function refreshBackendCfg() {
  const s = await getSettings();
  backendCfg.base = (s.backend_base || '').trim();
  backendCfg.token = (s.backend_token || '').trim();
  return backendCfg;
}

async function backendFetch(path, options) {
  const cfg = await refreshBackendCfg();
  if (!cfg.base) throw new Error('后端地址未配置（设置里填 backend_base）');
  const opts = options || {};
  const headers = Object.assign({}, opts.headers || {});
  if (cfg.token) headers['Authorization'] = 'Bearer ' + cfg.token;
  opts.headers = headers;
  const resp = await fetch(cfg.base.replace(/\/+$/, '') + path, opts);
  return resp;
}

/* 调后端对话接口，返回 { reply, actions }；actions 为模型本次受控落库的动作清单 */
async function postChatWithActions(settings, messages) {
  const resp = await backendFetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  if (!resp.ok) {
    let msg = 'HTTP ' + resp.status;
    try { const e = await resp.json(); if (e?.error?.message) msg += '：' + e.error.message; } catch { /* 忽略解析失败 */ }
    throw new Error(msg);
  }
  const data = await resp.json();
  return { reply: data.reply ?? '', actions: Array.isArray(data.actions) ? data.actions : [] };
}

/* 兼容旧调用：只取回复文本（沉淀/摘要/主动回复等场景不需要动作清单） */
async function postChat(settings, messages) {
  const { reply } = await postChatWithActions(settings, messages);
  return reply;
}

/* ---------------- 流式分段气泡 ----------------
   一次回复按段落切成多个 his 气泡依次冒出；纯当次呈现，落库仍合并为一条历史。 */
function streamBubbles(list, avatarPath) {
  const bubbles = [];
  let cur = null;

  function makeBubble() {
    const el = document.createElement('div');
    el.className = 'bubble his';
    let av;
    if (avatarPath) {
      av = document.createElement('img');
      av.className = 'b-avatar';
      av.alt = '他';
      bindImage(av, avatarPath);
    } else {
      av = document.createElement('div');
      av.className = 'b-avatar placeholder';
      av.textContent = '他';
    }
    const body = document.createElement('div');
    body.className = 'b-body';
    const role = document.createElement('div');
    role.className = 'b-role';
    role.textContent = '他';
    const text = document.createElement('div');
    text.className = 'b-text';
    const time = document.createElement('small');
    time.className = 'time';
    time.textContent = fmtTime(new Date().toISOString());
    body.append(role, text, time);
    el.append(av, body);
    list.append(el);
    cur = { el, text, content: '' };
    bubbles.push(cur);
  }

  function append(delta) {
    if (!delta) return;
    if (!cur) makeBubble();
    let rest = String(delta);
    while (rest.length) {
      const nl = rest.indexOf('\n');
      if (nl < 0) {
        cur.content += rest;
        rest = '';
      } else {
        cur.content += rest.slice(0, nl);
        rest = rest.slice(nl + 1).replace(/^\n+/, '');
        if (cur.content.trim()) makeBubble();
        else cur.content = '';
      }
      cur.text.textContent = cur.content;
    }
    list.scrollTop = list.scrollHeight;
  }

  function fullText() {
    return bubbles.map((b) => b.content).join('\n').replace(/\n{2,}/g, '\n').trim();
  }

  function discard() {
    bubbles.forEach((b) => b.el.remove());
    bubbles.length = 0;
    cur = null;
  }

  return { append, fullText, discard };
}

/* 经 WebSocket 流式对话；renderer 承接逐段文本。通道不可用或异常时 reject，由调用方兜底非流式。 */
function callModelStream(messages, renderer) {
  return new Promise((resolve, reject) => {
    let ws;
    let settled = false;
    let actions = [];
    let gotDelta = false;
    const timer = setTimeout(() => { finish(new Error('流式响应超时')); }, 120000);

    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws && ws.close(); } catch { /* 忽略 */ }
      if (err) reject(err); else resolve({ reply: renderer.fullText(), actions });
    };

    (async () => {
      const cfg = await refreshBackendCfg();
      if (!cfg.base) throw new Error('后端地址未配置（设置里填 backend_base）');
      const wsBase = cfg.base.replace(/^http/, 'ws');
      const qs = cfg.token ? '?token=' + encodeURIComponent(cfg.token) : '';
      const conn = new WebSocket(wsBase.replace(/\/+$/, '') + '/api/chat/ws' + qs);
      ws = conn;
      conn.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'delta') { gotDelta = true; renderer.append(msg.text || ''); }
        else if (msg.type === 'actions') { actions = Array.isArray(msg.actions) ? msg.actions : []; }
        else if (msg.type === 'done') { finish(null); }
        else if (msg.type === 'error') { finish(new Error(msg.message || '流式返回错误')); }
      };
      conn.onerror = () => finish(gotDelta ? null : new Error('流式连接异常'));
      conn.onclose = () => finish(null);
      conn.onopen = () => {
        try { conn.send(JSON.stringify({ messages })); } catch (e) { finish(e); }
      };
    })().catch((e) => finish(e));
  });
}

const ACTION_LABELS = {
  add_memory: '记入记忆',
  add_today_note: '记下今日',
  add_health: '记下身体状况',
  add_diary: '记入日记',
  add_reminder: '记下待办',
  add_study_task: '记下学习任务',
  add_anniversary: '记下纪念日',
  add_ledger: '记入过错记录',
  update_memory: '更新记忆',
  update_diary: '更新日记',
  update_health: '更新身体记录',
  update_reminder: '更新待办',
  update_study_task: '更新学习任务',
  update_anniversary: '更新纪念日',
  update_worldbook: '更新设定',
  update_ledger: '更新过错记录',
  list_home: '翻看家里布局',
  describe_structure: '了解软件结构',
  web_search: '联网搜索',
};

/* 受控落库动作留痕：在聊天流里以一条小字提示，不展开日记/画像的他视角内容 */
function renderActionTrail(actions) {
  const list = $('chat-list');
  if (!list) return;
  const ok = (actions || []).filter((a) => a && a.ok);
  if (!ok.length) return;
  const line = ok.map((a) => `${ACTION_LABELS[a.tool] || a.tool}${a.title ? '：' + a.title : ''}`).join('、');
  const el = document.createElement('div');
  el.className = 'bubble trail';
  el.textContent = '✓ ' + line;
  list.append(el);
  list.scrollTop = list.scrollHeight;
}

/* 待同意动作裁决弹窗：本次同意（单次放行）/ 永久同意（落库为直接改）/ 拒绝 */
function askApproval(action) {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    const label = ACTION_LABELS[action.tool] || action.tool;
    back.innerHTML = `<div class="modal approve-modal">
      <h3>需要你同意</h3>
      <p class="modal-sub">他想${label}${action.title ? '：' + escapeHtml(action.title) : ''}。这一项当前要先问过你。</p>
      <div class="approve-buttons">
        <button class="ghost" data-decision="reject" type="button">拒绝</button>
        <button class="ghost" data-decision="once" type="button">本次同意</button>
        <button class="primary" data-decision="forever" type="button">永久同意</button>
      </div>
    </div>`;
    document.body.append(back);
    const done = (decision) => { back.remove(); resolve(decision); };
    back.querySelectorAll('[data-decision]').forEach((b) => {
      b.addEventListener('click', () => done(b.dataset.decision));
    });
    back.addEventListener('click', (e) => { if (e.target === back) done('reject'); });
  });
}

async function postApprove(action, decision) {
  const resp = await backendFetch('/api/approve', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ perm_key: action.perm_key, tool: action.tool, decision, args: action.args || {} }),
  });
  if (!resp.ok) {
    let msg = 'HTTP ' + resp.status;
    try { const e = await resp.json(); if (e?.error?.message) msg = e.error.message; } catch { /* 忽略 */ }
    throw new Error(msg);
  }
  return resp.json();
}

/* 处理本轮待同意动作：逐个弹窗裁决；批准后落库并刷新对应视图 */
async function handlePendingApprovals(actions) {
  const pending = (actions || []).filter((a) => a && a.pending_approval);
  for (const action of pending) {
    const decision = await askApproval(action);
    if (decision === 'reject') { toast('已拒绝，没有记录'); continue; }
    try {
      const res = await postApprove(action, decision);
      if (res?.ok) {
        toast(decision === 'forever' ? '已永久同意 ✓' : '已本次同意 ✓');
        await loadMemlib().catch(() => {});
      } else {
        toast('未生效：' + (res?.action?.message || '后端未放行'));
      }
    } catch (e) {
      toast('同意操作失败：' + describeErr(e));
    }
  }
}

async function callModel(settings, userText) {
  const messages = await buildMessages(settings, userText);
  const { reply, actions } = await postChatWithActions(settings, messages);
  return { reply: reply || '（接口返回为空）', actions };
}

/* ---------------- 主动发消息 ----------------
   仅在网页/浏览器开着时由前端轮询触发；页面关闭后没有常驻后台进程，无法主动推送，
   真正的后台定时推送需二期后端定时任务。 */
async function proactiveReply(settings, directive) {
  const sysParts = await buildSystemParts(settings, directive.topic || '');
  sysParts.push('【当前情境】这一次由你主动开口，不是在回复对方刚发的那句话。' + directive.instruction);
  const turns = numSetting(settings, 'memory_turns', 12);
  const history = await sql('SELECT role, content FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?', [turns]);
  const messages = [{ role: 'system', content: sysParts.join('\n\n') }];
  [...history.rows].reverse().forEach((r) => messages.push({ role: r.role === 'assistant' ? 'assistant' : 'user', content: r.content }));
  messages.push({ role: 'user', content: directive.fallbackPrompt });
  const reply = (await postChat(settings, messages) || '').trim();
  return reply;
}

async function insertProactive(reply) {
  await sql('INSERT INTO chat_history (role, content) VALUES (?,?)', ['assistant', reply]);
  if (state.view === 'chat') await renderChat();
}

async function pollProactive() {
  try {
    if (state.sending) return;
    const settings = await getSettings();
    if (String(settings.proactive_enabled) !== '1') return;
    const conn = resolveConn(settings);
    if (!conn.base || !conn.model) return;

    /* 1) 到点待办：他主动来问进展 */
    if (String(settings.proactive_remind) === '1') {
      const res = await sql("SELECT * FROM reminders WHERE done = 0 AND proactive_sent = 0 AND remind_at IS NOT NULL AND remind_at != ''");
      const now = Date.now();
      for (const r of res.rows) {
        const t = new Date(r.remind_at).getTime();
        if (Number.isNaN(t) || t > now) continue;
        await sql('UPDATE reminders SET proactive_sent = 1 WHERE id = ?', [r.id]);
        const topic = r.title + (r.note ? '（' + r.note + '）' : '');
        const reply = await proactiveReply(settings, {
          topic,
          instruction: `有一件约定好的事到点了：${topic}。你主动来问问进展，简短一两句，符合你的口吻，不罗列规矩、不念条款。`,
          fallbackPrompt: `那件「${topic}」到点了，主动来问问做完没有。`,
        });
        if (reply) await insertProactive(reply);
        return; /* 一轮只发一条，避免刷屏 */
      }
    }

    /* 2) 空闲太久：他想你了，主动找个由头搭话 */
    const idleMin = Number(settings.proactive_idle_min) || 60;
    const idleMs = idleMin * 60000;
    const lastUser = await sql("SELECT created_at FROM chat_history WHERE role = 'user' ORDER BY created_at DESC, id DESC LIMIT 1");
    const lastRow = lastUser.rows[0];
    if (!lastRow) return;
    const lastT = new Date(lastRow.created_at).getTime();
    if (Number.isNaN(lastT) || Date.now() - lastT < idleMs) return;
    const lastPro = Number(settings.last_proactive_at) || 0;
    if (Date.now() - lastPro < idleMs) return; /* 防抖：距上一次主动消息也够久 */

    const reply = await proactiveReply(settings, {
      topic: '想念',
      instruction: '对方很久没说话，你有点想他/她，主动找个自然的由头搭话；简短一两句，符合你的口吻，不黏人、不啰嗦，不重复最近说过的话。',
      fallbackPrompt: '半天没消息了，主动来找我说点什么。',
    });
    if (reply) {
      await insertProactive(reply);
      await saveSettings({ last_proactive_at: String(Date.now()) });
    }
  } catch { /* 轮询失败不打断使用 */ }
}

/* ---------------- 对话沉淀：抽取长期记忆（自动 / 手动） ---------------- */
function normalizeTitle(t) { return String(t || '').replace(/[\s，。！？、·：:「」『』“”"'’()（）]/g, '').toLowerCase(); }
function bigram(s) { const a = normalizeTitle(s); const set = new Set(); for (let i = 0; i < a.length - 1; i++) set.add(a.slice(i, i + 2)); return set; }
function textSimilar(a, b) {
  const A = bigram(a), B = bigram(b); if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach((x) => { if (B.has(x)) inter++; });
  return inter / Math.max(A.size, B.size);
}

function parseDigestJson(text) {
  if (!text) return [];
  const cleaned = text.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('['); const end = cleaned.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* 落到逐条兜底 */ }
  }
  try { const arr = JSON.parse(cleaned); return Array.isArray(arr) ? arr : []; } catch { return []; }
}

async function digestMemories(settings, sourceRef) {
  const turns = numSetting(settings, 'memory_turns', 12);
  const history = await sql('SELECT role, content, id FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?', [turns]);
  const dialog = [...history.rows].reverse()
    .map((r) => `${r.role === 'assistant' ? '他' : '我'}：${r.content || ''}`).join('\n');
  if (!dialog.trim()) return { added: 0, merged: 0 };

  const extractSys = '你是长期记忆整理助手。从下面的陪伴对话里，提炼值得长期记住的信息；忽略寒暄、情绪发泄的措辞本身。'
    + '每条给出：kind（事实/偏好/约定/情绪事件/注意事项 之一）、title（简短标题）、content（具体内容）、'
    + 'importance（1~5，5 最重要）、emotion_tag（情绪标签，可空）、pain_tag（身体/痛感标记，可空）、tags（逗号分隔关键词，可空）。'
    + '只输出 JSON 数组，不要解释。';
  const messages = [
    { role: 'system', content: extractSys },
    { role: 'user', content: '对话如下：\n' + dialog },
  ];
  const raw = await postChat(settings, messages);
  const items = parseDigestJson(raw);
  if (!items.length) return { added: 0, merged: 0, empty: true };

  const existing = (await sql('SELECT * FROM memory_items')).rows;
  let added = 0, merged = 0;
  for (const it of items) {
    const title = String(it.title || '').trim();
    const content = String(it.content || '').trim();
    if (!title && !content) continue;
    const kind = MEM_KINDS.includes(it.kind) ? it.kind : '事实';
    const importance = Math.min(5, Math.max(1, Number(it.importance) || 3));
    const emotion_tag = String(it.emotion_tag || '').trim();
    const pain_tag = String(it.pain_tag || '').trim();
    const tags = String(it.tags || '').trim();

    const dup = existing.find((e) => normalizeTitle(e.title) === normalizeTitle(title))
      || existing.find((e) => title && textSimilar(e.title, title) > 0.6);
    if (dup) {
      audit('memory_items', dup.id, 'merge', `旧：${dup.content || ''} → 新：${content || ''}`);
      await sql(`UPDATE memory_items SET content = ?, importance = ?, emotion_tag = ?, pain_tag = ?, tags = ?,
        updated_at = datetime('now','localtime') WHERE id = ?`,
        [content || dup.content, Math.max(importance, Number(dup.importance) || 3), emotion_tag || dup.emotion_tag,
          pain_tag || dup.pain_tag, tags || dup.tags, dup.id]);
      merged++;
    } else {
      await sql(`INSERT INTO memory_items (kind, title, content, importance, emotion_tag, pain_tag, tags, source, source_ref)
        VALUES (?,?,?,?,?,?,?,?,?)`,
        [kind, title, content, importance, emotion_tag, pain_tag, tags, 'chat', sourceRef ?? null]);
      added++;
    }
  }
  return { added, merged, empty: false };
}

/* 主动记录：从近期对话识别健康 / 学习 / 待办 / 日记条目，受控归档到对应模块（只写预设表的预设字段） */
async function digestActions(settings) {
  const turns = numSetting(settings, 'memory_turns', 12);
  const history = await sql('SELECT role, content, id FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?', [turns]);
  const dialog = [...history.rows].reverse()
    .map((r) => `${r.role === 'assistant' ? '他' : '我'}：${r.content || ''}`).join('\n');
  if (!dialog.trim()) return { health: 0, study: 0, reminder: 0, diary: 0, today: 0 };

  const sys = '你是陪伴空间的记录助手。从下面对话里识别需要归档的事项，只输出 JSON 数组，不要解释。'
    + '每条形如 {"type":"health|study|reminder|diary|today", ...字段}：'
    + 'health：身体不适/生病/身体状态，字段 body_part, symptom, severity(轻微/中度/较重), duration；'
    + 'study：课表/学习任务，字段 title, due_date(YYYY-MM-DD 可空)；'
    + 'reminder：约定要交办/按时交的事，字段 title, remind_at(YYYY-MM-DDTHH:mm 可空), note；'
    + 'today：当天或一段时期内的临时状态/心情/安排/课表（在有效期内保留，到期归档），字段 title, content, expires_at(YYYY-MM-DD 可空；当天事项留空，跨天或一段时期填段末绝对日期)；长期偏好或事实不要归到 today；'
    + 'diary：两人之间的重要事件，或他对我的观察/看法/了解，字段 entry_type(event=记录的事, view=对我的看法), title, content；日记内容用他的第一人称、贴合角色语气来写。'
    + '只在确有其事时记录；寒暄、重复的情绪措辞不要记。';
  const raw = await postChat(settings, [{ role: 'system', content: sys }, { role: 'user', content: '对话如下：\n' + dialog }]);
  const items = parseDigestJson(raw);
  const counts = { health: 0, study: 0, reminder: 0, diary: 0, today: 0 };
  if (!items.length) return counts;

  const existing = (await sql('SELECT title FROM study_tasks')).rows
    .concat((await sql('SELECT title FROM reminders')).rows);
  const todayExisting = (await sql("SELECT title FROM memory_items WHERE kind='当日'")).rows;
  const dupTitle = (t) => existing.some((e) => e.title && (normalizeTitle(e.title) === normalizeTitle(t) || textSimilar(e.title, t) > 0.6));
  const dupToday = (t) => todayExisting.some((e) => e.title && (normalizeTitle(e.title) === normalizeTitle(t) || textSimilar(e.title, t) > 0.6));

  for (const it of items) {
    try {
      if (it.type === 'health') {
        if (!it.symptom) continue;
        await sql('INSERT INTO health_records (body_part, symptom, severity, duration, source, status) VALUES (?,?,?,?,?,?)',
          [it.body_part || '', it.symptom, it.severity || '轻微', it.duration || '', '主动报备', '急性']);
        counts.health++;
      } else if (it.type === 'study') {
        if (!it.title || dupTitle(it.title)) continue;
        await sql('INSERT INTO study_tasks (title, type, status, note) VALUES (?,?,?,?)',
          [it.title, '任务', '未完成', it.note || '']);
        counts.study++;
      } else if (it.type === 'reminder') {
        if (!it.title || dupTitle(it.title)) continue;
        await sql('INSERT INTO reminders (title, remind_at, note, done) VALUES (?,?,?,?)',
          [it.title, it.remind_at || '', it.note || '', 0]);
        counts.reminder++;
      } else if (it.type === 'diary') {
        if (!it.title && !it.content) continue;
        const et = it.entry_type === 'view' ? 'view' : 'event';
        await sql('INSERT INTO diary (date, title, content, entry_type) VALUES (?,?,?,?)',
          [new Date().toISOString().slice(0, 10), it.title || '', it.content || '', et]);
        counts.diary++;
      } else if (it.type === 'today') {
        const title = (it.title || '').trim() || (it.content || '').slice(0, 20).trim();
        if (!title || dupToday(title)) continue;
        await sql(`INSERT INTO memory_items (kind, title, content, importance, tags, source, status, expires_at)
          VALUES ('当日', ?, ?, 2, '当日', 'chat', '进行中', ?)`,
          [title, (it.content || '').trim(), it.expires_at || null]);
        counts.today++;
      }
    } catch { /* 单条失败不打断其余归档 */ }
  }
  return counts;
}

/* 阶段小结：把较早对话压缩成一条摘要存入摘要层；原始对话不删除，只做留底 */
async function generateSummary(settings) {
  const history = await sql('SELECT role, content, created_at FROM chat_history ORDER BY created_at ASC, id ASC');
  const rows = history.rows;
  if (rows.length < 4) return { saved: 0 };
  const dialog = rows.map((r) => `${r.role === 'assistant' ? '他' : '我'}：${r.content || ''}`).join('\n');
  const first = rows[0].created_at, last = rows[rows.length - 1].created_at;
  const sys = '你是记忆整理助手。把下面这段陪伴对话压缩成一段阶段小结：保留持续有效的事实、偏好、约定、情绪主线和需要留意的事项，省略寒暄与重复的情绪宣泄；写成连贯的几段话，不要分点罗列，不要输出 JSON。';
  const raw = await postChat(settings, [{ role: 'system', content: sys }, { role: 'user', content: '对话如下：\n' + dialog }]);
  const content = String(raw || '').trim();
  if (!content) return { saved: 0 };
  const label = `${fmtTime(first)} ~ ${fmtTime(last)}`;
  await sql('INSERT INTO memory_summaries (period_label, kind, content) VALUES (?,?,?)', [label, '周期小结', content]);
  audit('memory_summaries', null, 'insert', label);
  return { saved: 1 };
}

/* ---------------- 学习报告：日报 / 周报，晚间汇总留档 ---------------- */
/* 汇总指定周期内的学习任务，成文落库；报告同时沉淀一条长期记忆小结。
   依据只取任务状态（完成 / 未完成 / 逾期 / 备注），不主观判定「敷衍」。 */
async function buildStudyReport(kind) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const since = kind === '周报' ? new Date(now.getTime() - 6 * 86400000) : new Date(now.setHours(0, 0, 0, 0));
  const tasks = (await sql('SELECT * FROM study_tasks ORDER BY due_date ASC, id ASC')).rows;
  const open = tasks.filter((t) => t.status !== '完成');
  const overdue = tasks.filter((t) => t.status === '逾期' || (t.due_date && t.due_date < today && t.status !== '完成'));
  const done = tasks.filter((t) => t.status === '完成');
  const periodLabel = kind === '周报'
    ? `${since.toISOString().slice(0, 10)} ~ ${today}`
    : today;

  const taskLines = tasks.map((t) =>
    `· ${t.title}｜${t.type}｜${t.status}${t.due_date ? '｜截止 ' + t.due_date : ''}${t.note ? '｜备注：' + t.note : ''}`).join('\n');

  let content = '';
  try {
    const settings = await getSettings();
    const sys = '你是陪伴空间的记录助手。根据下面学习任务清单，写一段简短的周期学习小结：先点出完成情况，再列出仍未完成/逾期需要跟进的项；只陈述事实，不批评、不评判敷衍与否，贴合亲近的口吻，两三段以内，不要输出 JSON。';
    const raw = await postChat(settings, [
      { role: 'system', content: sys },
      { role: 'user', content: `周期：${kind}（${periodLabel}）\n任务清单：\n${taskLines || '（暂无任务）'}` },
    ]);
    content = String(raw || '').trim();
  } catch { /* 模型成文失败走模板兜底 */ }
  if (!content) {
    content = `本周期共 ${tasks.length} 项学习任务，完成 ${done.length} 项，待跟进 ${open.length} 项（逾期 ${overdue.length} 项）。`
      + (open.length ? '\n待跟进：\n' + open.map((t) => `· ${t.title}（${t.status}）`).join('\n') : '');
  }

  const taskRefs = JSON.stringify(tasks.map((t) => ({ id: t.id, title: t.title, status: t.status })));
  const title = `${kind} · ${periodLabel}`;
  await sql('INSERT INTO study_reports (period_label, kind, title, content, task_refs) VALUES (?,?,?,?,?)',
    [periodLabel, kind, title, content, taskRefs]);
  try {
    await sql(`INSERT INTO memory_items (kind, title, content, importance, tags, source, status)
      VALUES ('注意事项', ?, ?, 3, '学习报告', 'study-report', '进行中')`, [title, content]);
  } catch { /* 记忆沉淀失败不影响报告留档 */ }
  audit('study_reports', null, 'insert', title);
  return { title, content, periodLabel };
}

/* 轮询触发：晚间（21:00 后）当天未生成日报则汇总；周日晚未生成周报则汇总。
   与主动消息同口径：仅页面开着时触发，页面关闭后无常驻后台进程。 */
async function pollStudyReport() {
  try {
    if (state.sending) return;
    const settings = await getSettings();
    if (String(settings.proactive_enabled) !== '1') return;
    const conn = resolveConn(settings);
    if (!conn.base || !conn.model) return;
    const now = new Date();
    if (now.getHours() < 21) return;
    const today = now.toISOString().slice(0, 10);

    const todayRep = await sql("SELECT id FROM study_reports WHERE kind='日报' AND period_label=? LIMIT 1", [today]);
    if (!todayRep.rows.length) {
      await buildStudyReport('日报');
      const rep = await sql("SELECT content FROM study_reports WHERE kind='日报' AND period_label=? ORDER BY id DESC LIMIT 1", [today]);
      if (rep.rows[0]) await insertProactive(`今天的学习小结出来了：\n${rep.rows[0].content}`);
      return;
    }
    if (now.getDay() === 0) {
      const weekStart = new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10);
      const weekRep = await sql("SELECT id FROM study_reports WHERE kind='周报' AND period_label LIKE ? LIMIT 1", [weekStart + '%']);
      if (!weekRep.rows.length) {
        await buildStudyReport('周报');
        const rep = await sql('SELECT content FROM study_reports WHERE kind=\'周报\' ORDER BY id DESC LIMIT 1');
        if (rep.rows[0]) await insertProactive(`这周的学习小结：\n${rep.rows[0].content}`);
      }
    }
  } catch { /* 轮询失败不打断使用 */ }
}

/* 经后端代理拉取模型列表（OpenAI 兼容 /models）；不传 base/key 时用库内当前连接，传了则按临时连接探测 */
async function fetchModelList(base, key) {
  const probe = (base || key) ? { base: base || '', key: key || '' } : null;
  const options = probe
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(probe) }
    : { method: 'GET' };
  const resp = await backendFetch('/api/models', options);
  if (!resp.ok) {
    let msg = 'HTTP ' + resp.status;
    try { const e = await resp.json(); if (e.error?.message) msg += '：' + e.error.message; } catch { /* 忽略 */ }
    throw new Error(msg);
  }
  const data = await resp.json();
  const list = (data.data || data.models || []).map((m) => m.id || m.name).filter(Boolean);
  if (!list.length) throw new Error('接口未返回模型列表');
  return list;
}

function describeErr(e) {
  const msg = e?.message || '未知错误';
  if (/Failed to fetch|NetworkError|Load failed|CORS|跨域/i.test(msg)) {
    return msg + '（可能是网络不通或浏览器跨域限制，可检查地址、密钥，或后续加后端代理中转）';
  }
  return msg;
}

/* ---------------- 数据读写 ---------------- */
async function loadModule(key) {
  const mod = MODULES[key];
  const order = key === 'ledger' ? 'id DESC' : 'created_at DESC';
  const res = await sql(`SELECT * FROM ${mod.table} ORDER BY ${order}`);
  state.cache[key] = res.rows;
  return res.rows;
}

function fieldValue(record, key) {
  return record?.[key] ?? '';
}

async function saveForm(key, record) {
  if (!canWrite(key)) { toast('核心规则仅管理员可修改'); return false; }
  const mod = MODULES[key];
  const data = {};
  for (const f of mod.fields) {
    if (f.type === 'checkbox') {
      data[f.key] = $(`f-${f.key}`).checked ? 1 : 0;
    } else {
      data[f.key] = $(`f-${f.key}`).value.trim() || null;
    }
    if (f.required && !data[f.key]) {
      toast(`请填写「${f.label}」`);
      return false;
    }
  }
  const cols = mod.fields.map((f) => f.key);
  if (record?.id) {
    const set = cols.map((c) => `${c} = ?`).join(', ');
    await sql(`UPDATE ${mod.table} SET ${set} WHERE id = ?`, [...cols.map((c) => data[c]), record.id]);
    await audit(mod.table, record.id, 'update', JSON.stringify(data));
    toast('已保存 ✓');
  } else {
    const ph = cols.map(() => '?').join(', ');
    await sql(`INSERT INTO ${mod.table} (${cols.join(', ')}) VALUES (${ph})`, cols.map((c) => data[c]));
    await audit(mod.table, null, 'insert', JSON.stringify(data));
    toast('已新增 ✓');
  }
  return true;
}

async function deleteRecord(key, record) {
  if (!canWrite(key)) { toast('核心规则仅管理员可删除'); return; }
  const mod = MODULES[key];
  const ok = await confirmDialog('确定删除这条记录吗？删除后不可恢复。', '删除');
  if (!ok) return;
  await sql(`DELETE FROM ${mod.table} WHERE id = ?`, [record.id]);
  await audit(mod.table, record.id, 'delete', record.title || record.event_title || record.name || '');
  if (key === 'memlib') { await loadMemlib(); } else { await loadModule(key); }
  await renderView(state.view, { keepScroll: true });
  toast('已删除');
}

/* ---------------- 表单弹窗 ---------------- */
let formCtx = { key: null, record: null, editId: null };

function openForm(key, record) {
  formCtx = { key, record: record || null, editId: record?.id ?? null };
  const mod = MODULES[key];
  $('form-title').textContent = (record ? '编辑' : '新增') + ' · ' + mod.title;
  const body = $('form-body');
  body.replaceChildren();
  for (const f of mod.fields) {
    const wrap = document.createElement('div');
    wrap.className = 'form-row';
    const label = document.createElement('label');
    label.textContent = f.label;
    wrap.append(label);

    if (f.type === 'textarea') {
      const ta = document.createElement('textarea');
      ta.id = `f-${f.key}`;
      ta.rows = 4;
      ta.autocomplete = 'off';
      ta.value = fieldValue(record, f.key) ?? '';
      wrap.append(ta);
    } else if (f.type === 'select') {
      const sel = document.createElement('select');
      sel.id = `f-${f.key}`;
      for (const opt of f.options) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (String(fieldValue(record, f.key)) === opt.value) o.selected = true;
        sel.append(o);
      }
      wrap.append(sel);
    } else if (f.type === 'checkbox') {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = `f-${f.key}`;
      cb.checked = Number(fieldValue(record, f.key)) === 1;
      wrap.append(cb);
    } else {
      const inp = document.createElement('input');
      inp.id = `f-${f.key}`;
      inp.type = ['date', 'number', 'datetime-local'].includes(f.type) ? f.type : 'text';
      inp.autocomplete = 'off';
      inp.value = fieldValue(record, f.key) ?? '';
      wrap.append(inp);
    }
    body.append(wrap);
  }
  $('form-modal').classList.remove('hidden');
}

$('form-cancel').addEventListener('click', () => $('form-modal').classList.add('hidden'));
$('mem-close').addEventListener('click', closeMemDetail);
$('form-save').addEventListener('click', async () => {
  const { key, editId } = formCtx;
  const ok = await saveForm(key, formCtx.record);
  if (!ok) return;
  $('form-modal').classList.add('hidden');
  if (key === 'memlib') { await loadMemlib(); } else { await loadModule(key); }
  await renderView(state.view, { keepScroll: true });
  /* 编辑已有记忆后，回到原卡片所在位置，而不是翻回第一页 */
  if (editId) {
    requestAnimationFrame(() => {
      const el = $('mem-' + editId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
});

/* ---------------- 卡片渲染 ---------------- */
function cardSnippet(record, mod) {
  const parts = [];
  for (const f of mod.fields) {
    if (f.type === 'checkbox') continue;
    const v = record[f.key];
    if (v && f.key !== 'title' && f.key !== 'event_title' && f.key !== 'name') {
      parts.push(`${f.label}：${v}`);
    }
  }
  return parts.join(' · ');
}

function vitalAlert(r) {
  const v = parseFloat(r.value);
  if (Number.isNaN(v)) return null;
  const lo = parseFloat(r.threshold_low);
  const hi = parseFloat(r.threshold_high);
  if (!Number.isNaN(hi) && v > hi) return '高于上限';
  if (!Number.isNaN(lo) && v < lo) return '低于下限';
  return null;
}

/* 健康记录是否仍未恢复：恢复 / 归档视为已收口，其余（急性/慢性等）算未恢复 */
function healthOpen(r) {
  return (r.status === '归档' || r.status === '恢复') ? 1 : 0;
}

/* 家规是否处于需留意状态：默认遵守中，待留意 / 已违反算未收口 */
function ruleOpen(r) {
  return (r.status === '遵守中' || !r.status) ? 1 : 0;
}

async function renderList(key, containerId) {
  const mod = MODULES[key];
  await loadModule(key);
  const rows = state.cache[key] || [];
  /* 第二参既可传已挂载容器的 id，也可直接传内存中的容器元素；
     后者在面板尚未挂到文档时，getElementById 查不到，需按元素引用取用。 */
  const box = typeof containerId === 'string' ? $(containerId) : containerId;
  if (!box) return;
  box.replaceChildren();
  const writable = canWrite(key);

  const head = document.createElement('div');
  head.className = 'list-head';
  const readonlyTag = USER_READONLY.has(key) ? '<span class="badge muted">只读 · 由他记录</span>' : '';
  head.innerHTML = `<h3>${escapeHtml(mod.title)}</h3>${readonlyTag}`;
  box.append(head);

  if (writable) {
    const add = document.createElement('button');
    add.className = 'primary small';
    add.id = 'add-' + key;
    add.textContent = '＋ 新增';
    add.addEventListener('click', () => openForm(key, null));
    head.append(add);
  }

  if (key === 'worldbook' && writable) {
    const imp = document.createElement('button');
    imp.className = 'ghost small';
    imp.textContent = '导入';
    imp.addEventListener('click', () => openImportModal({
      title: '导入故事书',
      hint: '支持 JSON 数组（[{"title","category","content"}]）或纯文本（空行分段，首行为标题）。',
      placeholder: '在此粘贴，或点「从文件选择…」导入 .json / .txt',
      onImport: async (text) => { const n = await importWorldbookText(text); toast(`已导入 ${n} 条故事书 ✓`); },
    }));
    const exp = document.createElement('button');
    exp.className = 'ghost small';
    exp.textContent = '导出';
    exp.addEventListener('click', exportWorldbook);
    head.append(imp, exp);
  }

  if (key === 'health') {
    /* 未恢复的身体记录排在最前，已恢复/归档沉底 */
    rows.sort((a, b) => healthOpen(a) - healthOpen(b));
  }
  if (key === 'rules') {
    /* 待留意 / 已违反的家规排在最前，遵守中沉底 */
    rows.sort((a, b) => ruleOpen(a) - ruleOpen(b));
  }

  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = writable
      ? '还没有记录，点右上角新增第一条。'
      : (key === 'ledger' ? '还没有过错记录；这条由他根据你的表现增减，这里只读。' : '暂无记录。');
    box.append(empty);
    return;
  }

  rows.forEach((r) => {
    const card = document.createElement('div');
    const openHealth = key === 'health' && healthOpen(r) === 0;
    const openRule = key === 'rules' && ruleOpen(r) === 0;
    card.className = 'card collapsible' + ((openHealth || openRule) ? ' unresolved' : '');
    const title = r.title || r.event_title || r.name || r.symptom || r.reason || (r.kind ? `${r.kind} ${r.value || ''}` : '') || '未命名';
    const sub = cardSnippet(r, mod);
    let badgeHtml = '';
    if (r.status) {
      badgeHtml = `<span class="badge ${r.status === '归档' || r.status === '恢复' ? 'muted' : ''}">${escapeHtml(r.status)}</span>`;
    }
    if (openHealth) {
      badgeHtml += '<span class="badge warn">● 未恢复 · 需跟进</span>';
    }
    if (key === 'rules') {
      const st = r.status || '遵守中';
      const cls = st === '已违反' ? 'danger' : st === '待留意' ? 'warn' : 'muted';
      badgeHtml += `<span class="badge ${cls}">${escapeHtml(st)}</span>`;
    }
    if (key === 'vitals') {
      const alert = vitalAlert(r);
      if (alert) badgeHtml = `<span class="badge warn">⚠ ${alert}</span>`;
    }
    if (key === 'remind' && Number(r.done) === 1) {
      badgeHtml = `<span class="badge muted">已完成</span>`;
    }
    card.innerHTML = `
      <div class="card-head">
        <span class="card-head-title"><b>${escapeHtml(title)}</b>${badgeHtml}</span>
        <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
      </div>
      <div class="card-detail">
        <p class="sub">${escapeHtml(sub)}</p>
        <small class="time">${fmtTime(r.created_at)}</small>
        <div class="card-ops"></div>
      </div>`;
    const head = card.querySelector('.card-head');
    head.addEventListener('click', () => card.classList.toggle('open'));
    const ops = card.querySelector('.card-ops');

    if (key === 'remind' && writable) {
      const toggle = document.createElement('button');
      toggle.className = 'ghost small';
      toggle.textContent = Number(r.done) === 1 ? '恢复' : '✓ 完成';
      toggle.addEventListener('click', async () => {
        const marking = Number(r.done) !== 1;
        await sql('UPDATE reminders SET done = ? WHERE id = ?', [marking ? 1 : 0, r.id]);
        if (marking) {
          /* 撕便签动效：完成时卡片像被撕下的便签纸 */
          card.classList.add('tear-off');
          await new Promise((res) => setTimeout(res, 480));
        }
        await loadModule('remind');
        renderView(state.view);
      });
      ops.append(toggle);
    }
    if (key === 'rules') {
      const cycle = { '遵守中': '待留意', '待留意': '已违反', '已违反': '遵守中' };
      const st = r.status || '遵守中';
      const nextBtn = document.createElement('button');
      nextBtn.className = 'ghost small';
      nextBtn.textContent = '◎ 状态：' + st;
      nextBtn.title = '循环切换家规履约状态（遵守中 → 待留意 → 已违反）';
      nextBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await sql("UPDATE core_rules SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?", [cycle[st] || '待留意', r.id]);
        await loadModule('rules');
        renderView(state.view);
      });
      ops.append(nextBtn);
    }
    if (writable) {
      const edit = document.createElement('button');
      edit.className = 'ghost small';
      edit.dataset.edit = '';
      edit.textContent = '✎ 编辑';
      edit.addEventListener('click', () => openForm(key, r));
      const del = document.createElement('button');
      del.className = 'ghost small danger';
      del.dataset.del = '';
      del.textContent = '🗑 删除';
      del.addEventListener('click', () => deleteRecord(key, r));
      ops.append(edit, del);
    }
    box.append(card);
  });
}

/* ---------------- 纪念日 · 倒数日视图 ---------------- */
function annivSortKey(a) {
  const dl = daysLeft(a.date, a.repeat);
  return dl < 0 ? 100000 + dl : dl; // 已过的一次性排最后
}

async function renderAnniv() {
  const box = $('view-anniv');
  box.replaceChildren();
  const rows = await loadModule('anniv');
  const writable = canWrite('anniv');

  const head = document.createElement('div');
  head.className = 'list-head';
  head.innerHTML = '<h3>🎀 倒数日</h3><span class="badge muted">按最近的日子排 · 他提了可以直接加上板</span>';
  box.append(head);

  if (writable) {
    const add = document.createElement('button');
    add.className = 'primary small';
    add.textContent = '＋ 新增纪念日';
    add.addEventListener('click', () => openForm('anniv', null));
    head.append(add);
  }

  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '还没有纪念日，点右上角把第一个特别的日子记下来。';
    box.append(empty);
    return;
  }

  const sorted = [...rows].sort((a, b) => annivSortKey(a) - annivSortKey(b));
  const wrap = document.createElement('div');
  wrap.className = 'anniv-grid';

  sorted.forEach((r) => {
    const dl = daysLeft(r.date, r.repeat);
    const past = dl < 0;
    const soon = !past && dl <= 3;
    const repeatLabel = r.repeat === '一次性' ? '一次性' : '每年';
    const numText = past ? '已过' : dl === 0 ? '今天' : String(dl);
    const sub = [r.date, repeatLabel, r.type].filter(Boolean).map(escapeHtml).join(' · ');
    const card = document.createElement('div');
    card.className = `anniv-card${soon ? ' soon' : ''}${past ? ' past' : ''}`;
    card.innerHTML = `
      <div class="anniv-count ${dl === 0 ? 'today' : ''}">
        <span class="num">${escapeHtml(numText)}</span>${past ? '' : '<span class="unit">天</span>'}
      </div>
      <div class="anniv-main">
        <b>${escapeHtml(r.name)}</b>
        <div class="anniv-meta">${sub}</div>
        ${r.note ? `<p class="sub">${escapeHtml(r.note)}</p>` : ''}
      </div>
      <div class="anniv-ops"></div>`;
    const ops = card.querySelector('.anniv-ops');
    if (writable) {
      const edit = document.createElement('button');
      edit.className = 'ghost small';
      edit.textContent = '✎';
      edit.addEventListener('click', () => openForm('anniv', r));
      const del = document.createElement('button');
      del.className = 'ghost small danger';
      del.textContent = '🗑';
      del.addEventListener('click', () => deleteRecord('anniv', r));
      ops.append(edit, del);
    }
    wrap.append(card);
  });
  box.append(wrap);
}

/* ---------------- 我们俩 · 详情页 ---------------- */
async function loadHisPrefs() {
  const res = await sql("SELECT * FROM memory_items WHERE status != '已归档'");
  const mine = res.rows.filter((r) => tagsOfMem(r).includes('他自己'));
  const likes = [], dislikes = [];
  mine.forEach((r) => {
    const tags = tagsOfMem(r);
    const bad = tags.some((t) => ['讨厌', '不喜欢', '雷点', '排斥'].includes(t));
    (bad ? dislikes : likes).push(r);
  });
  return { likes, dislikes };
}

function firstLine(text) {
  const line = String(text || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
  return line.length > 40 ? line.slice(0, 40) + '…' : line;
}

async function uploadAvatarTo(which) {
  if (!filesSupported()) { toast('当前环境暂不支持文件上传'); return; }
  const f = await pickFileAny('image/*');
  if (!f) return;
  try {
    toast('上传头像中…');
    const ext = (f.name.split('.').pop() || 'png');
    const key = which === 'his' ? 'avatar_path' : 'user_avatar_path';
    const path = which === 'his' ? `avatar/his-${Date.now()}.${ext}` : `avatar/my-${Date.now()}.${ext}`;
    const rec = await uploadFile(path, f);
    const saved = rec.path || path;
    await saveSettings({ [key]: saved });
    if (which === 'his') window._hisAvatarPath = saved; else window._myAvatarPath = saved;
    await renderChat();
    renderSettings();
    renderCouple();
    toast('头像已更新 ✓');
  } catch (e) { toast('上传失败：' + (e.message || '请重试')); }
}

async function renderCouple() {
  const box = $('view-couple');
  box.replaceChildren();
  const s = await getSettings();
  const { likes, dislikes } = await loadHisPrefs();

  const hisName = (s.character_name || 'tony').trim();
  const myName = (s.user_name || '').trim() || '我';
  const hisBirthday = (s.his_birthday || '').trim();
  const myBirthday = (s.user_birthday || '').trim();
  const hisIdentity = firstLine(s.system_prompt);
  const myIdentity = firstLine(s.user_mask);
  const hisPath = s.avatar_path || '';
  const myPath = s.user_avatar_path || '';

  const avatarNode = (path, label) => path
    ? `<img class="couple-avatar" alt="${label}">`
    : `<div class="couple-avatar placeholder">${escapeHtml(label.slice(0, 1))}</div>`;
  const prefItems = (list) => list.length
    ? list.map((r) => `<li>${escapeHtml(r.content || r.title || '')}</li>`).join('')
    : `<li class="empty">还没记下</li>`;

  box.innerHTML = `
    <div class="hero couple-hero">
      <div class="eyebrow">我们俩</div>
      <h1>${escapeHtml(hisName)} 与 ${escapeHtml(myName)}</h1>
      <p class="sub">两个人的位置慢慢补全 · 点头像可换头像，点姓名 / 生日可直接改</p>
    </div>
    <section class="panel couple-panel">
      <div class="couple-line">
        <div class="couple-node his">
          <button class="couple-avatar-btn" data-avatar="his" type="button" title="更换他的头像">${avatarNode(hisPath, hisName)}</button>
          <dl class="couple-info">
            <div class="info-row"><dt>姓名</dt><dd data-edit="his-name">${escapeHtml(hisName)}</dd></div>
            <div class="info-row"><dt>生日</dt><dd data-edit="his-birthday">${hisBirthday ? escapeHtml(hisBirthday) : '<span class="empty">还没填</span>'}</dd></div>
            <div class="info-row"><dt>身份</dt><dd data-jump="settings">${hisIdentity ? escapeHtml(hisIdentity) : '<span class="empty">未填人设卡</span>'}</dd></div>
          </dl>
        </div>
        <svg class="couple-link" viewBox="0 0 200 120" aria-hidden="true">
          <path d="M20,60 C60,10 140,10 180,60" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 5"/>
          <text x="100" y="66" text-anchor="middle" class="couple-heart">♡</text>
        </svg>
        <div class="couple-node mine">
          <button class="couple-avatar-btn" data-avatar="mine" type="button" title="更换我的头像">${avatarNode(myPath, myName)}</button>
          <dl class="couple-info">
            <div class="info-row"><dt>姓名</dt><dd data-edit="my-name">${escapeHtml(myName)}</dd></div>
            <div class="info-row"><dt>生日</dt><dd data-edit="my-birthday">${myBirthday ? escapeHtml(myBirthday) : '<span class="empty">还没填</span>'}</dd></div>
            <div class="info-row"><dt>身份</dt><dd data-jump="settings">${myIdentity ? escapeHtml(myIdentity) : '<span class="empty">未填身份面具</span>'}</dd></div>
          </dl>
        </div>
      </div>
      <div class="couple-prefs">
        <div class="pref-block likes"><div class="pref-title">他喜欢的</div><ul>${prefItems(likes)}</ul></div>
        <div class="pref-block dislikes"><div class="pref-title">他不喜欢的</div><ul>${prefItems(dislikes)}</ul></div>
      </div>
      <div class="couple-anniv" id="couple-anniv"></div>
    </section>`;

  box.querySelectorAll('[data-avatar]').forEach((btn) => {
    btn.addEventListener('click', () => uploadAvatarTo(btn.dataset.avatar === 'his' ? 'his' : 'mine'));
  });
  const hisImg = box.querySelector('.couple-node.his .couple-avatar');
  if (hisImg && hisImg.tagName === 'IMG' && hisPath) bindImage(hisImg, hisPath);
  const myImg = box.querySelector('.couple-node.mine .couple-avatar');
  if (myImg && myImg.tagName === 'IMG' && myPath) bindImage(myImg, myPath);

  const askEdit = async (key, label, current) => {
    const v = await promptDialog(label, current || '');
    if (v === null) return;
    await saveSettings({ [key]: v.trim() });
    toast('已记下 ✓');
    renderCouple();
  };
  box.querySelectorAll('[data-edit]').forEach((dd) => {
    dd.addEventListener('click', () => {
      const k = dd.dataset.edit;
      if (k === 'his-name') askEdit('character_name', '他的姓名：', hisName);
      else if (k === 'my-name') askEdit('user_name', '我的姓名：', myName);
      else if (k === 'his-birthday') askEdit('his_birthday', '他的生日（YYYY-MM-DD）：', hisBirthday);
      else if (k === 'my-birthday') askEdit('user_birthday', '我的生日（YYYY-MM-DD）：', myBirthday);
    });
  });
  box.querySelectorAll('[data-jump]').forEach((dd) => dd.addEventListener('click', () => renderView('settings')));

  await renderCoupleAnniversaries(box.querySelector('#couple-anniv'));
}

async function renderCoupleAnniversaries(wrap) {
  if (!wrap) return;
  const rows = await loadModule('anniv');
  const writable = canWrite('anniv');
  const head = document.createElement('div');
  head.className = 'couple-anniv-head';
  head.innerHTML = '<h3>🎀 纪念日</h3>';
  if (writable) {
    const add = document.createElement('button');
    add.className = 'ghost small';
    add.textContent = '＋ 新增';
    add.addEventListener('click', () => openForm('anniv', null));
    head.append(add);
  }
  wrap.append(head);
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = '还没有纪念日，把第一个特别的日子记下来。';
    wrap.append(e);
    return;
  }
  const sorted = [...rows].sort((a, b) => annivSortKey(a) - annivSortKey(b));
  const grid = document.createElement('div');
  grid.className = 'anniv-grid';
  sorted.forEach((r) => {
    const dl = daysLeft(r.date, r.repeat);
    const past = dl < 0;
    const soon = !past && dl <= 3;
    const repeatLabel = r.repeat === '一次性' ? '一次性' : '每年';
    const numText = past ? '已过' : dl === 0 ? '今天' : String(dl);
    const sub = [r.date, repeatLabel, r.type].filter(Boolean).map(escapeHtml).join(' · ');
    const card = document.createElement('div');
    card.className = `anniv-card${soon ? ' soon' : ''}${past ? ' past' : ''}`;
    card.innerHTML = `
      <div class="anniv-count ${dl === 0 ? 'today' : ''}"><span class="num">${escapeHtml(numText)}</span>${past ? '' : '<span class="unit">天</span>'}</div>
      <div class="anniv-main"><b>${escapeHtml(r.name)}</b><div class="anniv-meta">${sub}</div>${r.note ? `<p class="sub">${escapeHtml(r.note)}</p>` : ''}</div>
      <div class="anniv-ops"></div>`;
    const ops = card.querySelector('.anniv-ops');
    if (writable) {
      const edit = document.createElement('button');
      edit.className = 'ghost small';
      edit.textContent = '✎';
      edit.addEventListener('click', () => openForm('anniv', r));
      const del = document.createElement('button');
      del.className = 'ghost small danger';
      del.textContent = '🗑';
      del.addEventListener('click', () => deleteRecord('anniv', r));
      ops.append(edit, del);
    }
    grid.append(card);
  });
  wrap.append(grid);
}

/* ---------------- 今日面板 ---------------- */
function nextAnniversary(dateStr, repeat) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const today = new Date();
  if (repeat === '一次性') {
    return { date: new Date(y, m - 1, d), annual: false };
  }
  let next = new Date(today.getFullYear(), m - 1, d);
  if (next < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
    next = new Date(today.getFullYear() + 1, m - 1, d);
  }
  return { date: next, annual: true };
}

function daysLeft(dateStr, repeat) {
  const { date } = nextAnniversary(dateStr, repeat);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  return Math.round((date - today) / 86400000);
}

/* ---------------- 健康档案 · 简化身体图谱 ---------------- */
const BODY_PARTS = [
  { key: 'head', label: '头 / 眼', x: 150, y: 52, match: ['头', '头痛', '额头', '眼', '额', '太阳穴', '晕'] },
  { key: 'throat', label: '喉咙 / 颈', x: 150, y: 92, match: ['喉', '嗓', '咽', '颈', '脖子', '甲状腺'] },
  { key: 'shoulder', label: '肩', x: 112, y: 116, match: ['肩', '肩膀'] },
  { key: 'chest', label: '胸 / 心 / 背', x: 150, y: 130, match: ['胸', '心', '胸口', '胸闷', '乳', '肺', '背'] },
  { key: 'belly', label: '胃 / 腹', x: 150, y: 170, match: ['胃', '腹', '肚子', '肠', '肚', '消化', '脐'] },
  { key: 'arm', label: '手臂 / 肘', x: 92, y: 156, match: ['臂', '手臂', '胳膊', '肘'] },
  { key: 'hand', label: '手 / 腕', x: 84, y: 200, match: ['手', '手腕', '腕', '指'] },
  { key: 'waist', label: '腰', x: 150, y: 200, match: ['腰', '后腰'] },
  { key: 'leg', label: '大腿 / 胯', x: 128, y: 258, match: ['大腿', '腿', '胯', '髋'] },
  { key: 'knee', label: '膝', x: 126, y: 310, match: ['膝', '膝盖', '腿弯'] },
  { key: 'foot', label: '脚 / 踝', x: 124, y: 372, match: ['脚', '脚踝', '足', '趾', '跟'] },
];

function matchBodyPart(r) {
  const text = `${r.body_part || ''} ${r.symptom || ''}`;
  for (const p of BODY_PARTS) {
    if (p.match.some((k) => text.includes(k))) return p.key;
  }
  return '';
}

function healthSeverityClass(r) {
  if (r.severity === '较重') return 'danger';
  if (r.severity === '中度') return 'warn';
  return 'ok';
}

function healthDetailHtml(r) {
  const sev = healthSeverityClass(r);
  const rows = [
    ['症状', r.symptom], ['部位', r.body_part], ['持续', r.duration], ['频率', r.frequency],
    ['缓解', r.relief], ['情绪影响', r.mood_effect], ['用药/医嘱', r.medication],
    ['复查', r.next_check || r.follow_up], ['备注', r.notes],
  ].filter(([, v]) => v);
  const advice = r.medication
    ? '按医嘱用药，留意复查日期，记录用药后的变化。'
    : '先记录症状与持续时长；若加重、反复，或影响睡眠和情绪，及时就医。';
  return `<div class="card health-card">
    <div class="card-main">
      <div class="mem-title-row"><b>${escapeHtml(r.body_part || r.symptom)}</b>
        <span class="badge ${sev}">${escapeHtml(r.severity || '未标级')}</span>
        <span class="badge muted">${escapeHtml(r.status)}</span></div>
      ${rows.map(([k, v]) => `<p class="sub">${k}：${escapeHtml(v)}</p>`).join('')}
      <p class="sub advice">💡 ${advice}</p>
    </div>
  </div>`;
}

async function renderBodyMap() {
  await loadModule('health');
  const rows = state.cache.health || [];
  const active = rows.filter((r) => r.status !== '归档' && r.status !== '恢复');
  const byPart = {};
  active.forEach((r) => {
    const key = matchBodyPart(r);
    if (key) (byPart[key] = byPart[key] || []).push(r);
  });

  const sec = document.createElement('section');
  sec.className = 'panel body-map-panel';
  sec.innerHTML = '<div class="panel-head"><h3>身体图谱</h3><span class="badge muted">彩色点=有未恢复记录 · 点部位看详情</span></div>';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 300 420');
  svg.setAttribute('class', 'body-svg');
  svg.innerHTML = `
    <g class="body-silhouette">
      <circle cx="150" cy="52" r="22"/>
      <path d="M138 74 L138 90 M162 74 L162 90"/>
      <path d="M120 90 Q120 84 150 84 Q180 84 180 90 L180 186 Q180 200 166 200 L134 200 Q120 200 120 186 Z"/>
      <path d="M120 104 L90 150 L86 196"/>
      <path d="M180 104 L210 150 L214 196"/>
      <path d="M138 200 L128 300 L124 372"/>
      <path d="M162 200 L172 300 L176 372"/>
    </g>`;

  BODY_PARTS.forEach((p) => {
    const list = byPart[p.key] || [];
    if (!list.length) return;
    const worst = list.some((r) => r.severity === '较重') ? 'danger'
      : list.some((r) => r.severity === '中度') ? 'warn' : 'ok';
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'body-hotspot');
    g.dataset.part = p.key;
    g.innerHTML = `<circle class="hot-ring" cx="${p.x}" cy="${p.y}" r="13"/>
      <circle class="hot-dot ${worst}" cx="${p.x}" cy="${p.y}" r="8"/>
      <text x="${p.x}" y="${p.y + 26}" text-anchor="middle" class="node-label">${escapeHtml(p.label)}</text>`;
    g.addEventListener('click', () => {
      state.healthPart = state.healthPart === p.key ? '' : p.key;
      refreshDetail();
    });
    svg.append(g);
  });
  sec.append(svg);

  const detail = document.createElement('div');
  detail.className = 'body-detail';
  const refreshDetail = () => {
    const part = BODY_PARTS.find((p) => p.key === state.healthPart);
    const list = part ? (byPart[part.key] || []) : active;
    if (!list.length) {
      detail.innerHTML = '<div class="empty">当前没有未恢复的身体记录。</div>';
      return;
    }
    detail.innerHTML = list.map(healthDetailHtml).join('');
  };
  sec.append(detail);
  refreshDetail();
  return sec;
}

/* 学习：任务清单 + 下方学习报告回看区（日报 / 周报） */
async function renderStudy() {
  const box = $('view-study');
  box.replaceChildren();
  await renderList('study', box);

  const rep = await sql('SELECT * FROM study_reports ORDER BY period_label DESC, id DESC');
  const sec = document.createElement('section');
  sec.className = 'panel merge-panel';
  const head = document.createElement('div');
  head.className = 'panel-head';
  head.innerHTML = '<h3>学习报告</h3><span class="badge muted">日报 / 周报 · 晚间汇总留档</span>';
  sec.append(head);
  if (!rep.rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = '还没有学习报告；晚间会自动汇总当天学习情况，历史日报、周报都在这里回看。';
    sec.append(e);
  } else {
    rep.rows.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'card collapsible';
      card.innerHTML = `
        <div class="card-head">
          <span class="card-head-title"><b>${escapeHtml(r.title || r.period_label)}</b><span class="badge ${r.kind === '周报' ? 'accent' : 'muted'}">${escapeHtml(r.kind)}</span></span>
          <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
        </div>
        <div class="card-detail">
          <p class="sub">${escapeHtml(r.content)}</p>
          <small class="time">${fmtTime(r.created_at)}</small>
        </div>`;
      card.querySelector('.card-head').addEventListener('click', () => card.classList.toggle('open'));
      sec.append(card);
    });
  }
  box.append(sec);
}

/* 身体：症状档案 + 体征数据合并在同一页面，子页签切换；数据库表保持分开 */
async function renderHealth() {
  const box = $('view-health');
  box.replaceChildren();
  const tab = state.healthTab || 'health';
  box.innerHTML = `<div class="panel merge-panel">
    <div class="panel-head"><h3>身体状况</h3><span class="badge muted">症状档案 · 体温血压等体征</span></div>
    <div class="seg" id="health-tabs">
      <button data-tab="health" class="${tab === 'health' ? 'active' : ''}">症状档案</button>
      <button data-tab="vitals" class="${tab === 'vitals' ? 'active' : ''}">体征数据</button>
    </div>
    <div id="health-child"></div>
  </div>`;
  box.querySelectorAll('#health-tabs button').forEach((b) => b.addEventListener('click', () => {
    state.healthTab = b.dataset.tab; renderHealth();
  }));
  if (tab === 'vitals') {
    await renderList('vitals', 'health-child');
  } else {
    await renderList('health', 'health-child');
    $('health-child').prepend(await renderBodyMap());
  }
}

/* 家规与相处账：家规/约定 + 他记下的过错与护理记录合并在同一页面，子页签切换 */
async function renderRules() {
  const box = $('view-rules');
  box.replaceChildren();
  const tab = state.rulesTab || 'rules';
  box.innerHTML = `<div class="panel merge-panel">
    <div class="panel-head"><h3>家规与相处账</h3><span class="badge muted">一起守的约定 · 过错与护理记录</span></div>
    <div class="seg" id="rules-tabs">
      <button data-tab="rules" class="${tab === 'rules' ? 'active' : ''}">家规约定</button>
      <button data-tab="ledger" class="${tab === 'ledger' ? 'active' : ''}">相处账 · 过错记录</button>
    </div>
    <div id="rules-child"></div>
  </div>`;
  box.querySelectorAll('#rules-tabs button').forEach((b) => b.addEventListener('click', () => {
    state.rulesTab = b.dataset.tab; renderRules();
  }));
  await renderList(tab === 'ledger' ? 'ledger' : 'rules', 'rules-child');
}

/* 日记：一本书的形态，标签切换「他记录的事 / 他对我的看法」；内容按他的语气留底，不主动剧透 */
async function renderDiary() {
  const box = $('view-diary');
  box.replaceChildren();
  const res = await sql('SELECT * FROM diary ORDER BY date DESC, id DESC');
  const rows = res.rows;

  const book = document.createElement('section');
  book.className = 'panel book';
  book.innerHTML = `<div class="book-head"><h2>我们的日记</h2><span class="badge muted">翻翻他记下的事，和他眼里的你</span></div>`;

  const tabs = document.createElement('div');
  tabs.className = 'seg diary-tabs';
  tabs.innerHTML = `<button data-dtab="all" class="${state.diaryTab === 'all' ? 'active' : ''}">全部</button>
    <button data-dtab="event" class="${state.diaryTab === 'event' ? 'active' : ''}">他记录的事</button>
    <button data-dtab="view" class="${state.diaryTab === 'view' ? 'active' : ''}">他对我的看法</button>`;
  book.append(tabs);
  tabs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    state.diaryTab = b.dataset.dtab; renderDiary();
  }));

  const writable = canWrite('diary');
  const headRow = document.createElement('div');
  headRow.className = 'list-head';
  if (writable) {
    const add = document.createElement('button');
    add.className = 'primary small'; add.textContent = '＋ 写一条';
    add.addEventListener('click', () => openForm('diary', null));
    headRow.append(add);
  }
  book.append(headRow);
  box.append(book);

  const filtered = state.diaryTab === 'all' ? rows : rows.filter((r) => r.entry_type === state.diaryTab);
  if (!filtered.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = '还没有日记。他记下的事、和他对你的看法，都会慢慢攒在这里。';
    box.append(e);
    return;
  }
  filtered.forEach((r) => {
    const card = document.createElement('div');
    card.className = 'card collapsible diary-card';
    const et = r.entry_type === 'view' ? '他对我的看法' : '他记录的事';
    const mood = r.mood ? `<span class="badge mood-tag">${escapeHtml(r.mood)}</span>` : '';
    card.innerHTML = `
      <div class="card-head">
        <span class="card-head-title"><b>${escapeHtml(r.title)}</b>${mood}<span class="badge ${r.entry_type === 'view' ? 'view-tag' : 'event-tag'}">${et}</span></span>
        <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
      </div>
      <div class="card-detail">
        <div class="diary-meta">
          <span class="diary-sign">— 他</span>
          <small class="time">${r.date || fmtTime(r.created_at)}${r.mood ? ' · 心情：' + escapeHtml(r.mood) : ''} · 记下于 ${fmtTime(r.created_at)}</small>
        </div>
        ${r.content ? `<p class="diary-body">${escapeHtml(r.content)}</p>` : ''}
        <div class="card-ops"></div>
      </div>`;
    card.querySelector('.card-head').addEventListener('click', () => card.classList.toggle('open'));
    const ops = card.querySelector('.card-ops');
    if (writable) {
      const edit = document.createElement('button');
      edit.className = 'ghost small'; edit.textContent = '✎ 编辑'; edit.title = '编辑';
      edit.addEventListener('click', (e) => { e.stopPropagation(); openForm('diary', r); });
      const del = document.createElement('button');
      del.className = 'ghost small danger'; del.textContent = '🗑 删除';
      del.addEventListener('click', (e) => { e.stopPropagation(); deleteRecord('diary', r); });
      ops.append(edit, del);
    }
    box.append(card);
  });
}

async function renderToday() {
  const box = $('view-today');
  box.replaceChildren();
  const now = new Date();
  const greet = now.getHours() < 6 ? '夜深了' : now.getHours() < 12 ? '早上好' : now.getHours() < 18 ? '下午好' : '晚上好';

  const [anniv, health, study, remind] = await Promise.all([
    loadModule('anniv'), loadModule('health'), loadModule('study'), loadModule('remind'),
  ]);

  const activeHealth = health.filter((h) => h.status !== '归档' && h.status !== '恢复');
  const openStudy = study.filter((s) => s.status !== '完成');
  const openRemind = remind.filter((r) => Number(r.done) !== 1);
  const ruleRes = await sql("SELECT * FROM core_rules WHERE status IN ('待留意','已违反') ORDER BY id ASC");
  const openRules = ruleRes.rows;

  const annivRows = [...anniv].sort((a, b) => annivSortKey(a) - annivSortKey(b));
  const annivHtml = annivRows.length ? annivRows.map((a) => {
    const dl = daysLeft(a.date, a.repeat);
    const soon = dl >= 0 && dl <= 3;
    const tag = dl === 0 ? '就是今天 ♡' : dl > 0 ? `还有 ${dl} 天` : '已过';
    return `<div class="row${soon ? ' soon' : ''}"><b>${escapeHtml(a.name)}</b><span class="badge${soon ? ' warn' : ''}">${tag}</span></div>`;
  }).join('') : '<div class="empty">还没有纪念日</div>';

  const healthHtml = activeHealth.length ? activeHealth.map((h) =>
    `<div class="row warn"><b>${escapeHtml(h.body_part || h.symptom)}</b><span class="sub">${escapeHtml(h.symptom)} · ${escapeHtml(h.status)}</span></div>`).join('')
    : '<div class="empty">当前没有未恢复的身体记录</div>';

  const studyHtml = openStudy.length ? openStudy.map((s) =>
    `<div class="row"><b>${escapeHtml(s.title)}</b><span class="badge ${s.status === '逾期' ? 'warn' : ''}">${escapeHtml(s.status)}</span></div>`).join('')
    : '<div class="empty">今天没有待办任务</div>';

  const remindHtml = openRemind.length ? openRemind.map((r) => {
    const due = r.remind_at && new Date(r.remind_at).getTime() <= Date.now();
    return `<div class="row ${due ? 'warn' : ''}"><b>${escapeHtml(r.title)}</b><span class="badge ${due ? 'warn' : ''}">${r.remind_at ? fmtTime(r.remind_at) : '无时间'}</span></div>`;
  }).join('') : '<div class="empty">今天没有待办提醒</div>';

  const ruleHtml = openRules.length ? `<section class="panel rule-alert">
    <div class="panel-head"><h3>🤝 需留意的家规</h3><span class="badge warn">${openRules.length} 条待跟进</span></div>
    ${openRules.map((r) => `<div class="row warn"><b>${escapeHtml(r.title)}</b><span class="badge ${r.status === '已违反' ? 'danger' : 'warn'}">${escapeHtml(r.status)}</span></div>`).join('')}
  </section>` : '';

  box.innerHTML = `
    <div class="hero">
      <div class="eyebrow">${greet}</div>
      <h1>欢迎回家</h1>
      <p class="sub">${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 星期${'日一二三四五六'[now.getDay()]} · 这个家此刻的样子</p>
    </div>
    ${ruleHtml}
    <div class="bento">
      <section class="panel bento-card fridge"><div class="panel-head"><h3>📌 冰箱贴 · 待办</h3></div>${remindHtml}</section>
      <section class="panel bento-card medcorner"><div class="panel-head"><h3>🩺 私人医疗角</h3></div>${healthHtml}</section>
      <section class="panel bento-card workbench"><div class="panel-head"><h3>🛠 工作台 · 学习</h3></div>${studyHtml}</section>
      <section class="panel bento-card anniv"><div class="panel-head"><h3>🎀 纪念日</h3></div>${annivHtml}</section>
    </div>
  `;
}

/* ---------------- 聊天 ---------------- */
function parseAttachment(raw) {
  if (!raw) return [];
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!parsed) return [];
  if (Array.isArray(parsed)) return parsed.filter((a) => a && a.path);
  return parsed.path ? [parsed] : [];
}

function attachMedia(container, atts) {
  const list = Array.isArray(atts) ? atts : atts ? [atts] : [];
  list.forEach((att) => {
    if (!att || !att.path) return;
    const wrap = document.createElement('div');
    wrap.className = 'b-attach';
    if (att.kind === 'image') {
      const img = document.createElement('img');
      img.className = 'attach-img';
      img.alt = att.name || '图片';
      bindImage(img, att.path);
      wrap.append(img);
    } else if (att.kind === 'video') {
      const v = document.createElement('video');
      v.className = 'attach-video';
      v.controls = true;
      fileUrl(att.path).then((u) => { if (u) v.src = u; });
      wrap.append(v);
    } else {
      const a = document.createElement('a');
      a.className = 'attach-file';
      a.textContent = '📎 ' + (att.name || '附件');
      a.target = '_blank';
      fileUrl(att.path).then((u) => { if (u) a.href = u; });
      wrap.append(a);
    }
    container.append(wrap);
  });
}

/* ---------------- 剧情模式 ---------------- */

/* 把他的回复拆成动作描写与台词片段；动作单独成行显示 */
function parseSceneReply(text) {
  const parts = [];
  const lines = String(text || '').split(/\r?\n/);
  let speechBuf = [];
  const flush = () => {
    const seg = speechBuf.join('\n').trim();
    if (seg) parts.push({ kind: 'speech', text: seg });
    speechBuf = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\s*【动作】/.test(line)) {
      flush();
      parts.push({ kind: 'action', text: line.replace(/^\s*【动作】/, '').trim() });
    } else if (/^\*[^*]+\*$/.test(trimmed)) {
      flush();
      parts.push({ kind: 'action', text: trimmed.replace(/^\*|\*$/g, '').trim() });
    } else {
      speechBuf.push(line);
    }
  }
  flush();
  return parts;
}

/* 解析他回复里的剧情开场提议标记，返回干净正文与提议（标题/设定） */
function extractSceneProposal(text) {
  const raw = String(text || '');
  const re = /【剧情开场：([^｜|】]+)(?:[｜|]([^】]*))?】/g;
  const m = re.exec(raw);
  if (!m) return { clean: raw.trim(), proposal: null };
  const title = m[1].trim();
  const premise = (m[2] || '').trim();
  const clean = raw.replace(re, '').replace(/\n{3,}/g, '\n\n').trim();
  return { clean, proposal: title ? { title, premise } : null };
}

async function loadActiveScene() {
  const res = await sql("SELECT * FROM scenes WHERE status='进行中' ORDER BY id DESC LIMIT 1");
  return res.rows[0] || null;
}

async function enterScene(scene) {
  state.scene = scene;
  await renderChat({ forceShell: true });
}

async function exitScene() {
  state.scene = null;
  await renderChat({ forceShell: true });
}

async function createScene(title, premise) {
  await sql('INSERT INTO scenes (title, premise, sync_memory) VALUES (?,?,1)', [title, premise || '']);
  const scene = await loadActiveScene();
  await enterScene(scene);
}

function openNewSceneModal(preset = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  const heading = preset.fromAgent ? '他提议进入一段剧情' : '开启一段剧情';
  back.innerHTML = `<div class="modal">
    <h3>${heading}</h3>
    ${preset.fromAgent ? '<p class="modal-sub">他觉得这段情境用对话难以展开，提议进入剧情模式。标题和设定可以再改，确认后才进入。</p>' : ''}
    <div class="form-row"><label>场次标题</label><input id="scene-title" type="text" placeholder="如：雨夜的阳台" value="${escapeHtml(preset.title || '')}"></div>
    <div class="form-row"><label>开场设定（情境、地点、当下氛围，可留空）</label><textarea id="scene-premise" rows="4" placeholder="他和你现在在哪、正在做什么、气氛如何…">${escapeHtml(preset.premise || '')}</textarea></div>
    <div class="actions">
      <button id="scene-cancel">取消</button>
      <button class="primary" id="scene-ok">进入剧情</button>
    </div></div>`;
  document.querySelector('.app').append(back);
  const close = () => back.remove();
  back.querySelector('#scene-cancel').addEventListener('click', close);
  back.querySelector('#scene-ok').addEventListener('click', async () => {
    const title = back.querySelector('#scene-title').value.trim();
    const premise = back.querySelector('#scene-premise').value.trim();
    if (!title) { toast('给这段剧情起个标题'); return; }
    close();
    await createScene(title, premise);
  });
  setTimeout(() => back.querySelector('#scene-title').focus(), 50);
}

async function toggleSceneSync() {
  if (!state.scene) return;
  const next = state.scene.sync_memory === 1 ? 0 : 1;
  await sql("UPDATE scenes SET sync_memory=?, updated_at=datetime('now','localtime') WHERE id=?", [next, state.scene.id]);
  state.scene = { ...state.scene, sync_memory: next };
  await renderChat({ forceShell: true });
}

async function endScene() {
  if (!state.scene) return;
  await sql("UPDATE scenes SET status='已结束', updated_at=datetime('now','localtime') WHERE id=?", [state.scene.id]);
  state.scene = null;
  await renderChat({ forceShell: true });
}

/* 构造一条聊天记录对应的气泡（他的台词按段落拆多泡），整表渲染与增量追加复用 */
function createChatBubble(r, mine, myPath, hisName, hisPath) {
  const frag = document.createDocumentFragment();
  const kind = r.kind || 'speech';
  const path = mine ? myPath : hisPath;
  const att = parseAttachment(r.attachment_ref);
  const roleLabel = mine ? '我' : (kind === 'action' ? '动作' : '他');
  const avatarLabel = mine ? '我' : hisName;
  const split = !mine && kind !== 'action';
  const parts = split
    ? String(r.content || '').split(/\n\s*\n|\n/).map((s) => s.trim()).filter(Boolean)
    : [String(r.content || '').trim()];
  parts.forEach((part, idx) => {
    const div = document.createElement('div');
    div.className = kind === 'action' ? 'bubble his action' : `bubble ${mine ? 'mine' : 'his'}`;
    const avatarHtml = path
      ? '<img class="b-avatar" alt="' + (mine ? '我' : '他') + '">'
      : `<div class="b-avatar placeholder">${escapeHtml(avatarLabel.slice(0, 1))}</div>`;
    const textHtml = part ? `<div class="b-text">${escapeHtml(part)}</div>` : '';
    const timeHtml = idx === 0 ? `<small class="time">${fmtTime(r.created_at)}</small>` : '';
    div.innerHTML = `${avatarHtml}<div class="b-body"><div class="b-role">${roleLabel}</div>${textHtml}${timeHtml}</div>`;
    if (idx === 0 && att.length) attachMedia(div.querySelector('.b-body'), att);
    const av = div.querySelector('.b-avatar');
    if (av && av.tagName === 'IMG' && path) bindImage(av, path);
    frag.append(div);
  });
  return frag;
}

/* 发送后把自己这条消息增量挂到列表末尾，不整表重绘 */
function appendUserBubble(text, attRef) {
  const list = $('chat-list');
  if (!list) return;
  const myPath = window._myAvatarPath || '';
  const row = { role: 'user', kind: 'speech', content: text, attachment_ref: attRef, created_at: new Date().toISOString() };
  list.append(createChatBubble(row, true, myPath, '', ''));
  list.scrollTop = list.scrollHeight;
}

async function renderChat(opts = {}) {
  const box = $('view-chat');
  const forceShell = !!opts.forceShell;
  let list = $('chat-list');

  let rows;
  if (state.scene) {
    rows = (await sql('SELECT * FROM scene_turns WHERE scene_id=? ORDER BY created_at ASC, id ASC LIMIT 120', [state.scene.id])).rows;
  } else {
    rows = (await sql('SELECT * FROM chat_history ORDER BY created_at ASC, id ASC LIMIT 80')).rows;
  }

  if (!list || forceShell) {
    /* 骨架：输入框、附件托盘/面板、场景条、纪念日丝带；仅首次或场景切换时重建，避免每次收发消息整树刷新 */
    const sceneBar = state.scene ? `
      <div class="scene-bar">
        <div class="scene-meta">
          <b>${escapeHtml(state.scene.title)}</b>
          <span class="scene-sync ${state.scene.sync_memory === 1 ? 'on' : ''}">${state.scene.sync_memory === 1 ? '记忆已同步日常' : '仅剧情存档'}</span>
        </div>
        <div class="scene-ops">
          <button class="ghost small" id="scene-sync-toggle" type="button">${state.scene.sync_memory === 1 ? '断开同步' : '并入日常记忆'}</button>
          <button class="ghost small" id="scene-exit" type="button">退出剧情</button>
          <button class="ghost small danger" id="scene-end" type="button">结束场次</button>
        </div>
      </div>` : '';

    const annivRows = (await sql('SELECT * FROM anniversaries')).rows;
    const soonAnniv = annivRows
      .map((a) => ({ a, dl: daysLeft(a.date, a.repeat) }))
      .filter((x) => x.dl >= 0 && x.dl <= 3)
      .sort((x, y) => x.dl - y.dl);
    const ribbon = soonAnniv.length ? `<div class="anniv-ribbon">${soonAnniv.map(({ a, dl }) =>
      `<span class="ribbon-item">♡ ${escapeHtml(a.name)} · ${dl === 0 ? '就是今天' : `还有 ${dl} 天`}</span>`).join('')}</div>` : '';

    box.replaceChildren();
    box.innerHTML = `
      <section class="panel chat-panel">
        ${ribbon}
        ${sceneBar}
        <div class="chat-list" id="chat-list"></div>
        <div class="attach-tray hidden" id="attach-tray"></div>
        <div class="attach-panel hidden" id="attach-panel"></div>
        <div class="chat-input">
          <button class="ghost small attach-btn" id="chat-attach" type="button" title="附件 / 剧情">＋</button>
          <input id="chat-input" name="chat-input" autocomplete="off" placeholder="在沙发上跟他说点什么…" maxlength="2000">
          <button class="primary" id="chat-send">发送</button>
        </div>
      </section>`;
    list = $('chat-list');

    const shellSettings = await getSettings();
    const panelEl = box.querySelector('.chat-panel');
    if (panelEl) {
      panelEl.dataset.bg = shellSettings.chat_bg || 'default';
      panelEl.dataset.bubble = shellSettings.bubble_style || 'default';
    }
    /* 自定义背景图：授权 URL 铺到聊天气泡区，叠一层遮罩保证文字可读 */
    if (shellSettings.bg_image_path) {
      panelEl?.classList.add('has-bg-image');
      const listEl = box.querySelector('.chat-list');
      try {
        const url = await fileUrl(shellSettings.bg_image_path);
        if (url && listEl) listEl.style.backgroundImage = `url("${url}")`;
      } catch { /* 背景图加载失败回退预设 */ }
    }

    $('chat-send').addEventListener('click', sendChat);
    $('chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    $('chat-attach').addEventListener('click', openAttachMenu);
    const syncBtn = $('scene-sync-toggle');
    if (syncBtn) syncBtn.addEventListener('click', toggleSceneSync);
    const exitBtn = $('scene-exit');
    if (exitBtn) exitBtn.addEventListener('click', exitScene);
    const endBtn = $('scene-end');
    if (endBtn) endBtn.addEventListener('click', endScene);
  }

  const chatSettings = await getSettings();
  const hisName = (chatSettings.character_name || '他').trim();
  const hisPath = window._hisAvatarPath || '';
  const myPath = window._myAvatarPath || '';
  list.replaceChildren();
  rows.forEach((r) => {
    const mine = r.role === 'user';
    list.append(createChatBubble(r, mine, myPath, hisName, hisPath));
  });
  list.scrollTop = list.scrollHeight;
  renderAttachTray();
}

function kindOfFile(file) {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'file';
}

/* ＋功能面板：内联上推，聊天记录区随之压缩（微信式） */
function closeAttachPanel() {
  const p = $('attach-panel');
  if (p) p.classList.add('hidden');
}

function openAttachMenu() {
  const panel = $('attach-panel');
  if (!panel) return;
  if (!panel.classList.contains('hidden')) { closeAttachPanel(); return; }
  panel.innerHTML = `<div class="attach-grid wechat-grid">
    <button class="panel-item" data-act="media" type="button"><span class="attach-icon">📷</span><span class="attach-label">相册 / 拍摄</span></button>
    <button class="panel-item" data-act="file" type="button"><span class="attach-icon">📄</span><span class="attach-label">发送文件</span></button>
    <button class="panel-item" data-act="scene" type="button"><span class="attach-icon">🎭</span><span class="attach-label">${state.scene ? '退出剧情' : '剧情模式'}</span></button>
  </div>`;
  panel.classList.remove('hidden');
  panel.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      closeAttachPanel();
      if (act === 'scene') { toggleSceneEntry(); return; }
      if (!filesSupported()) { toast('当前环境暂不支持文件上传'); return; }
      const accept = act === 'media'
        ? 'image/*,video/*'
        : '.pdf,.doc,.docx,.txt,.md,.zip,.csv';
      pickFiles(accept, true).then((files) => { if (files && files.length) addPendingFiles(files); });
    });
  });
}

async function toggleSceneEntry() {
  if (state.scene) { await exitScene(); return; }
  const active = await loadActiveScene();
  if (active) await enterScene(active); else openNewSceneModal();
}

function addPendingFiles(files) {
  const rest = filesSupported() ? files : [];
  state.pendingFiles.push(...rest);
  renderAttachTray();
}

function renderAttachTray() {
  const tray = $('attach-tray');
  if (!tray) return;
  const pending = state.pendingFiles;
  if (!pending.length) { tray.classList.add('hidden'); tray.innerHTML = ''; return; }
  tray.classList.remove('hidden');
  tray.innerHTML = '';
  pending.forEach((file, idx) => {
    const item = document.createElement('div');
    item.className = 'attach-item';
    let thumb;
    if (kindOfFile(file) === 'image') {
      thumb = `<img class="attach-thumb" src="${URL.createObjectURL(file)}" alt="">`;
    } else if (kindOfFile(file) === 'video') {
      thumb = `<div class="attach-thumb file-thumb">🎬</div>`;
    } else {
      thumb = `<div class="attach-thumb file-thumb">📎</div>`;
    }
    item.innerHTML = `${thumb}<span class="attach-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
      <button class="attach-remove" data-idx="${idx}" type="button" title="移除">×</button>`;
    tray.append(item);
  });
  tray.querySelectorAll('.attach-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.idx);
      state.pendingFiles.splice(i, 1);
      renderAttachTray();
    });
  });
}

/* 把待发附件上传并序列化为 attachment_ref（数组 JSON） */
async function uploadPendingAttachments() {
  if (!state.pendingFiles.length) return null;
  const atts = [];
  for (const file of state.pendingFiles) {
    const kind = kindOfFile(file);
    const safeName = file.name.replace(/[^\w.\-一-龥]/g, '_');
    const path = `chat/${Date.now()}-${safeName}`;
    const rec = await uploadFile(path, file);
    atts.push({ kind, path: rec.path || path, name: file.name });
  }
  state.pendingFiles = [];
  renderAttachTray();
  return JSON.stringify(atts);
}

async function sendChat() {
  const input = $('chat-input');
  const text = input.value.trim();
  if ((!text && !state.pendingFiles.length) || state.sending) return;
  state.sending = true;
  input.disabled = true;
  const sendBtn = $('chat-send');
  sendBtn.disabled = true;

  const inScene = !!state.scene;
  const syncMem = inScene && state.scene.sync_memory === 1;

  let attRef = null;
  try {
    attRef = await uploadPendingAttachments();
  } catch (e) {
    toast('附件上传失败：' + (e.message || '请重试'));
    state.sending = false;
    input.disabled = false;
    sendBtn.disabled = false;
    return;
  }

  if (inScene) {
    await sql('INSERT INTO scene_turns (scene_id, role, kind, content) VALUES (?,?,?,?)', [state.scene.id, 'user', 'speech', text]);
    if (syncMem) await sql('INSERT INTO chat_history (role, content, attachment_ref) VALUES (?,?,?)', ['user', text, attRef]);
  } else {
    await sql('INSERT INTO chat_history (role, content, attachment_ref) VALUES (?,?,?)', ['user', text, attRef]);
  }
  appendUserBubble(text, attRef);

  const list = $('chat-list');
  const loading = document.createElement('div');
  loading.className = 'bubble his loading';
  loading.innerHTML = '<div class="b-role">他</div><div class="b-text typing"><span></span><span></span><span></span></div>';
  list.append(loading);
  list.scrollTop = list.scrollHeight;

  const settings = await getSettings();
  let reply;
  let actions = [];
  if (!resolveConn(settings).base || !resolveConn(settings).model) {
    reply = '（模型接口未配置：先在「设置」里填好 API 地址、密钥和模型名，他才能回复。）';
    loading.remove();
  } else {
    let renderer = null;
    try {
      const messages = await buildMessages(settings, text);
      renderer = streamBubbles(list, window._hisAvatarPath);
      const res = await callModelStream(messages, renderer);
      reply = res.reply || '（接口返回为空）';
      actions = res.actions || [];
      loading.remove();
    } catch (e) {
      if (renderer) renderer.discard();
      try {
        const res = await callModel(settings, text);
        reply = res.reply;
        actions = res.actions || [];
      } catch (e2) {
        reply = '（调用失败：' + describeErr(e2) + '。可在「设置」里检查地址、密钥和模型。）';
      }
      loading.remove();
    }
  }

  let proposal = null;
  if (!inScene) {
    const extracted = extractSceneProposal(reply);
    reply = extracted.clean;
    proposal = extracted.proposal;
  }

  if (inScene) {
    const parts = parseSceneReply(reply);
    for (const p of parts) {
      await sql('INSERT INTO scene_turns (scene_id, role, kind, content) VALUES (?,?,?,?)', [state.scene.id, 'his', p.kind, p.text]);
    }
    if (syncMem) await sql('INSERT INTO chat_history (role, content) VALUES (?,?)', ['assistant', reply]);
  } else {
    await sql('INSERT INTO chat_history (role, content) VALUES (?,?)', ['assistant', reply]);
  }

  /* 自动沉淀：攒够 digest_every 轮后异步整理一次记忆，不打断聊天；剧情未并入日常记忆时不参与沉淀 */
  try {
    if (!inScene || syncMem) {
      const everyRaw = Number(settings.digest_every);
      const every = Number.isFinite(everyRaw) && settings.digest_every !== '' ? everyRaw : 6;
    if (every > 0) {
      const prev = Number((await getSettings()).pending_digest) || 0;
      if (prev + 1 >= every) {
        await saveSettings({ pending_digest: '0' });
        digestMemories(settings).then((r) => {
          if (r.added || r.merged) toast(`已整理记忆：新增 ${r.added} 条 · 合并 ${r.merged} 条`);
        }).catch(() => {});
        /* 主动记录：静默归档健康/学习/待办/日记，不在聊天流剧透 */
        digestActions(settings).catch(() => {});
      } else {
        await saveSettings({ pending_digest: String(prev + 1) });
      }
    }
    }
  } catch { /* 沉淀失败不打断聊天 */ }

  state.sending = false;
  input.value = '';
  input.disabled = false;
  sendBtn.disabled = false;
  await renderChat();
  await handlePendingApprovals(actions);
  renderActionTrail(actions);
  if (proposal && !state.scene) {
    setTimeout(() => openNewSceneModal({ fromAgent: true, title: proposal.title, premise: proposal.premise }), 200);
  }
}

/* ---------------- 记忆库可视化 ---------------- */
const KIND_COLORS = { 事实: '#8fb7d9', 偏好: '#d9b26a', 约定: '#9db98a', 情绪事件: '#e0927c', 注意事项: '#b49bd1' };
const memStars = (n) => { const v = Number(n) || 3; return '★'.repeat(v) + '☆'.repeat(5 - v); };

async function loadMemlib() {
  const res = await sql('SELECT * FROM memory_items ORDER BY pinned DESC, importance DESC, created_at DESC');
  state.cache.memlib = res.rows;
  return res.rows;
}

function tagsOfMem(r) {
  return String(r.tags || '').split(/[,，]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildGraph(rows) {
  const sec = document.createElement('section');
  sec.className = 'panel';
  sec.innerHTML = '<div class="panel-head"><h3>记忆关系图</h3><span class="badge muted">共享标签相连 · 拖动节点可换位 · 点节点定位记忆</span></div>';
  const items = rows.filter((r) => r.status !== '已归档').slice(0, 36);
  if (!items.length) {
    const e = document.createElement('div'); e.className = 'empty'; e.textContent = '暂无可可视化的记忆';
    sec.append(e); return sec;
  }

  const W = 380, H = 360, cx = W / 2, cy = H / 2;
  const kinds = [...new Set(items.map((r) => r.kind))];
  const byKind = {};
  items.forEach((r) => { (byKind[r.kind] = byKind[r.kind] || []).push(r); });
  const clusterAngle = {};
  kinds.forEach((k, i) => { clusterAngle[k] = (i / kinds.length) * 2 * Math.PI - Math.PI / 2; });
  const rand = (id) => { const x = Math.sin(Number(id) * 12.9898) * 43758.5453; return x - Math.floor(x); };

  const nodes = new Map();
  items.forEach((r) => {
    const arr = byKind[r.kind];
    const idx = arr.indexOf(r);
    const base = clusterAngle[r.kind];
    const ccx = cx + 118 * Math.cos(base), ccy = cy + 112 * Math.sin(base);
    const n = arr.length;
    const inner = n > 1 ? 34 : 0;
    const ang = n > 1 ? (idx / n) * 2 * Math.PI : 0;
    const jitter = 6 + rand(r.id) * 10;
    const x = ccx + inner * Math.cos(ang) + jitter * Math.cos(ang + 1.7);
    const y = ccy + inner * Math.sin(ang) + jitter * Math.sin(ang + 1.7);
    const rad = 6 + (Number(r.importance) || 3) * 1.1 + Math.min(Number(r.access_count) || 0, 10) * 0.3;
    nodes.set(r.id, { r, x, y, rad, el: null, circle: null, text: null });
  });

  const edges = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const shared = tagsOfMem(a).filter((t) => tagsOfMem(b).includes(t));
      if (shared.length) edges.push({ aId: a.id, bId: b.id, shared });
    }
  }

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'mem-graph graph-drag');
  svg.style.touchAction = 'none';

  const edgeEls = edges.map((e) => {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('stroke', 'var(--accent)');
    line.setAttribute('stroke-opacity', '0.32');
    line.setAttribute('stroke-width', Math.min(3, e.shared.length));
    svg.append(line);
    return { ...e, line };
  });

  const centerCircle = document.createElementNS(SVG_NS, 'circle');
  centerCircle.setAttribute('cx', cx); centerCircle.setAttribute('cy', cy); centerCircle.setAttribute('r', 18);
  centerCircle.setAttribute('fill', 'var(--card-2)'); centerCircle.setAttribute('stroke', 'var(--line)');
  const centerText = document.createElementNS(SVG_NS, 'text');
  centerText.setAttribute('x', cx); centerText.setAttribute('y', cy + 4);
  centerText.setAttribute('text-anchor', 'middle'); centerText.setAttribute('class', 'node-center');
  centerText.textContent = '记忆';
  svg.append(centerCircle, centerText);

  nodes.forEach((n) => {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'mem-node');
    g.dataset.id = n.r.id;
    const color = KIND_COLORS[n.r.kind] || 'var(--sub)';
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', n.x); circle.setAttribute('cy', n.y); circle.setAttribute('r', n.rad);
    circle.setAttribute('fill', color); circle.setAttribute('fill-opacity', '0.85');
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('x', n.x); text.setAttribute('y', n.y + n.rad + 11);
    text.setAttribute('text-anchor', 'middle'); text.setAttribute('class', 'node-label');
    text.textContent = (n.r.title || '').slice(0, 6);
    g.append(circle, text);
    svg.append(g);
    n.el = g; n.circle = circle; n.text = text;
  });

  const refreshEdges = () => {
    edgeEls.forEach((e) => {
      const a = nodes.get(e.aId), b = nodes.get(e.bId);
      e.line.setAttribute('x1', a.x); e.line.setAttribute('y1', a.y);
      e.line.setAttribute('x2', b.x); e.line.setAttribute('y2', b.y);
    });
  };
  refreshEdges();

  let drag = null;
  const toSvg = (evt) => {
    const rect = svg.getBoundingClientRect();
    return { x: ((evt.clientX - rect.left) / rect.width) * W, y: ((evt.clientY - rect.top) / rect.height) * H };
  };
  svg.addEventListener('pointerdown', (evt) => {
    const g = evt.target.closest('.mem-node');
    if (!g) return;
    const n = nodes.get(Number(g.dataset.id));
    if (!n) return;
    const p = toSvg(evt);
    drag = { n, dx: p.x - n.x, dy: p.y - n.y, moved: false };
    try { svg.setPointerCapture(evt.pointerId); } catch { /* 忽略 */ }
    evt.preventDefault();
  });
  svg.addEventListener('pointermove', (evt) => {
    if (!drag) return;
    const p = toSvg(evt);
    const nx = Math.max(drag.n.rad, Math.min(W - drag.n.rad, p.x - drag.dx));
    const ny = Math.max(drag.n.rad, Math.min(H - drag.n.rad, p.y - drag.dy));
    if (Math.abs(nx - drag.n.x) > 1 || Math.abs(ny - drag.n.y) > 1) drag.moved = true;
    drag.n.x = nx; drag.n.y = ny;
    drag.n.circle.setAttribute('cx', nx); drag.n.circle.setAttribute('cy', ny);
    drag.n.text.setAttribute('x', nx); drag.n.text.setAttribute('y', ny + drag.n.rad + 11);
    refreshEdges();
  });
  const endDrag = () => {
    if (!drag) return;
    const wasMoved = drag.moved, n = drag.n;
    drag = null;
    if (!wasMoved) {
      const el = $('mem-' + n.r.id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1600);
      }
    }
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  sec.append(svg);
  return sec;
}

/* 稳定画像面板：按类型分组展示长期有效的事实 / 喜好 / 注意事项；常驻条目同样可点开编辑 */
function renderProfilePanel(rows, writable = true) {
  const profile = rows.filter((r) => r.status !== '已归档'
    && PROFILE_KINDS.includes(r.kind)
    && (Number(r.pinned) === 1 || (Number(r.importance) || 3) >= 4));
  const sec = document.createElement('section');
  sec.className = 'panel profile-panel';
  sec.innerHTML = `<div class="panel-head"><h3>稳定画像</h3><span class="badge">${profile.length} 条常驻</span></div>`;
  if (!profile.length) {
    const e = document.createElement('div'); e.className = 'empty';
    e.textContent = '高重要度的偏好、事实和注意事项会自动归到这里，作为长期画像常驻上下文。';
    sec.append(e); return sec;
  }
  const byKind = {};
  profile.forEach((r) => (byKind[r.kind] = byKind[r.kind] || []).push(r));
  Object.entries(byKind).forEach(([kind, arr]) => {
    const color = KIND_COLORS[kind] || 'var(--sub)';
    const group = document.createElement('div');
    group.className = 'profile-group';
    group.innerHTML = `<div class="profile-kind" style="color:${color}">${escapeHtml(kind)}</div>`;
    arr.forEach((r) => {
      const item = document.createElement('div');
      item.className = 'profile-item';
      const head = document.createElement('div');
      head.className = 'profile-item-head';
      const title = document.createElement('b');
      title.textContent = r.title;
      head.append(title);
      if (writable) {
        const edit = document.createElement('button');
        edit.className = 'ghost small profile-edit';
        edit.textContent = '✎';
        edit.title = '编辑这条画像';
        edit.addEventListener('click', (e) => { e.stopPropagation(); openForm('memlib', r); });
        head.append(edit);
      }
      item.append(head);
      if (r.content) {
        const p = document.createElement('p');
        p.className = 'sub';
        p.textContent = r.content;
        item.append(p);
      }
      group.append(item);
    });
    sec.append(group);
  });
  return sec;
}

/* 近 8 周记忆强度：每周新增条数柱状 + 当前重要度分布 */
function renderActivityChart(rows) {
  const sec = document.createElement('section');
  sec.className = 'panel';
  sec.innerHTML = '<div class="panel-head"><h3>记忆强度</h3><span class="badge muted">近 8 周新增 · 按重要度分布</span></div>';
  const active = rows.filter((r) => r.status !== '已归档');
  if (!active.length) {
    const e = document.createElement('div'); e.className = 'empty'; e.textContent = '还没有记忆数据。';
    sec.append(e); return sec;
  }
  const now = Date.now();
  const weekMs = 7 * 86400000;
  const buckets = new Array(8).fill(0);
  active.forEach((r) => {
    const t = new Date(r.created_at).getTime();
    if (Number.isNaN(t)) return;
    const ago = Math.floor((now - t) / weekMs);
    if (ago >= 0 && ago < 8) buckets[7 - ago]++;
  });
  const max = Math.max(1, ...buckets);
  const W = 320, H = 90, pad = 8;
  const bw = (W - pad * 2) / 8;
  const bars = buckets.map((v, i) => {
    const h = (v / max) * (H - 28);
    const x = pad + i * bw + bw * 0.25;
    const y = H - 16 - h;
    return `<rect x="${x}" y="${y}" width="${bw * 0.5}" height="${h}" rx="3" fill="var(--accent)" fill-opacity="${0.45 + 0.55 * (v / max)}"/>${v ? `<text x="${x + bw * 0.25}" y="${y - 4}" text-anchor="middle" class="node-label">${v}</text>` : ''}`;
  }).join('');
  const impDist = [1, 2, 3, 4, 5].map((n) => active.filter((r) => (Number(r.importance) || 3) === n).length);
  const impMax = Math.max(1, ...impDist);
  const impBars = impDist.map((v, i) => {
    const w = (v / impMax) * 150;
    return `<div class="imp-row"><span class="imp-star">${'★'.repeat(i + 1)}</span><div class="imp-track"><div class="imp-fill" style="width:${w}px"></div></div><span class="imp-num">${v}</span></div>`;
  }).join('');
  sec.innerHTML += `<svg viewBox="0 0 ${W} ${H}" class="mem-graph activity-bars">${bars}</svg><div class="imp-dist">${impBars}</div>`;
  return sec;
}

async function openMemDetail(r) {
  const settings0 = await getSettings();
  const hisName = (settings0.character_name || '他').trim();
  const body = $('mem-detail-body');
  const color = KIND_COLORS[r.kind] || 'var(--sub)';
  const tags = (r.tags || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
  const tagHtml = [
    r.kind ? `<span class="badge kind" style="color:${color};border-color:${color}">${escapeHtml(r.kind)}</span>` : '',
    r.emotion_tag ? `<span class="badge warn">${escapeHtml(r.emotion_tag)}</span>` : '',
    r.pain_tag ? `<span class="badge danger">${escapeHtml(r.pain_tag)}</span>` : '',
    ...tags.map((t) => `<span class="tag mini">${escapeHtml(t)}</span>`),
  ].join('');
  const meta = [r.date || fmtTime(r.created_at)];
  if (Number(r.pinned) === 1) meta.push('珍藏');
  if (r.updated_at && r.created_at && r.updated_at !== r.created_at) meta.push('你已修改');
  body.innerHTML = `
    <div class="mem-detail-tags">${tagHtml}</div>
    <h3 class="mem-detail-title">${escapeHtml(r.title)}</h3>
    <div class="mem-detail-sign"><span class="b-avatar placeholder">${escapeHtml(hisName.slice(0, 1))}</span><span>${escapeHtml(hisName)} 的记忆</span></div>
    ${r.content ? `<p class="mem-detail-text">${escapeHtml(r.content)}</p>` : '<p class="sub">（没有留下详情）</p>'}
    <div class="mem-detail-meta">${meta.map(escapeHtml).join(' · ')}</div>
    <div class="mem-detail-ops">
      <button class="ghost" id="mem-detail-back" type="button">‹ 返回</button>
      <button class="primary" id="mem-detail-edit" type="button">修改这枚记忆</button>
      <button class="ghost danger" id="mem-detail-del" type="button">删除</button>
    </div>`;
  $('mem-modal').classList.remove('hidden');
  $('mem-detail-back').onclick = closeMemDetail;
  $('mem-detail-edit').onclick = () => { closeMemDetail(); openForm('memlib', r); };
  $('mem-detail-del').onclick = () => { closeMemDetail(); deleteRecord('memlib', r); };
}
function closeMemDetail() { const m = $('mem-modal'); if (m) m.classList.add('hidden'); }

function memCard(r, writable) {
  const card = document.createElement('div');
  card.className = 'card mem-card clickable';
  card.id = 'mem-' + r.id;
  const color = KIND_COLORS[r.kind] || 'var(--sub)';
  const tags = (r.tags || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
  card.innerHTML = `
    <div class="card-main">
      <div class="mem-title-row">
        <b>${escapeHtml(r.title)}</b>
        <span class="badge kind" style="color:${color};border-color:${color}">${escapeHtml(r.kind)}</span>
        ${Number(r.pinned) === 1 ? '<span class="badge">📌 置顶</span>' : ''}
      </div>
      <div class="mem-stars" style="color:var(--accent)">${memStars(r.importance)}</div>
      ${r.content ? `<p class="sub">${escapeHtml(r.content)}</p>` : ''}
      <div class="mem-meta">
        ${r.emotion_tag ? `<span class="badge warn">${escapeHtml(r.emotion_tag)}</span>` : ''}
        ${r.pain_tag ? `<span class="badge danger">${escapeHtml(r.pain_tag)}</span>` : ''}
        ${tags.map((t) => `<span class="tag mini">${escapeHtml(t)}</span>`).join('')}
      </div>
      <small class="time">被引用 ${Number(r.access_count) || 0} 次 · ${r.last_accessed ? '最近提及 ' + fmtTime(r.last_accessed) : fmtTime(r.created_at)}</small>
    </div>
    <div class="card-ops"></div>`;
  const ops = card.querySelector('.card-ops');
  if (writable) {
    const edit = document.createElement('button');
    edit.className = 'ghost small'; edit.textContent = '✎';
    edit.title = '编辑';
    edit.addEventListener('click', (e) => { e.stopPropagation(); openForm('memlib', r); });
    const pin = document.createElement('button');
    pin.className = 'ghost small'; pin.textContent = Number(r.pinned) === 1 ? '取消置顶' : '📌 置顶';
    pin.addEventListener('click', async (e) => {
      e.stopPropagation();
      await sql('UPDATE memory_items SET pinned = ? WHERE id = ?', [Number(r.pinned) === 1 ? 0 : 1, r.id]);
      renderMemory();
    });
    const arch = document.createElement('button');
    arch.className = 'ghost small';
    arch.textContent = r.status === '已归档' ? '恢复' : '归档';
    arch.addEventListener('click', async (e) => {
      e.stopPropagation();
      await sql('UPDATE memory_items SET status = ? WHERE id = ?', [r.status === '已归档' ? '进行中' : '已归档', r.id]);
      renderMemory();
    });
    const del = document.createElement('button');
    del.className = 'ghost small danger'; del.textContent = '🗑';
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteRecord('memlib', r); });
    ops.append(edit, pin, arch, del);
  }
  card.addEventListener('click', () => openMemDetail(r));
  return card;
}

async function onManualDigest() {
  const settings = await getSettings();
  if (!resolveConn(settings).base || !resolveConn(settings).model) { toast('模型接口未配置，先在设置里填好 API 地址和模型'); return; }
  toast('正在从对话整理记忆…');
  try {
    const r = await digestMemories(settings);
    await digestActions(settings);
    if (r.empty && !r.added && !r.merged) toast('本轮对话没提炼出可长期记住的内容');
    else toast(`整理完成：新增 ${r.added} 条 · 合并 ${r.merged} 条`);
    renderMemory();
  } catch (e) { toast('整理失败：' + describeErr(e)); }
}

async function onManualSummary() {
  const settings = await getSettings();
  if (!resolveConn(settings).base || !resolveConn(settings).model) { toast('模型接口未配置，先在设置里填好 API 地址和模型'); return; }
  toast('正在整理阶段小结…');
  try {
    const r = await generateSummary(settings);
    toast(r.saved ? '阶段小结已生成 ✓' : '对话还太少，先多聊一些再小结');
    renderMemory();
  } catch (e) { toast('小结失败：' + describeErr(e)); }
}

async function renderSummaries() {
  const res = await sql('SELECT * FROM memory_summaries ORDER BY created_at DESC, id DESC');
  const rows = res.rows;
  const sec = document.createElement('section');
  sec.className = 'panel';
  sec.innerHTML = `<div class="panel-head"><h3>阶段小结</h3><span class="badge">${rows.length}</span></div>`;
  if (!rows.length) {
    const e = document.createElement('div'); e.className = 'empty';
    e.textContent = '把较早的对话压缩成小结留底；点上方「生成阶段小结」，或攒够对话后自动沉淀。';
    sec.append(e); return sec;
  }
  rows.forEach((r) => {
    const card = document.createElement('div');
    card.className = 'card mem-card summary-card';
    card.innerHTML = `<div class="card-main"><div class="mem-title-row"><b>${escapeHtml(r.period_label || '小结')}</b></div>
      <p class="sub">${escapeHtml(r.content || '')}</p><small class="time">${fmtTime(r.created_at)}</small></div>`;
    sec.append(card);
  });
  return sec;
}

async function renderMemory() {
  const box = $('view-memory');
  box.replaceChildren();

  const allRows = await loadMemlib();
  const writable = canWrite('memlib');
  const settings0 = await getSettings();
  const hisName = (settings0.character_name || 'tony').trim();
  const hisPath = settings0.avatar_path || window._hisAvatarPath || '';

  const hero = document.createElement('section');
  hero.className = 'panel memory-hero';
  hero.innerHTML = `<div class="memory-hero-kicker">A CONSTELLATION OF US</div>
    <h2>被记住的你</h2>
    <p class="sub">${escapeHtml(hisName)} 眼中的珍贵片段 · ${allRows.length} 枚</p>`;
  box.append(hero);

  /* 搜索 + 分类筛选 */
  const filterBar = document.createElement('div');
  filterBar.className = 'mem-filter-bar';
  const search = document.createElement('input');
  search.className = 'mem-search';
  search.type = 'search';
  search.placeholder = '搜标题、内容或标签…';
  search.value = state.memQuery;
  search.addEventListener('input', () => { state.memQuery = search.value.trim(); state.memPage = 1; renderMemory(); });
  const chips = document.createElement('div');
  chips.className = 'mem-chips';
  ['全部', ...Object.keys(KIND_COLORS)].forEach((k) => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'mem-chip' + (state.memKind === k ? ' active' : '');
    c.textContent = k;
    c.addEventListener('click', () => { state.memKind = k; state.memPage = 1; renderMemory(); });
    chips.append(c);
  });
  filterBar.append(search, chips);
  box.append(filterBar);

  if (writable) {
    const tools = document.createElement('div');
    tools.className = 'list-head memory-tools';
    const add = document.createElement('button');
    add.className = 'primary small'; add.textContent = '＋ 新增记忆';
    add.addEventListener('click', () => openForm('memlib', null));
    const digest = document.createElement('button');
    digest.className = 'ghost small'; digest.textContent = '⟳ 整理近期对话';
    digest.addEventListener('click', onManualDigest);
    const summary = document.createElement('button');
    summary.className = 'ghost small'; summary.textContent = '✎ 生成阶段小结';
    summary.addEventListener('click', onManualSummary);
    tools.append(add, digest, summary);
    box.append(tools);
  }

  const q = state.memQuery.toLowerCase();
  const rows = allRows.filter((r) => {
    if (state.memKind !== '全部' && r.kind !== state.memKind) return false;
    if (!q) return true;
    const hay = [r.title, r.content, r.tags, r.emotion_tag, r.pain_tag].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });

  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = allRows.length ? '没有匹配的记忆，换个分类或关键词试试。' : '还没有记忆。聊过的内容会自动沉淀到这里，也可以手动新增第一条。';
    box.append(empty);
    return;
  }

  const PAGE_SIZE = 12;
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  if (state.memPage > totalPages) state.memPage = totalPages;
  if (state.memPage < 1) state.memPage = 1;
  const pageRows = rows.slice((state.memPage - 1) * PAGE_SIZE, state.memPage * PAGE_SIZE);

  const stage = document.createElement('div');
  stage.className = 'mem-orbit';

  const center = document.createElement('div');
  center.className = 'orbit-center';
  center.innerHTML = hisPath
    ? '<img class="orbit-center-img" alt="' + escapeHtml(hisName) + '">'
    : `<div class="orbit-center-placeholder">${escapeHtml(hisName.slice(0, 1))}</div>`;
  if (hisPath) {
    const img = center.querySelector('.orbit-center-img');
    if (img) bindImage(img, hisPath);
  }
  const centerName = document.createElement('div');
  centerName.className = 'orbit-center-name';
  centerName.textContent = hisName;
  center.append(centerName);
  stage.append(center);

  const denom = pageRows.length;
  pageRows.forEach((r, i) => {
    const angle = (i / denom) * 2 * Math.PI - Math.PI / 2;
    const x = 50 + 37.5 * Math.cos(angle);
    const y = 50 + 37.5 * Math.sin(angle);
    const color = KIND_COLORS[r.kind] || 'var(--sub)';
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'orbit-dot';
    dot.style.left = x + '%';
    dot.style.top = y + '%';
    dot.style.setProperty('--dot-color', color);
    dot.title = r.title || '';
    dot.innerHTML = `<span class="orbit-dot-label">${escapeHtml((r.title || '').slice(0, 2))}</span>`;
    dot.addEventListener('click', () => openMemDetail(r));
    stage.append(dot);
  });
  box.append(stage);

  /* 紧凑列表：完整标题逐条可见，便于查找、核对与管理 */
  const list = document.createElement('div');
  list.className = 'mem-manage-list';
  pageRows.forEach((r) => {
    const color = KIND_COLORS[r.kind] || 'var(--sub)';
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mem-manage-item';
    const meta = [r.kind, r.emotion_tag, r.pain_tag].filter(Boolean).join(' · ');
    const date = r.created_at ? ' · ' + fmtTime(r.created_at) : '';
    item.innerHTML = `
      <span class="mem-dot" style="--dot-color:${color}"></span>
      <span class="mem-manage-main">
        <span class="mem-manage-title">${escapeHtml(r.title || '（无标题）')}</span>
        <span class="mem-manage-meta">${escapeHtml(meta)}${date}</span>
      </span>`;
    item.addEventListener('click', () => openMemDetail(r));
    list.append(item);
  });
  box.append(list);

  if (totalPages > 1) {
    const pager = document.createElement('div');
    pager.className = 'pager';
    const prev = document.createElement('button');
    prev.className = 'ghost small'; prev.textContent = '‹ 上一页';
    prev.disabled = state.memPage <= 1;
    prev.addEventListener('click', () => { state.memPage--; renderMemory(); });
    const info = document.createElement('span');
    info.className = 'pager-info'; info.textContent = `${state.memPage} / ${totalPages}`;
    const next = document.createElement('button');
    next.className = 'ghost small'; next.textContent = '下一页 ›';
    next.disabled = state.memPage >= totalPages;
    next.addEventListener('click', () => { state.memPage++; renderMemory(); });
    pager.append(prev, info, next);
    box.append(pager);
  }
}

/* 人设自我修改：提议先入待确认表，用户点头后才写入底层人设，不开放直接自改 */
async function addPersonaProposal(proposal, reason) {
  if (!proposal) return;
  await sql('INSERT INTO persona_proposals (proposal, reason) VALUES (?,?)', [proposal, reason || '']);
}

async function approveProposal(id) {
  const res = await sql('SELECT * FROM persona_proposals WHERE id = ?', [id]);
  const p = res.rows[0];
  if (!p) return;
  const settings = await getSettings();
  const merged = (settings.system_prompt || '')
    + '\n【他提议并经你确认的自我调整】\n' + p.proposal + (p.reason ? `\n理由：${p.reason}` : '');
  await saveSettings({ system_prompt: merged });
  await sql("UPDATE persona_proposals SET status='approved', resolved_at=datetime('now','localtime') WHERE id=?", [id]);
  toast('已采纳并写入人设 ✓');
  renderSettings();
}

async function rejectProposal(id) {
  await sql("UPDATE persona_proposals SET status='rejected', resolved_at=datetime('now','localtime') WHERE id=?", [id]);
  renderSettings();
}

async function renderPersonaProposals(box) {
  const res = await sql('SELECT * FROM persona_proposals WHERE status = ? ORDER BY created_at DESC', ['pending']);
  const sec = document.createElement('section');
  sec.className = 'panel';
  sec.innerHTML = `<div class="panel-head"><h3>待确认的人设调整</h3><span class="badge muted">他提议改自己的性格 / 设定，需你点头才生效</span></div>`;
  if (!res.rows.length) {
    const e = document.createElement('div'); e.className = 'empty';
    e.textContent = '还没有待确认的提议。他若想调整自己，会先放在这里，由你决定要不要写进人设。';
    sec.append(e); box.append(sec); return;
  }
  res.rows.forEach((p) => {
    const card = document.createElement('div');
    card.className = 'card diary-card';
    card.innerHTML = `<div class="card-main">
      <p class="sub">${escapeHtml(p.proposal)}</p>
      ${p.reason ? `<p class="sub advice">理由：${escapeHtml(p.reason)}</p>` : ''}
      <small class="time">${fmtTime(p.created_at)}</small>
    </div>`;
    const ops = document.createElement('div'); ops.className = 'card-ops';
    const ok = document.createElement('button'); ok.className = 'primary small'; ok.textContent = '采纳';
    ok.addEventListener('click', () => approveProposal(p.id));
    const no = document.createElement('button'); no.className = 'ghost small danger'; no.textContent = '拒绝';
    no.addEventListener('click', () => rejectProposal(p.id));
    ops.append(ok, no);
    card.append(ops);
    sec.append(card);
  });
  box.append(sec);
}

/* ---------------- 权限白名单面板（三档） ---------------- */
function renderPermPanel(container, perm) {
  container.replaceChildren();
  const head = document.createElement('div');
  head.className = 'perm-head';
  head.innerHTML = '<div class="panel-head"><h3>放权白名单</h3><span class="badge muted">他能改什么 · 三档清单 · 每项可开关、可调档位</span></div>'
    + '<p class="sub">后续新增的功能会自动登记到这份清单里。「可改但要问我」的项目，他先提议、你点头才落库；「不能改」的项目锁着碰不到。</p>';
  container.append(head);

  PERMISSION_TIERS.forEach((tier) => {
    const items = PERMISSION_ITEMS.filter((it) => perm[it.key].tier === tier.key);
    const sec = document.createElement('div');
    sec.className = `perm-tier tier-${tier.key}`;
    sec.innerHTML = `<div class="perm-tier-head"><b>${tier.label}</b><span class="sub">${tier.desc}</span></div>`;
    const list = document.createElement('div');
    list.className = 'perm-items';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '这一档暂时没有项目。';
      list.append(empty);
    }
    items.forEach((it) => {
      const cur = perm[it.key];
      const row = document.createElement('div');
      row.className = 'perm-item' + (cur.on ? '' : ' off');
      const tierOpts = PERMISSION_TIERS.map((t) =>
        `<option value="${t.key}" ${t.key === cur.tier ? 'selected' : ''}>${t.label}</option>`).join('');
      row.innerHTML = `
        <label class="perm-switch" title="${cur.on ? '收回这项放权' : '放开这项放权'}">
          <input type="checkbox" class="perm-on" ${cur.on ? 'checked' : ''}>
        </label>
        <div class="perm-info"><b>${escapeHtml(it.label)}</b><p class="sub">${escapeHtml(it.desc)}</p></div>
        <select class="perm-tier-sel" title="调整档位">${tierOpts}</select>`;
      const onBox = row.querySelector('.perm-on');
      const tierSel = row.querySelector('.perm-tier-sel');
      onBox.addEventListener('change', async () => {
        await savePermission(it.key, { on: onBox.checked });
        toast(onBox.checked ? `已放开「${it.label}」` : `已收回「${it.label}」`);
        const fresh = readPermissions(await getSettings());
        renderPermPanel(container, fresh);
      });
      tierSel.addEventListener('change', async () => {
        await savePermission(it.key, { tier: tierSel.value });
        toast(`「${it.label}」已调整档位 ✓`);
        const fresh = readPermissions(await getSettings());
        renderPermPanel(container, fresh);
      });
      list.append(row);
    });
    sec.append(list);
    container.append(sec);
  });
}

/* ---------------- 连接与模型：三级档案界面 ---------------- */
async function updateProfile(name, mut) {
  const prev = await getSettings();
  const profiles = readProfiles(prev);
  const idx = profiles.findIndex((x) => x.name === name);
  if (idx < 0) return;
  profiles[idx] = mut(profiles[idx]);
  await saveSettings({ api_profiles: JSON.stringify(profiles) });
}

async function renderConnPanel(pane, s) {
  const profiles = readProfiles(s);
  const active = s.active_profile || '';
  const backToList = () => { state.connView = 'list'; state.connProfile = null; renderSettings(); };

  /* 三级 · 档案列表：只展示档案名，不展开详情 */
  if (state.connView === 'list') {
    const head = document.createElement('div');
    head.className = 'conn-subhead';
    head.innerHTML = '<h4>连接档案</h4><span class="sub">选一个档案查看已拉取的模型，或新建一条中转站连接</span>';
    pane.append(head);

    if (!profiles.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有保存的连接档案。点下方「新建连接」填中转站地址、密钥并拉取模型。';
      pane.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'conn-profile-list';
      profiles.forEach((p) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'conn-profile-row' + (p.name === active ? ' active' : '');
        const models = profileModels(p);
        row.innerHTML = `<span class="conn-profile-name">${escapeHtml(p.name)}</span>
          <span class="conn-profile-meta">${models.length ? models.length + ' 个模型' : '未拉取模型'}${p.name === active ? ' · 使用中' : ''}</span>
          <span class="conn-profile-arrow">›</span>`;
        row.addEventListener('click', () => { state.connProfile = p.name; state.connView = 'profile'; renderSettings(); });
        list.append(row);
      });
      pane.append(list);
    }

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'primary small conn-new-btn';
    newBtn.textContent = '＋ 新建连接 / 拉取新模型';
    newBtn.addEventListener('click', () => { state.connView = 'new'; renderSettings(); });
    pane.append(newBtn);
    return;
  }

  /* 三级 · 档案详情：选择该档案当前使用的模型 */
  if (state.connView === 'profile') {
    const p = profiles.find((x) => x.name === state.connProfile);
    if (!p) { backToList(); return; }
    const models = profileModels(p);

    const back = document.createElement('button');
    back.type = 'button'; back.className = 'ghost small conn-back';
    back.textContent = '‹ 返回档案列表';
    back.addEventListener('click', backToList);
    pane.append(back);

    const title = document.createElement('div');
    title.className = 'conn-detail-title';
    title.innerHTML = `<h4>${escapeHtml(p.name)}</h4>${p.name === active ? '<span class="badge accent">使用中</span>' : ''}`;
    pane.append(title);

    const modelSec = document.createElement('div');
    modelSec.className = 'form-row conn-model-sec';
    modelSec.innerHTML = '<label>使用的模型（从已拉取的模型里选一个当前对话用）</label>';
    const modelList = document.createElement('div');
    modelList.className = 'conn-model-list';

    if (!models.length) {
      const hint = document.createElement('p'); hint.className = 'sub'; hint.textContent = '这个档案还没有拉取模型，点下方「拉取模型」从中转站获取。';
      modelList.append(hint);
    } else {
      models.forEach((m) => {
        const item = document.createElement('label');
        item.className = 'conn-model-item' + (m === p.model ? ' checked' : '');
        item.innerHTML = `<input type="radio" name="conn-model" ${m === p.model ? 'checked' : ''}> <span>${escapeHtml(m)}</span>`;
        item.querySelector('input').addEventListener('change', async () => {
          await updateProfile(p.name, (cur) => ({ ...cur, model: m }));
          renderSettings();
        });
        modelList.append(item);
      });
    }
    modelSec.append(modelList);
    pane.append(modelSec);

    const fetchBtn = document.createElement('button');
    fetchBtn.type = 'button'; fetchBtn.className = 'ghost small';
    fetchBtn.textContent = '拉取模型';
    fetchBtn.addEventListener('click', async () => {
      fetchBtn.disabled = true; fetchBtn.textContent = '拉取中…';
      try {
        const list = await fetchModelList(p.base, p.key);
        const merged = [...new Set([...models, ...list])];
        await updateProfile(p.name, (cur) => ({ ...cur, models: merged, model: cur.model || merged[0] || '' }));
        toast(`已拉取 ${list.length} 个模型 ✓`);
        renderSettings();
      } catch (e) {
        toast('拉取失败：' + describeErr(e));
        fetchBtn.disabled = false; fetchBtn.textContent = '拉取模型';
      }
    });
    pane.append(fetchBtn);

    const adv = document.createElement('details');
    adv.className = 'conn-advanced';
    adv.innerHTML = '<summary>中转站地址与密钥</summary>';
    adv.innerHTML += `<div class="form-row"><label>地址</label><input type="text" id="prof-base" value="${escapeHtml(p.base || '')}"></div>
      <div class="form-row"><label>密钥</label><input type="password" id="prof-key" value="${escapeHtml(p.key || '')}"></div>`;
    const saveConn = document.createElement('button');
    saveConn.type = 'button'; saveConn.className = 'ghost small';
    saveConn.textContent = '保存地址 / 密钥';
    saveConn.addEventListener('click', async () => {
      const base = adv.querySelector('#prof-base').value.trim();
      const key = adv.querySelector('#prof-key').value.trim();
      await updateProfile(p.name, (cur) => ({ ...cur, base, key }));
      toast('连接信息已保存 ✓'); renderSettings();
    });
    adv.append(saveConn);
    pane.append(adv);

    const ops = document.createElement('div');
    ops.className = 'actions';
    const useBtn = document.createElement('button');
    useBtn.type = 'button'; useBtn.className = 'ghost small';
    useBtn.textContent = p.name === active ? '当前使用中' : '设为当前使用';
    useBtn.disabled = p.name === active;
    useBtn.addEventListener('click', async () => { await saveSettings({ active_profile: p.name }); await renderChat(); renderSettings(); });
    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'ghost small danger';
    delBtn.textContent = '删除档案';
    delBtn.addEventListener('click', async () => {
      const ok = await confirmDialog(`确定删除档案「${p.name}」吗？仅删除保存的配置，不影响聊天记录。`, '删除档案');
      if (!ok) return;
      const rest = readProfiles(await getSettings()).filter((x) => x.name !== p.name);
      await saveSettings({ api_profiles: JSON.stringify(rest), active_profile: active === p.name ? '' : active });
      toast('档案已删除'); renderSettings();
    });
    ops.append(useBtn, delBtn);
    pane.append(ops);
    return;
  }

  /* 三级 · 新建连接：填地址密钥，拉取模型并多选保存 */
  if (state.connView === 'new') {
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'ghost small conn-back';
    back.textContent = '‹ 取消，返回档案列表';
    back.addEventListener('click', backToList);
    pane.append(back);

    const nameRow = document.createElement('div');
    nameRow.className = 'form-row';
    nameRow.innerHTML = '<label>档案名称</label><input type="text" id="new-name" placeholder="如：摇光主站、备用中转 A">';
    const baseRow = document.createElement('div');
    baseRow.className = 'form-row';
    baseRow.innerHTML = '<label>API 地址（OpenAI 兼容）</label><input type="text" id="new-base" placeholder="https://api.openai.com/v1">';
    const keyRow = document.createElement('div');
    keyRow.className = 'form-row';
    keyRow.innerHTML = '<label>API 密钥</label><input type="password" id="new-key" autocomplete="new-password">';
    pane.append(nameRow, baseRow, keyRow);

    const fetchBtn = document.createElement('button');
    fetchBtn.type = 'button'; fetchBtn.className = 'ghost small';
    fetchBtn.textContent = '拉取模型';
    const modelBox = document.createElement('div');
    modelBox.className = 'conn-model-list conn-new-models';
    let picked = [];

    fetchBtn.addEventListener('click', async () => {
      const base = $('#new-base').value.trim();
      const key = $('#new-key').value.trim();
      if (!base || !key) { toast('请先填地址和密钥再拉取模型'); return; }
      fetchBtn.disabled = true; fetchBtn.textContent = '拉取中…';
      try {
        const list = await fetchModelList(base, key);
        picked = list.slice();
        modelBox.replaceChildren();
        list.forEach((m) => {
          const item = document.createElement('label');
          item.className = 'conn-model-item checked';
          item.innerHTML = `<input type="checkbox" checked> <span>${escapeHtml(m)}</span>`;
          item.querySelector('input').addEventListener('change', (e) => {
            picked = e.target.checked ? [...new Set([...picked, m])] : picked.filter((x) => x !== m);
          });
          modelBox.append(item);
        });
        toast(`已拉取 ${list.length} 个模型，勾选要保存的模型 ✓`);
      } catch (e) {
        toast('拉取失败：' + describeErr(e));
      } finally {
        fetchBtn.disabled = false; fetchBtn.textContent = '拉取模型';
      }
    });
    pane.append(fetchBtn, modelBox);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button'; saveBtn.className = 'primary small';
    saveBtn.textContent = '保存新档案';
    saveBtn.addEventListener('click', async () => {
      const name = $('#new-name').value.trim();
      const base = $('#new-base').value.trim();
      const key = $('#new-key').value.trim();
      if (!name) { toast('请填写档案名称'); return; }
      if (!base || !key) { toast('请填写地址和密钥'); return; }
      const prev = await getSettings();
      const exist = readProfiles(prev);
      if (exist.some((x) => x.name === name)) { toast('已存在同名档案'); return; }
      const model = picked[0] || '';
      exist.push({ name, base, key, models: picked, model });
      await saveSettings({ api_profiles: JSON.stringify(exist), active_profile: name });
      toast('新档案已保存 ✓');
      backToList();
    });
    pane.append(saveBtn);
  }
}

async function renderSettings() {
  const box = $('view-settings');
  const s = await getSettings();
  const perm = readPermissions(s);
  box.replaceChildren();

  const panel = document.createElement('section');
  panel.className = 'panel settings-panel';
  const roleLabel = isRoot() ? '管理员 · 全部功能' : '日常 · 核心规则只读';
  panel.innerHTML = `<div class="panel-head"><h3>布置与设置</h3><span class="badge ${isRoot() ? '' : 'muted'}">${roleLabel}</span></div>
    <p class="sub">配置保存在本应用数据库；先选一个分类，再进去填详细设置。</p>`;

  /* ---- 一级：分组列表 ---- */
  if (!state.settingsGroup) {
    const list = document.createElement('div');
    list.className = 'settings-list';
    SETTING_GROUPS.forEach((g) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'settings-row';
      row.innerHTML = `<span class="settings-row-icon">${g.icon}</span>
        <span class="settings-row-main"><span class="settings-row-label">${escapeHtml(g.label)}</span><span class="settings-row-desc">${escapeHtml(g.desc)}</span></span>
        <span class="settings-row-arrow">›</span>`;
      row.addEventListener('click', () => { state.settingsGroup = g.key; renderSettings(); });
      list.append(row);
    });
    panel.append(list);
    box.append(panel);
    return;
  }

  const g = SETTING_GROUPS.find((x) => x.key === state.settingsGroup) || SETTING_GROUPS[0];

  /* ---- 二级：返回栏 + 标题 + 当前组详情 ---- */
  const head = document.createElement('div');
  head.className = 'settings-detail-head';
  head.innerHTML = `<button class="ghost small" id="settings-back" type="button">← 返回</button><h3>${escapeHtml(g.label)}</h3>`;
  panel.append(head);

  const pane = document.createElement('div');
  pane.className = 'settings-pane';
  panel.append(pane);

  /* 单个设置字段 */
  const buildField = (f) => {
    const wrap = document.createElement('div');
    wrap.className = 'form-row';
    const label = document.createElement('label');
    label.textContent = f.label;
    let el;
    if (f.type === 'checkbox') {
      el = document.createElement('input');
      el.type = 'checkbox';
      el.id = 'set-' + f.key;
      el.checked = String(s[f.key]) === '1';
      wrap.append(label, el);
      return wrap;
    }
    if (f.type === 'textarea') {
      el = document.createElement('textarea');
      el.rows = 5;
      el.autocomplete = 'off';
    } else if (f.type === 'model') {
      el = document.createElement('select');
      el.id = 'set-' + f.key;
      fillModelSelect(el, s[f.key], readRecentModels(s), state.fetchedModels);
      const row = document.createElement('div');
      row.className = 'model-row';
      row.append(el);
      const fetchBtn = document.createElement('button');
      fetchBtn.className = 'ghost small';
      fetchBtn.id = 'fetch-models';
      fetchBtn.type = 'button';
      fetchBtn.textContent = '拉取模型';
      row.append(fetchBtn);
      wrap.append(label, row);
      return wrap;
    } else if (f.type === 'select') {
      el = document.createElement('select');
      el.id = 'set-' + f.key;
      (f.options || []).forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.label;
        el.append(opt);
      });
      el.value = s[f.key] || f.options[0].value;
      wrap.append(label, el);
      return wrap;
    } else {
      el = document.createElement('input');
      el.type = f.type === 'password' ? 'password' : f.type === 'date' ? 'date' : 'text';
      el.autocomplete = f.type === 'password' ? 'new-password' : 'off';
    }
    el.id = 'set-' + f.key;
    el.value = s[f.key] ?? '';
    if (f.placeholder) el.placeholder = f.placeholder;
    wrap.append(label, el);
    return wrap;
  };

  SETTING_FIELDS.forEach((f) => {
    if (f.category !== g.key) return;
    if (['api_base', 'api_key', 'api_model'].includes(f.key)) return; // 连接三字段由三级档案界面处理
    const isPwdField = f.key === 'root_password' || f.key === 'visitor_password';
    if (isPwdField && !isRoot()) return;
    pane.append(buildField(f));
  });

  /* 角色与关系：双方头像 + 人设卡文件 + 待确认提议 */
  if (g.key === 'relation') {
    const hisRow = document.createElement('div');
    hisRow.className = 'form-row avatar-row';
    hisRow.innerHTML = `<label>他的头像（顶栏与聊天气泡显示）</label>
      <div class="avatar-edit">
        <img id="avatar-preview" class="avatar-preview" alt="他的头像">
        <button class="ghost small" id="avatar-upload" type="button">上传头像</button>
      </div>`;
    const myRow = document.createElement('div');
    myRow.className = 'form-row avatar-row';
    myRow.innerHTML = `<label>我的头像（聊天气泡右侧显示）</label>
      <div class="avatar-edit">
        <img id="my-avatar-preview" class="avatar-preview" alt="我的头像">
        <button class="ghost small" id="my-avatar-upload" type="button">上传头像</button>
      </div>`;
    pane.append(hisRow, myRow);

    const personaFile = document.createElement('div');
    personaFile.className = 'actions';
    personaFile.innerHTML = '<button class="ghost small" id="persona-file">从文件填人人设卡（.txt / .md）</button>';
    pane.append(personaFile);
    await renderPersonaProposals(pane);
  }

  /* 故事书：复用世界书条目列表（新增 / 编辑 / 导入 / 导出） */
  if (g.key === 'worldbook') {
    const wbBox = document.createElement('div');
    wbBox.id = 'settings-worldbook';
    pane.append(wbBox);
    await renderList('worldbook', wbBox);
  }

  /* 连接与模型：三级档案导航（档案列表 → 档案详情 / 新建连接） */
  if (g.key === 'model') {
    await renderConnPanel(pane, s);
  }

  /* 聊天外观：自定义背景图 */
  if (g.key === 'appearance') {
    const bgRow = document.createElement('div');
    bgRow.className = 'form-row avatar-row';
    bgRow.innerHTML = `<label>聊天背景图（上传后覆盖预设；清除后回到预设背景）</label>
      <div class="avatar-edit">
        <img id="bg-preview" class="avatar-preview bg-preview" alt="背景图预览">
        <button class="ghost small" id="bg-upload" type="button">上传背景图</button>
        <button class="ghost small danger" id="bg-clear" type="button">清除背景图</button>
      </div>`;
    pane.append(bgRow);
  }

  /* 权限与安全：三档白名单面板 */
  if (g.key === 'security') {
    renderPermPanel(pane, perm);
  }

  /* 数据管理：导出 / 导入 */
  if (g.key === 'data') {
    const dataActions = document.createElement('div');
    dataActions.className = 'actions';
    dataActions.innerHTML = `<button class="ghost" id="backup-export">导出全部备份</button>
         <button class="ghost" id="backup-import">导入备份</button>`;
    pane.append(dataActions);
  }

  /* 底部：保存 + 退出身份 */
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.innerHTML = `<button class="primary" id="settings-save">保存配置</button>
       <button class="ghost" id="logout-btn">退出身份</button>`;
  panel.append(actions);
  box.append(panel);

  /* ---------- 事件绑定 ---------- */
  const backBtn = $('settings-back');
  if (backBtn) backBtn.addEventListener('click', () => { state.settingsGroup = null; renderSettings(); });

  const personaFileBtn = $('persona-file');
  if (personaFileBtn) personaFileBtn.addEventListener('click', async () => {
    const f = await pickFile('.txt,.md,.json');
    if (!f) return;
    const text = await readText(f);
    $('set-system_prompt').value = text;
    toast('已填入人设卡，检查后点「保存配置」');
  });

  /* 头像预览与上传 */
  const avatarPreview = $('avatar-preview');
  if (avatarPreview) {
    if (s.avatar_path) bindImage(avatarPreview, s.avatar_path);
    else avatarPreview.style.display = 'none';
  }
  const avatarBtn = $('avatar-upload');
  if (avatarBtn) avatarBtn.addEventListener('click', () => uploadAvatarTo('his'));

  const myAvatarPreview = $('my-avatar-preview');
  if (myAvatarPreview) {
    if (s.user_avatar_path) bindImage(myAvatarPreview, s.user_avatar_path);
    else myAvatarPreview.style.display = 'none';
  }
  const myAvatarBtn = $('my-avatar-upload');
  if (myAvatarBtn) myAvatarBtn.addEventListener('click', () => uploadAvatarTo('mine'));

  /* 背景图预览 / 上传 / 清除 */
  const bgPreview = $('bg-preview');
  if (bgPreview) {
    if (s.bg_image_path) bindImage(bgPreview, s.bg_image_path);
    else bgPreview.style.display = 'none';
  }
  const bgBtn = $('bg-upload');
  if (bgBtn) bgBtn.addEventListener('click', async () => {
    if (!filesSupported()) { toast('当前环境暂不支持文件上传'); return; }
    const f = await pickFileAny('image/*');
    if (!f) return;
    try {
      toast('上传背景图中…');
      const path = `bg/chat-${Date.now()}.${(f.name.split('.').pop() || 'png')}`;
      const rec = await uploadFile(path, f);
      const saved = rec.path || path;
      await saveSettings({ bg_image_path: saved });
      bindImage(bgPreview, saved);
      await renderChat();
      toast('背景图已更新 ✓');
    } catch (e) { toast('上传失败：' + (e.message || '请重试')); }
  });
  const bgClear = $('bg-clear');
  if (bgClear) bgClear.addEventListener('click', async () => {
    await saveSettings({ bg_image_path: '' });
    toast('已清除背景图，回到预设');
    renderSettings();
  });

  const saveBtn = $('settings-save');
  if (saveBtn) saveBtn.addEventListener('click', async () => {
    const obj = {};
    SETTING_FIELDS.forEach((f) => {
      const el = $('set-' + f.key);
      if (!el) return;
      obj[f.key] = f.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value.trim();
    });
    await saveSettings(obj);
    await renderChat();
    toast('配置已保存 ✓');
  });

  const exportBtn = $('backup-export');
  if (exportBtn) exportBtn.addEventListener('click', exportBackup);
  const importBtn = $('backup-import');
  if (importBtn) importBtn.addEventListener('click', async () => {
    const f = await pickFile('.json');
    if (!f) return;
    const text = await readText(f);
    const ok = await confirmDialog('导入为追加合并，不会清空现有记录。确定导入这份备份吗？', '导入');
    if (!ok) return;
    try {
      await importBackupText(text);
      await renderSettings();
    } catch (e) {
      toast('导入失败：' + (e.message || '格式问题'));
    }
  });

  const logoutBtn = $('logout-btn');
  if (logoutBtn) logoutBtn.addEventListener('click', () => {
    state.role = 'root';
    showLoginGate();
  });
}

/* ---------------- 视图切换 ---------------- */
const VIEW_MAP = {
  today: renderToday,
  chat: renderChat,
  remind: () => renderList('remind', 'view-remind'),
  memory: renderMemory,
  diary: renderDiary,
  health: renderHealth,
  study: renderStudy,
  anniv: renderAnniv,
  couple: renderCouple,
  rules: renderRules,
  worldbook: () => renderList('worldbook', 'view-worldbook'),
  settings: renderSettings,
};

/* 抽屉内的模块分组：相似功能归到同一框线，点进去再分子页签 */
const DRAWER_GROUPS = [
  { label: '今天', items: [
    ['today', '今日', '📌', '今天家里的样子'],
    ['couple', '我们俩', '💞', '两个人的位置与喜好'],
    ['anniv', '纪念日', '🎀', '倒数那些特别的日子'],
    ['remind', '待办提醒', '🗒', '说好要做的事'],
  ] },
  { label: '身体', items: [
    ['health', '身体状况', '🩺', '症状档案与体征数据'],
  ] },
  { label: '学习', items: [
    ['study', '学习任务', '📚', '课表、作业与考研计划'],
  ] },
  { label: '心事与记忆', items: [
    ['diary', '我们的日记', '📖', '他记下的事和对你的看法'],
    ['memory', '记忆库', '🧠', '他记得的每一件小事'],
  ] },
  { label: '家规与相处', items: [
    ['rules', '家规与相处账', '🤝', '一起守的约定 · 过错记录'],
  ] },
  { label: '这个家', items: [
    ['settings', '设置', '⚙️', '外观、权限与接口配置'],
  ] },
];
const DRAWER_VIEWS = DRAWER_GROUPS.flatMap((g) => g.items.map(([k]) => k));
const NAV_LABEL = {};
DRAWER_GROUPS.forEach((g) => g.items.forEach(([k, label]) => { NAV_LABEL[k] = label; }));

function buildDrawerNav() {
  const nav = $('drawer-nav');
  nav.replaceChildren();
  DRAWER_GROUPS.forEach((group) => {
    const lab = document.createElement('div');
    lab.className = 'drawer-group-label';
    lab.textContent = group.label;
    nav.append(lab);
    const row = document.createElement('div');
    row.className = 'drawer-group';
    group.items.forEach(([key, label, icon, desc]) => {
      const b = document.createElement('button');
      b.dataset.nav = key;
      b.innerHTML = `<span class="nav-ico">${icon}</span><span class="nav-label">${label}</span><span class="nav-desc">${desc}</span>`;
      b.addEventListener('click', () => renderView(key));
      row.append(b);
    });
    nav.append(row);
  });
}

function openDrawer() {
  $('drawer').classList.remove('hidden');
  $('drawer-back').classList.remove('hidden');
  requestAnimationFrame(() => {
    $('drawer').classList.add('open');
    $('drawer-back').classList.add('open');
  });
}
function closeDrawer() {
  $('drawer').classList.remove('open');
  $('drawer-back').classList.remove('open');
  setTimeout(() => {
    $('drawer').classList.add('hidden');
    $('drawer-back').classList.add('hidden');
  }, 220);
}

function highlightNav(name) {
  document.querySelectorAll('#drawer-nav button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === name);
  });
}

function setDrawerHome() {
  $('drawer').classList.remove('in-view');
  $('drawer-title').textContent = '这个家的各个角落';
  $('drawer-back-nav').classList.add('hidden');
}
function setDrawerView(name) {
  $('drawer').classList.add('in-view');
  $('drawer-title').textContent = NAV_LABEL[name] || '这个家';
  $('drawer-back-nav').classList.remove('hidden');
}

async function renderView(name, opts = {}) {
  state.view = name;
  Object.keys(VIEW_MAP).forEach((v) => {
    $('view-' + v).classList.toggle('hidden', v !== name);
  });
  highlightNav(name);
  if (name === 'chat') {
    closeDrawer();
    setDrawerHome();
  } else {
    openDrawer();
    setDrawerView(name);
  }
  await VIEW_MAP[name]();
  if (!opts.keepScroll) window.scrollTo({ top: 0 });
}

$('menu-btn').addEventListener('click', () => {
  const mobile = window.matchMedia('(max-width: 768px)').matches;
  if (mobile) { setDrawerHome(); openDrawer(); }
  else if (DRAWER_VIEWS.includes(state.view)) openDrawer();
  else renderView('today');
});
$('drawer-close').addEventListener('click', () => renderView('chat'));
$('drawer-back').addEventListener('click', () => renderView('chat'));
$('drawer-back-nav').addEventListener('click', () => setDrawerHome());

/* 待办到点提醒：每 30 秒检查一次，仅弹窗提示，不监控设备活动 */
async function pollReminders() {
  try {
    const res = await sql("SELECT * FROM reminders WHERE done = 0 AND reminded = 0 AND remind_at IS NOT NULL AND remind_at != ''");
    const now = Date.now();
    for (const r of res.rows) {
      const t = new Date(r.remind_at).getTime();
      if (!Number.isNaN(t) && t <= now) {
        await sql('UPDATE reminders SET reminded = 1 WHERE id = ?', [r.id]);
        toast('⏰ 提醒：' + r.title);
      }
    }
  } catch { /* 轮询失败不打断使用 */ }
}

/* ---------------- 登录闸门 ---------------- */
function showLoginGate() {
  return new Promise(async (resolve) => {
    const s = await getSettings();
    const rootPwd = s.root_password || '';
    const normalPwd = s.visitor_password || '';
    const modal = $('login-modal');
    if (!rootPwd && !normalPwd) {
      state.role = 'root';
      modal.classList.add('hidden');
      resolve();
      return;
    }

    $('login-hint').textContent = normalPwd
      ? '输入管理员密码进入管理员档，或日常身份密码进入日常档。'
      : '输入管理员密码进入。';
    modal.classList.remove('hidden');
    const pwd = $('login-password');
    pwd.value = '';

    const done = (role) => {
      state.role = role;
      modal.classList.add('hidden');
      $('login-ok').removeEventListener('click', submit);
      pwd.removeEventListener('keydown', onKey);
      resolve();
    };
    const submit = () => {
      const v = pwd.value;
      if (rootPwd && v === rootPwd) return done('root');
      if (normalPwd && v === normalPwd) return done('normal');
      toast('密码不正确');
    };
    const onKey = (e) => { if (e.key === 'Enter') submit(); };
    $('login-ok').addEventListener('click', submit);
    pwd.addEventListener('keydown', onKey);
  });
}

/* ---------------- 启动 ---------------- */
async function ensureSchema() {
  await sql(`CREATE TABLE IF NOT EXISTS memory_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_label TEXT,
    kind TEXT NOT NULL DEFAULT '周期小结',
    content TEXT,
    source_ref INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  /* 健康档案后续追加的字段：已存在则忽略报错 */
  const addCols = [['frequency', 'TEXT'], ['relief', 'TEXT'], ['mood_effect', 'TEXT'], ['next_check', 'TEXT']];
  for (const [col, type] of addCols) {
    try { await sql(`ALTER TABLE health_records ADD COLUMN ${col} ${type}`); } catch { /* 列已存在 */ }
  }
  /* 日记类型：event=他记录的事，view=他对我的看法；已存在则忽略 */
  try { await sql("ALTER TABLE diary ADD COLUMN entry_type TEXT NOT NULL DEFAULT 'event'"); } catch { /* 列已存在 */ }
  /* 日记心情：他记下这条时的情绪；已存在则忽略 */
  try { await sql("ALTER TABLE diary ADD COLUMN mood TEXT NOT NULL DEFAULT ''"); } catch { /* 列已存在 */ }
  /* 待办是否已被主动消息问过；已存在则忽略 */
  try { await sql("ALTER TABLE reminders ADD COLUMN proactive_sent INTEGER NOT NULL DEFAULT 0"); } catch { /* 列已存在 */ }
  /* 人设自我修改提议：先待确认，点头后才写入底层人设，不开放直接自改 */
  await sql(`CREATE TABLE IF NOT EXISTS persona_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposal TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    resolved_at TEXT
  )`);
  /* 剧情场次与回合：动作/台词分行存储；sync_memory 控制是否并入日常聊天记忆 */
  await sql(`CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    premise TEXT,
    status TEXT NOT NULL DEFAULT '进行中',
    sync_memory INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  await sql(`CREATE TABLE IF NOT EXISTS scene_turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scene_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'speech',
    content TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  /* 学习报告：日报 / 周报，晚间汇总未完成与逾期学习任务成文留档 */
  await sql(`CREATE TABLE IF NOT EXISTS study_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_label TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '日报',
    title TEXT,
    content TEXT NOT NULL,
    task_refs TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  /* 家规履约状态：遵守中 / 待留意 / 已违反；已存在则忽略 */
  try { await sql("ALTER TABLE core_rules ADD COLUMN status TEXT NOT NULL DEFAULT '遵守中'"); } catch { /* 列已存在 */ }
}

async function boot() {
  try {
    /* 兜底建表异步执行，失败静默，不阻塞主流程（表已在云端实例初始化时建好） */
    ensureSchema().catch(() => {});
    applyDaylight();
    setInterval(applyDaylight, 60000);
    await showLoginGate();
    await loadAvatar();
    buildDrawerNav();
    await renderChat();
    document.querySelector('.app').classList.remove('booting');
    setInterval(pollReminders, 30000);
    setInterval(pollProactive, 30000);
    setInterval(pollStudyReport, 30000);
  } catch (error) {
    document.querySelector('.app').classList.remove('booting');
    toast('数据加载失败，请刷新重试');
    console.error(error);
  }
}

/* 日夜光影：随现实时间切换界面色调（6-18 白天，18-23 黄昏，23-6 夜晚） */
function applyDaylight() {
  const h = new Date().getHours();
  const phase = h >= 6 && h < 18 ? 'day' : h >= 18 && h < 23 ? 'dusk' : 'night';
  document.documentElement.setAttribute('data-daylight', phase);
}

/* 加载双方头像到顶栏与全局缓存 */
async function loadAvatar() {
  try {
    const s = await getSettings();
    window._hisAvatarPath = s.avatar_path || '';
    window._myAvatarPath = s.user_avatar_path || '';
    if (s.avatar_path) bindImage($('his-avatar'), s.avatar_path);
    else $('his-avatar').style.display = 'none';
  } catch { /* 头像失败不影响主流程 */ }
}
boot();
