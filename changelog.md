# Changelog

## 2026-12-17

- **脚手架与组件库同步**：对齐 `Tier0-App-Scaffold` v65 组件门户（`scaffold-v0f30846`）及最新 `Tier0-Frontend` 平台组件包（`f3d0d6de21`），新增状态圆点、分段控件、键值对读数、步骤条、时间轴、空状态与错误态 6 个组件预览。
- **新增 Slides 技能与预览**：以《Tier0 产品介绍》中英文版（14 页）为基准补充 `tier0-slides` 技能及常见陷阱，在门户嵌入中/英文 16:9 HTML PPT 交互预览并修复窄视口底栏折行。
- **门户体验与动效优化**：重构 Skills 页为下划线页签 + 统一细线卡片，引入 CollectUI Arc `Accordion` 替换原生折叠控件；Logo 动效收紧至 `2.65s`、修复信号环描边并补齐亮/暗底切换；修复动效页交互细节并移除全部 `TBD` 标注。
- **品牌门禁与验收闭环**：新增 `scripts/tier0-lint.mjs`（静态品牌检查）与 `scripts/render-check.mjs`（本地无头渲染），并在 `tier0-design` / `tier0-slides` 补充概念门禁（Concept Gate）、信息守恒与 Render → Look → Fix 视觉自检流程。
- **Web 界面与文案规范全量补全**：参考 Vercel Web Interface Guidelines，新增 `02-components/guidelines/copywriting.md`（主动语态、无歧义动作、省略号 `…`、数字与不间断空格、防误译 `translate="no"` 与引导式错误文案），并扩充 `interaction.md`、`form.md`、`states.md`、`page-layout.md` 与 `01-tokens/motion.json`（命中热区、焦点陷阱、水合安全、加载防闪烁、安全区、前端零 CLS 性能与 SVG 变换），同步重新生成 `DESIGN.md`。

## Unreleased

- 重塑设计系统结构：`00-foundation` / `01-tokens` / `02-components` / `03-brand` / `04-skills`
- 新增 `00-foundation/foundation.md`：品牌故事、设计原则、品牌特征、约束与边界
- 旧版本内容移入 `_legacy/`，待整理后删除；公开站点的部署流程同步指向 `_legacy/`
