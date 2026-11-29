# 贡献指南（Contributing Guide）

欢迎为 **Google AI Pro Dashboard** 提交 Issue 或 Pull Request！由于 Google 各产品网页会按地区语言（中文 / 英文 / 韩文 / 日文等）持续改版，**站点解析器校准**是最常见且最有价值的贡献方向。

## 如何调试或新增站点解析器

所有站点解析器均位于 `apps/extension/src/parsers/`，彼此完全独立且为纯函数：

- `gemini_usage.ts`：Gemini 网页版（`gemini.google.com/usage`）
- `ai_credits.ts`：Google AI Credits（`one.google.com/ai/credits`）
- `google_one_storage.ts`：Google One 云存储（`one.google.com/storage`）
- `google_one_benefits.ts`：Google One 福利页（`one.google.com/benefits`）
- `notebooklm.ts`：Gemini Notebook / NotebookLM
- `colab.ts`：Google Colab 计算单元
- `flow.ts`：Google Flow & Flow Music

### 开发流程

1. 如有页面文案未识别，可在 Chrome 扩展弹窗点击 **「复制脱敏诊断」** 获取脱敏后的页面结构片段（已自动剔除邮箱与侧栏私密聊天内容）。
2. 修改或补充对应解析器文件后，在 `apps/extension/src/__tests__/parsers.test.ts` 添加回归测试用例。
3. 运行本地验证命令：

```powershell
# 1. 扩展端类型检查、单元测试与打包
cd apps/extension
npm run typecheck
npm test
npm run build

# 2. 桌面端 React 构建检查
cd ../desktop
npm run build

# 3. Rust 后端单元测试
cd src-tauri
cargo test
```

## 安全与合规约定

- 严禁在解析器或前端代码中存储、上传或输出用户密码、Cookie 或私人聊天/邮件正文。
- 严禁绕过任何登录门禁或人机验证（遇到登录跳转必须返回 `status: "needs_login"`）。
- 代码注释与文档请优先保持简体中文规范（或提供清晰的中英文说明）。
