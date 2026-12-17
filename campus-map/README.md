# 交大活点地图 · 网站内维护

**从这里改地图；网站入口仍是 /campus-map/。** 此处以网站正在使用的互动版为准，不以旧目录里的验收页覆盖当前版本。

| 想改什么 | 改哪里 |
| --- | --- |
| 建筑轮廓、校内道路、图层、图上文字 | `src/scene.svg`，可用 Illustrator / Inkscape 打开；保留 2048×2048 画板、六层及地点关联 ID |
| 网页框架及按钮名称 | `src/index.html`；保留 `<!-- CAMPUS_MAP_SCENE -->` 占位符 |
| 地点、搜索词、楼块关联与可选标记 | `assets/explore-data.js`；其中 `buildingShapes` 对应 SVG 的元素 ID |
| 互动行为、界面样式 | `assets/explore.js`、`assets/explore.css`；改动后在模板中更新对应的 `?v=` 版本参数，避免浏览器沿用旧缓存 |
| 本机参考图、原成品和独立地标源 | `local-only/references/`、`local-only/design-originals/`；不进 Git、不构建、不发布 |

在**网站仓库根目录**运行（首次需要 `npm ci`；仍使用网站已有的 Node.js / Pandoc）：

```powershell
npx hexo generate
npx hexo server --ip 127.0.0.1 --port 4000
```

然后浏览 `http://127.0.0.1:4000/campus-map/`，也可从「书签／我的工具」进入。如果地图源文件刚改过，重新生成或重启本地 Hexo 服务：默认热更新只监听 Hexo 自己的源目录，不保证监听这里。也可直接打开 `public/campus-map/index.html` 查看已生成的地图。

`scripts/campus-map.js` 是构建桥接，它会把可编辑 SVG 嵌到网页，然后为五个列明的公开资产注册路由。现有 GitHub Actions 的 `npx hexo generate` 无需更改。不要另建 `source/campus-map/`，也不要编辑 `public/`。参考原图、工作稿、校对与历史资料不应该加入公开资源名单。

原本的外部项目目录没有删除。独立 Git 分支和历史校样仍在那里；如不用可归档，勿把整个旧目录放进网站的 `source/`。
