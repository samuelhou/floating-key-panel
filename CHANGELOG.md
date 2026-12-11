# 更新记录

## 1.8 — 2026-12-11

- 新增 `MutationObserver` 监听 `document.body` 的 `childList` / `subtree` / `characterData`，正文插入、翻页重渲染、主题切换后自动重绘，节流 200ms。
- 路由变化（`hashchange`、`popstate`、包装后的 `pushState` / `replaceState`）在 0/300/800ms 各重绘一次，`load` 后补 300ms 与 1000ms，适配 Vue 等框架的异步渲染。
- `scheduleRender()` 作为统一节流入口，`resize` 也走这里。
- 新增 `lastAppliedColor` 记录上次取色结果，并在切换布局、用选区颜色、清除固定色、导入配置后重置。
- 已知问题：短路判断写在清空按钮容器之后，`children.length` 恒为 0，实际不会跳过重建。显示与按键正常，待后续用配置签名比较修正。

## 1.7 — 2026-12-11

- 取色改为五级：固定色 → 选区所在元素 → 正文容器内最内层文字元素 → 整页最内层文字元素 → `body`。
- 新增配置字段 `textColor`（空 = 自动），作为最高优先级固定色。
- 设置面板新增「颜色」区：用选区颜色、清除固定色、显示当前模式。
- 脚本更名为「街机悬浮按钮面板」，`@namespace` 为 `arcade-float-buttons`，内部元素 id 统一为 `arcade-*`。
- 导出配置文件名改为 `arcade-panel-config.json`；存储键仍为 `arcade_panel_config_v1`。

## 1.5 — 2026-12-11

- 首个公开发布版本。
- 三种布局（`v2` / `bump` / `grid6`）、按键录制、尺寸与字体调整、位置记忆、JSON 配置导入导出。
