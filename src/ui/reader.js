    // =========================================================================
    // 12. 右栏渲染：楼层卡片、BBCode 正文、赞踩、只看楼主、跳页
    // =========================================================================
    function buildFloorCardHtml(post, opAuthorId) {
        const isOp = post.authorid && String(post.authorid) === String(opAuthorId) && !post.isAnony;
        const firstChar = (post.authorName || '匿').trim().charAt(0).toUpperCase();
        const avatarHtml = post.avatar
            ? `<img src="${escapeHtml(post.avatar)}" alt="" loading="lazy">`
            : `<span>${escapeHtml(firstChar)}</span>`;
        const floorLabel = post.lou === 0 ? '#0 楼主' : `#${post.lou} 楼`;
        const bodyHtml = parseBBCode(post.content, post.attachs);
        const subTitleHtml = post.lou > 0 && post.subject
            ? `<div class="floor-subject-line">${escapeHtml(post.subject)}</div>`
            : '';
        const alterText = formatAlterInfo(post.alterinfo);

        const uidNum = !post.isAnony && Number(post.authorid) > 0 ? Number(post.authorid) : 0;
        const userRemark = uidNum > 0 ? getUserRemark(uidNum) : '';
        const isBlocked = uidNum > 0 && isUserBlocked(uidNum, post.authorName);
        const userHoverAttr = uidNum > 0
            ? `data-user-uid="${uidNum}" data-user-name="${escapeHtml(post.authorName)}" data-user-lou="${post.lou}" data-user-tid="${state.activeTid || 0}"`
            : '';
        const remarkBadgeHtml = userRemark
            ? `<span class="user-remark-tag" ${userHoverAttr} title="我的备注（点击可修改）：${escapeHtml(userRemark)}">🏷️ ${escapeHtml(userRemark)}</span>`
            : '';

        const voteKey = `${state.activeTid}:${post.pid}`;
        const voted = state.votes[voteKey] || 0;
        const canFilterAuthor = uidNum > 0;
        const isFilteringThis = canFilterAuthor && Number(state.readerAuthorId) === uidNum;

        const commentsHtml = post.comments?.length
            ? `<div class="floor-comments">
                ${post.comments.map(c => {
                    const cUid = !c.isAnony && Number(c.authorid) > 0 ? Number(c.authorid) : 0;
                    const cRemark = cUid > 0 ? getUserRemark(cUid) : '';
                    const cBlocked = cUid > 0 && isUserBlocked(cUid, c.author);
                    const cAttr = cUid > 0
                        ? `data-user-uid="${cUid}" data-user-name="${escapeHtml(c.author)}" data-user-tid="${state.activeTid || 0}"`
                        : '';
                    const cRemarkHtml = cRemark
                        ? `<span class="user-remark-tag" ${cAttr} style="margin-right:6px">🏷️ ${escapeHtml(cRemark)}</span>`
                        : '';
                    if (cBlocked) {
                        return `
                            <details class="comment-item is-blocked-comment">
                                <summary>🚫 已折叠屏蔽用户 ${escapeHtml(c.author)} ${cRemark ? `(${escapeHtml(cRemark)}) ` : ''}的贴条 · 点击展开</summary>
                                <div style="margin-top:6px">
                                    <span class="comment-author" ${cAttr}>💬 ${escapeHtml(c.author)}:</span>
                                    ${cRemarkHtml}
                                    <span>${parseBBCode(c.content)}</span>
                                </div>
                            </details>
                        `;
                    }
                    return `
                        <div class="comment-item">
                            <span class="comment-author" ${cAttr}>💬 ${escapeHtml(c.author)}:</span>
                            ${cRemarkHtml}
                            <span>${parseBBCode(c.content)}</span>
                        </div>
                    `;
                }).join('')}
               </div>`
            : '';

        const innerContentHtml = `
            <header class="floor-head">
                <div class="floor-author">
                    <div class="floor-avatar" ${userHoverAttr}>${avatarHtml}</div>
                    <div class="floor-author-meta">
                        <div class="floor-uname-row">
                            <span class="floor-uname" ${userHoverAttr}>${escapeHtml(post.authorName)}</span>
                            ${isOp ? '<span class="badge-op">楼主</span>' : ''}
                            ${remarkBadgeHtml}
                        </div>
                        <div class="floor-sub">
                            <span>${escapeHtml(formatRelativeTime(post.timestamp || post.postdate))}</span>
                            ${post.device ? `<span>· ${escapeHtml(post.device)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="floor-right-meta">
                    ${canFilterAuthor ? `<button type="button" class="mini-btn" data-filter-author="${post.authorid}" data-filter-name="${escapeHtml(post.authorName)}">${isFilteringThis ? '取消只看' : '只看TA'}</button>` : ''}
                    <button type="button" class="mini-btn" data-quote-pid="${post.pid}" data-quote-lou="${post.lou}">引用/回复</button>
                    <span class="floor-num">${floorLabel}</span>
                </div>
            </header>
            <div class="floor-body">
                ${subTitleHtml}
                ${bodyHtml}
            </div>
            ${commentsHtml}
            <footer class="floor-foot">
                <div class="vote-group">
                    <button type="button" class="vote-btn ${voted === 1 ? 'voted-up' : ''}" data-vote-pid="${post.pid}" data-vote-val="1" title="赞同该楼层">
                        👍 <span class="vote-score">${post.score}</span>
                    </button>
                    <span class="vote-sep"></span>
                    <button type="button" class="vote-btn ${voted === -1 ? 'voted-down' : ''}" data-vote-pid="${post.pid}" data-vote-val="-1" title="反对该楼层">
                        👎
                    </button>
                </div>
                <span class="alter-note">${escapeHtml(alterText)}</span>
            </footer>
        `;

        if (isBlocked) {
            return `
                <details class="floor-card is-blocked-floor ${post.lou === 0 ? 'is-op-floor' : ''}" id="floor-pid-${post.pid}" data-pid="${post.pid}" data-lou="${post.lou}" data-page="${post._page || state.readerPage || 1}" data-blocked-uid="${uidNum}">
                    <summary class="blocked-floor-summary">
                        <div class="blocked-summary-left">
                            <span>🚫 已折叠屏蔽用户</span>
                            <span class="blocked-uname" ${userHoverAttr}>${escapeHtml(post.authorName)}</span>
                            ${remarkBadgeHtml}
                            <span>的楼层（${floorLabel}）</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                            <span style="font-size:11.5px;color:var(--txt-muted)">点击展开查看</span>
                            <button type="button" class="mini-btn" data-unblock-uid="${uidNum}" data-unblock-name="${escapeHtml(post.authorName)}">取消屏蔽</button>
                        </div>
                    </summary>
                    <div class="blocked-floor-body">
                        ${innerContentHtml}
                    </div>
                </details>
            `;
        }

        return `
            <section class="floor-card ${post.lou === 0 ? 'is-op-floor' : ''}" id="floor-pid-${post.pid}" data-pid="${post.pid}" data-lou="${post.lou}" data-page="${post._page || state.readerPage || 1}">
                ${innerContentHtml}
            </section>
        `;
    }

    function renderReaderHeader() {
        els.rightHeader.style.display = 'flex';
        if (!state.thread) {
            els.rightSubject.textContent = '选择帖子开始阅读';
            els.rightSubject.title = '';
            els.rightSubject.style.color = 'var(--txt-muted)';
            if (els.rightSubmeta) els.rightSubmeta.style.display = 'none';
            if (els.rightActions) els.rightActions.style.display = 'none';
            return;
        }
        els.rightSubject.style.color = '';
        els.rightSubject.textContent = state.thread.subject;
        els.rightSubject.title = state.thread.subject;
        if (els.rightSubmeta) els.rightSubmeta.style.display = 'flex';
        if (els.rightActions) els.rightActions.style.display = 'flex';
        els.rightBoardChip.textContent = state.thread.boardName || `FID ${state.thread.fid}`;
        els.rightReplyStat.textContent = `${state.thread.replies} 回复`;

        const isOnlyOp = state.readerAuthorId && String(state.readerAuthorId) === String(state.thread.opAuthorId);
        els.onlyOpBtn.classList.toggle('active', Boolean(state.readerAuthorId));
        if (state.readerAuthorId && !isOnlyOp) {
            els.onlyOpBtn.textContent = `只看: ${state.readerAuthorName || state.readerAuthorId} ×`;
        } else {
            els.onlyOpBtn.textContent = '只看楼主';
        }

        const isFavored = Boolean(state.activeTid && state.favoredTids[String(state.activeTid)]);
        if (els.favThreadBtn) {
            els.favThreadBtn.classList.toggle('active', isFavored);
            els.favThreadBtn.textContent = isFavored ? '★ 已收藏' : '☆ 收藏';
            els.favThreadBtn.title = isFavored ? '已收藏本帖，点击取消收藏' : '收藏本帖';
        }
    }

    function updateReaderPager() {
        if (!state.thread || !state.posts.length) {
            els.rightPager.hidden = true;
            return;
        }
        els.rightPager.hidden = false;
        els.rightPageText.textContent = `第 ${state.readerPage} / ${state.readerTotalPages} 页`;
        els.rightStatus.textContent = state.readerLoading
            ? '正在加载后续楼层…'
            : (state.readerPage >= state.readerTotalPages ? '— 已到达帖子末尾 —' : '继续下滑自动加载下一页');
    }

    function renderReaderFull() {
        renderReaderHeader();

        if (!state.activeTid && !state.readerLoading && !state.readerError) {
            els.readerInner.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📖</div>
                    <div style="font-size:15px;font-weight:var(--fw-ui, 700);color:var(--txt-secondary)">在左侧选择板块，点击列表中的帖子即可开始阅读</div>
                    <div style="font-size:12.5px">列表滚动位置会自动保持，支持图片灯箱、折叠块与楼层实时点赞</div>
                </div>
            `;
            els.rightPager.hidden = true;
            els.rightStatus.textContent = '';
            return;
        }

        if (state.readerError && !state.posts.length) {
            els.readerInner.innerHTML = `
                <div class="empty-state">
                    <div style="color:var(--danger);font-weight:var(--fw-ui, 700)">⚠️ ${escapeHtml(state.readerError)}</div>
                    <div style="display:flex;gap:8px;margin-top:8px">
                        <button type="button" class="pill-btn" data-retry-reader="1">重新加载</button>
                        <button type="button" class="pill-btn" data-open-native-thread="1">在原版网页查看</button>
                    </div>
                </div>
            `;
            els.rightPager.hidden = true;
            els.rightStatus.textContent = '';
            return;
        }

        if (!state.posts.length && state.readerLoading) {
            els.readerInner.innerHTML = '<div class="status-line" style="padding-top:80px">正在加载帖子内容…</div>';
            els.rightPager.hidden = true;
            return;
        }

        const headingHtml = state.thread?.subject && state.readerPage === 1
            ? `<h1 class="reader-topic-heading">${escapeHtml(state.thread.subject)}</h1>`
            : '';
        els.readerInner.innerHTML = headingHtml + state.posts.map(p => buildFloorCardHtml(p, state.thread?.opAuthorId)).join('');
        updateReaderPager();
    }

    async function loadThread({
        tid = 0,
        pid = 0,
        page = 1,
        authorid = 0,
        authorName = '',
        append = false,
        syncUrl = true,
        autoLoadBoard = false,
        highlightPid = 0,
        to = false,
    }) {
        const reqId = ++state.readerReqId;
        if (tid) state.activeTid = Number(tid);
        state.readerAuthorId = Number(authorid) || 0;
        state.readerAuthorName = authorName || '';
        state.readerLoading = true;
        state.readerError = '';
        els.shell.classList.add('mobile-reading');

        // 更新中栏选中卡片高亮
        for (const card of els.threadListContent.querySelectorAll('.thread-card')) {
            const match = Number(card.dataset.threadTid) === Number(state.activeTid);
            card.classList.toggle('active', match);
            if (match) card.classList.add('is-read');
        }
        for (const nCard of els.threadListContent.querySelectorAll('.noti-card')) {
            const match = Number(nCard.dataset.notiTid) > 0 && Number(nCard.dataset.notiTid) === Number(state.activeTid);
            nCard.classList.toggle('active', match);
        }

        if (!append) {
            if (els.lightbox?.classList.contains('open')) closeLightbox();
            state.posts = [];
            state.readerPage = page;
            state.readerLoadedPages = new Set();
            els.readerScroll.scrollTop = 0;
            renderReaderFull();
        } else {
            updateReaderPager();
        }

        try {
            const res = await NgaApi.fetchThread({
                tid: state.activeTid,
                pid: (!state.activeTid || to) ? pid : 0,
                page,
                authorid: state.readerAuthorId,
                to: Boolean(to && state.activeTid && pid),
            });
            if (reqId !== state.readerReqId) return;

            for (const p of res.posts) {
                p._page = res.page;
            }

            const targetPid = Number(highlightPid || pid) || 0;
            if (!append && targetPid > 0 && !res.posts.some(p => Number(p.pid) === targetPid)) {
                try {
                    const singleRes = await NgaApi.fetchThread({ tid: 0, pid: targetPid });
                    if (reqId !== state.readerReqId) return;
                    if (singleRes?.posts?.length) {
                        const existingPids = new Set(res.posts.map(p => Number(p.pid)));
                        const extra = singleRes.posts.filter(p => !existingPids.has(Number(p.pid)));
                        if (extra.length) {
                            for (const ep of extra) ep._page = singleRes.page || res.page;
                            res.posts = [...extra, ...res.posts];
                        }
                    }
                } catch { /* ignore */ }
            }

            state.readerLoading = false;
            state.activeTid = res.tid;
            state.thread = res;
            state.readerPage = res.page;
            state.readerTotalPages = res.totalPages;
            if (!append) {
                state.readerLoadedPages = new Set([res.page]);
            } else {
                state.readerLoadedPages.add(res.page);
            }

            markThreadRead(res.tid, res.replies);
            if (!append) {
                const opPost = res.posts[0];
                recordHistory({
                    tid: res.tid,
                    fid: res.fid,
                    subject: res.subject,
                    author: opPost?.authorName || '',
                    boardName: res.boardName,
                });
                if (state.listMode === 'history') renderThreadListFull();
            }

            if (append) {
                const seen = new Set(state.posts.map(p => `${p.pid}:${p.lou}`));
                const fresh = res.posts.filter(p => !seen.has(`${p.pid}:${p.lou}`));
                state.posts.push(...fresh);
                const div = document.createElement('div');
                div.className = 'page-divider';
                div.textContent = `—— 第 ${res.page} 页 ——`;
                els.readerInner.appendChild(div);
                els.readerInner.insertAdjacentHTML('beforeend', fresh.map(p => buildFloorCardHtml(p, res.opAuthorId)).join(''));
                renderReaderHeader();
                updateReaderPager();
            } else {
                state.posts = res.posts;
                renderReaderFull();
            }

            if (syncUrl) syncUrlToState();

            if (highlightPid || pid) {
                const targetPid = highlightPid || pid;
                requestAnimationFrame(() => {
                    const floorEl = els.readerInner.querySelector(`[data-pid="${targetPid}"]`);
                    if (floorEl) {
                        floorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        floorEl.classList.add('flash-highlight');
                        setTimeout(() => floorEl.classList.remove('flash-highlight'), 2000);
                    }
                });
            }

            // 如果用户直接从外部打开某个帖子的 URL，或刷新页面，后台自动加载它所属板块的主题列表
            if (autoLoadBoard && res.fid) {
                const isSavedBoard = state.boards.some(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(res.fid, 0));
                const cachedSubs = Store.get('lastBoardSubForums', null);
                const parentSaved = !isSavedBoard && cachedSubs
                    && Array.isArray(cachedSubs.subFids)
                    && cachedSubs.subFids.includes(Number(res.fid))
                    && state.boards.find(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(cachedSubs.rootFid, cachedSubs.rootStid));

                if (parentSaved) {
                    state.rootFid = parentSaved.fid;
                    state.rootStid = parentSaved.stid || 0;
                    state.activeFid = res.fid;
                    state.activeStid = 0;
                    state.boardName = parentSaved.name || cachedSubs.rootName || `版面 ${parentSaved.fid}`;
                    state.tempBoard = null;
                    renderBoardList();
                    // 后台恢复主版面的子版块胶囊，避免子版块帖子刷新后丢失主版面上下文
                    NgaApi.fetchBoard({ fid: state.rootFid, stid: state.rootStid, page: 1 })
                        .then(rootRes => {
                            if (state.listMode === 'board' && state.rootFid === parentSaved.fid && rootRes.subForums?.length) {
                                state.subForums = rootRes.subForums;
                                renderMidHeaderAndControls();
                            }
                        })
                        .catch(() => {});
                    loadBoardPage(1, false, false);
                } else {
                    state.rootFid = res.fid;
                    state.rootStid = 0;
                    state.activeFid = res.fid;
                    state.activeStid = 0;
                    state.boardName = res.boardName || `版面 ${res.fid}`;
                    ensureTempBoardIfExternal(res.fid, 0, state.boardName);
                    renderBoardList();
                    loadBoardPage(1, false, false);
                }
            }
        } catch (err) {
            if (reqId !== state.readerReqId) return;
            state.readerLoading = false;
            state.readerError = err instanceof Error ? err.message : String(err);
            if (append) {
                showToast(`加载第 ${page} 页失败：${state.readerError}`);
                updateReaderPager();
            } else {
                renderReaderFull();
            }
        }
    }
