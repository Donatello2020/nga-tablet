    // =========================================================================
    // 6. NGA 数据接口层（__output=11 UTF-8 JSON + 访客 guestJs 自动握手恢复）
    // =========================================================================
    function extractErrorText(payload) {
        if (!payload) return '';
        if (payload.error) {
            const first = Array.isArray(payload.error) ? payload.error[0] : Object.values(payload.error)[0];
            if (first) return String(first).replace(/^\d+:/, '').trim();
        }
        const msg = payload.data?.__MESSAGE;
        if (msg) {
            const txt = msg[1] || msg['1'] || msg[0] || msg['0'];
            if (txt) return String(txt).replace(/<[^>]+>/g, '').trim();
        }
        return '';
    }

    function tryRecoverGuestCookie(payload) {
        const rawStr = JSON.stringify(payload || '');
        if (!rawStr.includes('guestJs=')) return false;
        const m = rawStr.match(/guestJs=([0-9a-zA-Z_]+)/);
        if (!m) return false;
        const token = m[1];
        const exp = new Date(Date.now() + 3200 * 1000).toUTCString();
        const host = location.hostname;
        document.cookie = `guestJs=${token}; path=/; domain=${host}; expires=${exp}`;
        document.cookie = `guestJs=${token}; path=/; expires=${exp}`;
        document.cookie = `lastpath=0; path=/; domain=${host}; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
        document.cookie = 'lastpath=0; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
        return true;
    }

    function extractCallBodies(src, prefix) {
        const results = [];
        let searchPos = 0;
        while (searchPos < src.length) {
            const idx = src.indexOf(prefix, searchPos);
            if (idx === -1) break;
            const start = idx + prefix.length;
            let depth = 1;
            let inQuote = '';
            let i = start;
            for (; i < src.length && depth > 0; i++) {
                const ch = src[i];
                if (inQuote) {
                    if (ch === '\\' && i + 1 < src.length) {
                        i++;
                        continue;
                    }
                    if (ch === inQuote) inQuote = '';
                } else if (ch === '"' || ch === "'") {
                    inQuote = ch;
                } else if (ch === '(') {
                    depth++;
                } else if (ch === ')') {
                    depth--;
                }
            }
            if (depth === 0) {
                results.push(src.slice(start, i - 1));
            }
            searchPos = i;
        }
        return results;
    }

    function splitTopLevelArgs(callBody) {
        const args = [];
        let cur = '';
        let depth = 0;
        let inQuote = '';
        for (let i = 0; i < callBody.length; i++) {
            const ch = callBody[i];
            if (inQuote) {
                cur += ch;
                if (ch === '\\' && i + 1 < callBody.length) {
                    cur += callBody[++i];
                    continue;
                }
                if (ch === inQuote) inQuote = '';
            } else if (ch === '"' || ch === "'") {
                inQuote = ch;
                cur += ch;
            } else if (ch === '(' || ch === '[' || ch === '{') {
                depth++;
                cur += ch;
            } else if (ch === ')' || ch === ']' || ch === '}') {
                if (depth > 0) depth--;
                cur += ch;
            } else if (ch === ',' && depth === 0) {
                args.push(cur.trim());
                cur = '';
            } else {
                cur += ch;
            }
        }
        if (cur.trim() || callBody.endsWith(',')) args.push(cur.trim());
        return args;
    }

    function unquoteJsLiteral(raw) {
        if (!raw) return '';
        const s = raw.trim();
        if (s === 'null' || s === 'undefined') return '';
        if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
            return s.slice(1, -1).replace(/\\(['"\\])/g, '$1');
        }
        return s;
    }

    // 当 NGA __output=11 接口因访客/反爬流截断（返回 2/3 长度残缺 JSON）时，从原生 HTML 无损解析帖子数据
    function parseReadHtmlToNgaJson(htmlText, fallbackTid = 0, fallbackPage = 1) {
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');

        // 1. 解析用户信息字典 commonui.userInfo.setAll({...})
        let users = {};
        const uStart = htmlText.indexOf('commonui.userInfo.setAll(');
        if (uStart !== -1) {
            const uEnd = htmlText.indexOf('//userinfoend', uStart);
            const uSlice = htmlText.slice(uStart, uEnd !== -1 ? uEnd : uStart + 250000);
            const firstBrace = uSlice.indexOf('{');
            const lastBrace = uSlice.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace > firstBrace) {
                const rawJson = uSlice
                    .slice(firstBrace, lastBrace + 1)
                    .replace(/\t/g, '\\t')
                    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
                users = parseNgaJsonText(rawJson) || {};
            }
        }

        // 2. 解析主题与分页基础信息
        const fidMatch = htmlText.match(/__CURRENT_FID\s*=\s*(?:parseInt\(['"]?)?(-?\d+)/);
        const tidMatch = htmlText.match(/__CURRENT_TID\s*=\s*(?:parseInt\(['"]?)?(\d+)/);
        const pageVarMatch = htmlText.match(/__CURRENT_PAGE\s*=\s*(?:parseInt\(['"]?)?(\d+)/);
        const fid = fidMatch ? Number(fidMatch[1]) : 0;
        const tid = tidMatch ? Number(tidMatch[1]) : (Number(fallbackTid) || 0);
        let actualPage = pageVarMatch ? Number(pageVarMatch[1]) : (Number(fallbackPage) || 1);
        let perPage = 20;
        let totalPages = 1;
        let replies = 0;
        let opAuthorId = 0;
        let customLevelRaw = '';

        const setDefBodies = extractCallBodies(htmlText, 'commonui.postArg.setDefault(');
        if (setDefBodies.length) {
            const defArgs = splitTopLevelArgs(setDefBodies[0]);
            if (defArgs.length >= 4) opAuthorId = Number(unquoteJsLiteral(defArgs[3])) || 0;
            if (defArgs.length >= 10) customLevelRaw = unquoteJsLiteral(defArgs[9]);
            if (defArgs.length >= 12) replies = Number(unquoteJsLiteral(defArgs[11])) || 0;
        }
        if (!customLevelRaw) {
            const clMatch = htmlText.match(/__CUSTOM_LEVEL\s*=\s*(\[[\s\S]*?\])\s*(?:;|\/\/|\n)/);
            if (clMatch) customLevelRaw = clMatch[1];
        }

        const pageObjMatch = htmlText.match(/__PAGE\s*=\s*\{[^}]*1\s*:\s*(\d+)\s*,\s*2\s*:\s*(\d+)\s*,\s*3\s*:\s*(\d+)/);
        if (pageObjMatch) {
            totalPages = Math.max(1, Number(pageObjMatch[1]) || 1);
            actualPage = Number(pageObjMatch[2]) || actualPage;
            perPage = Number(pageObjMatch[3]) || 20;
        }

        const topicName = (doc.getElementById('currentTopicName')?.textContent || '').trim();
        const forumName = (doc.getElementById('currentForumName')?.textContent || '').trim();

        // 3. 解析各楼层与贴条的 commonui.postArg.proc(...) 元数据
        const procMap = new Map();
        for (const callBody of extractCallBodies(htmlText, 'commonui.postArg.proc(')) {
            const args = splitTopLevelArgs(callBody);
            if (args.length < 16) continue;
            const key = unquoteJsLiteral(args[0]);
            const pid = Number(unquoteJsLiteral(args[10])) || 0;
            const type = Number(unquoteJsLiteral(args[11])) || 0;
            const rawAid = unquoteJsLiteral(args[13]);
            const authorid = /^-?\d+$/.test(rawAid) ? Number(rawAid) : rawAid;
            const postdatetimestamp = Number(unquoteJsLiteral(args[14])) || 0;
            const scoreParts = (unquoteJsLiteral(args[15]) || '0,0,0').split(',');
            const from_client = args.length >= 20 ? unquoteJsLiteral(args[19]) : '';
            procMap.set(String(key), {
                pid,
                type,
                authorid,
                postdatetimestamp,
                recommend: Number(scoreParts[0]) || 0,
                score: Number(scoreParts[1]) || 0,
                score_2: Number(scoreParts[2]) || 0,
                from_client,
            });
        }

        // 4. 解析楼层附件 ubbcode.attach.load(...)
        const attachMap = new Map();
        const attRegex = /ubbcode\.attach\.load\(\s*['"]postattach(\d+)['"]\s*,\s*['"]postcontent\d+['"]\s*,\s*(\[[\s\S]*?\])\s*,/g;
        let am;
        while ((am = attRegex.exec(htmlText)) !== null) {
            const louKey = am[1];
            const rawArr = am[2];
            const items = [];
            const objRe = /\{([^{}]+)\}/g;
            let om;
            while ((om = objRe.exec(rawArr)) !== null) {
                const propStr = om[1];
                const getProp = k => {
                    const m = propStr.match(new RegExp(`${k}\\s*:\\s*['"]([^'"]*)['"]`));
                    return m ? m[1] : '';
                };
                const url = getProp('url') || getProp('attachurl');
                if (url) {
                    items.push({
                        attachurl: url,
                        name: getProp('name'),
                        type: getProp('type') || 'img',
                        thumb: getProp('thumb'),
                        dscp: getProp('dscp'),
                        size: Number(getProp('size')) || 0,
                        url_utf8_org_name: getProp('url_utf8_org_name'),
                    });
                }
            }
            if (items.length) attachMap.set(louKey, items);
        }

        // 5. 解析编辑记录 commonui.loadAlertInfo(...)
        const alertMap = new Map();
        const alertRegex = /commonui\.loadAlertInfo\(\s*['"]([^'"]*)['"]\s*,\s*['"]alertc(\d+)['"]\s*\)/g;
        let alm;
        while ((alm = alertRegex.exec(htmlText)) !== null) {
            alertMap.set(alm[2], alm[1]);
        }

        // 6. 遍历所有楼层 DOM 节点组装 __R
        const rows = doc.querySelectorAll('tr.postrow[id^="post1strow"]');
        const postList = [];
        rows.forEach(tr => {
            const louMatch = (tr.id || '').match(/^post1strow(\d+)$/);
            if (!louMatch) return;
            const louStr = louMatch[1];
            const lou = Number(louStr);
            const proc = procMap.get(louStr) || {};
            const subjEl = doc.getElementById(`postsubject${louStr}`);
            const contEl = doc.getElementById(`postcontent${louStr}`);
            const dateEl = doc.getElementById(`postdate${louStr}`);
            const authorLink = doc.getElementById(`postauthor${louStr}`);
            let fallbackUid = proc.authorid ?? 0;
            if (!fallbackUid && authorLink) {
                const um = (authorLink.getAttribute('href') || '').match(/uid=(-?\d+)/);
                if (um) fallbackUid = Number(um[1]);
            }
            if (lou === 0 && !opAuthorId && fallbackUid) opAuthorId = fallbackUid;

            // 提取楼层内评论/贴条（排除热点回复 hightlight_for_0）
            const comments = [];
            const commentWrap = tr.querySelector('[id^="comment_for_"]');
            if (commentWrap) {
                commentWrap.querySelectorAll('[id^="postcomment_"]').forEach(cEl => {
                    const suffix = cEl.id.replace(/^postcomment/, '');
                    const cpidNum = Number(suffix.replace(/^_+/, '')) || 0;
                    const cProc = procMap.get(suffix) || procMap.get(`_${cpidNum}`) || {};
                    const cInfo = doc.getElementById(`commentInfo${suffix}`);
                    const cAuthorEl = doc.getElementById(`commentauthor${suffix}`);
                    let cContent = cEl.innerHTML || '';
                    cContent = cContent.replace(/^\[b\]Reply to \[pid=[^\]]*\][\s\S]*?\[\/b\](?:<br\s*\/?>|\s)+/i, '');
                    comments.push({
                        pid: cpidNum || cProc.pid || 0,
                        authorid: cProc.authorid || 0,
                        author: cAuthorEl ? cAuthorEl.textContent.trim() : '',
                        postdate: cInfo ? cInfo.textContent.trim() : '',
                        content: cContent,
                    });
                });
            }

            postList.push({
                pid: proc.pid || 0,
                lou,
                tid,
                fid,
                authorid: fallbackUid,
                author: authorLink ? authorLink.textContent.trim() : '',
                type: proc.type || 0,
                score: proc.score || 0,
                score_2: proc.score_2 || 0,
                recommend: proc.recommend || 0,
                postdate: dateEl ? dateEl.textContent.trim() : '',
                postdatetimestamp: proc.postdatetimestamp || 0,
                from_client: proc.from_client || '',
                subject: subjEl ? subjEl.textContent.trim() : '',
                content: contEl ? contEl.innerHTML : '',
                alterinfo: alertMap.get(louStr) || '',
                attachs: attachMap.get(louStr) || null,
                comment: comments.length ? comments : null,
            });
        });

        const totalRows = Math.max(replies + 1, (totalPages - 1) * perPage + postList.length, postList.length);
        return {
            data: {
                __T: {
                    tid,
                    fid,
                    subject: topicName || postList[0]?.subject || '(无标题)',
                    authorid: opAuthorId || postList[0]?.authorid || 0,
                    replies: Math.max(replies, totalRows - 1),
                },
                __F: {
                    fid,
                    name: forumName,
                    custom_level: customLevelRaw || undefined,
                },
                __U: users,
                __R: postList,
                __PAGE: actualPage,
                __R__ROWS_PAGE: perPage,
                __ROWS: totalRows,
            },
        };
    }

    // 当 /thread.php JSON 接口被截断时，从原生 HTML 解析主题列表
    function parseThreadHtmlToNgaJson(htmlText, fallbackFid = 0, fallbackPage = 1) {
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');
        const fidMatch = htmlText.match(/__CURRENT_FID\s*=\s*(?:parseInt\(['"]?)?(-?\d+)/);
        const fid = fidMatch ? Number(fidMatch[1]) : (Number(fallbackFid) || 0);
        const forumName = (doc.getElementById('currentForumName')?.textContent || '').trim();
        let actualPage = Number(fallbackPage) || 1;
        let totalPages = 1;
        let perPage = 35;
        const pageObjMatch = htmlText.match(/__PAGE\s*=\s*\{[^}]*1\s*:\s*(\d+)\s*,\s*2\s*:\s*(\d+)\s*,\s*3\s*:\s*(\d+)/);
        if (pageObjMatch) {
            totalPages = Math.max(1, Number(pageObjMatch[1]) || 1);
            actualPage = Number(pageObjMatch[2]) || actualPage;
            perPage = Number(pageObjMatch[3]) || 35;
        }

        const argMap = new Map();
        for (const callBody of extractCallBodies(htmlText, 'commonui.topicArg.add(')) {
            const args = splitTopLevelArgs(callBody);
            if (args.length < 16) continue;
            const ttId = unquoteJsLiteral(args[1]);
            argMap.set(ttId, {
                fid: Number(unquoteJsLiteral(args[7])) || fid,
                tid: Number(unquoteJsLiteral(args[8])) || 0,
                quote_from: Number(unquoteJsLiteral(args[11])) || 0,
                postdate: Number(unquoteJsLiteral(args[12])) || 0,
                lastpost: Number(unquoteJsLiteral(args[13])) || 0,
                replies: Number(unquoteJsLiteral(args[14])) || 0,
                type: Number(unquoteJsLiteral(args[15])) || 0,
                topic_misc: args.length >= 17 ? unquoteJsLiteral(args[16]) : '',
            });
        }

        const threads = [];
        doc.querySelectorAll('tr.topicrow').forEach(tr => {
            const topicLink = tr.querySelector('a.topic[id^="t_tt"]');
            if (!topicLink) return;
            const ttId = topicLink.id;
            const meta = argMap.get(ttId) || {};
            const tidMatchHref = (topicLink.getAttribute('href') || '').match(/tid=(\d+)/);
            const tid = meta.tid || (tidMatchHref ? Number(tidMatchHref[1]) : 0);
            if (!tid) return;
            const authorEl = tr.querySelector('a.author');
            const uidMatch = (authorEl?.getAttribute('href') || '').match(/uid=(-?\d+)/);
            const repliesEl = tr.querySelector('a.replies');
            threads.push({
                tid,
                fid: meta.fid || fid,
                quote_from: meta.quote_from || 0,
                subject: topicLink.textContent.trim() || '(无标题)',
                author: authorEl ? authorEl.textContent.trim() : '',
                authorid: uidMatch ? Number(uidMatch[1]) : 0,
                postdate: meta.postdate || Number(tr.querySelector('.postdate')?.textContent) || 0,
                lastpost: meta.lastpost || meta.postdate || 0,
                replies: meta.replies || Number(repliesEl?.textContent) || 0,
                type: meta.type || 0,
                topic_misc: meta.topic_misc || '',
            });
        });

        const totalRows = Math.max((totalPages - 1) * perPage + threads.length, threads.length);
        return {
            data: {
                __F: { fid, name: forumName },
                __T: threads,
                __PAGE: actualPage,
                __T__ROWS_PAGE: perPage,
                __ROWS: totalRows,
            },
        };
    }

    async function fetchHtmlFallbackJson(url, fetchOpts, retried = false) {
        const htmlUrl = new URL(url.href);
        htmlUrl.searchParams.delete('__output');
        const res = await fetch(htmlUrl.href, {
            method: 'GET',
            credentials: fetchOpts.credentials || 'same-origin',
        });
        const buf = await res.arrayBuffer();
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        const htmlText = ctype.includes('utf-8')
            ? new TextDecoder('utf-8').decode(buf)
            : new TextDecoder('gb18030').decode(buf);

        if (!retried && !htmlText.includes('<!--postliststart-->') && !htmlText.includes('<!--topicliststart-->') && tryRecoverGuestCookie({ raw: htmlText })) {
            await new Promise(r => setTimeout(r, 380));
            return fetchHtmlFallbackJson(url, fetchOpts, true);
        }

        if (htmlUrl.pathname.endsWith('/read.php')) {
            const parsed = parseReadHtmlToNgaJson(
                htmlText,
                htmlUrl.searchParams.get('tid'),
                htmlUrl.searchParams.get('page')
            );
            if (parsed.data.__R.length > 0) return parsed;
        } else if (htmlUrl.pathname.endsWith('/thread.php')) {
            const parsed = parseThreadHtmlToNgaJson(
                htmlText,
                htmlUrl.searchParams.get('fid'),
                htmlUrl.searchParams.get('page')
            );
            if (parsed.data.__T.length > 0) return parsed;
        }
        return null;
    }
