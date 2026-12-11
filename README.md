# 街机悬浮按钮面板（Floating Key Panel）

一个面向**网页阅读场景**的轻量级 [Tampermonkey](https://www.tampermonkey.net/) 用户脚本：在页面上显示一个可拖动的悬浮按键面板，按下按钮即向网页派发对应的键盘事件，用来触发网页自身的翻页、复制粘贴等快捷键。

单文件、零依赖、无构建步骤，直接装就能用。脚本显示名为「街机悬浮按钮面板」，仓库与文件名沿用最初的 `floating-key-panel`。

![按钮设置窗口](assets/settings.png)

## 功能

- **三种布局**：双键、凸字形四键、两行三列六键，设置里循环切换。
- **按键自定义**：每个按钮都可改显示文字，并录制单键或组合键（如 `Ctrl + c`）。
- **外观可调**：按钮尺寸、字体名、字号均可修改，字号留空时按尺寸自适应。
- **位置记忆**：拖动顶部横条移动面板，位置写入 Tampermonkey 存储，下次打开还在原处。
- **颜色跟随正文**：按钮边框和文字颜色按「固定色 → 选区颜色 → 正文容器 → 整页 → body」逐级取值，浅色/深色阅读页都不突兀。
- **自动跟随页面变化**：监听正文 DOM 变动与路由跳转，节流 200ms 重绘；翻页、Vue 异步渲染、主题切换后颜色会自动跟上。
- **配置可迁移**：设置窗口支持导出/导入 JSON，也能把当前布局一键恢复为预设。
- **按路由显示**：仅当 URL 命中指定条件时显示面板，不干扰其他页面。

## 颜色

按钮颜色由两个东西决定：一个可选的固定色 `textColor`，以及页面本身。

取色优先级（从高到低）：

1. **固定色** `config.textColor`——在设置窗口「颜色」区用「用选区颜色」写入，或直接改配置 JSON。
2. **选区所在元素**——你在页面上选中正文时，取选区起点所在元素的 `color`。
3. **正文候选容器内最内层含文字元素**——按 `CONTENT_SELECTORS` 逐个匹配，取最内层、直接含文字且可见的元素。
4. **整页最内层含文字元素**——上面都找不到时的整页兜底。
5. **`body` 颜色**，再退回 `#000000`。

设置窗口「颜色」区有三个信息：

| 控件 | 作用 |
|---|---|
| 用选区颜色 | 先在页面上选中一段正文，再点此按钮，把该处颜色写为固定色 |
| 清除固定色 | 把 `textColor` 置空，恢复上面的自动取色 |
| 当前：… | 显示当前是固定色（如 `rgb(74, 59, 38)`）还是 `自动` |

固定色的好处是不受页面改版、懒加载重排影响；缺点是换了主题（浅色↔深色）需要手动再取一次。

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
   - 固定版本（v1.8 Release 附件）：<https://github.com/samuelhou/floating-key-panel/releases/tag/v1.8>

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

设置窗口里可以：改显示文字、录制/清空按键映射、调全局按钮尺寸与字体字号、设置颜色（固定色或自动）、切换布局、恢复当前布局预设、导出/导入 JSON。

## 适配自己的网站

- **改匹配范围**：编辑脚本元数据里的 `@match`，例如 `https://example.com/read/*`；需要多个站点就写多行 `@match`。
- **改显示条件**：脚本顶部常量决定何时显示面板：

  ```javascript
  // 当前 URL 的 hash 含 chapter 时显示
  const TARGET_HASH_KEYWORD = 'chapter';

  // 任何匹配页面都显示
  const TARGET_HASH_KEYWORD = '';
  ```

- **改颜色来源**：把正文容器的选择器加进脚本的 `CONTENT_SELECTORS`；取色优先级见上文「颜色」。
- 脚本监听 `hashchange`、`popstate`，并包装了 `history.pushState` / `replaceState`，单页应用里路由变化后显示状态会同步更新。

## 配置与存储

- 配置通过 `GM_getValue` / `GM_setValue` 存在 Tampermonkey 侧，不使用网页的 LocalStorage，换站不会串配置。
- 存储键为 `arcade_panel_config_v1`，从旧版升级会继续读取原有设置，无需重配。
- 配置内容包括：当前布局、按钮尺寸、面板位置、字体、字号、固定色 `textColor`，以及每个布局下各按钮的文字与按键映射。
- `textColor` 为空字符串表示自动取色；写入值形如 `rgb(74, 59, 38)`。
- 设置窗口的「导出 JSON」会下载 `arcade-panel-config.json`，适合备份或迁移到其他浏览器；「导入 JSON」会与默认配置合并后保存。

## 技术说明与限制

- 原生 JavaScript + DOM + CSS Grid + `TreeWalker`，无框架、无网络请求、无构建。
- 按键通过在当前活动元素上派发 `KeyboardEvent`（`bubbles: true`、`cancelable: true`、`composed: true`）模拟，而非操作系统级键盘输入。
- 这类事件不是 **Trusted Events**。网页如果显式校验 `isTrusted`，或不接受合成事件，对应快捷键可能不生效。
- 取色依赖 `getComputedStyle`，跨域 iframe 内的正文读不到；页面用 Canvas 渲染文字时也取不到颜色。
- 用 `MutationObserver` 监听 `document.body` 的 `childList` / `subtree` / `characterData`，变化合并后节流 200ms 重绘；路由变化（`hashchange`、`popstate`、包装后的 `pushState`/`replaceState`）在 0ms / 300ms / 800ms 各补一次重绘，`load` 后再补 300ms 与 1000ms。
- 重绘前记录 `lastAppliedColor`；切换布局、用选区颜色、清除固定色、导入配置时重置它。注意 v1.8 的短路判断写在清空按钮容器之后，实际不会跳过重建，见 [docs/FAQ.md](docs/FAQ.md) 的「已知问题」。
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

当前版本：`1.8`（标签 [`v1.8`](https://github.com/samuelhou/floating-key-panel/releases/tag/v1.8)）

更新记录：

- `1.8`：新增 `MutationObserver` 监听正文变化，节流 200ms 自动重绘；路由变化后 0/300/800ms 多次重绘，`load` 后补 300/1000ms，适配 Vue 异步渲染；新增 `lastAppliedColor` 记录并在布局、取色、导入等操作后重置。
- `1.7`：取色改为「固定色 → 选区 → 正文容器最内层 → 整页最内层 → body」五级；新增配置字段 `textColor`；设置面板新增「颜色」区（用选区颜色 / 清除固定色 / 显示当前模式）。
- `1.5`：首个公开发布版本。

## 参与

Issue 和 PR 都欢迎；改动脚本请保持单文件、无第三方依赖。发布脚本时同步更新 `@version`。

## License

[MIT](LICENSE) © 2026 samuelhou

---

## English summary

**Arcade Floating Key Panel** (repo `floating-key-panel`) is a single-file Tampermonkey userscript that renders a draggable floating button pad on reading pages and dispatches synthetic `KeyboardEvent`s (e.g. `PageDown`, `Ctrl+C`, arrow keys) to the page when a button is pressed. It offers three layouts (2-key, bump 4-key, 2×3 grid), per-button label and key-combo recording, adjustable size/font, remembered position, JSON config import/export via `GM_getValue` / `GM_setValue`.

Button color follows an explicit priority chain: fixed `textColor` → color of the element at the current selection → deepest text element inside known content containers → deepest text element on the page → `body` color. The settings panel has a **Color** section to capture the color of a text selection as a fixed value, clear it back to automatic, and show which mode is active.

A `MutationObserver` on `document.body` and route hooks keep the panel in sync with the page: re-render is throttled to 200 ms, extra passes run 300/800 ms after navigation and 300/1000 ms after `load`, and an unchanged color with the same button count skips rebuilding to avoid flicker.

Install `floating-key-panel.user.js` after editing its `@match` line to your own site. Events are synthetic and untrusted; pages that require trusted events may ignore them.

MIT licensed.
