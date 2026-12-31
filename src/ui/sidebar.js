    // =========================================================================
    // 10. 左栏渲染与板块增删排序逻辑
    // =========================================================================
    function applyShellAttributes() {
        if (!els.shell) return;
        els.shell.dataset.theme = state.theme;
        els.shell.dataset.font = state.fontSize;
        els.shell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
        els.shell.style.setProperty('--left-w', `${state.leftWidth}px`);
        els.shell.style.setProperty('--mid-w', `${state.midWidth}px`);

        const presetKey = FONT_PRESETS[state.fontFamily] ? state.fontFamily : 'source-han-sans';
        const baseW = Math.min(800, Math.max(300, Number(state.fontWeight) || 700));
        const uiW = Math.min(700, baseW + 100);
        const strongW = Math.min(800, baseW + 200);
        const heavyW = Math.max(700, Math.min(900, baseW + 300));

        ensureWebFontLoaded(presetKey);
        els.shell.style.setProperty('--font-sans', FONT_PRESETS[presetKey].stack(baseW, state.customFont));
        els.shell.style.setProperty('--fw-base', String(baseW));
        els.shell.style.setProperty('--fw-ui', String(uiW));
        els.shell.style.setProperty('--fw-strong', String(strongW));
        els.shell.style.setProperty('--fw-heavy', String(heavyW));

        // 同步菜单内主题、字号、字体与字重控件状态
        for (const btn of shadow.querySelectorAll('[data-set-theme]')) {
            btn.classList.toggle('active', btn.dataset.setTheme === state.theme);
        }
        for (const btn of shadow.querySelectorAll('[data-set-font]')) {
            btn.classList.toggle('active', btn.dataset.setFont === state.fontSize);
        }
        for (const btn of shadow.querySelectorAll('[data-set-weight]')) {
            btn.classList.toggle('active', String(btn.dataset.setWeight) === String(baseW));
        }
        if (els.fontFamilySelect && els.fontFamilySelect.value !== presetKey) {
            els.fontFamilySelect.value = presetKey;
        }
        if (els.customFontRow) {
            els.customFontRow.classList.toggle('open', presetKey === 'custom');
        }
        if (els.customFontInput && shadow.activeElement !== els.customFontInput) {
            els.customFontInput.value = state.customFont;
        }
        if (els.collapseBtn) {
            els.collapseBtn.title = state.sidebarCollapsed ? '展开板块侧栏' : '收起板块侧栏';
            els.collapseBtn.textContent = state.sidebarCollapsed ? '»' : '«';
        }
        const settingsBtn = shadow.querySelector('[data-menu-action="settings"]');
        if (settingsBtn) {
            const themeNames = { light: '浅色', dark: '深色', warm: 'NGA黄' };
            const fontNames = { sm: '紧凑', md: '标准', lg: '大字' };
            const summary = `${themeNames[state.theme] || '浅色'} · ${fontNames[state.fontSize] || '标准'}`;
            settingsBtn.innerHTML = `<span>⚙️ 外观与阅读设置</span><span style="color:var(--txt-muted);font-size:11px">${summary}</span>`;
        }
    }

    function ensureTempBoardIfExternal(fid, stid, name) {
        if (!fid && !stid) return;
        const key = boardKeyOf(fid, stid);
        const exists = state.boards.some(b => boardKeyOf(b.fid, b.stid) === key);
        if (exists) {
            // 顺便用接口最新名称补全未知名称
            const target = state.boards.find(b => boardKeyOf(b.fid, b.stid) === key);
            if (target && name && (/^(版面|合集)\s/.test(target.name) || !target.name)) {
                target.name = name;
                saveBoards();
            }
            // 切换回任意已收藏板块时自动收起临时浏览板块推荐
            state.tempBoard = null;
        } else {
            state.tempBoard = {
                fid: Number(fid) || 0,
                stid: Number(stid) || 0,
                name: name || (stid ? `合集 #${stid}` : `版面 ${fid}`),
                desc: '当前临时浏览',
            };
        }
    }

    function renderBoardList() {
        if (!els.boardList) return;
        els.boardList.classList.toggle('editing', state.editBoards);
        if (els.editBoardsBtn) {
            els.editBoardsBtn.textContent = state.editBoards ? '完成' : '管理';
        }

        const activeKey = state.listMode === 'board' ? boardKeyOf(state.rootFid, state.rootStid) : '';
        const fragments = [];

        if (state.tempBoard) {
            const tk = boardKeyOf(state.tempBoard.fid, state.tempBoard.stid);
            const isAct = state.listMode === 'board' && tk === activeKey;
            fragments.push(`
                <div class="board-item ${isAct ? 'active' : ''}" data-temp-board="1" title="${escapeHtml(state.tempBoard.name)}">
                    <span class="board-badge">${escapeHtml(boardMonogram(state.tempBoard.name))}</span>
                    <div class="board-meta">
                        <span class="board-name">${escapeHtml(state.tempBoard.name)}</span>
                        <span class="board-sub">临时浏览 · 未收藏</span>
                    </div>
                    <div class="temp-board-actions">
                        <button type="button" class="temp-pin-btn" data-pin-temp="1">+ 收藏</button>
                        <button type="button" class="temp-dismiss-btn" data-dismiss-temp="1" title="关闭临时板块提示">×</button>
                    </div>
                </div>
            `);
        }

        state.boards.forEach((b, idx) => {
            const k = boardKeyOf(b.fid, b.stid);
            const isAct = state.listMode === 'board' && k === activeKey;
            const subText = b.desc || (b.stid ? `合集 #${b.stid}` : `FID ${b.fid}`);
            fragments.push(`
                <div class="board-item ${isAct ? 'active' : ''}" draggable="true" data-board-idx="${idx}" title="${escapeHtml(b.name)} (${escapeHtml(subText)})">
                    <span class="board-badge">${escapeHtml(boardMonogram(b.name))}</span>
                    <div class="board-meta">
                        <span class="board-name">${escapeHtml(b.name)}</span>
                        <span class="board-sub">${escapeHtml(subText)}</span>
                    </div>
                    <button type="button" class="board-del" data-del-idx="${idx}" title="移除该板块">×</button>
                </div>
            `);
        });

        els.boardList.innerHTML = fragments.join('');

        // 同步菜单内“我的收藏 / 浏览历史 / 消息与回复提醒”高亮态
        shadow.querySelector('[data-menu-action="favor"]')?.classList.toggle('active', state.listMode === 'favor');
        shadow.querySelector('[data-menu-action="history"]')?.classList.toggle('active', state.listMode === 'history');
        shadow.querySelector('[data-menu-action="messages"]')?.classList.toggle('active', state.listMode === 'messages');
    }

    function getCurrentUserCheckInRecord() {
        const uid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
        if (!uid) return null;
        const rec = state.checkInState[String(uid)];
        if (!rec || rec.date !== getTodayDateKey()) return null;
        return rec;
    }

    async function performDailyCheckIn({ silent = false } = {}) {
        const uid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
        if (!uid) {
            if (!silent) {
                showToast('请先登录 NGA 账号后再签到');
                openNativeModal({ title: '登录 NGA 账号', url: '/nuke.php?__lib=login&__act=account&login', mode: 'login' });
            }
            return null;
        }
        if (state.checkInSubmitting) return null;
        state.checkInSubmitting = true;
        renderUserBar();

        try {
            const res = await NgaApi.dailyCheckIn();
            const record = {
                date: getTodayDateKey(),
                continued: res.continued || 0,
                sum: res.sum || 0,
                msg: res.msg || '签到成功',
            };
            state.checkInState[String(uid)] = record;
            Store.set('checkInState', state.checkInState);
            renderUserBar();

            const statSuffix = (record.continued > 0 || record.sum > 0)
                ? `（连签 ${record.continued} 天 · 累签 ${record.sum} 天）`
                : '';
            if (!silent || !res.alreadySigned) {
                showToast(
                    res.alreadySigned
                        ? `📅 今日已签到${statSuffix}`
                        : `📅 ${record.msg}${statSuffix}`
                );
            }
            return record;
        } catch (err) {
            renderUserBar();
            if (!silent) {
                showToast(`签到失败：${err instanceof Error ? err.message : String(err)}`);
            }
            return null;
        } finally {
            state.checkInSubmitting = false;
            renderUserBar();
        }
    }

    function renderUserBar() {
        if (!els.userAvatar || !els.userName || !els.userStatus) return;
        const u = state.user;
        const todayCi = getCurrentUserCheckInRecord();
        const firstChar = (u.username || '访').trim().charAt(0).toUpperCase();
        const dotHtml = u.unread > 0 ? `<span class="noti-dot">${u.unread > 99 ? '99+' : u.unread}</span>` : '';
        if (u.avatar) {
            els.userAvatar.innerHTML = `<img src="${escapeHtml(u.avatar)}" alt="">${dotHtml}`;
        } else {
            els.userAvatar.innerHTML = `<span>${escapeHtml(firstChar)}</span>${dotHtml}`;
        }
        els.userName.textContent = u.loggedIn ? u.username : '未登录访客';
        if (u.loggedIn) {
            const ciText = todayCi
                ? (todayCi.continued > 0 ? ` · 已签(${todayCi.continued}天)` : ' · 已签')
                : '';
            els.userStatus.textContent = u.unread > 0
                ? `${u.unread} 条未读提醒${ciText}`
                : `UID ${u.uid}${ciText}`;
        } else {
            els.userStatus.textContent = '点击登录或切换设置';
        }

        if (els.checkInMainBtn && els.checkInLabel && els.checkInBadge) {
            if (state.checkInSubmitting) {
                els.checkInLabel.textContent = '📅 正在签到…';
                els.checkInBadge.textContent = '请稍候';
                els.checkInBadge.classList.remove('is-done');
            } else if (todayCi) {
                els.checkInLabel.textContent = '📅 今日已签到 ✓';
                els.checkInBadge.textContent = todayCi.continued > 0
                    ? `连签 ${todayCi.continued} 天${todayCi.sum > 0 ? ` · 共 ${todayCi.sum} 天` : ''}`
                    : '已完成';
                els.checkInBadge.classList.add('is-done');
            } else {
                els.checkInLabel.textContent = '📅 每日签到';
                els.checkInBadge.textContent = '立即签到';
                els.checkInBadge.classList.remove('is-done');
            }
        }
        if (els.autoCheckInBtn) {
            els.autoCheckInBtn.classList.toggle('active', state.autoCheckIn);
            els.autoCheckInBtn.textContent = `自动: ${state.autoCheckIn ? '开' : '关'}`;
        }

        const loginBtn = shadow.querySelector('[data-menu-action="login"]');
        if (loginBtn) {
            loginBtn.innerHTML = u.loggedIn
                ? `<span>👤 切换账号</span><span style="color:var(--txt-muted);font-size:11px">已登录</span>`
                : `<span>🔑 登录 NGA 账号</span><span style="color:var(--accent);font-weight:var(--fw-ui, 700)">去登录</span>`;
        }
        const logoutBtn = shadow.querySelector('[data-menu-action="logout"]');
        if (logoutBtn) {
            logoutBtn.style.display = u.loggedIn ? 'flex' : 'none';
        }
        const notiBtn = shadow.querySelector('[data-menu-action="messages"]');
        if (notiBtn) {
            notiBtn.innerHTML = `<span>🔔 消息与回复提醒</span>${u.unread > 0 ? `<span class="stat-pill up">${u.unread}</span>` : ''}`;
        }
        const manageBtn = shadow.querySelector('[data-menu-action="userManage"]');
        if (manageBtn) {
            const rCount = Object.keys(state.userRemarks).length;
            const bCount = Object.keys(state.blockedUsers).length;
            const badgeText = (rCount || bCount) ? `${rCount} 备注 · ${bCount} 屏蔽` : '';
            manageBtn.innerHTML = `<span>👥 备注与屏蔽管理</span>${badgeText ? `<span style="color:var(--txt-muted);font-size:11px">${badgeText}</span>` : ''}`;
        }
    }
