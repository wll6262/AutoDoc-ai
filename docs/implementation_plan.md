# 实施计划 - 项目实施文档生成工具 (AutoDoc AI)

# 目标描述
构建 AutoDoc AI 系统的最小可行性产品 (MVP)，实现用户上传项目背景资料（PDF/Word），系统利用大模型分析内容，并基于设定的时间周期自动生成结构化的项目管理文档（优先实现《项目实施方案》）。

## 需要用户审核
> [!IMPORTANT]
> **技术栈选择**：后端确定使用 **Python (FastAPI)**，数据库使用 **PostgreSQL**。前端使用 **React (Vite)**。
> **大模型配置**：系统将不预设模型，而是提供 **API 配置面板**，由用户自行输入 API Key 和 Base URL (兼容 OpenAI 格式)，以支持 ChatGPT, Gemini, DeepSeek, Grok 等。
> **输出格式**：初期核心攻克 **Word (.docx)** 格式的生成。

## 拟定变更

### 后端 (Python/FastAPI)
#### [新增] `backend/`
- 搭建 FastAPI 项目基础结构。
- `main.py`: 应用入口。
- `services/llm_engine.py`: 负责与大模型交互，支持 API 配置和上下文清洗。
- `services/doc_processor.py`: 解析上传的投标文件（纯文本，忽略图片）。
- `services/template_manager.py`: 负责解压模板，并 **新增** `StyleExtractor`，用于读取 Word 文件的 `styles.xml` 并提取可用样式名。
- `services/scheduler.py`: 动态时间分配逻辑。
- `services/generator_core.py`: 
    - LLM 生成 Markdown 格式的内容。
    - **新增** `MarkdownToDocxRenderer`: 自定义渲染器，将 Markdown AST 转换为 Word 元素时，显式应用用户配置的 Style ID。

### 前端 (React/Vite)
#### [新增] `frontend/`
- 初始化 Vite + React 项目。
- `components/SettingsModal.tsx`: LLM 配置。
- `components/TemplateUploader.tsx`: 包含样式文件识别逻辑。
- `components/StyleMapperModal.tsx`: **新增** 样式映射配置窗口。用户将 "H1", "H2", "P" 等抽象层级 映射到 具体的 Word 样式名。
- `components/ProcessFlowEditor.tsx`: 流程编辑器。
- `pages/Dashboard.tsx`: 主工作台页面。

## 验证计划

### 自动化测试
- **后端逻辑测试**：使用 `pytest` 测试时间计算逻辑（例如确保生成的子阶段总和等于总工期，且日期连续）。
- **文档生成测试**：验证生成的 `.docx` 文件能被 Word 正常打开，且包含预期的标题和段落。

### 手动验证
- **端到端流程 (E2E)**：
    1. 打开 Web 界面。
    2. 上传一份测试用的“项目招标需求.pdf”。
    3. 设置项目起止日期（如 1月1日 - 6月30日）。
    4. 点击“生成文档”。
    5. 下载生成的 Word 文档，检查内容是否与上传的 PDF 需求一致，时间节点是否在设定范围内。
