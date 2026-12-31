    // =========================================================================
    // 2. 本地持久化存储封装（兼容 GM 存储与 localStorage）
    // =========================================================================
    const Store = {
        get(key, fallback) {
            const fullKey = STORAGE_PREFIX + key;
            try {
                if (typeof GM_getValue === 'function') {
                    const val = GM_getValue(fullKey, undefined);
                    if (val !== undefined) return val;
                }
            } catch { /* ignore */ }
            try {
                const raw = localStorage.getItem(fullKey);
                if (raw !== null) return JSON.parse(raw);
            } catch { /* ignore */ }
            return fallback;
        },
        set(key, value) {
            const fullKey = STORAGE_PREFIX + key;
            try {
                if (typeof GM_setValue === 'function') {
                    GM_setValue(fullKey, value);
                    return;
                }
            } catch { /* ignore */ }
            try {
                localStorage.setItem(fullKey, JSON.stringify(value));
            } catch { /* ignore */ }
        },
    };
