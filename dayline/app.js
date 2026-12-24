/* 长线 LONGLINE · app.js
   一个不依赖框架的单页成长助理。数据只存在这台设备的 localStorage 里。 */
(function () {
  'use strict';

  const STORE_KEY = 'longline.state.v2';
  const NOTIFIED_KEY = 'longline.notified.v1';
  const TIMELINE_START = 6 * 60;      // 06:00
  const TIMELINE_END = 23 * 60;       // 23:00
  const DAY_HEIGHT = 1020;            // 17 hours × 60px
  const REMIND_VALUES = [0, 1, 3, 7];

  const EVENT_KINDS = [
    { key: 'focus', name: '专注', color: 'iris' },
    { key: 'study', name: '学习', color: 'butter' },
    { key: 'move', name: '运动', color: 'mint' },
    { key: 'life', name: '生活', color: 'peach' },
    { key: 'create', name: '创作', color: 'lilac' }
  ];
  const GOAL_COLORS = ['iris', 'mint', 'lilac', 'butter', 'peach'];
  const TAG_COLORS = ['spark', 'review', 'read', 'learn', 'life'];
  const TAG_INK = { spark: '#5a3d03', review: '#501b0c', read: '#0b2b20', learn: '#101c4c', life: '#31173f' };
  const MS_KINDS = ['里程碑', '考试', '汇报', '申请', '挑战', '习惯', '纪念日', '其他'];
  const MONTH_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const WEEKDAY_EN = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const WEEKDAY_SHORT_CN = ['日', '一', '二', '三', '四', '五', '六'];
  const PAGES = ['today', 'timetable', 'notes', 'growth', 'learn'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ───────────── utilities ───────────── */
  let idSeq = 0;
  function uid(prefix) {
    idSeq += 1;
    return `${prefix}_${Date.now().toString(36)}${idSeq.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]); }
  function ico(name) { return `<svg class="icon" aria-hidden="true"><use href="#ic-tabler-${name}-outline"></use></svg>`; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function dateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
  function fromKey(key) {
    const parts = String(key || '').split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0, 0);
  }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function startOfWeek(d) {
    const x = startOfDay(d);
    const offset = (x.getDay() + 6) % 7;
    return addDays(x, -offset);
  }
  function diffDays(fromDateKey, toDateKey) {
    const a = fromKey(fromDateKey); const b = fromKey(toDateKey);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }
  function hhmmToMin(value) {
    const p = String(value || '00:00').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }
  function minToHHMM(mins) {
    const m = ((Math.round(mins) % 1440) + 1440) % 1440;
    return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
  }
  function isoDaysAgo(days, hour, minute) {
    const d = addDays(new Date(), -days); d.setHours(hour, minute, 0, 0); return d.toISOString();
  }
  function isoHoursAgo(hours) { return new Date(Date.now() - hours * 3600000).toISOString(); }
  function fmtMonthDay(key) { const d = fromKey(key); return `${d.getMonth() + 1}月${d.getDate()}日`; }
  function fmtShortDate(key) { const d = fromKey(key); return `${d.getMonth() + 1}.${pad2(d.getDate())}`; }
  function fmtYearMonth(key) { const d = fromKey(key); return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}`; }
  function fmtLongCN(key) { const d = fromKey(key); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; }
  function weekdayCN(key) { return WEEKDAY_CN[fromKey(key).getDay()]; }
  function todayKey() { return dateKey(new Date()); }
  function isoWeekInfo(d) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return { year: date.getUTCFullYear(), week };
  }
  function weekRangeLabel(days) {
    const s = days[0]; const e = days[6];
    if (s.getFullYear() !== e.getFullYear()) return `${s.getFullYear()}年${s.getMonth() + 1}月${s.getDate()}日 — ${e.getFullYear()}年${e.getMonth() + 1}月${e.getDate()}日`;
    if (s.getMonth() !== e.getMonth()) return `${s.getMonth() + 1}月${s.getDate()}日 — ${e.getMonth() + 1}月${e.getDate()}日`;
    return `${s.getMonth() + 1}月${s.getDate()}日 — ${e.getDate()}日`;
  }

  function kindMeta(kindKey) {
    return EVENT_KINDS.find((k) => k.key === kindKey) || EVENT_KINDS[0];
  }
  function validColor(key, palette) { return palette.includes(key) ? key : palette[0]; }
  function compareEventAsc(a, b) {
    return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`) || (a.title || '').localeCompare(b.title || '', 'zh');
  }

  /* ───────────── seed data ───────────── */
  function createSeed() {
    const now = new Date();
    const base = startOfDay(now);
    const d = (n) => dateKey(addDays(base, n));
    const ev = (id, day, start, end, title, kind, buffer, location, note) => ({
      id, date: d(day), start, end, title, kind, buffer, location, note
    });

    const events = [
      ev('e1', 0, '08:10', '08:50', '晨间拉伸', 'move', 10, '客厅', '醒来后先活动肩颈，不求强度。'),
      ev('e2', 0, '09:30', '11:30', '视觉提案', 'focus', 30, '书房 · 专注模式', '完成三版首页方向，先做深色版。'),
      ev('e3', 0, '14:00', '15:00', '整理访谈', 'focus', 20, '书房', '把访谈逐字稿标出 3 个反复出现的顾虑。'),
      ev('e4', 0, '18:30', '19:30', '瑜伽舒展', 'move', 15, '瑜伽馆', '髋部舒展，带上自己的弹力带。'),
      ev('e5', 0, '21:00', '21:35', '睡前复盘', 'life', 10, '床头', '写三行：今天做成的事、卡住的事、明天第一步。'),
      ev('e6', 1, '07:30', '08:10', '晨跑 5km', 'move', 15, '河堤绿道', '慢跑就好，留意呼吸。'),
      ev('e7', 1, '10:00', '11:30', '设计课6', 'study', 20, '线上 · 学堂', '交互设计第 6 讲，先完成课前小测。'),
      ev('e8', 1, '20:00', '21:00', '读一本书', 'create', 10, '沙发', '读《毫无意义的工作》第 4 章，画一句想留下的话。'),
      ev('e9', 2, '15:00', '16:00', '口语陪练', 'study', 15, '线上 · 口语房', '主题：描述一个影响你的人。'),
      ev('e10', 2, '19:00', '20:30', '吃火锅', 'life', 15, '山城火锅 · 观音桥店', '和朋友约饭，记得提前出门，晚高峰会堵。'),
      ev('e11', 3, '10:00', '12:00', '搭作品集', 'focus', 20, '书房', '先列作品集框架和案例，不急着做视觉。'),
      ev('e12', 3, '16:00', '17:00', '逛书店', 'life', 0, '刀锋书酒馆', '看看最近的新书。'),
      ev('e13', 4, '09:00', '10:00', '周计划', 'life', 15, '阳台', '写周计划，也为下周重要的事留出候场。'),
      ev('e14', 4, '19:30', '20:30', '打电话', 'life', 10, '阳台', '给爸妈打电话，问问家里降温了没有。'),
      ev('e15', 7, '09:00', '10:00', '周会', 'focus', 15, '会议室 B', '对齐优先级，提前写下本周最重要的三件事。'),
      ev('e16', 8, '10:00', '11:30', '雅思听力', 'study', 20, '书房', '模考一套听力，模拟真实节奏。'),
      ev('e17', 8, '19:00', '20:30', '陶艺体验', 'create', 20, '陶艺工作室', '围裙和袖套店里会提供。'),
      ev('e18', 10, '15:00', '16:00', '月度复盘', 'life', 15, '窗边咖啡馆', '看进度，也看精力都去了哪里。'),
      ev('e19', -1, '19:00', '20:00', '夜读小说', 'create', 10, '卧室', '手机留在客厅。'),
      ev('e20', -2, '10:00', '11:00', '用户访谈', 'focus', 15, '线上会议 · 林女士', '整理三个关键洞察。'),
      ev('e21', -4, '09:00', '11:00', '品牌风暴', 'focus', 20, '会议室 A', '带着问题来，不带着答案来。'),
      ev('e22', 5, '21:00', '22:00', '自由写作', 'create', 10, '书桌', '写 500 字，不修改。')
    ];

    const milestones = [
      { id: 'm1', title: '交互设计结课路演', date: d(3), time: '14:00', kind: '汇报', goalId: 'g1', note: '10 分钟分享 + 5 分钟问答；带上可点击的原型，提前 15 分钟到场调试。', remindDays: [3, 1], done: false },
      { id: 'm2', title: '雅思官方模考', date: d(15), time: '09:00', kind: '考试', goalId: 'g3', note: '目标 6.5，先拿一次完整成绩做诊断。', remindDays: [7, 3, 1], done: false },
      { id: 'm3', title: '提交暑期实习申请', date: d(28), time: '23:00', kind: '申请', goalId: 'g1', note: '简历定稿、作品集 PDF、两封推荐信确认。', remindDays: [7, 3, 1], done: false },
      { id: 'm4', title: '作品集第一版下线', date: d(52), time: '18:00', kind: '里程碑', goalId: 'g1', note: '三个完整案例，每个都能讲清：问题、判断、取舍。', remindDays: [7, 3, 1], done: false },
      { id: 'm5', title: '半程马拉松 · 21.1 km', date: d(96), time: '08:00', kind: '挑战', goalId: 'g2', note: '目标不是配速，是全程保持自己的节奏。', remindDays: [7, 3, 1], done: false },
      { id: 'm6', title: '连续 21 天晨间拉伸', date: d(-6), time: '07:30', kind: '习惯', goalId: 'g2', note: '已经做到的事，也值得被记住。', remindDays: [1], done: true }
    ];

    const goals = [
      {
        id: 'g1', title: '成为能独立交付产品的设计师', area: '职业', color: 'iris', targetDate: d(540),
        vision: '做出让人愿意每天打开、用完会松一口气的数字产品。先练判断，再练表达。',
        stages: [
          { id: 'g1s1', title: '建立每周拆解 1 个产品的习惯', done: true },
          { id: 'g1s2', title: '完成 3 个完整案例，而不只是界面稿', done: false },
          { id: 'g1s3', title: '拿到第一段产品设计实习', done: false },
          { id: 'g1s4', title: '能独立负责一个模块从 0 到 1', done: false }
        ]
      },
      {
        id: 'g2', title: '把身体练成可以依靠的队友', area: '身心', color: 'mint', targetDate: d(365),
        vision: '不追求极限，只追求可持续：睡得更好，跑得更远，情绪有出口。',
        stages: [
          { id: 'g2s1', title: '连续 4 周，每周运动 3 次', done: true },
          { id: 'g2s2', title: '完成一次 10 公里路跑', done: true },
          { id: 'g2s3', title: '跑完半程马拉松（21.1 km）', done: false },
          { id: 'g2s4', title: '把入睡时间稳定在 23:30 前', done: false }
        ]
      },
      {
        id: 'g3', title: '用一年，建立自己的知识坐标系', area: '视野', color: 'lilac', targetDate: d(270),
        vision: '每月围绕一个主题读 2 本书、写 1 篇长笔记，让输入变成自己的判断。',
        stages: [
          { id: 'g3s1', title: '读完 12 本书，留下划线之外的东西', done: true },
          { id: 'g3s2', title: '完成 6 篇主题长笔记', done: true },
          { id: 'g3s3', title: '做一次 20 分钟的内部分享', done: true },
          { id: 'g3s4', title: '建立一个长期复用的知识库', done: false }
        ]
      }
    ];

    const noteCategories = [
      { id: 'c_inspire', name: '灵感', color: 'spark' },
      { id: 'c_review', name: '复盘', color: 'review' },
      { id: 'c_read', name: '阅读', color: 'read' },
      { id: 'c_learn', name: '学习', color: 'learn' },
      { id: 'c_life', name: '生活', color: 'life' }
    ];

    const notes = [
      { id: 'n1', title: '为重要的事留白', body: '日历只告诉我们几点开始，却很少替我们记住：重要的事需要提前进入状态。\n\n如果每个事项前都有一小段被保护的时间，人会不会更从容一点？', categoryId: 'c_inspire', createdAt: isoHoursAgo(2), pinned: true },
      { id: 'n2', title: '访谈里的三个顾虑', body: '今天聊到第三个人时，我发现大家不是不想规划，而是害怕计划落空后的挫败感。\n\n也许产品不该催人完成，而是帮人调整。', categoryId: 'c_review', createdAt: isoHoursAgo(26), pinned: false },
      { id: 'n3', title: '《设计中的设计》', body: '原研哉说，设计的原点在于“重新发现日常”。\n\n留意了一下：每天按下烧水壶的那一刻，其实是一个被设计过的仪式。', categoryId: 'c_read', createdAt: isoHoursAgo(50), pinned: false },
      { id: 'n4', title: '听力里的重音节奏', body: '错题不是因为没听见单词，而是没跟上句子的重音节奏。\n\n下周试着每天跟读 10 分钟，用嘴记住，而不是只用耳朵。', categoryId: 'c_learn', createdAt: isoHoursAgo(75), pinned: false },
      { id: 'n5', title: '周末想做的事', body: '去菜市场买一束当季的花；把阳台那把椅子擦干净；看完那部一直没打开的电影。\n\n留半天，不安排。', categoryId: 'c_life', createdAt: isoHoursAgo(100), pinned: false },
      { id: 'n6', title: '每天留出半小时', body: '长期主义听起来很大，落到每天，无非是愿意为一件暂时看不到结果的事，留出固定的半小时。', categoryId: 'c_inspire', createdAt: isoHoursAgo(125), pinned: false },
      { id: 'n7', title: '这周做得不错', body: '在焦虑的时候先写下问题，而不是立刻刷手机找答案。\n\n进度慢了一点，但没有偏离自己的方向。', categoryId: 'c_review', createdAt: isoHoursAgo(150), pinned: false },
      { id: 'n8', title: '毫无意义的工作', body: '当一份工作无法说清它让谁的生活变好了，人就会开始怀疑自己的时间。\n\n反过来，这也是做产品的自检问题。', categoryId: 'c_read', createdAt: isoHoursAgo(195), pinned: false },
      { id: 'n9', title: '人物访谈问题库', body: '不要问“你会用吗”，改问“上一次遇到这件事是什么时候，你当时怎么做的”。', categoryId: 'c_inspire', createdAt: isoHoursAgo(242), pinned: false }
    ];

    const learning = [
      {
        id: 'p1', title: '雅思 7.0：从 6.0 出发', area: '语言', color: 'iris', weeklyHours: 4, targetDate: d(95),
        note: '先稳住听力与阅读，再把口语说成自己的话。',
        tasks: [
          { id: 't11', title: '精听一篇剑桥听力，整理同义替换', minutes: 40, done: true, dueDate: d(-1), completedAt: isoDaysAgo(1, 19, 30) },
          { id: 't12', title: '完成口语 Part 2 录音 3 题', minutes: 35, done: true, dueDate: d(0), completedAt: new Date(Date.now() - 35 * 60000).toISOString() },
          { id: 't13', title: '背 50 个场景词并造句', minutes: 25, done: false, dueDate: d(1), completedAt: null },
          { id: 't14', title: '完整模考一套（听力 + 阅读）', minutes: 120, done: false, dueDate: d(3), completedAt: null },
          { id: 't15', title: '把错题按原因归档', minutes: 30, done: false, dueDate: d(4), completedAt: null }
        ]
      },
      {
        id: 'p2', title: '交互设计 · 基础课', area: '专业', color: 'butter', weeklyHours: 2, targetDate: d(45),
        note: '每节课输出一页自己的总结，最后拼成作品集的一章。',
        tasks: [
          { id: 't21', title: '第 5 讲：信息架构与导航', minutes: 45, done: true, dueDate: d(-2), completedAt: isoDaysAgo(2, 20, 0) },
          { id: 't22', title: '第 6 讲：为复杂任务画任务流', minutes: 50, done: false, dueDate: d(0), completedAt: null },
          { id: 't23', title: '把课程作业做成可点击原型', minutes: 90, done: false, dueDate: d(5), completedAt: null },
          { id: 't24', title: '写一页课程复盘', minutes: 25, done: false, dueDate: d(6), completedAt: null }
        ]
      },
      {
        id: 'p3', title: '读完《思考，快与慢》', area: '阅读', color: 'mint', weeklyHours: 1.5, targetDate: d(21),
        note: '每天 20 页，周末整理一张概念卡。',
        tasks: [
          { id: 't31', title: '第 1–3 章：系统 1 与系统 2', minutes: 60, done: true, dueDate: d(-4), completedAt: isoDaysAgo(4, 21, 10) },
          { id: 't32', title: '第 4–6 章：锚定效应', minutes: 60, done: true, dueDate: d(-3), completedAt: isoDaysAgo(3, 21, 40) },
          { id: 't33', title: '第 7–9 章：可得性启发', minutes: 45, done: false, dueDate: d(2), completedAt: null },
          { id: 't34', title: '写一张概念卡：偏见清单', minutes: 30, done: false, dueDate: d(4), completedAt: null }
        ]
      }
    ];

    return {
      version: 1,
      createdAt: now.toISOString(),
      settings: { defaultBuffer: 15 },
      events, milestones, goals, noteCategories, notes, learning
    };
  }

  function normalizeState(raw) {
    const fallback = createSeed();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      version: 1,
      createdAt: s.createdAt || new Date().toISOString(),
      settings: Object.assign({ defaultBuffer: 15 }, s.settings || {}),
      events: Array.isArray(s.events) ? s.events : fallback.events,
      milestones: Array.isArray(s.milestones) ? s.milestones : fallback.milestones,
      goals: Array.isArray(s.goals) ? s.goals : fallback.goals,
      noteCategories: Array.isArray(s.noteCategories) && s.noteCategories.length ? s.noteCategories : fallback.noteCategories,
      notes: Array.isArray(s.notes) ? s.notes : fallback.notes,
      learning: Array.isArray(s.learning) ? s.learning : fallback.learning
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && Array.isArray(parsed.events)) return normalizeState(parsed);
      }
    } catch (err) { /* private mode or corrupted data falls through to seed */ }
    const seed = createSeed();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(seed)); } catch (err) { /* in-memory only */ }
    return seed;
  }

  let state = loadState();
  const ui = {
    tab: 'today',
    weekAnchor: null,
    noteFilter: 'all',
    noteSearch: '',
    ttNeedTodayScroll: true,
    ttPendingReset: false,
    ttScrollToNow: false,
    sheetOpen: false,
    lastFocus: null,
    confirmCb: null,
    sheetTimer: null,
    afterEventSaveTab: null
  };

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (err) { toast('浏览器的本地存储不可用，本次修改只在当前页面保留'); }
  }

  function commit(message, opts) {
    saveState();
    renderAll({ keepScroll: true });
    if (message) toast(message);
    if (opts && opts.tab) switchTab(opts.tab);
  }

  /* ───────────── small presenters ───────────── */
  function nextEventInfo(now) {
    const tKey = dateKey(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const candidates = state.events
      .filter((e) => e.date > tKey || (e.date === tKey && hhmmToMin(e.end) > nowMin))
      .sort(compareEventAsc);
    const ev = candidates[0];
    if (!ev) return null;
    const diff = diffDays(tKey, ev.date);
    const startMin = hhmmToMin(ev.start);
    const endMin = hhmmToMin(ev.end);
    const bufferStart = startMin - (Number(ev.buffer) || 0);
    if (diff === 0) {
      if (nowMin >= bufferStart && nowMin < startMin) {
        return { ev, label: '候场中', countdown: `还有 ${startMin - nowMin} 分钟开始`, phase: 'buffer' };
      }
      if (nowMin >= startMin) {
        return { ev, label: '正在进行', countdown: `到 ${ev.end} 结束`, phase: 'live' };
      }
      const left = startMin - nowMin;
      const countdown = left >= 60 ? `还有 ${Math.floor(left / 60)} 小时${left % 60 ? ` ${left % 60} 分` : ''}` : `还有 ${left} 分钟`;
      return { ev, label: '接下来', countdown, phase: 'next' };
    }
    const date = fromKey(ev.date);
    const dayLabel = diff === 1 ? '明天' : `${diff} 天后`;
    return { ev, label: `接下来 · ${dayLabel}`, countdown: `${date.getMonth() + 1}.${pad2(date.getDate())} ${weekdayCN(ev.date)}`, phase: 'future' };
  }

  function sortedMilestones() {
    return [...state.milestones].sort((a, b) => {
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      return `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`) || String(a.title).localeCompare(String(b.title), 'zh');
    });
  }
  function milestoneDays(m, now = new Date()) { return diffDays(dateKey(now), m.date); }
  function milestoneCountdown(m, now = new Date()) {
    if (m.done) return '已走过';
    const diff = milestoneDays(m, now);
    if (diff > 0) return `还有 ${diff} 天`;
    if (diff === 0) return '就是今天';
    return `已过 ${Math.abs(diff)} 天`;
  }
  function isReminderDue(m, now = new Date()) {
    if (m.done) return false;
    const diff = milestoneDays(m, now);
    if (diff < 0) return false;
    if (diff === 0) return true;
    return Array.isArray(m.remindDays) && m.remindDays.includes(diff);
  }
  function pendingReminderCount(now = new Date()) {
    return state.milestones.filter((m) => isReminderDue(m, now)).length;
  }
  function compactReminderLabel(m) {
    const arr = Array.isArray(m.remindDays) ? m.remindDays : [];
    if (!arr.length) return '未设提醒';
    const max = Math.max(...arr);
    return max === 0 ? '当天提醒' : `提前 ${max} 天`;
  }
  function fullReminderLabel(m) {
    const arr = Array.isArray(m.remindDays) ? m.remindDays : [];
    if (!arr.length) return '未设提醒';
    return [...arr].sort((a, b) => a - b).map((n) => n === 0 ? '当天' : `提前 ${n} 天`).join(' · ');
  }
  function countdownForDate(key, now = new Date()) {
    const diff = diffDays(dateKey(now), key);
    if (diff > 0) return `还有 ${diff} 天`;
    if (diff === 0) return '就是今天';
    return `已过 ${Math.abs(diff)} 天`;
  }
  function noteDateLabel(iso, now = new Date()) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const diff = diffDays(dateKey(d), dateKey(now));
    const mins = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
    if (diff === 0) {
      if (mins < 1) return '刚刚';
      if (mins < 60) return `${mins} 分钟前`;
      return `今天 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    }
    if (diff === 1) return `昨天 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    if (diff > 1 && diff < 7) return `${WEEKDAY_CN[d.getDay()]} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}.${pad2(d.getDate())}`;
    return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  }
  function goalPct(goal) {
    const stages = goal.stages || [];
    if (!stages.length) return 0;
    return Math.round(stages.filter((s) => s.done).length / stages.length * 100);
  }
  function planPct(plan) {
    const tasks = plan.tasks || [];
    if (!tasks.length) return 0;
    return Math.round(tasks.filter((t) => t.done).length / tasks.length * 100);
  }
  function fmtMinutes(mins) {
    const m = Math.max(0, Math.round(mins));
    if (m < 60) return `${m} 分钟`;
    const h = Math.floor(m / 60); const rem = m % 60;
    return rem ? `${h} 小时 ${rem} 分钟` : `${h} 小时`;
  }
  function fmtNum(n) { return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10); }
  function taskDueLabel(task, now = new Date()) {
    if (task.done) return '已完成';
    const base = `${Number(task.minutes) || 0}′`;
    if (!task.dueDate) return base;
    const diff = diffDays(dateKey(now), task.dueDate);
    if (diff < 0) return `已过期 · ${base}`;
    if (diff === 0) return `今天 · ${base}`;
    if (diff === 1) return `明天 · ${base}`;
    return `${fmtShortDate(task.dueDate)} · ${base}`;
  }
  function greetingByHour(hour) {
    if (hour < 5) return '夜深了';
    if (hour < 9) return '早上好';
    if (hour < 12) return '上午好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    if (hour < 23) return '晚上好';
    return '夜深了';
  }
  function emptyState(opts) {
    return `<div class="empty">
      <span class="empty-icon">${ico(opts.icon || 'leaf')}</span>
      <h3 class="empty-title">${esc(opts.title)}</h3>
      <p class="empty-text">${esc(opts.text)}</p>
      ${opts.action ? `<button class="btn btn--dark" type="button" data-action="${esc(opts.action)}"${opts.id ? ` data-id="${esc(opts.id)}"` : ''}>${opts.actionIcon ? ico(opts.actionIcon) : ''}${esc(opts.actionLabel)}</button>` : ''}
    </div>`;
  }

  /* ───────────── Today ───────────── */
  function renderTodayHeader(now) {
    const eyebrow = $('#todayEyebrow'); const title = $('#todayTitle');
    if (eyebrow) eyebrow.textContent = `${WEEKDAY_EN[now.getDay()]} · ${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
    if (title) title.innerHTML = `${greetingByHour(now.getHours())}，<br><span class="title-line">今天也留点余裕。</span>`;
  }

  function renderTodayHero(now) {
    const el = $('#todayHero'); if (!el) return;
    const info = nextEventInfo(now);
    const watermark = `<div class="hero-watermark" data-day="${pad2(now.getDate())}" aria-hidden="true"><span>${MONTH_EN[now.getMonth()]} · ${WEEKDAY_EN[now.getDay()].slice(0, 3)}</span></div>`;
    if (!info) {
      el.innerHTML = `<div class="hero-top"><span class="hero-label"><i class="hero-pip"></i>今天</span><span class="hero-countdown">留 白</span></div>
        <h2 class="hero-title">接下来，是一段留白。</h2>
        <p class="hero-empty-note">没有待赴的日程。正好想想，真正想做的事是什么。</p>
        <div class="hero-foot"><button class="hero-go" type="button" data-action="open-event-new">${ico('plus')}安排一件事</button></div>${watermark}`;
      return;
    }
    const ev = info.ev; const kind = kindMeta(ev.kind);
    el.innerHTML = `<div class="hero-top"><span class="hero-label"><i class="hero-pip"></i>${esc(info.label)}</span><span class="hero-countdown">${esc(info.countdown)}</span></div>
      <h2 class="hero-title">${esc(ev.title)}</h2>
      <div class="hero-meta">
        <span>${ico('clock')}${esc(ev.start)} – ${esc(ev.end)}</span>
        ${(Number(ev.buffer) || 0) > 0 ? `<span class="hero-buffer"><i></i>候场 ${Number(ev.buffer)} 分钟</span>` : ''}
      </div>
      <div class="hero-foot"><button class="hero-go" type="button" data-action="go" data-tab="timetable">打开时间表${ico('chevron-right')}</button></div>${watermark}`;
  }

  function renderTodayRhythm(now) {
    const el = $('#todayRhythm'); if (!el) return;
    const tKey = dateKey(now);
    const evs = state.events.filter((e) => e.date === tKey).sort((a, b) => a.start.localeCompare(b.start));
    const next = nextEventInfo(now);
    let content = '';
    if (!evs.length) {
      content = `<div class="today-empty"><p>今天还是一张白纸。</p><span>留白也很好；如果想好了要做什么，就把它排进来。</span><div><button class="btn btn--outline btn--sm" type="button" data-action="open-event-new">${ico('plus')}添加今日事项</button></div></div>`;
    } else {
      content = `<div class="today-events">${evs.map((ev) => {
        const kind = kindMeta(ev.kind);
        const buf = Number(ev.buffer) || 0;
        const isNext = next && next.ev.id === ev.id;
        const subBits = [`<span>${esc(kind.name)}</span>`];
        if (buf > 0) subBits.push(`<span class="te-buffer-tag"><i></i>候场 ${buf}′</span>`);
        if (ev.location) subBits.push(`<span>${esc(ev.location)}</span>`);
        return `<button class="today-event" type="button" data-action="edit-event" data-id="${esc(ev.id)}" style="--evt-bg:var(--evt-${kind.color}-bg);--evt-ink:var(--evt-${kind.color}-ink);--evt-solid:var(--evt-${kind.color}-solid)" aria-label="${esc(ev.title)}，${esc(ev.start)} 到 ${esc(ev.end)}，点击编辑">
          <span class="te-time"><b>${esc(ev.start)}</b><span>${esc(ev.end)}</span></span>
          <span class="te-bar ${buf > 0 ? 'has-buffer' : ''}" aria-hidden="true"></span>
          <span class="te-main">
            <span class="te-title"><span class="te-title-text">${esc(ev.title)}</span>${isNext ? '<span class="te-next-tag">NEXT</span>' : ''}</span>
            <span class="te-sub">${subBits.join('')}</span>
          </span>
          <svg class="icon te-go" aria-hidden="true"><use href="#ic-tabler-chevron-right-outline"></use></svg>
        </button>`;
      }).join('')}</div>`;
    }
    el.innerHTML = `<div class="card-head">
        <div class="card-head-left"><span class="card-title"><span class="card-no">01 / TODAY</span>今日节奏</span></div>
        <button class="text-btn" type="button" data-action="go" data-tab="timetable">周视图${ico('chevron-right')}</button>
      </div>${content}`;
  }

  function renderMsPreview(now) {
    const el = $('#msPreview'); if (!el) return;
    const upcoming = sortedMilestones().filter((m) => !m.done);
    const pending = pendingReminderCount(now);
    const head = `<div class="card-head">
        <div class="card-head-left"><span class="card-title"><span class="card-no">02 / NEXT</span>重要节点</span></div>
        <button class="text-btn" type="button" data-action="open-reminder-settings" aria-label="打开提醒设置">${ico('bell')}提醒</button>
      </div>`;
    if (!upcoming.length) {
      el.innerHTML = `${head}<div class="ms-preview-empty">
          <p class="empty-title">还没有要赴的重要日子。</p>
          <p>把一个在意的日子放进来，长线会替你记着，并提前提醒你。</p>
          <button class="btn btn--outline btn--sm" type="button" data-action="open-milestone-new">${ico('plus')}添加节点</button>
        </div>`;
      return;
    }
    const top = upcoming[0];
    const rest = upcoming.slice(1, 3);
    const date = fromKey(top.date);
    const diff = milestoneDays(top, now);
    const goal = state.goals.find((g) => g.id === top.goalId);
    const remind = Array.isArray(top.remindDays) && top.remindDays.length > 0;
    const featureMeta = `${top.kind || '节点'} · ${top.time || ''}${goal ? ` · ${goal.title}` : ''}`;
    el.innerHTML = `${head}
      <button class="ms-preview-feature" type="button" data-action="open-milestone-edit" data-id="${esc(top.id)}" aria-label="${esc(top.title)}，${esc(milestoneCountdown(top, now))}，点击编辑">
        <span class="ms-tile"><b>${pad2(date.getDate())}</b><span>${date.getMonth() + 1}月·${weekdayCN(top.date)}</span></span>
        <span class="ms-preview-main">
          <span class="ms-preview-count"><span>${esc(milestoneCountdown(top, now))}</span>${remind ? `<span class="ms-remind">${ico('bell')}已设提醒</span>` : ''}</span>
          <span class="ms-preview-title">${esc(top.title)}</span>
          <span class="ms-preview-meta">${esc(featureMeta)}</span>
        </span>
        <svg class="icon ms-preview-go" aria-hidden="true"><use href="#ic-tabler-chevron-right-outline"></use></svg>
      </button>
      ${rest.length ? `<div class="ms-preview-list">${rest.map((m) => `<button class="ms-preview-row" type="button" data-action="open-milestone-edit" data-id="${esc(m.id)}">
          <span class="row-date">${fmtShortDate(m.date)}</span>
          <span class="row-title">${esc(m.title)}</span>
          <span class="row-days">${esc(milestoneDays(m, now) === 0 ? '今天' : milestoneDays(m, now) > 0 ? `还有 ${milestoneDays(m, now)} 天` : `已过 ${Math.abs(milestoneDays(m, now))} 天`)}</span>
        </button>`).join('')}</div>` : ''}
      <div class="ms-preview-foot">
        <button class="text-btn" type="button" data-action="go" data-tab="growth">管理全部节点${ico('chevron-right')}</button>
        <span class="micro">${pending > 0 ? `${pending} 个提醒待发出` : `共 ${state.milestones.length} 个节点`}</span>
      </div>`;
  }

  /* ───────────── Timetable ───────────── */
  function renderTimetable(now = new Date()) {
    const host = $('#ttContent'); if (!host) return;
    if (!ui.weekAnchor) ui.weekAnchor = startOfWeek(now);
    const prevScroll = $('.tt-scroll', host);
    const prevTop = prevScroll ? prevScroll.scrollTop : null;
    const prevLeft = prevScroll ? prevScroll.scrollLeft : null;

    const anchor = ui.weekAnchor;
    const days = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
    const dayKeys = days.map(dateKey);
    const iso = isoWeekInfo(anchor);
    const tKey = dateKey(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const headCells = days.map((day) => {
      const key = dateKey(day); const dow = day.getDay();
      const cls = ['tt-day-head'];
      if (key === tKey) cls.push('is-today');
      if (dow === 0 || dow === 6) cls.push('is-weekend');
      return `<div class="${cls.join(' ')}"><span class="dow">${WEEKDAY_CN[dow]}</span><span class="dnum">${pad2(day.getDate())}</span></div>`;
    }).join('');

    const timeCells = [];
    for (let h = 6; h <= 23; h += 1) {
      const first = h === 6; const last = h === 23;
      const top = first ? 2 : last ? DAY_HEIGHT - 16 : (h - 6) * 60;
      timeCells.push(`<span class="tt-time${first ? ' is-first' : ''}${last ? ' is-last' : ''}" style="top:${top}px">${pad2(h)}:00</span>`);
    }

    const cols = days.map((day) => {
      const key = dateKey(day); const dow = day.getDay();
      const cls = ['tt-col'];
      if (key === tKey) cls.push('is-today');
      if (dow === 0 || dow === 6) cls.push('is-weekend');
      const evs = state.events.filter((e) => e.date === key).sort((a, b) => a.start.localeCompare(b.start));
      const blocks = evs.map((ev) => {
        const kind = kindMeta(ev.kind);
        const startMin = hhmmToMin(ev.start); const endMin = hhmmToMin(ev.end);
        const dur = Math.max(5, endMin - startMin);
        const buf = clamp(Number(ev.buffer) || 0, 0, Math.max(0, startMin - TIMELINE_START));
        const top = startMin - buf - TIMELINE_START;
        const height = buf + dur;
        const cls2 = ['event', `evt-${kind.color}`];
        if (buf > 0) cls2.push('has-buffer');
        if (dur < 42) cls2.push('is-tight');
        if (dur < 25) cls2.push('is-tiny');
        const labelBits = [ev.title, `${ev.start} 到 ${ev.end}`];
        if (buf > 0) labelBits.push(`开始前有 ${Number(ev.buffer) || 0} 分钟候场缓冲`);
        labelBits.push('点击编辑');
        return `<button class="${cls2.join(' ')}" type="button" style="top:${top}px;height:${height}px" data-action="edit-event" data-id="${esc(ev.id)}" aria-label="${esc(labelBits.join('，'))}">
          ${buf > 0 ? `<span class="event-buffer" style="height:${buf}px" aria-hidden="true">${buf >= 24 ? '<span class="event-buffer-word">候场</span>' : ''}</span>` : ''}
          <span class="event-body">
            <span class="event-title">${esc(ev.title)}</span>
            ${dur >= 42 ? `<span class="event-meta"><span class="em-start">${esc(ev.start)}</span><span class="em-end">–${esc(ev.end)}</span></span>` : ''}
          </span>
        </button>`;
      }).join('');
      const nowLine = key === tKey && nowMin >= TIMELINE_START && nowMin <= TIMELINE_END
        ? `<span class="tt-now" style="top:${nowMin - TIMELINE_START}px" aria-hidden="true"></span>` : '';
      return `<div class="${cls.join(' ')}" data-action="add-event-at" data-date="${key}" role="presentation">${blocks}${nowLine}</div>`;
    }).join('');

    host.innerHTML = `<div class="tt-card">
      <div class="tt-toolbar">
        <div class="week-nav" role="group" aria-label="切换周">
          <button class="nav-btn" type="button" data-action="tt-prev" aria-label="上一周">${ico('chevron-left')}</button>
          <div class="tt-range-wrap"><strong class="tt-range">${esc(weekRangeLabel(days))}</strong><span class="tt-weekno">${iso.year} · 第 ${iso.week} 周</span></div>
          <button class="nav-btn" type="button" data-action="tt-next" aria-label="下一周">${ico('chevron-right')}</button>
          <button class="today-jump" type="button" data-action="tt-today">回到今天</button>
        </div>
        <div class="buffer-legend" aria-label="渐变区域表示事件开始前的候场缓冲时间">
          <span class="buffer-swatch" aria-hidden="true"></span>
          <span><strong>向上渐隐</strong> = 事项前的候场缓冲</span>
        </div>
      </div>
      <div class="tt-scroll" role="region" aria-label="${esc(weekRangeLabel(days))}的时间表，横轴为日期，纵轴为时间">
        <div class="tt-head"><div class="tt-corner">${anchor.getMonth() + 1} 月</div>${headCells}</div>
        <div class="tt-body-row">
          <div class="tt-times" aria-hidden="true">${timeCells.join('')}</div>
          ${cols}
        </div>
      </div>
      <div class="tt-foot">
        <span>${ico('plus')}点空白时段，直接排入一件事；点色块可编辑</span>
        <span class="swipe-hint">左右滑动看整周 ${ico('chevron-right')}</span>
      </div>
    </div>`;

    const sc = $('.tt-scroll', host);
    if (sc) {
      if (prevTop != null && prevLeft != null) { sc.scrollTop = prevTop; sc.scrollLeft = prevLeft; }
      else { sc.scrollTop = 56; sc.scrollLeft = 0; }
    }
    if (ui.tab === 'timetable') positionTimetable();
  }

  function positionTimetable() {
    if (ui.tab !== 'timetable') return;
    const sc = $('.tt-scroll'); if (!sc) return;
    const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
    if (ui.ttPendingReset) { sc.scrollTop = 56; sc.scrollLeft = 0; ui.ttPendingReset = false; ui.ttScrollToNow = false; }
    if (ui.ttNeedTodayScroll) {
      const idx = (now.getDay() + 6) % 7;
      const maxLeft = Math.max(0, sc.scrollWidth - sc.clientWidth);
      const isCurrentWeek = !ui.weekAnchor || dateKey(startOfWeek(now)) === dateKey(ui.weekAnchor);
      sc.scrollLeft = isCurrentWeek && idx >= 5 ? maxLeft : 0;
      if (sc.scrollTop === 0) sc.scrollTop = 56;
      ui.ttNeedTodayScroll = false;
    }
    if (ui.ttScrollToNow) {
      const maxTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
      const targetTop = nowMin >= TIMELINE_START && nowMin <= TIMELINE_END ? nowMin - TIMELINE_START - 100 : 56;
      sc.scrollTop = clamp(targetTop, 0, maxTop);
      ui.ttScrollToNow = false;
    }
  }

  /* ───────────── Notes ───────────── */
  function renderNotesCategories() {
    const row = $('#categoryChips'); if (!row) return;
    if (ui.noteFilter !== 'all' && !state.noteCategories.some((c) => c.id === ui.noteFilter)) ui.noteFilter = 'all';
    const allCount = state.notes.length;
    let html = `<button class="chip ${ui.noteFilter === 'all' ? 'is-active' : ''}" type="button" data-action="filter-notes" data-id="all" aria-pressed="${ui.noteFilter === 'all'}">全部<span class="chip-count">${allCount}</span></button>`;
    html += state.noteCategories.map((cat) => {
      const count = state.notes.filter((n) => n.categoryId === cat.id).length;
      const active = ui.noteFilter === cat.id;
      return `<button class="chip ${active ? 'is-active' : ''}" type="button" data-action="filter-notes" data-id="${esc(cat.id)}" style="--tag:var(--tag-${validColor(cat.color, TAG_COLORS)})" aria-pressed="${active}"><span class="chip-dot" aria-hidden="true"></span>${esc(cat.name)}<span class="chip-count">${count}</span></button>`;
    }).join('');
    html += `<button class="chip chip--new" type="button" data-action="open-category-new">${ico('plus')}新分类</button>`;
    row.innerHTML = html;
  }

  function renderNotesBoard(now = new Date()) {
    const board = $('#notesBoard'); const meta = $('#notesMeta'); if (!board) return;
    const search = ui.noteSearch.trim().toLowerCase();
    const all = [...state.notes].sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
    const filtered = all.filter((n) => {
      if (ui.noteFilter !== 'all' && n.categoryId !== ui.noteFilter) return false;
      if (!search) return true;
      return `${n.title || ''}\n${n.body || ''}`.toLowerCase().includes(search);
    });
    if (meta) {
      const pinnedCount = state.notes.filter((n) => n.pinned).length;
      if (search || ui.noteFilter !== 'all') meta.textContent = `找到 ${filtered.length} 条想法`;
      else meta.textContent = `共 ${filtered.length} 条 · ${pinnedCount} 条置顶`;
    }
    if (!filtered.length) {
      board.classList.add('is-empty');
      if (!state.notes.length) {
        board.innerHTML = emptyState({ icon: 'bulb', title: '想法墙还空着。', text: '把刚刚闪过的一个念头写下来。不用完整，一句话也算。', action: 'open-note-new', actionLabel: '写下第一条', actionIcon: 'plus' });
      } else {
        board.innerHTML = emptyState({ icon: 'search', title: '没有找到这条线索。', text: '换个关键词，或者回到全部分类看看。', action: 'clear-note-filters', actionLabel: '清除筛选' });
      }
      return;
    }
    board.classList.remove('is-empty');
    board.innerHTML = filtered.map((note) => {
      const cat = state.noteCategories.find((c) => c.id === note.categoryId) || { name: '未分类', color: 'learn' };
      const color = validColor(cat.color, TAG_COLORS);
      const pinLabel = note.pinned ? '取消置顶' : '置顶这条想法';
      return `<article class="note-card ${note.pinned ? 'is-pinned' : ''}" style="--nc-soft:var(--tag-${color});--nc-tag:var(--tag-${color})">
        <div class="note-top">
          <span class="note-cat"><i aria-hidden="true"></i>${esc(cat.name)}</span>
          <button class="note-pin ${note.pinned ? 'is-on' : ''}" type="button" data-action="toggle-pin" data-id="${esc(note.id)}" aria-label="${pinLabel}" aria-pressed="${!!note.pinned}" title="${pinLabel}">${ico('flag')}</button>
        </div>
        <button class="note-open" type="button" data-action="edit-note" data-id="${esc(note.id)}" aria-label="编辑想法：${esc(note.title || note.body.slice(0, 24))}">
          ${note.title ? `<h3 class="note-title">${esc(note.title)}</h3>` : ''}
          <p class="note-body">${esc(note.body)}</p>
          <span class="note-foot">${esc(noteDateLabel(note.createdAt, now))}${note.pinned ? '<i></i>已置顶' : ''}</span>
        </button>
      </article>`;
    }).join('');
  }

  function populateQuickCaptureCategories() {
    const select = $('#quickCaptureCategory'); if (!select) return;
    const previous = select.value;
    select.innerHTML = state.noteCategories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    if (state.noteCategories.some((c) => c.id === previous)) select.value = previous;
  }

  function syncNotesSearchUI() {
    const input = $('#noteSearch'); const clear = $('#noteSearchClear');
    if (input) input.value = ui.noteSearch;
    if (clear) clear.hidden = !ui.noteSearch;
  }

  /* ───────────── Growth ───────────── */
  function renderGrowth(now = new Date()) {
    const overview = $('#growthOverview'); const goalList = $('#goalList'); const msList = $('#milestoneList');
    if (!overview || !goalList || !msList) return;

    const goals = state.goals;
    const avgPct = goals.length ? Math.round(goals.reduce((sum, g) => sum + goalPct(g), 0) / goals.length) : 0;
    const upcoming = sortedMilestones().filter((m) => !m.done);
    let nearest = upcoming[0] || null;
    let nearestDays = nearest ? milestoneDays(nearest, now) : null;

    overview.innerHTML = `<div>
        <p class="eyebrow">YOUR LONG GAME</p>
        <h2 class="display">把眼光，放长一点。</h2>
        <p class="go-sub">不是把每天塞满，而是让每一次选择，都靠近想去的地方。</p>
      </div>
      <div class="go-stats">
        <div class="go-stat"><strong>${goals.length}<small>条</small></strong><span>长期主线</span></div>
        <div class="go-stat"><strong>${avgPct}<small>%</small></strong><span>平均进度</span></div>
        <div class="go-stat">${nearest ? `<strong>${Math.max(0, nearestDays)}<small>天</small></strong><span>${nearestDays < 0 ? '最近节点已到期' : nearestDays === 0 ? '最近节点就是今天' : '距最近节点'}</span>` : '<strong>—</strong><span>还没有重要节点</span>'}</div>
      </div>
      <svg class="go-contour" viewBox="0 0 390 250" fill="none" aria-hidden="true">
        <path d="M-30 198 C 46 208, 78 100, 146 132 S 226 212, 274 140 S 326 36, 428 2" stroke="rgba(216,243,106,.42)" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M-30 226 C 56 238, 88 132, 158 162 S 236 236, 286 172 S 338 82, 434 52" stroke="rgba(216,243,106,.23)" stroke-width="1.1" stroke-linecap="round"/>
        <path d="M-30 254 C 64 266, 100 166, 168 194 S 246 262, 294 206 S 346 128, 440 102" stroke="rgba(247,248,239,.12)" stroke-width="1" stroke-linecap="round"/>
        <path d="M-30 170 C 42 180, 74 72, 140 102 S 226 184, 274 110 S 326 8, 438 -24" stroke="rgba(247,248,239,.08)" stroke-width="1" stroke-linecap="round"/>
        <circle cx="146" cy="132" r="4.5" fill="#d8f36a"/><circle cx="146" cy="132" r="9" stroke="rgba(216,243,106,.25)"/>
        <circle cx="274" cy="140" r="3.6" fill="#d8f36a" fill-opacity=".62"/>
        <circle cx="336" cy="72" r="2.8" fill="#d8f36a" fill-opacity=".4"/>
      </svg>`;

    const doneStages = goals.reduce((sum, g) => sum + (g.stages || []).filter((s) => s.done).length, 0);
    const allStages = goals.reduce((sum, g) => sum + (g.stages || []).length, 0);
    const goalsMeta = $('#goalsMeta');
    if (goalsMeta) goalsMeta.textContent = goals.length ? `${goals.length} 条主线 · ${doneStages}/${allStages} 阶段` : '尚未开始';

    if (!goals.length) {
      goalList.innerHTML = emptyState({ icon: 'compass', title: '先画一条自己的长线。', text: '它不必宏大，只要是你愿意长期靠近的方向。写下一个想要的未来，再拆成几个走得动的小阶段。', action: 'open-goal-new', actionLabel: '新建第一条主线', actionIcon: 'plus' });
    } else {
      goalList.innerHTML = goals.map((goal, i) => {
        const color = validColor(goal.color, GOAL_COLORS);
        const pct = goalPct(goal);
        const stages = goal.stages || [];
        const doneCount = stages.filter((s) => s.done).length;
        return `<article class="goal-card" style="--gc:var(--evt-${color}-solid);--gc-bg:var(--evt-${color}-bg);--gc-ink:var(--evt-${color}-ink)">
          <div class="goal-top"><span class="goal-index">主线 ${pad2(i + 1)}</span><span class="goal-area">${esc(goal.area || '成长')}</span></div>
          <div class="goal-heading">
            <div>
              <h3>${esc(goal.title)}</h3>
              ${goal.vision ? `<p class="goal-vision">${esc(goal.vision)}</p>` : ''}
            </div>
            <div class="goal-ring" style="--p:${pct}" role="img" aria-label="已完成 ${pct}%"><span>${pct}<small>%</small></span></div>
          </div>
          ${stages.length ? `<div class="goal-stages">${stages.map((stage) => `<button class="stage-btn ${stage.done ? 'is-done' : ''}" type="button" data-action="toggle-stage" data-goal="${esc(goal.id)}" data-stage="${esc(stage.id)}" aria-pressed="${!!stage.done}">
              <span class="stage-check" aria-hidden="true">${ico('check')}</span><span class="stage-text">${esc(stage.title)}</span>
            </button>`).join('')}</div>` : `<p class="field-hint" style="padding:12px 0 2px">还没有阶段，点「编辑主线」把它拆小一点。</p>`}
          <div class="goal-foot">
            <span class="goal-date">${ico('calendar')}目标 ${fmtYearMonth(goal.targetDate)} · ${doneCount}/${stages.length} 阶段</span>
            <button class="goal-edit-link" type="button" data-action="open-goal-edit" data-id="${esc(goal.id)}">编辑主线${ico('pencil')}</button>
          </div>
        </article>`;
      }).join('');
    }

    if (!state.milestones.length) {
      msList.innerHTML = emptyState({ icon: 'flag', title: '还没有设下重要节点。', text: '考试、答辩、申请截止，或一个想认真纪念的日子。把它们记下来，交给长线提醒你。', action: 'open-milestone-new', actionLabel: '添加第一个节点', actionIcon: 'plus' });
    } else {
      msList.innerHTML = sortedMilestones().map((m) => {
        const diff = milestoneDays(m, now);
        const urgent = !m.done && diff <= 3;
        const goal = state.goals.find((g) => g.id === m.goalId);
        const remind = Array.isArray(m.remindDays) && m.remindDays.length > 0;
        const date = fromKey(m.date);
        const metaBits = [m.kind || '节点', m.time || ''];
        if (goal) metaBits.push(goal.title);
        return `<article class="ms-item ${urgent ? 'is-urgent' : ''} ${m.done ? 'is-done' : ''}">
          <div class="ms-date"><strong>${pad2(date.getDate())}</strong><span>${date.getMonth() + 1}月 ${weekdayCN(m.date)}</span></div>
          <div class="ms-rail" aria-hidden="true"><span class="ms-node"></span></div>
          <div class="ms-main">
            <button class="ms-content" type="button" data-action="open-milestone-edit" data-id="${esc(m.id)}" aria-label="${esc(m.title)}，${esc(milestoneCountdown(m, now))}，点击编辑">
              <div class="ms-top"><span class="ms-count">${esc(milestoneCountdown(m, now))}</span>${remind && !m.done ? `<span class="ms-remind">${ico('bell')}${esc(compactReminderLabel(m))}</span>` : ''}</div>
              <h3 class="ms-title">${esc(m.title)}</h3>
              <p class="ms-meta">${esc(metaBits.filter(Boolean).join(' · '))}</p>
            </button>
            <button class="ms-check" type="button" data-action="toggle-milestone-done" data-id="${esc(m.id)}" aria-label="${m.done ? '恢复为未完成' : '标记为已走过'}" aria-pressed="${!!m.done}" title="${m.done ? '恢复为未完成' : '标记为已走过'}">
              <span class="ms-checkbox" aria-hidden="true">${ico('check')}</span>
            </button>
          </div>
        </article>`;
      }).join('');
    }
    updateReminderBadges(now);
  }

  function updateReminderBadges(now = new Date()) {
    const count = pendingReminderCount(now);
    $$('[data-reminder-badge]').forEach((badge) => {
      badge.textContent = count > 9 ? '9+' : String(count);
      badge.hidden = count === 0;
    });
    const dot = $('#reminderDot'); if (dot) dot.hidden = count === 0;
  }

  /* ───────────── Learning ───────────── */
  function renderLearning(now = new Date()) {
    const host = $('#learnContent'); if (!host) return;
    const base = startOfDay(now);
    const chartDays = Array.from({ length: 7 }, (_, i) => addDays(base, i - 6));
    const minutesByDay = chartDays.map((day) => {
      const key = dateKey(day);
      return state.learning.reduce((sum, plan) => sum + (plan.tasks || []).reduce((s, task) => {
        if (!task.done || !task.completedAt) return s;
        const completed = new Date(task.completedAt);
        if (isNaN(completed.getTime())) return s;
        return dateKey(completed) === key ? s + (Number(task.minutes) || 0) : s;
      }, 0), 0);
    });
    const actual = minutesByDay.reduce((a, b) => a + b, 0);
    const target = state.learning.reduce((sum, plan) => sum + (Number(plan.weeklyHours) || 0) * 60, 0);
    const progressPct = target > 0 ? clamp(Math.round(actual / target * 100), 0, 100) : 0;
    const remaining = Math.max(0, target - actual);
    const maxMinutes = Math.max(30, ...minutesByDay);
    const hoursText = (actual / 60).toFixed(1);
    const targetHours = fmtNum(target / 60);
    const copy = actual === 0 && target === 0
      ? '还没有正在进行的计划。从一件真正想学会的事开始，给本周留一点固定时间。'
      : remaining > 0
        ? `离本周目标还差 ${(remaining / 60).toFixed(1)} 小时。慢一点没关系，别停下。`
        : '本周目标已达成，留一点时间给消化和发呆。';
    const bars = chartDays.map((day, i) => {
      const m = minutesByDay[i]; const isToday = i === 6;
      const height = m > 0 ? Math.max(12, Math.round(m / maxMinutes * 72)) : 4;
      const dow = day.getDay();
      return `<div class="bar-col ${m > 0 ? 'has-value' : ''} ${isToday ? 'is-today' : ''}" title="${day.getMonth() + 1}月${day.getDate()}日 · ${m} 分钟">
        <span class="bar-val">${m > 0 ? m : ''}</span>
        <span class="bar" style="height:${height}%"></span>
      </div>`;
    }).join('');
    const labels = chartDays.map((day, i) => `<span class="${i === 6 ? 'is-today' : ''}">${day.getDay() === 0 ? '日' : WEEKDAY_SHORT_CN[day.getDay()]}</span>`).join('');

    const cards = state.learning.map((plan, i) => {
      const color = validColor(plan.color, GOAL_COLORS);
      const pct = planPct(plan);
      const tasks = plan.tasks || [];
      const pending = tasks.filter((t) => !t.done).sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
      const done = tasks.filter((t) => t.done).sort((a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0));
      const shown = [...pending.slice(0, 3), ...(done.length ? [done[0]] : [])];
      const taskHtml = shown.map((task) => {
        const diff = task.dueDate ? diffDays(dateKey(now), task.dueDate) : 999;
        const overdue = !task.done && task.dueDate && diff < 0;
        return `<button class="task-btn ${task.done ? 'is-done' : ''}" type="button" data-action="toggle-task" data-plan="${esc(plan.id)}" data-task="${esc(task.id)}" aria-pressed="${!!task.done}" aria-label="${esc(task.title)}，${task.done ? '已完成，点击恢复' : '未完成，点击标记完成'}">
          <span class="task-check" aria-hidden="true">${ico('check')}</span>
          <span class="task-text">${esc(task.title)}</span>
          <span class="task-meta ${overdue ? 'is-overdue' : ''}">${esc(taskDueLabel(task, now))}</span>
        </button>`;
      }).join('');
      return `<article class="plan-card" style="--pc:var(--evt-${color}-solid);--pc-bg:var(--evt-${color}-bg);--pc-ink:var(--evt-${color}-ink)">
        <div class="plan-top">
          <div class="plan-tags"><span class="plan-no">PLAN ${pad2(i + 1)}</span><span class="plan-area">${esc(plan.area || '学习')}</span></div>
          <button class="icon-btn" type="button" data-action="open-plan-edit" data-id="${esc(plan.id)}" aria-label="编辑学习计划：${esc(plan.title)}" title="编辑计划">${ico('pencil')}</button>
        </div>
        <h3>${esc(plan.title)}</h3>
        ${plan.note ? `<p class="plan-note">${esc(plan.note)}</p>` : ''}
        <div class="plan-stats">
          <div class="plan-stat"><strong>${pct}<small>%</small></strong><span>任务完成</span></div>
          <div class="plan-stat"><strong>${fmtNum(Number(plan.weeklyHours) || 0)}<small>h</small></strong><span>每周投入</span></div>
          <div class="plan-stat"><strong>${fmtYearMonth(plan.targetDate)}</strong><span>目标月份</span></div>
        </div>
        <div class="plan-bar" role="img" aria-label="已完成 ${pct}%"><span style="width:${pct}%"></span></div>
        <div class="plan-tasks">${taskHtml || '<p class="field-hint" style="padding:12px 0 8px">还没有学习任务。点「管理计划」，把下一步拆小一点。</p>'}</div>
        <div class="plan-foot">
          <span class="plan-count">${done.length}/${tasks.length} 项完成</span>
          <button class="text-btn" type="button" data-action="open-plan-edit" data-id="${esc(plan.id)}">管理计划${ico('chevron-right')}</button>
        </div>
      </article>`;
    }).join('');

    host.innerHTML = `<section class="study-hero" aria-label="本周学习投入">
        <div class="study-main">
          <p class="eyebrow">THIS WEEK · 本周投入</p>
          <h2 class="display">本周，学了 <em>${hoursText}</em><small>小时</small>。</h2>
          <p class="study-copy">${esc(copy)}</p>
          <div class="study-progress">
            <div class="study-bar" role="img" aria-label="本周目标完成 ${progressPct}%"><span style="width:${progressPct}%"></span></div>
            <div class="study-progress-meta"><span>已完成 ${fmtMinutes(actual)}</span><span>目标 ${fmtMinutes(target)}</span></div>
          </div>
        </div>
        <div class="study-chart">
          <div class="chart-head"><span>近 7 天投入 / 分钟</span><span>目标 ${targetHours} h</span></div>
          <div class="chart-bars" role="img" aria-label="近 7 天每天完成的学习分钟数：${minutesByDay.join('、')}">${bars}</div>
          <div class="bar-labels" aria-hidden="true">${labels}</div>
        </div>
      </section>
      <div class="study-grid">${cards || emptyState({ icon: 'book', title: '还没有学习计划。', text: '想学会什么？把它写成一份具体的计划：每周留多少时间、下一步是哪件小事。', action: 'open-plan-new', actionLabel: '新建第一份计划', actionIcon: 'plus' })}</div>`;
  }

  /* ───────────── Global render ───────────── */
  function renderAll(opts = {}) {
    const keep = opts.keepScroll === true;
    const y = window.scrollY;
    const now = new Date();
    populateQuickCaptureCategories();
    renderTodayHeader(now);
    renderTodayHero(now);
    renderTodayRhythm(now);
    renderMsPreview(now);
    renderTimetable(now);
    renderNotesCategories();
    renderNotesBoard(now);
    renderGrowth(now);
    renderLearning(now);
    updateReminderBadges(now);
    if (keep) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  }

  /* ───────────── Navigation ───────────── */
  function switchTab(tab) {
    if (!PAGES.includes(tab)) tab = 'today';
    ui.tab = tab;
    $$('.page').forEach((page) => {
      const on = page.dataset.page === tab;
      page.hidden = !on;
      page.classList.toggle('is-active', on);
    });
    $$('.tab, .side-link').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', on);
      if (btn.classList.contains('tab')) {
        if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
      }
    });
    if (location.hash !== `#${tab}`) {
      try { history.replaceState(null, '', `#${tab}`); } catch (err) { location.hash = tab; }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (tab === 'timetable') positionTimetable();
  }

  /* ───────────── Toast / sheet primitives ───────────── */
  function toast(message) {
    const root = $('#toastRoot'); if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    root.appendChild(el);
    while (root.children.length > 2) root.firstElementChild.remove();
    window.setTimeout(() => {
      el.classList.add('is-leaving');
      window.setTimeout(() => el.remove(), 260);
    }, 2700);
  }

  function setSheet(opts) {
    const overlay = $('#overlay'); const sheet = $('#sheet');
    if (!overlay || !sheet) return;
    if (ui.sheetTimer) { clearTimeout(ui.sheetTimer); ui.sheetTimer = null; }
    if (!ui.sheetOpen) ui.lastFocus = document.activeElement;
    $('#sheetKicker').textContent = opts.kicker || 'LONGLINE';
    $('#sheetTitle').textContent = opts.title || '';
    $('#sheetBody').innerHTML = opts.body || '';
    const foot = $('#sheetFoot'); foot.innerHTML = opts.foot || ''; foot.hidden = !opts.foot;
    overlay.dataset.sheet = opts.sheet || '';
    overlay.hidden = false;
    document.documentElement.classList.add('sheet-open');
    ui.sheetOpen = true;
    requestAnimationFrame(() => {
      if (!overlay.hidden) overlay.classList.add('is-open');
    });
    window.setTimeout(() => {
      if (!ui.sheetOpen || overlay.hidden) return;
      let target = null;
      if (opts.focusSelector && window.innerWidth >= 720) target = overlay.querySelector(opts.focusSelector);
      (target || sheet).focus({ preventScroll: true });
    }, 45);
  }

  function closeSheet(restoreFocus = true) {
    if (!ui.sheetOpen) return;
    const overlay = $('#overlay');
    const focusEl = ui.lastFocus;
    overlay.classList.remove('is-open');
    ui.sheetOpen = false;
    ui.lastFocus = null;
    ui.afterEventSaveTab = null;
    if (ui.sheetTimer) clearTimeout(ui.sheetTimer);
    ui.sheetTimer = window.setTimeout(() => {
      ui.sheetTimer = null;
      if (ui.sheetOpen) return;
      overlay.hidden = true;
      $('#sheetBody').innerHTML = '';
      $('#sheetFoot').innerHTML = '';
      const confirmOpen = !$('#confirmLayer').hidden;
      if (!confirmOpen) document.documentElement.classList.remove('sheet-open');
      if (restoreFocus && focusEl && document.contains(focusEl)) {
        try { focusEl.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }
    }, 260);
  }

  function showFormError(form, message, focusEl) {
    const err = form.querySelector('[data-form-error]');
    if (err) { err.textContent = message; err.classList.add('is-show'); }
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (err2) { /* noop */ } }
  }

  function askConfirm(opts) {
    const layer = $('#confirmLayer');
    $('#confirmTitle').textContent = opts.title || '确定删除吗？';
    $('#confirmText').textContent = opts.text || '删除后无法恢复。';
    $('#confirmOk').textContent = opts.label || '删除';
    ui.confirmCb = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    layer.hidden = false;
    document.documentElement.classList.add('sheet-open');
    window.setTimeout(() => { try { $('#confirmOk').focus({ preventScroll: true }); } catch (err) { /* noop */ } }, 30);
  }

  function closeConfirm() {
    $('#confirmLayer').hidden = true;
    ui.confirmCb = null;
    if (!ui.sheetOpen) document.documentElement.classList.remove('sheet-open');
  }

  /* ───────────── Event sheet ───────────── */
  function defaultNewEventTiming(now = new Date()) {
    const rounded = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
    let date = dateKey(now); let start = clamp(rounded, 540, 1290);
    if (rounded > 1290) { date = dateKey(addDays(now, 1)); start = 540; }
    let end = start + 60;
    if (end > TIMELINE_END) { start = 1290; end = 1350; }
    return { date, start: minToHHMM(start), end: minToHHMM(end) };
  }

  function timeOptions(selected, isEnd) {
    const out = [];
    for (let m = 420; m <= 1380; m += 5) {
      if (isEnd && m === 420) continue;
      if (!isEnd && m === 1380) continue;
      const v = minToHHMM(m);
      out.push(`<option value="${v}" ${v === selected ? 'selected' : ''}>${v}</option>`);
    }
    return out.join('');
  }

  function bufferPickHtml(selected) {
    const base = [0, 10, 15, 20, 30, 45];
    const value = Number(selected);
    const list = base.includes(value) ? base : [...base, value].sort((a, b) => a - b);
    return list.map((n) => `<label class="bpick"><input class="sr-only" type="radio" name="buffer" value="${n}" ${n === value ? 'checked' : ''}>${n === 0 ? '不设缓冲' : `${n} 分钟`}</label>`).join('');
  }

  function openEventSheet(eventId, defaults = {}) {
    const existing = eventId ? state.events.find((e) => e.id === eventId) : null;
    const fallback = defaultNewEventTiming(new Date());
    const ev = existing || {
      title: defaults.title || '',
      kind: defaults.kind || 'focus',
      date: defaults.date || fallback.date,
      start: defaults.start || fallback.start,
      end: defaults.end || fallback.end,
      buffer: defaults.buffer != null ? defaults.buffer : (Number(state.settings.defaultBuffer) || 15),
      location: defaults.location || '',
      note: defaults.note || ''
    };
    const fromNote = !!defaults.fromNote;
    ui.afterEventSaveTab = fromNote ? 'timetable' : null;
    const kind = EVENT_KINDS.some((k) => k.key === ev.kind) ? ev.kind : 'focus';
    const bufferValue = Number(ev.buffer) || 0;
    const kindPicks = EVENT_KINDS.map((k) => `<label class="pick pick--event" style="--evt-bg:var(--evt-${k.color}-bg);--evt-solid:var(--evt-${k.color}-solid);--evt-ink:var(--evt-${k.color}-ink)"><input class="sr-only" type="radio" name="kind" value="${k.key}" ${kind === k.key ? 'checked' : ''}><span class="pick-dot"></span>${esc(k.name)}</label>`).join('');
    const formBody = `<form id="eventForm" class="form-grid" data-form="event" novalidate>
      <input type="hidden" name="id" value="${esc(existing ? existing.id : '')}">
      <p class="form-error" data-form-error role="alert"></p>
      <div class="field">
        <label class="field-label" for="eventTitle">事项名称</label>
        <input class="input" id="eventTitle" name="title" type="text" maxlength="40" placeholder="例如：品牌视觉提案" value="${esc(ev.title || '')}" autocomplete="off">
      </div>
      <div class="field">
        <span class="field-label">属于哪一类</span>
        <div class="pick-row" role="radiogroup" aria-label="事项分类">${kindPicks}</div>
      </div>
      <div class="field-row field-row--event">
        <div class="field"><label class="field-label" for="eventDate">日期</label><input class="input" id="eventDate" name="date" type="date" value="${esc(ev.date || '')}" required></div>
        <div class="field"><label class="field-label" for="eventStart">开始</label><div class="select-wrap"><select class="select" id="eventStart" name="start">${timeOptions(ev.start || '09:00', false)}</select>${ico('chevron-down')}</div></div>
        <div class="field"><label class="field-label" for="eventEnd">结束</label><div class="select-wrap"><select class="select" id="eventEnd" name="end">${timeOptions(ev.end || '10:00', true)}</select>${ico('chevron-down')}</div></div>
      </div>
      <div class="field">
        <span class="field-label">候场缓冲 <small>事项开始前，留给自己的准备时间</small></span>
        <div class="buffer-picks" role="radiogroup" aria-label="候场缓冲时长">${bufferPickHtml(bufferValue)}</div>
        <div class="buffer-tip"><span class="buffer-preview" aria-hidden="true"></span><span>制作成色块上方<strong>由浅入深的渐变区</strong>；选「不设缓冲」则不显示。</span></div>
      </div>
      <div class="field">
        <label class="field-label" for="eventLocation">地点 <small>选填</small></label>
        <input class="input" id="eventLocation" name="location" type="text" maxlength="30" placeholder="线下地点，或线上房间" value="${esc(ev.location || '')}" autocomplete="off">
      </div>
      <div class="field">
        <label class="field-label" for="eventNote">备注 <small>选填</small></label>
        <textarea class="textarea" id="eventNote" name="note" rows="2" maxlength="240" placeholder="要带的东西、想提醒自己的话…">${esc(ev.note || '')}</textarea>
      </div>
    </form>`;
    let foot = '';
    if (existing) {
      foot = `<div class="foot-left"><button class="icon-btn icon-btn--danger" type="button" data-action="ask-delete" data-kind="event" data-id="${esc(existing.id)}" aria-label="删除事项" title="删除事项">${ico('trash')}</button></div><button class="btn btn--dark" type="submit" form="eventForm">${ico('check')}保存修改</button>`;
    } else {
      foot = `<button class="btn btn--dark" type="submit" form="eventForm">${ico('calendar-plus')}排入时间表</button>`;
    }
    setSheet({
      kicker: fromNote ? 'FROM A NOTE' : existing ? 'EDIT EVENT' : 'NEW EVENT',
      title: fromNote ? '把想法排进时间表' : existing ? '编辑事项' : '排入一件事',
      body: formBody, foot, sheet: 'event', focusSelector: '#eventTitle'
    });
  }

  /* ───────────── Note sheet ───────────── */
  function openNoteSheet(noteId) {
    const existing = noteId ? state.notes.find((n) => n.id === noteId) : null;
    const fallbackCat = state.noteCategories.some((c) => c.id === ui.noteFilter) ? ui.noteFilter : (state.noteCategories[0] && state.noteCategories[0].id) || '';
    const selectedCat = existing ? existing.categoryId : (state.noteFilter !== 'all' ? fallbackCat : fallbackCat);
    const catPicks = state.noteCategories.map((cat) => {
      const color = validColor(cat.color, TAG_COLORS);
      return `<label class="pick pick--tone" style="--dot:var(--tag-${color})"><input class="sr-only" type="radio" name="categoryId" value="${esc(cat.id)}" ${selectedCat === cat.id ? 'checked' : ''}><span class="pick-dot"></span>${esc(cat.name)}</label>`;
    }).join('');
    const convert = existing ? `<button class="note-convert" type="button" data-action="convert-note" data-id="${esc(existing.id)}">${ico('calendar-plus')}<span><b>把它排进时间表</b><small>给这条想法一个具体的时段</small></span>${ico('chevron-right')}</button>` : '';
    const body = `${convert}
      <form id="noteForm" class="form-grid" data-form="note" novalidate>
        <input type="hidden" name="id" value="${esc(existing ? existing.id : '')}">
        <p class="form-error" data-form-error role="alert"></p>
        <div class="field">
          <label class="field-label" for="noteTitle">标题 <small>选填</small></label>
          <input class="input" id="noteTitle" name="title" type="text" maxlength="42" placeholder="给这个念头起个名字" value="${esc(existing ? existing.title || '' : '')}" autocomplete="off">
        </div>
        <div class="field">
          <label class="field-label" for="noteBody">此刻的想法</label>
          <textarea class="textarea textarea--tall textarea--serif" id="noteBody" name="body" maxlength="2000" placeholder="别整理得太完美，先写下来。">${esc(existing ? existing.body || '' : '')}</textarea>
        </div>
        <div class="field">
          <span class="field-label">放进哪个分类？ <small>${state.noteCategories.length} 个分类</small></span>
          <div class="pick-row" role="radiogroup" aria-label="想法分类">${catPicks}</div>
        </div>
        <label class="switch-row" for="notePinned">
          <span>置顶这条想法<small>它会被钉在想法墙的最前面。</small></span>
          <span class="switch"><input id="notePinned" name="pinned" type="checkbox" ${existing && existing.pinned ? 'checked' : ''}><span class="switch-track" aria-hidden="true"></span></span>
        </label>
      </form>`;
    let foot;
    if (existing) {
      foot = `<div class="foot-left"><button class="icon-btn icon-btn--danger" type="button" data-action="ask-delete" data-kind="note" data-id="${esc(existing.id)}" aria-label="删除想法" title="删除想法">${ico('trash')}</button></div><button class="btn btn--dark" type="submit" form="noteForm">${ico('check')}保存修改</button>`;
    } else {
      foot = `<button class="btn btn--dark" type="submit" form="noteForm">${ico('check')}收好这条想法</button>`;
    }
    setSheet({
      kicker: existing ? 'EDIT THOUGHT' : 'CAPTURE A THOUGHT',
      title: existing ? '编辑想法' : '记下这一刻',
      body, foot, sheet: 'note', focusSelector: existing ? '#noteBody' : '#noteTitle'
    });
  }

  function openCategorySheet() {
    const swatches = TAG_COLORS.map((key, i) => `<label class="swatch" title="分类颜色"><input class="sr-only" type="radio" name="color" value="${key}" ${i === 0 ? 'checked' : ''} aria-label="选择标签颜色 ${i + 1}"><span style="--sw:var(--tag-${key});--sw-ink:${TAG_INK[key]}">${ico('check')}</span></label>`).join('');
    const body = `<form id="categoryForm" class="form-grid" data-form="category" novalidate>
      <p class="form-error" data-form-error role="alert"></p>
      <p class="sheet-lead">分类不用多，能让你下次更快找到它就好。</p>
      <div class="field">
        <label class="field-label" for="categoryName">分类名称</label>
        <input class="input" id="categoryName" name="name" type="text" maxlength="8" placeholder="例如：灵感采集、读书、复盘…" autocomplete="off">
      </div>
      <div class="field">
        <span class="field-label">选一个标记色</span>
        <div class="swatches" role="radiogroup" aria-label="标记色">${swatches}</div>
      </div>
    </form>`;
    setSheet({
      kicker: 'NEW CATEGORY', title: '新建一个分类', body, sheet: 'category',
      foot: `<button class="btn btn--dark" type="submit" form="categoryForm">${ico('check')}建好分类</button>`,
      focusSelector: '#categoryName'
    });
  }

  /* ───────────── Milestone sheet ───────────── */
  function openMilestoneSheet(milestoneId) {
    const existing = milestoneId ? state.milestones.find((m) => m.id === milestoneId) : null;
    const now = new Date();
    const fallback = {
      title: '', date: dateKey(addDays(now, 7)), time: '09:00', kind: '里程碑',
      goalId: '', note: '', remindDays: [1, 3], done: false
    };
    const m = existing || fallback;
    const remindDays = Array.isArray(m.remindDays) ? m.remindDays.map(Number) : [];
    const kindOpts = MS_KINDS.map((k) => `<option value="${k}" ${m.kind === k ? 'selected' : ''}>${k}</option>`).join('');
    const goalOpts = `<option value="">不关联主线</option>` + state.goals.map((g) => `<option value="${esc(g.id)}" ${m.goalId === g.id ? 'selected' : ''}>${esc(g.title)}</option>`).join('');
    const reminds = REMIND_VALUES.map((n) => `<label class="pick"><input class="sr-only" type="checkbox" name="remindDays" value="${n}" ${remindDays.includes(n) ? 'checked' : ''}><span>${n === 0 ? '当天' : `提前 ${n} 天`}</span></label>`).join('');
    const body = `<form id="milestoneForm" class="form-grid" data-form="milestone" novalidate>
      <input type="hidden" name="id" value="${esc(existing ? existing.id : '')}">
      <p class="form-error" data-form-error role="alert"></p>
      <div class="field">
        <label class="field-label" for="milestoneTitle">重要的事</label>
        <input class="input" id="milestoneTitle" name="title" type="text" maxlength="48" placeholder="例如：交互设计课程结课路演" value="${esc(m.title || '')}" autocomplete="off">
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="milestoneDate">日期</label><input class="input" id="milestoneDate" name="date" type="date" value="${esc(m.date || '')}" required></div>
        <div class="field"><label class="field-label" for="milestoneTime">时间</label><input class="input" id="milestoneTime" name="time" type="time" value="${esc(m.time || '09:00')}" required></div>
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="milestoneKind">类型</label><div class="select-wrap"><select class="select" id="milestoneKind" name="kind">${kindOpts}</select>${ico('chevron-down')}</div></div>
        <div class="field"><label class="field-label" for="milestoneGoal">关联主线 <small>选填</small></label><div class="select-wrap"><select class="select" id="milestoneGoal" name="goalId">${goalOpts}</select>${ico('chevron-down')}</div></div>
      </div>
      <div class="field">
        <span class="field-label">提前多久提醒你？ <small>可多选</small></span>
        <div class="pick-row" role="group" aria-label="提醒时间">${reminds}</div>
        <p class="field-hint">当天一定会提醒；其余选中的日子，会在打开长线时出现提醒标记。</p>
      </div>
      <div class="field">
        <label class="field-label" for="milestoneNote">想提醒自己的话 <small>选填</small></label>
        <textarea class="textarea" id="milestoneNote" name="note" rows="3" maxlength="300" placeholder="要带的东西、到场时间、给自己的打气…">${esc(m.note || '')}</textarea>
      </div>
    </form>`;
    let foot;
    if (existing) {
      foot = `<div class="foot-left">
          <button class="icon-btn icon-btn--danger" type="button" data-action="ask-delete" data-kind="milestone" data-id="${esc(existing.id)}" aria-label="删除节点" title="删除节点">${ico('trash')}</button>
          <button class="icon-btn icon-btn--soft" type="button" data-action="export-ics-one" data-id="${esc(existing.id)}" aria-label="导出到系统日历" title="导出 .ics 到系统日历">${ico('download')}</button>
        </div><button class="btn btn--dark" type="submit" form="milestoneForm">${ico('check')}保存修改</button>`;
    } else {
      foot = `<button class="btn btn--dark" type="submit" form="milestoneForm">${ico('flag')}记下这个日子</button>`;
    }
    setSheet({
      kicker: existing ? 'EDIT MILESTONE' : 'PIN A MILESTONE',
      title: existing ? '编辑重要节点' : '记下一个重要日子',
      body, foot, sheet: 'milestone', focusSelector: '#milestoneTitle'
    });
  }

  /* ───────────── Goal sheet ───────────── */
  function colorSwatches(selected, colors = GOAL_COLORS) {
    return colors.map((key) => `<label class="swatch" title="主线颜色"><input class="sr-only" type="radio" name="color" value="${key}" ${key === selected ? 'checked' : ''} aria-label="选择颜色 ${key}"><span style="--sw:var(--evt-${key}-bg);--sw-ink:var(--evt-${key}-ink)">${ico('check')}</span></label>`).join('');
  }

  function stageEditRowHTML(stage = {}) {
    return `<div class="edit-row stage-edit-row" data-stage-id="${esc(stage.id || '')}">
      <input class="row-check stage-done" type="checkbox" ${stage.done ? 'checked' : ''} aria-label="这个阶段已完成">
      <input class="row-input stage-title-input" type="text" maxlength="56" value="${esc(stage.title || '')}" placeholder="一个走得动的小阶段" aria-label="阶段名称" autocomplete="off">
      <button class="row-remove" type="button" data-action="remove-edit-row" aria-label="移除阶段" title="移除阶段">${ico('x')}</button>
    </div>`;
  }

  function openGoalSheet(goalId) {
    const existing = goalId ? state.goals.find((g) => g.id === goalId) : null;
    const defaultColor = GOAL_COLORS[state.goals.length % GOAL_COLORS.length];
    const g = existing || { title: '', area: '', color: defaultColor, targetDate: dateKey(addDays(new Date(), 365)), vision: '', stages: [{ id: '', title: '', done: false }] };
    const stages = (g.stages && g.stages.length) ? g.stages : [{ id: '', title: '', done: false }];
    const body = `<form id="goalForm" class="form-grid" data-form="goal" novalidate>
      <input type="hidden" name="id" value="${esc(existing ? existing.id : '')}">
      <p class="form-error" data-form-error role="alert"></p>
      <p class="sheet-lead">主线不是待办清单。它回答的是：未来一段时间，你想把精力持续放在哪里？</p>
      <div class="field">
        <label class="field-label" for="goalTitle">你想成为 / 做到什么</label>
        <input class="input" id="goalTitle" name="title" type="text" maxlength="44" placeholder="例如：成为能独立交付产品的设计师" value="${esc(g.title || '')}" autocomplete="off">
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="goalArea">领域</label><input class="input" id="goalArea" name="area" type="text" maxlength="8" placeholder="职业 / 身心 / 视野" value="${esc(g.area || '')}" autocomplete="off"></div>
        <div class="field"><label class="field-label" for="goalTarget">目标月份</label><input class="input" id="goalTarget" name="targetDate" type="date" value="${esc(g.targetDate || '')}" required></div>
      </div>
      <div class="field">
        <label class="field-label" for="goalVision">为什么它值得你长期投入？ <small>选填</small></label>
        <textarea class="textarea textarea--serif" id="goalVision" name="vision" rows="3" maxlength="240" placeholder="写下你想抵达的那个画面。累的时候，它会提醒你为什么出发。">${esc(g.vision || '')}</textarea>
      </div>
      <div class="field">
        <span class="field-label">给这条主线选个颜色</span>
        <div class="swatches" role="radiogroup" aria-label="主线颜色">${colorSwatches(validColor(g.color, GOAL_COLORS))}</div>
      </div>
      <div class="field">
        <span class="field-label">阶段清单 <small>做到一个，就勾掉一个</small></span>
        <div class="edit-list" id="stageRows">${stages.map(stageEditRowHTML).join('')}</div>
        <button class="add-row-btn" type="button" data-action="add-stage-row">${ico('plus')}添加一个阶段</button>
      </div>
    </form>`;
    const foot = `${existing ? `<div class="foot-left"><button class="icon-btn icon-btn--danger" type="button" data-action="ask-delete" data-kind="goal" data-id="${esc(existing.id)}" aria-label="移除主线" title="移除主线">${ico('trash')}</button></div>` : ''}<button class="btn btn--dark" type="submit" form="goalForm">${ico('check')}${existing ? '保存修改' : '开始这条主线'}</button>`;
    setSheet({
      kicker: existing ? 'EDIT LONG LINE' : 'DRAW A LONG LINE',
      title: existing ? '编辑长期主线' : '画下一条长线',
      body, foot, sheet: 'goal', focusSelector: '#goalTitle'
    });
  }

  /* ───────────── Learning plan sheet ───────────── */
  function taskRowHTML(task = {}) {
    const done = !!task.done;
    return `<div class="edit-task ${done ? 'is-done' : ''}" data-task-id="${esc(task.id || '')}" data-completed-at="${esc(task.completedAt || '')}">
      <input class="row-check task-done-input" type="checkbox" ${done ? 'checked' : ''} aria-label="任务已完成">
      <input class="task-title-input" type="text" maxlength="64" value="${esc(task.title || '')}" placeholder="下一步做哪件小事" aria-label="任务名称" autocomplete="off">
      <span class="task-min-wrap"><input class="task-min-input" type="number" min="5" max="480" step="5" value="${Number(task.minutes) || 30}" aria-label="预计分钟数"></span>
      <button class="row-remove" type="button" data-action="remove-edit-row" aria-label="移除任务" title="移除任务">${ico('x')}</button>
      <div class="task-row-sub"><span>截止</span><input class="task-due-input" type="date" value="${esc(task.dueDate || '')}" aria-label="截止日期"></div>
    </div>`;
  }

  function openPlanSheet(planId) {
    const existing = planId ? state.learning.find((p) => p.id === planId) : null;
    const defaultColor = GOAL_COLORS[state.learning.length % GOAL_COLORS.length];
    const plan = existing || { title: '', area: '', color: defaultColor, weeklyHours: 3, targetDate: dateKey(addDays(new Date(), 30)), note: '', tasks: [{ id: '', title: '', minutes: 30, done: false, dueDate: '' }] };
    const tasks = (plan.tasks && plan.tasks.length) ? plan.tasks : [{ id: '', title: '', minutes: 30, done: false, dueDate: '' }];
    const body = `<form id="planForm" class="form-grid" data-form="plan" novalidate>
      <input type="hidden" name="id" value="${esc(existing ? existing.id : '')}">
      <p class="form-error" data-form-error role="alert"></p>
      <div class="field">
        <label class="field-label" for="planTitle">想学会什么</label>
        <input class="input" id="planTitle" name="title" type="text" maxlength="44" placeholder="例如：雅思 7.0：从 6.0 出发" value="${esc(plan.title || '')}" autocomplete="off">
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="planArea">领域</label><input class="input" id="planArea" name="area" type="text" maxlength="8" placeholder="语言 / 专业 / 阅读" value="${esc(plan.area || '')}" autocomplete="off"></div>
        <div class="field"><label class="field-label" for="planWeekly">每周投入 <small>小时</small></label><input class="input" id="planWeekly" name="weeklyHours" type="number" min="0.5" max="60" step="0.5" value="${esc(fmtNum(Number(plan.weeklyHours) || 3))}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="planTarget">目标月份</label><input class="input" id="planTarget" name="targetDate" type="date" value="${esc(plan.targetDate || '')}" required></div>
        <div class="field"><label class="field-label" for="planColorBtn">计划色</label><div class="swatches" id="planColorBtn" role="radiogroup" aria-label="计划颜色">${colorSwatches(validColor(plan.color, GOAL_COLORS))}</div></div>
      </div>
      <div class="field">
        <label class="field-label" for="planNote">给自己的学习说明 <small>选填</small></label>
        <textarea class="textarea" id="planNote" name="note" rows="2" maxlength="200" placeholder="怎么学、为什么这样安排">${esc(plan.note || '')}</textarea>
      </div>
      <div class="field">
        <span class="field-label">下一步清单 <small>勾选即完成，自动计入本周投入</small></span>
        <div class="edit-task-list" id="taskRows">${tasks.map(taskRowHTML).join('')}</div>
        <button class="add-row-btn" type="button" data-action="add-task-row">${ico('plus')}添加一项任务</button>
      </div>
    </form>`;
    const foot = `${existing ? `<div class="foot-left"><button class="icon-btn icon-btn--danger" type="button" data-action="ask-delete" data-kind="plan" data-id="${esc(existing.id)}" aria-label="删除计划" title="删除计划">${ico('trash')}</button></div>` : ''}<button class="btn btn--dark" type="submit" form="planForm">${ico('check')}${existing ? '保存修改' : '开始学习计划'}</button>`;
    setSheet({
      kicker: existing ? 'EDIT STUDY PLAN' : 'NEW STUDY PLAN',
      title: existing ? '编辑学习计划' : '新建学习计划',
      body, foot, sheet: 'plan', focusSelector: '#planTitle'
    });
  }

  /* ───────────── Reminder sheet & notifications ───────────── */
  function notificationPermission() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  function openReminderSheet() {
    const now = new Date();
    const upcoming = sortedMilestones().filter((m) => !m.done);
    const perm = notificationPermission();
    let statusClass = ''; let statusLabel = ''; let actionButtons = '';
    if (perm === 'unsupported') {
      statusClass = 'is-off'; statusLabel = '当前浏览器不支持系统通知';
    } else if (perm === 'granted') {
      statusLabel = '系统通知已开启';
      actionButtons += `<button class="btn btn--outline btn--sm" type="button" data-action="test-notification">${ico('bell')}发送测试提醒</button>`;
    } else if (perm === 'denied') {
      statusClass = 'is-denied'; statusLabel = '通知已被浏览器拦截';
    } else {
      statusClass = 'is-off'; statusLabel = '尚未开启系统通知';
      actionButtons += `<button class="btn btn--dark btn--sm" type="button" data-action="enable-notifications">${ico('bell-ringing')}开启系统通知</button>`;
    }
    actionButtons += `<button class="btn btn--outline btn--sm" type="button" data-action="export-ics-all">${ico('download')}导出全部节点 .ics</button>`;
    const helpText = perm === 'denied'
      ? '如需开启，请在浏览器的站点设置里把「通知」改为允许；也可以直接把节点导出到系统日历。'
      : '长线会在打开应用时检查节点，并在设定的提醒日发一条通知。关闭页面后的提醒，请交给系统日历。';
    const list = upcoming.length
      ? upcoming.map((m) => {
        const date = fromKey(m.date);
        const hasReminder = Array.isArray(m.remindDays) && m.remindDays.length > 0;
        return `<div class="rem-item ${hasReminder ? '' : 'is-off'}">
          <div class="rem-date"><b>${pad2(date.getDate())}</b>${date.getMonth() + 1} 月</div>
          <div class="rem-main"><span class="rem-title">${esc(m.title)}</span><span class="rem-sub">${esc(m.kind || '节点')} · ${esc(m.time || '')} · ${esc(fullReminderLabel(m))}</span></div>
          <span class="rem-status">${esc(countdownForDate(m.date, now))}</span>
        </div>`;
      }).join('')
      : `<p class="field-hint">还没有待赴的重要节点。记下一个日子后，它就会出现在这里。</p>`;
    const body = `<p class="sheet-lead">重要的日子不必靠记性。让长线在节点到来之前，轻轻提醒你。</p>
      <div class="notify-card">
        <span class="notify-icon" aria-hidden="true">${ico('bell')}</span>
        <div class="notify-copy">
          <h3>系统通知</h3>
          <p>${esc(helpText)}</p>
          <span class="status-pill ${statusClass}"><i aria-hidden="true"></i>${esc(statusLabel)}</span>
          <div class="notify-actions">${actionButtons}</div>
        </div>
      </div>
      <p class="note-inline" style="margin-top:10px"><strong>应用内提醒始终有效：</strong>节点临近时，会在「今天」和「成长」页出现提醒标记。</p>
      <div class="sheet-sec-label"><span>即将到来</span><small>${upcoming.length} 个节点 · ${esc(todayKey().replaceAll('-', '.'))}</small></div>
      <div class="rem-list">${list}</div>`;
    setSheet({
      kicker: 'GENTLE REMINDERS', title: '重要节点提醒', body, sheet: 'reminders',
      foot: `<button class="btn btn--dark" type="button" data-action="close-sheet">${ico('check')}完成</button>`
    });
  }

  function enableNotifications() {
    if (!('Notification' in window)) { toast('这个浏览器不支持系统通知，可以改用日历导出'); return; }
    let handled = false;
    const finish = (perm) => {
      if (handled) return; handled = true;
      if (perm === 'granted') {
        openReminderSheet();
        sendDueNotifications(true);
        toast('系统通知已开启');
      } else {
        openReminderSheet();
        toast(perm === 'denied' ? '通知权限被拦住了，可在浏览器的站点设置里开启' : '还没有开启通知权限');
      }
    };
    try {
      const result = Notification.requestPermission(finish);
      if (result && typeof result.then === 'function') result.then(finish).catch(() => toast('无法请求通知权限，请稍后再试'));
    } catch (err) { toast('无法请求通知权限，请稍后再试'); }
  }

  function sendDueNotifications(forceToast) {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      if (forceToast) toast('系统通知尚未开启');
      return;
    }
    let notified = {};
    try { notified = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}') || {}; } catch (err) { notified = {}; }
    const now = new Date(); const today = dateKey(now); let count = 0; let failed = false;
    state.milestones.filter((m) => isReminderDue(m, now)).forEach((m) => {
      const key = `${m.id}|${today}`;
      if (notified[key]) return;
      const diff = milestoneDays(m, now);
      const title = diff === 0 ? `就是今天：${m.title}` : `还有 ${diff} 天：${m.title}`;
      const body = `${fmtMonthDay(m.date)} ${m.time || ''} · ${m.kind || '节点'}${m.note ? `\n${m.note}` : ''}`;
      try {
        new Notification(title, { body, tag: key });
        notified[key] = Date.now(); count += 1;
      } catch (err) { failed = true; }
    });
    Object.keys(notified).forEach((k) => { if (!k.endsWith(`|${today}`)) delete notified[k]; });
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified)); } catch (err) { /* noop */ }
    if (count > 0) toast(`已发出 ${count} 条系统提醒`);
    else if (forceToast && failed) toast('系统通知没能发出，可以试试导出 .ics');
    else if (forceToast) toast('今天已经提醒过啦');
  }

  function testNotification() {
    if (!('Notification' in window) || Notification.permission !== 'granted') { toast('系统通知尚未开启'); return; }
    try {
      new Notification('长线 · 测试提醒', { body: '系统通知工作正常。重要节点到来前，我会再来轻轻提醒你。' });
      toast('测试提醒已发出');
    } catch (err) { toast('系统通知没能发出，可以试试导出到系统日历'); }
  }

  function maybeSendDueNotifications() {
    if (notificationPermission() === 'granted') sendDueNotifications(false);
  }

  /* ───────────── ICS export ───────────── */
  function icsEscape(value) {
    return String(value == null ? '' : value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }
  function icsDateTime(date, time) {
    let mins = hhmmToMin(time); mins = clamp(mins, 0, 1439);
    return `${String(date).replace(/-/g, '')}T${pad2(Math.floor(mins / 60))}${pad2(mins % 60)}00`;
  }
  function icsEndTime(time) {
    let mins = hhmmToMin(time) + 60;
    if (mins > 1439) mins = 1439;
    return `${pad2(Math.floor(mins / 60))}${pad2(mins % 60)}00`;
  }
  function foldIcsLine(line) {
    const encoder = new TextEncoder();
    if (encoder.encode(line).length <= 74) return line;
    const pieces = []; let current = ''; let bytes = 0;
    for (const ch of line) {
      const b = encoder.encode(ch).length;
      const limit = pieces.length === 0 ? 73 : 72;
      if (bytes + b > limit) { pieces.push(current); current = ' ' + ch; bytes = 1 + b; }
      else { current += ch; bytes += b; }
    }
    pieces.push(current);
    return pieces.join('\r\n');
  }
  function buildIcs(milestones) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Longline//Growth Assistant//ZH',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:长线 · 重要节点', 'X-WR-TIMEZONE:Asia/Shanghai',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Shanghai', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'TZNAME:CST', 'END:STANDARD', 'END:VTIMEZONE'
    ];
    milestones.forEach((m) => {
      const goal = state.goals.find((g) => g.id === m.goalId);
      const times = m.time || '09:00';
      const descBits = [m.kind || '节点', m.note || ''];
      if (goal) descBits.push(`所属主线：${goal.title}`);
      lines.push('BEGIN:VEVENT', `UID:${m.id}-${m.date}@longline.local`, `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Asia/Shanghai:${icsDateTime(m.date, times)}`, `DTEND;TZID=Asia/Shanghai:${icsDateTime(m.date, times).slice(0, 9)}${icsEndTime(times)}`,
        `SUMMARY:${icsEscape(m.title)}`, `DESCRIPTION:${icsEscape(descBits.filter(Boolean).join('\n'))}`,
        'CATEGORIES:长线');
      const days = Array.isArray(m.remindDays) && m.remindDays.length ? m.remindDays : [0];
      days.forEach((d) => {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape('长线提醒：' + m.title)}`,
          `TRIGGER:${d > 0 ? `-P${d}D` : 'PT0S'}`, 'END:VALARM');
      });
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join('\r\n') + '\r\n';
  }
  function safeFilename(value) {
    return String(value || '重要节点').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-').slice(0, 28) || '重要节点';
  }
  function downloadIcs(filename, text) {
    try {
      const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    } catch (err) { toast('导出没有成功，请再试一次'); return false; }
  }
  function exportOneIcs(id) {
    const m = state.milestones.find((x) => x.id === id); if (!m) return;
    const ok = downloadIcs(`长线-${safeFilename(m.title)}.ics`, buildIcs([m]));
    if (ok) toast('已导出日历文件，打开它就能加入系统日历');
  }
  function exportAllIcs() {
    const list = sortedMilestones().filter((m) => !m.done);
    if (!list.length) { toast('还没有可导出的重要节点'); return; }
    const ok = downloadIcs('长线-重要节点.ics', buildIcs(list));
    if (ok) toast(`已导出 ${list.length} 个节点，打开文件即可加入日历`);
  }

  /* ───────────── Deletion with confirmation ───────────── */
  function handleDelete(kind, id) {
    if (kind === 'event') {
      const item = state.events.find((e) => e.id === id); if (!item) return;
      askConfirm({
        title: '删除这件事？', text: `「${item.title}」会从时间表里移除，它的候场缓冲也会一起消失。`, label: '删除事项',
        onConfirm: () => { state.events = state.events.filter((e) => e.id !== id); saveState(); closeSheet(false); renderAll({ keepScroll: true }); toast('事项已删除'); }
      });
    } else if (kind === 'note') {
      const item = state.notes.find((n) => n.id === id); if (!item) return;
      askConfirm({
        title: '丢掉这条想法？', text: '删除后无法恢复。它所属的分类和其他想法不会受影响。', label: '删除想法',
        onConfirm: () => { state.notes = state.notes.filter((n) => n.id !== id); saveState(); closeSheet(false); renderAll({ keepScroll: true }); toast('想法已删除'); }
      });
    } else if (kind === 'milestone') {
      const item = state.milestones.find((m) => m.id === id); if (!item) return;
      askConfirm({
        title: '删除这个节点？', text: `「${item.title}」和它的提醒设置会被移除，关联的成长主线会保留。`, label: '删除节点',
        onConfirm: () => { state.milestones = state.milestones.filter((m) => m.id !== id); saveState(); closeSheet(false); renderAll({ keepScroll: true }); toast('节点已删除'); }
      });
    } else if (kind === 'goal') {
      const item = state.goals.find((g) => g.id === id); if (!item) return;
      askConfirm({
        title: '移除这条主线？', text: '主线和它的阶段清单会被删除；已经关联的重要节点会保留，只是不再挂在主线下。', label: '移除主线',
        onConfirm: () => {
          state.goals = state.goals.filter((g) => g.id !== id);
          state.milestones.forEach((m) => { if (m.goalId === id) m.goalId = ''; });
          saveState(); closeSheet(false); renderAll({ keepScroll: true }); toast('主线已移除');
        }
      });
    } else if (kind === 'plan') {
      const item = state.learning.find((p) => p.id === id); if (!item) return;
      askConfirm({
        title: '删除这份学习计划？', text: `「${item.title}」和其中的任务记录会一起删除，本周投入也会相应重算。`, label: '删除计划',
        onConfirm: () => { state.learning = state.learning.filter((p) => p.id !== id); saveState(); closeSheet(false); renderAll({ keepScroll: true }); toast('学习计划已删除'); }
      });
    }
  }

  /* ───────────── Forms ───────────── */
  function handleSubmit(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;

    if (form.id === 'quickCaptureForm') {
      e.preventDefault();
      const input = $('#quickCaptureInput'); const select = $('#quickCaptureCategory');
      const body = (input.value || '').trim();
      if (!body) { toast('先写下一点什么，再收下它'); try { input.focus(); } catch (err) { /* noop */ } return; }
      const categoryId = state.noteCategories.some((c) => c.id === select.value) ? select.value : (state.noteCategories[0] && state.noteCategories[0].id) || '';
      const cat = state.noteCategories.find((c) => c.id === categoryId);
      state.notes.unshift({ id: uid('n'), title: '', body, categoryId, createdAt: new Date().toISOString(), pinned: false });
      input.value = '';
      ui.noteFilter = 'all'; ui.noteSearch = ''; syncNotesSearchUI();
      saveState(); renderAll({ keepScroll: true });
      toast(`收进「${cat ? cat.name : '想法'}」了`);
      return;
    }

    if (!form.matches('form[data-form]')) return;
    e.preventDefault();
    form.querySelectorAll('.form-error.is-show').forEach((err) => err.classList.remove('is-show'));
    const type = form.dataset.form;
    const fd = new FormData(form);
    const val = (name) => String(fd.get(name) == null ? '' : fd.get(name)).trim();

    if (type === 'event') {
      const id = val('id'); const existing = id ? state.events.find((ev) => ev.id === id) : null;
      const title = val('title'); const date = val('date'); const start = val('start'); const end = val('end'); const kind = val('kind');
      if (!title) { showFormError(form, '先给这件事起个名字。', form.querySelector('[name="title"]')); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showFormError(form, '请选择一个有效的日期。', form.querySelector('[name="date"]')); return; }
      const sm = hhmmToMin(start); const em = hhmmToMin(end);
      if (em <= sm) { showFormError(form, '结束时间要晚于开始时间，哪怕只晚 5 分钟。', form.querySelector('[name="end"]')); return; }
      if (em - sm < 5) { showFormError(form, '一件事至少留 5 分钟吧。', form.querySelector('[name="end"]')); return; }
      const overlap = state.events.find((ev) => ev.id !== id && ev.date === date && sm < hhmmToMin(ev.end) && em > hhmmToMin(ev.start));
      if (overlap) { showFormError(form, `这个时段已经排了「${overlap.title}」。先错开时间，或点开原有事项调整。`, form.querySelector('[name="start"]')); return; }
      const payload = {
        id: existing ? existing.id : uid('e'), title, date, start, end,
        kind: EVENT_KINDS.some((k) => k.key === kind) ? kind : 'focus',
        buffer: Math.max(0, Math.round(Number(val('buffer')) || 0)),
        location: val('location'), note: val('note')
      };
      const targetTab = ui.afterEventSaveTab;
      if (existing) Object.assign(existing, payload); else state.events.push(payload);
      closeSheet(); commit(existing ? '事项已更新' : '已排入时间表');
      if (targetTab) switchTab(targetTab);
      return;
    }

    if (type === 'note') {
      const id = val('id'); const existing = id ? state.notes.find((n) => n.id === id) : null;
      const title = val('title'); const body = val('body');
      if (!body) { showFormError(form, '还没有写下内容。哪怕只有一句话，也值得被收好。', form.querySelector('[name="body"]')); return; }
      let categoryId = val('categoryId');
      if (!state.noteCategories.some((c) => c.id === categoryId)) categoryId = (state.noteCategories[0] && state.noteCategories[0].id) || '';
      const cat = state.noteCategories.find((c) => c.id === categoryId);
      const payload = { id: existing ? existing.id : uid('n'), title, body, categoryId, pinned: !!form.elements.pinned.checked, createdAt: existing ? existing.createdAt : new Date().toISOString(), updatedAt: new Date().toISOString() };
      if (existing) Object.assign(existing, payload); else state.notes.unshift(payload);
      if (!existing) { ui.noteFilter = 'all'; ui.noteSearch = ''; syncNotesSearchUI(); }
      closeSheet(); commit(existing ? '想法已更新' : `已收进「${cat ? cat.name : '想法'}」`);
      return;
    }

    if (type === 'category') {
      const name = val('name');
      if (!name) { showFormError(form, '给分类起个名字吧。', form.querySelector('[name="name"]')); return; }
      if (state.noteCategories.some((c) => c.name === name)) { showFormError(form, '已经有同名分类了，换一个名字试试。', form.querySelector('[name="name"]')); return; }
      const color = validColor(val('color'), TAG_COLORS);
      state.noteCategories.push({ id: uid('c'), name, color });
      closeSheet(); commit(`新分类「${name}」已建好`);
      return;
    }

    if (type === 'milestone') {
      const id = val('id'); const existing = id ? state.milestones.find((m) => m.id === id) : null;
      const title = val('title'); const date = val('date'); const time = val('time');
      if (!title) { showFormError(form, '先写下这个重要日子的名字。', form.querySelector('[name="title"]')); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showFormError(form, '请选择节点日期。', form.querySelector('[name="date"]')); return; }
      if (!/^\d{2}:\d{2}$/.test(time)) { showFormError(form, '请选择提醒时间。', form.querySelector('[name="time"]')); return; }
      const remindDays = [...new Set(fd.getAll('remindDays').map((x) => Number(x)).filter((n) => REMIND_VALUES.includes(n)))].sort((a, b) => a - b);
      const kind = MS_KINDS.includes(val('kind')) ? val('kind') : '里程碑';
      const goalId = state.goals.some((g) => g.id === val('goalId')) ? val('goalId') : '';
      const payload = { id: existing ? existing.id : uid('m'), title, date, time, kind, goalId, note: val('note'), remindDays, done: existing ? !!existing.done : false };
      if (existing) Object.assign(existing, payload); else state.milestones.push(payload);
      closeSheet(); commit(existing ? '节点已更新' : '重要节点已记下');
      return;
    }

    if (type === 'goal') {
      const id = val('id'); const existing = id ? state.goals.find((g) => g.id === id) : null;
      const title = val('title'); const targetDate = val('targetDate');
      if (!title) { showFormError(form, '写下你想成为或做到的样子。', form.querySelector('[name="title"]')); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) { showFormError(form, '给这条主线定一个目标月份。', form.querySelector('[name="targetDate"]')); return; }
      const stages = $$('.stage-edit-row', form).map((row) => ({
        id: row.dataset.stageId || uid('s'),
        title: row.querySelector('.stage-title-input').value.trim(),
        done: row.querySelector('.stage-done').checked
      })).filter((s) => s.title);
      if (!stages.length) {
        const first = form.querySelector('.stage-title-input');
        showFormError(form, '至少写下一个小阶段，让这条主线有落脚点。', first);
        return;
      }
      const payload = {
        id: existing ? existing.id : uid('g'), title, area: val('area') || '成长',
        color: validColor(val('color'), GOAL_COLORS), targetDate, vision: val('vision'), stages
      };
      if (existing) Object.assign(existing, payload); else state.goals.push(payload);
      closeSheet(); commit(existing ? '长期主线已更新' : '新的主线已记下');
      return;
    }

    if (type === 'plan') {
      const id = val('id'); const existing = id ? state.learning.find((p) => p.id === id) : null;
      const title = val('title'); const targetDate = val('targetDate');
      const weeklyHours = parseFloat(String(fd.get('weeklyHours') || '').replace(',', '.'));
      if (!title) { showFormError(form, '写下你想学会的事。', form.querySelector('[name="title"]')); return; }
      if (!isFinite(weeklyHours) || weeklyHours <= 0) { showFormError(form, '给这份计划安排一个大于 0 的每周投入时间。', form.querySelector('[name="weeklyHours"]')); return; }
      if (weeklyHours > 60) { showFormError(form, '每周投入超过 60 小时了，留一点余地给自己吧。', form.querySelector('[name="weeklyHours"]')); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) { showFormError(form, '给这份计划定一个目标月份。', form.querySelector('[name="targetDate"]')); return; }
      const tasks = $$('.edit-task', form).map((row) => {
        const titleInput = row.querySelector('.task-title-input'); const doneInput = row.querySelector('.task-done-input');
        const minRaw = parseInt(row.querySelector('.task-min-input').value, 10);
        const done = !!doneInput.checked;
        let completedAt = row.dataset.completedAt || null;
        if (done && !completedAt) completedAt = new Date().toISOString();
        if (!done) completedAt = null;
        return {
          id: row.dataset.taskId || uid('t'), title: titleInput.value.trim(), minutes: clamp(Number.isFinite(minRaw) ? minRaw : 30, 5, 480),
          done, dueDate: row.querySelector('.task-due-input').value || '', completedAt
        };
      }).filter((t) => t.title);
      const payload = {
        id: existing ? existing.id : uid('p'), title, area: val('area') || '学习',
        color: validColor(val('color'), GOAL_COLORS), weeklyHours, targetDate, note: val('note'), tasks
      };
      if (existing) Object.assign(existing, payload); else state.learning.push(payload);
      closeSheet(); commit(existing ? '学习计划已更新' : '新的学习计划已记下');
      return;
    }
  }

  /* ───────────── Click actions ───────────── */
  function handleActionClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    switch (action) {
      case 'go': switchTab(target.dataset.tab); break;
      case 'open-reminder-settings': openReminderSheet(); break;
      case 'close-sheet': closeSheet(); break;
      case 'close-confirm': closeConfirm(); break;
      case 'open-category-new': openCategorySheet(); break;
      case 'open-note-new': openNoteSheet(); break;
      case 'edit-note': openNoteSheet(target.dataset.id); break;
      case 'open-goal-new': openGoalSheet(); break;
      case 'open-goal-edit': openGoalSheet(target.dataset.id); break;
      case 'open-milestone-new': openMilestoneSheet(); break;
      case 'open-milestone-edit': openMilestoneSheet(target.dataset.id); break;
      case 'open-plan-new': openPlanSheet(); break;
      case 'open-plan-edit': openPlanSheet(target.dataset.id); break;
      case 'open-event-new': openEventSheet(); break;
      case 'edit-event': openEventSheet(target.dataset.id); break;

      case 'add-event-at': {
        const rect = target.getBoundingClientRect();
        const y = e.clientY - rect.top;
        if (!Number.isFinite(y) || y < -4) break;
        let mins = TIMELINE_START + Math.round((y / 60) * 2) * 30;
        mins = clamp(mins, 420, 1320);
        const dayStart = target.dataset.date === dateKey(new Date()) ? Math.max(mins, 0) : mins;
        openEventSheet(null, { date: target.dataset.date, start: minToHHMM(dayStart), end: minToHHMM(Math.min(TIMELINE_END, dayStart + 60)) });
        break;
      }

      case 'tt-prev':
      case 'tt-next': {
        if (!ui.weekAnchor) ui.weekAnchor = startOfWeek(new Date());
        ui.weekAnchor = addDays(ui.weekAnchor, (action === 'tt-next' ? 1 : -1) * 7);
        ui.ttPendingReset = true; ui.ttNeedTodayScroll = false; ui.ttScrollToNow = false;
        renderTimetable();
        break;
      }
      case 'tt-today': {
        ui.weekAnchor = startOfWeek(new Date());
        ui.ttPendingReset = false; ui.ttNeedTodayScroll = true; ui.ttScrollToNow = true;
        renderTimetable();
        break;
      }

      case 'filter-notes': {
        ui.noteFilter = target.dataset.id || 'all';
        renderNotesCategories(); renderNotesBoard(new Date());
        break;
      }
      case 'clear-note-filters': {
        ui.noteFilter = 'all'; ui.noteSearch = ''; syncNotesSearchUI();
        renderNotesCategories(); renderNotesBoard(new Date());
        break;
      }
      case 'toggle-pin': {
        const note = state.notes.find((n) => n.id === target.dataset.id); if (!note) break;
        note.pinned = !note.pinned; note.updatedAt = new Date().toISOString();
        saveState(); renderAll({ keepScroll: true });
        toast(note.pinned ? '已置顶这条想法' : '已取消置顶');
        break;
      }
      case 'convert-note': {
        const note = state.notes.find((n) => n.id === target.dataset.id); if (!note) break;
        const category = state.noteCategories.find((c) => c.id === note.categoryId);
        const guessKind = category && ['灵感', '创作'].includes(category.name) ? 'create' : category && ['学习', '阅读'].includes(category.name) ? 'study' : 'life';
        const timing = defaultNewEventTiming(new Date());
        const fallbackTitle = (note.body || '').replace(/\s+/g, ' ').trim().slice(0, 18);
        openEventSheet(null, {
          title: (note.title || fallbackTitle || '一条想法').slice(0, 40), note: (note.body || '').slice(0, 240),
          kind: guessKind, date: timing.date, start: timing.start, end: timing.end, buffer: Number(state.settings.defaultBuffer) || 15, fromNote: true
        });
        break;
      }

      case 'toggle-stage': {
        const goal = state.goals.find((g) => g.id === target.dataset.goal); if (!goal) break;
        const stage = (goal.stages || []).find((s) => s.id === target.dataset.stage); if (!stage) break;
        stage.done = !stage.done; saveState(); renderAll({ keepScroll: true });
        if (stage.done) toast('又完成一个阶段');
        break;
      }
      case 'toggle-milestone-done': {
        const m = state.milestones.find((x) => x.id === target.dataset.id); if (!m) break;
        m.done = !m.done; saveState(); renderAll({ keepScroll: true });
        toast(m.done ? '已标记为走过' : '已恢复为待完成');
        break;
      }
      case 'toggle-task': {
        const plan = state.learning.find((p) => p.id === target.dataset.plan); if (!plan) break;
        const task = (plan.tasks || []).find((t) => t.id === target.dataset.task); if (!task) break;
        task.done = !task.done;
        task.completedAt = task.done ? new Date().toISOString() : null;
        saveState(); renderAll({ keepScroll: true });
        if (task.done) toast(`完成了 ${Number(task.minutes) || 0} 分钟，记进本周投入`);
        break;
      }

      case 'ask-delete': handleDelete(target.dataset.kind, target.dataset.id); break;

      case 'add-stage-row': {
        const host = $('#stageRows'); if (!host) break;
        host.insertAdjacentHTML('beforeend', stageEditRowHTML());
        const rows = $$('.stage-edit-row', host); const last = rows[rows.length - 1];
        if (last) { const input = last.querySelector('.stage-title-input'); if (input) { input.focus(); input.scrollIntoView({ block: 'nearest' }); } }
        break;
      }
      case 'add-task-row': {
        const host = $('#taskRows'); if (!host) break;
        host.insertAdjacentHTML('beforeend', taskRowHTML());
        const rows = $$('.edit-task', host); const last = rows[rows.length - 1];
        if (last) { const input = last.querySelector('.task-title-input'); if (input) { input.focus(); input.scrollIntoView({ block: 'nearest' }); } }
        break;
      }
      case 'remove-edit-row': {
        const row = target.closest('.edit-row, .edit-task'); if (row) row.remove();
        break;
      }

      case 'enable-notifications': enableNotifications(); break;
      case 'test-notification': testNotification(); break;
      case 'export-ics-one': exportOneIcs(target.dataset.id); break;
      case 'export-ics-all': exportAllIcs(); break;
      default: break;
    }
  }

  /* ───────────── Event binding / init ───────────── */
  function bindEvents() {
    document.addEventListener('click', handleActionClick);
    document.addEventListener('submit', handleSubmit);

    document.addEventListener('input', (e) => {
      const target = e.target;
      if (target && target.id === 'noteSearch') {
        ui.noteSearch = target.value || '';
        const clear = $('#noteSearchClear'); if (clear) clear.hidden = !ui.noteSearch;
        renderNotesBoard(new Date());
        return;
      }
      const form = target && target.closest ? target.closest('form') : null;
      if (form) form.querySelectorAll('.form-error.is-show').forEach((err) => err.classList.remove('is-show'));
    });

    document.addEventListener('change', (e) => {
      const target = e.target;
      if (target && target.classList && target.classList.contains('task-done-input')) {
        const row = target.closest('.edit-task'); if (row) row.classList.toggle('is-done', target.checked);
      }
    });

    const searchClear = $('#noteSearchClear');
    if (searchClear) searchClear.addEventListener('click', () => {
      ui.noteSearch = ''; syncNotesSearchUI(); renderNotesBoard(new Date());
      const input = $('#noteSearch'); if (input) input.focus();
    });

    const confirmOk = $('#confirmOk');
    if (confirmOk) confirmOk.addEventListener('click', () => {
      const cb = ui.confirmCb; closeConfirm(); if (cb) cb();
    });

    document.addEventListener('keydown', (e) => {
      const confirmOpen = !$('#confirmLayer').hidden;
      const overlay = $('#overlay');
      if (e.key === 'Escape') {
        if (confirmOpen) { e.preventDefault(); closeConfirm(); return; }
        if (ui.sheetOpen) { e.preventDefault(); closeSheet(); return; }
      }
      if (e.key === 'Tab') {
        let container = null;
        if (confirmOpen) container = $('.confirm-box');
        else if (ui.sheetOpen) container = $('#sheet');
        if (!container) return;
        const focusables = $$('a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
          .filter((el) => el.getClientRects().length > 0);
        if (!focusables.length) { e.preventDefault(); container.focus(); return; }
        const first = focusables[0]; const last = focusables[focusables.length - 1]; const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === container || !container.contains(active)) { e.preventDefault(); last.focus(); }
        } else if (active === last || active === container) { e.preventDefault(); first.focus(); }
      }
    });

    window.addEventListener('hashchange', () => {
      const tab = location.hash.replace('#', '');
      if (PAGES.includes(tab) && tab !== ui.tab) switchTab(tab);
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !ui.sheetOpen && $('#confirmLayer').hidden) {
        renderAll({ keepScroll: true });
        maybeSendDueNotifications();
      }
    });
  }

  function init() {
    bindEvents();
    syncNotesSearchUI();
    renderAll();
    const initial = PAGES.includes(location.hash.replace('#', '')) ? location.hash.replace('#', '') : 'today';
    switchTab(initial);
    maybeSendDueNotifications();
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* offline cache is optional; the app still works online */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
