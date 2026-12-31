    // =========================================================================
    // 9. URL 路由同步（支持直接打开版面/帖子链接、F5 刷新、前进后退）
    // =========================================================================
    function syncUrlToState(replace = false) {
        let target = '/';
        if (state.activeTid > 0) {
            const p = new URLSearchParams({ tid: String(state.activeTid) });
            if (state.readerPage > 1) p.set('page', String(state.readerPage));
            if (state.readerAuthorId) p.set('authorid', String(state.readerAuthorId));
            target = `/read.php?${p.toString()}`;
        } else if (state.listMode === 'favor') {
            target = '/thread.php?favor=1';
        } else if (state.activeStid) {
            target = `/thread.php?stid=${state.activeStid}`;
        } else if (state.activeFid) {
            target = `/thread.php?fid=${state.activeFid}`;
        }
        const current = location.pathname + location.search;
        if (current === target) return;
        try {
            if (replace) history.replaceState(null, '', target);
            else history.pushState(null, '', target);
        } catch { /* ignore */ }
    }

    async function applyRouteFromUrl(urlStr = location.href, isInitial = false) {
        const u = new URL(urlStr, location.origin);
        const path = u.pathname.toLowerCase();
        const tid = Number(u.searchParams.get('tid')) || 0;
        const pid = Number(u.searchParams.get('pid')) || 0;
        const fid = Number(u.searchParams.get('fid')) || 0;
        const stid = Number(u.searchParams.get('stid')) || 0;
        const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
        const authorid = Number(u.searchParams.get('authorid')) || 0;
        const favor = u.searchParams.get('favor') === '1';

        if (path === '/read.php' && (tid || pid)) {
            await loadThread({ tid, pid, page, authorid, syncUrl: false, autoLoadBoard: isInitial || !state.threads.length });
            return;
        }

        if (favor) {
            await switchSpecialList('favor', false);
            return;
        }

        if (fid || stid) {
            await selectBoard({ fid, stid, syncUrl: false });
            return;
        }

        // 默认首页：打开侧栏第一个板块或上次阅读板块
        const lastBoard = Store.get('lastBoard', null);
        const fallback = lastBoard || state.boards[0] || DEFAULT_BOARDS[0];
        await selectBoard({ fid: fallback.fid, stid: fallback.stid || 0, name: fallback.name, syncUrl: false });
    }
