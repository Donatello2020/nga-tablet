    // =========================================================================
    // 13. 添加板块模态框、页内原版发帖/登录模态框与全屏图片灯箱
    // =========================================================================
    function renderAddBoardModal() {
        const categories = ['全部', ...new Set(PRESET_DIRECTORY.map(b => b.cat))];
        els.addCatStrip.innerHTML = categories.map(c => `
            <button type="button" class="sub-chip ${state.addModalCat === c ? 'active' : ''}" data-add-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>
        `).join('');

        const q = state.addModalQuery.trim().toLowerCase();
        const sourceList = state.addModalOnlineResults || PRESET_DIRECTORY.filter(b => {
            if (state.addModalCat !== '全部' && b.cat !== state.addModalCat) return false;
            if (!q) return true;
            return b.name.toLowerCase().includes(q)
                || (b.desc || '').toLowerCase().includes(q)
                || String(b.fid).includes(q);
        });

        const existingKeys = new Set(state.boards.map(b => boardKeyOf(b.fid, b.stid)));
        if (!sourceList.length) {
            els.presetGrid.innerHTML = '<div class="status-line" style="grid-column:1/-1">未匹配到内置版面，可点击“在线全站搜索”或在上方直接粘贴链接/输入 FID 添加</div>';
            return;
        }
        els.presetGrid.innerHTML = sourceList.map((b, i) => {
            const added = existingKeys.has(boardKeyOf(b.fid, b.stid));
            return `
                <div class="preset-card ${added ? 'added' : ''}" data-preset-idx="${i}" data-fid="${b.fid}" data-stid="${b.stid || 0}" data-name="${escapeHtml(b.name)}" data-desc="${escapeHtml(b.desc || '')}">
                    <div style="min-width:0">
                        <div style="font-weight:var(--fw-ui, 700);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.name)}</div>
                        <div style="font-size:11px;color:var(--txt-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.desc || `FID ${b.fid}`)}</div>
                    </div>
                    <span class="stat-pill ${added ? '' : 'up'}">${added ? '已添加' : '+ 添加'}</span>
                </div>
            `;
        }).join('');
    }

    async function handleManualBoardAdd(rawInput) {
        const val = String(rawInput || '').trim();
        if (!val) return;
        let fid = 0;
        let stid = 0;

        // 支持直接粘贴 URL、t前缀合集号、纯数字 FID
        if (val.includes('fid=') || val.includes('stid=')) {
            try {
                const u = new URL(val, location.origin);
                fid = Number(u.searchParams.get('fid')) || 0;
                stid = Number(u.searchParams.get('stid')) || 0;
            } catch { /* ignore */ }
        } else if (/^t(\d+)$/i.test(val)) {
            stid = Number(val.slice(1));
        } else if (/^-?\d+$/.test(val)) {
            fid = Number(val);
        }

        if (!fid && !stid) {
            // 当作关键词在线搜索版面
            try {
                const list = await NgaApi.searchBoardsOnline(val);
                state.addModalOnlineResults = list;
                renderAddBoardModal();
                showToast(list.length ? `找到 ${list.length} 个匹配版面` : '未搜到匹配版面（在线搜索需登录）');
            } catch (err) {
                showToast(err instanceof Error ? err.message : '搜索版面失败');
            }
            return;
        }

        const key = boardKeyOf(fid, stid);
        if (state.boards.some(b => boardKeyOf(b.fid, b.stid) === key)) {
            showToast('该板块已在左侧列表中');
            return;
        }

        let resolvedName = stid ? `合集 #${stid}` : `版面 ${fid}`;
        try {
            const info = await NgaApi.fetchBoard({ fid, stid, page: 1 });
            if (info.boardName) resolvedName = info.boardName;
            if (info.fid && !fid) fid = info.fid;
        } catch { /* 即使需权限无法预读标题，也允许先按编号加入 */ }

        state.boards.push({
            fid,
            stid,
            name: resolvedName,
            desc: stid ? `合集 #${stid}` : `FID ${fid}`,
        });
        saveBoards();
        renderBoardList();
        renderAddBoardModal();
        els.manualBoardInput.value = '';
        showToast(`已添加板块：${resolvedName}`);
    }

    // 页内原生模态框（发新帖 / 回复 / 引用 / 登录 / 切换账号 / 退出 / 消息）
    function openNativeModal({ title, url, mode = 'post' }) {
        clearInterval(loginPollTimer);
        if (loginMessageHandler) {
            window.removeEventListener('message', loginMessageHandler);
            loginMessageHandler = null;
        }

        const isAccountMode = mode === 'login' || mode === 'logout';
        const fullUrl = buildNativeUrl(url);
        els.nativeModalCard?.classList.toggle('large', !isAccountMode);
        els.nativeModalCard?.classList.toggle('login-mode', isAccountMode);
        els.nativeModalCard?.classList.remove('login-wide');
        els.nativeModalTitle.textContent = title;
        els.nativeExternalLink.href = fullUrl;
        els.nativeIframe.src = 'about:blank';
        els.nativeModal.classList.add('open');

        let initialLoadDone = false;
        els.nativeIframe.onload = () => {
            try {
                const doc = els.nativeIframe.contentDocument;
                const win = els.nativeIframe.contentWindow;
                if (!doc || !win) return;

                // 注入精简样式：账号窗口保持零边距无双滚动条，发帖/消息窗口隐藏原站页头页脚
                if (!doc.getElementById('nga-tablet-iframe-clean')) {
                    const st = doc.createElement('style');
                    st.id = 'nga-tablet-iframe-clean';
                    st.textContent = isAccountMode
                        ? `
                            #nga-tablet-return-btn { display: none !important; }
                            html, body {
                                margin: 0 !important;
                                padding: 0 !important;
                                width: 100% !important;
                                height: 100% !important;
                                overflow: hidden !important;
                                background: #fff8e7 !important;
                            }
                            #iff {
                                width: 100% !important;
                                height: 100% !important;
                                border: 0 !important;
                                display: block !important;
                            }
                        `
                        : `
                            #custombg, #mainmenu, #m_nav, #footer, #nga-tablet-return-btn,
                            .bbs_ads9_add, #bbs_ads9_add { display: none !important; }
                            body { padding: 8px 12px !important; background: #fff8e7 !important; }
                        `;
                    (doc.head || doc.documentElement)?.appendChild(st);
                }

                if (isAccountMode) {
                    const innerFrame = doc.getElementById('iff');
                    if (innerFrame) {
                        innerFrame.removeAttribute('scrolling');
                        innerFrame.scrolling = 'auto';
                    }
                }

                const href = win.location.href;
                const bodyText = doc.body?.textContent || '';

                if (mode === 'post' && initialLoadDone) {
                    const finished = /发贴完毕|发帖完毕|修改完毕|操作成功/.test(bodyText)
                        || (win.location.pathname !== '/post.php' && href !== 'about:blank');
                    if (finished) {
                        showToast('发布成功，正在刷新内容…');
                        setTimeout(() => {
                            closeNativeModal();
                            if (state.activeTid && title.includes('回复')) {
                                loadThread({
                                    tid: state.activeTid,
                                    page: state.readerPage,
                                    authorid: state.readerAuthorId,
                                    authorName: state.readerAuthorName,
                                    syncUrl: false,
                                });
                            } else if (state.listMode === 'board') {
                                loadBoardPage(1, false, false);
                            }
                        }, 650);
                    }
                }
                if (href !== 'about:blank') initialLoadDone = true;
            } catch { /* 跨域跳转（如第三方登录页）忽略访问异常 */ }
        };

        els.nativeIframe.src = fullUrl;

        if (isAccountMode) {
            let syncingAccount = false;
            const syncAccountAfterChange = async () => {
                if (syncingAccount) return;
                syncingAccount = true;
                clearInterval(loginPollTimer);
                NgaApi.resetFavFolderCache();
                state.favoredTids = {};
                Store.set('favoredTids', {});
                state.user = await NgaApi.fetchCurrentUser();
                state.notifications = state.user.notifications || [];
                renderUserBar();
                if (state.user.loggedIn) {
                    NgaApi.fetchBoard({ favor: true, page: 1 })
                        .then(res => mergeFavoriteThreadsIntoCache(res.threads))
                        .catch(() => {});
                } else if (state.activeTid) {
                    renderReaderHeader();
                }
                closeNativeModal();
                showToast(state.user.loggedIn ? `欢迎回来，${state.user.username}` : '已退出当前账号');
                if (state.listMode === 'board') loadBoardPage(1, false, false);
                else if (state.listMode === 'favor') switchSpecialList('favor', false);
                else if (state.listMode === 'messages') switchSpecialList('messages', false);
            };

            loginMessageHandler = e => {
                if (typeof e.data !== 'string') return;
                if (e.data === 'loginFrameWindowWidth50') {
                    els.nativeModalCard?.classList.add('login-wide');
                } else if (e.data === 'loginFrameWindowWidth25') {
                    els.nativeModalCard?.classList.remove('login-wide');
                } else if (e.data.startsWith('locationReload') || e.data.startsWith('closeAccountUi')) {
                    syncAccountAfterChange();
                }
            };
            window.addEventListener('message', loginMessageHandler);

            const prevUidCookie = readCookie('ngaPassportUid') || (state.user.uid ? String(state.user.uid) : '');
            loginPollTimer = setInterval(() => {
                const uidNow = readCookie('ngaPassportUid') || '';
                if (mode === 'login' && uidNow && /^\d+$/.test(uidNow) && uidNow !== prevUidCookie) {
                    syncAccountAfterChange();
                } else if (prevUidCookie && !uidNow) {
                    syncAccountAfterChange();
                }
            }, 900);
        }
    }

    function closeNativeModal() {
        clearInterval(loginPollTimer);
        if (loginMessageHandler) {
            window.removeEventListener('message', loginMessageHandler);
            loginMessageHandler = null;
        }
        els.nativeModal.classList.remove('open');
        els.nativeIframe.onload = null;
        els.nativeIframe.src = 'about:blank';
    }
