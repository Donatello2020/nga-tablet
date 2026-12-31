    function bindAllEvents() {
        // 侧栏收起、抽屉开关、快速主题切换
        els.collapseBtn.addEventListener('click', () => {
            if (window.innerWidth <= 1099) {
                els.shell.classList.remove('drawer-open');
                return;
            }
            state.sidebarCollapsed = !state.sidebarCollapsed;
            Store.set('sidebarCollapsed', state.sidebarCollapsed);
            applyShellAttributes();
        });

        els.drawerToggleBtn.addEventListener('click', () => {
            state.sidebarCollapsed = false;
            applyShellAttributes();
            els.shell.classList.toggle('drawer-open');
        });
        els.drawerMask.addEventListener('click', () => els.shell.classList.remove('drawer-open'));

        els.quickThemeBtn.addEventListener('click', () => {
            const order = ['light', 'warm', 'dark'];
            const next = order[(order.indexOf(state.theme) + 1) % order.length];
            state.theme = next;
            Store.set('theme', next);
            applyShellAttributes();
            const names = { light: '浅色极简', warm: 'NGA 标志暖黄', dark: '深色夜间' };
            showToast(`已切换至：${names[next]}`);
        });

        // 拖拽调节左右列宽
        bindColumnResizer(
            els.resizerLeft,
            () => state.leftWidth,
            w => {
                state.leftWidth = Math.min(340, Math.max(180, w));
                els.shell.style.setProperty('--left-w', `${state.leftWidth}px`);
            },
            () => Store.set('leftWidth', state.leftWidth)
        );
        bindColumnResizer(
            els.resizerMid,
            () => state.midWidth,
            w => {
                state.midWidth = Math.min(640, Math.max(280, w));
                els.shell.style.setProperty('--mid-w', `${state.midWidth}px`);
            },
            () => Store.set('midWidth', state.midWidth)
        );

        // 板块管理、点击切换、删除与拖拽排序
        els.editBoardsBtn.addEventListener('click', () => {
            state.editBoards = !state.editBoards;
            renderBoardList();
        });

        const openAddModal = () => {
            state.addModalCat = '全部';
            state.addModalQuery = '';
            state.addModalOnlineResults = null;
            els.manualBoardInput.value = '';
            renderAddBoardModal();
            els.addBoardModal.classList.add('open');
            setTimeout(() => els.manualBoardInput.focus(), 50);
        };
        els.openAddBoardBtn.addEventListener('click', openAddModal);
        els.collapsedAddBtn.addEventListener('click', openAddModal);
        els.closeAddBoardBtn.addEventListener('click', () => els.addBoardModal.classList.remove('open'));
        els.addBoardModal.addEventListener('click', e => {
            if (e.target === els.addBoardModal) els.addBoardModal.classList.remove('open');
        });

        els.boardList.addEventListener('click', e => {
            const dismissTempBtn = e.target.closest('[data-dismiss-temp]');
            if (dismissTempBtn && state.tempBoard) {
                e.stopPropagation();
                state.tempBoard = null;
                renderBoardList();
                return;
            }
            const pinBtn = e.target.closest('[data-pin-temp]');
            if (pinBtn && state.tempBoard) {
                e.stopPropagation();
                state.boards.unshift({ ...state.tempBoard, desc: state.tempBoard.stid ? `合集 #${state.tempBoard.stid}` : `FID ${state.tempBoard.fid}` });
                const name = state.tempBoard.name;
                state.tempBoard = null;
                saveBoards();
                renderBoardList();
                showToast(`已固定到侧栏：${name}`);
                return;
            }
            const delBtn = e.target.closest('[data-del-idx]');
            if (delBtn) {
                e.stopPropagation();
                const idx = Number(delBtn.dataset.delIdx);
                if (state.boards.length <= 1) {
                    showToast('请至少保留一个板块');
                    return;
                }
                const [removed] = state.boards.splice(idx, 1);
                saveBoards();
                renderBoardList();
                showToast(`已移除：${removed.name}`);
                return;
            }
            const tempItem = e.target.closest('[data-temp-board]');
            if (tempItem && state.tempBoard) {
                selectBoard({ fid: state.tempBoard.fid, stid: state.tempBoard.stid, name: state.tempBoard.name });
                return;
            }
            const item = e.target.closest('[data-board-idx]');
            if (item) {
                const b = state.boards[Number(item.dataset.boardIdx)];
                if (b) selectBoard({ fid: b.fid, stid: b.stid, name: b.name });
            }
        });

        // 板块 HTML5 拖拽排序
        let dragSrcIdx = null;
        els.boardList.addEventListener('dragstart', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item) return;
            dragSrcIdx = Number(item.dataset.boardIdx);
            item.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });
        els.boardList.addEventListener('dragend', () => {
            dragSrcIdx = null;
            for (const n of els.boardList.querySelectorAll('.board-item')) {
                n.classList.remove('dragging', 'drag-over');
            }
        });
        els.boardList.addEventListener('dragover', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item || dragSrcIdx === null) return;
            e.preventDefault();
            for (const n of els.boardList.querySelectorAll('.board-item')) n.classList.remove('drag-over');
            item.classList.add('drag-over');
        });
        els.boardList.addEventListener('drop', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item || dragSrcIdx === null) return;
            e.preventDefault();
            const targetIdx = Number(item.dataset.boardIdx);
            if (targetIdx !== dragSrcIdx) {
                const [moved] = state.boards.splice(dragSrcIdx, 1);
                state.boards.splice(targetIdx, 0, moved);
                saveBoards();
                renderBoardList();
            }
        });

        // 添加板块模态框事件
        els.addCatStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-add-cat]');
            if (!chip) return;
            state.addModalCat = chip.dataset.addCat;
            state.addModalOnlineResults = null;
            renderAddBoardModal();
        });
        els.manualBoardInput.addEventListener('input', () => {
            state.addModalQuery = els.manualBoardInput.value;
            state.addModalOnlineResults = null;
            renderAddBoardModal();
        });
        els.manualBoardForm.addEventListener('submit', e => {
            e.preventDefault();
            handleManualBoardAdd(els.manualBoardInput.value);
        });
        els.presetGrid.addEventListener('click', e => {
            const card = e.target.closest('[data-fid]');
            if (!card) return;
            const fid = Number(card.dataset.fid) || 0;
            const stid = Number(card.dataset.stid) || 0;
            const name = card.dataset.name || '';
            const desc = card.dataset.desc || '';
            const key = boardKeyOf(fid, stid);
            const idx = state.boards.findIndex(b => boardKeyOf(b.fid, b.stid) === key);
            if (idx >= 0) {
                if (state.boards.length > 1) {
                    state.boards.splice(idx, 1);
                    saveBoards();
                    renderBoardList();
                    renderAddBoardModal();
                    showToast(`已移除：${name}`);
                }
            } else {
                state.boards.push({ fid, stid, name, desc });
                saveBoards();
                renderBoardList();
                renderAddBoardModal();
                showToast(`已添加：${name}`);
            }
        });
        els.syncFavBoardsBtn.addEventListener('click', async () => {
            if (els.syncFavBoardsBtn.disabled) return;
            try {
                els.syncFavBoardsBtn.disabled = true;
                els.syncFavBoardsBtn.textContent = '同步中…';
                const remote = await NgaApi.fetchFavoriteBoards();
                if (!remote.length) {
                    showToast('未获取到收藏版面（请确认已登录并在原站收藏过版面）');
                } else {
                    const seen = new Set(state.boards.map(b => boardKeyOf(b.fid, b.stid)));
                    let addedCount = 0;
                    for (const rb of remote) {
                        const k = boardKeyOf(rb.fid, rb.stid);
                        if (!seen.has(k)) {
                            seen.add(k);
                            state.boards.push(rb);
                            addedCount++;
                        }
                    }
                    saveBoards();
                    renderBoardList();
                    renderAddBoardModal();
                    showToast(addedCount > 0 ? `成功同步导入 ${addedCount} 个收藏版面` : '所有收藏版面已在列表中');
                }
            } catch (err) {
                showToast(`同步失败：${err instanceof Error ? err.message : String(err)}`);
            } finally {
                els.syncFavBoardsBtn.disabled = false;
                els.syncFavBoardsBtn.textContent = '☁ 一键同步账号收藏版面';
            }
        });

        // 左下角用户菜单事件
        els.userTrigger.addEventListener('click', e => {
            e.stopPropagation();
            els.userPopover.classList.toggle('open');
        });
        shadow.addEventListener('click', e => {
            if (!e.target.closest('#user-popover') && !e.target.closest('#user-trigger')) {
                els.userPopover.classList.remove('open');
            }
            if (!e.target.closest('#user-hover-card') && !e.target.closest('[data-user-uid]')) {
                closeUserHoverCard(true);
            }
            if (!e.target.closest('#mid-pager')) els.midPagerPop.classList.remove('open');
            if (!e.target.closest('#right-pager')) els.rightPagerPop.classList.remove('open');
        });

        // 全局监听指向用户名（[data-user-uid]）：弹出用户信息四宫格 + 备注 + 屏蔽悬浮卡
        els.shell.addEventListener('mouseover', e => {
            if (e.target.closest('#user-hover-card')) {
                clearTimeout(hoverHideTimer);
                return;
            }
            const userEl = e.target.closest('[data-user-uid]');
            if (!userEl) return;
            const uid = Number(userEl.dataset.userUid) || 0;
            if (uid <= 0) return;
            clearTimeout(hoverHideTimer);
            clearTimeout(hoverShowTimer);
            hoverShowTimer = setTimeout(() => {
                openUserHoverCard(userEl);
            }, 60);
        });
        els.shell.addEventListener('mouseout', e => {
            const fromUser = e.target.closest('[data-user-uid]');
            const fromCard = e.target.closest('#user-hover-card');
            if (!fromUser && !fromCard) return;
            const toEl = e.relatedTarget instanceof Element ? e.relatedTarget : null;
            if (toEl && (toEl.closest('#user-hover-card') || toEl.closest('[data-user-uid]') === fromUser)) {
                return;
            }
            closeUserHoverCard(false);
        });
        els.userHoverCard.addEventListener('mouseenter', () => {
            clearTimeout(hoverHideTimer);
        });
        els.userHoverCard.addEventListener('mouseleave', () => {
            closeUserHoverCard(false);
        });

        // 悬浮卡片内：复制 UID、保存/清除备注、屏蔽/取消屏蔽用户、只看TA
        els.ucardUidBtn.addEventListener('click', () => {
            const uid = state.hoverCard.uid;
            if (!uid) return;
            navigator.clipboard?.writeText?.(String(uid)).catch(() => {});
            showToast(`已复制 UID：${uid}`);
        });
        els.ucardRemarkForm.addEventListener('submit', e => {
            e.preventDefault();
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            const val = els.ucardRemarkInput.value.trim();
            setUserRemark(uid, uname, val);
            els.ucardRemarkInput.blur();
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(val ? `已为「${uname}」添加备注：${val}` : `已清除「${uname}」的备注`);
        });
        els.ucardClearRemarkBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            els.ucardRemarkInput.value = '';
            setUserRemark(uid, uname, '');
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(`已清除「${uname}」的备注`);
        });
        els.ucardBlockBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            const nextBlocked = !isUserBlocked(uid, uname);
            setUserBlocked(uid, uname, nextBlocked);
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(nextBlocked ? `🚫 已屏蔽「${uname}」（已折叠其楼层并隐藏其主题）` : `已取消屏蔽「${uname}」`);
        });
        els.ucardFilterBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid || !state.activeTid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || '';
            const nextId = Number(state.readerAuthorId) === Number(uid) ? 0 : Number(uid);
            closeUserHoverCard(true);
            loadThread({
                tid: state.activeTid,
                page: 1,
                authorid: nextId,
                authorName: nextId ? uname : '',
            });
        });

        // 备注与屏蔽管理模态框事件
        els.closeUserManageBtn.addEventListener('click', () => els.userManageModal.classList.remove('open'));
        els.userManageModal.addEventListener('click', e => {
            if (e.target === els.userManageModal) els.userManageModal.classList.remove('open');
        });
        els.userManageTabStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-umanage-tab]');
            if (!chip) return;
            state.userManageTab = chip.dataset.umanageTab || 'remarks';
            renderUserManageModal();
        });
        els.uManageForm.addEventListener('submit', e => {
            e.preventDefault();
            const uid = Number(els.uManageUidInput.value) || 0;
            const uname = els.uManageNameInput.value.trim() || (uid > 0 ? `UID:${uid}` : '');
            if (uid <= 0) {
                showToast('请输入有效的数字 UID');
                els.uManageUidInput.focus();
                return;
            }
            if (state.userManageTab === 'remarks') {
                const note = els.uManageNoteInput.value.trim();
                if (!note) {
                    showToast('请输入备注标签');
                    els.uManageNoteInput.focus();
                    return;
                }
                setUserRemark(uid, uname, note);
                els.uManageUidInput.value = '';
                els.uManageNameInput.value = '';
                els.uManageNoteInput.value = '';
                showToast(`已保存「${uname}」的备注：${note}`);
            } else {
                setUserBlocked(uid, uname, true);
                els.uManageUidInput.value = '';
                els.uManageNameInput.value = '';
                showToast(`🚫 已屏蔽用户：${uname}`);
            }
        });
        els.userManageList.addEventListener('click', e => {
            const editBtn = e.target.closest('[data-edit-remark-row]');
            if (editBtn) {
                els.uManageUidInput.value = editBtn.dataset.editRemarkRow || '';
                els.uManageNameInput.value = editBtn.dataset.editName || '';
                els.uManageNoteInput.value = editBtn.dataset.editVal || '';
                els.uManageNoteInput.focus();
                return;
            }
            const delRemarkBtn = e.target.closest('[data-del-remark-uid]');
            if (delRemarkBtn) {
                const rUid = Number(delRemarkBtn.dataset.delRemarkUid) || 0;
                if (rUid > 0) {
                    setUserRemark(rUid, '', '');
                    showToast('已删除该条用户备注');
                }
                return;
            }
            const unblockBtn = e.target.closest('[data-unblock-uid]');
            if (unblockBtn) {
                const bUid = Number(unblockBtn.dataset.unblockUid) || 0;
                const bName = unblockBtn.dataset.unblockName || `UID:${bUid}`;
                if (bUid > 0) {
                    setUserBlocked(bUid, bName, false);
                    showToast(`已取消屏蔽「${bName}」`);
                }
            }
        });

        // 外观与阅读设置模态框事件
        els.closeSettingsBtn.addEventListener('click', () => els.settingsModal.classList.remove('open'));
        els.settingsModal.addEventListener('click', e => {
            if (e.target === els.settingsModal) {
                els.settingsModal.classList.remove('open');
                return;
            }
            const themeBtn = e.target.closest('[data-set-theme]');
            if (themeBtn) {
                state.theme = themeBtn.dataset.setTheme;
                Store.set('theme', state.theme);
                applyShellAttributes();
                return;
            }
            const fontBtn = e.target.closest('[data-set-font]');
            if (fontBtn) {
                state.fontSize = fontBtn.dataset.setFont;
                Store.set('fontSize', state.fontSize);
                applyShellAttributes();
                return;
            }
            const weightBtn = e.target.closest('[data-set-weight]');
            if (weightBtn) {
                state.fontWeight = String(weightBtn.dataset.setWeight || '700');
                Store.set('fontWeight', state.fontWeight);
                applyShellAttributes();
            }
        });

        els.userPopover.addEventListener('click', e => {
            if (e.target.closest('#checkin-main-btn')) {
                performDailyCheckIn({ silent: false });
                return;
            }
            if (e.target.closest('#auto-checkin-btn')) {
                e.stopPropagation();
                state.autoCheckIn = !state.autoCheckIn;
                Store.set('autoCheckIn', state.autoCheckIn);
                renderUserBar();
                showToast(state.autoCheckIn ? '已开启每日自动签到' : '已关闭每日自动签到');
                if (state.autoCheckIn && state.user.loggedIn && !getCurrentUserCheckInRecord()) {
                    performDailyCheckIn({ silent: true });
                }
                return;
            }
            const actionBtn = e.target.closest('[data-menu-action]');
            if (!actionBtn) return;
            const act = actionBtn.dataset.menuAction;
            els.userPopover.classList.remove('open');
            if (act === 'favor') {
                switchSpecialList('favor');
            } else if (act === 'history') {
                switchSpecialList('history');
            } else if (act === 'messages') {
                switchSpecialList('messages', false);
            } else if (act === 'pm') {
                openNativeModal({ title: '站内短消息（私信）', url: '/nuke.php?func=message', mode: 'message' });
            } else if (act === 'settings') {
                applyShellAttributes();
                els.settingsModal.classList.add('open');
            } else if (act === 'userManage') {
                state.userManageTab = 'remarks';
                renderUserManageModal();
                els.userManageModal.classList.add('open');
            } else if (act === 'login') {
                openNativeModal({
                    title: state.user.loggedIn ? '切换 NGA 账号' : '登录 NGA 账号',
                    url: '/nuke.php?__lib=login&__act=account&login',
                    mode: 'login',
                });
            } else if (act === 'logout') {
                openNativeModal({
                    title: '退出当前账号',
                    url: '/nuke.php?__lib=login&__act=account&logout',
                    mode: 'logout',
                });
            } else if (act === 'native') {
                location.href = buildNativeUrl(location.href);
            }
        });

        // 字体族选择、自定义字体输入与本机字体枚举
        els.fontFamilySelect.addEventListener('change', () => {
            state.fontFamily = els.fontFamilySelect.value;
            Store.set('fontFamily', state.fontFamily);
            applyShellAttributes();
            if (state.fontFamily === 'custom') {
                setTimeout(() => els.customFontInput.focus(), 40);
            }
        });
        const onCustomFontUpdate = () => {
            state.customFont = els.customFontInput.value.trim();
            Store.set('customFont', state.customFont);
            applyShellAttributes();
        };
        els.customFontInput.addEventListener('input', onCustomFontUpdate);
        els.customFontInput.addEventListener('change', onCustomFontUpdate);
        els.detectFontsBtn.addEventListener('click', async e => {
            e.stopPropagation();
            if (typeof window.queryLocalFonts !== 'function') {
                showToast('当前浏览器不支持自动读取，请直接输入系统已安装字体名称');
                els.customFontInput.focus();
                return;
            }
            try {
                els.detectFontsBtn.textContent = '…';
                const fonts = await window.queryLocalFonts();
                const seen = new Set();
                for (const f of fonts) {
                    if (f?.family) seen.add(f.family);
                }
                const cjkRegex = /[\u4e00-\u9fff]|SC|CN|CJK|Hei|Song|Kai|Yuan|YaHei|Deng|WenKai|MiSans|Harmony|PingFang|Sarasa|Noto|Source/i;
                const sorted = [...seen].sort((a, b) => {
                    const ac = cjkRegex.test(a) ? 0 : 1;
                    const bc = cjkRegex.test(b) ? 0 : 1;
                    return ac !== bc ? ac - bc : a.localeCompare(b, 'zh-CN');
                });
                els.localFontsDatalist.innerHTML = sorted
                    .map(name => `<option value="${escapeHtml(name)}"></option>`)
                    .join('');
                els.customFontInput.focus();
                showToast(`已读取 ${sorted.length} 款本机字体，可在输入框搜索或下拉选择`);
            } catch {
                showToast('未获得本机字体读取授权，可直接手动输入字体名称');
            } finally {
                els.detectFontsBtn.textContent = '读取';
            }
        });

        // 中栏头部与列表事件
        els.searchToggleBtn.addEventListener('click', () => {
            state.searchOpen = !state.searchOpen;
            renderMidHeaderAndControls();
            if (state.searchOpen) setTimeout(() => els.midSearchInput.focus(), 40);
        });
        els.midSearchBar.addEventListener('submit', e => {
            e.preventDefault();
            state.searchKey = els.midSearchInput.value.trim();
            loadBoardPage(1, false, false);
        });
        els.midSearchClear.addEventListener('click', () => {
            els.midSearchInput.value = '';
            if (state.searchKey) {
                state.searchKey = '';
                loadBoardPage(1, false, false);
            } else {
                state.searchOpen = false;
                renderMidHeaderAndControls();
            }
        });
        els.refreshListBtn.addEventListener('click', () => {
            if (state.listMode === 'history') renderThreadListFull();
            else if (state.listMode === 'messages') loadNotificationsList();
            else loadBoardPage(1, false, false);
        });
        els.newPostBtn.addEventListener('click', () => {
            const fid = state.activeFid || state.rootFid;
            if (!fid) return;
            openNativeModal({
                title: `发新帖 · ${state.boardName}`,
                url: `/post.php?action=new&fid=${fid}`,
                mode: 'post',
            });
        });

        els.subforumStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-sub-fid]');
            if (!chip) return;
            state.activeFid = Number(chip.dataset.subFid) || state.rootFid;
            state.activeStid = Number(chip.dataset.subStid) || 0;
            loadBoardPage(1, false, true);
        });

        els.pinnedToggleBtn.addEventListener('click', () => {
            const bKey = boardKeyOf(state.activeFid, state.activeStid);
            state.pinnedExpanded[bKey] = !state.pinnedExpanded[bKey];
            Store.set('pinnedExpanded', state.pinnedExpanded);
            renderMidHeaderAndControls();
        });
        els.pinnedList.addEventListener('click', e => {
            const row = e.target.closest('[data-thread-tid]');
            if (row) loadThread({ tid: Number(row.dataset.threadTid), page: 1 });
        });

        els.threadListContent.addEventListener('click', async e => {
            if (e.target.closest('#clear-history-btn')) {
                state.history = [];
                Store.set('history', []);
                renderThreadListFull();
                showToast('已清空本地浏览历史');
                return;
            }
            const notiTabBtn = e.target.closest('[data-noti-tab]');
            if (notiTabBtn) {
                const nextTab = notiTabBtn.dataset.notiTab || 'inbox';
                if (state.notiTab === nextTab) return;
                state.notiTab = nextTab;
                renderMidHeaderAndControls();
                if (nextTab === 'inbox') {
                    loadNotificationsList();
                } else {
                    loadBoardPage(1, false, false);
                }
                return;
            }
            if (e.target.closest('#open-pm-inbox-btn')) {
                openNativeModal({ title: '站内短消息（私信）', url: '/nuke.php?func=message', mode: 'message' });
                return;
            }
            if (e.target.closest('#mark-all-noti-read-btn')) {
                state.notifications.forEach(n => { n.unread = false; });
                const cacheKey = `notiCache:${state.user.uid || readCookie('ngaPassportUid') || '0'}`;
                Store.set(cacheKey, state.notifications);
                state.user.unread = 0;
                renderUserBar();
                renderThreadListFull();
                showToast('已将全部提醒标为已读');
                return;
            }
            if (e.target.closest('#clear-noti-btn')) {
                await NgaApi.clearNotifications(state.user.uid);
                state.notifications = [];
                state.user.unread = 0;
                renderUserBar();
                renderThreadListFull();
                showToast('已清空提醒信息');
                return;
            }
            const muteBtn = e.target.closest('[data-noti-mute-tid]');
            if (muteBtn) {
                e.stopPropagation();
                const mTid = Number(muteBtn.dataset.notiMuteTid) || 0;
                const mPid = Number(muteBtn.dataset.notiMutePid) || 0;
                try {
                    const msg = await NgaApi.muteNotification(mTid, mPid);
                    showToast(msg);
                } catch (err) {
                    showToast(`操作失败：${err instanceof Error ? err.message : String(err)}`);
                }
                return;
            }
            const markNotiRead = cardEl => {
                if (!cardEl) return;
                const nid = cardEl.dataset.notiId;
                const item = state.notifications.find(n => n.id === nid);
                if (item && item.unread) {
                    item.unread = false;
                    const cacheKey = `notiCache:${state.user.uid || readCookie('ngaPassportUid') || '0'}`;
                    Store.set(cacheKey, state.notifications);
                    state.user.unread = state.notifications.filter(n => n.unread).length;
                    cardEl.classList.remove('is-unread');
                    cardEl.querySelector('.noti-dot-inline')?.remove();
                    renderUserBar();
                }
            };
            const singlePidBtn = e.target.closest('[data-noti-single-pid]');
            if (singlePidBtn) {
                e.stopPropagation();
                const nCard = singlePidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const sPid = Number(singlePidBtn.dataset.notiSinglePid) || 0;
                const sTid = Number(singlePidBtn.dataset.notiTid) || 0;
                const sPage = Number(singlePidBtn.dataset.notiPage) || 0;
                if (sTid && sPage > 0) {
                    loadThread({ tid: sTid, page: sPage, highlightPid: sPid });
                } else if (sTid && sPid) {
                    loadThread({ tid: sTid, pid: sPid, page: 1, to: true, highlightPid: sPid });
                } else if (sPid) {
                    loadThread({ tid: 0, pid: sPid, highlightPid: sPid });
                }
                return;
            }
            const myPidBtn = e.target.closest('[data-noti-my-pid]');
            if (myPidBtn && myPidBtn.tagName === 'BUTTON') {
                e.stopPropagation();
                const nCard = myPidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const mPid = Number(myPidBtn.dataset.notiMyPid) || 0;
                const mTid = Number(myPidBtn.dataset.notiTid) || 0;
                if (mTid && mPid) {
                    loadThread({ tid: mTid, pid: mPid, page: 1, to: true, highlightPid: mPid });
                } else if (mPid) {
                    loadThread({ tid: 0, pid: mPid, highlightPid: mPid });
                }
                return;
            }
            const pmMidBtn = e.target.closest('[data-noti-pm-mid]');
            if (pmMidBtn) {
                e.stopPropagation();
                const nCard = pmMidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const mid = Number(pmMidBtn.dataset.notiPmMid) || 0;
                openNativeModal({
                    title: `站内短消息 #${mid}`,
                    url: mid > 0 ? `/nuke.php?func=message#mid=${mid}` : '/nuke.php?func=message',
                    mode: 'message',
                });
                return;
            }
            const notiCard = e.target.closest('.noti-card');
            if (notiCard) {
                markNotiRead(notiCard);
                const pmMid = Number(notiCard.dataset.notiPm) || 0;
                if (pmMid > 0) {
                    openNativeModal({
                        title: `站内短消息 #${pmMid}`,
                        url: `/nuke.php?func=message#mid=${pmMid}`,
                        mode: 'message',
                    });
                    return;
                }
                const nTid = Number(notiCard.dataset.notiTid) || 0;
                const nReplyPid = Number(notiCard.dataset.notiReplyPid) || 0;
                const nMyPid = Number(notiCard.dataset.notiMyPid) || 0;
                const nPage = Number(notiCard.dataset.notiPage) || 0;
                const targetPid = nReplyPid || nMyPid || 0;
                if (nTid && nPage > 0) {
                    loadThread({ tid: nTid, page: nPage, highlightPid: targetPid });
                } else if (nTid && targetPid > 0) {
                    loadThread({ tid: nTid, pid: targetPid, page: 1, to: true, highlightPid: targetPid });
                } else if (nTid) {
                    loadThread({ tid: nTid, page: 1 });
                } else if (targetPid > 0) {
                    loadThread({ tid: 0, pid: targetPid, highlightPid: targetPid });
                }
                return;
            }
            if (e.target.closest('[data-retry-list]')) {
                loadBoardPage(state.listPage || 1, false, false);
                return;
            }
            if (e.target.closest('[data-open-login]')) {
                openNativeModal({ title: '登录 NGA 账号', url: '/nuke.php?__lib=login&__act=account&login', mode: 'login' });
                return;
            }
            const remarkTagInList = e.target.closest('.user-remark-tag[data-user-uid]');
            if (remarkTagInList) {
                e.stopPropagation();
                openUserHoverCard(remarkTagInList);
                setTimeout(() => els.ucardRemarkInput.focus(), 20);
                return;
            }
            const card = e.target.closest('[data-thread-tid]');
            if (card) {
                const tid = Number(card.dataset.threadTid) || 0;
                const replyPid = Number(card.dataset.threadPid) || 0;
                if (tid && replyPid > 0) {
                    loadThread({ tid, pid: replyPid, page: 1, to: true, highlightPid: replyPid });
                } else if (tid) {
                    loadThread({ tid, page: 1 });
                }
            }
        });

        // 中栏与右栏悬浮跳页器
        els.midPageBtn.addEventListener('click', e => {
            e.stopPropagation();
            els.midJumpInput.value = String(state.listPage);
            els.midPagerPop.classList.toggle('open');
        });
        els.midTopBtn.addEventListener('click', () => els.threadScroll.scrollTo({ top: 0, behavior: 'smooth' }));
        els.midJumpGo.addEventListener('click', () => {
            const p = Math.min(state.listTotalPages, Math.max(1, Number(els.midJumpInput.value) || 1));
            els.midPagerPop.classList.remove('open');
            loadBoardPage(p, false, false);
        });
        els.midPagerPop.addEventListener('click', e => {
            const j = e.target.closest('[data-mid-jump]');
            if (!j) return;
            const target = j.dataset.midJump === 'last' ? state.listTotalPages : 1;
            els.midPagerPop.classList.remove('open');
            loadBoardPage(target, false, false);
        });

        els.rightPageBtn.addEventListener('click', e => {
            e.stopPropagation();
            els.rightJumpInput.value = String(state.readerPage);
            els.rightPagerPop.classList.toggle('open');
        });
        els.rightTopBtn.addEventListener('click', () => els.readerScroll.scrollTo({ top: 0, behavior: 'smooth' }));
        els.rightJumpGo.addEventListener('click', () => {
            const p = Math.min(state.readerTotalPages, Math.max(1, Number(els.rightJumpInput.value) || 1));
            els.rightPagerPop.classList.remove('open');
            loadThread({
                tid: state.activeTid,
                page: p,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
            });
        });
        els.rightPagerPop.addEventListener('click', e => {
            const j = e.target.closest('[data-right-jump]');
            if (!j) return;
            const target = j.dataset.rightJump === 'last' ? state.readerTotalPages : 1;
            els.rightPagerPop.classList.remove('open');
            loadThread({
                tid: state.activeTid,
                page: target,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
            });
        });

        // 右栏工具栏与正文内交互
        els.mobileBackBtn.addEventListener('click', () => {
            els.shell.classList.remove('mobile-reading');
        });
        els.rightBoardChip.addEventListener('click', () => {
            if (state.thread?.fid) {
                selectBoard({ fid: state.thread.fid, stid: 0, name: state.thread.boardName });
            }
        });
        els.onlyOpBtn.addEventListener('click', () => {
            if (!state.thread) return;
            const nextAuthor = state.readerAuthorId ? 0 : Number(state.thread.opAuthorId);
            loadThread({
                tid: state.activeTid,
                page: 1,
                authorid: nextAuthor,
                authorName: nextAuthor ? '楼主' : '',
            });
        });
        els.favThreadBtn.addEventListener('click', async () => {
            const tid = state.activeTid;
            if (!tid || state.favSubmitting) return;
            const currentlyFavored = Boolean(state.favoredTids[String(tid)]);
            state.favSubmitting = true;
            els.favThreadBtn.style.opacity = '0.65';
            try {
                if (currentlyFavored) {
                    const msg = await NgaApi.removeThreadFavorite(tid);
                    setThreadFavored(tid, false);
                    renderReaderHeader();
                    if (state.listMode === 'favor') {
                        state.threads = state.threads.filter(t => Number(t.tid) !== Number(tid));
                        renderThreadListFull();
                    }
                    showToast(/成功|删除/.test(msg) ? '已取消收藏' : msg);
                } else {
                    const msg = await NgaApi.addThreadFavorite(tid);
                    setThreadFavored(tid, true);
                    renderReaderHeader();
                    showToast(msg);
                }
            } catch (err) {
                const errMsg = err instanceof Error ? err.message : String(err);
                if (!currentlyFavored && /已收藏|已经收藏|已存在/.test(errMsg)) {
                    setThreadFavored(tid, true);
                    renderReaderHeader();
                    showToast('该帖已在收藏夹中（再次点击可取消收藏）');
                } else if (currentlyFavored && /不存在|未找到|没有/.test(errMsg)) {
                    setThreadFavored(tid, false);
                    renderReaderHeader();
                    showToast('已取消收藏');
                } else {
                    showToast(`${currentlyFavored ? '取消收藏' : '收藏'}失败：${errMsg}`);
                }
            } finally {
                state.favSubmitting = false;
                els.favThreadBtn.style.opacity = '';
            }
        });
        els.refreshReaderBtn.addEventListener('click', () => {
            if (!state.activeTid) return;
            loadThread({
                tid: state.activeTid,
                page: state.readerPage,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
                syncUrl: false,
            });
        });
        els.openNativeThreadBtn.addEventListener('click', () => {
            if (!state.activeTid) return;
            window.open(buildNativeUrl(`/read.php?tid=${state.activeTid}&page=${state.readerPage}`), '_blank');
        });
        els.replyThreadBtn.addEventListener('click', () => {
            if (!state.thread) return;
            openNativeModal({
                title: `回复主题 · ${state.thread.subject}`,
                url: `/post.php?action=reply&fid=${state.thread.fid}&tid=${state.activeTid}`,
                mode: 'post',
            });
        });

        // 缩略图加载失败时自动回退到原图地址
        els.readerInner.addEventListener('error', e => {
            const img = e.target;
            if (!(img instanceof HTMLImageElement) || !img.classList.contains('bb-img')) return;
            const fallback = img.dataset.fullSrc || '';
            if (fallback && img.src !== fallback && !img.dataset.retriedFull) {
                img.dataset.retriedFull = '1';
                img.src = fallback;
            }
        }, true);

        els.readerInner.addEventListener('click', async e => {
            if (e.target.closest('[data-retry-reader]')) {
                loadThread({ tid: state.activeTid, page: state.readerPage });
                return;
            }
            if (e.target.closest('[data-open-native-thread]')) {
                location.href = buildNativeUrl(`/read.php?tid=${state.activeTid}`);
                return;
            }

            // 点击折叠楼层栏上的“取消屏蔽”按钮
            const unblockBtn = e.target.closest('[data-unblock-uid]');
            if (unblockBtn) {
                e.preventDefault();
                e.stopPropagation();
                const bUid = Number(unblockBtn.dataset.unblockUid) || 0;
                const bName = unblockBtn.dataset.unblockName || `UID:${bUid}`;
                if (bUid > 0) {
                    setUserBlocked(bUid, bName, false);
                    showToast(`已取消屏蔽「${bName}」`);
                }
                return;
            }

            // 点击用户名、头像或备注标签 -> 打开用户信息与备注/屏蔽卡片
            const userEl = e.target.closest('[data-user-uid]');
            if (userEl) {
                e.stopPropagation();
                openUserHoverCard(userEl);
                if (userEl.classList.contains('user-remark-tag')) {
                    setTimeout(() => els.ucardRemarkInput.focus(), 20);
                }
                return;
            }

            // 点击正文图片 / 动图视频 / 视频“看图”按钮 -> 打开全屏灯箱
            const openVideoBtn = e.target.closest('[data-open-video-lightbox]');
            if (openVideoBtn) {
                e.preventDefault();
                e.stopPropagation();
                const vid = openVideoBtn.closest('.bb-video-wrap')?.querySelector('.bb-video');
                if (vid) openLightbox(vid);
                return;
            }
            const videoEl = e.target.closest('.bb-video');
            if (videoEl && videoEl.dataset.isGifVideo === '1') {
                e.preventDefault();
                openLightbox(videoEl);
                return;
            }
            const img = e.target.closest('.bb-img');
            if (img) {
                openLightbox(img);
                return;
            }

            // 点击站内主题链接 -> 直接在右栏无刷新打开
            const tidLink = e.target.closest('[data-open-tid]');
            if (tidLink && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                loadThread({ tid: Number(tidLink.dataset.openTid), page: 1 });
                return;
            }

            // 点击引用楼层跳转链接 -> 本页平滑滚动高亮或跨页定位
            const jumpLink = e.target.closest('[data-jump-pid]');
            if (jumpLink && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                const pid = Number(jumpLink.dataset.jumpPid) || 0;
                const tid = Number(jumpLink.dataset.jumpTid) || state.activeTid;
                const pg = Number(jumpLink.dataset.jumpPage) || 0;
                if (tid === state.activeTid) {
                    const localFloor = els.readerInner.querySelector(`[data-pid="${pid}"]`);
                    if (localFloor) {
                        localFloor.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        localFloor.classList.add('flash-highlight');
                        setTimeout(() => localFloor.classList.remove('flash-highlight'), 2000);
                        return;
                    }
                    if (pg > 0) {
                        loadThread({ tid, page: pg, highlightPid: pid });
                        return;
                    }
                }
                loadThread({ tid: tid || 0, pid, page: pg || 1, highlightPid: pid });
                return;
            }

            // 点击“只看TA”
            const authorBtn = e.target.closest('[data-filter-author]');
            if (authorBtn) {
                const uid = Number(authorBtn.dataset.filterAuthor);
                const uname = authorBtn.dataset.filterName || '';
                const nextId = Number(state.readerAuthorId) === uid ? 0 : uid;
                loadThread({
                    tid: state.activeTid,
                    page: 1,
                    authorid: nextId,
                    authorName: nextId ? uname : '',
                });
                return;
            }

            // 点击楼层“引用/回复”
            const quoteBtn = e.target.closest('[data-quote-pid]');
            if (quoteBtn && state.thread) {
                const pid = Number(quoteBtn.dataset.quotePid) || 0;
                const lou = Number(quoteBtn.dataset.quoteLou) || 0;
                const url = pid > 0
                    ? `/post.php?action=quote&fid=${state.thread.fid}&tid=${state.activeTid}&pid=${pid}`
                    : `/post.php?action=reply&fid=${state.thread.fid}&tid=${state.activeTid}`;
                openNativeModal({
                    title: `回复 #${lou} 楼 · ${state.thread.subject}`,
                    url,
                    mode: 'post',
                });
                return;
            }

            // 点击“赞 / 踩”按钮
            const voteBtn = e.target.closest('[data-vote-pid]');
            if (voteBtn && state.activeTid) {
                const pid = Number(voteBtn.dataset.votePid) || 0;
                const val = Number(voteBtn.dataset.voteVal);
                const voteKey = `${state.activeTid}:${pid}`;
                if (state.votes[voteKey] === val) {
                    showToast('已经对该楼层表态过了');
                    return;
                }
                try {
                    const { delta, msg } = await NgaApi.votePost({ tid: state.activeTid, pid, value: val });
                    state.votes[voteKey] = val;
                    const postObj = state.posts.find(p => Number(p.pid) === pid);
                    if (postObj) postObj.score += delta;
                    const floorEl = voteBtn.closest('.floor-card');
                    if (floorEl && postObj) {
                        const scoreEl = floorEl.querySelector('.vote-score');
                        if (scoreEl) scoreEl.textContent = String(postObj.score);
                        const [upBtn, downBtn] = floorEl.querySelectorAll('.vote-btn');
                        upBtn?.classList.toggle('voted-up', val === 1);
                        downBtn?.classList.toggle('voted-down', val === -1);
                    }
                    showToast(msg);
                } catch (err) {
                    showToast(`操作失败：${err instanceof Error ? err.message : String(err)}`);
                }
            }
        });

        // 原生操作模态框关闭
        els.closeNativeModalBtn.addEventListener('click', closeNativeModal);
        els.nativeModal.addEventListener('click', e => {
            if (e.target === els.nativeModal) closeNativeModal();
        });

        // 全屏图片与动图视频灯箱控制（滚轮上下翻图、Ctrl+滚轮定点缩放、双击切换放大、放大后拖拽平移、屏蔽右键菜单、点击空白处不误退）
        shadow.getElementById('lb-close').addEventListener('click', closeLightbox);
        els.lbCloseTop?.addEventListener('click', closeLightbox);
        els.lightbox.addEventListener('contextmenu', e => {
            e.preventDefault();
        });
        els.lbDownload?.addEventListener('click', downloadCurrentLightboxMedia);
        els.lbCopyLink?.addEventListener('click', copyCurrentLightboxLink);
        els.lbCopyImg?.addEventListener('click', copyCurrentLightboxImage);
        els.lightboxImg.addEventListener('error', () => {
            const fb = els.lightboxImg.dataset.fallbackSrc || '';
            if (fb && els.lightboxImg.src !== fb && !els.lightboxImg.dataset.retriedFallback) {
                els.lightboxImg.dataset.retriedFallback = '1';
                els.lightboxImg.src = fb;
            }
        });
        let imgPanMoved = false;
        const bindLightboxPan = (mediaEl, isImg = false) => {
            if (!mediaEl) return;
            mediaEl.addEventListener('mousedown', e => {
                if (e.button !== 0 || state.lightbox.scale <= 1) return;
                e.preventDefault();
                if (isImg) imgPanMoved = false;
                const startX = e.clientX;
                const startY = e.clientY;
                const basePanX = state.lightbox.panX || 0;
                const basePanY = state.lightbox.panY || 0;
                mediaEl.classList.add('dragging');
                const onMove = ev => {
                    const dx = ev.clientX - startX;
                    const dy = ev.clientY - startY;
                    if (isImg && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) imgPanMoved = true;
                    state.lightbox.panX = basePanX + dx;
                    state.lightbox.panY = basePanY + dy;
                    mediaEl.style.transform = `translate3d(${state.lightbox.panX}px, ${state.lightbox.panY}px, 0) scale(${state.lightbox.scale})`;
                };
                const onUp = () => {
                    mediaEl.classList.remove('dragging');
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    if (isImg && imgPanMoved) {
                        setTimeout(() => { imgPanMoved = false; }, 60);
                    }
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
            });
        };
        bindLightboxPan(els.lightboxImg, true);
        bindLightboxPan(els.lightboxVideo, false);
        els.lightboxImg.addEventListener('click', e => {
            e.stopPropagation();
            if (imgPanMoved) {
                imgPanMoved = false;
                return;
            }
            if (state.lightbox.scale > 1.05) {
                zoomLightboxAt(1);
                return;
            }
            const rect = els.lightboxImg.getBoundingClientRect();
            const fitScale = (rect.width > 0 && rect.height > 0)
                ? Math.min((window.innerWidth * 0.88) / rect.width, (window.innerHeight * 0.80) / rect.height)
                : 2.2;
            if (fitScale > 1.35) {
                const targetScale = Math.min(4, Math.max(1.8, fitScale));
                zoomLightboxAt(targetScale, window.innerWidth / 2, window.innerHeight / 2);
            } else {
                zoomLightboxAt(2.2, e.clientX, e.clientY);
            }
        });
        shadow.getElementById('lb-prev').addEventListener('click', () => stepLightbox(-1));
        shadow.getElementById('lb-next').addEventListener('click', () => stepLightbox(1));
        els.lbJumpFloor.addEventListener('click', jumpToLightboxFloor);
        shadow.getElementById('lb-zoom-in').addEventListener('click', () => {
            zoomLightboxAt(state.lightbox.scale + 0.4);
        });
        shadow.getElementById('lb-zoom-out').addEventListener('click', () => {
            zoomLightboxAt(state.lightbox.scale - 0.4);
        });
        shadow.getElementById('lb-zoom-reset').addEventListener('click', () => {
            state.lightbox.scale = 1;
            state.lightbox.panX = 0;
            state.lightbox.panY = 0;
            renderLightbox();
        });
        let lbWheelStepAt = 0;
        els.lightbox.addEventListener('wheel', e => {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
                const factor = e.deltaY < 0 ? 1.18 : (1 / 1.18);
                zoomLightboxAt(state.lightbox.scale * factor, e.clientX, e.clientY);
                return;
            }
            if (Math.abs(e.deltaY) < 4) return;
            const now = Date.now();
            if (now - lbWheelStepAt < 160) return;
            lbWheelStepAt = now;
            stepLightbox(e.deltaY > 0 ? 1 : -1);
        }, { passive: false });

        window.addEventListener('keydown', e => {
            if (els.lightbox.classList.contains('open')) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    closeLightbox();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    stepLightbox(-1);
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    stepLightbox(1);
                } else if (e.key === ' ' && els.lightboxVideo && !els.lightboxVideo.hidden) {
                    const activeEl = shadow.activeElement || document.activeElement;
                    if (activeEl !== els.lightboxVideo && activeEl?.tagName !== 'BUTTON') {
                        e.preventDefault();
                        if (els.lightboxVideo.paused) els.lightboxVideo.play().catch(() => {});
                        else els.lightboxVideo.pause();
                    }
                }
                return;
            }
            if (e.key === 'Escape') {
                if (els.nativeModal.classList.contains('open')) closeNativeModal();
                if (els.addBoardModal.classList.contains('open')) els.addBoardModal.classList.remove('open');
                if (els.settingsModal.classList.contains('open')) els.settingsModal.classList.remove('open');
                if (els.userManageModal.classList.contains('open')) els.userManageModal.classList.remove('open');
                closeUserHoverCard(true);
                els.userPopover.classList.remove('open');
            }
        });

        // 触底自动续页观察器（中栏主题列表 & 右栏帖子正文）
        const midObserver = new IntersectionObserver(entries => {
            if (!entries[0]?.isIntersecting) return;
            if (state.listMode === 'history' || (state.listMode === 'messages' && state.notiTab === 'inbox') || state.listLoading || state.listError) return;
            if (state.threads.length > 0 && state.listPage < state.listTotalPages) {
                loadBoardPage(state.listPage + 1, true, false);
            }
        }, { root: els.threadScroll, rootMargin: '280px' });
        midObserver.observe(els.midSentinel);

        const rightObserver = new IntersectionObserver(entries => {
            if (!entries[0]?.isIntersecting) return;
            if (!state.activeTid || state.readerLoading || state.readerError) return;
            if (state.posts.length > 0 && state.readerPage < state.readerTotalPages) {
                loadThread({
                    tid: state.activeTid,
                    page: state.readerPage + 1,
                    authorid: state.readerAuthorId,
                    authorName: state.readerAuthorName,
                    append: true,
                    syncUrl: false,
                });
            }
        }, { root: els.readerScroll, rootMargin: '320px' });
        rightObserver.observe(els.rightSentinel);

        // 浏览器前进 / 后退路由恢复
        window.addEventListener('popstate', () => {
            if (isNativeBypassUrl()) {
                location.reload();
                return;
            }
            applyRouteFromUrl(location.href, false);
        });
    }
