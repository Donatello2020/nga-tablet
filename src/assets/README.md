# 自定义素材目录（`src/assets/`）

这里预留给未来可能新增的图标、Logo、背景图等本地小素材。

## 打包内联用法

执行 `npm run build`（或 `node scripts/build.mjs`）时，构建脚本会自动把以下占位注释替换为对应素材内容，打包进单个 `nga-tablet.user.js`，零外链、不受跨域限制：

- **内联文本（如 SVG 图标）**
  ```js
  const iconSvg = `/* @asset-text: icon.svg */`;
  ```
- **内联 Data URI（如 PNG / WebP / GIF 小图）**
  ```css
  background-image: url(/* @asset-dataurl: logo.png */);
  ```

> 建议仅内联体积较小的素材（几 KB ~ 数十 KB）；较大的图片仍建议使用稳定图床或用户本地上传（`IndexedDB` / `GM_setValue`）。
