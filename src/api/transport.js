    function stripNgaScriptEnvelope(rawText) {
        if (!rawText) return '';
        let s = String(rawText).replace(/^\uFEFF/, '').trim();
        const storeMatch = s.match(/window\.script_muti_get_var_store\s*=\s*([\s\S]*?)(?:<\/script>|$)/i);
        if (storeMatch) {
            s = storeMatch[1].trim();
        } else {
            s = s.replace(/^<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '').trim();
        }
        s = s.replace(/\/\*\$js\$\*\//g, '').trim();
        const errFillIdx = s.indexOf('/*error fill content');
        if (errFillIdx > 0) {
            s = s.slice(0, errFillIdx).trim();
        }
        while (s.endsWith(';')) {
            s = s.slice(0, -1).trim();
        }
        return s;
    }

    // 修复 NGA 接口返回的非标准 JSON（如 noti 接口未加引号的数字键 {0:2,1:39001}、未转义控制字符、+123 / 0123 值与尾随逗号）
    function repairNgaRelaxedJson(src) {
        let out = '';
        let inString = false;
        const len = src.length;
        for (let i = 0; i < len; i++) {
            const ch = src[i];
            const code = src.charCodeAt(i);
            if (inString) {
                if (ch === '\\') {
                    const next = src[i + 1];
                    if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 2, i + 4))) {
                        out += '\\u00' + src.slice(i + 2, i + 4);
                        i += 3;
                        continue;
                    }
                    if (next === "'") {
                        out += "'";
                        i += 1;
                        continue;
                    }
                    if (next === '"' || next === '\\' || next === '/' || next === 'b' || next === 'f' || next === 'n' || next === 'r' || next === 't' || next === 'u') {
                        out += '\\' + next;
                        i += 1;
                        continue;
                    }
                    out += '\\\\';
                    continue;
                }
                if (ch === inString) {
                    out += '"';
                    inString = false;
                    continue;
                }
                if (inString === "'" && ch === '"') {
                    out += '\\"';
                    continue;
                }
                if (code < 0x20) {
                    if (ch === '\t') out += '\\t';
                    else if (ch === '\n') out += '\\n';
                    else if (ch === '\r') out += '\\r';
                    continue;
                }
                out += ch;
                continue;
            }
            if (code < 0x20 && ch !== '\n' && ch !== '\r' && ch !== '\t') continue;
            if (ch === '"' || ch === "'") {
                inString = ch;
                out += '"';
                continue;
            }
            if (ch === ',') {
                let k = i + 1;
                while (k < len && src.charCodeAt(k) <= 0x20) k++;
                if (src[k] === '}' || src[k] === ']') continue;
            }
            if (ch === '{' || ch === ',') {
                out += ch;
                let j = i + 1;
                while (j < len && src.charCodeAt(j) <= 0x20) j++;
                let k = j;
                if (src[k] === '-') k++;
                if (k < len && src.charCodeAt(k) >= 48 && src.charCodeAt(k) <= 57) {
                    while (k < len && src.charCodeAt(k) >= 48 && src.charCodeAt(k) <= 57) k++;
                } else if (k < len && ((src.charCodeAt(k) >= 65 && src.charCodeAt(k) <= 90) || (src.charCodeAt(k) >= 97 && src.charCodeAt(k) <= 122) || src[k] === '_' || src[k] === '$')) {
                    k++;
                    while (k < len && ((src.charCodeAt(k) >= 48 && src.charCodeAt(k) <= 57) || (src.charCodeAt(k) >= 65 && src.charCodeAt(k) <= 90) || (src.charCodeAt(k) >= 97 && src.charCodeAt(k) <= 122) || src[k] === '_' || src[k] === '$')) k++;
                } else {
                    k = j;
                }
                if (k > j) {
                    const keyToken = src.slice(j, k);
                    while (k < len && src.charCodeAt(k) <= 0x20) k++;
                    if (src[k] === ':') {
                        out += '"' + keyToken + '":';
                        i = k;
                        continue;
                    }
                }
                continue;
            }
            if (ch === ':') {
                out += ':';
                let j = i + 1;
                while (j < len && src.charCodeAt(j) <= 0x20) j++;
                if (src[j] === '+' || (src[j] === '0' && j + 1 < len && src.charCodeAt(j + 1) >= 48 && src.charCodeAt(j + 1) <= 57)) {
                    let k = j + 1;
                    while (k < len && src.charCodeAt(k) >= 48 && src.charCodeAt(k) <= 57) k++;
                    if (k > j + 1) {
                        let m = k;
                        while (m < len && src.charCodeAt(m) <= 0x20) m++;
                        if (src[m] === ',' || src[m] === '}' || src[m] === ']') {
                            out += '"' + src.slice(j, k) + '"';
                            i = k - 1;
                            continue;
                        }
                    }
                }
                continue;
            }
            out += ch;
        }
        return out;
    }

    function parseNgaJsonText(rawText) {
        const sanitized = stripNgaScriptEnvelope(rawText);
        if (!sanitized) return null;
        try {
            return JSON.parse(sanitized);
        } catch {
            const repaired = repairNgaRelaxedJson(sanitized);
            return JSON.parse(repaired);
        }
    }

    function decodeNgaBuffer(buf, ctype = '') {
        const lower = (ctype || '').toLowerCase();
        if (lower.includes('gbk') || lower.includes('gb2312') || lower.includes('gb18030')) {
            return new TextDecoder('gb18030').decode(buf);
        }
        try {
            const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buf);
            if (/charset\s*=\s*(?:gbk|gb2312|gb18030)/i.test(utf8.slice(0, 400))) {
                return new TextDecoder('gb18030').decode(buf);
            }
            return utf8;
        } catch {
            return new TextDecoder('gb18030').decode(buf);
        }
    }

    async function ngaRequest(pathAndQuery, options = {}, retried = false) {
        const url = new URL(pathAndQuery, location.origin);
        if (!url.searchParams.has('__output') && !options.skipDefaultOutput) {
            url.searchParams.set('__output', '11');
        }
        const fetchOpts = {
            method: options.method || 'GET',
            credentials: 'same-origin',
            headers: { ...(options.headers || {}) },
        };
        if (options.body) {
            fetchOpts.body = options.body;
            if (!fetchOpts.headers['Content-Type']) {
                fetchOpts.headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
            }
        }
        const res = await fetch(url.href, fetchOpts);
        const buf = await res.arrayBuffer();
        const ctype = res.headers.get('content-type') || '';
        const text = decodeNgaBuffer(buf, ctype);

        let json = null;
        try {
            json = parseNgaJsonText(text);
            if (!json) throw new Error('Empty payload');
        } catch {
            // 若 /read.php（如带 to=1 发生服务端 302 跳转直接返回 HTML）或因 NGA 接口输出截断导致 JSON 残缺，自动解析或拉取原生 HTML
            if (url.pathname.endsWith('/read.php') || url.pathname.endsWith('/thread.php')) {
                try {
                    if (url.pathname.endsWith('/read.php') && text.includes('<!--postliststart-->')) {
                        const directParsed = parseReadHtmlToNgaJson(text);
                        if (directParsed) return directParsed;
                    }
                    if (url.pathname.endsWith('/thread.php') && text.includes('<!--topicliststart-->')) {
                        const directParsed = parseThreadHtmlToNgaJson(text);
                        if (directParsed) return directParsed;
                    }
                    const fallbackJson = await fetchHtmlFallbackJson(url, fetchOpts);
                    if (fallbackJson) return fallbackJson;
                } catch { /* ignore and throw below */ }
            }
            throw new Error(`接口返回格式无法解析 (HTTP ${res.status})`);
        }

        if (!retried && (json?.error || json?.data?.__MESSAGE) && tryRecoverGuestCookie(json)) {
            await new Promise(r => setTimeout(r, 380));
            url.searchParams.set('rand', String(Math.floor(Math.random() * 900 + 100)));
            return ngaRequest(url.pathname + url.search, options, true);
        }

        const errText = extractErrorText(json);
        if (errText && !json?.data?.__T && !json?.data?.__R && !(Array.isArray(json?.data) && json.data.length)) {
            const err = new Error(errText);
            err.ngaPayload = json;
            throw err;
        }
        return json;
    }

    function toArray(collection) {
        if (!collection) return [];
        if (Array.isArray(collection)) return collection.filter(Boolean);
        if (typeof collection === 'object') {
            return Object.keys(collection)
                .filter(k => /^\d+$/.test(k))
                .sort((a, b) => Number(a) - Number(b))
                .map(k => collection[k])
                .filter(Boolean);
        }
        return [];
    }

    let cachedDefaultFavFolder = null;
    const nativeCapturedNotis = [];

    function installNativeNotificationHook() {
        try {
            const notiObj = window.commonui?.notification;
            if (!notiObj || notiObj.__ngaTabletHooked) return;
            notiObj.__ngaTabletHooked = true;
            if (typeof notiObj._add === 'function') {
                const origAdd = notiObj._add;
                notiObj._add = function (k, x, tab) {
                    try {
                        if (x && typeof x === 'object') {
                            nativeCapturedNotis.push({ cat: String(k ?? '0'), item: x });
                        }
                    } catch { /* ignore */ }
                    return origAdd.apply(this, arguments);
                };
            }
            if (typeof notiObj.addMsg === 'function') {
                const origAddMsg = notiObj.addMsg;
                notiObj.addMsg = function (k, x) {
                    try {
                        if (x && typeof x === 'object') {
                            nativeCapturedNotis.push({ cat: String(k ?? '0'), item: x });
                        }
                    } catch { /* ignore */ }
                    return origAddMsg.apply(this, arguments);
                };
            }
        } catch { /* ignore */ }
    }

    const userProfileCache = new Map();

    function formatRegDatePair(regdateSec) {
        const ts = Number(regdateSec) || 0;
        if (ts <= 0) return { short: '—', full: '—' };
        const d = new Date(ts * 1000);
        if (Number.isNaN(d.getTime())) return { short: '—', full: '—' };
        const yyyy = String(d.getFullYear());
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return {
            short: `${yyyy.slice(-2)}-${mm}-${dd}`,
            full: `${yyyy}-${mm}-${dd} ${hh}:${mi}`,
        };
    }

    function parseCustomLevels(rawCustomLevel) {
        if (!rawCustomLevel) return null;
        if (Array.isArray(rawCustomLevel)) return rawCustomLevel;
        if (typeof rawCustomLevel === 'string') {
            const parsed = parseNgaJsonText(rawCustomLevel);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
        return null;
    }

    function buildUserStatsFromNgaU(uidInput, uObj = {}, usersDict = {}, fInfo = {}, fallbackName = '') {
        const uidNum = Number(uObj.uid ?? uidInput) || 0;
        const rawUname = uObj.nickname || uObj.username || fallbackName || (uidNum > 0 ? `UID:${uidNum}` : '匿名用户');
        const authorParsed = formatAuthorName(rawUname);
        const groups = usersDict?.__GROUPS || {};
        const reputations = usersDict?.__REPUTATIONS || usersDict?.__REPUTATION || {};
        const customLevels = parseCustomLevels(fInfo?.custom_level);

        const grpEntry = groups[String(uObj.memberid)] || groups[String(uObj.groupid)];
        let groupTitle = '';
        if (Array.isArray(grpEntry) && grpEntry[0]) {
            groupTitle = decodeEntities(String(grpEntry[0]));
        } else if (grpEntry && typeof grpEntry === 'object' && (grpEntry[0] || grpEntry['0'])) {
            groupTitle = decodeEntities(String(grpEntry[0] || grpEntry['0']));
        } else if (uObj.group) {
            groupTitle = decodeEntities(String(uObj.group));
        }
        if (groupTitle.length > 3 && groupTitle.startsWith('警')) {
            groupTitle = groupTitle.replace('等级', '');
        }
        if (!groupTitle) groupTitle = '学徒';

        const rawRvrc = uObj.rvrc !== undefined
            ? Number(uObj.rvrc)
            : (uObj.fame !== undefined ? Number(uObj.fame) : 0);
        const rvrcValue = Number.isFinite(rawRvrc) ? Math.floor(rawRvrc / 10) : 0;
        const rvrcText = `${rvrcValue}(${groupTitle})`;

        let cRv = 0;
        let repName = '';
        let hasRep = false;
        if (reputations && typeof reputations === 'object') {
            for (const rMap of Object.values(reputations)) {
                if (rMap && typeof rMap === 'object') {
                    hasRep = true;
                    repName = decodeEntities(String(rMap[0] ?? rMap['0'] ?? ''));
                    const val = rMap[String(uidNum)];
                    if (val !== undefined && val !== null) {
                        cRv = Number(val) || 0;
                    }
                    break;
                }
            }
        }
        if (!hasRep && typeof uObj.reputation === 'string' && uObj.reputation.includes('_')) {
            const firstPair = uObj.reputation.split(',')[0] || '';
            const parts = firstPair.split('_');
            if (parts.length >= 2 && /^-?\d+$/.test(parts[1])) {
                cRv = Number(parts[1]) || 0;
                hasRep = true;
            }
        }
        if (cRv > 21000) cRv = 21000;
        if (cRv < -21000) cRv = -21000;

        let levelName = groupTitle;
        let repLevel = Math.floor((cRv | 0) / 1000);
        if (Array.isArray(customLevels) && customLevels.length > 0) {
            let offset = 0;
            for (let i = 0; i < customLevels.length; i++) {
                const rThreshold = Number(customLevels[i]?.r) || 0;
                if (rThreshold >= 0) {
                    offset = rThreshold === 0 ? i : Math.max(0, i - 1);
                    break;
                }
            }
            let idx = 0;
            for (let i = 0; i < customLevels.length; i++) {
                if (cRv >= (Number(customLevels[i]?.r) || 0)) {
                    idx = i;
                } else {
                    break;
                }
            }
            if (customLevels[idx]?.n) {
                levelName = decodeEntities(String(customLevels[idx].n));
            }
            repLevel = idx - offset;
        }
        const repText = `${cRv}(lv${repLevel})`;

        const absK = Math.abs(cRv / 1000);
        let repBarDots = Math.floor(absK);
        let repBarPct = 0;
        if (cRv !== 0) {
            if (absK === repBarDots && repBarDots > 0) {
                repBarDots -= 1;
                repBarPct = 100;
            } else {
                repBarPct = Math.max(5, Math.min(100, Math.round((absK - repBarDots) * 100)));
            }
        } else {
            repBarPct = 4;
        }

        const regPair = formatRegDatePair(uObj.regdate);
        const postnum = Number(uObj.postnum ?? uObj.posts ?? 0) || 0;
        const ipLoc = uObj.ipLoc ? decodeEntities(String(uObj.ipLoc)) : '';

        return {
            uid: uidNum,
            username: authorParsed.name,
            isAnony: authorParsed.isAnony,
            avatar: authorParsed.isAnony ? '' : resolveAvatarUrl(uObj.avatar, uidNum),
            levelName,
            repValue: cRv,
            repLevel,
            repText,
            repName,
            repBarPct,
            repBarDots,
            repIsNeg: cRv < 0,
            regDateShort: regPair.short,
            regDateFull: regPair.full,
            rvrcValue,
            groupTitle,
            rvrcText,
            postnum,
            ipLoc,
        };
    }
