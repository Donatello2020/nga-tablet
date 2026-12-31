import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(__dirname, 'manifest.json');

const args = new Set(process.argv.slice(2));
const isCheck = args.has('--check');
const shouldBackup = args.has('--backup');

const MIME_BY_EXT = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.ico': 'image/x-icon',
};

function normalizeLF(text) {
    return text.replace(/\r\n/g, '\n');
}

function readUtf8(relPath) {
    return normalizeLF(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

function inlineAssets(content, assetsDir) {
    const absAssetsDir = path.join(ROOT, assetsDir);

    // 替换 /* @asset-text: icon.svg */ -> 原始文本（用于内联 SVG 等）
    let out = content.replace(/\/\*\s*@asset-text:\s*([^\s*]+)\s*\*\//g, (_, file) => {
        const target = path.resolve(absAssetsDir, file);
        if (!target.startsWith(absAssetsDir + path.sep)) {
            throw new Error(`非法素材路径：${file}`);
        }
        return normalizeLF(fs.readFileSync(target, 'utf8')).trim();
    });

    // 替换 /* @asset-dataurl: logo.png */ -> data:<mime>;base64,...
    out = out.replace(/\/\*\s*@asset-dataurl:\s*([^\s*]+)\s*\*\//g, (_, file) => {
        const target = path.resolve(absAssetsDir, file);
        if (!target.startsWith(absAssetsDir + path.sep)) {
            throw new Error(`非法素材路径：${file}`);
        }
        const ext = path.extname(target).toLowerCase();
        const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
        const b64 = fs.readFileSync(target).toString('base64');
        return `data:${mime};base64,${b64}`;
    });

    return out;
}

function sha256(bufOrStr) {
    return crypto.createHash('sha256').update(bufOrStr).digest('hex');
}

function build() {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    const meta = readUtf8(manifest.meta);
    const beforeParts = manifest.jsBeforeStyles.map(p => inlineAssets(readUtf8(p), manifest.assetsDir));
    const cssParts = manifest.styles.map(p => inlineAssets(readUtf8(p), manifest.assetsDir));
    const afterParts = manifest.jsAfterStyles.map(p => inlineAssets(readUtf8(p), manifest.assetsDir));

    const cssBlock = [
        manifest.stylesHeader,
        `    const ${manifest.stylesVar} = \``,
        ...cssParts,
        '    `;',
    ].join('\n');

    const bundle = [
        meta,
        '',
        '(() => {',
        "    'use strict';",
        '',
        ...beforeParts,
        cssBlock,
        '',
        ...afterParts,
        '})();',
        '',
    ].join('\n');

    // 校验 @version 与 APP_VERSION 一致
    const metaVersion = bundle.match(/^\/\/\s*@version\s+(\S+)/m)?.[1];
    const appVersion = bundle.match(/const\s+APP_VERSION\s*=\s*'([^']+)'/)?.[1];
    if (!metaVersion || !appVersion || metaVersion !== appVersion) {
        throw new Error(`版本号不一致：@version=${metaVersion} vs APP_VERSION=${appVersion}`);
    }

    // 语法检查（与 node --check 等效）
    new vm.Script(bundle, { filename: manifest.output });

    return { manifest, bundle, version: metaVersion };
}

const { manifest, bundle, version } = build();
const outPath = path.join(ROOT, manifest.output);
const outBytes = Buffer.from(bundle, 'utf8');
const newHash = sha256(outBytes);

if (isCheck) {
    if (!fs.existsSync(outPath)) {
        console.error(`[check] 输出文件不存在：${manifest.output}`);
        process.exit(1);
    }
    const curBytes = Buffer.from(normalizeLF(fs.readFileSync(outPath, 'utf8')), 'utf8');
    const curHash = sha256(curBytes);
    if (curHash !== newHash) {
        console.error(`[check] ${manifest.output} 与 src/ 构建结果不一致，请运行 npm run build`);
        process.exit(1);
    }
    console.log(`[check] OK · v${version} · ${outBytes.length} bytes · sha256:${newHash.slice(0, 12)}`);
    process.exit(0);
}

fs.writeFileSync(outPath, outBytes);
console.log(`[build] 已生成 ${manifest.output} · v${version} · ${outBytes.length} bytes · ${bundle.split('\n').length - 1} lines · sha256:${newHash.slice(0, 12)}`);

if (shouldBackup) {
    const backupDir = path.join(ROOT, manifest.backupDir);
    fs.mkdirSync(backupDir, { recursive: true });
    const backupName = `nga-tablet.user_v${version}.js`;
    const backupPath = path.join(backupDir, backupName);
    fs.writeFileSync(backupPath, outBytes);
    console.log(`[backup] 已存档 ${manifest.backupDir}/${backupName}`);
}
