// ==UserScript==
// @name         NGA 平板阅读器：现代三栏分屏界面
// @namespace    nga-tablet-reader
// @version      1.0.14
// @description  将 NGA 论坛重构为现代平板风格三栏阅读器：左侧自定义板块与用户菜单，中间主题列表，右侧富文本正文阅读与点赞，发帖/回复无缝唤起原生窗口。支持浅色、深色与 NGA 标志暖黄三套极简主题。
// @author       Donatello2020
// @license      CC-BY-NC-SA-4.0
// @homepageURL  https://github.com/Donatello2020/nga-tablet
// @supportURL   https://github.com/Donatello2020/nga-tablet/issues
// @match        *://bbs.nga.cn/*
// @match        *://nga.178.com/*
// @match        *://ngabbs.com/*
// @match        *://www.ngabbs.com/*
// @match        *://g.nga.cn/*
// @match        *://bbs.ngacn.cc/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      img.nga.cn
// @connect      img4.nga.cn
// @connect      nga.cn
// @connect      178.com
// @connect      *
// @run-at       document-start
// @noframes
// ==/UserScript==

(() => {
    'use strict';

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

    // =========================================================================
    // 3. 预设板块库与官方表情表、匿名解码器
    // =========================================================================
    const DEFAULT_BOARDS = [
        { fid: 7, stid: 0, name: '艾泽拉斯议事厅', desc: '魔兽主讨论区' },
        { fid: -7, stid: 0, name: '网事杂谈', desc: '大漩涡综合讨论' },
        { fid: -7955747, stid: 0, name: '晴风村', desc: '情感生活' },
        { fid: 334, stid: 0, name: 'PC硬件配置', desc: '装机外设讨论' },
        { fid: 436, stid: 0, name: '消费电子 IT新闻', desc: '数码科技资讯' },
        { fid: 722, stid: 0, name: '手机研究所', desc: '手机软硬件' },
        { fid: 414, stid: 0, name: '游戏综合讨论区', desc: '单机主机综合' },
        { fid: -447601, stid: 0, name: '二次元国家地理', desc: '动漫番剧ACGN' },
    ];

    const PRESET_DIRECTORY = [
        // 综合生活
        { cat: '综合生活', fid: -7, stid: 0, name: '网事杂谈', desc: '大漩涡水区' },
        { cat: '综合生活', fid: -7955747, stid: 0, name: '晴风村', desc: '情感与生活故事' },
        { cat: '综合生活', fid: -1459709, stid: 0, name: '职场人生', desc: '求职工作交流' },
        { cat: '综合生活', fid: -202020, stid: 0, name: '程序员职业交流', desc: '技术算法与业界' },
        { cat: '综合生活', fid: -343809, stid: 0, name: '寂寞的车', desc: '汽车俱乐部' },
        { cat: '综合生活', fid: -608808, stid: 0, name: '厨艺美食交流', desc: '做饭与探店' },
        { cat: '综合生活', fid: -187628, stid: 0, name: '家居装修', desc: '买房装修家电' },
        { cat: '综合生活', fid: -576177, stid: 0, name: '音乐影视', desc: '电影剧集音乐' },
        { cat: '综合生活', fid: 524, stid: 0, name: '漩涡书院', desc: '网络文学讨论' },
        { cat: '综合生活', fid: -39223361, stid: 0, name: '娱乐吃瓜区', desc: '综艺明星八卦' },
        { cat: '综合生活', fid: -81981, stid: 0, name: '生命之杯', desc: '足球讨论' },
        { cat: '综合生活', fid: 485, stid: 0, name: '篮球', desc: 'NBA与篮球综合' },
        { cat: '综合生活', fid: -353371, stid: 0, name: '萌萌宠物', desc: '猫狗萌宠养成' },
        { cat: '综合生活', fid: -8725919, stid: 0, name: '小窗视界', desc: '摄影与旅行' },
        { cat: '综合生活', fid: 843, stid: 0, name: '国际新闻', desc: '环球资讯' },
        { cat: '综合生活', fid: 859, stid: 0, name: '爱与家庭', desc: '母婴育儿亲子' },
        // 数码硬件
        { cat: '数码硬件', fid: 334, stid: 0, name: 'PC硬件配置', desc: '显卡CPU装机讨论' },
        { cat: '数码硬件', fid: 436, stid: 0, name: '消费电子 IT新闻', desc: '数码产品与行业动态' },
        { cat: '数码硬件', fid: 722, stid: 0, name: '手机研究所', desc: '智能手机软硬件' },
        { cat: '数码硬件', fid: 773, stid: 0, name: '外设硬件', desc: '键鼠耳机显示器' },
        { cat: '数码硬件', fid: 498, stid: 0, name: '二手交易', desc: '闲置硬件互助' },
        { cat: '数码硬件', fid: -2671, stid: 0, name: '发烧友', desc: 'HiFi音频耳机' },
        { cat: '数码硬件', fid: 510490, stid: 0, name: '消费踩坑避雷', desc: '网购消费经验' },
        // 单机主机
        { cat: '单机主机', fid: 414, stid: 0, name: '游戏综合讨论区', desc: 'PC与主机单机大本营' },
        { cat: '单机主机', fid: 510505, stid: 0, name: '游戏业界新闻', desc: '行业动态与新作发布' },
        { cat: '单机主机', fid: 614, stid: 0, name: 'PS游戏综合讨论', desc: 'PlayStation专区' },
        { cat: '单机主机', fid: 616, stid: 0, name: 'Nintendo游戏综合', desc: 'Switch任天堂专区' },
        { cat: '单机主机', fid: 615, stid: 0, name: 'XBOX游戏综合讨论', desc: 'Xbox与XGP专区' },
        { cat: '单机主机', fid: 510472, stid: 0, name: '黑神话: 悟空', desc: '动作RPG专版' },
        { cat: '单机主机', fid: 489, stid: 0, name: '怪物猎人', desc: 'Monster Hunter系列' },
        { cat: '单机主机', fid: 831, stid: 0, name: '艾尔登法环', desc: 'Elden Ring与魂系' },
        { cat: '单机主机', fid: 510481, stid: 0, name: '流放之路 系列', desc: 'PoE 1 & 2' },
        { cat: '单机主机', fid: -452227, stid: 0, name: '精灵宝可梦', desc: 'Pokemon全系列' },
        { cat: '单机主机', fid: 510417, stid: 0, name: '博德之门系列', desc: 'CRPG讨论' },
        { cat: '单机主机', fid: 661, stid: 0, name: 'Paradox游戏综合', desc: 'P社历史策略游戏' },
        { cat: '单机主机', fid: -5951001, stid: 0, name: '文明', desc: '策略4X游戏' },
        // 手机游戏
        { cat: '手机游戏', fid: 863, stid: 0, name: '手机游戏快讯', desc: '手游综合与新游情报' },
        { cat: '手机游戏', fid: -61285727, stid: 0, name: '手游瓜事件', desc: '二游与手游圈动态' },
        { cat: '手机游戏', fid: 650, stid: 0, name: '原神', desc: 'Genshin Impact' },
        { cat: '手机游戏', fid: 818, stid: 0, name: '崩坏:星穹铁道', desc: 'Honkai: Star Rail' },
        { cat: '手机游戏', fid: 853, stid: 0, name: '绝区零', desc: 'Zenless Zone Zero' },
        { cat: '手机游戏', fid: 854, stid: 0, name: '鸣潮', desc: 'Wuthering Waves' },
        { cat: '手机游戏', fid: -34587507, stid: 0, name: '明日方舟', desc: 'Arknights' },
        { cat: '手机游戏', fid: 846, stid: 0, name: '明日方舟终末地', desc: 'Endfield' },
        { cat: '手机游戏', fid: 516, stid: 0, name: '王者荣耀', desc: 'MOBA手游' },
        { cat: '手机游戏', fid: 540, stid: 0, name: 'Fate/Grand Order', desc: 'FGO专版' },
        { cat: '手机游戏', fid: 564, stid: 0, name: '碧蓝航线', desc: 'Azur Lane' },
        { cat: '手机游戏', fid: 834, stid: 0, name: '蔚蓝档案', desc: 'Blue Archive' },
        { cat: '手机游戏', fid: 510389, stid: 0, name: '重返未来: 1999', desc: '深蓝互动' },
        { cat: '手机游戏', fid: 538, stid: 0, name: '阴阳师', desc: 'Onmyoji' },
        // 魔兽暴雪
        { cat: '魔兽暴雪', fid: 7, stid: 0, name: '艾泽拉斯议事厅', desc: '魔兽世界主讨论区' },
        { cat: '魔兽暴雪', fid: 310, stid: 0, name: '前瞻资讯', desc: '魔兽新版本与高阶讨论' },
        { cat: '魔兽暴雪', fid: 230, stid: 0, name: '风纪委员会', desc: '艾泽拉斯风纪区' },
        { cat: '魔兽暴雪', fid: 218, stid: 0, name: '副本专区', desc: '团本大秘境攻略' },
        { cat: '魔兽暴雪', fid: 200, stid: 0, name: '插件研究', desc: 'WA/ElvUI插件交流' },
        { cat: '魔兽暴雪', fid: 422, stid: 0, name: '炉石传说', desc: 'Hearthstone' },
        { cat: '魔兽暴雪', fid: 459, stid: 0, name: '守望先锋', desc: 'Overwatch' },
        { cat: '魔兽暴雪', fid: 685, stid: 0, name: '暗黑破坏神4', desc: 'Diablo IV' },
        // 竞技网游 & 二次元
        { cat: '网游二次元', fid: -152678, stid: 0, name: '英雄联盟', desc: 'League of Legends' },
        { cat: '网游二次元', fid: 321, stid: 0, name: 'DOTA2', desc: '刀塔专区' },
        { cat: '网游二次元', fid: 482, stid: 0, name: 'CS2 / CS:GO', desc: '反恐精英专区' },
        { cat: '网游二次元', fid: 708, stid: 0, name: '无畏契约', desc: 'Valorant' },
        { cat: '网游二次元', fid: 510489, stid: 0, name: '三角洲行动', desc: 'Delta Force' },
        { cat: '网游二次元', fid: -362960, stid: 0, name: '最终幻想14', desc: 'FF14专区' },
        { cat: '网游二次元', fid: -7861121, stid: 0, name: '剑网3', desc: '剑侠情缘网络版叁' },
        { cat: '网游二次元', fid: -447601, stid: 0, name: '二次元国家地理', desc: '猴区动漫综合' },
        { cat: '网游二次元', fid: 784, stid: 0, name: '二次元跑团综合', desc: '安科与文字TRPG' },
        { cat: '网游二次元', fid: 716, stid: 0, name: '模型手办', desc: '模玩胶佬周边' },
    ];

    const SMILES = {
        0: {
            1: 'smile.gif', 2: 'mrgreen.gif', 3: 'question.gif', 4: 'wink.gif', 5: 'redface.gif',
            6: 'sad.gif', 7: 'cool.gif', 8: 'crazy.gif', 24: '04.gif', 25: '05.gif', 26: '06.gif',
            27: '07.gif', 28: '08.gif', 29: '09.gif', 30: '10.gif', 32: '12.gif', 33: '13.gif',
            34: '14.gif', 35: '15.gif', 36: '16.gif', 37: '17.gif', 38: '18.gif', 39: '19.gif',
            40: '20.gif', 41: '21.gif', 42: '22.gif', 43: '23.gif',
        },
        ac: {
            blink: 'ac0.png', goodjob: 'ac1.png', '上': 'ac2.png', '中枪': 'ac3.png', '偷笑': 'ac4.png',
            '冷': 'ac5.png', '凌乱': 'ac6.png', '反对': 'ac7.png', '吓': 'ac8.png', '吻': 'ac9.png',
            '呆': 'ac10.png', '咦': 'ac11.png', '哦': 'ac12.png', '哭': 'ac13.png', '哭1': 'ac14.png',
            '哭笑': 'ac15.png', '哼': 'ac16.png', '喘': 'ac17.png', '喷': 'ac18.png', '嘲笑': 'ac19.png',
            '嘲笑1': 'ac20.png', '囧': 'ac21.png', '委屈': 'ac22.png', '心': 'ac23.png', '忧伤': 'ac24.png',
            '怒': 'ac25.png', '怕': 'ac26.png', '惊': 'ac27.png', '愁': 'ac28.png', '抓狂': 'ac29.png',
            '抠鼻': 'ac30.png', '擦汗': 'ac31.png', '无语': 'ac32.png', '晕': 'ac33.png', '汗': 'ac34.png',
            '瞎': 'ac35.png', '羞': 'ac36.png', '羡慕': 'ac37.png', '花痴': 'ac38.png', '茶': 'ac39.png',
            '衰': 'ac40.png', '计划通': 'ac41.png', '赞同': 'ac42.png', '闪光': 'ac43.png', '黑枪': 'ac44.png',
        },
        a2: {
            goodjob: 'a2_02.png', '偷笑': 'a2_03.png', '怒': 'a2_04.png', '诶嘿': 'a2_05.png',
            '笑': 'a2_07.png', '那个…': 'a2_08.png', '哦嗬嗬嗬': 'a2_09.png', '舔': 'a2_10.png',
            '有何贵干': 'a2_11.png', '病娇': 'a2_12.png', lucky: 'a2_13.png', '鬼脸': 'a2_14.png',
            '大哭': 'a2_15.png', '冷': 'a2_16.png', '哭': 'a2_17.png', '妮可妮可妮': 'a2_18.png',
            '惊': 'a2_19.png', poi: 'a2_20.png', '恨': 'a2_21.png', '囧2': 'a2_22.png',
            '中枪': 'a2_23.png', '囧': 'a2_24.png', '你看看你': 'a2_25.png', yes: 'a2_26.png',
            doge: 'a2_27.png', '自戳双目': 'a2_28.png', '偷吃': 'a2_30.png', '冷笑': 'a2_31.png',
            '壁咚': 'a2_32.png', '不活了': 'a2_33.png', '不明觉厉': 'a2_36.png', 'jojo立': 'a2_37.png',
            'jojo立2': 'a2_38.png', 'jojo立3': 'a2_39.png', 'jojo立5': 'a2_40.png', 'jojo立4': 'a2_41.png',
            '威吓': 'a2_42.png', '你已经死了': 'a2_45.png', '异议': 'a2_47.png', '认真': 'a2_48.png',
            '你这种人…': 'a2_49.png', '是在下输了': 'a2_51.png', '抢镜头': 'a2_52.png', '你为猴这么': 'a2_53.png',
            '干杯': 'a2_54.png', '干杯2': 'a2_55.png',
        },
        ng: {
            '呲牙笑': 'ng_1.png', '奸笑': 'ng_2.png', '问号': 'ng_3.png', '茶': 'ng_4.png',
            '笑指': 'ng_5.png', '燃尽': 'ng_6.png', '晕': 'ng_7.png', '扇笑': 'ng_8.png',
            '寄': 'ng_9.png', '别急': 'ng_10.png', doge: 'ng_11.png', '丧': 'ng_12.png',
            '汗': 'ng_13.png', '叹气': 'ng_15.png', '吃饼': 'ng_16.png', '吃瓜': 'ng_17.png',
            '吐舌': 'ng_18.png', '哭': 'ng_19.png', '喘': 'ng_20.png', '心': 'ng_21.png',
            '喷': 'ng_22.png', '困': 'ng_24.png', '大哭': 'ng_25.png', '大惊': 'ng_26.png',
            '害怕': 'ng_27.png', '惊': 'ng_28.png', '暴怒': 'ng_30.png', '气愤': 'ng_31.png',
            '热': 'ng_32.png', '瓜不熟': 'ng_33.png', '瞎': 'ng_34.png', '色': 'ng_35.png',
            '斜眼': 'ng_37.png', '问号大': 'ng_38.png',
        },
        pst: {
            '举手': 'pt00.png', '亲': 'pt01.png', '偷笑': 'pt02.png', '偷笑2': 'pt03.png', '偷笑3': 'pt04.png',
            '傻眼': 'pt05.png', '傻眼2': 'pt06.png', '兔子': 'pt07.png', '发光': 'pt08.png', '呆': 'pt09.png',
            '呆2': 'pt10.png', '呆3': 'pt11.png', '呕': 'pt12.png', '呵欠': 'pt13.png', '哭': 'pt14.png',
            '哭2': 'pt15.png', '哭3': 'pt16.png', '嘲笑': 'pt17.png', '基': 'pt18.png', '宅': 'pt19.png',
            '安慰': 'pt20.png', '幸福': 'pt21.png', '开心': 'pt22.png', '开心2': 'pt23.png', '开心3': 'pt24.png',
            '怀疑': 'pt25.png', '怒': 'pt26.png', '怒2': 'pt27.png', '怨': 'pt28.png', '惊吓': 'pt29.png',
            '惊吓2': 'pt30.png', '惊呆': 'pt31.png', '惊呆2': 'pt32.png', '惊呆3': 'pt33.png', '惨': 'pt34.png',
            '斜眼': 'pt35.png', '晕': 'pt36.png', '汗': 'pt37.png', '泪': 'pt38.png', '泪2': 'pt39.png',
            '泪3': 'pt40.png', '泪4': 'pt41.png', '满足': 'pt42.png', '满足2': 'pt43.png', '火星': 'pt44.png',
            '牙疼': 'pt45.png', '电击': 'pt46.png', '看戏': 'pt47.png', '眼袋': 'pt48.png', '眼镜': 'pt49.png',
            '笑而不语': 'pt50.png', '紧张': 'pt51.png', '美味': 'pt52.png', '背': 'pt53.png', '脸红': 'pt54.png',
            '脸红2': 'pt55.png', '腐': 'pt56.png', '星星眼': 'pt57.png', '谢': 'pt58.png', '醉': 'pt59.png',
            '闷': 'pt60.png', '闷2': 'pt61.png', '音乐': 'pt62.png', '黑脸': 'pt63.png', '鼻血': 'pt64.png',
        },
        dt: {
            ROLL: 'dt01.png', '上': 'dt02.png', '傲娇': 'dt03.png', '叉出去': 'dt04.png', '发光': 'dt05.png',
            '呵欠': 'dt06.png', '哭': 'dt07.png', '啃古头': 'dt08.png', '嘲笑': 'dt09.png', '心': 'dt10.png',
            '怒': 'dt11.png', '怒2': 'dt12.png', '怨': 'dt13.png', '惊': 'dt14.png', '惊2': 'dt15.png',
            '无语': 'dt16.png', '星星眼': 'dt17.png', '星星眼2': 'dt18.png', '晕': 'dt19.png', '注意': 'dt20.png',
            '注意2': 'dt21.png', '泪': 'dt22.png', '泪2': 'dt23.png', '烧': 'dt24.png', '笑': 'dt25.png',
            '笑2': 'dt26.png', '笑3': 'dt27.png', '脸红': 'dt28.png', '药': 'dt29.png', '衰': 'dt30.png',
            '鄙视': 'dt31.png', '闲': 'dt32.png', '黑脸': 'dt33.png',
        },
        pg: {
            '战斗力': 'pg01.png', '哈啤': 'pg02.png', '满分': 'pg03.png', '衰': 'pg04.png', '拒绝': 'pg05.png',
            '心': 'pg06.png', '严肃': 'pg07.png', '吃瓜': 'pg08.png', '嘣': 'pg09.png', '嘣2': 'pg10.png',
            '冻': 'pg11.png', '谢': 'pg12.png', '哭': 'pg13.png', '响指': 'pg14.png', '转身': 'pg15.png',
        },
    };

    const ANONY_T1 = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
    const ANONY_T2 = '王李张刘陈杨黄吴赵周徐孙马朱胡林郭何高罗郑梁谢宋唐许邓冯韩曹曾彭萧蔡潘田董袁于余叶蒋杜苏魏程吕丁沈任姚卢傅钟姜崔谭廖范汪陆金石戴贾韦夏邱方侯邹熊孟秦白江阎薛尹段雷黎史龙陶贺顾毛郝龚邵万钱严赖覃洪武莫孔汤向常温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩明佘池查麻苑迟邝';

    function formatAuthorName(rawName) {
        if (!rawName) return { name: '未知用户', isAnony: false };
        const str = String(rawName);
        if (/^#anony_[a-f0-9]{32}$/i.test(str)) {
            let decoded = '';
            let idx = 6;
            for (let j = 0; j < 6; j++) {
                if (j === 0 || j === 3) {
                    decoded += ANONY_T1.charAt(Number.parseInt('0' + str.substr(idx + 1, 1), 16)) || '';
                } else {
                    decoded += ANONY_T2.charAt(Number.parseInt(str.substr(idx, 2), 16)) || '';
                }
                idx += 2;
            }
            return { name: decoded ? `${decoded} (匿)` : '匿名用户', isAnony: true };
        }
        return { name: decodeEntities(str), isAnony: false };
    }

    function uid2path(uid) {
        const hex = ('000000000' + Number(uid).toString(16));
        return hex.substring(hex.length - 9).replace(/^([0-9a-z]{3})([0-9a-z]{3})([0-9a-z]{3})$/, '$3/$2/$1');
    }

    function normalizeNgaAssetUrl(url) {
        return String(url || '')
            .replace(/^https?:\/\/img\d*\.nga\.(?:178\.com|cn)\/attachments\//i, 'https://img.nga.cn/attachments/')
            .replace(/^https?:\/\/img4\.nga\.178\.com\//i, 'https://img4.nga.cn/')
            .replace(/^https?:\/\/img\.nga\.178\.com\//i, 'https://img.nga.cn/');
    }

    function resolveAvatarUrl(rawAvatar, uid) {
        if (!rawAvatar) return '';
        let val = rawAvatar;
        if (typeof val === 'object') {
            val = val[0] || val['0'] || val.l?.[0] || Object.values(val).find(v => typeof v === 'string') || '';
        }
        if (typeof val !== 'string') return '';
        val = val.trim();
        if (!val) return '';
        // 有时 NGA avatar 字符串是多个地址以 tab 或空格拼接
        if (val.includes('\t')) val = val.split('\t')[0];
        if (val.startsWith('{') || val.startsWith('[')) {
            try {
                const parsed = JSON.parse(val);
                return resolveAvatarUrl(parsed, uid);
            } catch { /* ignore */ }
        }
        const shortMatch = val.match(/^\.a\/(\d+)_(\d+)\.(jpg|png|gif|webp\.jpg|webp)(\?\d+)?/i);
        if (shortMatch) {
            return `${AVATAR_BASE}/${uid2path(Number(shortMatch[1]))}/${shortMatch[1]}_${shortMatch[2]}.${shortMatch[3]}${shortMatch[4] || ''}`;
        }
        if (/^https?:\/\//i.test(val)) {
            return normalizeNgaAssetUrl(val).replace(/^http:\/\//i, 'https://');
        }
        if (val.startsWith('//')) return normalizeNgaAssetUrl('https:' + val);
        return '';
    }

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

    // =========================================================================
    // 5. Shadow DOM 样式系统（浅色 / 深色 / NGA 暖黄 三套主题）
    // =========================================================================
    const TABLET_CSS = `
        :host {
            all: initial;
            display: block;
            width: 100%;
            height: 100%;
            -webkit-font-smoothing: antialiased;
        }

        *, *::before, *::after {
            box-sizing: border-box;
        }

        /* ---------------- 三套主题色板变量 ---------------- */
        .app-shell,
        .app-shell[data-theme="light"] {
            --bg-sidebar: #f2f4f7;
            --bg-list: #f8f9fb;
            --bg-reader: #ffffff;
            --bg-card: #ffffff;
            --bg-subtle: #f1f3f6;
            --bg-quote: #f5f7fa;
            --bg-hover: rgba(15, 23, 42, 0.05);
            --bg-active: rgba(37, 99, 235, 0.10);
            --bg-elevated: #ffffff;
            --border: #e5e7eb;
            --border-strong: #d1d5db;
            --txt-primary: #111827;
            --txt-secondary: #4b5563;
            --txt-muted: #8b95a5;
            --accent: #2563eb;
            --accent-hover: #1d4ed8;
            --accent-fg: #ffffff;
            --accent-soft: rgba(37, 99, 235, 0.10);
            --danger: #dc2626;
            --title-red: #c81e1e;
            --title-blue: #1d4ed8;
            --title-green: #15803d;
            --title-orange: #c2410c;
            --shadow-pop: 0 12px 32px rgba(15, 23, 42, 0.14);
            --shadow-pill: 0 4px 16px rgba(15, 23, 42, 0.10);
            --smile-filter: none;
            color-scheme: light;
        }

        .app-shell[data-theme="dark"] {
            --bg-sidebar: #12151a;
            --bg-list: #171b21;
            --bg-reader: #1c2128;
            --bg-card: #222730;
            --bg-subtle: #252b35;
            --bg-quote: #232933;
            --bg-hover: rgba(255, 255, 255, 0.055);
            --bg-active: rgba(96, 165, 250, 0.15);
            --bg-elevated: #252b34;
            --border: #2b323d;
            --border-strong: #394250;
            --txt-primary: #e6edf3;
            --txt-secondary: #9ca7b6;
            --txt-muted: #6e7887;
            --accent: #58a6ff;
            --accent-hover: #79b8ff;
            --accent-fg: #0d1117;
            --accent-soft: rgba(88, 166, 255, 0.14);
            --danger: #f87171;
            --title-red: #ff7b72;
            --title-blue: #79c0ff;
            --title-green: #56d364;
            --title-orange: #ffa657;
            --shadow-pop: 0 14px 36px rgba(0, 0, 0, 0.50);
            --shadow-pill: 0 6px 20px rgba(0, 0, 0, 0.40);
            --smile-filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.72));
            color-scheme: dark;
        }

        .app-shell[data-theme="warm"] {
            --bg-sidebar: #ede0c2;
            --bg-list: #f6ecd5;
            --bg-reader: #fffdf7;
            --bg-card: #fffaf0;
            --bg-subtle: #efe3c7;
            --bg-quote: #f9f1de;
            --bg-hover: rgba(89, 24, 4, 0.055);
            --bg-active: rgba(154, 59, 18, 0.13);
            --bg-elevated: #fffcf4;
            --border: #dfd0af;
            --border-strong: #cbb78e;
            --txt-primary: #3b200c;
            --txt-secondary: #6c4d34;
            --txt-muted: #987b60;
            --accent: #9a3b12;
            --accent-hover: #7c2d0d;
            --accent-fg: #fffaf0;
            --accent-soft: rgba(154, 59, 18, 0.12);
            --danger: #b91c1c;
            --title-red: #b91c1c;
            --title-blue: #1e40af;
            --title-green: #166534;
            --title-orange: #b45309;
            --shadow-pop: 0 12px 32px rgba(67, 36, 12, 0.18);
            --shadow-pill: 0 4px 16px rgba(67, 36, 12, 0.14);
            --smile-filter: none;
            color-scheme: light;
        }

        /* 字号档位 */
        .app-shell[data-font="sm"] { --post-font: 14px; --list-font: 13.5px; }
        .app-shell[data-font="md"] { --post-font: 15.5px; --list-font: 14.5px; }
        .app-shell[data-font="lg"] { --post-font: 17.5px; --list-font: 15.5px; }

        .app-shell {
            display: flex;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: var(--bg-reader);
            color: var(--txt-primary);
            font-family: var(--font-sans, "Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif);
            font-size: 14px;
            font-weight: var(--fw-base, 700);
            line-height: 1.5;
            position: relative;
            user-select: text;
        }

        button, input, select, textarea {
            font: inherit;
            color: inherit;
        }

        /* 统一细滚动条 */
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb {
            background: rgba(128, 128, 128, 0.26);
            border-radius: 999px;
        }
        ::-webkit-scrollbar-thumb:hover {
            background: rgba(128, 128, 128, 0.45);
        }

        /* ---------------- 左栏：板块导航 + 左下角用户区 ---------------- */
        .pane-left {
            width: var(--left-w, 224px);
            min-width: 180px;
            max-width: 340px;
            flex: 0 0 auto;
            display: flex;
            flex-direction: column;
            background: var(--bg-sidebar);
            border-right: 1px solid var(--border);
            z-index: 30;
            transition: width 0.18s ease, transform 0.22s ease;
        }

        .app-shell.sidebar-collapsed .pane-left {
            width: 64px !important;
            min-width: 64px !important;
        }

        .left-header {
            height: 56px;
            min-height: 56px;
            max-height: 56px;
            padding: 0 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            border-bottom: 1px solid var(--border);
            flex-shrink: 0;
        }

        .brand {
            display: flex;
            align-items: center;
            gap: 7px;
            font-weight: var(--fw-ui, 700);
            font-size: 13.5px;
            letter-spacing: -0.01em;
            overflow: hidden;
            white-space: nowrap;
        }

        .brand-logo {
            width: 26px;
            height: 26px;
            border-radius: 7px;
            background: var(--accent);
            color: var(--accent-fg);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-weight: var(--fw-strong, 800);
            font-size: 13px;
            flex-shrink: 0;
        }

        .app-shell.sidebar-collapsed .brand-text,
        .app-shell.sidebar-collapsed .left-section-bar,
        .app-shell.sidebar-collapsed .board-meta,
        .app-shell.sidebar-collapsed .board-del,
        .app-shell.sidebar-collapsed .temp-board-actions,
        .app-shell.sidebar-collapsed .user-info,
        .app-shell.sidebar-collapsed .user-chevron {
            display: none !important;
        }

        .app-shell.sidebar-collapsed .left-header {
            justify-content: center;
            padding: 0 6px;
        }
        .app-shell.sidebar-collapsed .brand {
            display: none;
        }

        .icon-btn {
            appearance: none;
            border: 0;
            background: transparent;
            color: var(--txt-secondary);
            width: 32px;
            height: 32px;
            border-radius: 8px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: background 0.14s, color 0.14s;
        }
        .icon-btn:hover {
            background: var(--bg-hover);
            color: var(--txt-primary);
        }
        .icon-btn.active {
            background: var(--accent-soft);
            color: var(--accent);
        }

        .left-section-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 14px 6px;
            font-size: 11.5px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-muted);
            letter-spacing: 0.03em;
        }

        .text-action-btn {
            appearance: none;
            border: 0;
            background: transparent;
            color: var(--accent);
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            padding: 2px 6px;
            border-radius: 6px;
            cursor: pointer;
        }
        .text-action-btn:hover {
            background: var(--accent-soft);
        }

        .board-list {
            flex: 1 1 auto;
            overflow-y: auto;
            padding: 4px 8px 12px;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .board-item {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 10px;
            border-radius: 10px;
            cursor: pointer;
            color: var(--txt-primary);
            transition: background 0.13s ease;
            position: relative;
            user-select: none;
        }
        .board-item:hover {
            background: var(--bg-hover);
        }
        .board-item.active {
            background: var(--bg-active);
            color: var(--accent);
            font-weight: var(--fw-ui, 700);
        }
        .board-item.dragging {
            opacity: 0.45;
        }
        .board-item.drag-over {
            outline: 2px dashed var(--accent);
            outline-offset: -2px;
        }

        .board-badge {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            background: var(--bg-subtle);
            color: var(--txt-secondary);
            font-size: 11.5px;
            font-weight: var(--fw-ui, 700);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            border: 1px solid var(--border);
        }
        .board-item.active .board-badge {
            background: var(--accent);
            color: var(--accent-fg);
            border-color: transparent;
        }

        .app-shell.sidebar-collapsed .board-item {
            justify-content: center;
            padding: 8px 4px;
        }

        .board-meta {
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            flex-direction: column;
        }
        .board-name {
            font-size: 13.5px;
            line-height: 1.3;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .board-sub {
            font-size: 11px;
            color: var(--txt-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .board-del {
            appearance: none;
            border: 0;
            background: transparent;
            color: var(--txt-muted);
            width: 22px;
            height: 22px;
            border-radius: 6px;
            display: none;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 14px;
            flex-shrink: 0;
        }
        .board-item:hover .board-del,
        .board-list.editing .board-del {
            display: inline-flex;
        }
        .board-del:hover {
            background: rgba(220, 38, 38, 0.12);
            color: var(--danger);
        }

        .temp-board-actions {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .temp-pin-btn {
            appearance: none;
            border: 1px solid var(--accent);
            background: transparent;
            color: var(--accent);
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 999px;
            cursor: pointer;
            flex-shrink: 0;
        }
        .temp-pin-btn:hover {
            background: var(--accent);
            color: var(--accent-fg);
        }
        .temp-dismiss-btn {
            appearance: none;
            border: 0;
            background: transparent;
            color: var(--txt-muted);
            width: 22px;
            height: 22px;
            border-radius: 6px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 15px;
            line-height: 1;
            flex-shrink: 0;
        }
        .temp-dismiss-btn:hover {
            background: rgba(220, 38, 38, 0.12);
            color: var(--danger);
        }

        .collapsed-add-btn {
            display: none;
            margin: 6px auto 2px;
        }
        .app-shell.sidebar-collapsed .collapsed-add-btn {
            display: inline-flex;
        }

        /* 左下角用户菜单固定区 */
        .left-footer {
            border-top: 1px solid var(--border);
            padding: 8px;
            position: relative;
            flex-shrink: 0;
        }

        .user-trigger {
            width: 100%;
            appearance: none;
            border: 0;
            background: transparent;
            padding: 7px 8px;
            border-radius: 10px;
            display: flex;
            align-items: center;
            gap: 10px;
            cursor: pointer;
            text-align: left;
            transition: background 0.14s;
            position: relative;
        }
        .user-trigger:hover {
            background: var(--bg-hover);
        }
        .app-shell.sidebar-collapsed .user-trigger {
            justify-content: center;
            padding: 6px 0;
        }

        .avatar-wrap {
            position: relative;
            width: 34px;
            height: 34px;
            border-radius: 50%;
            background: var(--bg-subtle);
            border: 1px solid var(--border);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-weight: var(--fw-ui, 700);
            font-size: 13px;
            color: var(--txt-secondary);
            flex-shrink: 0;
            overflow: visible;
        }
        .avatar-wrap img {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            object-fit: cover;
            display: block;
        }
        .noti-dot {
            position: absolute;
            top: -2px;
            right: -2px;
            min-width: 16px;
            height: 16px;
            padding: 0 4px;
            border-radius: 999px;
            background: var(--danger);
            color: #fff;
            font-size: 10px;
            font-weight: var(--fw-ui, 700);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 2px solid var(--bg-sidebar);
        }

        .user-info {
            flex: 1 1 auto;
            min-width: 0;
        }
        .user-name {
            font-size: 13px;
            font-weight: var(--fw-ui, 700);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .user-status {
            font-size: 11px;
            color: var(--txt-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .user-chevron {
            color: var(--txt-muted);
            font-size: 12px;
        }

        /* 左下角弹出菜单 */
        .user-popover {
            position: absolute;
            left: 8px;
            bottom: calc(100% + 6px);
            width: max(232px, calc(100% - 16px));
            min-width: 232px;
            max-height: calc(100vh - 76px);
            overflow-y: auto;
            background: var(--bg-elevated);
            border: 1px solid var(--border-strong);
            border-radius: 14px;
            box-shadow: var(--shadow-pop);
            padding: 8px;
            z-index: 120;
            display: none;
            flex-direction: column;
            gap: 3px;
        }
        .app-shell.sidebar-collapsed .user-popover {
            width: 240px;
        }
        .user-popover.open {
            display: flex;
        }

        .pop-group-label {
            padding: 5px 10px 1px;
            font-size: 11px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-muted);
        }

        .seg-control {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 3px;
            padding: 3px;
            background: var(--bg-subtle);
            border-radius: 9px;
            margin: 2px 4px 3px;
        }
        .seg-control.cols-5 {
            grid-template-columns: repeat(5, 1fr);
            gap: 2px;
        }
        .seg-btn {
            appearance: none;
            border: 0;
            background: transparent;
            padding: 5px 4px;
            border-radius: 7px;
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            white-space: nowrap;
            cursor: pointer;
            transition: background 0.14s, color 0.14s;
        }
        .seg-control.cols-5 .seg-btn {
            padding: 5px 1px;
            font-size: 11px;
        }
        .seg-btn.active {
            background: var(--bg-card);
            color: var(--accent);
            font-weight: var(--fw-strong, 800);
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        }

        .pop-select-wrap {
            margin: 2px 4px 3px;
            display: flex;
            flex-direction: column;
            gap: 5px;
        }
        .pop-select {
            width: 100%;
            height: 31px;
            padding: 0 8px;
            border-radius: 8px;
            border: 1px solid var(--border-strong);
            background: var(--bg-subtle);
            color: var(--txt-primary);
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            outline: none;
            cursor: pointer;
        }
        .pop-select:focus {
            border-color: var(--accent);
        }
        .custom-font-row {
            display: none;
            align-items: center;
            gap: 4px;
        }
        .custom-font-row.open {
            display: flex;
        }
        .pop-input {
            flex: 1 1 auto;
            min-width: 0;
            height: 29px;
            padding: 0 8px;
            border-radius: 7px;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            color: var(--txt-primary);
            font-size: 12px;
            outline: none;
        }
        .pop-input:focus {
            border-color: var(--accent);
        }
        .pop-mini-btn {
            appearance: none;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            color: var(--accent);
            height: 29px;
            padding: 0 7px;
            border-radius: 7px;
            font-size: 11.5px;
            font-weight: var(--fw-ui, 700);
            white-space: nowrap;
            cursor: pointer;
            flex-shrink: 0;
        }
        .pop-mini-btn:hover {
            background: var(--bg-hover);
        }

        .pop-item {
            appearance: none;
            border: 0;
            background: transparent;
            width: 100%;
            padding: 8px 10px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            white-space: nowrap;
            font-size: 13px;
            cursor: pointer;
            text-align: left;
            color: var(--txt-primary);
        }
        .pop-item:hover {
            background: var(--bg-hover);
        }
        .pop-item.active {
            background: var(--accent-soft);
            color: var(--accent);
            font-weight: var(--fw-ui, 700);
        }
        .pop-divider {
            height: 1px;
            background: var(--border);
            margin: 4px 2px;
        }
        .checkin-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            width: 100%;
            padding-right: 4px;
        }
        .checkin-main-btn {
            appearance: none;
            border: 0;
            background: transparent;
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            padding: 7px 10px;
            border-radius: 8px;
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            justify-content: center;
            gap: 3px;
            white-space: nowrap;
            font-size: 13px;
            cursor: pointer;
            text-align: left;
            color: var(--txt-primary);
        }
        .checkin-main-btn:hover {
            background: var(--bg-hover);
        }
        .checkin-badge {
            font-size: 11px;
            font-weight: var(--fw-ui, 700);
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--accent-soft);
            color: var(--accent);
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .checkin-badge.is-done {
            background: rgba(22, 163, 74, 0.14);
            color: var(--title-green);
        }
        .checkin-auto-btn {
            appearance: none;
            border: 1px solid var(--border);
            background: var(--bg-subtle);
            color: var(--txt-muted);
            padding: 4px 8px;
            border-radius: 7px;
            font-size: 11px;
            font-weight: var(--fw-ui, 700);
            cursor: pointer;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .checkin-auto-btn:hover {
            border-color: var(--border-strong);
            color: var(--txt-primary);
        }
        .checkin-auto-btn.active {
            border-color: rgba(37, 99, 235, 0.32);
            background: var(--accent-soft);
            color: var(--accent);
        }

        /* ---------------- 列宽拖拽分隔条 ---------------- */
        .col-resizer {
            width: 5px;
            margin: 0 -2px;
            cursor: col-resize;
            z-index: 25;
            position: relative;
            flex-shrink: 0;
        }
        .col-resizer::after {
            content: '';
            position: absolute;
            top: 0;
            bottom: 0;
            left: 2px;
            width: 1px;
            background: transparent;
            transition: background 0.15s;
        }
        .col-resizer:hover::after,
        .col-resizer.dragging::after {
            background: var(--accent);
            width: 2px;
        }
        .app-shell.sidebar-collapsed #resizer-left {
            display: none;
        }

        /* ---------------- 中栏：主题列表 ---------------- */
        .pane-mid {
            width: var(--mid-w, 390px);
            min-width: 280px;
            max-width: 640px;
            flex: 0 0 auto;
            display: flex;
            flex-direction: column;
            background: var(--bg-list);
            border-right: 1px solid var(--border);
            position: relative;
            z-index: 15;
        }

        .mid-header {
            height: 56px;
            min-height: 56px;
            max-height: 56px;
            padding: 0 12px;
            display: flex;
            align-items: center;
            gap: 8px;
            border-bottom: 1px solid var(--border);
            flex-shrink: 0;
        }

        .drawer-toggle {
            display: none;
        }

        .mid-title-wrap {
            flex: 1 1 auto;
            min-width: 0;
        }
        .mid-title {
            font-size: 15px;
            font-weight: var(--fw-ui, 700);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .mid-subtitle {
            font-size: 11px;
            color: var(--txt-muted);
        }

        .pill-btn {
            appearance: none;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            color: var(--txt-primary);
            height: 30px;
            padding: 0 11px;
            border-radius: 999px;
            font-size: 12.5px;
            font-weight: var(--fw-ui, 700);
            display: inline-flex;
            align-items: center;
            gap: 5px;
            cursor: pointer;
            flex-shrink: 0;
            transition: background 0.14s, border-color 0.14s, color 0.14s;
        }
        .pill-btn:hover {
            background: var(--bg-hover);
        }
        .pill-btn.primary {
            background: var(--accent);
            border-color: var(--accent);
            color: var(--accent-fg);
        }
        .pill-btn.primary:hover {
            background: var(--accent-hover);
        }
        .pill-btn.active {
            background: var(--accent-soft);
            border-color: var(--accent);
            color: var(--accent);
        }

        /* 版面内搜索栏 */
        .mid-search-bar {
            padding: 8px 12px;
            border-bottom: 1px solid var(--border);
            display: none;
            align-items: center;
            gap: 6px;
            background: var(--bg-subtle);
        }
        .mid-search-bar.open {
            display: flex;
        }
        .input-box {
            flex: 1 1 auto;
            min-width: 0;
            height: 32px;
            padding: 0 10px;
            border-radius: 8px;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            outline: none;
            font-size: 13px;
        }
        .input-box:focus {
            border-color: var(--accent);
        }

        /* 子版块与合集横向胶囊条 */
        .subforum-strip {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px 12px;
            overflow-x: auto;
            border-bottom: 1px solid var(--border);
            flex-shrink: 0;
        }
        .subforum-strip:empty {
            display: none;
        }
        .sub-chip {
            appearance: none;
            border: 1px solid var(--border);
            background: var(--bg-card);
            color: var(--txt-secondary);
            padding: 4px 10px;
            border-radius: 999px;
            font-size: 12px;
            white-space: nowrap;
            cursor: pointer;
            flex-shrink: 0;
        }
        .sub-chip:hover {
            border-color: var(--accent);
            color: var(--txt-primary);
        }
        .sub-chip.active {
            background: var(--accent);
            border-color: var(--accent);
            color: var(--accent-fg);
            font-weight: var(--fw-ui, 700);
        }

        /* 置顶与版头折叠区 */
        .pinned-box {
            border-bottom: 1px solid var(--border);
            background: var(--bg-subtle);
            flex-shrink: 0;
        }
        .pinned-toggle {
            width: 100%;
            appearance: none;
            border: 0;
            background: transparent;
            padding: 7px 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            cursor: pointer;
        }
        .pinned-toggle:hover {
            color: var(--txt-primary);
        }
        .pinned-list {
            display: none;
            border-top: 1px solid var(--border);
            max-height: 220px;
            overflow-y: auto;
        }
        .pinned-box.expanded .pinned-list {
            display: block;
        }
        .pinned-row {
            padding: 7px 12px;
            font-size: 12.5px;
            border-bottom: 1px solid var(--border);
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .pinned-row:last-child { border-bottom: 0; }
        .pinned-row:hover { background: var(--bg-hover); }

        /* 主题列表滚动容器 */
        .thread-scroll {
            flex: 1 1 auto;
            overflow-y: auto;
            padding: 6px 8px 64px;
        }

        .thread-card {
            padding: 11px 12px;
            margin-bottom: 4px;
            border-radius: 10px;
            cursor: pointer;
            border: 1px solid transparent;
            transition: background 0.12s, border-color 0.12s;
            position: relative;
        }
        .thread-card:hover {
            background: var(--bg-hover);
        }
        .thread-card.is-read .thread-title {
            color: var(--txt-secondary);
            opacity: 0.78;
        }
        .thread-card.active {
            background: var(--bg-active);
            border-color: rgba(37, 99, 235, 0.22);
        }
        .app-shell[data-theme="warm"] .thread-card.active {
            border-color: rgba(154, 59, 18, 0.28);
        }
        .thread-card.active .thread-title {
            opacity: 1;
        }

        .thread-line1 {
            font-size: var(--list-font, 14.5px);
            line-height: 1.45;
            margin-bottom: 6px;
            word-break: break-word;
        }

        .topic-tag {
            display: inline-block;
            padding: 1px 6px;
            margin-right: 5px;
            border-radius: 5px;
            font-size: 11.5px;
            font-weight: var(--fw-ui, 700);
            background: var(--bg-subtle);
            color: var(--txt-secondary);
            vertical-align: baseline;
        }

        .thread-title {
            color: var(--txt-primary);
            font-weight: var(--fw-base, 700);
        }
        .thread-title.is-bold { font-weight: var(--fw-heavy, 900); }
        .thread-title.c-red { color: var(--title-red); }
        .thread-title.c-blue { color: var(--title-blue); }
        .thread-title.c-green { color: var(--title-green); }
        .thread-title.c-orange { color: var(--title-orange); }

        .thread-line2 {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
            color: var(--txt-muted);
        }
        .thread-meta-left {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }
        .thread-meta-right {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .stat-pill {
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--bg-subtle);
            color: var(--txt-secondary);
            font-size: 11.5px;
            font-weight: var(--fw-ui, 700);
        }
        .stat-pill.up {
            color: var(--accent);
            background: var(--accent-soft);
        }

        .page-divider {
            text-align: center;
            font-size: 11.5px;
            color: var(--txt-muted);
            padding: 10px 0;
            user-select: none;
        }

        /* 提醒信息（回帖 / 评论 / @提及 / 赞踩 / 私信提醒）卡片 */
        .noti-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 6px;
            padding: 4px 6px 8px;
        }
        .noti-toolbar-left {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 5px;
        }
        .thread-reply-excerpt {
            font-size: 12px;
            color: var(--txt-secondary);
            background: var(--bg-subtle);
            border-radius: 6px;
            padding: 4px 8px;
            margin-bottom: 6px;
            line-height: 1.4;
            word-break: break-word;
        }
        .noti-card {
            background: var(--bg-card);
            border: 1px solid var(--border);
            border-radius: 12px;
            padding: 11px 13px;
            margin-bottom: 8px;
            cursor: pointer;
            transition: background 0.14s, border-color 0.14s, transform 0.1s;
        }
        .noti-card:hover {
            background: var(--bg-hover);
            border-color: var(--border-strong);
        }
        .noti-card.active {
            background: var(--bg-active);
            border-color: rgba(37, 99, 235, 0.25);
        }
        .noti-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12.5px;
            color: var(--txt-secondary);
            margin-bottom: 6px;
        }
        .noti-top-left {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            flex-wrap: wrap;
        }
        .noti-badge {
            display: inline-flex;
            align-items: center;
            padding: 1px 6px;
            border-radius: 5px;
            font-size: 11px;
            font-weight: var(--fw-ui, 700);
            background: var(--accent-soft);
            color: var(--accent);
            flex-shrink: 0;
        }
        .noti-badge.c-green {
            background: rgba(22, 163, 74, 0.14);
            color: var(--title-green);
        }
        .noti-badge.c-orange {
            background: rgba(217, 119, 6, 0.14);
            color: var(--title-orange);
        }
        .noti-badge.c-red {
            background: rgba(220, 38, 38, 0.14);
            color: var(--title-red);
        }
        .noti-uname {
            font-weight: var(--fw-strong, 800);
            color: var(--txt-primary);
        }
        .noti-subject {
            font-size: var(--list-font, 14px);
            font-weight: var(--fw-base, 700);
            color: var(--txt-primary);
            line-height: 1.42;
            margin-bottom: 7px;
            word-break: break-word;
        }
        .noti-foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11.5px;
            color: var(--txt-muted);
        }
        .noti-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        /* ---------------- 右栏：正文阅读器 ---------------- */
        .pane-right {
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            flex-direction: column;
            background: var(--bg-reader);
            position: relative;
            z-index: 10;
        }

        .right-header {
            height: 56px;
            min-height: 56px;
            max-height: 56px;
            padding: 0 16px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            border-bottom: 1px solid var(--border);
            flex-shrink: 0;
        }

        .mobile-back-btn {
            display: none;
        }

        .right-title-box {
            flex: 1 1 auto;
            min-width: 0;
        }
        .right-subject {
            font-size: 15px;
            font-weight: var(--fw-ui, 700);
            line-height: 1.25;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .right-submeta {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-top: 2px;
            font-size: 11.5px;
            line-height: 1.2;
            color: var(--txt-muted);
            white-space: nowrap;
        }
        .board-chip {
            cursor: pointer;
            color: var(--accent);
            font-weight: var(--fw-ui, 700);
        }
        .board-chip:hover { text-decoration: underline; }

        .right-actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }

        .reader-scroll {
            flex: 1 1 auto;
            overflow-y: auto;
            padding: 16px 22px 76px;
        }

        .reader-inner {
            max-width: 880px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 14px;
        }

        .empty-state {
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            color: var(--txt-muted);
            gap: 10px;
            padding: 24px;
            text-align: center;
        }
        .empty-icon {
            font-size: 38px;
            opacity: 0.45;
        }

        /* 楼层卡片 */
        .floor-card {
            background: var(--bg-card);
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 16px 18px;
            transition: box-shadow 0.2s, border-color 0.2s;
        }
        .floor-card.is-op-floor {
            border-color: var(--border-strong);
        }
        .floor-card.flash-highlight {
            border-color: var(--accent);
            box-shadow: 0 0 0 3px var(--accent-soft);
        }

        .floor-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 12px;
        }
        .floor-author {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
        }
        .floor-avatar {
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: var(--bg-subtle);
            border: 1px solid var(--border);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            overflow: hidden;
            flex-shrink: 0;
        }
        .floor-avatar img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        .floor-author-meta {
            min-width: 0;
        }
        .floor-uname-row {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
        }
        .floor-uname {
            font-weight: var(--fw-ui, 700);
            font-size: 14px;
            cursor: pointer;
            border-radius: 4px;
            transition: color 0.14s;
        }
        .floor-uname:hover,
        .thread-author-chip:hover,
        .noti-uname[data-user-uid]:hover,
        .comment-author[data-user-uid]:hover {
            color: var(--accent);
            text-decoration: underline;
        }
        .floor-avatar[data-user-uid] {
            cursor: pointer;
        }
        .thread-author-chip {
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
        .user-remark-tag {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 1px 6px;
            border-radius: 5px;
            font-size: 11px;
            line-height: 1.35;
            font-weight: var(--fw-ui, 700);
            background: rgba(217, 119, 6, 0.14);
            color: var(--title-orange);
            border: 1px solid rgba(217, 119, 6, 0.32);
            cursor: pointer;
            flex-shrink: 0;
            max-width: 180px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .user-remark-tag:hover {
            background: rgba(217, 119, 6, 0.22);
        }
        .badge-op {
            padding: 1px 6px;
            border-radius: 5px;
            background: var(--accent-soft);
            color: var(--accent);
            font-size: 11px;
            font-weight: var(--fw-ui, 700);
        }
        .floor-card.is-blocked-floor {
            padding: 10px 15px;
            background: var(--bg-subtle);
            border: 1px dashed var(--border-strong);
        }
        .floor-card.is-blocked-floor > summary {
            list-style: none;
            cursor: pointer;
            user-select: none;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            font-size: 12.5px;
            color: var(--txt-muted);
        }
        .floor-card.is-blocked-floor > summary::-webkit-details-marker {
            display: none;
        }
        .blocked-summary-left {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            flex-wrap: wrap;
        }
        .blocked-uname {
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            cursor: pointer;
        }
        .blocked-uname:hover {
            color: var(--accent);
            text-decoration: underline;
        }
        .blocked-floor-body {
            margin-top: 12px;
            padding-top: 12px;
            border-top: 1px dashed var(--border-strong);
        }
        .comment-item.is-blocked-comment > summary {
            list-style: none;
            cursor: pointer;
            font-size: 12px;
            color: var(--txt-muted);
        }
        .comment-item.is-blocked-comment > summary::-webkit-details-marker {
            display: none;
        }

        /* ---------------- 指向用户名：用户信息悬浮卡片 (复刻原版四宫格 + 备注与屏蔽) ---------------- */
        .user-hover-card {
            position: fixed;
            z-index: 280;
            width: 336px;
            max-width: calc(100vw - 20px);
            background: var(--bg-elevated);
            border: 1px solid var(--border-strong);
            border-radius: 12px;
            box-shadow: var(--shadow-pop);
            padding: 12px 13px;
            display: none;
            flex-direction: column;
            gap: 9px;
            color: var(--txt-primary);
        }
        .user-hover-card.open {
            display: flex;
        }
        .ucard-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .ucard-header-left {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            flex-wrap: wrap;
        }
        .ucard-char-badge {
            width: 24px;
            height: 24px;
            border-radius: 5px;
            background: #172a3a;
            color: #fff;
            font-size: 13px;
            font-weight: var(--fw-strong, 800);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            overflow: hidden;
        }
        .ucard-char-badge img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        .ucard-uname {
            font-size: 14.5px;
            font-weight: var(--fw-strong, 800);
            color: var(--txt-primary);
            word-break: break-all;
        }
        .ucard-uid-pill {
            appearance: none;
            border: 0;
            padding: 1px 7px;
            border-radius: 5px;
            background: #7c776f;
            color: #fff;
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            cursor: pointer;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }
        .ucard-uid-pill:hover {
            opacity: 0.88;
        }
        .ucard-lou-pill {
            padding: 1px 7px;
            border-radius: 5px;
            background: #591d0f;
            color: #fff;
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            flex-shrink: 0;
        }
        .ucard-stat-box {
            padding: 8px 10px;
            border-radius: 8px;
            background: var(--bg-subtle);
            border: 1px solid var(--border);
        }
        .ucard-rep-track {
            height: 8px;
            border: 1px solid var(--border-strong);
            padding: 1px;
            background: var(--bg-card);
            margin-bottom: 8px;
            display: flex;
            align-items: center;
        }
        .ucard-rep-fill {
            height: 100%;
            background: #6495b5;
            transition: width 0.2s ease;
        }
        .ucard-rep-fill.is-neg {
            background: var(--danger);
        }
        .ucard-stat-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 5px 10px;
            font-size: 13px;
            line-height: 1.38;
        }
        .ucard-stat-item {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .ucard-stat-label {
            color: var(--txt-secondary);
            font-weight: var(--fw-ui, 700);
        }
        .ucard-stat-val {
            color: var(--txt-muted);
            font-weight: var(--fw-base, 600);
        }
        .ucard-extra-line {
            margin-top: 5px;
            padding-top: 5px;
            border-top: 1px dashed var(--border);
            font-size: 11.5px;
            color: var(--txt-muted);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .ucard-remark-form {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .ucard-remark-input {
            flex: 1 1 auto;
            min-width: 0;
            height: 29px;
            padding: 0 9px;
            border-radius: 7px;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            color: var(--txt-primary);
            font-size: 12px;
            outline: none;
        }
        .ucard-remark-input:focus {
            border-color: var(--accent);
        }
        .ucard-actions {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            padding-top: 2px;
        }
        .pill-btn.danger-outline {
            color: var(--danger);
            border-color: rgba(220, 38, 38, 0.35);
            background: rgba(220, 38, 38, 0.06);
        }
        .pill-btn.danger-outline.is-blocked {
            background: var(--danger);
            color: #fff;
            border-color: var(--danger);
        }
        .u-manage-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .u-manage-row {
            padding: 9px 12px;
            border-radius: 10px;
            border: 1px solid var(--border);
            background: var(--bg-card);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
        }
        .u-manage-meta {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            flex-wrap: wrap;
        }
        .floor-sub {
            font-size: 11.5px;
            color: var(--txt-muted);
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .floor-right-meta {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .floor-num {
            font-size: 12px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-muted);
            padding: 2px 7px;
            border-radius: 6px;
            background: var(--bg-subtle);
        }
        .mini-btn {
            appearance: none;
            border: 0;
            background: transparent;
            color: var(--txt-muted);
            font-size: 12px;
            padding: 3px 7px;
            border-radius: 6px;
            cursor: pointer;
        }
        .mini-btn:hover {
            background: var(--bg-hover);
            color: var(--txt-primary);
        }

        /* ---------------- 正文 BBCode 富文本样式 ---------------- */
        .reader-topic-heading {
            margin: 0;
            padding: 2px 4px 2px;
            font-size: 18px;
            font-weight: var(--fw-strong, 800);
            line-height: 1.45;
            color: var(--txt-primary);
            word-break: break-word;
        }

        .floor-body {
            font-size: var(--post-font, 15.5px);
            line-height: 1.72;
            color: var(--txt-primary);
            word-wrap: break-word;
            overflow-wrap: anywhere;
        }
        .floor-body strong,
        .floor-body b {
            font-weight: var(--fw-heavy, 900);
        }
        .bb-uid {
            color: var(--accent);
            font-weight: var(--fw-strong, 800);
        }
        .floor-subject-line {
            font-weight: var(--fw-ui, 700);
            font-size: 1.05em;
            margin-bottom: 8px;
        }

        .bb-quote {
            margin: 10px 0;
            padding: 10px 14px;
            border-left: 3px solid var(--accent);
            background: var(--bg-quote);
            border-radius: 0 10px 10px 0;
            font-size: 0.93em;
            color: var(--txt-secondary);
        }
        .bb-quote-link {
            color: var(--accent);
            text-decoration: none;
            font-weight: var(--fw-ui, 700);
            cursor: pointer;
        }
        .bb-quote-link:hover { text-decoration: underline; }

        .bb-collapse {
            margin: 10px 0;
            border: 1px solid var(--border-strong);
            border-radius: 10px;
            background: var(--bg-subtle);
            overflow: hidden;
        }
        .bb-collapse > summary {
            padding: 8px 13px;
            font-size: 0.92em;
            font-weight: var(--fw-ui, 700);
            cursor: pointer;
            user-select: none;
            color: var(--accent);
        }
        .bb-collapse-body {
            padding: 10px 14px;
            border-top: 1px solid var(--border);
            background: var(--bg-card);
        }

        .bb-img {
            display: inline-block;
            max-width: 100%;
            max-height: 460px;
            width: auto;
            height: auto;
            border-radius: 8px;
            margin: 6px 0;
            cursor: zoom-in;
            border: 1px solid var(--border);
            background: var(--bg-subtle);
            vertical-align: middle;
        }

        .bb-video-wrap {
            position: relative;
            display: inline-block;
            max-width: 100%;
            margin: 6px 0;
            vertical-align: middle;
            line-height: 0;
        }
        .bb-video {
            display: block;
            max-width: 100%;
            max-height: 460px;
            width: auto;
            height: auto;
            border-radius: 8px;
            border: 1px solid var(--border);
            background: #0f1115;
        }
        .bb-video-wrap.is-gif-video .bb-video {
            cursor: zoom-in;
        }
        .bb-media-badge {
            position: absolute;
            top: 8px;
            left: 8px;
            z-index: 2;
            padding: 2px 7px;
            border-radius: 999px;
            background: rgba(15, 18, 24, 0.74);
            color: #fff;
            font-size: 11px;
            line-height: 1.3;
            font-weight: var(--fw-ui, 700);
            letter-spacing: 0.02em;
            pointer-events: none;
            backdrop-filter: blur(4px);
        }
        .bb-video-open-btn {
            position: absolute;
            top: 8px;
            right: 8px;
            z-index: 2;
            appearance: none;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(15, 18, 24, 0.76);
            color: #fff;
            padding: 3px 9px;
            border-radius: 999px;
            font-size: 11.5px;
            line-height: 1.35;
            font-weight: var(--fw-ui, 700);
            cursor: pointer;
            backdrop-filter: blur(4px);
            transition: background 0.14s ease;
        }
        .bb-video-open-btn:hover {
            background: rgba(15, 18, 24, 0.94);
        }

        .bb-smile {
            height: 28px;
            width: auto;
            vertical-align: -6px;
            margin: 0 2px;
            filter: var(--smile-filter);
        }

        .bb-code {
            margin: 10px 0;
            padding: 12px 14px;
            border-radius: 9px;
            background: var(--bg-subtle);
            border: 1px solid var(--border);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.88em;
            overflow-x: auto;
            white-space: pre-wrap;
        }

        .bb-table-wrap {
            overflow-x: auto;
            margin: 10px 0;
        }
        .bb-table {
            border-collapse: collapse;
            width: 100%;
            font-size: 0.93em;
        }
        .bb-table td {
            border: 1px solid var(--border-strong);
            padding: 7px 10px;
            vertical-align: top;
        }

        .bb-list {
            margin: 6px 0 6px 20px;
            padding: 0;
        }
        .bb-dice {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 2px 9px;
            border-radius: 6px;
            background: var(--accent-soft);
            color: var(--accent);
            font-weight: var(--fw-ui, 700);
            font-size: 0.9em;
        }
        .bb-link {
            color: var(--accent);
            text-decoration: none;
        }
        .bb-link:hover { text-decoration: underline; }
        .bb-del { text-decoration: line-through; opacity: 0.72; }

        /* 贴条 / 热评区 */
        .floor-comments {
            margin-top: 12px;
            padding-top: 10px;
            border-top: 1px dashed var(--border);
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .comment-item {
            padding: 7px 10px;
            border-radius: 8px;
            background: var(--bg-subtle);
            font-size: 13px;
        }
        .comment-author {
            font-weight: var(--fw-ui, 700);
            color: var(--accent);
            margin-right: 6px;
        }

        /* 楼层底部：点赞 / 点踩 / 修改记录 */
        .floor-foot {
            margin-top: 14px;
            padding-top: 10px;
            border-top: 1px solid var(--border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
        }
        .vote-group {
            display: inline-flex;
            align-items: center;
            border-radius: 999px;
            border: 1px solid var(--border-strong);
            background: var(--bg-subtle);
            overflow: hidden;
        }
        .vote-btn {
            appearance: none;
            border: 0;
            background: transparent;
            padding: 4px 11px;
            font-size: 12.5px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: background 0.14s, color 0.14s;
        }
        .vote-btn:hover {
            background: var(--bg-hover);
            color: var(--txt-primary);
        }
        .vote-btn.voted-up {
            background: var(--accent-soft);
            color: var(--accent);
        }
        .vote-btn.voted-down {
            background: rgba(220, 38, 38, 0.12);
            color: var(--danger);
        }
        .vote-sep {
            width: 1px;
            height: 16px;
            background: var(--border-strong);
        }
        .alter-note {
            font-size: 11.5px;
            color: var(--txt-muted);
        }

        /* ---------------- 悬浮页码与快速跳页胶囊 ---------------- */
        .floating-pager {
            position: absolute;
            left: 50%;
            bottom: 14px;
            transform: translateX(-50%);
            z-index: 20;
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 4px 6px;
            border-radius: 999px;
            background: var(--bg-elevated);
            border: 1px solid var(--border-strong);
            box-shadow: var(--shadow-pill);
            font-size: 12px;
        }
        .floating-pager[hidden] { display: none !important; }
        .pager-pill-btn {
            appearance: none;
            border: 0;
            background: transparent;
            padding: 4px 9px;
            border-radius: 999px;
            cursor: pointer;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
            white-space: nowrap;
        }
        .pager-pill-btn:hover {
            background: var(--bg-hover);
            color: var(--txt-primary);
        }

        .pager-pop {
            position: absolute;
            bottom: calc(100% + 8px);
            left: 50%;
            transform: translateX(-50%);
            background: var(--bg-elevated);
            border: 1px solid var(--border-strong);
            border-radius: 12px;
            box-shadow: var(--shadow-pop);
            padding: 10px;
            display: none;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
        }
        .pager-pop.open { display: flex; }
        .pager-input {
            width: 64px;
            height: 28px;
            padding: 0 8px;
            border-radius: 7px;
            border: 1px solid var(--border-strong);
            background: var(--bg-card);
            text-align: center;
            font-size: 12.5px;
        }

        /* ---------------- 模态框（板块添加 / 原版发帖 / 灯箱） ---------------- */
        .modal-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.52);
            backdrop-filter: blur(2px);
            z-index: 200;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .modal-backdrop.open {
            display: flex;
        }
        .modal-card {
            width: min(640px, 94vw);
            max-height: 86vh;
            background: var(--bg-elevated);
            border: 1px solid var(--border-strong);
            border-radius: 16px;
            box-shadow: var(--shadow-pop);
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .modal-card.compact {
            width: min(460px, 94vw);
        }
        .modal-card.large {
            width: min(940px, 95vw);
            height: min(760px, 88vh);
        }
        .settings-modal-body {
            gap: 16px;
        }
        .settings-section {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .settings-section .seg-control {
            margin: 0;
        }
        .settings-label {
            font-size: 12.5px;
            font-weight: var(--fw-ui, 700);
            color: var(--txt-secondary);
        }
        .modal-card.login-mode {
            width: min(400px, 94vw);
            height: min(740px, 90vh);
            transition: width 0.2s ease;
        }
        .modal-card.login-mode.login-wide {
            width: min(700px, 95vw);
        }
        .modal-head {
            padding: 13px 18px;
            border-bottom: 1px solid var(--border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            flex-shrink: 0;
        }
        .modal-title {
            font-size: 15px;
            font-weight: var(--fw-ui, 700);
        }
        .modal-body {
            padding: 16px 18px;
            overflow-y: auto;
            flex: 1 1 auto;
            display: flex;
            flex-direction: column;
            gap: 14px;
        }

        .preset-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
            gap: 8px;
        }
        .preset-card {
            padding: 9px 11px;
            border-radius: 10px;
            border: 1px solid var(--border);
            background: var(--bg-card);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            cursor: pointer;
        }
        .preset-card:hover {
            border-color: var(--accent);
        }
        .preset-card.added {
            opacity: 0.62;
        }

        .native-iframe {
            width: 100%;
            height: 100%;
            border: 0;
            background: #fff8e7;
        }

        /* 全屏图片灯箱（全视口自由缩放与拖拽平移） */
        .lightbox {
            position: fixed;
            inset: 0;
            background: rgba(10, 12, 16, 0.90);
            z-index: 300;
            display: none;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            user-select: none;
        }
        .lightbox.open { display: flex; }
        .lightbox-img-wrap {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            position: relative;
        }
        .lightbox-img,
        .lightbox-video {
            max-width: 92vw;
            max-height: 85vh;
            width: auto;
            height: auto;
            object-fit: contain;
            border-radius: 6px;
            box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
            transform-origin: center center;
            transition: transform 0.12s ease-out;
            will-change: transform;
            -webkit-user-drag: none;
        }
        .lightbox-img {
            cursor: zoom-in;
        }
        .lightbox-video {
            background: #000;
            outline: none;
        }
        .lightbox-img[hidden],
        .lightbox-video[hidden] {
            display: none !important;
        }
        .lightbox-img.zoomed,
        .lightbox-video.zoomed {
            cursor: grab;
        }
        .lightbox-img.dragging,
        .lightbox-video.dragging {
            cursor: grabbing;
            transition: none !important;
        }
        .lightbox-close-top {
            position: absolute;
            top: 18px;
            right: 20px;
            z-index: 6;
            appearance: none;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.18);
            background: rgba(24, 28, 36, 0.78);
            color: #f9fafb;
            font-size: 18px;
            line-height: 1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            backdrop-filter: blur(8px);
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.38);
            transition: background 0.15s ease, transform 0.15s ease;
        }
        .lightbox-close-top:hover {
            background: rgba(220, 38, 38, 0.82);
            border-color: rgba(255, 255, 255, 0.3);
            transform: scale(1.06);
        }
        .lightbox-status {
            position: absolute;
            top: 16px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 5;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 14px;
            border-radius: 999px;
            background: rgba(24, 28, 36, 0.82);
            border: 1px solid rgba(255, 255, 255, 0.14);
            backdrop-filter: blur(8px);
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
            color: #e5e7eb;
            font-size: 12px;
            font-weight: var(--fw-ui, 600);
            white-space: nowrap;
            pointer-events: none;
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.45s ease, visibility 0.45s ease;
        }
        .lightbox-status.show {
            opacity: 1;
            visibility: visible;
        }
        .lightbox-bar {
            position: absolute;
            bottom: 20px;
            z-index: 5;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-wrap: wrap;
            max-width: calc(100vw - 24px);
            gap: 6px;
            padding: 6px 14px;
            border-radius: 999px;
            background: rgba(24, 28, 36, 0.86);
            border: 1px solid rgba(255, 255, 255, 0.12);
            backdrop-filter: blur(8px);
            box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
            color: #f3f4f6;
            font-size: 13px;
        }
        .lb-nav-group {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .lb-counter {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 82px;
            text-align: center;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .lb-sep {
            opacity: 0.32;
            user-select: none;
            pointer-events: none;
        }
        .lb-btn {
            appearance: none;
            border: 0;
            background: transparent;
            color: #fff;
            padding: 4px 8px;
            border-radius: 6px;
            cursor: pointer;
            font-weight: var(--fw-ui, 700);
            white-space: nowrap;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            font-size: 12.5px;
            flex-shrink: 0;
        }
        .lb-btn:hover { background: rgba(255, 255, 255, 0.16); }
        .lb-btn.is-disabled {
            opacity: 0.42;
        }
        .lb-floor-btn {
            background: rgba(255, 255, 255, 0.12);
            min-width: 96px;
            font-variant-numeric: tabular-nums;
        }
        .lb-floor-btn:hover {
            background: rgba(255, 255, 255, 0.24);
        }
        .lb-zoom-val {
            min-width: 52px;
            font-variant-numeric: tabular-nums;
        }
        .lb-orig-btn {
            min-width: 52px;
        }

        /* 顶部轻量提示 Toast（避开顶栏操作按钮） */
        .toast-stack {
            position: fixed;
            top: 62px;
            right: 20px;
            z-index: 400;
            display: flex;
            flex-direction: column;
            gap: 8px;
            pointer-events: none;
        }
        .toast {
            padding: 9px 14px;
            border-radius: 10px;
            background: var(--bg-elevated);
            color: var(--txt-primary);
            border: 1px solid var(--border-strong);
            box-shadow: var(--shadow-pop);
            font-size: 13px;
            font-weight: var(--fw-ui, 700);
        }

        .status-line {
            padding: 18px 12px;
            text-align: center;
            font-size: 13px;
            color: var(--txt-muted);
        }

        /* 抽屉遮罩 */
        .drawer-mask {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.42);
            z-index: 28;
            display: none;
        }

        /* ---------------- 窄屏与竖屏平板自适应 ---------------- */
        @media (max-width: 1099px) {
            .drawer-toggle { display: inline-flex; }
            #resizer-left { display: none !important; }
            .pane-left {
                position: fixed;
                left: 0;
                top: 0;
                bottom: 0;
                width: 256px !important;
                transform: translateX(-104%);
                box-shadow: var(--shadow-pop);
            }
            .app-shell.drawer-open .pane-left {
                transform: translateX(0);
            }
            .app-shell.drawer-open .drawer-mask {
                display: block;
            }
        }

        @media (max-width: 767px) {
            #resizer-mid { display: none !important; }
            .pane-mid {
                width: 100% !important;
                max-width: none !important;
                border-right: 0;
            }
            .pane-right {
                position: fixed;
                inset: 0;
                z-index: 22;
                transform: translateX(102%);
                transition: transform 0.22s ease;
            }
            .app-shell.mobile-reading .pane-right {
                transform: translateX(0);
            }
            .mobile-back-btn {
                display: inline-flex;
            }
            .reader-scroll {
                padding: 12px 12px 72px;
            }
        }
    `;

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

    // =========================================================================
    // 8. 应用状态与三栏交互主控制器
    // =========================================================================
    const state = {
        theme: Store.get('theme', 'warm'),
        fontSize: Store.get('fontSize', 'md'),
        fontFamily: Store.get('fontFamily', 'source-han-sans'),
        fontWeight: String(Store.get('fontWeight', '700') || '700'),
        customFont: String(Store.get('customFont', '') || ''),
        sidebarCollapsed: Boolean(Store.get('sidebarCollapsed', false)),
        leftWidth: Math.min(340, Math.max(180, Number(Store.get('leftWidth', 224)) || 224)),
        midWidth: Math.min(640, Math.max(280, Number(Store.get('midWidth', 392)) || 392)),
        boards: (() => {
            const saved = Store.get('boards', null);
            return Array.isArray(saved) && saved.length ? saved : DEFAULT_BOARDS.map(b => ({ ...b }));
        })(),
        editBoards: false,
        tempBoard: null,

        // 当前用户状态
        user: { loggedIn: false, uid: 0, username: '加载中…', avatar: '', unread: 0 },
        notifications: [],
        notiTab: 'inbox', // 'inbox' | 'myTopics' | 'myReplies'

        // 中栏状态：'board' | 'favor' | 'history' | 'messages'
        listMode: 'board',
        rootFid: 7,
        rootStid: 0,
        activeFid: 7,
        activeStid: 0,
        boardName: '艾泽拉斯议事厅',
        searchOpen: false,
        searchKey: '',
        subForums: [],
        pinnedThreads: [],
        threads: [],
        listPage: 1,
        listTotalPages: 1,
        listLoading: false,
        listError: '',
        listReqId: 0,

        // 右栏正文状态
        activeTid: 0,
        thread: null,
        posts: [],
        readerPage: 1,
        readerTotalPages: 1,
        readerLoadedPages: new Set(),
        readerAuthorId: 0,
        readerAuthorName: '',
        readerLoading: false,
        readerError: '',
        readerReqId: 0,
        votes: {}, // key: `${tid}:${pid}` -> 1 | -1

        // 已读、收藏缓存与本地历史
        readMap: Store.get('readMap', {}) || {},
        favoredTids: Store.get('favoredTids', {}) || {},
        favSubmitting: false,
        history: Store.get('history', []) || [],
        pinnedExpanded: Store.get('pinnedExpanded', {}) || {},

        // 用户备注与屏蔽列表
        userRemarks: Store.get('userRemarks', {}) || {},
        blockedUsers: Store.get('blockedUsers', {}) || {},
        userManageTab: 'remarks', // 'remarks' | 'blocks'
        hoverCard: { uid: 0, name: '', lou: null, tid: 0, anchorEl: null },

        // 每日签到状态与自动签到开关
        autoCheckIn: Boolean(Store.get('autoCheckIn', true)),
        checkInState: Store.get('checkInState', {}) || {},
        checkInSubmitting: false,

        // 灯箱状态（流式看图 + 楼层定位）
        lightbox: {
            images: [],
            seenKeys: new Set(),
            index: 0,
            scale: 1,
            panX: 0,
            panY: 0,
            tid: 0,
            authorid: 0,
            authorName: '',
            totalPages: 1,
            loadedPages: new Set(),
            forwardPages: [],
            backwardPages: [],
            phase: 'idle', // 'idle' | 'forward' | 'backward' | 'done' | 'error'
            currentScanPage: 0,
            pendingDir: 0, // 0 | 1 | -1
            sessionId: 0,
            errorCount: 0,
        },
        // 添加板块弹窗状态
        addModalCat: '全部',
        addModalQuery: '',
        addModalOnlineResults: null,
    };

    let shadow = null;
    let els = {};
    let loginPollTimer = null;
    let loginMessageHandler = null;
    let hoverShowTimer = null;
    let hoverHideTimer = null;

    function getUserRemark(uid) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return '';
        const entry = state.userRemarks[String(uidNum)];
        if (!entry) return '';
        return typeof entry === 'string' ? entry : String(entry.remark || '');
    }

    function setUserRemark(uid, name, remarkRaw) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return;
        const remark = String(remarkRaw || '').trim();
        const key = String(uidNum);
        const existingName = state.userRemarks[key]?.name || '';
        const cleanName = (name && !/^UID:\d+$/i.test(name)) ? String(name).trim() : (existingName || `UID:${uidNum}`);
        if (remark) {
            state.userRemarks[key] = {
                uid: uidNum,
                name: cleanName,
                remark,
                updatedAt: Math.floor(Date.now() / 1000),
            };
        } else {
            delete state.userRemarks[key];
        }
        Store.set('userRemarks', state.userRemarks);
        if (els.threadListContent) renderThreadListFull();
        if (els.readerInner && (state.activeTid || state.posts.length)) renderReaderFull();
        if (els.userTrigger) renderUserBar();
        if (els.userManageModal?.classList.contains('open')) renderUserManageModal();
    }

    function isUserBlocked(uid, name = '') {
        const uidNum = Number(uid) || 0;
        if (uidNum > 0 && state.blockedUsers[String(uidNum)]) return true;
        if (name) {
            const target = String(name).trim();
            if (target) {
                for (const b of Object.values(state.blockedUsers)) {
                    if (b && b.name && b.name === target) return true;
                }
            }
        }
        return false;
    }

    function setUserBlocked(uid, name, blocked) {
        const uidNum = Number(uid) || 0;
        if (uidNum <= 0) return;
        const key = String(uidNum);
        const existingName = state.blockedUsers[key]?.name || state.userRemarks[key]?.name || '';
        const cleanName = (name && !/^UID:\d+$/i.test(name)) ? String(name).trim() : (existingName || `UID:${uidNum}`);
        if (blocked) {
            state.blockedUsers[key] = {
                uid: uidNum,
                name: cleanName,
                blockedAt: Math.floor(Date.now() / 1000),
            };
        } else {
            delete state.blockedUsers[key];
        }
        Store.set('blockedUsers', state.blockedUsers);
        if (els.threadListContent) renderThreadListFull();
        if (els.readerInner && (state.activeTid || state.posts.length)) renderReaderFull();
        if (els.userTrigger) renderUserBar();
        if (els.userManageModal?.classList.contains('open')) renderUserManageModal();
    }

    function saveBoards() {
        Store.set('boards', state.boards);
    }

    function setThreadFavored(tid, favored) {
        if (!tid) return;
        const key = String(tid);
        if (favored) {
            state.favoredTids[key] = 1;
            const keys = Object.keys(state.favoredTids);
            if (keys.length > 2000) {
                for (const k of keys.slice(0, keys.length - 1600)) delete state.favoredTids[k];
            }
        } else {
            delete state.favoredTids[key];
        }
        Store.set('favoredTids', state.favoredTids);
    }

    function mergeFavoriteThreadsIntoCache(threads) {
        if (!Array.isArray(threads) || !threads.length) return;
        let changed = false;
        for (const t of threads) {
            if (t?.tid && !state.favoredTids[String(t.tid)]) {
                state.favoredTids[String(t.tid)] = 1;
                changed = true;
            }
        }
        if (changed) {
            Store.set('favoredTids', state.favoredTids);
            if (state.activeTid && els.rightHeader) renderReaderHeader();
        }
    }

    function markThreadRead(tid, replies = 0) {
        if (!tid) return;
        state.readMap[String(tid)] = replies;
        const keys = Object.keys(state.readMap);
        if (keys.length > 1500) {
            for (const k of keys.slice(0, keys.length - 1200)) delete state.readMap[k];
        }
        Store.set('readMap', state.readMap);
    }

    function recordHistory(entry) {
        if (!entry?.tid) return;
        const filtered = state.history.filter(h => Number(h.tid) !== Number(entry.tid));
        filtered.unshift({
            tid: Number(entry.tid),
            fid: Number(entry.fid || 0),
            subject: entry.subject || '(无标题)',
            author: entry.author || '',
            boardName: entry.boardName || '',
            visitedAt: Math.floor(Date.now() / 1000),
        });
        state.history = filtered.slice(0, 150);
        Store.set('history', state.history);
    }

    function showToast(msg, duration = 2600) {
        if (!els.toastStack) return;
        const item = document.createElement('div');
        item.className = 'toast';
        item.textContent = msg;
        els.toastStack.appendChild(item);
        setTimeout(() => {
            item.style.opacity = '0';
            item.style.transition = 'opacity 0.2s ease';
            setTimeout(() => item.remove(), 220);
        }, duration);
    }

    // =========================================================================
    // 9. URL 路由同步（支持直接打开版面/帖子链接、F5 刷新、前进后退）
    // =========================================================================
    function syncUrlToState(replace = false) {
        let target = '/';
        if (state.activeTid > 0) {
            const p = new URLSearchParams({ tid: String(state.activeTid) });
            if (state.readerPage > 1) p.set('page', String(state.readerPage));
            if (state.readerAuthorId) p.set('authorid', String(state.readerAuthorId));
            target = `/read.php?${p.toString()}`;
        } else if (state.listMode === 'favor') {
            target = '/thread.php?favor=1';
        } else if (state.activeStid) {
            target = `/thread.php?stid=${state.activeStid}`;
        } else if (state.activeFid) {
            target = `/thread.php?fid=${state.activeFid}`;
        }
        const current = location.pathname + location.search;
        if (current === target) return;
        try {
            if (replace) history.replaceState(null, '', target);
            else history.pushState(null, '', target);
        } catch { /* ignore */ }
    }

    async function applyRouteFromUrl(urlStr = location.href, isInitial = false) {
        const u = new URL(urlStr, location.origin);
        const path = u.pathname.toLowerCase();
        const tid = Number(u.searchParams.get('tid')) || 0;
        const pid = Number(u.searchParams.get('pid')) || 0;
        const fid = Number(u.searchParams.get('fid')) || 0;
        const stid = Number(u.searchParams.get('stid')) || 0;
        const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
        const authorid = Number(u.searchParams.get('authorid')) || 0;
        const favor = u.searchParams.get('favor') === '1';

        if (path === '/read.php' && (tid || pid)) {
            await loadThread({ tid, pid, page, authorid, syncUrl: false, autoLoadBoard: isInitial || !state.threads.length });
            return;
        }

        if (favor) {
            await switchSpecialList('favor', false);
            return;
        }

        if (fid || stid) {
            await selectBoard({ fid, stid, syncUrl: false });
            return;
        }

        // 默认首页：打开侧栏第一个板块或上次阅读板块
        const lastBoard = Store.get('lastBoard', null);
        const fallback = lastBoard || state.boards[0] || DEFAULT_BOARDS[0];
        await selectBoard({ fid: fallback.fid, stid: fallback.stid || 0, name: fallback.name, syncUrl: false });
    }

    // =========================================================================
    // 10. 左栏渲染与板块增删排序逻辑
    // =========================================================================
    function applyShellAttributes() {
        if (!els.shell) return;
        els.shell.dataset.theme = state.theme;
        els.shell.dataset.font = state.fontSize;
        els.shell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
        els.shell.style.setProperty('--left-w', `${state.leftWidth}px`);
        els.shell.style.setProperty('--mid-w', `${state.midWidth}px`);

        const presetKey = FONT_PRESETS[state.fontFamily] ? state.fontFamily : 'source-han-sans';
        const baseW = Math.min(800, Math.max(300, Number(state.fontWeight) || 700));
        const uiW = Math.min(700, baseW + 100);
        const strongW = Math.min(800, baseW + 200);
        const heavyW = Math.max(700, Math.min(900, baseW + 300));

        ensureWebFontLoaded(presetKey);
        els.shell.style.setProperty('--font-sans', FONT_PRESETS[presetKey].stack(baseW, state.customFont));
        els.shell.style.setProperty('--fw-base', String(baseW));
        els.shell.style.setProperty('--fw-ui', String(uiW));
        els.shell.style.setProperty('--fw-strong', String(strongW));
        els.shell.style.setProperty('--fw-heavy', String(heavyW));

        // 同步菜单内主题、字号、字体与字重控件状态
        for (const btn of shadow.querySelectorAll('[data-set-theme]')) {
            btn.classList.toggle('active', btn.dataset.setTheme === state.theme);
        }
        for (const btn of shadow.querySelectorAll('[data-set-font]')) {
            btn.classList.toggle('active', btn.dataset.setFont === state.fontSize);
        }
        for (const btn of shadow.querySelectorAll('[data-set-weight]')) {
            btn.classList.toggle('active', String(btn.dataset.setWeight) === String(baseW));
        }
        if (els.fontFamilySelect && els.fontFamilySelect.value !== presetKey) {
            els.fontFamilySelect.value = presetKey;
        }
        if (els.customFontRow) {
            els.customFontRow.classList.toggle('open', presetKey === 'custom');
        }
        if (els.customFontInput && shadow.activeElement !== els.customFontInput) {
            els.customFontInput.value = state.customFont;
        }
        if (els.collapseBtn) {
            els.collapseBtn.title = state.sidebarCollapsed ? '展开板块侧栏' : '收起板块侧栏';
            els.collapseBtn.textContent = state.sidebarCollapsed ? '»' : '«';
        }
        const settingsBtn = shadow.querySelector('[data-menu-action="settings"]');
        if (settingsBtn) {
            const themeNames = { light: '浅色', dark: '深色', warm: 'NGA黄' };
            const fontNames = { sm: '紧凑', md: '标准', lg: '大字' };
            const summary = `${themeNames[state.theme] || '浅色'} · ${fontNames[state.fontSize] || '标准'}`;
            settingsBtn.innerHTML = `<span>⚙️ 外观与阅读设置</span><span style="color:var(--txt-muted);font-size:11px">${summary}</span>`;
        }
    }

    function ensureTempBoardIfExternal(fid, stid, name) {
        if (!fid && !stid) return;
        const key = boardKeyOf(fid, stid);
        const exists = state.boards.some(b => boardKeyOf(b.fid, b.stid) === key);
        if (exists) {
            // 顺便用接口最新名称补全未知名称
            const target = state.boards.find(b => boardKeyOf(b.fid, b.stid) === key);
            if (target && name && (/^(版面|合集)\s/.test(target.name) || !target.name)) {
                target.name = name;
                saveBoards();
            }
            // 切换回任意已收藏板块时自动收起临时浏览板块推荐
            state.tempBoard = null;
        } else {
            state.tempBoard = {
                fid: Number(fid) || 0,
                stid: Number(stid) || 0,
                name: name || (stid ? `合集 #${stid}` : `版面 ${fid}`),
                desc: '当前临时浏览',
            };
        }
    }

    function renderBoardList() {
        if (!els.boardList) return;
        els.boardList.classList.toggle('editing', state.editBoards);
        if (els.editBoardsBtn) {
            els.editBoardsBtn.textContent = state.editBoards ? '完成' : '管理';
        }

        const activeKey = state.listMode === 'board' ? boardKeyOf(state.rootFid, state.rootStid) : '';
        const fragments = [];

        if (state.tempBoard) {
            const tk = boardKeyOf(state.tempBoard.fid, state.tempBoard.stid);
            const isAct = state.listMode === 'board' && tk === activeKey;
            fragments.push(`
                <div class="board-item ${isAct ? 'active' : ''}" data-temp-board="1" title="${escapeHtml(state.tempBoard.name)}">
                    <span class="board-badge">${escapeHtml(boardMonogram(state.tempBoard.name))}</span>
                    <div class="board-meta">
                        <span class="board-name">${escapeHtml(state.tempBoard.name)}</span>
                        <span class="board-sub">临时浏览 · 未收藏</span>
                    </div>
                    <div class="temp-board-actions">
                        <button type="button" class="temp-pin-btn" data-pin-temp="1">+ 收藏</button>
                        <button type="button" class="temp-dismiss-btn" data-dismiss-temp="1" title="关闭临时板块提示">×</button>
                    </div>
                </div>
            `);
        }

        state.boards.forEach((b, idx) => {
            const k = boardKeyOf(b.fid, b.stid);
            const isAct = state.listMode === 'board' && k === activeKey;
            const subText = b.desc || (b.stid ? `合集 #${b.stid}` : `FID ${b.fid}`);
            fragments.push(`
                <div class="board-item ${isAct ? 'active' : ''}" draggable="true" data-board-idx="${idx}" title="${escapeHtml(b.name)} (${escapeHtml(subText)})">
                    <span class="board-badge">${escapeHtml(boardMonogram(b.name))}</span>
                    <div class="board-meta">
                        <span class="board-name">${escapeHtml(b.name)}</span>
                        <span class="board-sub">${escapeHtml(subText)}</span>
                    </div>
                    <button type="button" class="board-del" data-del-idx="${idx}" title="移除该板块">×</button>
                </div>
            `);
        });

        els.boardList.innerHTML = fragments.join('');

        // 同步菜单内“我的收藏 / 浏览历史 / 消息与回复提醒”高亮态
        shadow.querySelector('[data-menu-action="favor"]')?.classList.toggle('active', state.listMode === 'favor');
        shadow.querySelector('[data-menu-action="history"]')?.classList.toggle('active', state.listMode === 'history');
        shadow.querySelector('[data-menu-action="messages"]')?.classList.toggle('active', state.listMode === 'messages');
    }

    function getCurrentUserCheckInRecord() {
        const uid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
        if (!uid) return null;
        const rec = state.checkInState[String(uid)];
        if (!rec || rec.date !== getTodayDateKey()) return null;
        return rec;
    }

    async function performDailyCheckIn({ silent = false } = {}) {
        const uid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
        if (!uid) {
            if (!silent) {
                showToast('请先登录 NGA 账号后再签到');
                openNativeModal({ title: '登录 NGA 账号', url: '/nuke.php?__lib=login&__act=account&login', mode: 'login' });
            }
            return null;
        }
        if (state.checkInSubmitting) return null;
        state.checkInSubmitting = true;
        renderUserBar();

        try {
            const res = await NgaApi.dailyCheckIn();
            const record = {
                date: getTodayDateKey(),
                continued: res.continued || 0,
                sum: res.sum || 0,
                msg: res.msg || '签到成功',
            };
            state.checkInState[String(uid)] = record;
            Store.set('checkInState', state.checkInState);
            renderUserBar();

            const statSuffix = (record.continued > 0 || record.sum > 0)
                ? `（连签 ${record.continued} 天 · 累签 ${record.sum} 天）`
                : '';
            if (!silent || !res.alreadySigned) {
                showToast(
                    res.alreadySigned
                        ? `📅 今日已签到${statSuffix}`
                        : `📅 ${record.msg}${statSuffix}`
                );
            }
            return record;
        } catch (err) {
            renderUserBar();
            if (!silent) {
                showToast(`签到失败：${err instanceof Error ? err.message : String(err)}`);
            }
            return null;
        } finally {
            state.checkInSubmitting = false;
            renderUserBar();
        }
    }

    function renderUserBar() {
        if (!els.userAvatar || !els.userName || !els.userStatus) return;
        const u = state.user;
        const todayCi = getCurrentUserCheckInRecord();
        const firstChar = (u.username || '访').trim().charAt(0).toUpperCase();
        const dotHtml = u.unread > 0 ? `<span class="noti-dot">${u.unread > 99 ? '99+' : u.unread}</span>` : '';
        if (u.avatar) {
            els.userAvatar.innerHTML = `<img src="${escapeHtml(u.avatar)}" alt="">${dotHtml}`;
        } else {
            els.userAvatar.innerHTML = `<span>${escapeHtml(firstChar)}</span>${dotHtml}`;
        }
        els.userName.textContent = u.loggedIn ? u.username : '未登录访客';
        if (u.loggedIn) {
            const ciText = todayCi
                ? (todayCi.continued > 0 ? ` · 已签(${todayCi.continued}天)` : ' · 已签')
                : '';
            els.userStatus.textContent = u.unread > 0
                ? `${u.unread} 条未读提醒${ciText}`
                : `UID ${u.uid}${ciText}`;
        } else {
            els.userStatus.textContent = '点击登录或切换设置';
        }

        if (els.checkInMainBtn && els.checkInLabel && els.checkInBadge) {
            if (state.checkInSubmitting) {
                els.checkInLabel.textContent = '📅 正在签到…';
                els.checkInBadge.textContent = '请稍候';
                els.checkInBadge.classList.remove('is-done');
            } else if (todayCi) {
                els.checkInLabel.textContent = '📅 今日已签到 ✓';
                els.checkInBadge.textContent = todayCi.continued > 0
                    ? `连签 ${todayCi.continued} 天${todayCi.sum > 0 ? ` · 共 ${todayCi.sum} 天` : ''}`
                    : '已完成';
                els.checkInBadge.classList.add('is-done');
            } else {
                els.checkInLabel.textContent = '📅 每日签到';
                els.checkInBadge.textContent = '立即签到';
                els.checkInBadge.classList.remove('is-done');
            }
        }
        if (els.autoCheckInBtn) {
            els.autoCheckInBtn.classList.toggle('active', state.autoCheckIn);
            els.autoCheckInBtn.textContent = `自动: ${state.autoCheckIn ? '开' : '关'}`;
        }

        const loginBtn = shadow.querySelector('[data-menu-action="login"]');
        if (loginBtn) {
            loginBtn.innerHTML = u.loggedIn
                ? `<span>👤 切换账号</span><span style="color:var(--txt-muted);font-size:11px">已登录</span>`
                : `<span>🔑 登录 NGA 账号</span><span style="color:var(--accent);font-weight:var(--fw-ui, 700)">去登录</span>`;
        }
        const logoutBtn = shadow.querySelector('[data-menu-action="logout"]');
        if (logoutBtn) {
            logoutBtn.style.display = u.loggedIn ? 'flex' : 'none';
        }
        const notiBtn = shadow.querySelector('[data-menu-action="messages"]');
        if (notiBtn) {
            notiBtn.innerHTML = `<span>🔔 消息与回复提醒</span>${u.unread > 0 ? `<span class="stat-pill up">${u.unread}</span>` : ''}`;
        }
        const manageBtn = shadow.querySelector('[data-menu-action="userManage"]');
        if (manageBtn) {
            const rCount = Object.keys(state.userRemarks).length;
            const bCount = Object.keys(state.blockedUsers).length;
            const badgeText = (rCount || bCount) ? `${rCount} 备注 · ${bCount} 屏蔽` : '';
            manageBtn.innerHTML = `<span>👥 备注与屏蔽管理</span>${badgeText ? `<span style="color:var(--txt-muted);font-size:11px">${badgeText}</span>` : ''}`;
        }
    }

    // =========================================================================
    // 11. 中栏渲染：子版块胶囊、置顶折叠、双行帖子卡片、自动续页
    // =========================================================================
    function renderMidHeaderAndControls() {
        els.midTitle.textContent = state.boardName || '加载中…';
        if (state.listMode === 'favor') {
            els.midSubtitle.textContent = `账号收藏夹 · 第 ${state.listPage}/${state.listTotalPages} 页`;
        } else if (state.listMode === 'history') {
            els.midSubtitle.textContent = `本地浏览记录 · 共 ${state.history.length} 条`;
        } else if (state.listMode === 'messages') {
            if (state.notiTab === 'myTopics') {
                els.midSubtitle.textContent = `我发布的主题 · 第 ${state.listPage}/${state.listTotalPages} 页`;
            } else if (state.notiTab === 'myReplies') {
                els.midSubtitle.textContent = `我参与的回复 · 第 ${state.listPage}/${state.listTotalPages} 页`;
            } else {
                els.midSubtitle.textContent = `回帖 · 贴条 · @提及 · 赞踩 · 共 ${state.notifications.length} 条`;
            }
        } else {
            const idLabel = state.activeStid ? `STID ${state.activeStid}` : `FID ${state.activeFid}`;
            els.midSubtitle.textContent = `${idLabel}${state.searchKey ? ` · 搜索 "${state.searchKey}"` : ''}`;
        }

        // 仅普通版面下允许发新帖，历史与消息提醒列表隐藏搜索栏
        const canSearch = state.listMode === 'board' || state.listMode === 'favor';
        els.newPostBtn.style.display = state.listMode === 'board' ? 'inline-flex' : 'none';
        els.searchToggleBtn.style.display = canSearch ? 'inline-flex' : 'none';
        els.searchToggleBtn.classList.toggle('active', state.searchOpen || Boolean(state.searchKey));
        els.midSearchBar.classList.toggle('open', state.searchOpen && canSearch);

        // 子版块与合集横向条
        if (state.listMode === 'board' && state.subForums.length > 0) {
            const isRoot = state.activeFid === state.rootFid && state.activeStid === state.rootStid;
            const chips = [
                `<button type="button" class="sub-chip ${isRoot ? 'active' : ''}" data-sub-fid="${state.rootFid}" data-sub-stid="${state.rootStid}">全部</button>`,
                ...state.subForums.map(sf => {
                    const act = sf.isStid
                        ? (state.activeStid === sf.stid)
                        : (state.activeStid === 0 && state.activeFid === sf.fid);
                    const prefix = sf.isStid ? '合集 · ' : '';
                    return `<button type="button" class="sub-chip ${act ? 'active' : ''}" data-sub-fid="${sf.fid}" data-sub-stid="${sf.stid}" title="${escapeHtml(sf.desc || sf.name)}">${escapeHtml(prefix + sf.name)}</button>`;
                }),
            ];
            els.subforumStrip.innerHTML = chips.join('');
        } else {
            els.subforumStrip.innerHTML = '';
        }

        // 置顶与版头折叠栏
        const visiblePinned = state.pinnedThreads.filter(p => !isUserBlocked(p.authorid, p.author));
        if (state.listMode === 'board' && visiblePinned.length > 0) {
            const bKey = boardKeyOf(state.activeFid, state.activeStid);
            const expanded = Boolean(state.pinnedExpanded[bKey]);
            els.pinnedBox.style.display = 'block';
            els.pinnedBox.classList.toggle('expanded', expanded);
            els.pinnedToggleLabel.textContent = `${expanded ? '▾ 收起' : '▸ 展开'}版头公告与置顶 (${visiblePinned.length})`;
            els.pinnedList.innerHTML = visiblePinned.map(p => {
                const parsed = parseSubjectParts(p.subject, p.topicMisc);
                return `
                    <div class="pinned-row" data-thread-tid="${p.tid}">
                        <span class="topic-tag">${p.isBoardHeader ? '版头' : '置顶'}</span>
                        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(parsed.title)}</span>
                    </div>
                `;
            }).join('');
        } else {
            els.pinnedBox.style.display = 'none';
            els.pinnedList.innerHTML = '';
        }
    }

    function buildThreadCardHtml(t) {
        const parsed = parseSubjectParts(t.subject, t.topicMisc);
        const isRead = Object.prototype.hasOwnProperty.call(state.readMap, String(t.tid));
        const isActive = Number(t.tid) === Number(state.activeTid);
        const colorCls = parsed.color ? `c-${parsed.color}` : '';
        const boldCls = parsed.bold ? 'is-bold' : '';
        const tagsHtml = parsed.tags.map(tag => `<span class="topic-tag">${escapeHtml(tag)}</span>`).join('');
        const boardBadge = t.parentBoard && (state.listMode === 'favor' || state.listMode === 'messages')
            ? `<span class="topic-tag">${escapeHtml(t.parentBoard)}</span>`
            : '';
        const timeStr = formatRelativeTime(t.lastpost || t.visitedAt || t.postdate);
        const recHtml = t.recommend > 0 ? `<span class="stat-pill up">👍 ${t.recommend}</span>` : '';
        const repHtml = t.replies !== undefined ? `<span class="stat-pill">${t.replies}</span>` : '';
        const excerptHtml = t.replyExcerpt
            ? `<div class="thread-reply-excerpt">💬 ${escapeHtml(t.replyExcerpt)}</div>`
            : '';
        const uidNum = Number(t.authorid) > 0 ? Number(t.authorid) : 0;
        const authorDisplay = t.author || t.boardName || '';
        const userRemark = uidNum > 0 ? getUserRemark(uidNum) : '';
        const userAttr = uidNum > 0
            ? `data-user-uid="${uidNum}" data-user-name="${escapeHtml(t.author || '')}" data-user-tid="${t.tid}"`
            : '';
        const remarkBadgeHtml = userRemark
            ? `<span class="user-remark-tag" ${userAttr} title="我的备注：${escapeHtml(userRemark)}">🏷️ ${escapeHtml(userRemark)}</span>`
            : '';

        return `
            <article class="thread-card ${isRead ? 'is-read' : ''} ${isActive ? 'active' : ''}" data-thread-tid="${t.tid}" data-thread-pid="${t.replyPid || 0}" data-author-uid="${uidNum}">
                <div class="thread-line1">
                    ${boardBadge}${tagsHtml}<span class="thread-title ${boldCls} ${colorCls}">${escapeHtml(parsed.title)}</span>
                </div>
                ${excerptHtml}
                <div class="thread-line2">
                    <div class="thread-meta-left">
                        <span class="${uidNum > 0 ? 'thread-author-chip' : ''}" ${userAttr}>${escapeHtml(authorDisplay)}</span>
                        ${remarkBadgeHtml}
                        ${timeStr ? `<span>· ${escapeHtml(timeStr)}</span>` : ''}
                    </div>
                    <div class="thread-meta-right">
                        ${recHtml}${repHtml}
                    </div>
                </div>
            </article>
        `;
    }

    function buildNotificationCardHtml(n) {
        const badgeCls = n.badgeColor ? `c-${n.badgeColor}` : '';
        const isActive = n.tid > 0 && Number(n.tid) === Number(state.activeTid);
        const timeStr = n.timestamp ? formatRelativeTime(n.timestamp) : '';
        const dotHtml = n.unread ? '<span class="noti-dot-inline" title="未读提醒"></span>' : '';
        const subjectText = n.subject
            ? `《${n.subject}》`
            : (n.tid ? `主题 #${n.tid}` : (n.isPm ? `短消息会话 #${n.pmMid}` : '系统提醒'));
        const nUid = Number(n.fromUid) > 0 ? Number(n.fromUid) : 0;
        const nRemark = nUid > 0 ? getUserRemark(nUid) : '';
        const nUserAttr = nUid > 0
            ? `data-user-uid="${nUid}" data-user-name="${escapeHtml(n.fromUname)}" data-user-tid="${n.tid || 0}"`
            : '';

        const metaParts = [];
        if (n.replyPid > 0) metaParts.push(`回复 PID #${n.replyPid}`);
        else if (n.myPid > 0) metaParts.push(`原帖 PID #${n.myPid}`);
        else if (n.tid > 0) metaParts.push(`TID #${n.tid}`);
        if (n.page > 0 && n.tid > 0) metaParts.push(`第 ${n.page} 页`);

        const actions = [];
        if (n.isPm) {
            actions.push(`<button type="button" class="mini-btn" data-noti-pm-mid="${n.pmMid}">打开短消息</button>`);
        } else {
            if (n.replyPid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-single-pid="${n.replyPid}" data-noti-tid="${n.tid}" data-noti-page="${n.page || 0}" title="直接定位查看对方的这条回复">看该回复</button>`);
            }
            if (n.myPid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-my-pid="${n.myPid}" data-noti-tid="${n.tid}" title="查看我被回复的原楼层">看我原帖</button>`);
            }
            if ((n.type === 1 || n.type === 2) && n.tid > 0) {
                actions.push(`<button type="button" class="mini-btn" data-noti-mute-tid="${n.tid}" data-noti-mute-pid="${n.type === 2 ? n.myPid : 0}" title="不再接收该主题或该楼层的后续回复提醒">不提示</button>`);
            }
        }

        return `
            <article class="noti-card ${n.unread ? 'is-unread' : ''} ${isActive ? 'active' : ''}"
                     data-noti-id="${escapeHtml(n.id)}"
                     data-noti-tid="${n.tid || 0}"
                     data-noti-reply-pid="${n.replyPid || 0}"
                     data-noti-my-pid="${n.myPid || 0}"
                     data-noti-page="${n.page || 0}"
                     data-noti-pm="${n.isPm ? n.pmMid : 0}">
                <div class="noti-top">
                    <div class="noti-top-left">
                        ${dotHtml}
                        <span class="noti-badge ${badgeCls}">${escapeHtml(n.badge)}</span>
                        <span class="noti-uname" ${nUserAttr}>${escapeHtml(n.fromUname)}</span>
                        ${nRemark ? `<span class="user-remark-tag" ${nUserAttr}>🏷️ ${escapeHtml(nRemark)}</span>` : ''}
                        <span>${escapeHtml(n.actionText)}</span>
                    </div>
                    <span>${escapeHtml(timeStr)}</span>
                </div>
                <div class="noti-subject">${escapeHtml(subjectText)}</div>
                <div class="noti-foot">
                    <span>${escapeHtml(metaParts.join(' · '))}</span>
                    <div class="noti-actions">${actions.join('')}</div>
                </div>
            </article>
        `;
    }

    function buildMessagesToolbarHtml() {
        const isInbox = state.notiTab === 'inbox';
        const isMyTopics = state.notiTab === 'myTopics';
        const isMyReplies = state.notiTab === 'myReplies';
        return `
            <div class="noti-toolbar">
                <div class="noti-toolbar-left">
                    <button type="button" class="sub-chip ${isInbox ? 'active' : ''}" data-noti-tab="inbox" title="查看回帖、贴条评论、@提及与赞踩提醒">🔔 提醒信箱${state.user.unread > 0 ? ` (${state.user.unread})` : ''}</button>
                    <button type="button" class="sub-chip ${isMyTopics ? 'active' : ''}" data-noti-tab="myTopics" title="查看我发布的主题及最新回帖时间">📌 我的主题</button>
                    <button type="button" class="sub-chip ${isMyReplies ? 'active' : ''}" data-noti-tab="myReplies" title="查看我参与回复过的帖子">💬 我的回复</button>
                    <button type="button" class="sub-chip" id="open-pm-inbox-btn" title="打开站内短消息（私信）对话收件箱">✉️ 私信</button>
                </div>
                <div style="display:flex;gap:8px;align-items:center">
                    ${isInbox && state.user.unread > 0 ? '<button type="button" class="text-action-btn" id="mark-all-noti-read-btn" title="将全部未读提醒标为已读">✓ 全部已读</button>' : ''}
                    ${isInbox && state.notifications.length ? '<button type="button" class="text-action-btn" id="clear-noti-btn" title="清空所有提醒信息">🧹 清空提醒</button>' : ''}
                </div>
            </div>
        `;
    }

    function renderThreadListFull() {
        renderMidHeaderAndControls();

        if (state.listMode === 'messages') {
            const toolbarHtml = buildMessagesToolbarHtml();
            if (!state.user.loggedIn) {
                els.threadListContent.innerHTML = toolbarHtml + `
                    <div class="status-line">
                        <div style="margin-bottom:10px">登录后即可查看回帖、贴条评论与 @提及 提醒</div>
                        <button type="button" class="pill-btn primary" data-open-login="1">登录 NGA 账号</button>
                    </div>
                `;
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            if (state.notiTab === 'inbox') {
                if (state.listLoading && !state.notifications.length) {
                    els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">正在同步提醒信息…</div>';
                } else if (!state.notifications.length) {
                    els.threadListContent.innerHTML = toolbarHtml + `
                        <div class="status-line">
                            <div style="font-weight:var(--fw-ui, 700);color:var(--txt-secondary);margin-bottom:6px">暂无新的回复与提醒信息</div>
                            <div style="font-size:12px;color:var(--txt-muted);line-height:1.5;margin-bottom:12px">
                                若手机端 App 或其他页面已拉取过提醒，NGA 服务端可能会清空信箱队列。<br>你也可以直接查看自己发布或参与的帖子：
                            </div>
                            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                                <button type="button" class="pill-btn" data-noti-tab="myTopics">📌 查看我的主题最新回帖</button>
                                <button type="button" class="pill-btn" data-noti-tab="myReplies">💬 查看我的回复记录</button>
                            </div>
                        </div>
                    `;
                } else {
                    els.threadListContent.innerHTML = toolbarHtml + state.notifications.map(n => buildNotificationCardHtml(n)).join('');
                }
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            // state.notiTab === 'myTopics' || 'myReplies'
            if (state.listError && !state.threads.length) {
                els.threadListContent.innerHTML = toolbarHtml + `
                    <div class="status-line">
                        <div style="margin-bottom:10px;color:var(--danger)">⚠️ ${escapeHtml(state.listError)}</div>
                        <button type="button" class="pill-btn" data-retry-list="1">重试加载</button>
                    </div>
                `;
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            if (!state.threads.length && state.listLoading) {
                els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">正在加载列表…</div>';
                els.midPager.hidden = true;
                return;
            }
            if (!state.threads.length) {
                els.threadListContent.innerHTML = toolbarHtml + '<div class="status-line">暂无相关帖子记录</div>';
                els.midPager.hidden = true;
                els.midStatus.textContent = '';
                return;
            }
            els.threadListContent.innerHTML = toolbarHtml + state.threads.map(t => buildThreadCardHtml(t)).join('');
            updateMidPager();
            return;
        }

        if (state.listMode === 'history') {
            const visibleHistory = state.history.filter(h => !isUserBlocked(h.authorid, h.author));
            if (!visibleHistory.length) {
                els.threadListContent.innerHTML = '<div class="status-line">暂无本地浏览记录</div>';
            } else {
                els.threadListContent.innerHTML = `
                    <div style="display:flex;justify-content:flex-end;padding:4px 6px 8px">
                        <button type="button" class="text-action-btn" id="clear-history-btn">清空浏览历史</button>
                    </div>
                    ${visibleHistory.map(h => buildThreadCardHtml(h)).join('')}
                `;
            }
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        if (state.listError && !state.threads.length) {
            els.threadListContent.innerHTML = `
                <div class="status-line">
                    <div style="margin-bottom:10px;color:var(--danger)">⚠️ ${escapeHtml(state.listError)}</div>
                    <div style="display:flex;gap:8px;justify-content:center">
                        <button type="button" class="pill-btn" data-retry-list="1">重试加载</button>
                        ${!state.user.loggedIn ? '<button type="button" class="pill-btn primary" data-open-login="1">登录账号</button>' : ''}
                    </div>
                </div>
            `;
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        if (!state.threads.length && state.listLoading) {
            els.threadListContent.innerHTML = '<div class="status-line">正在加载主题列表…</div>';
            els.midPager.hidden = true;
            return;
        }

        const visibleThreads = state.threads.filter(t => !isUserBlocked(t.authorid, t.author));
        if (!visibleThreads.length) {
            els.threadListContent.innerHTML = '<div class="status-line">没有找到相关主题</div>';
            els.midPager.hidden = true;
            els.midStatus.textContent = '';
            return;
        }

        els.threadListContent.innerHTML = visibleThreads.map(t => buildThreadCardHtml(t)).join('');
        updateMidPager();
    }

    function updateMidPager() {
        const isNotiInbox = state.listMode === 'messages' && state.notiTab === 'inbox';
        if (state.listMode === 'history' || isNotiInbox || !state.threads.length) {
            els.midPager.hidden = true;
            return;
        }
        els.midPager.hidden = false;
        els.midPageText.textContent = `第 ${state.listPage} / ${state.listTotalPages} 页`;
        els.midStatus.textContent = state.listLoading
            ? '正在加载下一页…'
            : (state.listPage >= state.listTotalPages ? '— 已加载全部页面 —' : '下滑自动加载下一页');
    }

    async function selectBoard({ fid = 0, stid = 0, name = '', syncUrl = true }) {
        state.listMode = 'board';
        state.rootFid = Number(fid) || 0;
        state.rootStid = Number(stid) || 0;
        state.activeFid = state.rootFid;
        state.activeStid = state.rootStid;
        state.searchKey = '';
        state.searchOpen = false;
        if (els.midSearchInput) els.midSearchInput.value = '';
        if (name) state.boardName = name;
        state.subForums = [];
        state.pinnedThreads = [];
        els.shell.classList.remove('drawer-open');

        Store.set('lastBoard', { fid: state.rootFid, stid: state.rootStid, name: state.boardName });
        ensureTempBoardIfExternal(state.rootFid, state.rootStid, name);
        renderBoardList();
        await loadBoardPage(1, false, syncUrl);
    }

    async function loadNotificationsList() {
        if (state.listMode === 'messages' && state.notiTab !== 'inbox') {
            await loadBoardPage(1, false, false);
            return;
        }
        state.listLoading = true;
        state.listError = '';
        renderThreadListFull();
        const notiRes = await NgaApi.fetchNotifications(state.user.uid);
        state.listLoading = false;
        state.notifications = notiRes.items;
        state.user.unread = notiRes.unread;
        renderUserBar();
        if (state.listMode === 'messages') {
            renderThreadListFull();
        }
    }

    async function switchSpecialList(mode, syncUrl = true) {
        state.listMode = mode;
        state.searchKey = '';
        state.searchOpen = false;
        els.shell.classList.remove('drawer-open');
        els.userPopover.classList.remove('open');
        renderBoardList();

        if (mode === 'history') {
            state.boardName = '浏览历史';
            state.threads = [];
            state.listError = '';
            renderThreadListFull();
            return;
        }

        if (mode === 'messages') {
            state.boardName = '消息与回复提醒';
            state.notiTab = 'inbox';
            state.threads = [];
            state.listError = '';
            els.threadScroll.scrollTop = 0;
            await loadNotificationsList();
            return;
        }

        state.boardName = '我的收藏帖子';
        await loadBoardPage(1, false, syncUrl);
    }

    async function loadBoardPage(page = 1, append = false, syncUrl = false) {
        const reqId = ++state.listReqId;
        state.listLoading = true;
        state.listError = '';
        if (!append) {
            state.threads = [];
            state.listPage = page;
            els.threadScroll.scrollTop = 0;
            renderThreadListFull();
        } else {
            updateMidPager();
        }

        try {
            const isUserPostsMode = state.listMode === 'messages' && (state.notiTab === 'myTopics' || state.notiTab === 'myReplies');
            const effectiveUid = state.user.uid || Number(readCookie('ngaPassportUid')) || 0;
            const res = await NgaApi.fetchBoard({
                fid: state.activeFid,
                stid: state.activeStid,
                page,
                key: state.searchKey,
                favor: state.listMode === 'favor',
                authorid: isUserPostsMode ? effectiveUid : 0,
                searchpost: isUserPostsMode && state.notiTab === 'myReplies',
            });
            if (reqId !== state.listReqId) return;

            state.listLoading = false;
            state.listPage = res.page;
            state.listTotalPages = res.totalPages;

            if (state.listMode === 'board') {
                const isRoot = state.activeFid === state.rootFid && state.activeStid === state.rootStid;
                if (isRoot && res.boardName) {
                    state.boardName = res.boardName;
                    ensureTempBoardIfExternal(res.fid || state.rootFid, state.rootStid, res.boardName);
                    renderBoardList();
                }
                if (isRoot && res.subForums.length) {
                    state.subForums = res.subForums;
                    // 记录当前已收藏主版面的子版块映射，避免在子版块帖子内刷新时误生成临时板块推荐
                    const isSavedRoot = state.boards.some(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(state.rootFid, state.rootStid));
                    if (isSavedRoot) {
                        Store.set('lastBoardSubForums', {
                            rootFid: state.rootFid,
                            rootStid: state.rootStid,
                            rootName: state.boardName,
                            subFids: [...new Set(res.subForums.map(sf => Number(sf.fid)).filter(Boolean))],
                        });
                    }
                }
                if (page === 1) {
                    state.pinnedThreads = res.pinned;
                }
            }

            if (state.listMode === 'favor') {
                mergeFavoriteThreadsIntoCache(res.threads);
            }

            if (append) {
                const existingKeys = new Set(state.threads.map(t => `${t.tid}:${t.replyPid || 0}`));
                const fresh = res.threads.filter(t => !existingKeys.has(`${t.tid}:${t.replyPid || 0}`));
                state.threads.push(...fresh);
                const visibleFresh = fresh.filter(t => !isUserBlocked(t.authorid, t.author));
                const div = document.createElement('div');
                div.className = 'page-divider';
                div.textContent = `—— 第 ${res.page} 页 ——`;
                els.threadListContent.appendChild(div);
                els.threadListContent.insertAdjacentHTML('beforeend', visibleFresh.map(t => buildThreadCardHtml(t)).join(''));
                updateMidPager();
            } else {
                state.threads = res.threads;
                renderThreadListFull();
            }

            if (syncUrl && !state.activeTid && state.listMode !== 'messages') syncUrlToState();
        } catch (err) {
            if (reqId !== state.listReqId) return;
            state.listLoading = false;
            state.listError = err instanceof Error ? err.message : String(err);
            if (append) {
                showToast(`加载第 ${page} 页失败：${state.listError}`);
                updateMidPager();
            } else {
                renderThreadListFull();
            }
        }
    }

    // =========================================================================
    // 12. 右栏渲染：楼层卡片、BBCode 正文、赞踩、只看楼主、跳页
    // =========================================================================
    function buildFloorCardHtml(post, opAuthorId) {
        const isOp = post.authorid && String(post.authorid) === String(opAuthorId) && !post.isAnony;
        const firstChar = (post.authorName || '匿').trim().charAt(0).toUpperCase();
        const avatarHtml = post.avatar
            ? `<img src="${escapeHtml(post.avatar)}" alt="" loading="lazy">`
            : `<span>${escapeHtml(firstChar)}</span>`;
        const floorLabel = post.lou === 0 ? '#0 楼主' : `#${post.lou} 楼`;
        const bodyHtml = parseBBCode(post.content, post.attachs);
        const subTitleHtml = post.lou > 0 && post.subject
            ? `<div class="floor-subject-line">${escapeHtml(post.subject)}</div>`
            : '';
        const alterText = formatAlterInfo(post.alterinfo);

        const uidNum = !post.isAnony && Number(post.authorid) > 0 ? Number(post.authorid) : 0;
        const userRemark = uidNum > 0 ? getUserRemark(uidNum) : '';
        const isBlocked = uidNum > 0 && isUserBlocked(uidNum, post.authorName);
        const userHoverAttr = uidNum > 0
            ? `data-user-uid="${uidNum}" data-user-name="${escapeHtml(post.authorName)}" data-user-lou="${post.lou}" data-user-tid="${state.activeTid || 0}"`
            : '';
        const remarkBadgeHtml = userRemark
            ? `<span class="user-remark-tag" ${userHoverAttr} title="我的备注（点击可修改）：${escapeHtml(userRemark)}">🏷️ ${escapeHtml(userRemark)}</span>`
            : '';

        const voteKey = `${state.activeTid}:${post.pid}`;
        const voted = state.votes[voteKey] || 0;
        const canFilterAuthor = uidNum > 0;
        const isFilteringThis = canFilterAuthor && Number(state.readerAuthorId) === uidNum;

        const commentsHtml = post.comments?.length
            ? `<div class="floor-comments">
                ${post.comments.map(c => {
                    const cUid = !c.isAnony && Number(c.authorid) > 0 ? Number(c.authorid) : 0;
                    const cRemark = cUid > 0 ? getUserRemark(cUid) : '';
                    const cBlocked = cUid > 0 && isUserBlocked(cUid, c.author);
                    const cAttr = cUid > 0
                        ? `data-user-uid="${cUid}" data-user-name="${escapeHtml(c.author)}" data-user-tid="${state.activeTid || 0}"`
                        : '';
                    const cRemarkHtml = cRemark
                        ? `<span class="user-remark-tag" ${cAttr} style="margin-right:6px">🏷️ ${escapeHtml(cRemark)}</span>`
                        : '';
                    if (cBlocked) {
                        return `
                            <details class="comment-item is-blocked-comment">
                                <summary>🚫 已折叠屏蔽用户 ${escapeHtml(c.author)} ${cRemark ? `(${escapeHtml(cRemark)}) ` : ''}的贴条 · 点击展开</summary>
                                <div style="margin-top:6px">
                                    <span class="comment-author" ${cAttr}>💬 ${escapeHtml(c.author)}:</span>
                                    ${cRemarkHtml}
                                    <span>${parseBBCode(c.content)}</span>
                                </div>
                            </details>
                        `;
                    }
                    return `
                        <div class="comment-item">
                            <span class="comment-author" ${cAttr}>💬 ${escapeHtml(c.author)}:</span>
                            ${cRemarkHtml}
                            <span>${parseBBCode(c.content)}</span>
                        </div>
                    `;
                }).join('')}
               </div>`
            : '';

        const innerContentHtml = `
            <header class="floor-head">
                <div class="floor-author">
                    <div class="floor-avatar" ${userHoverAttr}>${avatarHtml}</div>
                    <div class="floor-author-meta">
                        <div class="floor-uname-row">
                            <span class="floor-uname" ${userHoverAttr}>${escapeHtml(post.authorName)}</span>
                            ${isOp ? '<span class="badge-op">楼主</span>' : ''}
                            ${remarkBadgeHtml}
                        </div>
                        <div class="floor-sub">
                            <span>${escapeHtml(formatRelativeTime(post.timestamp || post.postdate))}</span>
                            ${post.device ? `<span>· ${escapeHtml(post.device)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="floor-right-meta">
                    ${canFilterAuthor ? `<button type="button" class="mini-btn" data-filter-author="${post.authorid}" data-filter-name="${escapeHtml(post.authorName)}">${isFilteringThis ? '取消只看' : '只看TA'}</button>` : ''}
                    <button type="button" class="mini-btn" data-quote-pid="${post.pid}" data-quote-lou="${post.lou}">引用/回复</button>
                    <span class="floor-num">${floorLabel}</span>
                </div>
            </header>
            <div class="floor-body">
                ${subTitleHtml}
                ${bodyHtml}
            </div>
            ${commentsHtml}
            <footer class="floor-foot">
                <div class="vote-group">
                    <button type="button" class="vote-btn ${voted === 1 ? 'voted-up' : ''}" data-vote-pid="${post.pid}" data-vote-val="1" title="赞同该楼层">
                        👍 <span class="vote-score">${post.score}</span>
                    </button>
                    <span class="vote-sep"></span>
                    <button type="button" class="vote-btn ${voted === -1 ? 'voted-down' : ''}" data-vote-pid="${post.pid}" data-vote-val="-1" title="反对该楼层">
                        👎
                    </button>
                </div>
                <span class="alter-note">${escapeHtml(alterText)}</span>
            </footer>
        `;

        if (isBlocked) {
            return `
                <details class="floor-card is-blocked-floor ${post.lou === 0 ? 'is-op-floor' : ''}" id="floor-pid-${post.pid}" data-pid="${post.pid}" data-lou="${post.lou}" data-page="${post._page || state.readerPage || 1}" data-blocked-uid="${uidNum}">
                    <summary class="blocked-floor-summary">
                        <div class="blocked-summary-left">
                            <span>🚫 已折叠屏蔽用户</span>
                            <span class="blocked-uname" ${userHoverAttr}>${escapeHtml(post.authorName)}</span>
                            ${remarkBadgeHtml}
                            <span>的楼层（${floorLabel}）</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                            <span style="font-size:11.5px;color:var(--txt-muted)">点击展开查看</span>
                            <button type="button" class="mini-btn" data-unblock-uid="${uidNum}" data-unblock-name="${escapeHtml(post.authorName)}">取消屏蔽</button>
                        </div>
                    </summary>
                    <div class="blocked-floor-body">
                        ${innerContentHtml}
                    </div>
                </details>
            `;
        }

        return `
            <section class="floor-card ${post.lou === 0 ? 'is-op-floor' : ''}" id="floor-pid-${post.pid}" data-pid="${post.pid}" data-lou="${post.lou}" data-page="${post._page || state.readerPage || 1}">
                ${innerContentHtml}
            </section>
        `;
    }

    function renderReaderHeader() {
        els.rightHeader.style.display = 'flex';
        if (!state.thread) {
            els.rightSubject.textContent = '选择帖子开始阅读';
            els.rightSubject.title = '';
            els.rightSubject.style.color = 'var(--txt-muted)';
            if (els.rightSubmeta) els.rightSubmeta.style.display = 'none';
            if (els.rightActions) els.rightActions.style.display = 'none';
            return;
        }
        els.rightSubject.style.color = '';
        els.rightSubject.textContent = state.thread.subject;
        els.rightSubject.title = state.thread.subject;
        if (els.rightSubmeta) els.rightSubmeta.style.display = 'flex';
        if (els.rightActions) els.rightActions.style.display = 'flex';
        els.rightBoardChip.textContent = state.thread.boardName || `FID ${state.thread.fid}`;
        els.rightReplyStat.textContent = `${state.thread.replies} 回复`;

        const isOnlyOp = state.readerAuthorId && String(state.readerAuthorId) === String(state.thread.opAuthorId);
        els.onlyOpBtn.classList.toggle('active', Boolean(state.readerAuthorId));
        if (state.readerAuthorId && !isOnlyOp) {
            els.onlyOpBtn.textContent = `只看: ${state.readerAuthorName || state.readerAuthorId} ×`;
        } else {
            els.onlyOpBtn.textContent = '只看楼主';
        }

        const isFavored = Boolean(state.activeTid && state.favoredTids[String(state.activeTid)]);
        if (els.favThreadBtn) {
            els.favThreadBtn.classList.toggle('active', isFavored);
            els.favThreadBtn.textContent = isFavored ? '★ 已收藏' : '☆ 收藏';
            els.favThreadBtn.title = isFavored ? '已收藏本帖，点击取消收藏' : '收藏本帖';
        }
    }

    function updateReaderPager() {
        if (!state.thread || !state.posts.length) {
            els.rightPager.hidden = true;
            return;
        }
        els.rightPager.hidden = false;
        els.rightPageText.textContent = `第 ${state.readerPage} / ${state.readerTotalPages} 页`;
        els.rightStatus.textContent = state.readerLoading
            ? '正在加载后续楼层…'
            : (state.readerPage >= state.readerTotalPages ? '— 已到达帖子末尾 —' : '继续下滑自动加载下一页');
    }

    function renderReaderFull() {
        renderReaderHeader();

        if (!state.activeTid && !state.readerLoading && !state.readerError) {
            els.readerInner.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📖</div>
                    <div style="font-size:15px;font-weight:var(--fw-ui, 700);color:var(--txt-secondary)">在左侧选择板块，点击列表中的帖子即可开始阅读</div>
                    <div style="font-size:12.5px">列表滚动位置会自动保持，支持图片灯箱、折叠块与楼层实时点赞</div>
                </div>
            `;
            els.rightPager.hidden = true;
            els.rightStatus.textContent = '';
            return;
        }

        if (state.readerError && !state.posts.length) {
            els.readerInner.innerHTML = `
                <div class="empty-state">
                    <div style="color:var(--danger);font-weight:var(--fw-ui, 700)">⚠️ ${escapeHtml(state.readerError)}</div>
                    <div style="display:flex;gap:8px;margin-top:8px">
                        <button type="button" class="pill-btn" data-retry-reader="1">重新加载</button>
                        <button type="button" class="pill-btn" data-open-native-thread="1">在原版网页查看</button>
                    </div>
                </div>
            `;
            els.rightPager.hidden = true;
            els.rightStatus.textContent = '';
            return;
        }

        if (!state.posts.length && state.readerLoading) {
            els.readerInner.innerHTML = '<div class="status-line" style="padding-top:80px">正在加载帖子内容…</div>';
            els.rightPager.hidden = true;
            return;
        }

        const headingHtml = state.thread?.subject && state.readerPage === 1
            ? `<h1 class="reader-topic-heading">${escapeHtml(state.thread.subject)}</h1>`
            : '';
        els.readerInner.innerHTML = headingHtml + state.posts.map(p => buildFloorCardHtml(p, state.thread?.opAuthorId)).join('');
        updateReaderPager();
    }

    async function loadThread({
        tid = 0,
        pid = 0,
        page = 1,
        authorid = 0,
        authorName = '',
        append = false,
        syncUrl = true,
        autoLoadBoard = false,
        highlightPid = 0,
        to = false,
    }) {
        const reqId = ++state.readerReqId;
        if (tid) state.activeTid = Number(tid);
        state.readerAuthorId = Number(authorid) || 0;
        state.readerAuthorName = authorName || '';
        state.readerLoading = true;
        state.readerError = '';
        els.shell.classList.add('mobile-reading');

        // 更新中栏选中卡片高亮
        for (const card of els.threadListContent.querySelectorAll('.thread-card')) {
            const match = Number(card.dataset.threadTid) === Number(state.activeTid);
            card.classList.toggle('active', match);
            if (match) card.classList.add('is-read');
        }
        for (const nCard of els.threadListContent.querySelectorAll('.noti-card')) {
            const match = Number(nCard.dataset.notiTid) > 0 && Number(nCard.dataset.notiTid) === Number(state.activeTid);
            nCard.classList.toggle('active', match);
        }

        if (!append) {
            if (els.lightbox?.classList.contains('open')) closeLightbox();
            state.posts = [];
            state.readerPage = page;
            state.readerLoadedPages = new Set();
            els.readerScroll.scrollTop = 0;
            renderReaderFull();
        } else {
            updateReaderPager();
        }

        try {
            const res = await NgaApi.fetchThread({
                tid: state.activeTid,
                pid: (!state.activeTid || to) ? pid : 0,
                page,
                authorid: state.readerAuthorId,
                to: Boolean(to && state.activeTid && pid),
            });
            if (reqId !== state.readerReqId) return;

            for (const p of res.posts) {
                p._page = res.page;
            }

            const targetPid = Number(highlightPid || pid) || 0;
            if (!append && targetPid > 0 && !res.posts.some(p => Number(p.pid) === targetPid)) {
                try {
                    const singleRes = await NgaApi.fetchThread({ tid: 0, pid: targetPid });
                    if (reqId !== state.readerReqId) return;
                    if (singleRes?.posts?.length) {
                        const existingPids = new Set(res.posts.map(p => Number(p.pid)));
                        const extra = singleRes.posts.filter(p => !existingPids.has(Number(p.pid)));
                        if (extra.length) {
                            for (const ep of extra) ep._page = singleRes.page || res.page;
                            res.posts = [...extra, ...res.posts];
                        }
                    }
                } catch { /* ignore */ }
            }

            state.readerLoading = false;
            state.activeTid = res.tid;
            state.thread = res;
            state.readerPage = res.page;
            state.readerTotalPages = res.totalPages;
            if (!append) {
                state.readerLoadedPages = new Set([res.page]);
            } else {
                state.readerLoadedPages.add(res.page);
            }

            markThreadRead(res.tid, res.replies);
            if (!append) {
                const opPost = res.posts[0];
                recordHistory({
                    tid: res.tid,
                    fid: res.fid,
                    subject: res.subject,
                    author: opPost?.authorName || '',
                    boardName: res.boardName,
                });
                if (state.listMode === 'history') renderThreadListFull();
            }

            if (append) {
                const seen = new Set(state.posts.map(p => `${p.pid}:${p.lou}`));
                const fresh = res.posts.filter(p => !seen.has(`${p.pid}:${p.lou}`));
                state.posts.push(...fresh);
                const div = document.createElement('div');
                div.className = 'page-divider';
                div.textContent = `—— 第 ${res.page} 页 ——`;
                els.readerInner.appendChild(div);
                els.readerInner.insertAdjacentHTML('beforeend', fresh.map(p => buildFloorCardHtml(p, res.opAuthorId)).join(''));
                renderReaderHeader();
                updateReaderPager();
            } else {
                state.posts = res.posts;
                renderReaderFull();
            }

            if (syncUrl) syncUrlToState();

            if (highlightPid || pid) {
                const targetPid = highlightPid || pid;
                requestAnimationFrame(() => {
                    const floorEl = els.readerInner.querySelector(`[data-pid="${targetPid}"]`);
                    if (floorEl) {
                        floorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        floorEl.classList.add('flash-highlight');
                        setTimeout(() => floorEl.classList.remove('flash-highlight'), 2000);
                    }
                });
            }

            // 如果用户直接从外部打开某个帖子的 URL，或刷新页面，后台自动加载它所属板块的主题列表
            if (autoLoadBoard && res.fid) {
                const isSavedBoard = state.boards.some(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(res.fid, 0));
                const cachedSubs = Store.get('lastBoardSubForums', null);
                const parentSaved = !isSavedBoard && cachedSubs
                    && Array.isArray(cachedSubs.subFids)
                    && cachedSubs.subFids.includes(Number(res.fid))
                    && state.boards.find(b => boardKeyOf(b.fid, b.stid) === boardKeyOf(cachedSubs.rootFid, cachedSubs.rootStid));

                if (parentSaved) {
                    state.rootFid = parentSaved.fid;
                    state.rootStid = parentSaved.stid || 0;
                    state.activeFid = res.fid;
                    state.activeStid = 0;
                    state.boardName = parentSaved.name || cachedSubs.rootName || `版面 ${parentSaved.fid}`;
                    state.tempBoard = null;
                    renderBoardList();
                    // 后台恢复主版面的子版块胶囊，避免子版块帖子刷新后丢失主版面上下文
                    NgaApi.fetchBoard({ fid: state.rootFid, stid: state.rootStid, page: 1 })
                        .then(rootRes => {
                            if (state.listMode === 'board' && state.rootFid === parentSaved.fid && rootRes.subForums?.length) {
                                state.subForums = rootRes.subForums;
                                renderMidHeaderAndControls();
                            }
                        })
                        .catch(() => {});
                    loadBoardPage(1, false, false);
                } else {
                    state.rootFid = res.fid;
                    state.rootStid = 0;
                    state.activeFid = res.fid;
                    state.activeStid = 0;
                    state.boardName = res.boardName || `版面 ${res.fid}`;
                    ensureTempBoardIfExternal(res.fid, 0, state.boardName);
                    renderBoardList();
                    loadBoardPage(1, false, false);
                }
            }
        } catch (err) {
            if (reqId !== state.readerReqId) return;
            state.readerLoading = false;
            state.readerError = err instanceof Error ? err.message : String(err);
            if (append) {
                showToast(`加载第 ${page} 页失败：${state.readerError}`);
                updateReaderPager();
            } else {
                renderReaderFull();
            }
        }
    }

    // =========================================================================
    // 13. 添加板块模态框、页内原版发帖/登录模态框与全屏图片灯箱
    // =========================================================================
    function renderAddBoardModal() {
        const categories = ['全部', ...new Set(PRESET_DIRECTORY.map(b => b.cat))];
        els.addCatStrip.innerHTML = categories.map(c => `
            <button type="button" class="sub-chip ${state.addModalCat === c ? 'active' : ''}" data-add-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>
        `).join('');

        const q = state.addModalQuery.trim().toLowerCase();
        const sourceList = state.addModalOnlineResults || PRESET_DIRECTORY.filter(b => {
            if (state.addModalCat !== '全部' && b.cat !== state.addModalCat) return false;
            if (!q) return true;
            return b.name.toLowerCase().includes(q)
                || (b.desc || '').toLowerCase().includes(q)
                || String(b.fid).includes(q);
        });

        const existingKeys = new Set(state.boards.map(b => boardKeyOf(b.fid, b.stid)));
        if (!sourceList.length) {
            els.presetGrid.innerHTML = '<div class="status-line" style="grid-column:1/-1">未匹配到内置版面，可点击“在线全站搜索”或在上方直接粘贴链接/输入 FID 添加</div>';
            return;
        }
        els.presetGrid.innerHTML = sourceList.map((b, i) => {
            const added = existingKeys.has(boardKeyOf(b.fid, b.stid));
            return `
                <div class="preset-card ${added ? 'added' : ''}" data-preset-idx="${i}" data-fid="${b.fid}" data-stid="${b.stid || 0}" data-name="${escapeHtml(b.name)}" data-desc="${escapeHtml(b.desc || '')}">
                    <div style="min-width:0">
                        <div style="font-weight:var(--fw-ui, 700);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.name)}</div>
                        <div style="font-size:11px;color:var(--txt-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.desc || `FID ${b.fid}`)}</div>
                    </div>
                    <span class="stat-pill ${added ? '' : 'up'}">${added ? '已添加' : '+ 添加'}</span>
                </div>
            `;
        }).join('');
    }

    async function handleManualBoardAdd(rawInput) {
        const val = String(rawInput || '').trim();
        if (!val) return;
        let fid = 0;
        let stid = 0;

        // 支持直接粘贴 URL、t前缀合集号、纯数字 FID
        if (val.includes('fid=') || val.includes('stid=')) {
            try {
                const u = new URL(val, location.origin);
                fid = Number(u.searchParams.get('fid')) || 0;
                stid = Number(u.searchParams.get('stid')) || 0;
            } catch { /* ignore */ }
        } else if (/^t(\d+)$/i.test(val)) {
            stid = Number(val.slice(1));
        } else if (/^-?\d+$/.test(val)) {
            fid = Number(val);
        }

        if (!fid && !stid) {
            // 当作关键词在线搜索版面
            try {
                const list = await NgaApi.searchBoardsOnline(val);
                state.addModalOnlineResults = list;
                renderAddBoardModal();
                showToast(list.length ? `找到 ${list.length} 个匹配版面` : '未搜到匹配版面（在线搜索需登录）');
            } catch (err) {
                showToast(err instanceof Error ? err.message : '搜索版面失败');
            }
            return;
        }

        const key = boardKeyOf(fid, stid);
        if (state.boards.some(b => boardKeyOf(b.fid, b.stid) === key)) {
            showToast('该板块已在左侧列表中');
            return;
        }

        let resolvedName = stid ? `合集 #${stid}` : `版面 ${fid}`;
        try {
            const info = await NgaApi.fetchBoard({ fid, stid, page: 1 });
            if (info.boardName) resolvedName = info.boardName;
            if (info.fid && !fid) fid = info.fid;
        } catch { /* 即使需权限无法预读标题，也允许先按编号加入 */ }

        state.boards.push({
            fid,
            stid,
            name: resolvedName,
            desc: stid ? `合集 #${stid}` : `FID ${fid}`,
        });
        saveBoards();
        renderBoardList();
        renderAddBoardModal();
        els.manualBoardInput.value = '';
        showToast(`已添加板块：${resolvedName}`);
    }

    // 页内原生模态框（发新帖 / 回复 / 引用 / 登录 / 切换账号 / 退出 / 消息）
    function openNativeModal({ title, url, mode = 'post' }) {
        clearInterval(loginPollTimer);
        if (loginMessageHandler) {
            window.removeEventListener('message', loginMessageHandler);
            loginMessageHandler = null;
        }

        const isAccountMode = mode === 'login' || mode === 'logout';
        const fullUrl = buildNativeUrl(url);
        els.nativeModalCard?.classList.toggle('large', !isAccountMode);
        els.nativeModalCard?.classList.toggle('login-mode', isAccountMode);
        els.nativeModalCard?.classList.remove('login-wide');
        els.nativeModalTitle.textContent = title;
        els.nativeExternalLink.href = fullUrl;
        els.nativeIframe.src = 'about:blank';
        els.nativeModal.classList.add('open');

        let initialLoadDone = false;
        els.nativeIframe.onload = () => {
            try {
                const doc = els.nativeIframe.contentDocument;
                const win = els.nativeIframe.contentWindow;
                if (!doc || !win) return;

                // 注入精简样式：账号窗口保持零边距无双滚动条，发帖/消息窗口隐藏原站页头页脚
                if (!doc.getElementById('nga-tablet-iframe-clean')) {
                    const st = doc.createElement('style');
                    st.id = 'nga-tablet-iframe-clean';
                    st.textContent = isAccountMode
                        ? `
                            #nga-tablet-return-btn { display: none !important; }
                            html, body {
                                margin: 0 !important;
                                padding: 0 !important;
                                width: 100% !important;
                                height: 100% !important;
                                overflow: hidden !important;
                                background: #fff8e7 !important;
                            }
                            #iff {
                                width: 100% !important;
                                height: 100% !important;
                                border: 0 !important;
                                display: block !important;
                            }
                        `
                        : `
                            #custombg, #mainmenu, #m_nav, #footer, #nga-tablet-return-btn,
                            .bbs_ads9_add, #bbs_ads9_add { display: none !important; }
                            body { padding: 8px 12px !important; background: #fff8e7 !important; }
                        `;
                    (doc.head || doc.documentElement)?.appendChild(st);
                }

                if (isAccountMode) {
                    const innerFrame = doc.getElementById('iff');
                    if (innerFrame) {
                        innerFrame.removeAttribute('scrolling');
                        innerFrame.scrolling = 'auto';
                    }
                }

                const href = win.location.href;
                const bodyText = doc.body?.textContent || '';

                if (mode === 'post' && initialLoadDone) {
                    const finished = /发贴完毕|发帖完毕|修改完毕|操作成功/.test(bodyText)
                        || (win.location.pathname !== '/post.php' && href !== 'about:blank');
                    if (finished) {
                        showToast('发布成功，正在刷新内容…');
                        setTimeout(() => {
                            closeNativeModal();
                            if (state.activeTid && title.includes('回复')) {
                                loadThread({
                                    tid: state.activeTid,
                                    page: state.readerPage,
                                    authorid: state.readerAuthorId,
                                    authorName: state.readerAuthorName,
                                    syncUrl: false,
                                });
                            } else if (state.listMode === 'board') {
                                loadBoardPage(1, false, false);
                            }
                        }, 650);
                    }
                }
                if (href !== 'about:blank') initialLoadDone = true;
            } catch { /* 跨域跳转（如第三方登录页）忽略访问异常 */ }
        };

        els.nativeIframe.src = fullUrl;

        if (isAccountMode) {
            let syncingAccount = false;
            const syncAccountAfterChange = async () => {
                if (syncingAccount) return;
                syncingAccount = true;
                clearInterval(loginPollTimer);
                NgaApi.resetFavFolderCache();
                state.favoredTids = {};
                Store.set('favoredTids', {});
                state.user = await NgaApi.fetchCurrentUser();
                state.notifications = state.user.notifications || [];
                renderUserBar();
                if (state.user.loggedIn) {
                    NgaApi.fetchBoard({ favor: true, page: 1 })
                        .then(res => mergeFavoriteThreadsIntoCache(res.threads))
                        .catch(() => {});
                } else if (state.activeTid) {
                    renderReaderHeader();
                }
                closeNativeModal();
                showToast(state.user.loggedIn ? `欢迎回来，${state.user.username}` : '已退出当前账号');
                if (state.listMode === 'board') loadBoardPage(1, false, false);
                else if (state.listMode === 'favor') switchSpecialList('favor', false);
                else if (state.listMode === 'messages') switchSpecialList('messages', false);
            };

            loginMessageHandler = e => {
                if (typeof e.data !== 'string') return;
                if (e.data === 'loginFrameWindowWidth50') {
                    els.nativeModalCard?.classList.add('login-wide');
                } else if (e.data === 'loginFrameWindowWidth25') {
                    els.nativeModalCard?.classList.remove('login-wide');
                } else if (e.data.startsWith('locationReload') || e.data.startsWith('closeAccountUi')) {
                    syncAccountAfterChange();
                }
            };
            window.addEventListener('message', loginMessageHandler);

            const prevUidCookie = readCookie('ngaPassportUid') || (state.user.uid ? String(state.user.uid) : '');
            loginPollTimer = setInterval(() => {
                const uidNow = readCookie('ngaPassportUid') || '';
                if (mode === 'login' && uidNow && /^\d+$/.test(uidNow) && uidNow !== prevUidCookie) {
                    syncAccountAfterChange();
                } else if (prevUidCookie && !uidNow) {
                    syncAccountAfterChange();
                }
            }, 900);
        }
    }

    function closeNativeModal() {
        clearInterval(loginPollTimer);
        if (loginMessageHandler) {
            window.removeEventListener('message', loginMessageHandler);
            loginMessageHandler = null;
        }
        els.nativeModal.classList.remove('open');
        els.nativeIframe.onload = null;
        els.nativeIframe.src = 'about:blank';
    }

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

    function bindAllEvents() {
        // 侧栏收起、抽屉开关、快速主题切换
        els.collapseBtn.addEventListener('click', () => {
            if (window.innerWidth <= 1099) {
                els.shell.classList.remove('drawer-open');
                return;
            }
            state.sidebarCollapsed = !state.sidebarCollapsed;
            Store.set('sidebarCollapsed', state.sidebarCollapsed);
            applyShellAttributes();
        });

        els.drawerToggleBtn.addEventListener('click', () => {
            state.sidebarCollapsed = false;
            applyShellAttributes();
            els.shell.classList.toggle('drawer-open');
        });
        els.drawerMask.addEventListener('click', () => els.shell.classList.remove('drawer-open'));

        els.quickThemeBtn.addEventListener('click', () => {
            const order = ['light', 'warm', 'dark'];
            const next = order[(order.indexOf(state.theme) + 1) % order.length];
            state.theme = next;
            Store.set('theme', next);
            applyShellAttributes();
            const names = { light: '浅色极简', warm: 'NGA 标志暖黄', dark: '深色夜间' };
            showToast(`已切换至：${names[next]}`);
        });

        // 拖拽调节左右列宽
        bindColumnResizer(
            els.resizerLeft,
            () => state.leftWidth,
            w => {
                state.leftWidth = Math.min(340, Math.max(180, w));
                els.shell.style.setProperty('--left-w', `${state.leftWidth}px`);
            },
            () => Store.set('leftWidth', state.leftWidth)
        );
        bindColumnResizer(
            els.resizerMid,
            () => state.midWidth,
            w => {
                state.midWidth = Math.min(640, Math.max(280, w));
                els.shell.style.setProperty('--mid-w', `${state.midWidth}px`);
            },
            () => Store.set('midWidth', state.midWidth)
        );

        // 板块管理、点击切换、删除与拖拽排序
        els.editBoardsBtn.addEventListener('click', () => {
            state.editBoards = !state.editBoards;
            renderBoardList();
        });

        const openAddModal = () => {
            state.addModalCat = '全部';
            state.addModalQuery = '';
            state.addModalOnlineResults = null;
            els.manualBoardInput.value = '';
            renderAddBoardModal();
            els.addBoardModal.classList.add('open');
            setTimeout(() => els.manualBoardInput.focus(), 50);
        };
        els.openAddBoardBtn.addEventListener('click', openAddModal);
        els.collapsedAddBtn.addEventListener('click', openAddModal);
        els.closeAddBoardBtn.addEventListener('click', () => els.addBoardModal.classList.remove('open'));
        els.addBoardModal.addEventListener('click', e => {
            if (e.target === els.addBoardModal) els.addBoardModal.classList.remove('open');
        });

        els.boardList.addEventListener('click', e => {
            const dismissTempBtn = e.target.closest('[data-dismiss-temp]');
            if (dismissTempBtn && state.tempBoard) {
                e.stopPropagation();
                state.tempBoard = null;
                renderBoardList();
                return;
            }
            const pinBtn = e.target.closest('[data-pin-temp]');
            if (pinBtn && state.tempBoard) {
                e.stopPropagation();
                state.boards.unshift({ ...state.tempBoard, desc: state.tempBoard.stid ? `合集 #${state.tempBoard.stid}` : `FID ${state.tempBoard.fid}` });
                const name = state.tempBoard.name;
                state.tempBoard = null;
                saveBoards();
                renderBoardList();
                showToast(`已固定到侧栏：${name}`);
                return;
            }
            const delBtn = e.target.closest('[data-del-idx]');
            if (delBtn) {
                e.stopPropagation();
                const idx = Number(delBtn.dataset.delIdx);
                if (state.boards.length <= 1) {
                    showToast('请至少保留一个板块');
                    return;
                }
                const [removed] = state.boards.splice(idx, 1);
                saveBoards();
                renderBoardList();
                showToast(`已移除：${removed.name}`);
                return;
            }
            const tempItem = e.target.closest('[data-temp-board]');
            if (tempItem && state.tempBoard) {
                selectBoard({ fid: state.tempBoard.fid, stid: state.tempBoard.stid, name: state.tempBoard.name });
                return;
            }
            const item = e.target.closest('[data-board-idx]');
            if (item) {
                const b = state.boards[Number(item.dataset.boardIdx)];
                if (b) selectBoard({ fid: b.fid, stid: b.stid, name: b.name });
            }
        });

        // 板块 HTML5 拖拽排序
        let dragSrcIdx = null;
        els.boardList.addEventListener('dragstart', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item) return;
            dragSrcIdx = Number(item.dataset.boardIdx);
            item.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });
        els.boardList.addEventListener('dragend', () => {
            dragSrcIdx = null;
            for (const n of els.boardList.querySelectorAll('.board-item')) {
                n.classList.remove('dragging', 'drag-over');
            }
        });
        els.boardList.addEventListener('dragover', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item || dragSrcIdx === null) return;
            e.preventDefault();
            for (const n of els.boardList.querySelectorAll('.board-item')) n.classList.remove('drag-over');
            item.classList.add('drag-over');
        });
        els.boardList.addEventListener('drop', e => {
            const item = e.target.closest('[data-board-idx]');
            if (!item || dragSrcIdx === null) return;
            e.preventDefault();
            const targetIdx = Number(item.dataset.boardIdx);
            if (targetIdx !== dragSrcIdx) {
                const [moved] = state.boards.splice(dragSrcIdx, 1);
                state.boards.splice(targetIdx, 0, moved);
                saveBoards();
                renderBoardList();
            }
        });

        // 添加板块模态框事件
        els.addCatStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-add-cat]');
            if (!chip) return;
            state.addModalCat = chip.dataset.addCat;
            state.addModalOnlineResults = null;
            renderAddBoardModal();
        });
        els.manualBoardInput.addEventListener('input', () => {
            state.addModalQuery = els.manualBoardInput.value;
            state.addModalOnlineResults = null;
            renderAddBoardModal();
        });
        els.manualBoardForm.addEventListener('submit', e => {
            e.preventDefault();
            handleManualBoardAdd(els.manualBoardInput.value);
        });
        els.presetGrid.addEventListener('click', e => {
            const card = e.target.closest('[data-fid]');
            if (!card) return;
            const fid = Number(card.dataset.fid) || 0;
            const stid = Number(card.dataset.stid) || 0;
            const name = card.dataset.name || '';
            const desc = card.dataset.desc || '';
            const key = boardKeyOf(fid, stid);
            const idx = state.boards.findIndex(b => boardKeyOf(b.fid, b.stid) === key);
            if (idx >= 0) {
                if (state.boards.length > 1) {
                    state.boards.splice(idx, 1);
                    saveBoards();
                    renderBoardList();
                    renderAddBoardModal();
                    showToast(`已移除：${name}`);
                }
            } else {
                state.boards.push({ fid, stid, name, desc });
                saveBoards();
                renderBoardList();
                renderAddBoardModal();
                showToast(`已添加：${name}`);
            }
        });
        els.syncFavBoardsBtn.addEventListener('click', async () => {
            if (els.syncFavBoardsBtn.disabled) return;
            try {
                els.syncFavBoardsBtn.disabled = true;
                els.syncFavBoardsBtn.textContent = '同步中…';
                const remote = await NgaApi.fetchFavoriteBoards();
                if (!remote.length) {
                    showToast('未获取到收藏版面（请确认已登录并在原站收藏过版面）');
                } else {
                    const seen = new Set(state.boards.map(b => boardKeyOf(b.fid, b.stid)));
                    let addedCount = 0;
                    for (const rb of remote) {
                        const k = boardKeyOf(rb.fid, rb.stid);
                        if (!seen.has(k)) {
                            seen.add(k);
                            state.boards.push(rb);
                            addedCount++;
                        }
                    }
                    saveBoards();
                    renderBoardList();
                    renderAddBoardModal();
                    showToast(addedCount > 0 ? `成功同步导入 ${addedCount} 个收藏版面` : '所有收藏版面已在列表中');
                }
            } catch (err) {
                showToast(`同步失败：${err instanceof Error ? err.message : String(err)}`);
            } finally {
                els.syncFavBoardsBtn.disabled = false;
                els.syncFavBoardsBtn.textContent = '☁ 一键同步账号收藏版面';
            }
        });

        // 左下角用户菜单事件
        els.userTrigger.addEventListener('click', e => {
            e.stopPropagation();
            els.userPopover.classList.toggle('open');
        });
        shadow.addEventListener('click', e => {
            if (!e.target.closest('#user-popover') && !e.target.closest('#user-trigger')) {
                els.userPopover.classList.remove('open');
            }
            if (!e.target.closest('#user-hover-card') && !e.target.closest('[data-user-uid]')) {
                closeUserHoverCard(true);
            }
            if (!e.target.closest('#mid-pager')) els.midPagerPop.classList.remove('open');
            if (!e.target.closest('#right-pager')) els.rightPagerPop.classList.remove('open');
        });

        // 全局监听指向用户名（[data-user-uid]）：弹出用户信息四宫格 + 备注 + 屏蔽悬浮卡
        els.shell.addEventListener('mouseover', e => {
            if (e.target.closest('#user-hover-card')) {
                clearTimeout(hoverHideTimer);
                return;
            }
            const userEl = e.target.closest('[data-user-uid]');
            if (!userEl) return;
            const uid = Number(userEl.dataset.userUid) || 0;
            if (uid <= 0) return;
            clearTimeout(hoverHideTimer);
            clearTimeout(hoverShowTimer);
            hoverShowTimer = setTimeout(() => {
                openUserHoverCard(userEl);
            }, 60);
        });
        els.shell.addEventListener('mouseout', e => {
            const fromUser = e.target.closest('[data-user-uid]');
            const fromCard = e.target.closest('#user-hover-card');
            if (!fromUser && !fromCard) return;
            const toEl = e.relatedTarget instanceof Element ? e.relatedTarget : null;
            if (toEl && (toEl.closest('#user-hover-card') || toEl.closest('[data-user-uid]') === fromUser)) {
                return;
            }
            closeUserHoverCard(false);
        });
        els.userHoverCard.addEventListener('mouseenter', () => {
            clearTimeout(hoverHideTimer);
        });
        els.userHoverCard.addEventListener('mouseleave', () => {
            closeUserHoverCard(false);
        });

        // 悬浮卡片内：复制 UID、保存/清除备注、屏蔽/取消屏蔽用户、只看TA
        els.ucardUidBtn.addEventListener('click', () => {
            const uid = state.hoverCard.uid;
            if (!uid) return;
            navigator.clipboard?.writeText?.(String(uid)).catch(() => {});
            showToast(`已复制 UID：${uid}`);
        });
        els.ucardRemarkForm.addEventListener('submit', e => {
            e.preventDefault();
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            const val = els.ucardRemarkInput.value.trim();
            setUserRemark(uid, uname, val);
            els.ucardRemarkInput.blur();
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(val ? `已为「${uname}」添加备注：${val}` : `已清除「${uname}」的备注`);
        });
        els.ucardClearRemarkBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            els.ucardRemarkInput.value = '';
            setUserRemark(uid, uname, '');
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(`已清除「${uname}」的备注`);
        });
        els.ucardBlockBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || `UID:${uid}`;
            const nextBlocked = !isUserBlocked(uid, uname);
            setUserBlocked(uid, uname, nextBlocked);
            updateUserHoverCardContent(userProfileCache.get(String(uid)) || buildUserStatsFromNgaU(uid, {}, {}, {}, uname), false);
            showToast(nextBlocked ? `🚫 已屏蔽「${uname}」（已折叠其楼层并隐藏其主题）` : `已取消屏蔽「${uname}」`);
        });
        els.ucardFilterBtn.addEventListener('click', () => {
            const { uid } = state.hoverCard;
            if (!uid || !state.activeTid) return;
            const uname = els.ucardUname.textContent || state.hoverCard.name || '';
            const nextId = Number(state.readerAuthorId) === Number(uid) ? 0 : Number(uid);
            closeUserHoverCard(true);
            loadThread({
                tid: state.activeTid,
                page: 1,
                authorid: nextId,
                authorName: nextId ? uname : '',
            });
        });

        // 备注与屏蔽管理模态框事件
        els.closeUserManageBtn.addEventListener('click', () => els.userManageModal.classList.remove('open'));
        els.userManageModal.addEventListener('click', e => {
            if (e.target === els.userManageModal) els.userManageModal.classList.remove('open');
        });
        els.userManageTabStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-umanage-tab]');
            if (!chip) return;
            state.userManageTab = chip.dataset.umanageTab || 'remarks';
            renderUserManageModal();
        });
        els.uManageForm.addEventListener('submit', e => {
            e.preventDefault();
            const uid = Number(els.uManageUidInput.value) || 0;
            const uname = els.uManageNameInput.value.trim() || (uid > 0 ? `UID:${uid}` : '');
            if (uid <= 0) {
                showToast('请输入有效的数字 UID');
                els.uManageUidInput.focus();
                return;
            }
            if (state.userManageTab === 'remarks') {
                const note = els.uManageNoteInput.value.trim();
                if (!note) {
                    showToast('请输入备注标签');
                    els.uManageNoteInput.focus();
                    return;
                }
                setUserRemark(uid, uname, note);
                els.uManageUidInput.value = '';
                els.uManageNameInput.value = '';
                els.uManageNoteInput.value = '';
                showToast(`已保存「${uname}」的备注：${note}`);
            } else {
                setUserBlocked(uid, uname, true);
                els.uManageUidInput.value = '';
                els.uManageNameInput.value = '';
                showToast(`🚫 已屏蔽用户：${uname}`);
            }
        });
        els.userManageList.addEventListener('click', e => {
            const editBtn = e.target.closest('[data-edit-remark-row]');
            if (editBtn) {
                els.uManageUidInput.value = editBtn.dataset.editRemarkRow || '';
                els.uManageNameInput.value = editBtn.dataset.editName || '';
                els.uManageNoteInput.value = editBtn.dataset.editVal || '';
                els.uManageNoteInput.focus();
                return;
            }
            const delRemarkBtn = e.target.closest('[data-del-remark-uid]');
            if (delRemarkBtn) {
                const rUid = Number(delRemarkBtn.dataset.delRemarkUid) || 0;
                if (rUid > 0) {
                    setUserRemark(rUid, '', '');
                    showToast('已删除该条用户备注');
                }
                return;
            }
            const unblockBtn = e.target.closest('[data-unblock-uid]');
            if (unblockBtn) {
                const bUid = Number(unblockBtn.dataset.unblockUid) || 0;
                const bName = unblockBtn.dataset.unblockName || `UID:${bUid}`;
                if (bUid > 0) {
                    setUserBlocked(bUid, bName, false);
                    showToast(`已取消屏蔽「${bName}」`);
                }
            }
        });

        // 外观与阅读设置模态框事件
        els.closeSettingsBtn.addEventListener('click', () => els.settingsModal.classList.remove('open'));
        els.settingsModal.addEventListener('click', e => {
            if (e.target === els.settingsModal) {
                els.settingsModal.classList.remove('open');
                return;
            }
            const themeBtn = e.target.closest('[data-set-theme]');
            if (themeBtn) {
                state.theme = themeBtn.dataset.setTheme;
                Store.set('theme', state.theme);
                applyShellAttributes();
                return;
            }
            const fontBtn = e.target.closest('[data-set-font]');
            if (fontBtn) {
                state.fontSize = fontBtn.dataset.setFont;
                Store.set('fontSize', state.fontSize);
                applyShellAttributes();
                return;
            }
            const weightBtn = e.target.closest('[data-set-weight]');
            if (weightBtn) {
                state.fontWeight = String(weightBtn.dataset.setWeight || '700');
                Store.set('fontWeight', state.fontWeight);
                applyShellAttributes();
            }
        });

        els.userPopover.addEventListener('click', e => {
            if (e.target.closest('#checkin-main-btn')) {
                performDailyCheckIn({ silent: false });
                return;
            }
            if (e.target.closest('#auto-checkin-btn')) {
                e.stopPropagation();
                state.autoCheckIn = !state.autoCheckIn;
                Store.set('autoCheckIn', state.autoCheckIn);
                renderUserBar();
                showToast(state.autoCheckIn ? '已开启每日自动签到' : '已关闭每日自动签到');
                if (state.autoCheckIn && state.user.loggedIn && !getCurrentUserCheckInRecord()) {
                    performDailyCheckIn({ silent: true });
                }
                return;
            }
            const actionBtn = e.target.closest('[data-menu-action]');
            if (!actionBtn) return;
            const act = actionBtn.dataset.menuAction;
            els.userPopover.classList.remove('open');
            if (act === 'favor') {
                switchSpecialList('favor');
            } else if (act === 'history') {
                switchSpecialList('history');
            } else if (act === 'messages') {
                switchSpecialList('messages', false);
            } else if (act === 'pm') {
                openNativeModal({ title: '站内短消息（私信）', url: '/nuke.php?func=message', mode: 'message' });
            } else if (act === 'settings') {
                applyShellAttributes();
                els.settingsModal.classList.add('open');
            } else if (act === 'userManage') {
                state.userManageTab = 'remarks';
                renderUserManageModal();
                els.userManageModal.classList.add('open');
            } else if (act === 'login') {
                openNativeModal({
                    title: state.user.loggedIn ? '切换 NGA 账号' : '登录 NGA 账号',
                    url: '/nuke.php?__lib=login&__act=account&login',
                    mode: 'login',
                });
            } else if (act === 'logout') {
                openNativeModal({
                    title: '退出当前账号',
                    url: '/nuke.php?__lib=login&__act=account&logout',
                    mode: 'logout',
                });
            } else if (act === 'native') {
                location.href = buildNativeUrl(location.href);
            }
        });

        // 字体族选择、自定义字体输入与本机字体枚举
        els.fontFamilySelect.addEventListener('change', () => {
            state.fontFamily = els.fontFamilySelect.value;
            Store.set('fontFamily', state.fontFamily);
            applyShellAttributes();
            if (state.fontFamily === 'custom') {
                setTimeout(() => els.customFontInput.focus(), 40);
            }
        });
        const onCustomFontUpdate = () => {
            state.customFont = els.customFontInput.value.trim();
            Store.set('customFont', state.customFont);
            applyShellAttributes();
        };
        els.customFontInput.addEventListener('input', onCustomFontUpdate);
        els.customFontInput.addEventListener('change', onCustomFontUpdate);
        els.detectFontsBtn.addEventListener('click', async e => {
            e.stopPropagation();
            if (typeof window.queryLocalFonts !== 'function') {
                showToast('当前浏览器不支持自动读取，请直接输入系统已安装字体名称');
                els.customFontInput.focus();
                return;
            }
            try {
                els.detectFontsBtn.textContent = '…';
                const fonts = await window.queryLocalFonts();
                const seen = new Set();
                for (const f of fonts) {
                    if (f?.family) seen.add(f.family);
                }
                const cjkRegex = /[\u4e00-\u9fff]|SC|CN|CJK|Hei|Song|Kai|Yuan|YaHei|Deng|WenKai|MiSans|Harmony|PingFang|Sarasa|Noto|Source/i;
                const sorted = [...seen].sort((a, b) => {
                    const ac = cjkRegex.test(a) ? 0 : 1;
                    const bc = cjkRegex.test(b) ? 0 : 1;
                    return ac !== bc ? ac - bc : a.localeCompare(b, 'zh-CN');
                });
                els.localFontsDatalist.innerHTML = sorted
                    .map(name => `<option value="${escapeHtml(name)}"></option>`)
                    .join('');
                els.customFontInput.focus();
                showToast(`已读取 ${sorted.length} 款本机字体，可在输入框搜索或下拉选择`);
            } catch {
                showToast('未获得本机字体读取授权，可直接手动输入字体名称');
            } finally {
                els.detectFontsBtn.textContent = '读取';
            }
        });

        // 中栏头部与列表事件
        els.searchToggleBtn.addEventListener('click', () => {
            state.searchOpen = !state.searchOpen;
            renderMidHeaderAndControls();
            if (state.searchOpen) setTimeout(() => els.midSearchInput.focus(), 40);
        });
        els.midSearchBar.addEventListener('submit', e => {
            e.preventDefault();
            state.searchKey = els.midSearchInput.value.trim();
            loadBoardPage(1, false, false);
        });
        els.midSearchClear.addEventListener('click', () => {
            els.midSearchInput.value = '';
            if (state.searchKey) {
                state.searchKey = '';
                loadBoardPage(1, false, false);
            } else {
                state.searchOpen = false;
                renderMidHeaderAndControls();
            }
        });
        els.refreshListBtn.addEventListener('click', () => {
            if (state.listMode === 'history') renderThreadListFull();
            else if (state.listMode === 'messages') loadNotificationsList();
            else loadBoardPage(1, false, false);
        });
        els.newPostBtn.addEventListener('click', () => {
            const fid = state.activeFid || state.rootFid;
            if (!fid) return;
            openNativeModal({
                title: `发新帖 · ${state.boardName}`,
                url: `/post.php?action=new&fid=${fid}`,
                mode: 'post',
            });
        });

        els.subforumStrip.addEventListener('click', e => {
            const chip = e.target.closest('[data-sub-fid]');
            if (!chip) return;
            state.activeFid = Number(chip.dataset.subFid) || state.rootFid;
            state.activeStid = Number(chip.dataset.subStid) || 0;
            loadBoardPage(1, false, true);
        });

        els.pinnedToggleBtn.addEventListener('click', () => {
            const bKey = boardKeyOf(state.activeFid, state.activeStid);
            state.pinnedExpanded[bKey] = !state.pinnedExpanded[bKey];
            Store.set('pinnedExpanded', state.pinnedExpanded);
            renderMidHeaderAndControls();
        });
        els.pinnedList.addEventListener('click', e => {
            const row = e.target.closest('[data-thread-tid]');
            if (row) loadThread({ tid: Number(row.dataset.threadTid), page: 1 });
        });

        els.threadListContent.addEventListener('click', async e => {
            if (e.target.closest('#clear-history-btn')) {
                state.history = [];
                Store.set('history', []);
                renderThreadListFull();
                showToast('已清空本地浏览历史');
                return;
            }
            const notiTabBtn = e.target.closest('[data-noti-tab]');
            if (notiTabBtn) {
                const nextTab = notiTabBtn.dataset.notiTab || 'inbox';
                if (state.notiTab === nextTab) return;
                state.notiTab = nextTab;
                renderMidHeaderAndControls();
                if (nextTab === 'inbox') {
                    loadNotificationsList();
                } else {
                    loadBoardPage(1, false, false);
                }
                return;
            }
            if (e.target.closest('#open-pm-inbox-btn')) {
                openNativeModal({ title: '站内短消息（私信）', url: '/nuke.php?func=message', mode: 'message' });
                return;
            }
            if (e.target.closest('#mark-all-noti-read-btn')) {
                state.notifications.forEach(n => { n.unread = false; });
                const cacheKey = `notiCache:${state.user.uid || readCookie('ngaPassportUid') || '0'}`;
                Store.set(cacheKey, state.notifications);
                state.user.unread = 0;
                renderUserBar();
                renderThreadListFull();
                showToast('已将全部提醒标为已读');
                return;
            }
            if (e.target.closest('#clear-noti-btn')) {
                await NgaApi.clearNotifications(state.user.uid);
                state.notifications = [];
                state.user.unread = 0;
                renderUserBar();
                renderThreadListFull();
                showToast('已清空提醒信息');
                return;
            }
            const muteBtn = e.target.closest('[data-noti-mute-tid]');
            if (muteBtn) {
                e.stopPropagation();
                const mTid = Number(muteBtn.dataset.notiMuteTid) || 0;
                const mPid = Number(muteBtn.dataset.notiMutePid) || 0;
                try {
                    const msg = await NgaApi.muteNotification(mTid, mPid);
                    showToast(msg);
                } catch (err) {
                    showToast(`操作失败：${err instanceof Error ? err.message : String(err)}`);
                }
                return;
            }
            const markNotiRead = cardEl => {
                if (!cardEl) return;
                const nid = cardEl.dataset.notiId;
                const item = state.notifications.find(n => n.id === nid);
                if (item && item.unread) {
                    item.unread = false;
                    const cacheKey = `notiCache:${state.user.uid || readCookie('ngaPassportUid') || '0'}`;
                    Store.set(cacheKey, state.notifications);
                    state.user.unread = state.notifications.filter(n => n.unread).length;
                    cardEl.classList.remove('is-unread');
                    cardEl.querySelector('.noti-dot-inline')?.remove();
                    renderUserBar();
                }
            };
            const singlePidBtn = e.target.closest('[data-noti-single-pid]');
            if (singlePidBtn) {
                e.stopPropagation();
                const nCard = singlePidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const sPid = Number(singlePidBtn.dataset.notiSinglePid) || 0;
                const sTid = Number(singlePidBtn.dataset.notiTid) || 0;
                const sPage = Number(singlePidBtn.dataset.notiPage) || 0;
                if (sTid && sPage > 0) {
                    loadThread({ tid: sTid, page: sPage, highlightPid: sPid });
                } else if (sTid && sPid) {
                    loadThread({ tid: sTid, pid: sPid, page: 1, to: true, highlightPid: sPid });
                } else if (sPid) {
                    loadThread({ tid: 0, pid: sPid, highlightPid: sPid });
                }
                return;
            }
            const myPidBtn = e.target.closest('[data-noti-my-pid]');
            if (myPidBtn && myPidBtn.tagName === 'BUTTON') {
                e.stopPropagation();
                const nCard = myPidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const mPid = Number(myPidBtn.dataset.notiMyPid) || 0;
                const mTid = Number(myPidBtn.dataset.notiTid) || 0;
                if (mTid && mPid) {
                    loadThread({ tid: mTid, pid: mPid, page: 1, to: true, highlightPid: mPid });
                } else if (mPid) {
                    loadThread({ tid: 0, pid: mPid, highlightPid: mPid });
                }
                return;
            }
            const pmMidBtn = e.target.closest('[data-noti-pm-mid]');
            if (pmMidBtn) {
                e.stopPropagation();
                const nCard = pmMidBtn.closest('.noti-card');
                markNotiRead(nCard);
                const mid = Number(pmMidBtn.dataset.notiPmMid) || 0;
                openNativeModal({
                    title: `站内短消息 #${mid}`,
                    url: mid > 0 ? `/nuke.php?func=message#mid=${mid}` : '/nuke.php?func=message',
                    mode: 'message',
                });
                return;
            }
            const notiCard = e.target.closest('.noti-card');
            if (notiCard) {
                markNotiRead(notiCard);
                const pmMid = Number(notiCard.dataset.notiPm) || 0;
                if (pmMid > 0) {
                    openNativeModal({
                        title: `站内短消息 #${pmMid}`,
                        url: `/nuke.php?func=message#mid=${pmMid}`,
                        mode: 'message',
                    });
                    return;
                }
                const nTid = Number(notiCard.dataset.notiTid) || 0;
                const nReplyPid = Number(notiCard.dataset.notiReplyPid) || 0;
                const nMyPid = Number(notiCard.dataset.notiMyPid) || 0;
                const nPage = Number(notiCard.dataset.notiPage) || 0;
                const targetPid = nReplyPid || nMyPid || 0;
                if (nTid && nPage > 0) {
                    loadThread({ tid: nTid, page: nPage, highlightPid: targetPid });
                } else if (nTid && targetPid > 0) {
                    loadThread({ tid: nTid, pid: targetPid, page: 1, to: true, highlightPid: targetPid });
                } else if (nTid) {
                    loadThread({ tid: nTid, page: 1 });
                } else if (targetPid > 0) {
                    loadThread({ tid: 0, pid: targetPid, highlightPid: targetPid });
                }
                return;
            }
            if (e.target.closest('[data-retry-list]')) {
                loadBoardPage(state.listPage || 1, false, false);
                return;
            }
            if (e.target.closest('[data-open-login]')) {
                openNativeModal({ title: '登录 NGA 账号', url: '/nuke.php?__lib=login&__act=account&login', mode: 'login' });
                return;
            }
            const remarkTagInList = e.target.closest('.user-remark-tag[data-user-uid]');
            if (remarkTagInList) {
                e.stopPropagation();
                openUserHoverCard(remarkTagInList);
                setTimeout(() => els.ucardRemarkInput.focus(), 20);
                return;
            }
            const card = e.target.closest('[data-thread-tid]');
            if (card) {
                const tid = Number(card.dataset.threadTid) || 0;
                const replyPid = Number(card.dataset.threadPid) || 0;
                if (tid && replyPid > 0) {
                    loadThread({ tid, pid: replyPid, page: 1, to: true, highlightPid: replyPid });
                } else if (tid) {
                    loadThread({ tid, page: 1 });
                }
            }
        });

        // 中栏与右栏悬浮跳页器
        els.midPageBtn.addEventListener('click', e => {
            e.stopPropagation();
            els.midJumpInput.value = String(state.listPage);
            els.midPagerPop.classList.toggle('open');
        });
        els.midTopBtn.addEventListener('click', () => els.threadScroll.scrollTo({ top: 0, behavior: 'smooth' }));
        els.midJumpGo.addEventListener('click', () => {
            const p = Math.min(state.listTotalPages, Math.max(1, Number(els.midJumpInput.value) || 1));
            els.midPagerPop.classList.remove('open');
            loadBoardPage(p, false, false);
        });
        els.midPagerPop.addEventListener('click', e => {
            const j = e.target.closest('[data-mid-jump]');
            if (!j) return;
            const target = j.dataset.midJump === 'last' ? state.listTotalPages : 1;
            els.midPagerPop.classList.remove('open');
            loadBoardPage(target, false, false);
        });

        els.rightPageBtn.addEventListener('click', e => {
            e.stopPropagation();
            els.rightJumpInput.value = String(state.readerPage);
            els.rightPagerPop.classList.toggle('open');
        });
        els.rightTopBtn.addEventListener('click', () => els.readerScroll.scrollTo({ top: 0, behavior: 'smooth' }));
        els.rightJumpGo.addEventListener('click', () => {
            const p = Math.min(state.readerTotalPages, Math.max(1, Number(els.rightJumpInput.value) || 1));
            els.rightPagerPop.classList.remove('open');
            loadThread({
                tid: state.activeTid,
                page: p,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
            });
        });
        els.rightPagerPop.addEventListener('click', e => {
            const j = e.target.closest('[data-right-jump]');
            if (!j) return;
            const target = j.dataset.rightJump === 'last' ? state.readerTotalPages : 1;
            els.rightPagerPop.classList.remove('open');
            loadThread({
                tid: state.activeTid,
                page: target,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
            });
        });

        // 右栏工具栏与正文内交互
        els.mobileBackBtn.addEventListener('click', () => {
            els.shell.classList.remove('mobile-reading');
        });
        els.rightBoardChip.addEventListener('click', () => {
            if (state.thread?.fid) {
                selectBoard({ fid: state.thread.fid, stid: 0, name: state.thread.boardName });
            }
        });
        els.onlyOpBtn.addEventListener('click', () => {
            if (!state.thread) return;
            const nextAuthor = state.readerAuthorId ? 0 : Number(state.thread.opAuthorId);
            loadThread({
                tid: state.activeTid,
                page: 1,
                authorid: nextAuthor,
                authorName: nextAuthor ? '楼主' : '',
            });
        });
        els.favThreadBtn.addEventListener('click', async () => {
            const tid = state.activeTid;
            if (!tid || state.favSubmitting) return;
            const currentlyFavored = Boolean(state.favoredTids[String(tid)]);
            state.favSubmitting = true;
            els.favThreadBtn.style.opacity = '0.65';
            try {
                if (currentlyFavored) {
                    const msg = await NgaApi.removeThreadFavorite(tid);
                    setThreadFavored(tid, false);
                    renderReaderHeader();
                    if (state.listMode === 'favor') {
                        state.threads = state.threads.filter(t => Number(t.tid) !== Number(tid));
                        renderThreadListFull();
                    }
                    showToast(/成功|删除/.test(msg) ? '已取消收藏' : msg);
                } else {
                    const msg = await NgaApi.addThreadFavorite(tid);
                    setThreadFavored(tid, true);
                    renderReaderHeader();
                    showToast(msg);
                }
            } catch (err) {
                const errMsg = err instanceof Error ? err.message : String(err);
                if (!currentlyFavored && /已收藏|已经收藏|已存在/.test(errMsg)) {
                    setThreadFavored(tid, true);
                    renderReaderHeader();
                    showToast('该帖已在收藏夹中（再次点击可取消收藏）');
                } else if (currentlyFavored && /不存在|未找到|没有/.test(errMsg)) {
                    setThreadFavored(tid, false);
                    renderReaderHeader();
                    showToast('已取消收藏');
                } else {
                    showToast(`${currentlyFavored ? '取消收藏' : '收藏'}失败：${errMsg}`);
                }
            } finally {
                state.favSubmitting = false;
                els.favThreadBtn.style.opacity = '';
            }
        });
        els.refreshReaderBtn.addEventListener('click', () => {
            if (!state.activeTid) return;
            loadThread({
                tid: state.activeTid,
                page: state.readerPage,
                authorid: state.readerAuthorId,
                authorName: state.readerAuthorName,
                syncUrl: false,
            });
        });
        els.openNativeThreadBtn.addEventListener('click', () => {
            if (!state.activeTid) return;
            window.open(buildNativeUrl(`/read.php?tid=${state.activeTid}&page=${state.readerPage}`), '_blank');
        });
        els.replyThreadBtn.addEventListener('click', () => {
            if (!state.thread) return;
            openNativeModal({
                title: `回复主题 · ${state.thread.subject}`,
                url: `/post.php?action=reply&fid=${state.thread.fid}&tid=${state.activeTid}`,
                mode: 'post',
            });
        });

        // 缩略图加载失败时自动回退到原图地址
        els.readerInner.addEventListener('error', e => {
            const img = e.target;
            if (!(img instanceof HTMLImageElement) || !img.classList.contains('bb-img')) return;
            const fallback = img.dataset.fullSrc || '';
            if (fallback && img.src !== fallback && !img.dataset.retriedFull) {
                img.dataset.retriedFull = '1';
                img.src = fallback;
            }
        }, true);

        els.readerInner.addEventListener('click', async e => {
            if (e.target.closest('[data-retry-reader]')) {
                loadThread({ tid: state.activeTid, page: state.readerPage });
                return;
            }
            if (e.target.closest('[data-open-native-thread]')) {
                location.href = buildNativeUrl(`/read.php?tid=${state.activeTid}`);
                return;
            }

            // 点击折叠楼层栏上的“取消屏蔽”按钮
            const unblockBtn = e.target.closest('[data-unblock-uid]');
            if (unblockBtn) {
                e.preventDefault();
                e.stopPropagation();
                const bUid = Number(unblockBtn.dataset.unblockUid) || 0;
                const bName = unblockBtn.dataset.unblockName || `UID:${bUid}`;
                if (bUid > 0) {
                    setUserBlocked(bUid, bName, false);
                    showToast(`已取消屏蔽「${bName}」`);
                }
                return;
            }

            // 点击用户名、头像或备注标签 -> 打开用户信息与备注/屏蔽卡片
            const userEl = e.target.closest('[data-user-uid]');
            if (userEl) {
                e.stopPropagation();
                openUserHoverCard(userEl);
                if (userEl.classList.contains('user-remark-tag')) {
                    setTimeout(() => els.ucardRemarkInput.focus(), 20);
                }
                return;
            }

            // 点击正文图片 / 动图视频 / 视频“看图”按钮 -> 打开全屏灯箱
            const openVideoBtn = e.target.closest('[data-open-video-lightbox]');
            if (openVideoBtn) {
                e.preventDefault();
                e.stopPropagation();
                const vid = openVideoBtn.closest('.bb-video-wrap')?.querySelector('.bb-video');
                if (vid) openLightbox(vid);
                return;
            }
            const videoEl = e.target.closest('.bb-video');
            if (videoEl && videoEl.dataset.isGifVideo === '1') {
                e.preventDefault();
                openLightbox(videoEl);
                return;
            }
            const img = e.target.closest('.bb-img');
            if (img) {
                openLightbox(img);
                return;
            }

            // 点击站内主题链接 -> 直接在右栏无刷新打开
            const tidLink = e.target.closest('[data-open-tid]');
            if (tidLink && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                loadThread({ tid: Number(tidLink.dataset.openTid), page: 1 });
                return;
            }

            // 点击引用楼层跳转链接 -> 本页平滑滚动高亮或跨页定位
            const jumpLink = e.target.closest('[data-jump-pid]');
            if (jumpLink && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                const pid = Number(jumpLink.dataset.jumpPid) || 0;
                const tid = Number(jumpLink.dataset.jumpTid) || state.activeTid;
                const pg = Number(jumpLink.dataset.jumpPage) || 0;
                if (tid === state.activeTid) {
                    const localFloor = els.readerInner.querySelector(`[data-pid="${pid}"]`);
                    if (localFloor) {
                        localFloor.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        localFloor.classList.add('flash-highlight');
                        setTimeout(() => localFloor.classList.remove('flash-highlight'), 2000);
                        return;
                    }
                    if (pg > 0) {
                        loadThread({ tid, page: pg, highlightPid: pid });
                        return;
                    }
                }
                loadThread({ tid: tid || 0, pid, page: pg || 1, highlightPid: pid });
                return;
            }

            // 点击“只看TA”
            const authorBtn = e.target.closest('[data-filter-author]');
            if (authorBtn) {
                const uid = Number(authorBtn.dataset.filterAuthor);
                const uname = authorBtn.dataset.filterName || '';
                const nextId = Number(state.readerAuthorId) === uid ? 0 : uid;
                loadThread({
                    tid: state.activeTid,
                    page: 1,
                    authorid: nextId,
                    authorName: nextId ? uname : '',
                });
                return;
            }

            // 点击楼层“引用/回复”
            const quoteBtn = e.target.closest('[data-quote-pid]');
            if (quoteBtn && state.thread) {
                const pid = Number(quoteBtn.dataset.quotePid) || 0;
                const lou = Number(quoteBtn.dataset.quoteLou) || 0;
                const url = pid > 0
                    ? `/post.php?action=quote&fid=${state.thread.fid}&tid=${state.activeTid}&pid=${pid}`
                    : `/post.php?action=reply&fid=${state.thread.fid}&tid=${state.activeTid}`;
                openNativeModal({
                    title: `回复 #${lou} 楼 · ${state.thread.subject}`,
                    url,
                    mode: 'post',
                });
                return;
            }

            // 点击“赞 / 踩”按钮
            const voteBtn = e.target.closest('[data-vote-pid]');
            if (voteBtn && state.activeTid) {
                const pid = Number(voteBtn.dataset.votePid) || 0;
                const val = Number(voteBtn.dataset.voteVal);
                const voteKey = `${state.activeTid}:${pid}`;
                if (state.votes[voteKey] === val) {
                    showToast('已经对该楼层表态过了');
                    return;
                }
                try {
                    const { delta, msg } = await NgaApi.votePost({ tid: state.activeTid, pid, value: val });
                    state.votes[voteKey] = val;
                    const postObj = state.posts.find(p => Number(p.pid) === pid);
                    if (postObj) postObj.score += delta;
                    const floorEl = voteBtn.closest('.floor-card');
                    if (floorEl && postObj) {
                        const scoreEl = floorEl.querySelector('.vote-score');
                        if (scoreEl) scoreEl.textContent = String(postObj.score);
                        const [upBtn, downBtn] = floorEl.querySelectorAll('.vote-btn');
                        upBtn?.classList.toggle('voted-up', val === 1);
                        downBtn?.classList.toggle('voted-down', val === -1);
                    }
                    showToast(msg);
                } catch (err) {
                    showToast(`操作失败：${err instanceof Error ? err.message : String(err)}`);
                }
            }
        });

        // 原生操作模态框关闭
        els.closeNativeModalBtn.addEventListener('click', closeNativeModal);
        els.nativeModal.addEventListener('click', e => {
            if (e.target === els.nativeModal) closeNativeModal();
        });

        // 全屏图片与动图视频灯箱控制（滚轮上下翻图、Ctrl+滚轮定点缩放、双击切换放大、放大后拖拽平移、屏蔽右键菜单、点击空白处不误退）
        shadow.getElementById('lb-close').addEventListener('click', closeLightbox);
        els.lbCloseTop?.addEventListener('click', closeLightbox);
        els.lightbox.addEventListener('contextmenu', e => {
            e.preventDefault();
        });
        els.lbDownload?.addEventListener('click', downloadCurrentLightboxMedia);
        els.lbCopyLink?.addEventListener('click', copyCurrentLightboxLink);
        els.lbCopyImg?.addEventListener('click', copyCurrentLightboxImage);
        els.lightboxImg.addEventListener('error', () => {
            const fb = els.lightboxImg.dataset.fallbackSrc || '';
            if (fb && els.lightboxImg.src !== fb && !els.lightboxImg.dataset.retriedFallback) {
                els.lightboxImg.dataset.retriedFallback = '1';
                els.lightboxImg.src = fb;
            }
        });
        let imgPanMoved = false;
        const bindLightboxPan = (mediaEl, isImg = false) => {
            if (!mediaEl) return;
            mediaEl.addEventListener('mousedown', e => {
                if (e.button !== 0 || state.lightbox.scale <= 1) return;
                e.preventDefault();
                if (isImg) imgPanMoved = false;
                const startX = e.clientX;
                const startY = e.clientY;
                const basePanX = state.lightbox.panX || 0;
                const basePanY = state.lightbox.panY || 0;
                mediaEl.classList.add('dragging');
                const onMove = ev => {
                    const dx = ev.clientX - startX;
                    const dy = ev.clientY - startY;
                    if (isImg && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) imgPanMoved = true;
                    state.lightbox.panX = basePanX + dx;
                    state.lightbox.panY = basePanY + dy;
                    mediaEl.style.transform = `translate3d(${state.lightbox.panX}px, ${state.lightbox.panY}px, 0) scale(${state.lightbox.scale})`;
                };
                const onUp = () => {
                    mediaEl.classList.remove('dragging');
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    if (isImg && imgPanMoved) {
                        setTimeout(() => { imgPanMoved = false; }, 60);
                    }
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
            });
        };
        bindLightboxPan(els.lightboxImg, true);
        bindLightboxPan(els.lightboxVideo, false);
        els.lightboxImg.addEventListener('click', e => {
            e.stopPropagation();
            if (imgPanMoved) {
                imgPanMoved = false;
                return;
            }
            if (state.lightbox.scale > 1.05) {
                zoomLightboxAt(1);
                return;
            }
            const rect = els.lightboxImg.getBoundingClientRect();
            const fitScale = (rect.width > 0 && rect.height > 0)
                ? Math.min((window.innerWidth * 0.88) / rect.width, (window.innerHeight * 0.80) / rect.height)
                : 2.2;
            if (fitScale > 1.35) {
                const targetScale = Math.min(4, Math.max(1.8, fitScale));
                zoomLightboxAt(targetScale, window.innerWidth / 2, window.innerHeight / 2);
            } else {
                zoomLightboxAt(2.2, e.clientX, e.clientY);
            }
        });
        shadow.getElementById('lb-prev').addEventListener('click', () => stepLightbox(-1));
        shadow.getElementById('lb-next').addEventListener('click', () => stepLightbox(1));
        els.lbJumpFloor.addEventListener('click', jumpToLightboxFloor);
        shadow.getElementById('lb-zoom-in').addEventListener('click', () => {
            zoomLightboxAt(state.lightbox.scale + 0.4);
        });
        shadow.getElementById('lb-zoom-out').addEventListener('click', () => {
            zoomLightboxAt(state.lightbox.scale - 0.4);
        });
        shadow.getElementById('lb-zoom-reset').addEventListener('click', () => {
            state.lightbox.scale = 1;
            state.lightbox.panX = 0;
            state.lightbox.panY = 0;
            renderLightbox();
        });
        let lbWheelStepAt = 0;
        els.lightbox.addEventListener('wheel', e => {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
                const factor = e.deltaY < 0 ? 1.18 : (1 / 1.18);
                zoomLightboxAt(state.lightbox.scale * factor, e.clientX, e.clientY);
                return;
            }
            if (Math.abs(e.deltaY) < 4) return;
            const now = Date.now();
            if (now - lbWheelStepAt < 160) return;
            lbWheelStepAt = now;
            stepLightbox(e.deltaY > 0 ? 1 : -1);
        }, { passive: false });

        window.addEventListener('keydown', e => {
            if (els.lightbox.classList.contains('open')) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    closeLightbox();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    stepLightbox(-1);
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    stepLightbox(1);
                } else if (e.key === ' ' && els.lightboxVideo && !els.lightboxVideo.hidden) {
                    const activeEl = shadow.activeElement || document.activeElement;
                    if (activeEl !== els.lightboxVideo && activeEl?.tagName !== 'BUTTON') {
                        e.preventDefault();
                        if (els.lightboxVideo.paused) els.lightboxVideo.play().catch(() => {});
                        else els.lightboxVideo.pause();
                    }
                }
                return;
            }
            if (e.key === 'Escape') {
                if (els.nativeModal.classList.contains('open')) closeNativeModal();
                if (els.addBoardModal.classList.contains('open')) els.addBoardModal.classList.remove('open');
                if (els.settingsModal.classList.contains('open')) els.settingsModal.classList.remove('open');
                if (els.userManageModal.classList.contains('open')) els.userManageModal.classList.remove('open');
                closeUserHoverCard(true);
                els.userPopover.classList.remove('open');
            }
        });

        // 触底自动续页观察器（中栏主题列表 & 右栏帖子正文）
        const midObserver = new IntersectionObserver(entries => {
            if (!entries[0]?.isIntersecting) return;
            if (state.listMode === 'history' || (state.listMode === 'messages' && state.notiTab === 'inbox') || state.listLoading || state.listError) return;
            if (state.threads.length > 0 && state.listPage < state.listTotalPages) {
                loadBoardPage(state.listPage + 1, true, false);
            }
        }, { root: els.threadScroll, rootMargin: '280px' });
        midObserver.observe(els.midSentinel);

        const rightObserver = new IntersectionObserver(entries => {
            if (!entries[0]?.isIntersecting) return;
            if (!state.activeTid || state.readerLoading || state.readerError) return;
            if (state.posts.length > 0 && state.readerPage < state.readerTotalPages) {
                loadThread({
                    tid: state.activeTid,
                    page: state.readerPage + 1,
                    authorid: state.readerAuthorId,
                    authorName: state.readerAuthorName,
                    append: true,
                    syncUrl: false,
                });
            }
        }, { root: els.readerScroll, rootMargin: '320px' });
        rightObserver.observe(els.rightSentinel);

        // 浏览器前进 / 后退路由恢复
        window.addEventListener('popstate', () => {
            if (isNativeBypassUrl()) {
                location.reload();
                return;
            }
            applyRouteFromUrl(location.href, false);
        });
    }

    // =========================================================================
    // 15. 启动挂载与篡改猴扩展菜单
    // =========================================================================
    const FIXED_APP_TITLE = '艾泽拉斯国家地理';

    function lockDocumentTitle() {
        if (document.title !== FIXED_APP_TITLE) {
            document.title = FIXED_APP_TITLE;
        }
        try {
            const headEl = document.head || document.documentElement;
            if (headEl && !headEl.__ngaTitleLocked) {
                headEl.__ngaTitleLocked = true;
                const titleObserver = new MutationObserver(() => {
                    if (document.title !== FIXED_APP_TITLE) {
                        document.title = FIXED_APP_TITLE;
                    }
                });
                titleObserver.observe(headEl, { subtree: true, childList: true, characterData: true });
            }
        } catch { /* ignore */ }
    }

    async function bootstrap() {
        if (!document.body) return;
        lockDocumentTitle();
        setTimeout(lockDocumentTitle, 600);
        setTimeout(lockDocumentTitle, 1800);
        installNativeNotificationHook();
        setTimeout(installNativeNotificationHook, 1200);
        createAppDom();
        applyShellAttributes();
        renderBoardList();
        renderReaderFull();

        // 并行初始化用户信息与当前 URL 对应页面数据
        NgaApi.fetchCurrentUser().then(u => {
            state.user = u;
            state.notifications = u.notifications || [];
            renderUserBar();
            if (state.listMode === 'messages' && state.notiTab === 'inbox') renderThreadListFull();
            if (u.loggedIn) {
                if (state.autoCheckIn && !getCurrentUserCheckInRecord()) {
                    performDailyCheckIn({ silent: true });
                }
                NgaApi.fetchBoard({ favor: true, page: 1 })
                    .then(res => mergeFavoriteThreadsIntoCache(res.threads))
                    .catch(() => {});
            }
        });
        await applyRouteFromUrl(location.href, true);
    }

    try {
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('NGA 平板阅读：切换回原版网页', () => {
                location.href = buildNativeUrl(location.href);
            });
            GM_registerMenuCommand('NGA 平板阅读：关于版本 v' + APP_VERSION, () => {
                window.alert(`NGA 平板阅读器 v${APP_VERSION}\n当前主题：${state.theme}\n已保存板块：${state.boards.length} 个`);
            });
        }
    } catch { /* ignore */ }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
    } else {
        bootstrap();
    }
})();
