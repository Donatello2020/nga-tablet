    // =========================================================================
    // 7. NGA 富文本 BBCode 解析器（安全转义 + 表情 / 折叠 / 引用 / 灯箱图片 / 表格）
    // =========================================================================
    const NGA_THUMB_SUFFIX_RE = /\.(?:medium|thumb|thumb_s|thumb_ss)\.jpg$/i;
    const VIDEO_EXT_RE = /\.(?:mp4|webm|m4v|mov|ogv)$/i;
    const GIF_VIDEO_EXT_RE = /\.gif\.(?:mp4|webm)$/i;
    const IMG_EXT_RE = /\.(?:jpg|jpeg|png|gif|webp|bmp|avif)$/i;
    const INTERNAL_MEDIA_HOST_RE = /^https?:\/\/([^/]*\.)?(nga\.cn|ngabbs\.com|178\.com|ngacn\.cc|127\.0\.0\.1|localhost)(:\d+)?\//i;

    function getUrlPathPart(url) {
        return String(url || '').split(/[?#]/)[0];
    }

    function stripNgaThumbSuffix(url) {
        const str = String(url || '');
        const match = str.match(/^([^?#]+)([?#].*)?$/);
        if (!match) return str;
        return match[1].replace(NGA_THUMB_SUFFIX_RE, '') + (match[2] || '');
    }

    function isVideoMediaUrl(url) {
        return VIDEO_EXT_RE.test(getUrlPathPart(url));
    }

    function isGifVideoUrl(url) {
        return GIF_VIDEO_EXT_RE.test(getUrlPathPart(url));
    }

    function isInternalMediaUrl(url) {
        return INTERNAL_MEDIA_HOST_RE.test(String(url || ''));
    }

    function resolveVideoPoster(fullUrl, baseFile) {
        if (fullUrl && fullUrl !== baseFile && IMG_EXT_RE.test(getUrlPathPart(fullUrl))) {
            return fullUrl;
        }
        if (/^https?:\/\/[^/]*nga\.cn\/attachments\//i.test(baseFile)) {
            return `${getUrlPathPart(baseFile)}.thumb.jpg`;
        }
        return '';
    }

    function buildVideoMediaHtml(videoUrl, posterUrl = '', altText = '') {
        const isGif = isGifVideoUrl(videoUrl);
        const posterAttr = posterUrl ? ` poster="${escapeHtml(posterUrl)}" data-poster="${escapeHtml(posterUrl)}"` : '';
        const titleAttr = altText ? ` title="${escapeHtml(altText)}"` : '';
        if (isGif) {
            return `<span class="bb-video-wrap is-gif-video"><video class="bb-video" src="${escapeHtml(videoUrl)}" data-full-src="${escapeHtml(videoUrl)}" data-is-gif-video="1"${posterAttr}${titleAttr} autoplay loop muted playsinline preload="metadata"></video><span class="bb-media-badge">GIF</span></span>`;
        }
        return `<span class="bb-video-wrap"><video class="bb-video" src="${escapeHtml(videoUrl)}" data-full-src="${escapeHtml(videoUrl)}" data-is-gif-video="0"${posterAttr}${titleAttr} controls playsinline preload="metadata"></video><span class="bb-media-badge">视频</span><button type="button" class="bb-video-open-btn" data-open-video-lightbox="1" title="在看图模式中全屏观看">⤢ 看图</button></span>`;
    }

    function resolveAttachUrl(rawPath) {
        if (!rawPath) return '';
        const p = String(rawPath).trim();
        if (/^https?:\/\//i.test(p)) {
            const normalized = normalizeNgaAssetUrl(p);
            if (location.protocol === 'https:' && /^http:\/\/[^/]*(nga\.cn|178\.com|ngacn\.cc)\//i.test(normalized)) {
                return normalized.replace(/^http:\/\//i, 'https://');
            }
            return normalized;
        }
        if (p.startsWith('//')) return normalizeNgaAssetUrl(location.protocol + p);
        const clean = p.replace(/^\.\//, '').replace(/^\//, '');
        return `${ATTACH_BASE}/${clean}`;
    }

    function formatAlterInfo(alterinfo) {
        if (!alterinfo) return '';
        const editMatch = String(alterinfo).match(/\[E(\d+)/);
        if (editMatch) {
            return `最后编辑于 ${formatRelativeTime(Number(editMatch[1]))}`;
        }
        return '';
    }

    function parseBBCode(rawContent, attachs = null) {
        if (!rawContent && !attachs) return '';
        let txt = String(rawContent || '');
        const referencedUrls = new Set();

        // 1. 将原生换行标识统一为占位符，再对其他原始字符做 HTML 安全转义
        txt = txt.replace(/<br\s*\/?>/gi, '\n');
        txt = decodeEntities(txt);
        txt = escapeHtml(txt);

        // 2. 保护 [code]...[/code] 代码块，防止内部括号被当成标签解析
        const codePlaceholders = [];
        txt = txt.replace(/\[code(?:=[^\]]*)?\]([\s\S]*?)\[\/code\]/gi, (_, codeBody) => {
            const idx = codePlaceholders.length;
            codePlaceholders.push(`<pre class="bb-code"><code>${codeBody.replace(/^\n+|\n+$/g, '')}</code></pre>`);
            return `\x00CODE_${idx}\x00`;
        });

        // 3. 解析官方表情 [s:ac:哭笑] / [s:1]
        txt = txt.replace(/\[s:([^\[\]\n]{1,24})\]/gi, (full, expr) => {
            if (/^\d+$/.test(expr)) {
                const file = SMILES[0][Number(expr)];
                if (file) return `<img class="bb-smile" src="${SMILE_BASE}/${file}" alt="[表情]" loading="lazy">`;
                return full;
            }
            const parts = expr.split(':');
            const group = parts[0] || '0';
            const key = decodeEntities(parts[1] || '');
            const file = SMILES[group]?.[key];
            if (file) {
                return `<img class="bb-smile" src="${SMILE_BASE}/${file}" alt="[${escapeHtml(key)}]" title="${escapeHtml(key)}" loading="lazy">`;
            }
            return full;
        });

        // 4. 解析图片与动图视频 [img]...[/img]（兼容 NGA 的 .gif.mp4 / .mp4 及其 .thumb.jpg / .medium.jpg 缩略图）
        txt = txt.replace(/\[img(?:\s*=[^\]]*)?\]\s*([^\[\]]+?)\s*\[\/img\]/gi, (_, srcRaw) => {
            const decodedSrc = decodeEntities(srcRaw).trim();
            const fullUrl = resolveAttachUrl(decodedSrc);
            if (!fullUrl) return '';
            // 记录已内联展示的附件名，避免底部重复附表
            const baseFile = stripNgaThumbSuffix(fullUrl);
            referencedUrls.add(baseFile);
            if (isVideoMediaUrl(baseFile)) {
                const poster = resolveVideoPoster(fullUrl, baseFile);
                return buildVideoMediaHtml(baseFile, poster, '帖子动图/视频');
            }
            const originalUrl = baseFile;
            const isInternal = isInternalMediaUrl(fullUrl);
            const refPolicy = isInternal ? '' : ' referrerpolicy="no-referrer"';
            return `<img class="bb-img" src="${escapeHtml(fullUrl)}" data-full-src="${escapeHtml(originalUrl)}"${refPolicy} loading="lazy" alt="帖子图片">`;
        });

        // 5. 处理楼层、主题与用户标签 [pid=...]、[tid=...]、[uid=...]
        txt = txt.replace(/\[pid=(\d+)(?:,(\d+),(\d+))?\]([\s\S]*?)\[\/pid\]/gi, (_, pid, tid, pg, label) => {
            const cleanLabel = label.trim() || `楼层 #${pid}`;
            return `<a class="bb-quote-link" href="/read.php?${tid ? `tid=${tid}&` : ''}pid=${pid}" data-jump-pid="${pid}" data-jump-tid="${tid || ''}" data-jump-page="${pg || ''}">⤴ ${cleanLabel}</a>`;
        });
        txt = txt.replace(/\[tid=(\d+)\]([\s\S]*?)\[\/tid\]/gi, (_, tid, label) => {
            return `<a class="bb-link" href="/read.php?tid=${tid}" data-open-tid="${tid}">🔗 ${label || `主题 #${tid}`}</a>`;
        });
        txt = txt.replace(/\[uid(?:\s*=\s*(-?\d+))?\]([\s\S]*?)\[\/uid\]/gi, (_, uidVal, inner) => {
            const rawLabel = decodeEntities(inner).trim();
            const parsed = formatAuthorName(rawLabel);
            const display = escapeHtml(parsed.name || (uidVal ? `UID:${uidVal}` : '用户'));
            const uidNum = Number(uidVal) || 0;
            const dataAttrs = uidNum > 0
                ? ` data-user-uid="${uidNum}" data-user-name="${display}" title="UID ${uidNum}" style="cursor:pointer"`
                : '';
            const remark = uidNum > 0 ? getUserRemark(uidNum) : '';
            const remarkHtml = remark
                ? ` <span class="user-remark-tag" data-user-uid="${uidNum}" data-user-name="${display}">🏷️ ${escapeHtml(remark)}</span>`
                : '';
            return `<span class="bb-uid"${dataAttrs}>@${display}</span>${remarkHtml}`;
        });

        // 6. 处理开头无 [quote] 包裹的 Reply to 头
        txt = txt.replace(/^\[b\]Reply to (<a [^>]+>[\s\S]*?<\/a>) Post by ([\s\S]*?)\[\/b\]\n*/i,
            '<div class="bb-quote">回复 $1 <strong>$2</strong></div>');

        // 7. 递归处理嵌套 [quote]...[/quote] 与 [collapse=...]...[/collapse]
        let guard = 0;
        while (/\[quote\]/i.test(txt) && guard++ < 12) {
            txt = txt.replace(/\[quote\]((?:(?!\[quote\])[\s\S])*?)\[\/quote\]\n?/gi, (_, inner) => {
                return `<blockquote class="bb-quote">${inner.trim()}</blockquote>`;
            });
        }
        guard = 0;
        while (/\[collapse(?:=[^\]]*)?\]/i.test(txt) && guard++ < 12) {
            txt = txt.replace(/\[collapse(?:=([^\]]*))?\]((?:(?!\[collapse)[\s\S])*?)\[\/collapse\]\n?/gi, (_, title, inner) => {
                const summary = (title || '').trim() || '点击展开折叠内容';
                return `<details class="bb-collapse"><summary>${summary}</summary><div class="bb-collapse-body">${inner.trim()}</div></details>`;
            });
        }

        // 8. 表格 [table] [tr] [td]
        txt = txt.replace(/\[table(?:\s*=[^\]]*)?\]([\s\S]*?)\[\/table\]/gi, (_, body) => {
            let tableHtml = body
                .replace(/\n*\[tr(?:\s*=[^\]]*)?\]\n*/gi, '<tr>')
                .replace(/\n*\[\/tr\]\n*/gi, '</tr>')
                .replace(/\[td(?:\s*=?\s*(\d+))?(?:\s*,(\d+))?(?:[^\]]*)?\]/gi, (__, span1, span2) => {
                    if (span1 && span2) return `<td colspan="${span1}" rowspan="${span2}">`;
                    if (span1 && Number(span1) <= 12) return `<td colspan="${span1}">`;
                    if (span1) return `<td style="width:${Math.min(100, Number(span1))}%">`;
                    return '<td>';
                })
                .replace(/\[\/td\]\n*/gi, '</td>');
            return `<div class="bb-table-wrap"><table class="bb-table"><tbody>${tableHtml}</tbody></table></div>`;
        });

        // 9. 列表 [list] [*]
        txt = txt.replace(/\[list(?:\s*=[^\]]*)?\]([\s\S]*?)\[\/list\]/gi, (_, body) => {
            const items = body.split(/\[\*\]/i).map(s => s.trim()).filter(Boolean);
            if (!items.length) return '';
            if (items.length === 1 && !body.includes('[*]')) {
                return `<ul class="bb-list"><li>${items[0]}</li></ul>`;
            }
            return `<ul class="bb-list">${items.map(it => `<li>${it}</li>`).join('')}</ul>`;
        });

        // 10. 常用内联样式标签（循环处理嵌套）
        const colorMap = {
            red: 'var(--title-red)',
            darkred: 'var(--title-red)',
            crimson: 'var(--title-red)',
            blue: 'var(--title-blue)',
            royalblue: 'var(--title-blue)',
            darkblue: 'var(--title-blue)',
            green: 'var(--title-green)',
            limegreen: 'var(--title-green)',
            seagreen: 'var(--title-green)',
            orange: 'var(--title-orange)',
            orangered: 'var(--title-orange)',
            chocolate: 'var(--title-orange)',
            sandybrown: 'var(--title-orange)',
            silver: 'var(--txt-muted)',
            gray: 'var(--txt-muted)',
            grey: 'var(--txt-muted)',
        };
        guard = 0;
        while (guard++ < 8) {
            const prev = txt;
            txt = txt
                .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
                .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
                .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
                .replace(/\[del\]([\s\S]*?)\[\/del\]/gi, '<span class="bb-del">$1</span>')
                .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<span class="bb-del">$1</span>')
                .replace(/\[hl\]([\s\S]*?)\[\/hl\]/gi, '<mark>$1</mark>')
                .replace(/\[sub\]([\s\S]*?)\[\/sub\]/gi, '<sub>$1</sub>')
                .replace(/\[sup\]([\s\S]*?)\[\/sup\]/gi, '<sup>$1</sup>')
                .replace(/\[color=([#a-zA-Z0-9]+)\]([\s\S]*?)\[\/color\]/gi, (_, c, inner) => {
                    const mapped = colorMap[c.toLowerCase()] || (/^#[0-9a-f]{3,6}$/i.test(c) ? c : 'inherit');
                    return `<span style="color:${mapped}">${inner}</span>`;
                })
                .replace(/\[size=(\d+)%?\]([\s\S]*?)\[\/size\]/gi, (_, sz, inner) => {
                    const pct = Math.min(200, Math.max(75, Number(sz) || 100));
                    return `<span style="font-size:${pct}%">${inner}</span>`;
                })
                .replace(/\[align=(left|center|right)\]([\s\S]*?)\[\/align\]/gi, '<div style="text-align:$1">$2</div>')
                .replace(/\[font=[^\]]+\]([\s\S]*?)\[\/font\]/gi, '$1')
                .replace(/\[h\]([\s\S]*?)\[\/h\]/gi, '<h4 style="margin:10px 0 6px">$1</h4>')
                .replace(/\[l\]([\s\S]*?)\[\/l\]/gi, '<div style="float:left;margin-right:12px">$1</div>')
                .replace(/\[r\]([\s\S]*?)\[\/r\]/gi, '<div style="float:right;margin-left:12px">$1</div>');
            if (txt === prev) break;
        }

        // 11. 链接 [url=...]...[/url]、[url]...[/url]、[@用户]、[dice]、音视频标签
        txt = txt.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, hrefRaw, label) => {
            const href = decodeEntities(hrefRaw).trim();
            if (!/^(https?:\/\/|\/)/i.test(href)) return label;
            const tidMatch = href.match(/read\.php\?[^#]*\btid=(\d+)/i);
            const attr = tidMatch ? `data-open-tid="${tidMatch[1]}"` : 'target="_blank" rel="noopener noreferrer"';
            return `<a class="bb-link" href="${escapeHtml(href)}" ${attr}>${label || escapeHtml(href)}</a>`;
        });
        txt = txt.replace(/\[url\]([^\n\[\]]+?)\[\/url\]/gi, (_, hrefRaw) => {
            const href = decodeEntities(hrefRaw).trim();
            if (!/^(https?:\/\/|\/)/i.test(href)) return escapeHtml(href);
            const tidMatch = href.match(/read\.php\?[^#]*\btid=(\d+)/i);
            const attr = tidMatch ? `data-open-tid="${tidMatch[1]}"` : 'target="_blank" rel="noopener noreferrer"';
            return `<a class="bb-link" href="${escapeHtml(href)}" ${attr}>${escapeHtml(href)}</a>`;
        });
        txt = txt.replace(/\[@([^\[\]\n]{1,30})\]/g, '<span class="bb-dice">@$1</span>');
        txt = txt.replace(/\[dice\]([\s\S]*?)\[\/dice\]/gi, '<span class="bb-dice">🎲 $1</span>');
        txt = txt.replace(/\[(flash|video|audio)(?:=[^\]]*)?\]([^\n\[\]]+?)\[\/(flash|video|audio)\]/gi, (_, kind, rawUrl) => {
            const u = resolveAttachUrl(decodeEntities(rawUrl));
            const baseFile = stripNgaThumbSuffix(u);
            if (/^(?:flash|video)$/i.test(kind) && isVideoMediaUrl(baseFile)) {
                referencedUrls.add(baseFile);
                const poster = resolveVideoPoster(u, baseFile);
                return buildVideoMediaHtml(baseFile, poster, `帖子媒体 (${kind})`);
            }
            return `<a class="bb-link" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">▶ 打开媒体链接 (${kind})</a>`;
        });

        // 12. 转换换行并恢复代码块
        txt = txt.replace(/\n/g, '<br>');
        txt = txt.replace(/(?:<br>\s*){3,}/g, '<br><br>');
        txt = txt.replace(/\x00CODE_(\d+)\x00/g, (_, idx) => codePlaceholders[Number(idx)] || '');

        // 13. 附加未在正文中通过 [img] / [video] 引用的图片与动图视频附件
        if (attachs && typeof attachs === 'object') {
            const extraMedia = [];
            for (const att of Object.values(attachs)) {
                if (!att || !att.attachurl) continue;
                const full = resolveAttachUrl(att.attachurl);
                const cleanBase = stripNgaThumbSuffix(full);
                if (referencedUrls.has(cleanBase)) continue;
                referencedUrls.add(cleanBase);
                if (isVideoMediaUrl(cleanBase)) {
                    const poster = att.thumb ? `${getUrlPathPart(cleanBase)}.thumb.jpg` : resolveVideoPoster(full, cleanBase);
                    extraMedia.push(buildVideoMediaHtml(cleanBase, poster, att.name || '附件动图/视频'));
                } else if (att.type === 'img' || IMG_EXT_RE.test(getUrlPathPart(cleanBase))) {
                    const disp = att.thumb ? `${full}.medium.jpg` : full;
                    const refPolicy = isInternalMediaUrl(disp) ? '' : ' referrerpolicy="no-referrer"';
                    extraMedia.push(`<img class="bb-img" src="${escapeHtml(disp)}" data-full-src="${escapeHtml(cleanBase)}"${refPolicy} loading="lazy" alt="${escapeHtml(att.name || '附件图片')}">`);
                }
            }
            if (extraMedia.length) {
                txt += `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px">${extraMedia.join('')}</div>`;
            }
        }

        return txt;
    }
