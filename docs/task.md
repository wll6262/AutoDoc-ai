# AutoDoc AI 任务列表

- [x] 1. 基础框架搭建
    - [x] [后端] 初始化 FastAPI 项目结构 (`backend/`)
    - [x] [后端] 配置 PostgreSQL 数据库 (`SQLAlchemy`)
    - [x] [前端] 初始化 React + Vite 项目 (`frontend/`)
    - [x] [前端] 配置 Tailwind CSS 和基础 UI 组件库

- [x] 2. 核心服务模块开发 (后端)
    - [x] 实现 `LLMEngine` (支持 API Key/BaseURL 动态配置)
    - [x] 实现 `DocProcessor` (PDF/Word 纯文本提取，忽略图片)
    - [x] 实现 `TemplateManager` (Zip解压，构建流程树，提取 Word 样式列表)
    - [x] 实现 `Scheduler` (动态时间分配)
    - [x] 实现 `GeneratorCore` (Markdown -> Docx 样式渲染引擎)

- [x] 3. 用户界面开发 (前端)
    - [x] 全局设置弹窗 (`SettingsModal`) - API 配置
    - [x] 文件上传组件 (`TemplateUploader`) - 带明确格式提示
    - [x] 样式映射窗口 (`StyleMapperModal`) - 配置 H1/H2/正文 对应的 Word 样式
    - [x] 流程预览与调整器 (集成在 Dashboard)
    - [x] 仪表盘整合 (`Dashboard`)

- [x] 4. 系统集成与验证 (Phase 2)
    - [x] 前端构建与启动验证
    - [x] 修复 TemplateUploader 状态重置问题
    - [x] 修复 SettingsModal 配置持久化问题
    - [x] 修复 DocProcessor 依赖缺失导致的生成卡死问题
    - [x] 验证完整生成流程 (Upload -> Schedule -> Generate -> Log)

- [ ] 5. 多用户系统 (Phase 3)
    - [ ] 数据库模型设计 (User/Project)
    - [ ] 认证系统实现 (Auth/JWT)
    - [ ] 业务逻辑隔离改造
