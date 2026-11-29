# AGENTS.md — Temu Pulse Workbench

## 1. 项目定位

**Temu Pulse Workbench（Temu 跨境运营指挥台）** 是一个纯静态、零后端的个人/小团队跨境电商运营数据看板与每日复盘工具，直接托管于静态站点（如 GitHub Pages，`vite.config.ts` 已设置 `base: './'`）。

- **核心模块**：总览指挥舱（`overview`）、每日广告诊断（`ads`）、经营数据台账（`ledger`）、复盘与 Markdown 导出（`review`）。
- **技术栈**：React 19 (`19.0.0`) + TypeScript (`~5.7.2`) + Vite 6 + Tailwind CSS v4 (`@tailwindcss/vite`) + Recharts (`2.15.x`) + `lucide-react` + `xlsx`。
- **数据流与持久化**：
  - 全部配置、店铺目标、经营记录与复盘持久化在浏览器 `localStorage`（Key：`temu_pulse_workbench_v1`）。
  - 所有金额字段内部统一按 **USD** 存储（如 `gmvUsd`、`adSpendUsd`、`adGmvUsd`、`refundAmountUsd`），展示与导入/录入按 `settings.currency`（`USD` / `CNY`）与 `settings.usdToCnyRate` 实时换算。

---

## 2. 文件结构

```text
.
├── index.html                        # 入口 HTML，默认启用 class="dark"，引入 Inter 与 JetBrains Mono 字体
├── package.json                      # 依赖与脚本（dev / build / preview）
├── vite.config.ts                    # Vite + React + Tailwind v4，base: './'
├── src/
│   ├── main.tsx                      # React 挂载入口
│   ├── App.tsx                       # 全局状态、localStorage 同步、全局快捷键、Undo-Toast 与弹窗调度
│   ├── index.css                     # 亮/暗双套 CSS 变量、Aurora 背景、.glass-panel 光影与漏斗 shimmer
│   ├── types/temu.ts                 # Store / DailyMetricRecord / DerivedMetrics / DailyReview 等核心类型
│   ├── data/demoData.ts              # 首次访问内置的 30 天多店铺演示数据生成器
│   ├── utils/
│   │   ├── metrics.ts                # 指标聚合、环比、转化率、ROAS/TACOS 与金额/百分比格式化
│   │   ├── storage.ts                # localStorage 读写与 JSON 备份校验
│   │   ├── csvImport.ts              # CSV / Excel (.xlsx/.xls) 解析、智能列映射与模板导出
│   │   └── markdown.ts               # 单日复盘 & 周期报告 Markdown 生成（兼容 Obsidian Frontmatter）
│   └── components/
│       ├── HeaderBar.tsx             # 演示模式提示条、主导航 Tab、操作按钮、店铺与时间范围筛选栏
│       ├── OverviewDashboard.tsx     # 总览指挥舱（Hero KPI、趋势复合图、月度目标环、转化漏斗、店铺矩阵）
│       ├── AdsCenter.tsx             # 每日广告诊断（广告 KPI、花费 vs ROAS 图、自然 vs 广告 GMV 结构图）
│       ├── DataLedger.tsx            # 数据台账（搜索、排序、行内编辑、防误删二次确认、Excel 导出）
│       ├── ReviewExportView.tsx      # 三栏复盘工作区（14天状态条 + 自动保存编辑器 + Markdown 实时导出）
│       ├── DailyDataModal.tsx        # 录入/编辑每日经营数据弹窗（带实时指标试算预览）
│       ├── ImportModal.tsx           # 批量导入表格映射弹窗
│       ├── SettingsModal.tsx         # 汇率设置、店铺 KPI 管理、JSON 备份恢复与演示数据重置
│       └── ui/
│           ├── GlassCard.tsx         # 玻璃拟态卡片容器（支持顶部 glow 高光线与 hover 浮起）
│           ├── AnimatedNumber.tsx    # easeOutCubic 数字过渡动画组件
│           ├── Modal.tsx             # 通用模态框（支持 Esc 关闭与毛玻璃遮罩）
│           └── Toast.tsx             # 右下角通知容器（支持手动关闭与「撤销」等 action 按钮）
```

---

## 3. 本地预览与验证命令

### 常用命令
```bash
# 1. 开发模式（热更新）
npm run dev

# 2. TypeScript 类型检查 + 生产构建（输出至 dist/）
npm run build

# 3. 本地静态预览（已验证通过的验收端口）
npm run preview -- --port 4173 --strictPort
```

### 本地验收注意事项
- **构建后再预览**：`vite preview` 托管的是 `dist/` 目录，每次修改代码后必须重新执行 `npm run build` 再刷新页面验证。
- **Windows 环境沙盒限制**：在 Windows 终端沙盒内启动的本地服务无法被沙盒外的浏览器或内置浏览器子代理访问（会出现 `ERR_CONNECTION_TIMED_OUT`）。若需通过浏览器打开 `http://localhost:4173/` 验收，请确保 `npm run preview -- --port 4173 --strictPort` 运行在沙盒外后台进程。

---

## 4. 视觉设计与代码约定

### 视觉层次与光影体系
- **主题双套变量**：亮色/暗色由 `html.dark` 控制，核心变量与 `.glass-panel` 定义在 `src/index.css`；数字统一使用 `.font-mono-num`（`JetBrains Mono` + `tabular-nums`）。
- **卡间呼吸感与光影**：主内容区卡片间距保持 `gap-5` / `space-y-6`（大于卡片内边距 `p-5`）；亮色模式 `.glass-panel` 需维持双层扩散阴影与顶部内高光以保证卡片浮起质感。
- **Hero KPI 主次分级**：`OverviewDashboard` 顶部在 `xl` 断点下采用 5 列网格（`xl:grid-cols-5`），**「净销售额 · Net GMV」** 占 `xl:col-span-2` 作为视觉主角（`text-3xl sm:text-4xl` + 翡翠绿微渐变辉光），其余三张指标卡各占 1 列。

### 关键技术与交互约定
- **React 19 + Recharts 2.x 铁律**：项目依赖 `recharts@2.15.x`，其底层 `react-is@18` 无法识别 React 19 的 `<Fragment>`（`<>...</>`）。**严禁**在 `<ComposedChart>`、`<AreaChart>` 等图表组件内部使用 Fragment 包裹 `<Area>` / `<Bar>` / `<Line>`，必须直接平铺条件子元素，并在切换图表预设时绑定 `key={chartPreset}` 确保重新计算坐标域。
- **高危删除双保险**：台账记录与复盘删除均采用 **3 秒内联二次确认**（按钮切为「确认删除?」），执行删除后在 `App.tsx` 弹出 **5 秒可点击「撤销」的 Toast** 恢复快照。
- **复盘编辑器防丢保护**：`ReviewExportView` 启用 `1.2s` 防抖自动保存、切店/切日/切 Tab 卸载前自动 `flushIfNeeded()`，以及未落盘时触发浏览器 `beforeunload` 提示；仅在存在实际输入或已有复盘时保存，避免浏览空白日期产生脏记录。注意表单同步 effect 须通过 `selfSavedAtRef` 区分自身保存与外部切换，防止打字过程中光标或文本回跳。
- **全局快捷键**：`App.tsx` 监听全局 `keydown`（组合键及 `INPUT`/`TEXTAREA`/`SELECT` 聚焦时自动避让）：`1~4` 切 Tab、`N` 录入数据、`I` 导入表格、`D` 切换深浅主题、`/` 跳转并聚焦台账搜索框、`?` 开关快捷键速查弹窗、`Esc` 关闭弹窗或失焦搜索框。
