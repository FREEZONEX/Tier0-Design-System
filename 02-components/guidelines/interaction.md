# 交互反馈

> 摘要（Interaction）：所有可点击元素有灰色系悬停和可见键盘焦点，禁用 `transition: all` 与裸 `outline: none`；滚动容器防穿透、锚点留顶距、关键视图状态同步到 URL；禁用为 50% 透明度。

- 所有可点击的元素都有悬停状态（颜色变化，fast + standard），按下沿用悬停色；焦点按上面的规则显示；页面不能像一张静态图。
- 悬停用灰色系，不用品牌绿：侧栏项用 `muted`，列表行和表格行用 `subtle`（行内有 `muted-foreground` 文字，不放在 `muted` 上）。
- 禁用：50% 透明度，不响应悬停和点击。
- 键盘与焦点：禁止单独写 `outline: none` 隐藏焦点，必须提供可见的 `:focus-visible` 焦点环；带固定顶栏或侧栏的页面提供键盘「跳到正文」链接；纯图标按钮必须带 `aria-label`。
- 滚动与触控：锚点区块设置 `scroll-margin-top` 以避开固定顶栏；独立滚动的侧栏、抽屉和弹窗设置 `overscroll-behavior: contain` 防止滚动穿透；按钮与页签设置 `touch-action: manipulation` 消除移动端双击缩放延迟。
- 过渡与深链接：过渡属性必须显式声明（如 `background-color`、`border-color`、`opacity`、`transform`），禁用 `transition: all`；页签、筛选、分页等核心视图状态同步到 URL，支持刷新复原与直接分享。
