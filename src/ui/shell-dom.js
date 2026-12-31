    // =========================================================================
    // 14. 构建 Shadow DOM 完整骨架与绑定事件
    // =========================================================================
    function createAppDom() {
        const fontOptionsHtml = Object.entries(FONT_PRESETS)
            .map(([k, v]) => `<option value="${escapeHtml(k)}">${escapeHtml(v.label)}</option>`)
            .join('');

        let host = document.getElementById('nga-tablet-host');
        if (!host) {
            host = document.createElement('div');
            host.id = 'nga-tablet-host';
            document.body.appendChild(host);
        }
        shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>${TABLET_CSS}</style>
            <div class="app-shell" id="app-shell">
                <div class="drawer-mask" id="drawer-mask"></div>

                <!-- 左栏：板块列表 + 左下角用户菜单 -->
                <aside class="pane-left" id="pane-left">
                    <div class="left-header">
                        <div class="brand">
                            <span class="brand-logo">N</span>
                            <span class="brand-text">艾泽拉斯国家地理</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:2px">
                            <button type="button" class="icon-btn" id="quick-theme-btn" title="快速切换主题配色">◐</button>
                            <button type="button" class="icon-btn" id="collapse-sidebar-btn" title="收起侧栏">«</button>
                        </div>
                    </div>

                    <button type="button" class="icon-btn collapsed-add-btn" id="collapsed-add-btn" title="添加板块">＋</button>

                    <div class="left-section-bar">
                        <span>我的板块</span>
                        <div style="display:flex;gap:4px">
                            <button type="button" class="text-action-btn" id="edit-boards-btn">管理</button>
                            <button type="button" class="text-action-btn" id="open-add-board-btn">＋ 添加</button>
                        </div>
                    </div>

                    <div class="board-list" id="board-list"></div>

                    <div class="left-footer">
                        <div class="user-popover" id="user-popover">
                            <div class="checkin-row">
                                <button type="button" class="checkin-main-btn" id="checkin-main-btn" title="点击立即执行 NGA 每日签到或刷新连签统计">
                                    <span id="checkin-btn-label">📅 每日签到</span>
                                    <span class="checkin-badge" id="checkin-btn-badge">立即签到</span>
                                </button>
                                <button type="button" class="checkin-auto-btn active" id="auto-checkin-btn" title="开启后每天首次打开 NGA 自动在后台完成签到">自动: 开</button>
                            </div>
                            <div class="pop-divider"></div>
                            <button type="button" class="pop-item" data-menu-action="messages">
                                <span>🔔 消息与回复提醒</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="pm">
                                <span>✉️ 站内短消息 (私信)</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="favor">
                                <span>⭐ 我的收藏帖子</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="history">
                                <span>🕘 本地浏览历史</span>
                            </button>
                            <div class="pop-divider"></div>
                            <button type="button" class="pop-item" data-menu-action="settings">
                                <span>⚙️ 外观与阅读设置</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="userManage">
                                <span>👥 备注与屏蔽管理</span>
                            </button>
                            <div class="pop-divider"></div>
                            <button type="button" class="pop-item" data-menu-action="login">
                                <span>🔑 登录 NGA 账号</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="logout" style="display:none">
                                <span>🚪 退出当前账号</span>
                            </button>
                            <button type="button" class="pop-item" data-menu-action="native">
                                <span>↩️ 切换回原版网页</span>
                            </button>
                        </div>

                        <button type="button" class="user-trigger" id="user-trigger" title="用户菜单与设置">
                            <div class="avatar-wrap" id="user-avatar"><span>访</span></div>
                            <div class="user-info">
                                <div class="user-name" id="user-name">加载中…</div>
                                <div class="user-status" id="user-status">NGA 论坛</div>
                            </div>
                            <span class="user-chevron">▴</span>
                        </button>
                    </div>
                </aside>

                <div class="col-resizer" id="resizer-left" title="拖拽调整侧栏宽度"></div>

                <!-- 中栏：主题列表 -->
                <section class="pane-mid" id="pane-mid">
                    <header class="mid-header">
                        <button type="button" class="icon-btn drawer-toggle" id="drawer-toggle-btn" title="打开板块菜单">☰</button>
                        <div class="mid-title-wrap">
                            <div class="mid-title" id="mid-title">加载中…</div>
                            <div class="mid-subtitle" id="mid-subtitle">FID 7</div>
                        </div>
                        <button type="button" class="icon-btn" id="search-toggle-btn" title="版面内搜索">🔍</button>
                        <button type="button" class="icon-btn" id="refresh-list-btn" title="刷新列表">↻</button>
                        <button type="button" class="pill-btn primary" id="new-post-btn">＋ 发帖</button>
                    </header>

                    <form class="mid-search-bar" id="mid-search-bar">
                        <input type="text" class="input-box" id="mid-search-input" placeholder="搜索本版主题关键词…">
                        <button type="submit" class="pill-btn primary">搜索</button>
                        <button type="button" class="pill-btn" id="mid-search-clear">清除</button>
                    </form>

                    <div class="subforum-strip" id="subforum-strip"></div>

                    <div class="pinned-box" id="pinned-box" style="display:none">
                        <button type="button" class="pinned-toggle" id="pinned-toggle-btn">
                            <span id="pinned-toggle-label">▸ 展开版头公告与置顶</span>
                        </button>
                        <div class="pinned-list" id="pinned-list"></div>
                    </div>

                    <div class="thread-scroll" id="thread-scroll">
                        <div id="thread-list-content"></div>
                        <div class="status-line" id="mid-status"></div>
                        <div id="mid-sentinel" style="height:4px"></div>
                    </div>

                    <div class="floating-pager" id="mid-pager" hidden>
                        <div class="pager-pop" id="mid-pager-pop">
                            <button type="button" class="pill-btn" data-mid-jump="1">首页</button>
                            <input type="number" min="1" class="pager-input" id="mid-jump-input" placeholder="页码">
                            <button type="button" class="pill-btn primary" id="mid-jump-go">跳转</button>
                            <button type="button" class="pill-btn" data-mid-jump="last">末页</button>
                        </div>
                        <button type="button" class="pager-pill-btn" id="mid-page-btn">
                            <span id="mid-page-text">第 1 / 1 页</span> ▾
                        </button>
                        <button type="button" class="pager-pill-btn" id="mid-top-btn" title="回到列表顶部">↑</button>
                    </div>
                </section>

                <div class="col-resizer" id="resizer-mid" title="拖拽调整列表宽度"></div>

                <!-- 右栏：帖子正文阅读器 -->
                <main class="pane-right" id="pane-right">
                    <header class="right-header" id="right-header">
                        <button type="button" class="icon-btn mobile-back-btn" id="mobile-back-btn" title="返回列表">←</button>
                        <div class="right-title-box">
                            <div class="right-subject" id="right-subject" style="color:var(--txt-muted)">选择帖子开始阅读</div>
                            <div class="right-submeta" id="right-submeta" style="display:none">
                                <span class="board-chip" id="right-board-chip"></span>
                                <span>·</span>
                                <span id="right-reply-stat"></span>
                            </div>
                        </div>
                        <div class="right-actions" id="right-actions" style="display:none">
                            <button type="button" class="pill-btn" id="only-op-btn">只看楼主</button>
                            <button type="button" class="pill-btn" id="fav-thread-btn" title="收藏本帖">☆ 收藏</button>
                            <button type="button" class="icon-btn" id="refresh-reader-btn" title="刷新当前页">↻</button>
                            <button type="button" class="icon-btn" id="open-native-thread-btn" title="在原版网页中打开">↗</button>
                            <button type="button" class="pill-btn primary" id="reply-thread-btn">✎ 回复</button>
                        </div>
                    </header>

                    <div class="reader-scroll" id="reader-scroll">
                        <div class="reader-inner" id="reader-inner"></div>
                        <div class="status-line" id="right-status"></div>
                        <div id="right-sentinel" style="height:4px"></div>
                    </div>

                    <div class="floating-pager" id="right-pager" hidden>
                        <div class="pager-pop" id="right-pager-pop">
                            <button type="button" class="pill-btn" data-right-jump="1">首页</button>
                            <input type="number" min="1" class="pager-input" id="right-jump-input" placeholder="页码">
                            <button type="button" class="pill-btn primary" id="right-jump-go">跳转</button>
                            <button type="button" class="pill-btn" data-right-jump="last">末页</button>
                        </div>
                        <button type="button" class="pager-pill-btn" id="right-page-btn">
                            <span id="right-page-text">第 1 / 1 页</span> ▾
                        </button>
                        <button type="button" class="pager-pill-btn" id="right-top-btn" title="回到帖子顶部">↑</button>
                    </div>
                </main>

                <!-- 添加板块模态框 -->
                <div class="modal-backdrop" id="add-board-modal">
                    <div class="modal-card">
                        <div class="modal-head">
                            <span class="modal-title">添加与同步板块</span>
                            <div style="display:flex;gap:8px;align-items:center">
                                <button type="button" class="pill-btn" id="sync-fav-boards-btn">☁ 一键同步账号收藏版面</button>
                                <button type="button" class="icon-btn" id="close-add-board-btn">✕</button>
                            </div>
                        </div>
                        <div class="modal-body">
                            <form id="manual-board-form" style="display:flex;gap:8px">
                                <input type="text" class="input-box" id="manual-board-input" placeholder="筛选热门版面，或输入 FID（如 -7）/ 粘贴版面链接 / 在线搜名…">
                                <button type="submit" class="pill-btn primary">添加 / 在线搜</button>
                            </form>
                            <div class="subforum-strip" id="add-cat-strip" style="padding:2px 0 6px;border-bottom:0"></div>
                            <div class="preset-grid" id="preset-grid"></div>
                        </div>
                    </div>
                </div>

                <!-- 页内原版交互模态框（发帖 / 回复 / 登录 / 短消息） -->
                <div class="modal-backdrop" id="native-modal">
                    <div class="modal-card large" id="native-modal-card">
                        <div class="modal-head">
                            <span class="modal-title" id="native-modal-title">发帖 / 回复</span>
                            <div style="display:flex;gap:8px;align-items:center">
                                <a class="pill-btn" id="native-external-link" href="#" target="_blank" rel="noopener noreferrer" style="text-decoration:none">↗ 新标签页打开</a>
                                <button type="button" class="icon-btn" id="close-native-modal-btn">✕</button>
                            </div>
                        </div>
                        <iframe class="native-iframe" id="native-iframe" title="NGA 原生操作窗口"></iframe>
                    </div>
                </div>

                <!-- 全屏图片与动图视频缩放灯箱（支持滚轮翻图、Ctrl+滚轮缩放、后台流式加载与楼层定位） -->
                <div class="lightbox" id="lightbox">
                    <div class="lightbox-status" id="lightbox-status"></div>
                    <button type="button" class="lightbox-close-top" id="lb-close-top" title="关闭看图 (Esc)">✕</button>
                    <div class="lightbox-img-wrap" id="lightbox-wrap">
                        <img class="lightbox-img" id="lightbox-img" src="" alt="" draggable="false">
                        <video class="lightbox-video" id="lightbox-video" playsinline controls preload="auto" hidden></video>
                    </div>
                    <div class="lightbox-bar">
                        <div class="lb-nav-group">
                            <button type="button" class="lb-btn" id="lb-prev" title="上一张 (滚轮上滚 / ←)">◀ 上一张</button>
                            <span class="lb-counter" id="lightbox-counter">1 / 1</span>
                            <button type="button" class="lb-btn" id="lb-next" title="下一张 (滚轮下滚 / →)">下一张 ▶</button>
                        </div>
                        <span class="lb-sep">|</span>
                        <button type="button" class="lb-btn lb-floor-btn" id="lb-jump-floor" title="关闭看图并定位到图片所在楼层">定位楼层</button>
                        <span class="lb-sep">|</span>
                        <button type="button" class="lb-btn" id="lb-zoom-out" title="缩小 (Ctrl + 滚轮)">－</button>
                        <button type="button" class="lb-btn lb-zoom-val" id="lb-zoom-reset" title="点击重置为 100%">100%</button>
                        <button type="button" class="lb-btn" id="lb-zoom-in" title="放大 (Ctrl + 滚轮)">＋</button>
                        <span class="lb-sep">|</span>
                        <button type="button" class="lb-btn" id="lb-download" title="下载当前图片">⬇ 下载</button>
                        <button type="button" class="lb-btn" id="lb-copy-link" title="复制当前图像链接">🔗 复制链接</button>
                        <button type="button" class="lb-btn" id="lb-copy-img" title="复制当前图片到剪贴板">📋 复制图片</button>
                        <a class="lb-btn lb-orig-btn" id="lb-orig-link" href="#" target="_blank" rel="noopener noreferrer" style="text-decoration:none">原图</a>
                        <span class="lb-sep">|</span>
                        <button type="button" class="lb-btn" id="lb-close" title="关闭看图 (Esc)">✕ 关闭</button>
                    </div>
                </div>

                <!-- 外观与阅读设置模态框 -->
                <div class="modal-backdrop" id="settings-modal">
                    <div class="modal-card compact">
                        <div class="modal-head">
                            <span class="modal-title">⚙️ 外观与阅读设置</span>
                            <button type="button" class="icon-btn" id="close-settings-btn">✕</button>
                        </div>
                        <div class="modal-body settings-modal-body">
                            <div class="settings-section">
                                <div class="settings-label">外观主题</div>
                                <div class="seg-control">
                                    <button type="button" class="seg-btn" data-set-theme="light">浅色</button>
                                    <button type="button" class="seg-btn" data-set-theme="dark">深色</button>
                                    <button type="button" class="seg-btn" data-set-theme="warm">NGA黄</button>
                                </div>
                            </div>

                            <div class="settings-section">
                                <div class="settings-label">阅读字号</div>
                                <div class="seg-control">
                                    <button type="button" class="seg-btn" data-set-font="sm">紧凑</button>
                                    <button type="button" class="seg-btn" data-set-font="md">标准</button>
                                    <button type="button" class="seg-btn" data-set-font="lg">大字</button>
                                </div>
                            </div>

                            <div class="settings-section">
                                <div class="settings-label">显示字体</div>
                                <div class="pop-select-wrap" style="margin:0">
                                    <select class="pop-select" id="font-family-select" title="选择界面与阅读字体">
                                        ${fontOptionsHtml}
                                    </select>
                                    <div class="custom-font-row" id="custom-font-row">
                                        <input type="text" class="pop-input" id="custom-font-input" list="local-fonts-datalist" placeholder="输入系统字体名，如 更纱黑体">
                                        <button type="button" class="pop-mini-btn" id="detect-fonts-btn" title="读取本机已安装字体供下拉选择">读取</button>
                                        <datalist id="local-fonts-datalist"></datalist>
                                    </div>
                                </div>
                            </div>

                            <div class="settings-section">
                                <div class="settings-label">字体字重</div>
                                <div class="seg-control cols-5">
                                    <button type="button" class="seg-btn" data-set-weight="300" title="细体 Light (300)">细体</button>
                                    <button type="button" class="seg-btn" data-set-weight="400" title="常规 Regular (400)">常规</button>
                                    <button type="button" class="seg-btn" data-set-weight="500" title="适中 Medium (500)">适中</button>
                                    <button type="button" class="seg-btn" data-set-weight="600" title="半粗 SemiBold (600)">半粗</button>
                                    <button type="button" class="seg-btn" data-set-weight="700" title="粗体 Bold (700)">粗体</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 指向用户名：用户信息悬浮卡片（复刻原版四宫格 + 用户备注 + 屏蔽用户） -->
                <div class="user-hover-card" id="user-hover-card">
                    <div class="ucard-header">
                        <div class="ucard-header-left">
                            <span class="ucard-char-badge" id="ucard-char"><span>U</span></span>
                            <span class="ucard-uname" id="ucard-uname">用户名</span>
                            <button type="button" class="ucard-uid-pill" id="ucard-uid-btn" title="点击复制 UID">0</button>
                            <span class="user-remark-tag" id="ucard-remark-badge" style="display:none;cursor:default"></span>
                        </div>
                        <span class="ucard-lou-pill" id="ucard-lou" style="display:none">#0</span>
                    </div>

                    <div class="ucard-stat-box">
                        <div class="ucard-rep-track" id="ucard-rep-track" title="声望进度">
                            <div class="ucard-rep-fill" id="ucard-rep-fill" style="width:4%"></div>
                        </div>
                        <div class="ucard-stat-grid">
                            <div class="ucard-stat-item">
                                <span class="ucard-stat-label">级别: </span><span class="ucard-stat-val" id="ucard-level-val">学徒</span>
                            </div>
                            <div class="ucard-stat-item">
                                <span class="ucard-stat-label">声望: </span><span class="ucard-stat-val" id="ucard-rep-val">0(lv0)</span>
                            </div>
                            <div class="ucard-stat-item">
                                <span class="ucard-stat-label">注册: </span><span class="ucard-stat-val" id="ucard-reg-val">—</span>
                            </div>
                            <div class="ucard-stat-item">
                                <span class="ucard-stat-label">威望: </span><span class="ucard-stat-val" id="ucard-rvrc-val">0(学徒)</span>
                            </div>
                        </div>
                        <div class="ucard-extra-line" id="ucard-extra-line" style="display:none"></div>
                    </div>

                    <form class="ucard-remark-form" id="ucard-remark-form">
                        <input type="text" class="ucard-remark-input" id="ucard-remark-input" placeholder="添加备注标签…" maxlength="28">
                        <button type="submit" class="pill-btn primary" id="ucard-save-remark-btn">保存备注</button>
                        <button type="button" class="pill-btn" id="ucard-clear-remark-btn" style="display:none">清除</button>
                    </form>

                    <div class="ucard-actions">
                        <button type="button" class="pill-btn danger-outline" id="ucard-block-btn">🚫 屏蔽该用户</button>
                        <button type="button" class="pill-btn" id="ucard-filter-btn" style="display:none">🔍 只看TA</button>
                    </div>
                </div>

                <!-- 用户备注与屏蔽管理模态框 -->
                <div class="modal-backdrop" id="user-manage-modal">
                    <div class="modal-card">
                        <div class="modal-head">
                            <span class="modal-title">👥 用户备注与屏蔽管理</span>
                            <button type="button" class="icon-btn" id="close-user-manage-btn">✕</button>
                        </div>
                        <div class="modal-body">
                            <div class="subforum-strip" id="user-manage-tab-strip" style="padding:2px 0 6px;border-bottom:0"></div>
                            <form id="u-manage-form" style="display:flex;gap:8px;flex-wrap:wrap">
                                <input type="number" class="input-box" id="u-manage-uid-input" placeholder="用户 UID (必填)" style="width:135px;flex:0 0 auto">
                                <input type="text" class="input-box" id="u-manage-name-input" placeholder="用户名 (可选)" style="width:140px;flex:1 1 120px">
                                <input type="text" class="input-box" id="u-manage-note-input" placeholder="添加备注标签" maxlength="28" style="flex:1 1 150px">
                                <button type="submit" class="pill-btn primary" id="u-manage-submit-btn">＋ 保存备注</button>
                            </form>
                            <div class="u-manage-list" id="user-manage-list"></div>
                        </div>
                    </div>
                </div>

                <div class="toast-stack" id="toast-stack"></div>
            </div>
        `;

        const q = id => shadow.getElementById(id);
        els = {
            shell: q('app-shell'),
            drawerMask: q('drawer-mask'),
            collapseBtn: q('collapse-sidebar-btn'),
            quickThemeBtn: q('quick-theme-btn'),
            editBoardsBtn: q('edit-boards-btn'),
            openAddBoardBtn: q('open-add-board-btn'),
            collapsedAddBtn: q('collapsed-add-btn'),
            boardList: q('board-list'),
            userTrigger: q('user-trigger'),
            userPopover: q('user-popover'),
            checkInMainBtn: q('checkin-main-btn'),
            checkInLabel: q('checkin-btn-label'),
            checkInBadge: q('checkin-btn-badge'),
            autoCheckInBtn: q('auto-checkin-btn'),
            fontFamilySelect: q('font-family-select'),
            customFontRow: q('custom-font-row'),
            customFontInput: q('custom-font-input'),
            detectFontsBtn: q('detect-fonts-btn'),
            localFontsDatalist: q('local-fonts-datalist'),
            userAvatar: q('user-avatar'),
            userName: q('user-name'),
            userStatus: q('user-status'),
            resizerLeft: q('resizer-left'),
            resizerMid: q('resizer-mid'),

            drawerToggleBtn: q('drawer-toggle-btn'),
            midTitle: q('mid-title'),
            midSubtitle: q('mid-subtitle'),
            searchToggleBtn: q('search-toggle-btn'),
            refreshListBtn: q('refresh-list-btn'),
            newPostBtn: q('new-post-btn'),
            midSearchBar: q('mid-search-bar'),
            midSearchInput: q('mid-search-input'),
            midSearchClear: q('mid-search-clear'),
            subforumStrip: q('subforum-strip'),
            pinnedBox: q('pinned-box'),
            pinnedToggleBtn: q('pinned-toggle-btn'),
            pinnedToggleLabel: q('pinned-toggle-label'),
            pinnedList: q('pinned-list'),
            threadScroll: q('thread-scroll'),
            threadListContent: q('thread-list-content'),
            midStatus: q('mid-status'),
            midSentinel: q('mid-sentinel'),
            midPager: q('mid-pager'),
            midPagerPop: q('mid-pager-pop'),
            midPageBtn: q('mid-page-btn'),
            midPageText: q('mid-page-text'),
            midJumpInput: q('mid-jump-input'),
            midJumpGo: q('mid-jump-go'),
            midTopBtn: q('mid-top-btn'),

            rightHeader: q('right-header'),
            mobileBackBtn: q('mobile-back-btn'),
            rightSubject: q('right-subject'),
            rightSubmeta: q('right-submeta'),
            rightActions: q('right-actions'),
            rightBoardChip: q('right-board-chip'),
            rightReplyStat: q('right-reply-stat'),
            onlyOpBtn: q('only-op-btn'),
            favThreadBtn: q('fav-thread-btn'),
            refreshReaderBtn: q('refresh-reader-btn'),
            openNativeThreadBtn: q('open-native-thread-btn'),
            replyThreadBtn: q('reply-thread-btn'),
            readerScroll: q('reader-scroll'),
            readerInner: q('reader-inner'),
            rightStatus: q('right-status'),
            rightSentinel: q('right-sentinel'),
            rightPager: q('right-pager'),
            rightPagerPop: q('right-pager-pop'),
            rightPageBtn: q('right-page-btn'),
            rightPageText: q('right-page-text'),
            rightJumpInput: q('right-jump-input'),
            rightJumpGo: q('right-jump-go'),
            rightTopBtn: q('right-top-btn'),

            addBoardModal: q('add-board-modal'),
            closeAddBoardBtn: q('close-add-board-btn'),
            syncFavBoardsBtn: q('sync-fav-boards-btn'),
            manualBoardForm: q('manual-board-form'),
            manualBoardInput: q('manual-board-input'),
            addCatStrip: q('add-cat-strip'),
            presetGrid: q('preset-grid'),

            nativeModal: q('native-modal'),
            nativeModalCard: q('native-modal-card'),
            nativeModalTitle: q('native-modal-title'),
            nativeExternalLink: q('native-external-link'),
            closeNativeModalBtn: q('close-native-modal-btn'),
            nativeIframe: q('native-iframe'),

            lightbox: q('lightbox'),
            lightboxStatus: q('lightbox-status'),
            lbCloseTop: q('lb-close-top'),
            lightboxWrap: q('lightbox-wrap'),
            lightboxImg: q('lightbox-img'),
            lightboxVideo: q('lightbox-video'),
            lightboxCounter: q('lightbox-counter'),
            lbPrev: q('lb-prev'),
            lbNext: q('lb-next'),
            lbJumpFloor: q('lb-jump-floor'),
            lightboxZoomReset: q('lb-zoom-reset'),
            lbDownload: q('lb-download'),
            lbCopyLink: q('lb-copy-link'),
            lbCopyImg: q('lb-copy-img'),
            lightboxOrigLink: q('lb-orig-link'),

            settingsModal: q('settings-modal'),
            closeSettingsBtn: q('close-settings-btn'),

            userHoverCard: q('user-hover-card'),
            ucardChar: q('ucard-char'),
            ucardUname: q('ucard-uname'),
            ucardUidBtn: q('ucard-uid-btn'),
            ucardRemarkBadge: q('ucard-remark-badge'),
            ucardLou: q('ucard-lou'),
            ucardRepTrack: q('ucard-rep-track'),
            ucardRepFill: q('ucard-rep-fill'),
            ucardLevelVal: q('ucard-level-val'),
            ucardRepVal: q('ucard-rep-val'),
            ucardRegVal: q('ucard-reg-val'),
            ucardRvrcVal: q('ucard-rvrc-val'),
            ucardExtraLine: q('ucard-extra-line'),
            ucardRemarkForm: q('ucard-remark-form'),
            ucardRemarkInput: q('ucard-remark-input'),
            ucardSaveRemarkBtn: q('ucard-save-remark-btn'),
            ucardClearRemarkBtn: q('ucard-clear-remark-btn'),
            ucardBlockBtn: q('ucard-block-btn'),
            ucardFilterBtn: q('ucard-filter-btn'),

            userManageModal: q('user-manage-modal'),
            closeUserManageBtn: q('close-user-manage-btn'),
            userManageTabStrip: q('user-manage-tab-strip'),
            uManageForm: q('u-manage-form'),
            uManageUidInput: q('u-manage-uid-input'),
            uManageNameInput: q('u-manage-name-input'),
            uManageNoteInput: q('u-manage-note-input'),
            uManageSubmitBtn: q('u-manage-submit-btn'),
            userManageList: q('user-manage-list'),

            toastStack: q('toast-stack'),
        };

        bindAllEvents();
    }

    function bindColumnResizer(handleEl, getInitialWidth, onWidthChange, onFinish) {
        handleEl.addEventListener('mousedown', e => {
            e.preventDefault();
            const startX = e.clientX;
            const startW = getInitialWidth();
            handleEl.classList.add('dragging');
            const onMove = ev => {
                onWidthChange(startW + (ev.clientX - startX));
            };
            const onUp = () => {
                handleEl.classList.remove('dragging');
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                onFinish();
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }
