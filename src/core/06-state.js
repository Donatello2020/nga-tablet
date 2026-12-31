    // =========================================================================
    // 8. 应用状态与三栏交互主控制器
    // =========================================================================
    const state = {
        theme: Store.get('theme', 'warm'),
        fontSize: Store.get('fontSize', 'md'),
        fontFamily: Store.get('fontFamily', 'source-han-sans'),
        fontWeight: String(Store.get('fontWeight', '700') || '700'),
        customFont: String(Store.get('customFont', '') || ''),
        sidebarCollapsed: Boolean(Store.get('sidebarCollapsed', false)),
        leftWidth: Math.min(340, Math.max(180, Number(Store.get('leftWidth', 224)) || 224)),
        midWidth: Math.min(640, Math.max(280, Number(Store.get('midWidth', 392)) || 392)),
        boards: (() => {
            const saved = Store.get('boards', null);
            return Array.isArray(saved) && saved.length ? saved : DEFAULT_BOARDS.map(b => ({ ...b }));
        })(),
        editBoards: false,
        tempBoard: null,

        // 当前用户状态
        user: { loggedIn: false, uid: 0, username: '加载中…', avatar: '', unread: 0 },
        notifications: [],
        notiTab: 'inbox', // 'inbox' | 'myTopics' | 'myReplies'

        // 中栏状态：'board' | 'favor' | 'history' | 'messages'
        listMode: 'board',
        rootFid: 7,
        rootStid: 0,
        activeFid: 7,
        activeStid: 0,
        boardName: '艾泽拉斯议事厅',
        searchOpen: false,
        searchKey: '',
        subForums: [],
        pinnedThreads: [],
        threads: [],
        listPage: 1,
        listTotalPages: 1,
        listLoading: false,
        listError: '',
        listReqId: 0,

        // 右栏正文状态
        activeTid: 0,
        thread: null,
        posts: [],
        readerPage: 1,
        readerTotalPages: 1,
        readerLoadedPages: new Set(),
        readerAuthorId: 0,
        readerAuthorName: '',
        readerLoading: false,
        readerError: '',
        readerReqId: 0,
        votes: {}, // key: `${tid}:${pid}` -> 1 | -1

        // 已读、收藏缓存与本地历史
        readMap: Store.get('readMap', {}) || {},
        favoredTids: Store.get('favoredTids', {}) || {},
        favSubmitting: false,
        history: Store.get('history', []) || [],
        pinnedExpanded: Store.get('pinnedExpanded', {}) || {},

        // 用户备注与屏蔽列表
        userRemarks: Store.get('userRemarks', {}) || {},
        blockedUsers: Store.get('blockedUsers', {}) || {},
        userManageTab: 'remarks', // 'remarks' | 'blocks'
        hoverCard: { uid: 0, name: '', lou: null, tid: 0, anchorEl: null },

        // 每日签到状态与自动签到开关
        autoCheckIn: Boolean(Store.get('autoCheckIn', true)),
        checkInState: Store.get('checkInState', {}) || {},
        checkInSubmitting: false,

        // 灯箱状态（流式看图 + 楼层定位）
        lightbox: {
            images: [],
            seenKeys: new Set(),
            index: 0,
            scale: 1,
            panX: 0,
            panY: 0,
            tid: 0,
            authorid: 0,
            authorName: '',
            totalPages: 1,
            loadedPages: new Set(),
            forwardPages: [],
            backwardPages: [],
            phase: 'idle', // 'idle' | 'forward' | 'backward' | 'done' | 'error'
            currentScanPage: 0,
            pendingDir: 0, // 0 | 1 | -1
            sessionId: 0,
            errorCount: 0,
        },
        // 添加板块弹窗状态
        addModalCat: '全部',
        addModalQuery: '',
        addModalOnlineResults: null,
    };

    let shadow = null;
    let els = {};
    let loginPollTimer = null;
    let loginMessageHandler = null;
    let hoverShowTimer = null;
    let hoverHideTimer = null;

    function getUserRemark(uid) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return '';
        const entry = state.userRemarks[String(uidNum)];
        if (!entry) return '';
        return typeof entry === 'string' ? entry : String(entry.remark || '');
    }

    function setUserRemark(uid, name, remarkRaw) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return;
        const remark = String(remarkRaw || '').trim();
        const key = String(uidNum);
        const existingName = state.userRemarks[key]?.name || '';
        const cleanName = (name && !/^UID:\d+$/i.test(name)) ? String(name).trim() : (existingName || `UID:${uidNum}`);
        if (remark) {
            state.userRemarks[key] = {
                uid: uidNum,
                name: cleanName,
                remark,
                updatedAt: Math.floor(Date.now() / 1000),
            };
        } else {
            delete state.userRemarks[key];
        }
        Store.set('userRemarks', state.userRemarks);
        if (els.threadListContent) renderThreadListFull();
        if (els.readerInner && (state.activeTid || state.posts.length)) renderReaderFull();
        if (els.userTrigger) renderUserBar();
        if (els.userManageModal?.classList.contains('open')) renderUserManageModal();
    }

    function isUserBlocked(uid, name = '') {
        const uidNum = Number(uid) || 0;
        if (uidNum > 0 && state.blockedUsers[String(uidNum)]) return true;
        if (name) {
            const target = String(name).trim();
            if (target) {
                for (const b of Object.values(state.blockedUsers)) {
                    if (b && b.name && b.name === target) return true;
                }
            }
        }
        return false;
    }

    function setUserBlocked(uid, name, blocked) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return;
        const key = String(uidNum);
        const existingName = state.blockedUsers[key]?.name || state.userRemarks[key]?.name || '';
        const cleanName = (name && !/^UID:\d+$/i.test(name)) ? String(name).trim() : (existingName || `UID:${uidNum}`);
        if (blocked) {
            state.blockedUsers[key] = {
                uid: uidNum,
                name: cleanName,
                blockedAt: Math.floor(Date.now() / 1000),
            };
        } else {
            delete state.blockedUsers[key];
        }
        Store.set('blockedUsers', state.blockedUsers);
        if (els.threadListContent) renderThreadListFull();
        if (els.readerInner && (state.activeTid || state.posts.length)) renderReaderFull();
        if (els.userTrigger) renderUserBar();
        if (els.userManageModal?.classList.contains('open')) renderUserManageModal();
    }

    function saveBoards() {
        Store.set('boards', state.boards);
    }

    function setThreadFavored(tid, favored) {
        if (!tid) return;
        const key = String(tid);
        if (favored) {
            state.favoredTids[key] = 1;
            const keys = Object.keys(state.favoredTids);
            if (keys.length > 2000) {
                for (const k of keys.slice(0, keys.length - 1600)) delete state.favoredTids[k];
            }
        } else {
            delete state.favoredTids[key];
        }
        Store.set('favoredTids', state.favoredTids);
    }

    function mergeFavoriteThreadsIntoCache(threads) {
        if (!Array.isArray(threads) || !threads.length) return;
        let changed = false;
        for (const t of threads) {
            if (t?.tid && !state.favoredTids[String(t.tid)]) {
                state.favoredTids[String(t.tid)] = 1;
                changed = true;
            }
        }
        if (changed) {
            Store.set('favoredTids', state.favoredTids);
            if (state.activeTid && els.rightHeader) renderReaderHeader();
        }
    }

    function markThreadRead(tid, replies = 0) {
        if (!tid) return;
        state.readMap[String(tid)] = replies;
        const keys = Object.keys(state.readMap);
        if (keys.length > 1500) {
            for (const k of keys.slice(0, keys.length - 1200)) delete state.readMap[k];
        }
        Store.set('readMap', state.readMap);
    }

    function recordHistory(entry) {
        if (!entry?.tid) return;
        const filtered = state.history.filter(h => Number(h.tid) !== Number(entry.tid));
        filtered.unshift({
            tid: Number(entry.tid),
            fid: Number(entry.fid || 0),
            subject: entry.subject || '(无标题)',
            author: entry.author || '',
            boardName: entry.boardName || '',
            visitedAt: Math.floor(Date.now() / 1000),
        });
        state.history = filtered.slice(0, 150);
        Store.set('history', state.history);
    }

    function showToast(msg, duration = 2600) {
        if (!els.toastStack) return;
        const item = document.createElement('div');
        item.className = 'toast';
        item.textContent = msg;
        els.toastStack.appendChild(item);
        setTimeout(() => {
            item.style.opacity = '0';
            item.style.transition = 'opacity 0.2s ease';
            setTimeout(() => item.remove(), 220);
        }, duration);
    }
