    // =========================================================================
    // 13.5 指向用户名悬浮卡片（级别 / 声望 / 注册 / 威望 / UID / 备注 / 屏蔽）与管理面板
    // =========================================================================
    function updateUserHoverCardContent(stats, isLoading = false) {
        if (!els.userHoverCard) return;
        const { uid, name, lou } = state.hoverCard;
        const displayUname = (stats?.username && !/^UID:\d+$/i.test(stats.username))
            ? stats.username
            : (name || stats?.username || `UID:${uid}`);
        const firstChar = (displayUname || 'U').trim().charAt(0).toUpperCase();
        if (stats?.avatar) {
            els.ucardChar.innerHTML = `<img src="${escapeHtml(stats.avatar)}" alt="">`;
        } else {
            els.ucardChar.innerHTML = `<span>${escapeHtml(firstChar)}</span>`;
        }
        els.ucardUname.textContent = displayUname;
        els.ucardUidBtn.textContent = String(uid);
        els.ucardUidBtn.title = `点击复制 UID ${uid}`;

        const currentRemark = getUserRemark(uid);
        if (currentRemark) {
            els.ucardRemarkBadge.style.display = 'inline-flex';
            els.ucardRemarkBadge.textContent = `🏷️ ${currentRemark}`;
        } else {
            els.ucardRemarkBadge.style.display = 'none';
            els.ucardRemarkBadge.textContent = '';
        }

        if (lou !== null && lou !== undefined && Number.isFinite(Number(lou))) {
            els.ucardLou.style.display = 'inline-block';
            els.ucardLou.textContent = `#${lou}`;
        } else {
            els.ucardLou.style.display = 'none';
        }

        const repPct = stats ? (Number(stats.repBarPct) || 4) : 4;
        els.ucardRepFill.style.width = `${repPct}%`;
        els.ucardRepFill.classList.toggle('is-neg', Boolean(stats?.repIsNeg));
        els.ucardRepTrack.title = stats?.repName
            ? `${stats.repName} 声望: ${stats.repValue}`
            : `声望: ${stats?.repValue ?? 0}`;

        els.ucardLevelVal.textContent = stats?.levelName || '学徒';
        els.ucardRepVal.textContent = stats?.repText || '0(lv0)';
        els.ucardRegVal.textContent = isLoading && (!stats?.regDateShort || stats.regDateShort === '—')
            ? '加载中…'
            : (stats?.regDateShort || '—');
        els.ucardRegVal.title = stats?.regDateFull && stats.regDateFull !== '—'
            ? `注册时间: ${stats.regDateFull}`
            : '';
        els.ucardRvrcVal.textContent = stats?.rvrcText || '0(学徒)';

        if (stats && (stats.postnum > 0 || stats.ipLoc)) {
            const parts = [];
            if (stats.postnum > 0) parts.push(`发帖: ${stats.postnum}`);
            if (stats.ipLoc) parts.push(`属地: ${stats.ipLoc}`);
            if (stats.regDateFull && stats.regDateFull !== '—') parts.push(`注册: ${stats.regDateFull}`);
            els.ucardExtraLine.style.display = 'flex';
            els.ucardExtraLine.textContent = parts.join(' · ');
        } else {
            els.ucardExtraLine.style.display = 'none';
            els.ucardExtraLine.textContent = '';
        }

        if (shadow.activeElement !== els.ucardRemarkInput) {
            els.ucardRemarkInput.value = currentRemark;
        }
        els.ucardClearRemarkBtn.style.display = currentRemark ? 'inline-flex' : 'none';

        const blocked = isUserBlocked(uid, displayUname);
        els.ucardBlockBtn.classList.toggle('is-blocked', blocked);
        els.ucardBlockBtn.textContent = blocked ? '✓ 已屏蔽 · 取消屏蔽' : '🚫 屏蔽该用户';

        if (state.activeTid > 0) {
            els.ucardFilterBtn.style.display = 'inline-flex';
            const isFiltering = Number(state.readerAuthorId) === Number(uid);
            els.ucardFilterBtn.textContent = isFiltering ? '取消只看TA' : '🔍 只看TA';
        } else {
            els.ucardFilterBtn.style.display = 'none';
        }
    }

    function positionUserHoverCard(anchorEl) {
        if (!els.userHoverCard || !anchorEl) return;
        const rect = anchorEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        const cardW = els.userHoverCard.offsetWidth || 336;
        const cardH = els.userHoverCard.offsetHeight || 220;
        let left = rect.left;
        if (left + cardW > window.innerWidth - 12) {
            left = Math.max(12, window.innerWidth - cardW - 12);
        }
        if (left < 12) left = 12;

        let top = rect.bottom + 6;
        if (top + cardH > window.innerHeight - 12 && rect.top - cardH - 6 > 12) {
            top = rect.top - cardH - 6;
        }
        els.userHoverCard.style.left = `${Math.round(left)}px`;
        els.userHoverCard.style.top = `${Math.round(top)}px`;
    }

    function openUserHoverCard(triggerEl) {
        if (!triggerEl || !els.userHoverCard) return;
        const uid = Number(triggerEl.dataset.userUid) || 0;
        if (uid <= 0) return;
        clearTimeout(hoverHideTimer);
        const name = (triggerEl.dataset.userName || '').trim();
        const louRaw = triggerEl.dataset.userLou;
        const lou = (louRaw !== undefined && louRaw !== '') ? Number(louRaw) : null;
        const tid = Number(triggerEl.dataset.userTid) || state.activeTid || 0;

        state.hoverCard = { uid, name, lou, tid, anchorEl: triggerEl };
        const cached = userProfileCache.get(String(uid));
        const needsFetch = !cached || !cached.regDateShort || cached.regDateShort === '—';

        updateUserHoverCardContent(
            cached || buildUserStatsFromNgaU(uid, {}, {}, {}, name),
            needsFetch
        );
        els.userHoverCard.classList.add('open');
        positionUserHoverCard(triggerEl);

        if (needsFetch) {
            NgaApi.fetchUserProfile(uid, tid, name).then(fresh => {
                if (state.hoverCard.uid === uid && els.userHoverCard.classList.contains('open')) {
                    updateUserHoverCardContent(fresh, false);
                    positionUserHoverCard(state.hoverCard.anchorEl);
                }
            }).catch(() => {});
        }
    }

    function closeUserHoverCard(immediate = false) {
        clearTimeout(hoverShowTimer);
        clearTimeout(hoverHideTimer);
        if (!els.userHoverCard) return;
        if (immediate) {
            els.userHoverCard.classList.remove('open');
            return;
        }
        hoverHideTimer = setTimeout(() => {
            if (shadow.activeElement === els.ucardRemarkInput) return;
            els.userHoverCard.classList.remove('open');
        }, 180);
    }

    function renderUserManageModal() {
        if (!els.userManageList || !els.userManageTabStrip) return;
        const isRemarks = state.userManageTab === 'remarks';
        const rEntries = Object.values(state.userRemarks).filter(x => x && x.uid);
        const bEntries = Object.values(state.blockedUsers).filter(x => x && x.uid);

        els.userManageTabStrip.innerHTML = `
            <button type="button" class="sub-chip ${isRemarks ? 'active' : ''}" data-umanage-tab="remarks">🏷️ 用户备注 (${rEntries.length})</button>
            <button type="button" class="sub-chip ${!isRemarks ? 'active' : ''}" data-umanage-tab="blocks">🚫 屏蔽用户 (${bEntries.length})</button>
        `;
        if (els.uManageNoteInput) {
            els.uManageNoteInput.style.display = isRemarks ? 'block' : 'none';
        }
        if (els.uManageSubmitBtn) {
            els.uManageSubmitBtn.textContent = isRemarks ? '＋ 保存备注' : '＋ 添加屏蔽';
        }

        if (isRemarks) {
            if (!rEntries.length) {
                els.userManageList.innerHTML = '<div class="status-line">暂未给任何用户添加备注。指向帖子或列表中的用户名即可快速添加备注标签。</div>';
                return;
            }
            els.userManageList.innerHTML = rEntries
                .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
                .map(it => `
                    <div class="u-manage-row">
                        <div class="u-manage-meta">
                            <span style="font-weight:var(--fw-strong, 800)">${escapeHtml(it.name || `UID:${it.uid}`)}</span>
                            <span class="ucard-uid-pill" style="cursor:default">${it.uid}</span>
                            <span class="user-remark-tag" style="cursor:default">🏷️ ${escapeHtml(it.remark)}</span>
                        </div>
                        <div style="display:flex;gap:6px;flex-shrink:0">
                            <button type="button" class="pill-btn" data-edit-remark-row="${it.uid}" data-edit-name="${escapeHtml(it.name || '')}" data-edit-val="${escapeHtml(it.remark)}">修改</button>
                            <button type="button" class="pill-btn danger-outline" data-del-remark-uid="${it.uid}">删除</button>
                        </div>
                    </div>
                `).join('');
        } else {
            if (!bEntries.length) {
                els.userManageList.innerHTML = '<div class="status-line">暂无被屏蔽的用户。指向任意用户名点击“🚫 屏蔽该用户”后，将自动折叠其所有楼层并隐藏其发布的主题帖。</div>';
                return;
            }
            els.userManageList.innerHTML = bEntries
                .sort((a, b) => (b.blockedAt || 0) - (a.blockedAt || 0))
                .map(it => {
                    const rk = getUserRemark(it.uid);
                    return `
                        <div class="u-manage-row">
                            <div class="u-manage-meta">
                                <span style="font-weight:var(--fw-strong, 800)">${escapeHtml(it.name || `UID:${it.uid}`)}</span>
                                <span class="ucard-uid-pill" style="cursor:default">${it.uid}</span>
                                ${rk ? `<span class="user-remark-tag" style="cursor:default">🏷️ ${escapeHtml(rk)}</span>` : ''}
                            </div>
                            <button type="button" class="pill-btn" data-unblock-uid="${it.uid}" data-unblock-name="${escapeHtml(it.name || '')}">取消屏蔽</button>
                        </div>
                    `;
                }).join('');
        }
    }
