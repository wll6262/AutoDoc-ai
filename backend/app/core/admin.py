from sqladmin import Admin, ModelView
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncEngine
from wtforms import PasswordField, SelectField
from sqladmin.authentication import AuthenticationBackend
from starlette.requests import Request
from starlette.responses import RedirectResponse
from app.core import security
from sqlalchemy.future import select

# Import ALL models that have relationships to ensure registry is ready
from app.models.user import User
from app.models.project import Project
from app.models.user_settings import UserSettings
from app.models.task import Task
from app.models.role import Role
from app.models.todo import TodoItem

class UserAdmin(ModelView, model=User):
    """用户管理视图
    
    注意：由于 sqladmin 0.22.0 版本限制，密码字段无法直接在此编辑页面添加。
    用户密码修改请通过以下方式：
    1. 使用应用内的"修改密码"功能
    2. 使用 API 接口 /api/users/{user_id}/reset-password
    """
    column_list = ["id", "username", "email", "is_active", "created_at"]
    column_searchable_list = ["username", "email"]
    # 显式列出详情页要展示的所有字段（不包括 hashed_password）
    column_details_list = ["id", "username", "email", "is_active", "created_at", "projects", "roles", "todos", "settings"]
    
    # 排除不需要在表单中编辑的字段
    form_excluded_columns = ["hashed_password", "projects", "settings", "todos", "roles", "flash_ideas", "created_at"]
    
    # 将 is_active 转换为下拉选择框（解决 Bootstrap JS 复选框错误）
    form_overrides = {
        "is_active": SelectField
    }
    form_args = {
         "is_active": {
             "choices": [(True, "是"), (False, "否")],
             "coerce": bool,
             "label": "是否激活"
         }
    }





class ProjectAdmin(ModelView, model=Project):
    column_list = ["id", "name", "status", "user_id", "created_at", "updated_at"]
    column_sortable_list = ["created_at", "status"]
    column_searchable_list = ["name", "description"]
    name = "Project"
    name_plural = "Projects"
    icon = "fa-solid fa-folder"

class SettingsAdmin(ModelView, model=UserSettings):
    column_list = ["id", "user_id", "llm_provider", "llm_model", "llm_api_key", "llm_base_url"]
    column_searchable_list = ["llm_provider", "llm_model"]
    name = "User Setting"
    name_plural = "User Settings"
    icon = "fa-solid fa-gear"

class TaskAdmin(ModelView, model=Task):
    column_list = ["id", "status", "project_id", "created_at"]
    column_sortable_list = ["created_at", "status"]
    name = "Task"
    name_plural = "Tasks"
    icon = "fa-solid fa-list-check"

class RoleAdmin(ModelView, model=Role):
    column_list = ["id", "name", "description"]
    name = "Role"
    name_plural = "Roles"
    icon = "fa-solid fa-user-tag"

class TodoAdmin(ModelView, model=TodoItem):
    column_list = ["id", "title", "status", "user_id"]
    name = "Todo"
    name_plural = "Todos"
    icon = "fa-solid fa-check"

from sqladmin.authentication import AuthenticationBackend
from starlette.requests import Request
from starlette.responses import RedirectResponse
from app.core import security
from sqlalchemy.future import select

class AdminAuth(AuthenticationBackend):
    async def login(self, request: Request) -> bool:
        form = await request.form()
        username = form.get("username")
        password = form.get("password")

        # Use the engine from the app state or passed context?
        # Since we are inside the method, we need access to DB.
        # Admin is attached to app, but how to get DB session here?
        # We can use the async_session_maker from app.core.database if available
        from app.core.database import async_session_maker
        
        async with async_session_maker() as session:
            result = await session.execute(select(User).where(User.username == username))
            user = result.scalar_one_or_none()
            
            if not user or not security.verify_password(password, user.hashed_password):
                return False
                
            # Store user in session
            request.session.update({"user_id": user.id, "username": user.username})
            return True

    async def logout(self, request: Request) -> bool:
        request.session.clear()
        return True

    async def authenticate(self, request: Request) -> bool:
        return "user_id" in request.session

def create_admin(app: FastAPI, engine: AsyncEngine) -> Admin:
    # Need secret key? Admin uses its own logic or app session?
    # sqladmin AuthenticationBackend uses starlette session.
    # We must instantiate AuthBackend with secret key.
    # Actually AuthenticationBackend constructor takes secret_key.
    from app.core.config import settings
    authentication_backend = AdminAuth(secret_key=settings.secret_key)
    return Admin(app, engine, title="AutoDoc AI Admin", authentication_backend=authentication_backend)

def register_views(admin: Admin):
    admin.add_view(UserAdmin)
    admin.add_view(ProjectAdmin)
    admin.add_view(SettingsAdmin)
    admin.add_view(TaskAdmin)
    admin.add_view(RoleAdmin)
    admin.add_view(TodoAdmin)
