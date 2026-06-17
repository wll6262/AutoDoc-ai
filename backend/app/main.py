"""
AutoDoc AI Backend - 主入口
项目实施文档智能生成系统
"""
import sys
import asyncio

# Fix for asyncpg on Windows
if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api import router as api_router
from app.version import APP_VERSION


from app.core.database import engine, Base
from app.models import user  # Ensure models are registered

@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时初始化
    print(f"🚀 AutoDoc AI 服务启动中...")
    print(f"🚀 Working Directory: {os.getcwd()}")
    print(f"📂 Data Directory: {settings.data_dir}")
    print(f"💾 Database URL: {settings.resolved_database_url}")
    print(f"📄 配置文件: {os.path.join(settings.data_dir, '.env')}")
    
    # 自动创建数据库表 (支持 SQLite/PostgreSQL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        
        # 自动迁移：检查 todo_items 表是否需要从 title 重命名为 content
        from sqlalchemy import text, inspect
        def check_and_migrate(connection):
            try:
                inspector = inspect(connection)
                if 'todo_items' in inspector.get_table_names():
                    columns = [c['name'] for c in inspector.get_columns('todo_items')]
                    if 'title' in columns and 'content' not in columns:
                        print("🔄 数据库迁移: 重命名 todo_items.title -> content")
                        connection.execute(text("ALTER TABLE todo_items RENAME COLUMN title TO content"))
                        print("✅ 迁移完成")
            except Exception as e:
                print(f"⚠️ 数据库迁移检查时出错: {e}")
        
        await conn.run_sync(check_and_migrate)
    
    # Initialize Admin Views (Introspection happening safely here)
    from app.core.admin import register_views, admin_instance
    if admin_instance:
        register_views(admin_instance)

    # Ensure admin user exists
    from app.core.database import async_session_maker
    async with async_session_maker() as session:
        # Check if admin exists
        from sqlalchemy import select
        from app.models.user import User
        result = await session.execute(select(User).where(User.username == "admin"))
        admin_user = result.scalar_one_or_none()
        if not admin_user:
            print("Creating default admin user...")
            from app.core import security
            
            new_admin = User(
                username="admin",
                email="admin@example.com",
                hashed_password=security.get_password_hash("admin"),
                is_active=True
            )
            session.add(new_admin)
            await session.commit()
            print("Default admin user created: admin / admin")
    
    # Update holidays in background
    from app.services.holidays import holiday_service
    asyncio.create_task(holiday_service.update_holidays())

    yield
    # 关闭时清理
    print("👋 AutoDoc AI 服务已关闭")


app = FastAPI(
    title="AutoDoc AI",
    description="项目实施文档智能生成系统 API",
    version=APP_VERSION,
    lifespan=lifespan
)

# Create Admin Router EARLY (Before Catch-all)
from app.core.admin import create_admin
# We need to expose this instance so lifespan can use it, but lifespan can also just import it if we made it a module global...
# Let's verify if create_admin mounts it directly. Yes it does.
admin_instance = create_admin(app, engine)
# Hack: Inject admin_instance into app state or core.admin module?
# Let's put admin_instance into app.core.admin so lifespan can find it.
import app.core.admin as admin_module
admin_module.admin_instance = admin_instance



from starlette.middleware.sessions import SessionMiddleware
app.add_middleware(SessionMiddleware, secret_key=settings.secret_key)

# CORS 配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.api.endpoints import auth, projects, tasks, generate, templates, chat
from app.api.endpoints.llm_settings import router as settings_router

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
from app.api.endpoints import gantt
app.include_router(gantt.router, prefix="/api/projects", tags=["甘特图"])
app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
app.include_router(tasks.router, prefix="/api/tasks", tags=["tasks"])
app.include_router(generate.router, prefix="/api/generate", tags=["generate"])
app.include_router(templates.router, prefix="/api/templates", tags=["templates"])
app.include_router(chat.router, prefix="/api/chat", tags=["chat"])
from app.api.endpoints import roles
app.include_router(roles.router, prefix="/api/roles", tags=["roles"])
app.include_router(settings_router, prefix="/api/settings", tags=["settings"])
from app.api.endpoints import dashboard
app.include_router(dashboard.router, prefix="/api/dashboard", tags=["dashboard"])
from app.api.endpoints import scheduler
app.include_router(scheduler.router, prefix="/api/scheduler", tags=["智能排程"])
from app.api.endpoints import ideas
app.include_router(ideas.router, prefix="/api/ideas", tags=["灵感速记"])
from app.api.endpoints import gantt
app.include_router(gantt.router, prefix="/api/projects", tags=["甘特图"])
from app.api.endpoints import update
app.include_router(update.router, prefix="/api/update", tags=["版本更新"])

# Static Files
from fastapi.staticfiles import StaticFiles
import os
from fastapi.responses import FileResponse

# 确保目录存在
os.makedirs(settings.resolved_upload_dir, exist_ok=True)
app.mount("/api/static", StaticFiles(directory=settings.resolved_upload_dir), name="static")

# Frontend Static Files (For Desktop App)
# Determine if running in frozen mode (PyInstaller)
if getattr(sys, 'frozen', False):
    base_dir = sys._MEIPASS
    frontend_dist = os.path.join(base_dir, 'frontend', 'dist')
else:
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    frontend_dist = os.path.join(base_dir, 'frontend', 'dist')

if os.path.exists(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    libs_dir = os.path.join(frontend_dist, "libs")
    
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")
        
    if os.path.exists(libs_dir):
        app.mount("/libs", StaticFiles(directory=libs_dir), name="libs")
    
    # Check for other top-level files in dist (favicons, manifests, etc.)
    # We mount root BUT we must be careful not to override API
    # So we prefer explicitly mounting assets and libs, and then serving index.html for others?
    # Actually, simpler to mount / and let API routes take precedence (FastAPI handles this naturally if defined first)
    # But mounting "/" as StaticFiles consumes everything.
    # So we use a catch-all route for SPA.

    from fastapi.responses import RedirectResponse
    @app.get("/admin", include_in_schema=False)
    async def redirect_admin():
        return RedirectResponse(url="/admin/")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        # Allow API routes to pass through (already handled above)
        if full_path.startswith("api"):
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="API route not found")
        
        # Check if file exists in dist
        file_path = os.path.join(frontend_dist, full_path)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
            
        # Fallback to index.html for SPA routing
        index_path = os.path.join(frontend_dist, "index.html")
        if os.path.exists(index_path):
             return FileResponse(index_path)
        
        # If no index.html (e.g. build failed or not run), return 404 or a message
        # In dev mode, this path might be hit if user tries to access backend port directly for frontend
        return {"detail": "Frontend not built or index.html missing. Please run 'npm run build' in frontend."}


@app.get("/health")
async def health_check():
    """健康检查端点"""
    return {"status": "healthy", "service": "autodoc-ai"}
