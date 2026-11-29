# Google AI Pro Dashboard

**简体中文** | [English](./README_EN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8D8.svg)](https://v2.tauri.app/)
[![Chrome MV3](https://img.shields.io/badge/Chrome%20Extension-MV3-4285F4.svg)](./apps/extension)

一个**完全本地运行、面向 Windows 桌面**的 **Google AI Pro 全权益与剩余额度管理中心**，由 **Tauri v2（Rust + React + SQLite）** 与 **极简只读 Chrome MV3 扩展桥（Browser Bridge）** 共同驱动。

无需在浏览器里反复打开十几个标签页，直接在 Windows 桌面上通过透明磨砂挂件或迷你置顶条，随时掌握核心 AI 额度的**剩余百分比、积分/算力余量、重置倒计时与 90 天消耗趋势**。

---

## 核心特性

- **Windows 桌面三态展示**：
  - **桌面贴底透明挂件**：无边框磨砂卡片，使用 Win32 `WS_EX_TOOLWINDOW` 与底层 Z-order 控制，贴附桌面不遮挡日常工作、不占任务栏，支持位置记忆与防误触锁定（鼠标穿透）。
  - **迷你置顶条**：48px 高单行胶囊，置顶紧盯最多 4 项钉选核心余额，一键切换形态。
  - **完整管理面板**：按 5 大分类展示 22 项 Google AI Pro 权益、7/30/90 天历史消耗 SVG 折线图、自由钉选桌面展示项、调节透明度与低额度 Windows 系统通知阈值。
- **零密码、零高频爬虫风险的「浏览器同步桥」**：
  - 极简只读 Chrome MV3 扩展直接复用您正常登录的 Chrome 会话，支持**手动「一键同步已选权益」**（后台温和顺序读取并立即关闭临时标签页）以及日常访问官方页时的被动捕获；
  - 支持穿透 **Shadow DOM**（适配 Colab 等组件）与优先主内容区提取（避开 Gemini 左侧聊天列表）；
  - 遇到未登录或登录跳转页立即停止并标记为 `需登录`，绝不绕过任何验证机制。
- **数据诚实与本地安全**：
  - 所有权益严格展示来源徽章（`浏览器同步` / `外部只读源` / `仅权益状态`）、`已过期`（>24h）自动标记，绝不伪造估算数值；
  - 本地 Axum 接收端仅监听 `127.0.0.1:43821`，强制常量时间校验 32 字节随机 `X-Bridge-Token`；
  - 所有数据保留在本机 `%APPDATA%\com.googleaipro.dashboard\dashboard.db`（SQLite WAL 模式），绝不上传任何第三方服务器。

---

## 系统架构

```mermaid
flowchart LR
    subgraph Chrome["Chrome MV3 极简只读扩展 (Browser Bridge)"]
        OneClick["手动一键同步 / 页面被动捕获"]
        Parsers["多语言独立站点解析器\n(Gemini / AI Credits / Storage / Benefits / NotebookLM / Colab / Flow)"]
        OneClick --> Parsers
    end

    subgraph Tauri["Windows 原生桌面应用 (Tauri v2 · Rust + React)"]
        Axum["内嵌 Axum 服务\n127.0.0.1:43821 (Token 鉴权)"]
        Ext["可选外部只读适配器\n(JSON 快照导入)"]
        DB[("SQLite (WAL)\n最新快照 + 90天历史")]
        Win32["Win32 桌面壳层\n贴底 / 穿透锁定 / 托盘 / Toast"]
        UI["React + TypeScript 前端\n挂件 · 迷你条 · 完整面板"]
    end

    Parsers -- "仅上报脱敏额度数值" --> Axum
    Axum --> DB
    Ext --> DB
    DB --> Win32
    DB --> UI
```

---

## 权益覆盖范围

| 分类 | 权益项 | 采集方式 | 核心展示指标 |
| :--- | :--- | :--- | :--- |
| **对话与研究** | Gemini 网页版 (`gemini.google.com/usage`) | 浏览器同步 | 当前用量 / 每周限额剩余 `%` + 重置倒计时 |
| **对话与研究** | Gemini Notebook (`notebook.google.com`) | 浏览器同步 | 会话余量或 Pro 激活状态 |
| **创作与积分** | Google AI Credits (`one.google.com/ai/credits`) | 浏览器同步 | 可用 AI 点数 / 抵用金或方案状态 |
| **创作与积分** | Google Flow & Flow Music (`flow.google.com`) | 浏览器同步 | Flow Credits 余额 / PRO 与 Music 激活状态 |
| **云与算力** | Google One 云存储 (`one.google.com/storage`) | 浏览器同步 | 剩余 TB / 总容量（如 5 TB）及细分用量 |
| **云与算力** | Google Colab (`colab.research.google.com`) | 浏览器同步 | 剩余计算单元（CU / 200） |
| **编程与开发** | Antigravity 模型额度 | 可选外部适配器 | 对接本地只读 JSON 导出端 |
| **套件与会员** | Deep Research、Nano Banana、Veo、Gmail/Docs/Sheets/Chrome AI、Vids、Photos AI、Health/Home Premium、YouTube Premium Lite 等 | 权益识别 + 直达入口 | 激活状态胶囊 + 一键直达官方页 |

---

## 快速开始

### 环境要求

- **运行环境**：Windows 10 / 11（已内置 Edge WebView2 运行时）+ Google Chrome
- **从源码构建**：
  - [Node.js](https://nodejs.org/) 20+
  - [Rust](https://rustup.rs/)（`stable-x86_64-pc-windows-msvc`）与 Visual Studio C++ Build Tools

### 1. 构建 Chrome 扩展

```powershell
cd apps/extension
npm install
npm run build
```

打开 Chrome 地址栏访问 `chrome://extensions`，开启右上角 **开发者模式**，点击 **加载已解压的扩展程序**，选择 `apps/extension/dist`。

### 2. 开发运行或打包 Windows 桌面应用

```powershell
cd apps/desktop
npm install

# 开发模式启动
npm run tauri dev

# 或编译 Release 可执行文件
npm run tauri build -- --no-bundle
```

Release 产物将生成于 `apps/desktop/src-tauri/target/release/google-ai-pro-dashboard.exe`。

### 3. 完成配对并同步真实额度

1. 启动桌面应用后，左键点击系统托盘图标打开完整面板，切换到 **浏览器同步桥** 页面，复制 `X-Bridge-Token`；
2. 点击 Chrome 工具栏中的 **Google AI Pro Bridge** 扩展图标，粘贴 Token 并保存；
3. 确保您已在 Chrome 登录 Google 账号，点击 **「一键同步已选权益」**，桌面挂件将在数秒内自动刷新真实额度。

---

## 仓库目录

```text
google-ai-pro-dashboard/
├── .github/workflows/      # GitHub Actions CI 自动测试与 Release 打包
├── apps/
│   ├── desktop/            # Tauri v2 (Rust + React + TypeScript + Tailwind) 桌面端
│   └── extension/          # 极简只读 Chrome MV3 扩展 (esbuild + Vitest)
├── CONTRIBUTING.md         # 站点解析器校准与贡献指南
├── LICENSE                 # MIT 开源协议
├── README.md               # 中文说明文档
└── README_EN.md            # 英文说明文档
```

---

## 免责声明

- 本项目为个人开源工具，**与 Google LLC 及其任何产品无官方关联或背书关系**。
- 所有数据均由用户在个人本地设备上通过自身已登录会话只读获取；如遇 Google 前端改版导致特定页面暂未提取到数值，欢迎提交脱敏诊断或 PR 协助更新对应站点解析器。
