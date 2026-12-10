# 网页悬浮按键面板（Floating Key Panel）

一个面向**网页阅读场景**的轻量级 [Tampermonkey](https://www.tampermonkey.net/) 用户脚本：在页面上显示一个可拖动的悬浮按键面板，按下按钮即向网页派发对应的键盘事件，用来触发网页自身的翻页、复制粘贴等快捷键。

单文件、零依赖、无构建步骤，直接装就能用。

![按钮设置窗口](assets/settings.png)

## 功能

- **三种布局**：双键、凸字形四键、两行三列六键，设置里循环切换。
- **按键自定义**：每个按钮都可改显示文字，并录制单键或组合键（如 `Ctrl + c`）。
- **外观可调**：按钮尺寸、字体名、字号均可修改，字号留空时按尺寸自适应。
- **位置记忆**：拖动顶部横条移动面板，位置写入 Tampermonkey 存储，下次打开还在原处。
- **颜色跟随正文**：按钮边框和文字颜色自动取网页正文颜色，在浅色/深色阅读页都不突兀。
- **配置可迁移**：设置窗口支持导出/导入 JSON，也能把当前布局一键恢复为预设。
- **按路由显示**：仅当 URL 命中指定条件时显示面板，不干扰其他页面。

## 布局

| 布局 | 结构 | 默认按键 | 截图 |
|---|---|---|---|
| `v2` | 纵向两个按钮 | `PageUp`、`PageDown` | <img src="assets/layout-v2.png" width="110" alt="v2 布局"> |
| `bump` | 上方一个、下方三个 | `↑`、`←`、`↓`、`→` | <img src="assets/layout-bump.png" width="230" alt="bump 布局"> |
| `grid6` | 两行三列 | 复制（`Ctrl+C`）、`↑`、粘贴（`Ctrl+V`）、`←`、`↓`、`→` | <img src="assets/layout-grid6.png" width="230" alt="grid6 布局"> |

布局切换和「恢复当前布局预设」都在设置窗口底部，恢复预设只影响当前布局。

## 安装

1. 浏览器安装 **Tampermonkey**（Chrome / Edge / Firefox / Safari）。
2. 打开下面任一链接，Tampermonkey 会拦截并弹出安装页：

   - **一键安装（推荐，跟随 main 分支）**：<https://raw.githubusercontent.com/samuelhou/floating-key-panel/main/floating-key-panel.user.js>
   - 固定版本（v1.5 Release 附件）：<https://github.com/samuelhou/floating-key-panel/releases/tag/v1.5>

   也可以打开 Tampermonkey 管理面板 → 新建脚本 → 用本仓库 `floating-key-panel.user.js` 的内容整体替换 → 保存。

3. 把脚本头部的 `@match` 改成你要用的网站（见下一节），否则面板不会出现在你的页面上。

```javascript
// @match        http://192.168.1.100:1122/vue/index.html*
```

> 仓库里的 `@match` 保留了作者自用的阅读站点地址，仅作可运行示例。它不是你需要访问的站点，**请替换成你自己的网页**，改 `@match` 即可，不必改脚本其他部分。

## 使用

| 操作 | 作用 |
|---|---|
| 鼠标左键按住按钮 | 派发对应组合键的 `keydown` |
| 松开鼠标 | 派发 `keyup`（组合键按相反顺序释放） |
| 触屏按住 / 松开 | 同上，对应 `touchstart` / `touchend` |
| 右键按钮 | 打开该按钮的设置窗口 |
| 拖动顶部灰色横条 | 移动面板，松手后自动保存位置 |

设置窗口里可以：改显示文字、录制/清空按键映射、调全局按钮尺寸与字体字号、切换布局、恢复当前布局预设、导出/导入 JSON。

## 适配自己的网站

- **改匹配范围**：编辑脚本元数据里的 `@match`，例如 `https://example.com/read/*`；需要多个站点就写多行 `@match`。
- **改显示条件**：脚本顶部常量决定何时显示面板：

  ```javascript
  // 当前 URL 的 hash 含 chapter 时显示
  const TARGET_HASH_KEYWORD = 'chapter';

  // 任何匹配页面都显示
  const TARGET_HASH_KEYWORD = '';
  ```

- 脚本监听 `hashchange`、`popstate`，并包装了 `history.pushState` / `replaceState`，单页应用里路由变化后显示状态会同步更新。

## 配置与存储

- 配置通过 `GM_getValue` / `GM_setValue` 存在 Tampermonkey 侧，不使用网页的 LocalStorage，换站不会串配置。
- 存储键沿用历史名称 `arcade_panel_config_v1`，从旧版升级会继续读取原有设置，无需重配。
- 配置内容包括：当前布局、按钮尺寸、面板位置、字体、字号，以及每个布局下各按钮的文字与按键映射。
- 设置窗口的「导出 JSON」适合备份或迁移到其他浏览器；「导入 JSON」会与默认配置合并后保存。

## 技术说明与限制

- 原生 JavaScript + DOM + CSS Grid，无框架、无网络请求、无构建。
- 按键通过在当前活动元素上派发 `KeyboardEvent`（`bubbles: true`、`cancelable: true`、`composed: true`）模拟，而非操作系统级键盘输入。
- 这类事件不是 **Trusted Events**。网页如果显式校验 `isTrusted`，或不接受合成事件，对应快捷键可能不生效。
- 页面焦点、网页自身的快捷键实现、iframe 结构都会影响实际效果。

更细的排查与调试方法见 [docs/FAQ.md](docs/FAQ.md) 和 [docs/适配与调试.md](docs/适配与调试.md)。

## 目录结构

```
floating-key-panel/
├─ floating-key-panel.user.js   # 脚本本体，安装这个文件
├─ assets/                      # README 截图
├─ docs/
│  ├─ 适配与调试.md
│  └─ FAQ.md
├─ LICENSE
├─ README.md
├─ .gitignore
└─ .gitattributes
```

## 版本

当前版本：`1.5`（标签 [`v1.5`](https://github.com/samuelhou/floating-key-panel/releases/tag/v1.5)）

## 参与

Issue 和 PR 都欢迎；改动脚本请保持单文件、无第三方依赖。发布脚本时同步更新 `@version`。

## License

[MIT](LICENSE) © 2026 samuelhou

---

## English summary

**Floating Key Panel** is a single-file Tampermonkey userscript that renders a draggable floating button pad on reading pages and dispatches synthetic `KeyboardEvent`s (e.g. `PageDown`, `Ctrl+C`, arrow keys) to the page when a button is pressed. It offers three layouts (2-key, bump 4-key, 2×3 grid), per-button label and key-combo recording, adjustable size/font, remembered position, colors sampled from the page content, and JSON config import/export — stored via `GM_getValue` / `GM_setValue`.

Install `floating-key-panel.user.js` after editing its `@match` line to your own site. Unsupported `@match` targets simply never show the panel. Events are synthetic and untrusted; pages that require trusted events may ignore them.

MIT licensed.
