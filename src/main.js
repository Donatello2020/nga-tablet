    // =========================================================================
    // 15. 启动挂载与篡改猴扩展菜单
    // =========================================================================
    const FIXED_APP_TITLE = '艾泽拉斯国家地理';

    function lockDocumentTitle() {
        if (document.title !== FIXED_APP_TITLE) {
            document.title = FIXED_APP_TITLE;
        }
        try {
            const headEl = document.head || document.documentElement;
            if (headEl && !headEl.__ngaTitleLocked) {
                headEl.__ngaTitleLocked = true;
                const titleObserver = new MutationObserver(() => {
                    if (document.title !== FIXED_APP_TITLE) {
                        document.title = FIXED_APP_TITLE;
                    }
                });
                titleObserver.observe(headEl, { subtree: true, childList: true, characterData: true });
            }
        } catch { /* ignore */ }
    }

    async function bootstrap() {
        if (!document.body) return;
        lockDocumentTitle();
        setTimeout(lockDocumentTitle, 600);
        setTimeout(lockDocumentTitle, 1800);
        installNativeNotificationHook();
        setTimeout(installNativeNotificationHook, 1200);
        createAppDom();
        applyShellAttributes();
        renderBoardList();
        renderReaderFull();

        // 并行初始化用户信息与当前 URL 对应页面数据
        NgaApi.fetchCurrentUser().then(u => {
            state.user = u;
            state.notifications = u.notifications || [];
            renderUserBar();
            if (state.listMode === 'messages' && state.notiTab === 'inbox') renderThreadListFull();
            if (u.loggedIn) {
                if (state.autoCheckIn && !getCurrentUserCheckInRecord()) {
                    performDailyCheckIn({ silent: true });
                }
                NgaApi.fetchBoard({ favor: true, page: 1 })
                    .then(res => mergeFavoriteThreadsIntoCache(res.threads))
                    .catch(() => {});
            }
        });
        await applyRouteFromUrl(location.href, true);
    }

    try {
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('NGA 平板阅读：切换回原版网页', () => {
                location.href = buildNativeUrl(location.href);
            });
            GM_registerMenuCommand('NGA 平板阅读：关于版本 v' + APP_VERSION, () => {
                window.alert(`NGA 平板阅读器 v${APP_VERSION}\n当前主题：${state.theme}\n已保存板块：${state.boards.length} 个`);
            });
        }
    } catch { /* ignore */ }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
    } else {
        bootstrap();
    }