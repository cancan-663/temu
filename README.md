# Temu Pulse · 跨境运营指挥台

一个可直接部署在 **GitHub Pages** 的纯前端 Temu 运营工作台。**无需任何后端服务器、无需数据库、无需 API Key**，所有数据保存在浏览器本地，支持多店铺对比、每日曝光/转化/订单/广告分析、月度 KPI 追踪、每日结构化复盘以及一键导出 Markdown 日报/周报。

## 核心能力

- **深邃玻璃拟态 Bento 指挥舱**：支持暗黑 / 明亮双主题切换，自带数字动态跳动、微光渐变曲线与动画转化漏斗。
- **全链路经营指标**：
  - 流量漏斗：曝光量、点击量、CTR、加购数、加购率、转化率 CVR。
  - 订单与营收：有效订单数、销售件数、GMV、退款订单/退款率、净 GMV、客单价 AOV、预估毛利。
  - 每日广告：广告花费、广告曝光/点击/订单、广告 GMV、自然 vs 广告占比、ROAS、ACOS、TACOS、CPC，以及低于目标 ROAS 自动预警。
  - 月度 KPI 目标环：按店铺设定月度 GMV 目标与目标 ROAS，实时计算达成率。
- **全能本地数据工作流**：
  - 每日快捷表单录入（实时试算 CTR / CVR / ROAS / 预估毛利）。
  - 支持直接拖拽导入 `.xlsx` / `.xls` / `.csv` 表格（智能列名映射 + 模板下载）。
  - 支持 Excel 台账导出与全量 JSON 备份/恢复。
  - 首次打开自带 **30 天多店铺演示数据**，顶部可一键清空进入正式使用。
- **每日复盘与双模式 Markdown 导出**：
  - 结合当日指标快照与环比（vs 前日）编写结构化复盘（状态评级、运营标签、核心总结、关键动作、异常诊断、明日计划）。
  - 一键生成、复制或下载 **单日复盘 `.md`** 与 **周期周报/月报 `.md`**（支持 Obsidian YAML Frontmatter，兼容 Notion / Obsidian / 飞书 / GitHub）。

## 本地开发

```bash
npm install
npm run dev
```

## 部署到 GitHub Pages

1. 在 GitHub 上新建一个仓库并将本项目推送到 `main`（或 `master`）分支。
2. 打开仓库的 **Settings → Pages**。
3. 将 **Build and deployment → Source** 设为 **GitHub Actions**。
4. 推送代码后，工作流 `.github/workflows/deploy.yml` 会自动打包并发布到 GitHub Pages。
