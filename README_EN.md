# Google AI Pro Dashboard

[简体中文](./README.md) | **English**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8D8.svg)](https://v2.tauri.app/)
[![Chrome MV3](https://img.shields.io/badge/Chrome%20Extension-MV3-4285F4.svg)](./apps/extension)

A **local-first Windows desktop widget and quota management center** for **Google AI Pro** benefits, powered by **Tauri v2 (Rust + React + SQLite)** and a **minimal read-only Chrome MV3 Bridge Extension**.

Keep track of your remaining Gemini usage windows, AI Credits, Google One storage, Colab compute units, NotebookLM, Flow, and workspace entitlements right on your Windows desktop—without constantly juggling browser tabs or risking headless scraper lockouts.

---

## Key Features

- **Three-State Windows Desktop UX**:
  - **Bottom-Anchored Transparent Widget**: Frameless frosted-glass card using Win32 `WS_EX_TOOLWINDOW` and `HWND_BOTTOM` Z-order control so it stays cleanly on your desktop without cluttering the taskbar or Alt+Tab, with multi-monitor position memory and one-click click-through locking.
  - **Mini Top Bar**: Compact 48px always-on-top pill displaying up to 4 pinned core metrics at a glance.
  - **Full Management Dashboard**: Browse all 22 Google AI Pro benefits by category, view 7/30/90-day SVG usage history charts, pin/unpin widget cards, adjust opacity, and configure low-quota Windows toast alerts.
- **Privacy-Safe Chrome MV3 Browser Bridge**:
  - Reuses your existing signed-in Chrome session with strict `host_permissions`; zero passwords stored, zero cookies exported, and no aggressive background polling.
  - Supports **one-click batch sync** (opens selected official pages sequentially in background tabs, performs read-only extraction, and closes tabs immediately) plus passive capture during normal browsing.
  - Traverses open **Shadow DOM** trees (for Colab, etc.) and prioritizes `<main>` containers while redacting email addresses in diagnostic snippets.
  - Immediately halts and flags `needs_login` if redirected to a sign-in or challenge page.
- **Data Honesty & Local Storage**:
  - Every card displays a trust badge (`Browser Bridge`, `External Adapter`, or `Entitlement Only`) and automatically flags stale quantitative snapshots (>24h) instead of fabricating numbers.
  - Embedded Axum server binds strictly to `127.0.0.1:43821` and enforces constant-time `X-Bridge-Token` verification.
  - Persists snapshots and 90-day history locally in `%APPDATA%\com.googleaipro.dashboard\dashboard.db` (SQLite WAL mode).

---

## Architecture

```mermaid
flowchart LR
    subgraph Chrome["Chrome MV3 Read-Only Extension"]
        Sync["One-Click Sync / Passive Capture"]
        Parsers["Site-Isolated Multilingual Parsers\n(Gemini / Credits / Storage / Benefits / NotebookLM / Colab / Flow)"]
        Sync --> Parsers
    end

    subgraph Tauri["Windows Native App (Tauri v2 · Rust + React)"]
        Axum["Local Axum Server\n127.0.0.1:43821 (Token Guard)"]
        Ext["Optional External Read-Only Adapter"]
        DB[("SQLite (WAL)\nSnapshots + 90-Day History")]
        Win32["Win32 Layer\nBottom Pin / Click-Through / Tray / Toast"]
        UI["React + TypeScript UI\nWidget · MiniBar · Full Dashboard"]
    end

    Parsers -- "Sanitized metrics only" --> Axum
    Axum --> DB
    Ext --> DB
    DB --> Win32
    DB --> UI
```

---

## Quick Start

### Prerequisites

- **Runtime**: Windows 10 / 11 (Edge WebView2 runtime) + Google Chrome
- **Building from source**:
  - [Node.js](https://nodejs.org/) 20+
  - [Rust](https://rustup.rs/) (`stable-x86_64-pc-windows-msvc`) + Visual Studio C++ Build Tools

### 1. Build the Chrome Extension

```powershell
cd apps/extension
npm install
npm run build
```

Open `chrome://extensions` in Chrome, enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.

### 2. Run or Build the Windows Desktop App

```powershell
cd apps/desktop
npm install

# Development mode
npm run tauri dev

# Release binary
npm run tauri build -- --no-bundle
```

The compiled executable will be at `apps/desktop/src-tauri/target/release/google-ai-pro-dashboard.exe`.

### 3. Pair & Sync

1. Launch the desktop app, click the system tray icon to open the full dashboard, navigate to **Browser Sync Bridge**, and copy your `X-Bridge-Token`.
2. Open the **Google AI Pro Bridge** extension popup in Chrome, paste the token, and save.
3. Make sure you are signed into your Google account in Chrome and click **One-Click Sync**—your desktop widget updates in real time.

---

## Contributing & License

Contributions for new site parsers or UI improvements are welcome—see [CONTRIBUTING.md](./CONTRIBUTING.md). Licensed under the [MIT License](./LICENSE).

> **Disclaimer**: This is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Google LLC.
