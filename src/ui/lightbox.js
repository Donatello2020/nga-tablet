    // 全屏图片灯箱（流式加载全帖图片、楼层定位、全视口缩放与拖拽平移）
    const LIGHTBOX_CACHE_LIMIT = 80;
    const lightboxPageCache = new Map();
    let lightboxSessionSeq = 0;
    let lightboxStreamTimer = null;
    let lightboxStatusFadeTimer = null;
    let lightboxLastPreloadUrl = '';
    let lightboxMediaActionBusy = false;

    function clearLightboxStatusFadeTimer() {
        if (lightboxStatusFadeTimer) {
            clearTimeout(lightboxStatusFadeTimer);
            lightboxStatusFadeTimer = null;
        }
    }

    function fetchMediaBlob(url, noReferrer = false) {
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    responseType: 'blob',
                    anonymous: Boolean(noReferrer),
                    headers: noReferrer ? { Referer: '' } : undefined,
                    onload: res => {
                        if (res.status >= 200 && res.status < 400 && res.response) {
                            resolve(res.response);
                        } else {
                            reject(new Error(`HTTP ${res.status || 0}`));
                        }
                    },
                    onerror: () => reject(new Error('网络请求失败')),
                    ontimeout: () => reject(new Error('请求超时')),
                });
                return;
            }
            fetch(url, { referrerPolicy: noReferrer ? 'no-referrer' : 'strict-origin-when-cross-origin' })
                .then(r => {
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    return r.blob();
                })
                .then(resolve, reject);
        });
    }

    function blobToPngBlob(blob) {
        if (blob && blob.type === 'image/png') return Promise.resolve(blob);
        return new Promise((resolve, reject) => {
            const objUrl = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
                try {
                    const w = img.naturalWidth || img.width;
                    const h = img.naturalHeight || img.height;
                    if (!w || !h) {
                        URL.revokeObjectURL(objUrl);
                        reject(new Error('图片尺寸无效'));
                        return;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                    canvas.toBlob(pngBlob => {
                        URL.revokeObjectURL(objUrl);
                        if (pngBlob) resolve(pngBlob);
                        else reject(new Error('转换 PNG 失败'));
                    }, 'image/png');
                } catch (err) {
                    URL.revokeObjectURL(objUrl);
                    reject(err);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(objUrl);
                reject(new Error('图片解码失败'));
            };
            img.src = objUrl;
        });
    }

    function guessMediaFilename(cur, blob) {
        const pathPart = getUrlPathPart(cur?.url || '');
        const rawName = (() => {
            try { return decodeURIComponent(pathPart.split('/').pop() || ''); }
            catch { return pathPart.split('/').pop() || ''; }
        })().replace(/[\\/:*?"<>|]/g, '_').trim();
        if (rawName && /\.[a-z0-9]{2,5}$/i.test(rawName)) return rawName;
        const mime = (blob?.type || '').toLowerCase();
        const extMap = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/webp': 'webp',
            'image/avif': 'avif',
            'image/svg+xml': 'svg',
            'video/mp4': 'mp4',
            'video/webm': 'webm',
        };
        const ext = extMap[mime] || (cur?.mediaType === 'video' ? 'mp4' : 'jpg');
        return `nga_${cur?.tid || 'media'}_f${cur?.lou ?? 0}.${ext}`;
    }

    async function copyTextToClipboard(text) {
        if (navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return;
            } catch { /* fallback below */ }
        }
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }

    async function downloadCurrentLightboxMedia() {
        const cur = state.lightbox?.images?.[state.lightbox.index];
        if (!cur?.url) return;
        if (lightboxMediaActionBusy) {
            showToast('正在处理中，请稍候…', 1400);
            return;
        }
        lightboxMediaActionBusy = true;
        try {
            showToast('正在下载…', 1200);
            const blob = await fetchMediaBlob(cur.url, Boolean(cur.noReferrer));
            const filename = guessMediaFilename(cur, blob);
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
            showToast(`已开始下载：${filename}`, 1800);
        } catch (err) {
            showToast(`下载失败（${err instanceof Error ? err.message : '未知错误'}），已尝试新窗口打开`, 2400);
            window.open(cur.url, '_blank', 'noopener,noreferrer');
        } finally {
            lightboxMediaActionBusy = false;
        }
    }

    async function copyCurrentLightboxLink() {
        const cur = state.lightbox?.images?.[state.lightbox.index];
        if (!cur?.url) return;
        const isVideo = cur.mediaType === 'video' || isVideoMediaUrl(cur.url);
        try {
            await copyTextToClipboard(cur.url);
            showToast(isVideo ? '已复制视频链接' : '已复制图像链接', 1600);
        } catch {
            showToast('复制链接失败，请检查浏览器剪贴板权限', 2200);
        }
    }

    function isAnimatedGifImageUrl(url) {
        return /\.gif$/i.test(getUrlPathPart(url));
    }

    function captureVideoFrameAsPng(videoUrl, currentTime = 0, posterUrl = '', noReferrer = false) {
        const tryFromVideo = async () => {
            const blob = await fetchMediaBlob(videoUrl, noReferrer);
            const objUrl = URL.createObjectURL(blob);
            try {
                return await new Promise((resolve, reject) => {
                    const v = document.createElement('video');
                    v.muted = true;
                    v.playsInline = true;
                    v.preload = 'auto';
                    let settled = false;
                    const finish = (err, pngBlob) => {
                        if (settled) return;
                        settled = true;
                        v.removeAttribute('src');
                        try { v.load(); } catch { /* ignore */ }
                        if (err) reject(err);
                        else resolve(pngBlob);
                    };
                    const grab = () => {
                        try {
                            const w = v.videoWidth;
                            const h = v.videoHeight;
                            if (!w || !h) {
                                finish(new Error('视频尺寸无效'));
                                return;
                            }
                            const canvas = document.createElement('canvas');
                            canvas.width = w;
                            canvas.height = h;
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(v, 0, 0, w, h);
                            canvas.toBlob(pngBlob => {
                                if (pngBlob) finish(null, pngBlob);
                                else finish(new Error('生成静帧失败'));
                            }, 'image/png');
                        } catch (err) {
                            finish(err);
                        }
                    };
                    v.addEventListener('loadeddata', () => {
                        const dur = Number.isFinite(v.duration) ? v.duration : 0;
                        const target = currentTime > 0.05
                            ? Math.min(currentTime, Math.max(0, dur - 0.05))
                            : 0;
                        if (target > 0.05) {
                            v.addEventListener('seeked', grab, { once: true });
                            try { v.currentTime = target; } catch { grab(); }
                        } else {
                            grab();
                        }
                    }, { once: true });
                    v.addEventListener('error', () => finish(new Error('视频解码失败')), { once: true });
                    v.src = objUrl;
                });
            } finally {
                URL.revokeObjectURL(objUrl);
            }
        };

        return tryFromVideo().catch(err => {
            if (posterUrl) {
                return fetchMediaBlob(posterUrl, noReferrer).then(blobToPngBlob);
            }
            throw err;
        });
    }

    async function copyCurrentLightboxImage() {
        const cur = state.lightbox?.images?.[state.lightbox.index];
        if (!cur?.url) return;
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            showToast('当前浏览器不支持直接复制图像，请使用「下载」或「复制链接」', 2400);
            return;
        }
        if (lightboxMediaActionBusy) {
            showToast('正在处理中，请稍候…', 1400);
            return;
        }
        const isVideo = cur.mediaType === 'video' || isVideoMediaUrl(cur.url);
        const isGifImg = !isVideo && isAnimatedGifImageUrl(cur.url);
        lightboxMediaActionBusy = true;
        try {
            const pngPromise = isVideo
                ? captureVideoFrameAsPng(
                    cur.url,
                    els.lightboxVideo?.currentTime || 0,
                    cur.poster || '',
                    Boolean(cur.noReferrer)
                )
                : fetchMediaBlob(cur.url, Boolean(cur.noReferrer)).then(blobToPngBlob);
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
            } catch {
                const resolvedPng = await pngPromise;
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': resolvedPng })]);
            }
            if (isVideo || isGifImg) {
                showToast('已复制静态帧（浏览器剪贴板不支持动图，保留动效请点「下载」）', 2600);
            } else {
                showToast('已复制图片到剪贴板', 1600);
            }
        } catch (err) {
            showToast(`复制失败：${err instanceof Error ? err.message : '请检查剪贴板权限'}`, 2400);
        } finally {
            lightboxMediaActionBusy = false;
        }
    }

    function isLightboxSessionActive(sessionId) {
        return Boolean(
            sessionId
            && state.lightbox.sessionId === sessionId
            && els.lightbox?.classList.contains('open')
        );
    }

    function clearLightboxStreamTimer() {
        if (lightboxStreamTimer) {
            clearTimeout(lightboxStreamTimer);
            lightboxStreamTimer = null;
        }
    }

    function delayForLightboxStream(ms, sessionId) {
        return new Promise(resolve => {
            clearLightboxStreamTimer();
            lightboxStreamTimer = setTimeout(() => {
                lightboxStreamTimer = null;
                resolve(isLightboxSessionActive(sessionId));
            }, ms);
        });
    }

    function makeLightboxImgKey(pid, url) {
        return `${Number(pid) || 0}:${url}`;
    }

    function setLightboxPageCache(key, value) {
        if (lightboxPageCache.has(key)) lightboxPageCache.delete(key);
        lightboxPageCache.set(key, value);
        while (lightboxPageCache.size > LIGHTBOX_CACHE_LIMIT) {
            const oldestKey = lightboxPageCache.keys().next().value;
            lightboxPageCache.delete(oldestKey);
        }
    }

    function extractRawMediaFromHtml(html) {
        if (!html) return [];
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        const items = [];
        for (const el of tpl.content.querySelectorAll('.bb-img, .bb-video')) {
            const fullUrl = el.getAttribute('data-full-src') || el.getAttribute('src') || '';
            if (!fullUrl) continue;
            const isVideo = el.classList.contains('bb-video') || isVideoMediaUrl(fullUrl);
            const poster = isVideo ? (el.getAttribute('data-poster') || el.getAttribute('poster') || '') : '';
            const isGifVideo = isVideo ? (el.getAttribute('data-is-gif-video') === '1' || isGifVideoUrl(fullUrl)) : false;
            const fallbackUrl = !isVideo ? (el.getAttribute('src') || '') : '';
            const noReferrer = !isVideo && (el.getAttribute('referrerpolicy') === 'no-referrer' || !isInternalMediaUrl(fullUrl));
            items.push({
                url: fullUrl,
                mediaType: isVideo ? 'video' : 'image',
                poster,
                isGifVideo,
                fallbackUrl,
                noReferrer,
            });
        }
        return items;
    }

    function extractRawPageImageItems(posts, page, tid) {
        const items = [];
        const seen = new Set();
        for (const post of posts || []) {
            const pid = Number(post.pid) || 0;
            const lou = Number(post.lou ?? 0);
            const authorid = !post.isAnony && Number(post.authorid) > 0 ? Number(post.authorid) : 0;
            const authorName = post.authorName || '';
            const bodyMedia = extractRawMediaFromHtml(parseBBCode(post.content, post.attachs));
            for (const media of bodyMedia) {
                const key = makeLightboxImgKey(pid, media.url);
                if (seen.has(key)) continue;
                seen.add(key);
                items.push({
                    ...media,
                    pid,
                    lou,
                    page,
                    tid,
                    authorName,
                    postAuthorId: authorid,
                    postAuthorName: authorName,
                    postIsAnony: Boolean(post.isAnony),
                    commentAuthorId: 0,
                    commentAuthorName: '',
                    commentIsAnony: false,
                });
            }
            if (Array.isArray(post.comments) && post.comments.length) {
                for (const c of post.comments) {
                    const cAuthorId = !c.isAnony && Number(c.authorid) > 0 ? Number(c.authorid) : 0;
                    const cMedia = extractRawMediaFromHtml(parseBBCode(c.content));
                    for (const media of cMedia) {
                        const key = makeLightboxImgKey(pid, media.url);
                        if (seen.has(key)) continue;
                        seen.add(key);
                        items.push({
                            ...media,
                            pid,
                            lou,
                            page,
                            tid,
                            authorName,
                            postAuthorId: authorid,
                            postAuthorName: authorName,
                            postIsAnony: Boolean(post.isAnony),
                            commentAuthorId: cAuthorId,
                            commentAuthorName: c.author || '',
                            commentIsAnony: Boolean(c.isAnony),
                        });
                    }
                }
            }
        }
        return items;
    }

    function filterBlockedLightboxItems(rawItems) {
        return rawItems.filter(item => {
            if (!item.postIsAnony && item.postAuthorId > 0 && isUserBlocked(item.postAuthorId, item.postAuthorName)) {
                return false;
            }
            if (!item.commentIsAnony && item.commentAuthorId > 0 && isUserBlocked(item.commentAuthorId, item.commentAuthorName)) {
                return false;
            }
            return true;
        }).map(item => ({
            url: item.url,
            mediaType: item.mediaType || (isVideoMediaUrl(item.url) ? 'video' : 'image'),
            poster: item.poster || '',
            isGifVideo: Boolean(item.isGifVideo),
            fallbackUrl: item.fallbackUrl || '',
            noReferrer: Boolean(item.noReferrer),
            pid: item.pid,
            lou: item.lou,
            page: item.page,
            tid: item.tid,
            authorName: item.authorName,
        }));
    }

    function collectDomLightboxEntry(el, tid) {
        const floorEl = el.closest('.floor-card');
        const url = el.dataset.fullSrc || el.getAttribute('src') || el.src || '';
        const isVideo = el.classList.contains('bb-video') || isVideoMediaUrl(url);
        const poster = isVideo ? (el.dataset.poster || el.getAttribute('poster') || '') : '';
        const isGifVideo = isVideo ? (el.dataset.isGifVideo === '1' || isGifVideoUrl(url)) : false;
        const fallbackUrl = !isVideo ? (el.getAttribute('src') || '') : '';
        const noReferrer = !isVideo && (el.getAttribute('referrerpolicy') === 'no-referrer' || !isInternalMediaUrl(url));
        return {
            url,
            mediaType: isVideo ? 'video' : 'image',
            poster,
            isGifVideo,
            fallbackUrl,
            noReferrer,
            pid: Number(floorEl?.dataset.pid) || 0,
            lou: floorEl?.dataset.lou !== undefined ? Number(floorEl.dataset.lou) : 0,
            page: Number(floorEl?.dataset.page) || state.readerPage || 1,
            tid,
            authorName: floorEl?.querySelector('.floor-uname')?.textContent?.trim() || '',
        };
    }

    function stopLightboxVideo() {
        const vid = els.lightboxVideo;
        if (!vid) return;
        try { vid.pause(); } catch { /* ignore */ }
        vid.classList.remove('dragging', 'zoomed');
        vid.style.transform = '';
        if (vid.dataset.currentSrc) {
            delete vid.dataset.currentSrc;
            vid.removeAttribute('src');
            vid.removeAttribute('poster');
            try { vid.load(); } catch { /* ignore */ }
        }
        vid.hidden = true;
    }

    function openLightbox(clickedMedia) {
        closeLightbox();
        const tid = Number(state.activeTid) || 0;
        const authorid = Number(state.readerAuthorId) || 0;
        const authorName = state.readerAuthorName || '';
        const allMedia = [...els.readerInner.querySelectorAll('.bb-img, .bb-video')];
        const clickedIsBlocked = Boolean(clickedMedia.closest('.is-blocked-floor, .is-blocked-comment'));

        const images = [];
        const seenKeys = new Set();
        let startIdx = 0;

        for (const el of allMedia) {
            if (el.closest('.is-blocked-floor, .is-blocked-comment')) continue;
            const entry = collectDomLightboxEntry(el, tid);
            if (!entry.url) continue;
            const key = makeLightboxImgKey(entry.pid, entry.url);
            if (seenKeys.has(key)) {
                if (el === clickedMedia) {
                    const existingIdx = images.findIndex(it => makeLightboxImgKey(it.pid, it.url) === key);
                    if (existingIdx >= 0) startIdx = existingIdx;
                }
                continue;
            }
            seenKeys.add(key);
            if (el === clickedMedia) startIdx = images.length;
            images.push(entry);
        }

        if (clickedIsBlocked || !images.length) {
            const clickedEntry = collectDomLightboxEntry(clickedMedia, tid);
            if (clickedIsBlocked) {
                images.splice(0, images.length, clickedEntry);
                seenKeys.clear();
                seenKeys.add(makeLightboxImgKey(clickedEntry.pid, clickedEntry.url));
                startIdx = 0;
            } else if (!images.length && clickedEntry.url) {
                images.push(clickedEntry);
                seenKeys.add(makeLightboxImgKey(clickedEntry.pid, clickedEntry.url));
                startIdx = 0;
            }
        }

        const totalPages = Math.max(1, Number(state.readerTotalPages) || 1);
        const loadedPages = new Set(
            state.readerLoadedPages?.size ? state.readerLoadedPages : [Number(state.readerPage) || 1]
        );
        const anchorPage = images[startIdx]?.page || Number(state.readerPage) || 1;
        const forwardPages = [];
        const backwardPages = [];
        if (tid > 0 && totalPages > 1) {
            for (let p = anchorPage + 1; p <= totalPages; p++) {
                if (!loadedPages.has(p)) forwardPages.push(p);
            }
            for (let p = anchorPage - 1; p >= 1; p--) {
                if (!loadedPages.has(p)) backwardPages.push(p);
            }
        }

        const sessionId = ++lightboxSessionSeq;
        state.lightbox = {
            images,
            seenKeys,
            index: Math.max(0, startIdx),
            scale: 1,
            panX: 0,
            panY: 0,
            tid,
            authorid,
            authorName,
            totalPages,
            loadedPages,
            forwardPages,
            backwardPages,
            phase: forwardPages.length ? 'forward' : (backwardPages.length ? 'backward' : 'done'),
            currentScanPage: 0,
            pendingDir: 0,
            sessionId,
            errorCount: 0,
            doneBannerCount: -1,
            doneBannerHidden: false,
        };
        clearLightboxStatusFadeTimer();
        lightboxLastPreloadUrl = '';
        els.lightbox.classList.add('open');
        renderLightbox();

        if (forwardPages.length || backwardPages.length) {
            startLightboxStream(sessionId);
        }
    }

    function closeLightbox() {
        clearLightboxStreamTimer();
        clearLightboxStatusFadeTimer();
        stopLightboxVideo();
        if (state.lightbox) {
            state.lightbox.sessionId = ++lightboxSessionSeq;
            state.lightbox.pendingDir = 0;
        }
        if (els.lightbox) els.lightbox.classList.remove('open');
        if (els.lightboxStatus) els.lightboxStatus.classList.remove('show');
        if (els.lightboxImg) els.lightboxImg.classList.remove('dragging', 'zoomed');
    }

    function stepLightbox(dir) {
        const lb = state.lightbox;
        if (!lb.images.length) return;
        if (dir === 1) {
            if (lb.index < lb.images.length - 1) {
                lb.index += 1;
                lb.scale = 1;
                lb.panX = 0;
                lb.panY = 0;
                lb.pendingDir = 0;
                renderLightbox();
                return;
            }
            if (lb.phase === 'forward') {
                lb.pendingDir = 1;
                renderLightbox();
                showToast('正在加载后续图片…', 1600);
                return;
            }
            lb.pendingDir = 0;
            showToast('已是最后一张', 1600);
            renderLightbox();
            return;
        }
        if (dir === -1) {
            if (lb.index > 0) {
                lb.index -= 1;
                lb.scale = 1;
                lb.panX = 0;
                lb.panY = 0;
                lb.pendingDir = 0;
                renderLightbox();
                return;
            }
            if (lb.phase === 'forward' || lb.phase === 'backward') {
                lb.pendingDir = -1;
                renderLightbox();
                showToast(
                    lb.phase === 'forward' ? '将先加载至最后一张，再向前加载…' : '正在向前加载图片…',
                    1800
                );
                return;
            }
            lb.pendingDir = 0;
            showToast('已是第一张', 1600);
            renderLightbox();
        }
    }

    function jumpToLightboxFloor() {
        const lb = state.lightbox;
        const cur = lb.images[lb.index];
        if (!cur || !cur.pid) {
            showToast('未获取到该图片的楼层信息');
            return;
        }
        const targetTid = cur.tid || lb.tid || state.activeTid;
        const targetPage = cur.page || 1;
        const targetAuthorId = Number(lb.authorid) || 0;
        const targetAuthorName = lb.authorName || '';
        closeLightbox();

        if (targetTid === state.activeTid && Number(state.readerAuthorId) === targetAuthorId) {
            const localFloor = els.readerInner.querySelector(`[data-pid="${cur.pid}"]`);
            if (localFloor) {
                localFloor.scrollIntoView({ behavior: 'smooth', block: 'center' });
                localFloor.classList.add('flash-highlight');
                setTimeout(() => localFloor.classList.remove('flash-highlight'), 2000);
                return;
            }
        }
        loadThread({
            tid: targetTid,
            page: targetPage,
            authorid: targetAuthorId,
            authorName: targetAuthorName,
            highlightPid: cur.pid,
        });
    }

    async function fetchLightboxPageItems(tid, authorid, page) {
        const cacheKey = `${tid}:${authorid}:${page}`;
        const cached = lightboxPageCache.get(cacheKey);
        if (cached) {
            return { fromCache: true, totalPages: cached.totalPages, items: filterBlockedLightboxItems(cached.items) };
        }
        const res = await NgaApi.fetchThread({ tid, page, authorid });
        const actualPage = Number(res.page) || page;
        const rawItems = extractRawPageImageItems(res.posts, actualPage, tid);
        setLightboxPageCache(cacheKey, { totalPages: res.totalPages, items: rawItems });
        return { fromCache: false, totalPages: res.totalPages, items: filterBlockedLightboxItems(rawItems) };
    }

    async function startLightboxStream(sessionId) {
        const lb = state.lightbox;
        while (isLightboxSessionActive(sessionId)) {
            let nextPage = 0;
            let direction = '';
            if (lb.forwardPages.length > 0) {
                lb.phase = 'forward';
                nextPage = lb.forwardPages.shift();
                direction = 'forward';
            } else if (lb.backwardPages.length > 0) {
                if (lb.pendingDir === 1) {
                    lb.pendingDir = 0;
                    showToast('已是最后一张', 1600);
                }
                lb.phase = 'backward';
                nextPage = lb.backwardPages.shift();
                direction = 'backward';
            } else {
                lb.phase = 'done';
                lb.currentScanPage = 0;
                if (lb.pendingDir === 1) {
                    lb.pendingDir = 0;
                    showToast('已是最后一张', 1600);
                } else if (lb.pendingDir === -1) {
                    lb.pendingDir = 0;
                    showToast('已是第一张', 1600);
                }
                renderLightbox();
                return;
            }

            if (lb.loadedPages.has(nextPage)) continue;
            lb.currentScanPage = nextPage;
            renderLightbox();

            try {
                const { fromCache, totalPages, items } = await fetchLightboxPageItems(lb.tid, lb.authorid, nextPage);
                if (!isLightboxSessionActive(sessionId)) return;

                lb.errorCount = 0;
                lb.loadedPages.add(nextPage);
                if (totalPages > lb.totalPages) {
                    for (let p = lb.totalPages + 1; p <= totalPages; p++) {
                        if (!lb.loadedPages.has(p) && !lb.forwardPages.includes(p)) {
                            lb.forwardPages.push(p);
                        }
                    }
                    lb.totalPages = totalPages;
                }

                const fresh = [];
                for (const item of items) {
                    const key = makeLightboxImgKey(item.pid, item.url);
                    if (lb.seenKeys.has(key)) continue;
                    lb.seenKeys.add(key);
                    fresh.push(item);
                }

                if (fresh.length) {
                    if (direction === 'forward') {
                        lb.images.push(...fresh);
                        if (lb.pendingDir === 1 && lb.index < lb.images.length - 1) {
                            lb.index += 1;
                            lb.scale = 1;
                            lb.panX = 0;
                            lb.panY = 0;
                            lb.pendingDir = 0;
                        }
                    } else {
                        lb.images.unshift(...fresh);
                        lb.index += fresh.length;
                        if (lb.pendingDir === -1 && lb.index > 0) {
                            lb.index -= 1;
                            lb.scale = 1;
                            lb.panX = 0;
                            lb.panY = 0;
                            lb.pendingDir = 0;
                        }
                    }
                }

                renderLightbox();

                if (!fromCache && (lb.forwardPages.length || lb.backwardPages.length)) {
                    const ok = await delayForLightboxStream(lb.pendingDir !== 0 ? 60 : 220, sessionId);
                    if (!ok) return;
                }
            } catch {
                if (!isLightboxSessionActive(sessionId)) return;
                lb.errorCount += 1;
                if (lb.errorCount >= 3) {
                    lb.phase = 'error';
                    lb.currentScanPage = 0;
                    if (lb.pendingDir !== 0) {
                        lb.pendingDir = 0;
                        showToast('后台加载中断，可重新打开重试', 2200);
                    }
                    renderLightbox();
                    return;
                }
                const ok = await delayForLightboxStream(400, sessionId);
                if (!ok) return;
            }
        }
    }

    function renderLightbox() {
        const lb = state.lightbox;
        const { images, index, scale, panX = 0, panY = 0 } = lb;
        const cur = images[index] || null;
        const url = cur?.url || '';
        const isVideo = Boolean(url && (cur?.mediaType === 'video' || isVideoMediaUrl(url)));

        if (isVideo && els.lightboxVideo) {
            els.lightboxImg.hidden = true;
            els.lightboxImg.classList.remove('dragging', 'zoomed');
            els.lightboxVideo.hidden = false;
            if (els.lightboxVideo.dataset.currentSrc !== url) {
                try { els.lightboxVideo.pause(); } catch { /* ignore */ }
                els.lightboxVideo.dataset.currentSrc = url;
                if (cur.poster) {
                    els.lightboxVideo.poster = cur.poster;
                } else {
                    els.lightboxVideo.removeAttribute('poster');
                }
                const isGif = Boolean(cur.isGifVideo || isGifVideoUrl(url));
                els.lightboxVideo.loop = isGif;
                els.lightboxVideo.muted = isGif;
                els.lightboxVideo.src = url;
                const playPromise = els.lightboxVideo.play();
                if (playPromise && typeof playPromise.catch === 'function') {
                    playPromise.catch(() => {
                        if (!els.lightboxVideo.muted) {
                            els.lightboxVideo.muted = true;
                            els.lightboxVideo.play().catch(() => {});
                        }
                    });
                }
            }
            els.lightboxVideo.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
            els.lightboxVideo.classList.toggle('zoomed', scale > 1);
        } else {
            stopLightboxVideo();
            els.lightboxImg.hidden = false;
            els.lightboxImg.referrerPolicy = cur?.noReferrer ? 'no-referrer' : '';
            els.lightboxImg.dataset.fallbackSrc = cur?.fallbackUrl || '';
            if (els.lightboxImg.getAttribute('src') !== url) {
                delete els.lightboxImg.dataset.retriedFallback;
                els.lightboxImg.src = url;
            }
            els.lightboxImg.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
            els.lightboxImg.classList.toggle('zoomed', scale > 1);
        }

        els.lightboxCounter.textContent = `${images.length ? index + 1 : 0} / ${images.length}`;
        if (els.lightboxZoomReset) {
            els.lightboxZoomReset.textContent = `${Math.round(scale * 100)}%`;
        }
        els.lightboxOrigLink.href = url || '#';
        els.lightboxOrigLink.textContent = isVideo
            ? (cur?.isGifVideo || isGifVideoUrl(url) ? '原动图' : '原视频')
            : '原图';
        if (els.lbCopyImg) {
            const isAnimated = isVideo || isAnimatedGifImageUrl(url);
            els.lbCopyImg.classList.remove('is-disabled');
            els.lbCopyImg.textContent = isAnimated ? '📋 复制静帧' : '📋 复制图片';
            els.lbCopyImg.title = isAnimated
                ? '复制当前静态画面帧（浏览器剪贴板仅支持静态图，保留动效请点击下载）'
                : '复制当前图片到剪贴板';
        }
        if (els.lbDownload) {
            els.lbDownload.title = isVideo ? '下载当前动图/视频' : '下载当前图片';
        }
        if (els.lbCopyLink) {
            els.lbCopyLink.title = isVideo ? '复制当前视频链接' : '复制当前图像链接';
        }

        if (els.lbJumpFloor) {
            if (cur?.pid) {
                els.lbJumpFloor.style.display = 'inline-flex';
                els.lbJumpFloor.textContent = cur.lou === 0 ? '定位 #0 楼主' : `定位 #${cur.lou} 楼`;
                els.lbJumpFloor.title = `关闭看图并定位到第 ${cur.page || 1} 页 ${cur.lou === 0 ? '#0 楼主' : `#${cur.lou} 楼`}`;
            } else {
                els.lbJumpFloor.style.display = 'none';
            }
        }

        if (els.lbPrev) {
            const atStartBoundary = index <= 0 && lb.phase !== 'forward' && lb.phase !== 'backward';
            els.lbPrev.classList.toggle('is-disabled', atStartBoundary);
        }
        if (els.lbNext) {
            const atEndBoundary = index >= images.length - 1 && lb.phase !== 'forward';
            els.lbNext.classList.toggle('is-disabled', atEndBoundary);
        }

        if (els.lightboxStatus) {
            let statusText = '';
            let isDoneBanner = false;
            if (lb.pendingDir === 1) {
                statusText = `正在加载后续媒体…（扫描第 ${lb.currentScanPage || '?'}/${lb.totalPages} 页）`;
            } else if (lb.pendingDir === -1) {
                statusText = lb.phase === 'forward'
                    ? `将在后半加载完后向前加载…（当前第 ${lb.currentScanPage || '?'}/${lb.totalPages} 页）`
                    : `正在向前加载媒体…（第 ${lb.currentScanPage || '?'}/${lb.totalPages} 页）`;
            } else if (lb.phase === 'forward') {
                statusText = `后台流式加载后续媒体…（第 ${lb.currentScanPage || '?'}/${lb.totalPages} 页）`;
            } else if (lb.phase === 'backward') {
                statusText = `已到末尾，正在向前补全媒体…（第 ${lb.currentScanPage || '?'}/${lb.totalPages} 页）`;
            } else if (lb.phase === 'error') {
                statusText = `后台加载部分中断（已加载 ${images.length} 项）`;
            } else if (lb.phase === 'done' && lb.totalPages > 1) {
                isDoneBanner = true;
                statusText = `已加载全帖全部 ${images.length} 项图片/动图`;
            }

            if (isDoneBanner) {
                if (lb.doneBannerCount !== images.length) {
                    lb.doneBannerCount = images.length;
                    lb.doneBannerHidden = false;
                    els.lightboxStatus.textContent = statusText;
                    els.lightboxStatus.classList.add('show');
                    const activeSession = lb.sessionId;
                    clearLightboxStatusFadeTimer();
                    lightboxStatusFadeTimer = setTimeout(() => {
                        lightboxStatusFadeTimer = null;
                        if (isLightboxSessionActive(activeSession)) {
                            state.lightbox.doneBannerHidden = true;
                            els.lightboxStatus?.classList.remove('show');
                        }
                    }, 5000);
                } else if (!lb.doneBannerHidden) {
                    els.lightboxStatus.textContent = statusText;
                    els.lightboxStatus.classList.add('show');
                } else {
                    els.lightboxStatus.classList.remove('show');
                }
            } else {
                clearLightboxStatusFadeTimer();
                lb.doneBannerCount = -1;
                lb.doneBannerHidden = false;
                if (statusText) {
                    els.lightboxStatus.textContent = statusText;
                    els.lightboxStatus.classList.add('show');
                } else {
                    els.lightboxStatus.classList.remove('show');
                }
            }
        }

        const nextItem = images[index + 1];
        const nextUrl = nextItem?.url || '';
        const nextIsVideo = Boolean(nextItem && (nextItem.mediaType === 'video' || isVideoMediaUrl(nextUrl)));
        if (nextUrl && !nextIsVideo && nextUrl !== lightboxLastPreloadUrl) {
            lightboxLastPreloadUrl = nextUrl;
            const preload = new Image();
            if (nextItem.noReferrer) preload.referrerPolicy = 'no-referrer';
            preload.src = nextUrl;
        }
    }

    function zoomLightboxAt(nextScaleRaw, anchorX = window.innerWidth / 2, anchorY = window.innerHeight / 2) {
        const oldScale = state.lightbox.scale || 1;
        const nextScale = Math.min(6, Math.max(0.5, +nextScaleRaw.toFixed(2)));
        if (nextScale === oldScale) return;
        if (nextScale <= 1) {
            state.lightbox.scale = nextScale;
            state.lightbox.panX = 0;
            state.lightbox.panY = 0;
        } else {
            const cx = window.innerWidth / 2;
            const cy = window.innerHeight / 2;
            const ratio = nextScale / oldScale;
            state.lightbox.panX = Math.round((anchorX - cx) - (anchorX - cx - (state.lightbox.panX || 0)) * ratio);
            state.lightbox.panY = Math.round((anchorY - cy) - (anchorY - cy - (state.lightbox.panY || 0)) * ratio);
            state.lightbox.scale = nextScale;
        }
        renderLightbox();
    }
