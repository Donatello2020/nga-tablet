import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCRIPT_PATH = path.join(ROOT, 'nga-tablet.user.js');
const PORT = Number(process.env.PORT) || 18765;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const PAGE_DELAY_MS = 750;

const BLOCKED_UID = 888001;
const BLOCKED_NAME = '屏蔽演示账号';

const USERS = {
    101: { uid: 101, username: '星辰楼主', regdate: 1600000000, postnum: 1280, rvrc: 120 },
    102: { uid: 102, username: '艾泽拉斯旅人', regdate: 1640000000, postnum: 456, rvrc: 45 },
    103: { uid: 103, username: '达拉然摄影师', regdate: 1670000000, postnum: 890, rvrc: 80 },
    [BLOCKED_UID]: { uid: BLOCKED_UID, username: BLOCKED_NAME, regdate: 1690000000, postnum: 12, rvrc: -5 },
};

const IMG_META = {
    'p1-f0': { title: '第 1 页 · #0 楼主', sub: '前序页面图片（后半加载完才向前补全）', c1: '#2563eb', c2: '#0ea5e9' },
    'p1-f2': { title: '第 1 页 · #2 楼', sub: '前序页面图片（与 #0 一同补全到前方）', c1: '#0284c7', c2: '#14b8a6' },
    'p1-blocked-comment': { title: '第 1 页 · #3 贴条（已屏蔽）', sub: '如果看到此图说明贴条过滤异常', c1: '#991b1b', c2: '#ef4444' },
    'p2-f4': { title: '第 2 页 · #4 楼', sub: '当前打开页 · 第 1 张图（点我进入看图）', c1: '#0f766e', c2: '#22c55e' },
    'p2-f5-blocked': { title: '第 2 页 · #5 楼（已屏蔽）', sub: '如果看到此图说明屏蔽过滤异常', c1: '#991b1b', c2: '#ef4444' },
    'p2-f6-a': { title: '第 2 页 · #6 楼 · 图 A', sub: '同一楼层多图测试（第 1 张）', c1: '#15803d', c2: '#84cc16' },
    'p2-f6-b': { title: '第 2 页 · #6 楼 · 图 B', sub: '同一楼层多图测试（第 2 张）', c1: '#65a30d', c2: '#eab308' },
    'p3-f9-blocked': { title: '第 3 页 · #9 楼（已屏蔽）', sub: '如果看到此图说明后台屏蔽过滤异常', c1: '#991b1b', c2: '#ef4444' },
    'p3-f10': { title: '第 3 页 · #10 楼', sub: '后台流式向后加载 · 第 3 页图片', c1: '#d97706', c2: '#f97316' },
    'p4-f12': { title: '第 4 页 · #12 楼', sub: '后台流式向后加载 · 末页第 1 张', c1: '#7c3aed', c2: '#ec4899' },
    'p4-f14': { title: '第 4 页 · #14 楼（末图）', sub: '全帖最后一张图 · 再点下一张应提示“已是最后一张”', c1: '#4f46e5', c2: '#a855f7' },
};

const PAGES = {
    1: [
        { pid: 1000, lou: 0, authorid: 101, subject: '【本地预览】多页流式看图 + 定位楼层演示帖（共 4 页）', content: `这里是第 1 页楼主主楼（前序页）。<br/>[img]${ORIGIN}/mock-img/p1-f0.svg[/img]`, postdate: '2026-12-20 10:00', score: 38 },
        { pid: 1001, lou: 1, authorid: 102, content: '纯文字楼层，占位测试。', postdate: '2026-12-20 10:05', score: 2 },
        { pid: 1002, lou: 2, authorid: 103, content: `第 1 页补充一张图：<br/>[img]${ORIGIN}/mock-img/p1-f2.svg[/img]`, postdate: '2026-12-20 10:10', score: 12 },
        {
            pid: 1003,
            lou: 3,
            authorid: 102,
            content: '这层主楼正常，但下面带了一条被屏蔽用户的含图贴条。',
            postdate: '2026-12-20 10:15',
            score: 1,
            comment: {
                0: { pid: 10031, authorid: BLOCKED_UID, author: BLOCKED_NAME, content: `贴条屏蔽测试 [img]${ORIGIN}/mock-img/p1-blocked-comment.svg[/img]`, postdate: '2026-12-20 10:16' },
            },
        },
    ],
    2: [
        { pid: 2001, lou: 4, authorid: 103, content: `当前打开的是第 2 页！点击下方图片进入看图模式，观察顶部进度条“先向后加载第 3、4 页 → 再向前补全第 1 页”。<br/>[img]${ORIGIN}/mock-img/p2-f4.svg[/img]`, postdate: '2026-12-21 12:00', score: 24 },
        { pid: 2002, lou: 5, authorid: BLOCKED_UID, content: `这是被屏蔽用户的楼层，看图模式应自动跳过：<br/>[img]${ORIGIN}/mock-img/p2-f5-blocked.svg[/img]`, postdate: '2026-12-21 12:04', score: -3 },
        { pid: 2003, lou: 6, authorid: 101, content: `同一楼层放两张图测试：<br/>[img]${ORIGIN}/mock-img/p2-f6-a.svg[/img]<br/>[img]${ORIGIN}/mock-img/p2-f6-b.svg[/img]`, postdate: '2026-12-21 12:12', score: 19 },
        { pid: 2004, lou: 7, authorid: 102, content: '本页末尾纯文字楼层。', postdate: '2026-12-21 12:20', score: 0 },
    ],
    3: [
        { pid: 3001, lou: 8, authorid: 102, content: '第 3 页纯文字楼层。', postdate: '2026-12-21 15:00', score: 1 },
        { pid: 3002, lou: 9, authorid: BLOCKED_UID, content: `第 3 页被屏蔽用户发图，应自动跳过：<br/>[img]${ORIGIN}/mock-img/p3-f9-blocked.svg[/img]`, postdate: '2026-12-21 15:05', score: -1 },
        { pid: 3003, lou: 10, authorid: 103, content: `第 3 页流式加载图片：<br/>[img]${ORIGIN}/mock-img/p3-f10.svg[/img]`, postdate: '2026-12-21 15:11', score: 15 },
        { pid: 3004, lou: 11, authorid: 101, content: '第 3 页最后一层纯文字。', postdate: '2026-12-21 15:20', score: 3 },
    ],
    4: [
        { pid: 4001, lou: 12, authorid: 101, content: `第 4 页第 1 张图片：<br/>[img]${ORIGIN}/mock-img/p4-f12.svg[/img]`, postdate: '2026-12-22 18:00', score: 27 },
        { pid: 4002, lou: 13, authorid: 102, content: '第 4 页过渡文字楼层。', postdate: '2026-12-22 18:05', score: 2 },
        { pid: 4003, lou: 14, authorid: 103, content: `全帖最后一张图（#14 楼）：<br/>[img]${ORIGIN}/mock-img/p4-f14.svg[/img]`, postdate: '2026-12-22 18:10', score: 42 },
        { pid: 4004, lou: 15, authorid: 101, content: '全帖结尾纯文字楼层。', postdate: '2026-12-22 18:15', score: 5 },
    ],
};

function makeSvg(id) {
    const m = IMG_META[id] || { title: id, sub: 'Mock Preview Image', c1: '#334155', c2: '#64748b' };
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="560" viewBox="0 0 960 560">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${m.c1}"/>
      <stop offset="100%" stop-color="${m.c2}"/>
    </linearGradient>
  </defs>
  <rect width="960" height="560" rx="28" fill="url(#g)"/>
  <rect x="34" y="34" width="892" height="492" rx="20" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
  <text x="480" y="255" text-anchor="middle" fill="#ffffff" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="48" font-weight="700">${m.title}</text>
  <text x="480" y="320" text-anchor="middle" fill="rgba(255,255,255,0.92)" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="24" font-weight="500">${m.sub}</text>
  <text x="480" y="455" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-family="Consolas, monospace" font-size="18">nga-tablet local preview · ${id}</text>
</svg>`;
}

function makeReadPayload(page) {
    const p = Math.min(4, Math.max(1, Number(page) || 1));
    const rows = {};
    (PAGES[p] || []).forEach((item, idx) => {
        rows[idx] = item;
    });
    return {
        data: {
            __T: { tid: 999001, fid: 7, subject: '【本地预览】多页流式看图 + 定位楼层演示帖（共 4 页）', authorid: 101, replies: 15 },
            __F: { fid: 7, name: '艾泽拉斯议事厅' },
            __U: USERS,
            __R: rows,
            __R__ROWS_PAGE: 4,
            __ROWS: 16,
            __PAGE: p,
        },
    };
}

function makeThreadListPayload() {
    return {
        data: {
            __F: { fid: 7, name: '艾泽拉斯议事厅' },
            __T: {
                0: {
                    tid: 999001,
                    fid: 7,
                    subject: '【本地预览】多页流式看图 + 定位楼层演示帖（共 4 页）',
                    author: '星辰楼主',
                    authorid: 101,
                    replies: 15,
                    lastpost: Math.floor(Date.now() / 1000) - 120,
                    postdate: Math.floor(Date.now() / 1000) - 86400,
                },
            },
            __T__ROWS_PAGE: 35,
            __ROWS: 1,
            __PAGE: 1,
        },
    };
}

function buildHtmlShell() {
    const seedBlocked = JSON.stringify({
        [String(BLOCKED_UID)]: { uid: BLOCKED_UID, name: BLOCKED_NAME, time: Date.now() },
    });
    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>艾泽拉斯国家地理 - 本地预览</title>
</head>
<body>
<script>
localStorage.setItem('nga-tablet:v1:blockedUsers', ${JSON.stringify(seedBlocked)});
localStorage.setItem('nga-tablet:v1:autoCheckIn', 'false');
</script>
<script src="/nga-tablet.user.js"></script>
</body>
</html>`;
}

function sendJson(res, obj) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', ORIGIN);
    const p = url.pathname;

    if (p === '/nga-tablet.user.js') {
        const code = fs.readFileSync(SCRIPT_PATH, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(code);
        return;
    }

    if (p.startsWith('/mock-img/') && p.endsWith('.svg')) {
        const id = path.basename(p, '.svg');
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(makeSvg(id));
        return;
    }

    if (p === '/read.php' && url.searchParams.has('__output')) {
        const page = Number(url.searchParams.get('page')) || 1;
        await new Promise(r => setTimeout(r, PAGE_DELAY_MS));
        sendJson(res, makeReadPayload(page));
        return;
    }

    if (p === '/thread.php' && url.searchParams.has('__output')) {
        sendJson(res, makeThreadListPayload());
        return;
    }

    if (p === '/nuke.php' || p === '/app_api.php') {
        sendJson(res, { data: {} });
        return;
    }

    if (p === '/' || p === '/read.php' || p === '/thread.php') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(buildHtmlShell());
        return;
    }

    res.writeHead(404);
    res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`NGA tablet local preview running at ${ORIGIN}/read.php?tid=999001&page=2`);
});
