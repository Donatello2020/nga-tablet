    if (window.self !== window.top) return;

    const APP_VERSION = '1.0.14';
    const STORAGE_PREFIX = 'nga-tablet:v1:';
    const NATIVE_PARAM = 'nga_native';
    const ATTACH_BASE = 'https://img.nga.cn/attachments';
    const SMILE_BASE = 'https://img4.nga.cn/ngabbs/post/smile';
    const AVATAR_BASE = 'https://img.nga.cn/avatars/2002';

    // =========================================================================
    // 1. 页面分流判断：原版模式放行 vs 平板模式接管
    // =========================================================================
    function isNativeBypassUrl(urlObj = new URL(location.href)) {
        if (urlObj.searchParams.get(NATIVE_PARAM) === '1') return true;
        const p = urlObj.pathname.toLowerCase();
        // 发帖页、账号底层页、管理页默认保持原版渲染，避免破坏复杂表单
        if (p === '/post.php' || p === '/nuke.php' || p.startsWith('/nuke/') || p.startsWith('/misc/')) return true;
        return false;
    }

    function buildCleanTabletUrl(urlObj = new URL(location.href)) {
        const next = new URL(urlObj.href);
        const p = next.pathname.toLowerCase();
        if (p === '/nuke.php' || p.startsWith('/nuke/') || p === '/post.php') {
            return '/';
        }
        next.searchParams.delete(NATIVE_PARAM);
        return next.pathname + next.search + next.hash;
    }

    function buildNativeUrl(pathOrHref = location.href) {
        const next = new URL(pathOrHref, location.origin);
        const p = next.pathname.toLowerCase();
        // 原生自带放行的底层页面（尤其是 nuke.php?__lib=login&__act=account&login 这类无值 flag 参数）
        // 严禁用 URLSearchParams 重序列化，否则 &login 会变成 &login= 导致 NGA account_copy.html 白屏
        if (p === '/post.php' || p === '/nuke.php' || p.startsWith('/nuke/') || p.startsWith('/misc/')) {
            return next.pathname + next.search + next.hash;
        }
        if (next.searchParams.get(NATIVE_PARAM) === '1') {
            return next.pathname + next.search + next.hash;
        }
        const sep = next.search ? '&' : '?';
        return `${next.pathname}${next.search}${sep}${NATIVE_PARAM}=1${next.hash}`;
    }

    // 在原版页面左下角挂载一个轻巧的“返回平板模式”入口
    function mountNativeReturnButton() {
        const inject = () => {
            if (!document.body || document.getElementById('nga-tablet-return-btn')) return;
            const btn = document.createElement('button');
            btn.id = 'nga-tablet-return-btn';
            btn.type = 'button';
            btn.textContent = '⊞ 平板阅读模式';
            btn.title = '切换回 NGA 现代平板分栏视图';
            btn.style.cssText = [
                'position:fixed!important',
                'left:14px!important',
                'bottom:14px!important',
                'z-index:2147483646!important',
                'padding:7px 13px!important',
                'border-radius:999px!important',
                'border:1px solid rgba(140,59,22,.28)!important',
                'background:#fff8e7!important',
                'color:#591804!important',
                'font:600 13px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif!important',
                'cursor:pointer!important',
                'box-shadow:0 4px 14px rgba(0,0,0,.14)!important',
                'transition:transform .15s ease,box-shadow .15s ease!important',
            ].join(';');
            btn.addEventListener('mouseenter', () => { btn.style.transform = 'translateY(-1px)'; });
            btn.addEventListener('mouseleave', () => { btn.style.transform = 'none'; });
            btn.addEventListener('click', () => {
                location.href = buildCleanTabletUrl();
            });
            document.body.appendChild(btn);
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', inject, { once: true });
        } else {
            inject();
        }
    }

    if (isNativeBypassUrl()) {
        mountNativeReturnButton();
        return;
    }

    // 立即锁定外层文档，防止原版 NGA 页面闪烁及与旧脚本提示徽章冲突
    const lockStyle = document.createElement('style');
    lockStyle.id = 'nga-tablet-lock-style';
    lockStyle.textContent = `
        html.nga-tablet-lock,
        html.nga-tablet-lock body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: 100% !important;
            overflow: hidden !important;
            background: #181b20 !important;
        }
        html.nga-tablet-lock body > *:not(#nga-tablet-host) {
            display: none !important;
        }
        #nga-tablet-host {
            position: fixed !important;
            inset: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            z-index: 2147483645 !important;
            display: block !important;
        }
    `;
    const attachLockStyle = () => {
        if (!document.documentElement) return false;
        document.documentElement.classList.add('nga-tablet-lock');
        if (!document.getElementById('nga-tablet-lock-style')) {
            (document.head || document.documentElement).appendChild(lockStyle);
        }
        return true;
    };
    if (!attachLockStyle()) {
        const docObs = new MutationObserver(() => {
            if (attachLockStyle()) docObs.disconnect();
        });
        docObs.observe(document, { childList: true });
    }
