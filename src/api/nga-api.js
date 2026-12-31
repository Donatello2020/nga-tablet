    const NgaApi = {
        resetFavFolderCache() {
            cachedDefaultFavFolder = null;
        },

        async resolveDefaultFavFolder() {
            if (cachedDefaultFavFolder !== null) return cachedDefaultFavFolder;
            try {
                const json = await ngaRequest('/nuke.php?__lib=topic_favor_v2&__act=list_folder');
                const raw = json?.data?.[0] || json?.data?.['0'];
                if (raw && typeof raw === 'object') {
                    const list = Object.values(raw).filter(v => v && typeof v === 'object' && v.id !== undefined);
                    const def = list.find(v => v.default) || list[0];
                    cachedDefaultFavFolder = def?.id ? String(def.id) : '';
                    return cachedDefaultFavFolder;
                }
            } catch { /* ignore */ }
            cachedDefaultFavFolder = '';
            return '';
        },
        async fetchBoard({ fid = 0, stid = 0, page = 1, key = '', favor = false, authorid = 0, searchpost = false }) {
            const params = new URLSearchParams();
            if (favor) {
                params.set('favor', '1');
            } else if (authorid > 0) {
                params.set('authorid', String(authorid));
                if (searchpost) params.set('searchpost', '1');
            } else if (stid) {
                params.set('stid', String(stid));
            } else {
                params.set('fid', String(fid));
            }
            if (key) params.set('key', key);
            params.set('page', String(page));

            const json = await ngaRequest(`/thread.php?${params.toString()}`);
            const d = json.data || {};
            const forum = d.__F || {};
            const rawThreads = toArray(d.__T);
            const perPage = Number(d.__T__ROWS_PAGE) || 35;
            const totalRows = Number(d.__ROWS) || rawThreads.length;
            const totalPages = Math.max(1, Math.ceil(totalRows / perPage));

            // 解析子版面与合集胶囊
            const subForums = [];
            if (forum.sub_forums && typeof forum.sub_forums === 'object') {
                for (const [subKey, entry] of Object.entries(forum.sub_forums)) {
                    if (!Array.isArray(entry) || !entry[1]) continue;
                    const isStid = subKey.startsWith('t');
                    const idNum = Number(entry[0]);
                    if (!Number.isFinite(idNum)) continue;
                    subForums.push({
                        isStid,
                        fid: isStid ? Number(forum.fid || fid) : idNum,
                        stid: isStid ? idNum : 0,
                        name: decodeEntities(entry[1]),
                        desc: decodeEntities(entry[2] || ''),
                    });
                }
            }

            // 分离第一页的版头公告与置顶帖
            const pinned = [];
            const normal = [];
            const toppedTid = Number(forum.topped_topic) || 0;
            if (!favor && !authorid && !key && page === 1 && toppedTid > 0) {
                pinned.push({
                    tid: toppedTid,
                    fid: Number(forum.fid || fid),
                    subject: '📌 版头公告与版规导读',
                    author: '版务组',
                    replies: 0,
                    recommend: 0,
                    lastpost: 0,
                    isBoardHeader: true,
                });
            }

            for (const item of rawThreads) {
                const realTid = Number(item.quote_from) > 0 ? Number(item.quote_from) : Number(item.tid);
                if (!realTid) continue;
                const postSub = item.__P && typeof item.__P === 'object' ? item.__P : null;
                const replyPid = postSub ? (Number(postSub.pid) || 0) : 0;
                const replyExcerpt = postSub?.content
                    ? decodeEntities(String(postSub.content).replace(/\[[^\]]*\]/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim().slice(0, 90)
                    : '';
                const normalized = {
                    tid: realTid,
                    fid: Number(item.fid || forum.fid || fid),
                    subject: item.subject || postSub?.subject || '(无标题)',
                    topicMisc: item.topic_misc || '',
                    author: formatAuthorName(item.author).name,
                    authorid: item.authorid,
                    postdate: Number(postSub?.postdate || item.postdate) || 0,
                    lastpost: Number(item.lastpost) || Number(postSub?.postdate || item.postdate) || 0,
                    replies: Number(item.replies) || 0,
                    recommend: Number(item.recommend) || 0,
                    type: Number(item.type) || 0,
                    parentBoard: item.parent?.[2] ? decodeEntities(item.parent[2]) : '',
                    replyPid,
                    replyExcerpt,
                };
                const isToppedBit = (normalized.type & 134217728) !== 0 || normalized.tid === toppedTid;
                if (!favor && !authorid && !key && page === 1 && isToppedBit) {
                    if (!pinned.some(p => p.tid === normalized.tid)) pinned.push(normalized);
                } else {
                    normal.push(normalized);
                }
            }

            return {
                fid: Number(forum.fid || fid || 0),
                stid: Number(stid || 0),
                boardName: favor
                    ? '我的收藏帖子'
                    : (authorid > 0
                        ? (searchpost ? '我的回复记录' : '我的主题列表')
                        : decodeEntities(forum.name || (stid ? `合集 #${stid}` : `版面 ${fid}`))),
                page,
                totalPages,
                totalRows,
                subForums,
                pinned,
                threads: normal,
            };
        },

        async fetchThread({ tid = 0, pid = 0, page = 1, authorid = 0, to = false }) {
            const params = new URLSearchParams();
            if (pid && !tid) {
                params.set('pid', String(pid));
            } else if (to && tid && pid) {
                params.set('tid', String(tid));
                params.set('pid', String(pid));
                params.set('to', '1');
            } else {
                params.set('tid', String(tid));
                params.set('page', String(page));
            }
            if (authorid) params.set('authorid', String(authorid));

            const json = await ngaRequest(`/read.php?${params.toString()}`);
            const d = json.data || {};
            const tInfo = d.__T || {};
            const fInfo = d.__F || {};
            const users = d.__U || {};
            const rawPosts = toArray(d.__R);
            const perPage = Number(d.__R__ROWS_PAGE) || 20;
            const totalRows = Number(d.__ROWS) || rawPosts.length;
            const totalPages = Math.max(1, Math.ceil(totalRows / perPage));
            const actualPage = Number(d.__PAGE) || page;

            for (const [uk, uv] of Object.entries(users)) {
                if (uk.startsWith('__') || !uv || typeof uv !== 'object') continue;
                const st = buildUserStatsFromNgaU(uk, uv, users, fInfo);
                if (st.uid > 0 && !st.isAnony) {
                    userProfileCache.set(String(st.uid), st);
                }
            }

            const posts = rawPosts.map(r => {
                const uidKey = String(r.authorid ?? '');
                const uObj = users[uidKey] || {};
                const uStats = buildUserStatsFromNgaU(r.authorid, uObj, users, fInfo, r.author);
                if (uStats.uid > 0 && !uStats.isAnony) {
                    userProfileCache.set(String(uStats.uid), uStats);
                }
                const comments = toArray(r.comment).map(c => {
                    const cu = users[String(c.authorid ?? '')] || {};
                    const cStats = buildUserStatsFromNgaU(c.authorid, cu, users, fInfo, c.author);
                    if (cStats.uid > 0 && !cStats.isAnony) {
                        userProfileCache.set(String(cStats.uid), cStats);
                    }
                    return {
                        pid: c.pid,
                        authorid: cStats.uid || Number(c.authorid) || 0,
                        author: cStats.username,
                        isAnony: cStats.isAnony,
                        userInfo: cStats,
                        content: c.content || '',
                        postdate: c.postdate || '',
                    };
                });

                const netScore = (r.score !== undefined)
                    ? (Number(r.score) - Number(r.score_2 || 0))
                    : (Number(r.recommend) || 0);

                return {
                    pid: Number(r.pid) || 0,
                    lou: Number(r.lou ?? 0),
                    authorid: r.authorid,
                    authorName: uStats.username,
                    isAnony: uStats.isAnony,
                    avatar: uStats.avatar,
                    userInfo: uStats,
                    subject: decodeEntities(r.subject || ''),
                    content: r.content ?? '',
                    attachs: r.attachs || null,
                    postdate: r.postdate || '',
                    timestamp: Number(r.postdatetimestamp) || 0,
                    device: parseClientDevice(r.from_client),
                    score: netScore,
                    alterinfo: r.alterinfo || '',
                    comments,
                };
            });

            return {
                tid: Number(tInfo.tid || tid),
                fid: Number(tInfo.fid || fInfo.fid || 0),
                boardName: decodeEntities(fInfo.name || ''),
                subject: decodeEntities(tInfo.subject || '(无标题)'),
                opAuthorId: tInfo.authorid,
                replies: Number(tInfo.replies) || Math.max(0, totalRows - 1),
                page: actualPage,
                totalPages,
                posts,
            };
        },

        async fetchUserProfile(uid, tid = 0, fallbackName = '') {
            const uidNum = Number(uid) || 0;
            if (uidNum <= 0) return null;
            const cached = userProfileCache.get(String(uidNum));
            if (cached && cached.regDateShort && cached.regDateShort !== '—') {
                return cached;
            }
            if (Number(tid) > 0) {
                try {
                    const json = await ngaRequest(`/read.php?tid=${Number(tid)}&page=1`);
                    const d = json.data || {};
                    const users = d.__U || {};
                    const fInfo = d.__F || {};
                    for (const [uk, uv] of Object.entries(users)) {
                        if (uk.startsWith('__') || !uv || typeof uv !== 'object') continue;
                        const st = buildUserStatsFromNgaU(uk, uv, users, fInfo, fallbackName);
                        if (st.uid > 0 && !st.isAnony) {
                            userProfileCache.set(String(st.uid), st);
                        }
                    }
                    const hit = userProfileCache.get(String(uidNum));
                    if (hit && hit.regDateShort !== '—') return hit;
                } catch { /* ignore */ }
            }
            try {
                const ucp = await ngaRequest(`/nuke.php?__lib=ucp&__act=get&uid=${uidNum}&__output=8`);
                const profile = ucp.data?.[0] || ucp.data?.['0'];
                if (profile && typeof profile === 'object') {
                    const st = buildUserStatsFromNgaU(uidNum, profile, {}, {}, fallbackName);
                    userProfileCache.set(String(uidNum), st);
                    return st;
                }
            } catch { /* ignore */ }
            return userProfileCache.get(String(uidNum)) || buildUserStatsFromNgaU(uidNum, {}, {}, {}, fallbackName);
        },

        async votePost({ tid, pid, value }) {
            const body = new URLSearchParams({
                __lib: 'topic_recommend',
                __act: 'add',
                tid: String(tid),
                pid: String(pid || 0),
                value: String(value),
                raw: '3',
            });
            const json = await ngaRequest('/nuke.php', {
                method: 'POST',
                body: body.toString(),
            });
            const d = json.data || {};
            // NGA 成功时一般返回 data[0] 提示文本与 data[1] 变化值
            const delta = Number(d[1] ?? d['1'] ?? value);
            const msg = String(d[0] ?? d['0'] ?? (value > 0 ? '已点赞' : '已点踩'));
            return { delta: Number.isFinite(delta) ? delta : value, msg };
        },

        async addThreadFavorite(tid) {
            const body = new URLSearchParams({
                __lib: 'topic_favor',
                __act: 'topic_favor',
                action: 'add',
                tid: String(tid),
                raw: '3',
            });
            const json = await ngaRequest('/nuke.php', {
                method: 'POST',
                body: body.toString(),
            });
            return String(json.data?.[0] || json.data?.['0'] || '已加入收藏');
        },

        async removeThreadFavorite(tid) {
            const folder = await this.resolveDefaultFavFolder();
            try {
                const body = new URLSearchParams({
                    __lib: 'topic_favor_v2',
                    __act: 'del',
                    tidarray: String(tid),
                    folder,
                    page: '1',
                    raw: '3',
                });
                const json = await ngaRequest('/nuke.php', {
                    method: 'POST',
                    body: body.toString(),
                });
                return String(json.data?.[0] || json.data?.['0'] || '已取消收藏');
            } catch (v2Err) {
                const legacyBody = new URLSearchParams({
                    __lib: 'topic_favor',
                    __act: 'topic_favor',
                    action: 'del',
                    tidarray: String(tid),
                    page: '1',
                    raw: '3',
                });
                try {
                    const json = await ngaRequest('/nuke.php', {
                        method: 'POST',
                        body: legacyBody.toString(),
                    });
                    return String(json.data?.[0] || json.data?.['0'] || '已取消收藏');
                } catch {
                    throw v2Err;
                }
            }
        },

        parseFavoriteBoardsPayload(payload) {
            if (!payload || typeof payload !== 'object') return [];
            let raw = payload.data?.[0] ?? payload.data?.['0'] ?? payload.result ?? payload.data;
            if (
                raw &&
                typeof raw === 'object' &&
                !Array.isArray(raw) &&
                (raw.fid !== undefined || raw.stid !== undefined || raw.id !== undefined) &&
                payload.data &&
                typeof payload.data === 'object'
            ) {
                raw = payload.data;
            }
            const entries = Array.isArray(raw)
                ? raw
                : (raw && typeof raw === 'object' ? Object.values(raw) : []);
            const list = [];
            const seen = new Set();
            for (const item of entries) {
                if (!item || typeof item !== 'object') continue;
                const fid = Number(item.fid || 0);
                let stid = Number(item.stid || 0);
                const rawId = Number(item.id || 0);
                // NGA 原站 commonui.hisLink.merge 规范：收藏合集时 fid 为 0，合集 ID 放在 id 字段
                if (!fid && !stid && rawId && rawId !== fid) {
                    stid = rawId;
                }
                if (!fid && !stid) continue;
                const key = boardKeyOf(fid, stid);
                if (seen.has(key)) continue;
                seen.add(key);
                list.push({
                    fid,
                    stid,
                    name: decodeEntities(item.name || item.title || (stid ? `合集 ${stid}` : `版面 ${fid}`)),
                    desc: decodeEntities(item.info || item.descrip || (stid ? `合集 #${stid}` : `FID ${fid}`)),
                });
            }
            return list;
        },

        async fetchFavoriteBoards() {
            const endpoints = [
                {
                    url: '/nuke.php?__lib=forum_favor2&__act=forum_favor',
                    opts: {
                        method: 'POST',
                        body: new URLSearchParams({ action: 'sync', raw: '3' }).toString(),
                    },
                },
                {
                    url: '/nuke.php?__lib=forum_favor2&__act=forum_favor&__output=3',
                    opts: {
                        method: 'POST',
                        body: new URLSearchParams({ action: 'sync' }).toString(),
                    },
                },
                {
                    url: '/nuke.php?__lib=forum_favor2&__act=forum_favor&action=get',
                    opts: { method: 'GET' },
                },
            ];

            let lastError = '';
            let anySucceeded = false;

            for (const ep of endpoints) {
                try {
                    const json = await ngaRequest(ep.url, ep.opts);
                    anySucceeded = true;
                    const parsed = this.parseFavoriteBoardsPayload(json);
                    if (parsed.length > 0) return parsed;
                } catch (err) {
                    lastError = err instanceof Error ? err.message : String(err);
                }
            }

            // 兜底：尝试官方移动端同源接口 /app_api.php?__lib=favorforum&__act=sync
            try {
                const appRes = await fetch(new URL('/app_api.php?__lib=favorforum&__act=sync', location.origin).href, {
                    method: 'POST',
                    credentials: 'same-origin',
                });
                const appBuf = await appRes.arrayBuffer();
                const appText = decodeNgaBuffer(appBuf, appRes.headers.get('content-type') || '');
                const appJson = parseNgaJsonText(appText);
                if (appJson && Number(appJson.code) !== 0 && appJson.msg) {
                    lastError = String(appJson.msg);
                } else if (appJson) {
                    anySucceeded = true;
                    const parsed = this.parseFavoriteBoardsPayload(appJson);
                    if (parsed.length > 0) return parsed;
                }
            } catch (err) {
                if (!lastError) lastError = err instanceof Error ? err.message : String(err);
            }

            if (!anySucceeded && lastError) {
                throw new Error(lastError);
            }
            return [];
        },

        async searchBoardsOnline(keyword) {
            const json = await ngaRequest(`/forum.php?key=${encodeURIComponent(keyword)}`);
            const raw = toArray(json.data?.[0] || json.data);
            return raw
                .filter(b => b && (b.fid || b.stid))
                .map(b => ({
                    fid: Number(b.fid || 0),
                    stid: Number(b.stid || 0),
                    name: decodeEntities(b.name || `版面 ${b.fid}`),
                    desc: decodeEntities(b.info || b.descrip || `FID ${b.fid}`),
                }));
        },

        parseNotificationPayload(rawPayload) {
            if (!rawPayload || typeof rawPayload !== 'object') return [];
            let d0 = rawPayload;
            if (d0.data && typeof d0.data === 'object') {
                d0 = (d0.data[0] && typeof d0.data[0] === 'object' && !Array.isArray(d0.data[0]))
                    ? d0.data[0]
                    : (d0.data['0'] && typeof d0.data['0'] === 'object' && !Array.isArray(d0.data['0']) ? d0.data['0'] : d0.data);
            } else if (d0.result && typeof d0.result === 'object') {
                d0 = d0.result;
            }
            if (!d0 || typeof d0 !== 'object') return [];

            const catMappings = [
                { cat: '0', keys: ['0', 'reply'] },
                { cat: '1', keys: ['1', 'msg', 'pm'] },
                { cat: '2', keys: ['2', 'sys', 'system'] },
            ];
            const items = [];
            for (const { cat, keys } of catMappings) {
                let rawCatList = null;
                for (const k of keys) {
                    if (d0[k] !== undefined && d0[k] !== null) {
                        rawCatList = d0[k];
                        break;
                    }
                }
                const list = toArray(rawCatList);
                for (const x of list) {
                    if (!x || typeof x !== 'object') continue;
                    const defaultType = cat === '1' ? 10 : (cat === '2' ? 17 : 1);
                    const type = Number(x[0] ?? x.type ?? defaultType);
                    const fromUid = Number(x[1] ?? x.from_uid ?? x.uid ?? x.authorid ?? 0);
                    const rawFromUname = x[2] ?? x.from_uname ?? x.username ?? x.author ?? (type === 17 ? '坛友互动' : '系统提醒');
                    const fromUname = decodeEntities(String(rawFromUname || (type === 17 ? '坛友互动' : '系统提醒')));
                    const subject = decodeEntities(String(x[5] ?? x.text ?? x.subject ?? x.title ?? ''));
                    const aboutId = Number(x[6] ?? x.about_id ?? x.tid ?? x.mid ?? 0);
                    const aboutId2 = Number(x[7] ?? x.about_id_2 ?? x.pid ?? x.reply_pid ?? 0);
                    const aboutId3 = Number(x[8] ?? x.about_id_3 ?? x.to_pid ?? 0);
                    const timestamp = Number(x[9] ?? x.time ?? x.timestamp ?? x.postdate ?? 0);
                    const aboutId4 = Number(x[10] ?? x.about_id_4 ?? x.page ?? 0);

                    let badge = '提醒';
                    let badgeColor = '';
                    let actionText = '发来一条提醒';
                    let isPm = false;
                    if (type === 1) {
                        badge = '回帖';
                        badgeColor = 'green';
                        actionText = '回复了你的主题';
                    } else if (type === 2) {
                        badge = '回复';
                        badgeColor = 'green';
                        actionText = '回复了你在主题中的回复';
                    } else if (type === 3) {
                        badge = '贴条';
                        badgeColor = 'orange';
                        actionText = '评论了你的主题';
                    } else if (type === 4) {
                        badge = '贴条';
                        badgeColor = 'orange';
                        actionText = '评论了你在主题中的回复';
                    } else if (type === 7) {
                        badge = '@提及';
                        badgeColor = 'orange';
                        actionText = '在主题中 @提到了你';
                    } else if (type === 8) {
                        badge = '@提及';
                        badgeColor = 'orange';
                        actionText = '在回复中 @提到了你';
                    } else if (type === 10) {
                        badge = '私信';
                        badgeColor = 'red';
                        actionText = '向你发起了短消息对话';
                        isPm = true;
                    } else if (type === 11) {
                        badge = '私信';
                        badgeColor = 'red';
                        actionText = '回复了你的短消息';
                        isPm = true;
                    } else if (type === 12) {
                        badge = '私信';
                        badgeColor = 'red';
                        actionText = '邀请你加入短消息对话';
                        isPm = true;
                    } else if (type === 15) {
                        badge = '道具';
                        badgeColor = 'orange';
                        actionText = '评价了你的发言并使用道具';
                    } else if (type === 17) {
                        badge = '赞踩';
                        badgeColor = 'orange';
                        actionText = '你的发言收到了新的支持或反对';
                    }

                    if (!aboutId && !aboutId2 && !subject && !timestamp) continue;

                    items.push({
                        id: `${cat}:${type}:${aboutId}:${aboutId2}:${aboutId3}:${timestamp}`,
                        cat,
                        type,
                        badge,
                        badgeColor,
                        actionText,
                        isPm,
                        fromUid,
                        fromUname,
                        subject,
                        tid: isPm ? 0 : aboutId,
                        pmMid: isPm ? aboutId : 0,
                        replyPid: aboutId2,
                        myPid: aboutId3,
                        timestamp,
                        page: type === 17 ? 1 : (aboutId4 > 0 ? aboutId4 : 0),
                        unread: true,
                    });
                }
            }
            items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            return items;
        },

        collectNativePageNotifications(uid = 0) {
            installNativeNotificationHook();
            const collected = [];
            const pushFromPayload = payload => {
                if (!payload || typeof payload !== 'object') return;
                const parsed = this.parseNotificationPayload(payload);
                if (parsed.length) collected.push(...parsed);
            };

            try {
                if (nativeCapturedNotis.length) {
                    const grouped = { '0': [], '1': [], '2': [] };
                    for (const entry of nativeCapturedNotis) {
                        const c = grouped[entry.cat] ? entry.cat : '0';
                        grouped[c].push(entry.item);
                    }
                    pushFromPayload(grouped);
                }
            } catch { /* ignore */ }

            try {
                if (window.script_muti_get_var_store) {
                    pushFromPayload(window.script_muti_get_var_store);
                }
                for (const ifr of document.querySelectorAll('iframe[id^="doHttpRequest"]')) {
                    try {
                        const store = ifr.contentWindow?.script_muti_get_var_store;
                        if (store) pushFromPayload(store);
                    } catch { /* ignore */ }
                }
            } catch { /* ignore */ }

            try {
                const notiCache = window.commonui?.notification?.cache || window.commonui?.userCache?.get?.('notificationCache');
                if (notiCache) pushFromPayload(notiCache);
            } catch { /* ignore */ }

            try {
                const targetKeys = [`userCache_${uid}_notificationCache`, 'userCache_0_notificationCache'];
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.endsWith('_notificationCache') && !targetKeys.includes(k)) {
                        targetKeys.push(k);
                    }
                }
                for (const k of targetKeys) {
                    const raw = localStorage.getItem(k);
                    if (!raw || raw.length <= 10) continue;
                    const body = /^\d{10}[{[]/.test(raw) ? raw.slice(10) : raw;
                    const parsedJson = parseNgaJsonText(body);
                    if (parsedJson) pushFromPayload(parsedJson);
                }
            } catch { /* ignore */ }

            return collected;
        },

        async fetchNotifications(uid = 0) {
            const effectiveUid = uid || Number(readCookie('ngaPassportUid')) || 0;
            const cacheKey = `notiCache:${effectiveUid || '0'}`;
            const cached = Store.get(cacheKey, []) || [];
            const allFresh = [...this.collectNativePageNotifications(effectiveUid)];
            let lastError = '';

            // 通道 1：对齐 NGA 原生 openIndex 及第三方客户端，使用 __output=8 + time_limit=1 拉取信箱全部提醒（兼容未加引号数字键）
            const endpoints = [
                {
                    url: '/nuke.php?__lib=noti&__act=get_all&time_limit=1&__output=8',
                    opts: {
                        method: 'POST',
                        body: new URLSearchParams({
                            __lib: 'noti',
                            __act: 'get_all',
                            time_limit: '1',
                            raw: '3',
                        }).toString(),
                    },
                },
                {
                    url: '/nuke.php?__lib=noti&__output=8&__act=get_all&time_limit=1',
                    opts: { method: 'GET' },
                },
                {
                    url: '/nuke.php?__lib=noti&__act=get_all&time_limit=1&__output=11',
                    opts: {
                        method: 'POST',
                        body: new URLSearchParams({
                            __lib: 'noti',
                            __act: 'get_all',
                            time_limit: '1',
                        }).toString(),
                    },
                },
            ];

            for (const ep of endpoints) {
                try {
                    const noti = await ngaRequest(ep.url, ep.opts);
                    const parsed = this.parseNotificationPayload(noti);
                    if (parsed.length > 0) {
                        allFresh.push(...parsed);
                        break;
                    }
                } catch (err) {
                    lastError = err instanceof Error ? err.message : String(err);
                }
            }

            // 通道 2：若 nuke.php?__lib=noti 返回为空，补充请求官方移动端同源接口 /app_api.php?__lib=notify&__act=list
            if (allFresh.length === 0) {
                try {
                    const appRes = await fetch(new URL('/app_api.php?__lib=notify&__act=list', location.origin).href, {
                        method: 'POST',
                        credentials: 'same-origin',
                    });
                    const appBuf = await appRes.arrayBuffer();
                    const appText = decodeNgaBuffer(appBuf, appRes.headers.get('content-type') || '');
                    const appJson = parseNgaJsonText(appText);
                    if (appJson && appJson.result) {
                        const appParsed = this.parseNotificationPayload(appJson.result);
                        if (appParsed.length > 0) {
                            allFresh.push(...appParsed);
                        }
                    }
                } catch { /* ignore */ }
            }

            // 合并再次检查页面原生捕获队列
            const lateNative = this.collectNativePageNotifications(effectiveUid);
            if (lateNative.length) allFresh.push(...lateNative);

            const cachedReadMap = new Map(cached.map(c => [c.id, Boolean(c.unread)]));
            const mergedMap = new Map();
            for (const item of allFresh) {
                if (cachedReadMap.has(item.id)) {
                    item.unread = cachedReadMap.get(item.id);
                }
                mergedMap.set(item.id, item);
            }
            for (const oldItem of cached) {
                if (!mergedMap.has(oldItem.id)) {
                    mergedMap.set(oldItem.id, oldItem);
                }
            }
            const merged = [...mergedMap.values()]
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                .slice(0, 120);
            Store.set(cacheKey, merged);
            const unreadCount = merged.filter(it => it.unread).length;
            return { items: merged, unread: unreadCount, error: merged.length ? '' : lastError };
        },

        async clearNotifications(uid = 0) {
            const effectiveUid = uid || Number(readCookie('ngaPassportUid')) || 0;
            const cacheKey = `notiCache:${effectiveUid || '0'}`;
            Store.set(cacheKey, []);
            nativeCapturedNotis.length = 0;
            try {
                window.commonui?.userCache?.del?.('notificationCache');
            } catch { /* ignore */ }
            try {
                const body = new URLSearchParams({
                    __lib: 'noti',
                    __act: 'del',
                    raw: '3',
                });
                await ngaRequest('/nuke.php?__lib=noti&__act=del&raw=3', {
                    method: 'POST',
                    body: body.toString(),
                });
            } catch { /* ignore */ }
        },

        async muteNotification(tid, pid = 0) {
            const body = new URLSearchParams({
                __lib: 'noti',
                __act: 'set_post_tag',
                no_hint: '1',
                tid: String(tid || 0),
                pid: String(pid || 0),
                raw: '3',
            });
            const json = await ngaRequest('/nuke.php?__lib=noti&__act=set_post_tag&__output=3', {
                method: 'POST',
                body: body.toString(),
            });
            return String(json.data?.[0] || json.data?.['0'] || '已设为不再提示该帖回复');
        },

        async fetchCurrentUser() {
            const uidCookie = readCookie('ngaPassportUid');
            if (!uidCookie || !/^\d+$/.test(uidCookie)) {
                return { loggedIn: false, uid: 0, username: '未登录访客', avatar: '', unread: 0, notifications: [] };
            }
            const uid = Number(uidCookie);
            let username = `UID:${uid}`;
            const unameCookie = readCookie('ngaPassportUrlencodedUname');
            if (unameCookie) {
                try { username = decodeURIComponent(unameCookie); } catch { /* ignore */ }
            }
            let avatar = '';

            try {
                const ucp = await ngaRequest(`/nuke.php?__lib=ucp&__act=get&uid=${uid}`);
                const profile = ucp.data?.[0] || ucp.data?.['0'];
                if (profile) {
                    if (profile.username) username = decodeEntities(profile.username);
                    avatar = resolveAvatarUrl(profile.avatar, uid);
                }
            } catch { /* ignore */ }

            const notiRes = await this.fetchNotifications(uid);
            return {
                loggedIn: true,
                uid,
                username,
                avatar,
                unread: notiRes.unread,
                notifications: notiRes.items,
            };
        },

        async fetchCheckInStat() {
            try {
                const json = await ngaRequest('/nuke.php?__lib=check_in&__act=get_stat&__output=8', {
                    method: 'POST',
                    headers: { 'X-User-Agent': 'Nga_Official' },
                    body: new URLSearchParams({
                        __lib: 'check_in',
                        __act: 'get_stat',
                        raw: '3',
                    }).toString(),
                });
                const d = json?.data || {};
                const s0 = d[0] || d['0'] || {};
                return {
                    continued: Number(s0.continued) || 0,
                    sum: Number(s0.sum) || 0,
                    lastTime: Number(s0.last_time) || 0,
                };
            } catch {
                return { continued: 0, sum: 0, lastTime: 0 };
            }
        },

        async dailyCheckIn() {
            let msg = '签到成功';
            let alreadySigned = false;
            let continued = 0;
            let sum = 0;

            try {
                const json = await ngaRequest('/nuke.php?__lib=check_in&__act=check_in&__output=8', {
                    method: 'POST',
                    headers: { 'X-User-Agent': 'Nga_Official' },
                    body: new URLSearchParams({
                        __lib: 'check_in',
                        __act: 'check_in',
                        raw: '3',
                    }).toString(),
                });
                const d = json?.data || {};
                if (d[0] || d['0']) {
                    msg = String(d[0] || d['0']).trim();
                }
                const s1 = d[1] || d['1'];
                if (s1 && typeof s1 === 'object') {
                    continued = Number(s1.continued) || 0;
                    sum = Number(s1.sum) || 0;
                }
            } catch (err) {
                const errText = err instanceof Error ? err.message : String(err);
                if (/已经签到|已签到|重复签到/.test(errText)) {
                    alreadySigned = true;
                    msg = errText;
                } else {
                    throw err;
                }
            }

            if (!continued && !sum) {
                const stat = await this.fetchCheckInStat();
                continued = stat.continued;
                sum = stat.sum;
            }

            return {
                alreadySigned,
                continued,
                sum,
                msg,
            };
        },
    };

    function getTodayDateKey() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }
