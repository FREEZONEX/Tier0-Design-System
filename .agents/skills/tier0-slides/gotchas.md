# tier0-slides 常见陷阱（Gotchas）

1. **翻页时页面内容上下跳动**
   - 原因：有的页面有 `.intro`、有的没有，导致 `.body` 起始高度忽高忽低。
   - 做法：统一以 `--company-story-top: 279.4px` 与 `--company-story-height: 660px` 对齐核心可视化区域。

2. **静态模式或 `prefers-reduced-motion` 停在空白第 0 帧**
   - 原因：交互演示页（AI 对话、3D 孪生、视觉检测）默认从第 0 步开始，关掉动效后如果只停定时器，画面会停在「未发送」或「未检测」的半成品状态。
   - 做法：关掉动效或开启系统减少动态效果时，直接切到信息最完整的终态（例如 AI 对话跳到已回复带引用的第 2 帧，3D 孪生跳到双视角终态）。

3. **切换页面后后台定时器或视频继续运行**
   - 原因：未监听 `deck-slide-change` 清理上页状态。
   - 做法：切页时立即 `clearMotion()`、`clearTimeout(...)` 并对离开页的 `<video>` 调用 `.pause()`。

4. **全屏演讲时底部控制栏一直挡住页脚**
   - 原因：未区分全屏态与窗口态。
   - 做法：`html:fullscreen .controls` 默认 `opacity: 0; pointer-events: none`，监听 `pointermove` / `pointerdown` 添加 `.controls-visible` 并在 `2200ms` 后移除。

5. **打印 PDF 时缺页、变色或把控制栏印出来**
   - 原因：未设置 `@page` 尺寸与 `print-color-adjust`。
   - 做法：固定 `@page { size: 20in 11.25in; margin: 0 }`，`@media print` 中隐藏 `.controls, dialog`，取消 `.stage` 的 `transform`，并给 `.slide` 设置 `display: block; break-after: page; print-color-adjust: exact`。

6. **白底直接用 `#B2ED1D` 写正文或标签**
   - 原因：`#B2ED1D` 在纯白底上对比度不足，投影仪上更难辨认。
   - 做法：白底/浅绿底上需要阅读的绿色文字一律使用 `#48640C`（或图标/边框用 `#73B200`）；`#B2ED1D` 只用于深底标题、状态点、检测框和黑字主按钮底色。

7. **嵌入门户 iframe 后被父页面滚轮干扰，或窄视口下底栏按钮折行**
   - 原因：演示页在窄 iframe 内 `left: 50%; transform: translateX(-50%)` 的 `.controls` 若未声明 `width: max-content; white-space: nowrap`，会把 `1 / 14` 和 `动效` 挤成两行。
   - 做法：保持 `--scale` 随 `innerWidth` / `innerHeight` 动态重算；给 `.controls` 设置 `width: max-content; max-width: calc(100vw - 16px); white-space: nowrap`，给 `.controls button` 设置 `white-space: nowrap; flex: none`，并在 `@media (max-width: 560px)` 下收紧字号与内边距。
