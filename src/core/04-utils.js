    // =========================================================================
    // 4. 通用工具函数
    // =========================================================================
    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function decodeEntities(str) {
        if (!str) return '';
        return String(str)
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
            .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)));
    }

    function formatRelativeTime(tsOrStr) {
        if (!tsOrStr) return '';
        const ts = typeof tsOrStr === 'number'
            ? tsOrStr * 1000
            : /^\d+$/.test(String(tsOrStr))
                ? Number(tsOrStr) * 1000
                : Date.parse(String(tsOrStr).replace(/-/g, '/'));
        if (!Number.isFinite(ts)) return String(tsOrStr);
        const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) return '刚刚';
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
        const d = new Date(ts);
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        if (diffSec < 172800 && d.getDate() !== now.getDate()) {
            return `昨天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        }
        if (d.getFullYear() === now.getFullYear()) {
            return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        }
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function boardKeyOf(fid, stid = 0) {
        const s = Number(stid) || 0;
        const f = Number(fid) || 0;
        return s ? `stid:${s}` : `fid:${f}`;
    }

    function boardMonogram(name) {
        const clean = String(name || '版').replace(/^\[.*?\]|\s+/g, '');
        return clean.slice(0, 2) || '版面';
    }

    function parseClientDevice(fromClient) {
        if (!fromClient) return '';
        const s = String(fromClient).trim();
        if (s.startsWith('7 ') || /ios|iphone|ipad/i.test(s)) return 'iOS';
        if (s.startsWith('8 ') || /android/i.test(s)) return 'Android';
        if (s.startsWith('100 ') || s.startsWith('101 ')) return '移动端';
        return '';
    }

    function readCookie(name) {
        const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
        return match ? match[1] : '';
    }

    // 解析主题标题前缀分类标签与 NGA topic_misc 标题颜色加粗位
    function parseSubjectParts(rawSubject, topicMisc) {
        const decoded = decodeEntities(rawSubject || '(无标题)');
        const tags = [];
        let rest = decoded.trim();
        while (true) {
            const m = rest.match(/^\[([^\[\]]{1,12})\]\s*/);
            if (!m) break;
            tags.push(m[1]);
            rest = rest.slice(m[0].length);
        }
        let color = '';
        let bold = false;
        if (topicMisc && typeof topicMisc === 'string') {
            try {
                const bin = atob(topicMisc);
                for (let i = 0; i < bin.length; i++) {
                    if (bin.charCodeAt(i) === 1 && i + 4 < bin.length) {
                        const bits = bin.charCodeAt(i + 1)
                            | (bin.charCodeAt(i + 2) << 8)
                            | (bin.charCodeAt(i + 3) << 16)
                            | (bin.charCodeAt(i + 4) << 24);
                        if (bits & 1) color = 'red';
                        else if (bits & 2) color = 'blue';
                        else if (bits & 4) color = 'green';
                        else if (bits & 8) color = 'orange';
                        else if (bits & 16) color = 'silver';
                        if (bits & 32) bold = true;
                        break;
                    }
                }
            } catch { /* ignore */ }
        }
        return { tags, title: rest || decoded, color, bold };
    }

    // 预设字体族与按需 WebFont 兜底
    const FONT_PRESETS = {
        'source-han-sans': {
            label: '思源黑体 (默认)',
            stack: w => (w >= 700
                ? '"Source Han Sans SC Bold", "Source Han Sans CN Bold", "Source Han Sans Bold", "思源黑体 Bold", "思源黑体 CN Bold", '
                : '') + '"Source Han Sans SC", "Source Han Sans CN", "Source Han Sans", "思源黑体 CN", "思源黑体", "Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
            webfont: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@300;400;500;600;700;900&display=swap',
        },
        'source-han-serif': {
            label: '思源宋体 (衬线阅读)',
            stack: () => '"Source Han Serif SC", "Source Han Serif CN", "Source Han Serif", "思源宋体 CN", "思源宋体", "Noto Serif SC", "Noto Serif CJK SC", "Songti SC", "SimSun", serif',
            webfont: 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@300;400;500;600;700;900&display=swap',
        },
        'lxgw-wenkai': {
            label: '霞鹜文楷 (手写书卷)',
            stack: () => '"LXGW WenKai Screen", "LXGW WenKai", "霞鹜文楷", "LXGW WenKai GB", "STKaiti", "KaiTi", serif',
            webfont: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css',
        },
        'yahei': {
            label: '微软雅黑 / 苹方',
            stack: () => '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Microsoft YaHei UI", sans-serif',
        },
        'system': {
            label: '系统默认 UI',
            stack: () => '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
        },
        'dengxian': {
            label: '等线 (现代细黑)',
            stack: () => '"DengXian", "等线", "PingFang SC", "Microsoft YaHei", sans-serif',
        },
        'misans': {
            label: 'MiSans / 鸿蒙黑体',
            stack: () => '"MiSans", "HarmonyOS Sans SC", "HarmonyOS Sans", "OPPO Sans", "Vivo Sans", "Noto Sans SC", "Microsoft YaHei", sans-serif',
        },
        'kaiti': {
            label: '楷体 / 华文楷体',
            stack: () => '"STKaiti", "KaiTi", "楷体", "Kaiti SC", serif',
        },
        'simsun': {
            label: '宋体 / 新宋体',
            stack: () => '"Songti SC", "NSimSun", "SimSun", "宋体", serif',
        },
        'custom': {
            label: '自定义本机字体…',
            stack: (_, customName) => {
                const safe = String(customName || '').replace(/["\\<>]/g, '').trim();
                return safe
                    ? `"${safe}", "Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`
                    : '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
            },
        },
    };

    function ensureWebFontLoaded(presetKey) {
        const url = FONT_PRESETS[presetKey]?.webfont;
        if (!url) return;
        const id = `nga-tablet-wf-${presetKey}`;
        if (document.getElementById(id)) return;
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = url;
        (document.head || document.documentElement).appendChild(link);
    }
