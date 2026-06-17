# AutoDoc AI

智能文档自动化平台 — 支持 Markdown 转 Word 文档、甘特图管理、知识库 RAG 等功能。

## 功能特性

- **Markdown 转 Word 文档** — 将 Markdown 内容导出为格式精美的 `.docx` 文件，支持标题、列表、表格、代码块等
- **项目甘特图** — 可视化项目进度管理
- **知识库 RAG** — 本地文件映射与智能检索
- **节假日倒计时** — 智能工作日计算
- **AI 集成** — LLM 引擎支持多种模型

## 技术栈

| 模块 | 技术 |
|------|------|
| 后端 | Python 3.12, FastAPI, SQLAlchemy, Uvicorn |
| 前端 | React 19, TypeScript, Vite 6, Ant Design |
| 文档处理 | python-docx, markdown-it-py |
| AI 引擎 | LangChain, Transformers, Ollama |

## 快速启动

### 前置要求

- **Python 3.12** — [下载安装](https://www.python.org/downloads/)
- **Node.js 24+** — [下载安装](https://nodejs.org/)

### 一键启动

```bash
# Windows
start_project.bat
```

脚本会自动检测空闲端口、安装依赖并启动服务。

### 手动启动

**后端：**

```bash
cd backend
pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
set PYTHONIOENCODING=utf-8
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

**前端：**

```bash
cd frontend
npm install
npm run dev
```

### 访问地址

| 服务 | 地址 |
|------|------|
| 前端界面 | http://127.0.0.1:8000 |
| API 文档 | http://127.0.0.1:8001/docs |
| 默认账号 | admin / admin |

## 项目结构

```
AutoDoc-AI/
├── backend/            # Python 后端
│   └── app/
│       ├── api/        # API 端点
│       ├── core/       # 配置与安全
│       ├── models/     # 数据库模型
│       ├── schemas/    # Pydantic 校验
│       └── services/   # 业务逻辑
├── frontend/           # React 前端
├── docs/               # 文档
├── scripts/            # 工具脚本
├── tests/              # 测试
└── start_project.bat   # 一键启动脚本
```

## 导出文档

在 Markdown 编辑器页面编写内容，支持：

- **导出 Word (.docx)** — 调用 `/api/generate/raw` 接口渲染
- **格式支持** — 标题层级、有序/无序列表、表格、代码块、粗体/斜体
- **中文友好** — 自动处理中文排版与缩进

## 作者

- 邮箱：626249773@qq.com
- 版本：v1.0.0

## License

MIT
