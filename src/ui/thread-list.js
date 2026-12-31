    // =========================================================================
    // 11. 中栏渲染：子版块胶囊、置顶折叠、双行帖子卡片、自动续页
    // =========================================================================
    function renderMidHeaderAndControls() {
        els.midTitle.textContent = state.boardName || '加载中…';
        if (state.listMode === 'favor') {
            els.midSubtitle.textContent = `账号收藏夹 · 第 ${state.listPage}/${state.listTotalPages} 页`;
        } else if (state.listMode === 'history') {
            els.midSubtitle.textContent = `本地浏览记录 · 共 ${state.history.length} 条`;
        } else if (state.listMode === 'messages') {
            if (state.notiTab === 'myTopics') {
                els.midSubtitle.textContent = `我发布的主题 · 第 ${state.listPage}/${state.listTotalPages} 页`;
            } else if (state.notiTab === 'myReplies') {
                els.midSubtitle.textContent = `我参与的回复 · 第 ${state.listPage}/${state.listTotalPages} 页`;
            } else {
                els.midSubtitle.textContent = `回帖 · 贴条 · @提及 · 赞踩 · 共 ${state.notifications.length} 条`;
            }
        } else {
            const idLabel = state.activeStid ? `STID ${state.activeStid}` : `FID ${state.activeFid}`;
            els.midSubtitle.textContent = `${idLabel}${state.searchKey ? ` · 搜索 "${state.searchKey}"` : ''}`;
        }

        // 仅普通版面下允许发新帖，历史与消息提醒列表隐藏搜索栏
        const canSearch = state.listMode === 'board' || state.listMode === 'favor';
        els.newPostBtn.style.display = state.listMode === 'board' ? 'inline-flex' : 'none';
        els.searchToggleBtn.style.display = canSearch ? 'inline-flex' : 'none';
        els.searchToggleBtn.classList.toggle('active', state.searchOpen || Boolean(state.searchKey));
        els.midSearchBar.classList.toggle('open', state.searchOpen && canSearch);

        // 子版块与合集横向条
        if (state.listMode === 'board' && state.subForums.length > 0) {
            const isRoot = state.activeFid === state.rootFid && state.activeStid === state.rootStid;
            const chips = [
                `<button type="button" class="sub-chip ${isRoot ? 'active' : ''}" data-sub-fid="${state.rootFid}" data-sub-stid="${state.rootStid}">全部</button>`,
                ...state.subForums.map(sf => {
                    const act = sf.isStid
                        ? (state.activeStid === sf.stid)
                        : (state.activeStid === 0 && state.activeFid === sf.fid);
                    const prefix = sf.isStid ? '合集 · ' : '';
                    return `<button type="button" class="sub-chip ${act ? 'active' : ''}" data-sub-fid="${sf.fid}" data-sub-stid="${sf.stid}" title="${escapeHtml(sf.desc || sf.name)}">${escapeHtml(prefix + sf.name)}</button>`;
                }),
            ];
            els.subforumStrip.innerHTML = chips.join('');
        } else {
            els.subforumStrip.innerHTML = '';
        }

        // 置顶与版头折叠栏
        const visiblePinned = state.pinnedThreads.filter(p => !isUserBlocked(p.authorid, p.author));
        if (state.listMode === 'board' && visiblePinned.length > 0) {
            const bKey = boardKeyOf(state.activeFid, state.activeStid);
            const expanded = Boolean(state.pinnedExpanded[bKey]);
            els.pinnedBox.style.display = 'block';
            els.pinnedBox.classList.toggle('expanded', expanded);
            els.pinnedToggleLabel.textContent = `${expanded ? '▾ 收起' : '▸ 展开'}版头公告与置顶 (${visiblePinned.length})`;
            els.pinnedList.innerHTML = visiblePinned.map(p => {
                const parsed = parseSubjectParts(p.subject, p.topicMisc);
                return `
                    <div class="pinned-row" data-thread-tid="${p.tid}">
                        <span class="topic-tag">${p.isBoardHeader ? '版头' : '置顶'}</span>
                        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(parsed.title)}</span>
                    </div>
                `;
            }).join('');
        } else {
            els.pinnedBox.style.display = 'none';
            els.pinnedList.innerHTML = '';
        }
    }

    function buildThreadCardHtml(t) {
        const parsed = parseSubjectParts(t.subject, t.topicMisc);
        const isRead = Object.prototype.hasOwnProperty.call(state.readMap, String(t.tid));
        const isActive = Number(t.tid) === Number(state.activeTid);
        const colorCls = parsed.color ? `c-${parsed.color}` : '';
        const boldCls = parsed.bold ? 'is-bold' : '';
        const tagsHtml = parsed.tags.map(tag => `<span class="topic-tag">${escapeHtml(tag)}</span>`).join('');
        const boardBadge = t.parentBoard && (state.listMode === 'favor' || state.listMode === 'messages')
            ? `<span class="topic-tag">${escapeHtml(t.parentBoard)}</span>`
            : '';
        const timeStr = formatRelativeTime(t.lastpost || t.visitedAt || t.postdate);
        const recHtml = t.recommend > 0 ? `<span class="stat-pill up">👍 ${t.recommend}</span>` : '';
        const repHtml = t.replies !== undefined ? `<span class="stat-pill">${t.replies}</span>` : '';
        const excerptHtml = t.replyExcerpt
            ? `<div class="thread-reply-excerpt">💬 ${escapeHtml(t.replyExcerpt)}</div>`
            : '';
        const uidNum = Number(t.authorid) > 0 ? Number(t.authorid) : 0;
        const authorDisplay = t.author || t.boardName || '';
        const userRemark = uidNum > 0 ? getUserRemark(uidNum) : '';
        const userAttr = uidNum > 0
            ? `data-user-uid="${uidNum}" data-user-name="${escapeHtml(t.author || '')}" data-user-tid="${t.tid}"`
            : '';
        const remarkBadgeHtml = userRemark
            ? `<span class="user-remark-tag" ${userAttr} title="我的备注：${escapeHtml(userRemark)}">🏷️ ${escapeHtml(userRemark)}</span>`
            : '';

        return `
            <article class="thread-card ${isRead ? 'is-read' : ''} ${isActive ? 'active' : ''}" data-thread-tid="${t.tid}" data-thread-pid="${t.replyPid || 0}" data-author-uid="${uidNum}">
                <div class="thread-line1">
                    ${boardBadge}${tagsHtml}<span class="thread-title ${boldCls} ${colorCls}">${escapeHtml(parsed.title)}</span>
                </div>
                ${excerptHtml}
                <div class="thread-line2">
                    <div class="thread-meta-left">
                        <span class="${uidNum > 0 ? 'thread-author-chip' : ''}" ${userAttr}>${escapeHtml(authorDisplay)}</span>
                        ${remarkBadgeHtml}
                        ${timeStr ? `<span>· ${escapeHtml(timeStr)}</span>` : ''}
                    </div>
                    <div class="thread-meta-right">
                        ${recHtml}${repHtml}
                    </div>
                </div>
            </article>
        `;
    }

    function buildNotificationCardHtml(n) {
        const badgeCls = n.badgeColor ? `c-${n.badgeColor}` : '';
        const isActive = n.tid > 0 && Number(n.tid) === Number(state.activeTid);
        const timeStr = n.timestamp ? formatRelativeTime(n.timestamp) : '';
        const dotHtml = n.unread ? '<span class="noti-dot-inline" title="未读提醒"></span>' : '';
        const subjectText = n.subject
            ? `《${n.subject}》`
            : (n.tid ? `主题 #${n.tid}` : (n.isPm ? `短消息会话 #${n.pmMid}` : '系统提醒'));
        const nUid = Number(n.fromUid) > 0 ? Number(n.fromUid) : 0;
        const nRemark = nUid > 0 ? getUserRemark(nUid) : '';
        const nUserAttr = nUid > 0
            ? `data-user-uid="${nUid}" data-user-name="${escapeHtml(n.fromUname)}" data-user-tid="${n.tid || 0}"`
            : '';

        const metaParts = [];
        if (n.replyPid > 0) metaParts.push(`回复 PID #${n.replyPid}`);
        else if (n.myPid > 0) metaParts.push(`原帖 PID #${n.myPid}`);
        else if (n.tid > 0) metaParts.push(`TID #${n.tid}`);
        if (n.page > 0 && n.tid > 0) metaParts.push(`第 ${n.page} 页`);

        const actions = [];
        if (n.isPm) {
            actions.push(`<button type="button" class="mini-btn" data-noti-pm-mid="${n.pmMid}">打开短消息</button>`);
        } else {
            if (n.replyPid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-single-pid="${n.replyPid}" data-noti-tid="${n.tid}" data-noti-page="${n.page || 0}" title="直接定位查看对方的这条回复">看该回复</button>`);
            }
            if (n.myPid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-my-pid="${n.myPid}" data-noti-tid="${n.tid}" title="查看我被回复的原楼层">看我原帖</button>`);
            }
            if ((n.type === 1 || n.type === 2) && n.tid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-mute-tid="${n.tid}" data-noti-mute-pid="${n.type === 2 ? n.myPid : 0}" title="不再接收该主题或该楼层的后续回复提醒">不提示</button>`);
            }
        }

        return `
            <article class="noti-card ${n.unread ? 'is-unread' : ''} ${isActive ? 'active' : ''}"
                     data-noti-id="${escapeHtml(n.id)}"
                     data-noti-tid="${n.tid || 0}"
                     data-noti-reply-pid="${n.replyPid || 0}"
                     data-noti-my-pid="${n.myPid || 0}"
                     data-noti-page="${n.page || 0}"
                     data-noti-pm="${n.isPm ? n.pmMid : 0}">
                <div class="noti-top">
                    <div class="noti-top-left">
                        ${dotHtml}
                        <span class="noti-badge ${badgeCls}">${escapeHtml(n.badge)}</span>
                        <span class="noti-uname" ${nUserAttr}>${escapeHtml(n.fromUname)}</span>
                        ${nRemark ? `<span class="user-remark-tag" ${nUserAttr}>🏷️ ${escapeHtml(nRemark)}</span>` : ''}
                        <span>${escapeHtml(n.actionText)}</span>
                    </div>
                    <span>${escapeHtml(timeStr)}</span>
                </div>
                <div class="noti-subject">${escapeHtml(subjectText)}</div>
                <div class="noti-foot">
                    <span>${escapeHtml(metaParts.join(' · '))}</span>
                    <div class="noti-actions">${actions.join('')}</div>
                </div>
            </article>
        `;
    }

    function buildMessagesToolbarHtml() {
        const isInbox = state.notiTab === 'inbox';
        const isMyTopics = state.notiTab === 'myTopics';
        const isMyReplies = state.notiTab === 'myReplies';
        return `
            <div class="noti-toolbar">
                <div class="noti-toolbar-left">
                    <button type="button" class="sub-chip ${isInbox ? 'active' : ''}" data-noti-tab="inbox" title="查看回帖、贴条评论、@提及与赞踩提醒">🔔 提醒信箱${state.user.unread > 0 ? ` (${state.user.unread})` : ''}</button>
                    <button type="button" class="sub-chip ${isMyTopics ? 'active' : ''}" data-noti-tab="myTopics" title="查看我发布的主题及最新回帖时间">📌 我的主题</button>
                    <button type="button" class="sub-chip ${isMyReplies ? 'active' : ''}" data-noti-tab="myReplies" title="查看我参与回复过的帖子">💬 我的回复</button>
                    <button type="button" class="sub-chip" id="open-pm-inbox-btn" title="打开站内短消息（私信）对话收件箱">✉️ 私信</button>
                </div>
                <div style="display:flex;gap:8px;align-items:center">
                    ${isInbox && state.user.unread > 0 ? '<button type="button" class="text-action-btn" id="mark-all-noti-read-btn" title="将全部未读提醒标为已读">✓ 全部已读</button>' : ''}
                    ${isInbox && state.notifications.length ? '<button type="button" class="text-action-btn" id="clear-noti-btn" title="清空所有提醒信息">🧹 清空提醒</button>' : ''}
                </div>
            </div>
        `;
    }

    function renderThreadListFull() {
        renderMidHeaderAndControls();

        if (state.listMode === 'messages') {
            const toolbarHtml = buildMessagesToolbarHtml();
            if (!state.user.loggedIn) {
                els.threadListContent.innerHTML = toolbarHtml + `
                    <div class="status-line">
                        <div style="margin-bottom:10px">登录后即可查看回帖、贴条评论与 @提及 提醒</div>
                        <button type="button" class="pill-btn primary" data-open-login="1">登录 NGA 账号</button>
                    </div>
                `;
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            if (state.notiTab === 'inbox') {
                if (state.listLoading && !state.notifications.length) {
                    els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">正在同步提醒信息…</div>';
                } else if (!state.notifications.length) {
                    els.threadListContent.innerHTML = toolbarHtml + `
                        <div class="status-line">
                            <div style="font-weight:var(--fw-ui, 700);color:var(--txt-secondary);margin-bottom:6px">暂无新的回复与提醒信息</div>
                            <div style="font-size:12px;color:var(--txt-muted);line-height:1.5;margin-bottom:12px">
                                若手机端 App 或其他页面已拉取过提醒，NGA 服务端可能会清空信箱队列。<br>你也可以直接查看自己发布或参与的帖子：
                            </div>
                            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                                <button type="button" class="pill-btn" data-noti-tab="myTopics">📌 查看我的主题最新回帖</button>
                                <button type="button" class="pill-btn" data-noti-tab="myReplies">💬 查看我的回复记录</button>
                            </div>
                        </div>
                    `;
                } else {
                    els.threadListContent.innerHTML = toolbarHtml + state.notifications.map(n => buildNotificationCardHtml(n)).join('');
                }
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            // state.notiTab === 'myTopics' || 'myReplies'
            if (state.listError && !state.threads.length) {
                els.threadListContent.innerHTML = toolbarHtml + `
                    <div class="status-line">
                        <div style="margin-bottom:10px;color:var(--danger)">⚠️ ${escapeHtml(state.listError)}</div>
                        <button type="button" class="pill-btn" data-retry-list="1">重试加载</button>
                    </div>
                `;
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            if (!state.threads.length && state.listLoading) {
                els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">正在加载列表…</div>';
                els.midPager.hidden = true;
                return;
            }
            if (!state.threads.length) {
                els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">暂无相关帖子记录</div>';
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            els.threadListContent.innerHTML = toolbarHtml + state.threads.map(t => buildThreadCardHtml(t)).join('');
            updateMidPager();
            return;
        }

        if (state.listMode === 'history') {
            const visibleHistory = state.history.filter(h => !isUserBlocked(h.authorid, h.author));
            if (!visibleHistory.length) {
                els.threadListContent.innerHTML = '<div class="status-line">暂无本地浏览记录</div>';
            } else {
                els.threadListContent.innerHTML = `
                    <div style="display:flex;justify-content:flex-end;padding:4px 6px 8px">
                        <button type="button" class="text-action-btn" id="clear-history-btn">清空浏览历史</button>
                    </div>
                    ${visibleHistory.map(h => buildThreadCardHtml(h)).join('')}
                `;
            }
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        if (state.listError && !state.threads.length) {
            els.threadListContent.innerHTML = `
                <div class="status-line">
                    <div style="margin-bottom:10px;color:var(--danger)">⚠️ ${escapeHtml(state.listError)}</div>
                    <div style="display:flex;gap:8px;justify-content:center">
                        <button type="button" class="pill-btn" data-retry-list="1">重试加载</button>
                        ${!state.user.loggedIn ? '<button type="button" class="pill-btn primary" data-open-login="1">登录账号</button>' : ''}
                    </div>
                </div>
            `;
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        if (!state.threads.length && state.listLoading) {
            els.threadListContent.innerHTML = '<div class="status-line">正在加载主题列表…</div>';
            els.midPager.hidden = true;
            return;
        }

        const visibleThreads = state.threads.filter(t => !isUserBlocked(t.authorid, t.author));
        if (!visibleThreads.length) {
            els.threadListContent.innerHTML = '<div class="status-line">没有找到相关主题</div>';
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        els.threadListContent.innerHTML = visibleThreads.map(t => buildThreadCardHtml(t)).join('');
        updateMidPager();
    }

    function updateMidPager() {
        const isNotiInbox = state.listMode === 'messages' && state.notiTab === 'inbox';
        if (state.listMode === 'history' || isNotiInbox || !state.threads.length) {
            els.midPager.hidden = true;
            return;
        }
        els.midPager.hidden = false;
        els.midPageText.textContent = `第 ${state.listPage} / ${state.listTotalPages} 页`;
        els.midStatus.textContent = state.listLoading
            ? '正在加载下一页…'
            : (state.listPage >= state.listTotalPages ? '— 已加载全部页面 —' : '下滑自动加载下一页');
    }

    async function selectBoard({ fid = 0, stid = 0, name = '', syncUrl = true }) {
        state.listMode = 'board';
        state.rootFid = Number(fid) || 0;
        state.rootStid = Number(stid) || 0;
        state.activeFid = state.rootFid;
        state.activeStid = state.rootStid;
        state.searchKey = '';
        state.searchOpen = false;
        if (els.midSearchInput) els.midSearchInput.value = '';
        if (name) state.boardName = name;
        state.subForums = [];
        state.pinnedThreads = [];
        els.shell.classList.remove('drawer-open');

        Store.set('lastBoard', { fid: state.rootFid, stid: state.rootStid, name: state.boardName });
        ensureTempBoardIfExternal(state.rootFid, state.rootStid, name);
        renderBoardList();
        await loadBoardPage(1, false, syncUrl);
    }

    async function loadNotificationsList() {
        if (state.listMode === 'messages' && state.notiTab !== 'inbox') {
            await loadBoardPage(1, false, false);
            return;
        }
        state.listLoading = true;
        state.listError = '';
        renderThreadListFull();
        const notiRes = await NgaApi.fetchNotifications(state.user.uid);
        state.listLoading = false;
        state.notifications = notiRes.items;
        state.user.unread = notiRes.unread;
        renderUserBar();
        if (state.listMode === 'messages') {
            renderThreadListFull();
        }
    }

    async function switchSpecialList(mode, syncUrl = true) {
        state.listMode = mode;
        state.searchKey = '';
        state.searchOpen = false;
        els.shell.classList.remove('drawer-open');
        els.userPopover.classList.remove('open');
        renderBoardList();

        if (mode === 'history') {
            state.boardName = '浏览历史';
            state.threads = [];
            state.listError = '';
            renderThreadListFull();
            return;
        }

        if (mode === 'messages') {
            state.boardName = '消息与回复提醒';
            state.notiTab = 'inbox';
            state.threads = [];
            state.listError = '';
            els.threadScroll.scrollTop = 0;
            await loadNotificationsList();
            return;
        }

        state.boardName = '我的收藏帖子';
        await loadBoardPage(1, false, syncUrl);
    }

    async function loadBoardPage(page = 1, append = false, syncUrl = false) {
        const reqId = ++state.listReqId;
        state.listLoading = true;
        state.listError = '';
        if (!append) {
            state.threads = [];
            state.listPage = page;
            els.threadScroll.scrollTop = 0;
            renderThreadListFull();
        } else {
            updateMidPager();
        }

        try {
            const isUserPostsMode = state.listMode === 'messages' && (state.notiTab === 'myTopics' || state.notiTab === 'myReplies');
            const effectiveUid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
            const res = await NgaApi.fetchBoard({
                fid: state.activeFid,
                stid: state.activeStid,
                page,
                key: state.searchKey,
                favor: state.listMode === 'favor',
                authorid: isUserPostsMode ? effectiveUid : 0,
                searchpost: isUserPostsMode && state.notiTab === 'myReplies',
            });
            if (reqId !== state.listReqId) return;

            state.listLoading = false;
            state.listPage = res.page;
            state.listTotalPages = res.totalPages;

            if (state.listMode === 'board') {
                const isRoot = state.activeFid === state.rootFid && state.activeStid === state.rootStid;
                if (isRoot && res.boardName) {
                    state.boardName = res.boardName;
                    ensureTempBoardIfExternal(res.fid || state.rootFid, state.rootStid, res.boardName);
                    renderBoardList();
                }
                if (isRoot && res.subForums.length) {
                    state.subForums = res.subForums;
                    // 记录当前已收藏主版面的子版块映射，避免在子版块帖子内刷新时误生成临时板块推荐
                    const isSavedRoot = state.boards.some(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(state.rootFid, state.rootStid));
                    if (isSavedRoot) {
                        Store.set('lastBoardSubForums', {
                            rootFid: state.rootFid,
                            rootStid: state.rootStid,
                            rootName: state.boardName,
                            subFids: [...new Set(res.subForums.map(sf => Number(sf.fid)).filter(Boolean))],
                        });
                    }
                }
                if (page === 1) {
                    state.pinnedThreads = res.pinned;
                }
            }

            if (state.listMode === 'favor') {
                mergeFavoriteThreadsIntoCache(res.threads);
            }

            if (append) {
                const existingKeys = new Set(state.threads.map(t => `${t.tid}:${t.replyPid || 0}`));
                const fresh = res.threads.filter(t => !existingKeys.has(`${t.tid}:${t.replyPid || 0}`));
                state.threads.push(...fresh);
                const visibleFresh = fresh.filter(t => !isUserBlocked(t.authorid, t.author));
                const div = document.createElement('div');
                div.className = 'page-divider';
                div.textContent = `—— 第 ${res.page} 页 ——`;
                els.threadListContent.appendChild(div);
                els.threadListContent.insertAdjacentHTML('beforeend', visibleFresh.map(t => buildThreadCardHtml(t)).join(''));
                updateMidPager();
            } else {
                state.threads = res.threads;
                renderThreadListFull();
            }

            if (syncUrl && !state.activeTid && state.listMode !== 'messages') syncUrlToState();
        } catch (err) {
            if (reqId !== state.listReqId) return;
            state.listLoading = false;
            state.listError = err instanceof Error ? err.message : String(err);
            if (append) {
                showToast(`加载第 ${page} 页失败：${state.listError}`);
                updateMidPager();
            } else {
                renderThreadListFull();
            }
        }
    }
