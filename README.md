# 街机悬浮按钮面板（Floating Key Panel）

面向网页阅读场景的 [Tampermonkey](https://www.tampermonkey.net/) 用户脚本：在页面上放一块可拖动的按键面板，按下按钮即向网页派发键盘事件，用来触发网页自身的翻页、复制粘贴等快捷键。

单文件、零依赖、无构建；改脚本头部 `@match` 一行就能挪到自己的站点。仓库与文件名沿用最初的 `floating-key-panel`，脚本显示名为「街机悬浮按钮面板」。

![面板设置窗口的「外观」分区](assets/settings.png)

## 功能

- **三种布局**：双键 `v2`、凸字形四键 `bump`、两行三列 `grid6`，在设置窗口里直接选择。
- **按键自定义**：每个按钮独立设置显示文字，可录制单键或组合键（如 `Ctrl + c`）。
- **外观可调**：按钮尺寸（24–400 px，滑块与数字联动）、字体、字号；字体名会自动兼容 Word 展示的带字重、简繁或字符集后缀的全名（如「方正金陵 Bold」「方正新楷体_GBK」），字号留空时按尺寸自适应。
- **位置记忆**：拖动顶部横条移动面板，位置写入 Tampermonkey 存储。
- **颜色跟随正文**：五级取色，可存为固定色；翻页、换主题后自动重绘。
- **配置可迁移**：导出 / 导入 JSON 时会校验结构，按布局一键恢复预设。
- **按路由显示**：仅在 URL 命中条件时出现，不干扰其他页面。
- **重新整理的设置窗口**：分为「按钮 / 外观 / 布局与配置」三个分区，带草稿保存、输入校验、未保存提示与键盘操作，窄屏时变为底部面板。

## 布局

| 布局 | 结构 | 默认按键 | 预览 |
|---|---|---|---|
| `v2` | 纵向两个按钮 | `PageUp`、`PageDown` | <img src="assets/layout-v2.png" width="110" alt="v2 布局"> |
| `bump` | 上方一个、下方三个 | `↑`、`←`、`↓`、`→` | <img src="assets/layout-bump.png" width="230" alt="bump 布局"> |
| `grid6` | 两行三列 | 复制（`Ctrl+C`）、`↑`、粘贴（`Ctrl+V`）、`←`、`↓`、`→` | <img src="assets/layout-grid6.png" width="230" alt="grid6 布局"> |

布局切换与恢复预设位于设置窗口的「布局与配置」分区；恢复预设只影响所选布局，而且与其他修改一样，点击「保存」后才会生效。

## 安装

1. 浏览器安装 **Tampermonkey**（Chrome / Edge / Firefox / Safari）。
2. 打开安装链接，Tampermonkey 会拦截并弹出安装页：
   - 跟随 main 分支（推荐）：<https://raw.githubusercontent.com/samuelhou/floating-key-panel/main/floating-key-panel.user.js>
   - 固定版本 v1.9.1：<https://github.com/samuelhou/floating-key-panel/releases/tag/v1.9.1>
3. 把脚本头部的 `@match` 换成你要用的网站：

```javascript
// @match        http://192.168.1.100:1122/vue/index.html*
```

> 默认值是作者自用的局域网阅读站，仅作可运行示例，**必须替换成你自己的网页**；除了 `@match` 不需要改其他部分。

也可以打开 Tampermonkey 管理面板 → 新建脚本，把仓库里 `floating-key-panel.user.js` 的内容整体粘贴进去再保存。

## 使用

| 操作 | 作用 |
|---|---|
| 鼠标左键按住按钮 | 派发对应组合键的 `keydown` |
| 松开鼠标 | 派发 `keyup`（组合键按相反顺序释放） |
| 触屏按住 / 松开 | 同上，对应 `touchstart` / `touchend` |
| 右键按钮 | 打开该按钮的设置窗口 |
| 拖动顶部横条 | 移动面板，松手后保存位置 |

设置窗口里可以改文字、录制按键、调尺寸与字体、设置颜色、切换布局、导入导出配置。

### 设置窗口

右键任一按钮即可打开。窗口顶部有三个分区，可用鼠标点击，也可以用左右方向键切换：

| 分区 | 内容 |
|---|---|
| 按钮 | 当前按钮的显示文字、按键映射，录制 / 清空按键 |
| 外观 | 按钮尺寸、字体、字号、自动取色 / 固定色 |
| 布局与配置 | 三种布局的选择卡片、恢复所选布局预设、导出 / 导入 JSON |

所有修改先保存在窗口草稿中，点「保存」统一生效；点「取消」直接丢弃。有未保存修改时，点 ×、按 Esc 或从另一个按钮重新打开设置，会先确认是否放弃。导入配置、使用选区颜色、恢复布局预设也不会自动关闭窗口，结果同样在点击「保存」后生效，方便在应用前检查。

录制按键时按下目标单键或组合键即可，Esc 取消录制并保留原来的映射。窗口使用 Shadow DOM 隔离宿主页面样式，在小屏上会自动改为贴近屏幕底部的面板，内容区可以滚动。

### 字体名

在「外观」中填写字体名时，脚本会同时尝试完整名称和去掉末尾字重、字形、简繁覆盖或字符集后缀后的字体族名。例如：

- `方正金陵 Bold` → `方正金陵`
- `FZJinLing Bold Regular` → `FZJinLing`
- `方正宋刻本秀楷 简繁 R Regular` → `方正宋刻本秀楷 简繁`
- `方正新楷体_GBK Bold` → `方正新楷体_GBK`

候选还会继续逐级缩短（如 `方正新楷体`）。除了 `Bold` / `Regular` / `Semibold` / `Italic` 等字重、字形后缀，还支持 `简繁`、`简体`、`繁体`、`_GBK`、`_GB2312`、`GB18030L2`、`Big5`、`Unicode`，以及末尾的括号注释（如 `(OpenType)`）。完整名称始终排在候选栈第一位，所以「方正新楷体_GBK」这类本身就包含后缀的浏览器字体族名仍会优先命中。

如果浏览器仍检测不到对应字体，字体输入框下方会显示琥珀色提示（不会阻止保存）；可检查字体是否已对当前 Windows 用户安装，或只填字体族名后重试。

> 上述字体名称仅用于说明字体族名解析；本脚本不包含、不分发字体文件，字体版权归各自权利人所有。详见下方[字体版权声明](#字体版权声明)。

## 颜色

取色优先级（高 → 低）：固定色 `textColor` → 选区所在元素 → `CONTENT_SELECTORS` 容器内最内层文字元素 → 整页最内层文字元素 → `body`，最后兜底 `#000000`。

设置窗口「外观」分区的「颜色」区：

| 控件 | 作用 |
|---|---|
| 颜色卡片 | 显示「跟随正文」及当前自动解析到的色值，或「固定颜色」及具体色值（如 `rgb(74, 59, 38)`） |
| 用选区颜色 | 先在页面上选中一段正文，再点它，把该处颜色作为固定色写入草稿；点「保存」后生效 |
| 恢复自动取色 | 把 `textColor` 置空，回到自动取色；当前没有固定色时不可用 |

固定色不受页面改版、懒加载重排影响，但浅色/深色主题切换后需要重新取一次。打开设置窗口后仍然可以回到页面拖选正文，再点「用选区颜色」。取色细节见 [适配与调试](docs/适配与调试.md#4-取正文颜色)。

## 适配自己的网站

通常只要改两处：

- `@match`——换成自己的网址，需要多个站点就写多行。
- `TARGET_HASH_KEYWORD`——当前 URL 的 hash 含该词才显示；改成空字符串则始终显示：

```javascript
const TARGET_HASH_KEYWORD = 'chapter';   // '' = 始终显示
```

正文容器类名不同时，把选择器加进 `CONTENT_SELECTORS`。完整写法、调试方法与重绘机制见 [适配与调试](docs/适配与调试.md)。

## 说明与限制

- 原生 JavaScript + DOM + CSS Grid，无框架、无网络请求、无构建。
- 按键通过合成 `KeyboardEvent` 派发，`isTrusted` 恒为 `false`；网页若校验可信事件，快捷键可能不生效。
- 取色依赖 `getComputedStyle`，跨域 iframe 与 Canvas 渲染的文字取不到。
- 配置存在 Tampermonkey 侧（键 `arcade_panel_config_v1`），不使用网页 LocalStorage；导出文件为 `arcade-panel-config.json`。

## 文档

- [常见问题 FAQ](docs/FAQ.md)
- [适配与调试](docs/适配与调试.md)
- [更新记录](CHANGELOG.md)

## 版本

当前版本 `1.9.1`，下载与历史版本见 [Releases](https://github.com/samuelhou/floating-key-panel/releases)。

## 字体版权声明

本脚本不包含、不嵌入、也不分发任何字体文件，只通过浏览器使用用户系统中已安装的字体。README、FAQ、调试文档和更新记录中出现的字体名称仅用于说明字体族名或后缀解析，不构成对字体使用的授权。

- 「方正金陵」「方正新楷体」「方正宋刻本秀楷」等方正字库系列字体的美术作品、字库软件及相关权利归**北京北大方正电子有限公司**（[方正字库](https://www.foundertype.com/)）所有。具体授权范围与条件以其[知识产权用户许可协议](https://www.foundertype.com/index.php/About/powerAllowPro.html)为准。
- Microsoft YaHei、Segoe UI 等第三方字体和名称归其各自权利人所有。
- 本仓库的 [MIT License](LICENSE) 仅适用于本项目的脚本和文档，不适用于任何第三方字体、字体文件或商标。如需在商业或其他受许可限制的场景中使用这些字体，请自行向权利人取得相应授权。

本项目与上述字体厂商不存在隶属、合作或背书关系。

## License

[MIT](LICENSE) © 2026 samuelhou

---

## English summary

**Arcade Floating Key Panel** is a single-file Tampermonkey userscript that shows a draggable key pad on reading pages and dispatches synthetic `KeyboardEvent`s (PageDown, Ctrl+C, arrow keys) to the page. It has three layouts, per-button labels and key-combo recording, adjustable size/font, remembered position, colors sampled from the page text (with an optional fixed color), and JSON config import/export via `GM_getValue` / `GM_setValue`.

The v1.9 settings dialog is split into Buttons, Appearance, and Layout & config tabs inside a Shadow DOM, with draft editing, validation, dirty-state confirmation, direct layout selection, and a responsive bottom-sheet layout on narrow screens. v1.9.1 makes Chrome font matching accept Word-style full names such as `方正金陵 Bold` by also trying the stripped family name. A `MutationObserver` plus route hooks keep the panel in sync with DOM changes, throttled to 200 ms. Edit the `@match` line before use; events are untrusted, so pages that require trusted events may ignore them. This project does not bundle or redistribute font files; third-party font names and font software belong to their respective owners and are not covered by the project's MIT License. MIT licensed.
