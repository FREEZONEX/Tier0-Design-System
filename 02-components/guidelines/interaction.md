# 交互反馈

> 摘要（Interaction）：灰色系悬停、充足热区与清晰键盘焦点，禁用 `transition: all` 与裸 `outline: none`；滚动防穿透、锚点留顶距、关键筛选/页签状态同步到 URL；禁用为 50% 透明度。

- **悬停与禁用**：可点击元素用灰色系悬停（侧栏 `muted`，列表/表格行 `subtle`，不用品牌绿）；交互态对比度高于静息态；禁用态为 50% 透明度。
- **热区与原生语义**：过小图标将可点热区扩至 `≥ 24px`（移动端 `≥ 44px`），不留交互死区；页面跳转用原生 `<a>` / `<Link>`，不拿 `<div>` 或 `<button>` 冒充链接。
- **键盘与无障碍**：全流程支持键盘操作；不写裸 `outline: none`，保持可见的 `:focus-visible`（分组用 `:focus-within`）；弹窗做好焦点陷阱与关闭归还；纯图标按钮带 `aria-label`，异步提示用 `aria-live="polite"`；不禁用浏览器缩放。
- **滚动与触控**：锚点标题留 `scroll-margin-top` 避开固定顶栏；侧栏/抽屉/弹窗设 `overscroll-behavior: contain` 防穿透；按钮与页签加 `touch-action: manipulation`；拖拽/手势提供点击或键盘替代方式。
- **过渡、深链接与安全感**：显式声明过渡属性，禁用 `transition: all`；驱动视图切换的页签、筛选与分页状态尽量同步到 URL；破坏性操作提供确认或撤销窗口。
