"""
应用配置管理
"""
from typing import List
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """应用配置"""
    
    # 数据存储路径配置
    # 默认使用 %APPDATA%/AutoDocAI (Windows) 或 ~/.config/autodoc-ai (Linux)
    # 用户可以通过设置环境变量 AUTODOC_DATA_DIR 来覆盖此路径
    @property
    def data_dir(self) -> str:
        import os
        import sys
        
        # 1. 优先检查环境变量
        custom_dir = os.getenv("AUTODOC_DATA_DIR")
        if custom_dir:
            return custom_dir
            
        # 2. 检查程序目录下是否存在 .portable 标记（便携模式）
        # 如果存在，则数据目录就是程序目录
        base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        if getattr(sys, 'frozen', False):
             base_dir = os.path.dirname(sys.executable)
             
        if os.path.exists(os.path.join(base_dir, ".portable")):
            return base_dir
            
        # 3. 默认使用用户数据目录
        if sys.platform == "win32":
            app_data = os.getenv("APPDATA")
            return os.path.join(app_data, "AutoDocAI")
        else:
            return os.path.expanduser("~/.config/autodoc-ai")

    # 数据库连接
    # 动态生成：如果未设置环境变量，则使用 data_dir 下的数据库
    database_url: str = "sqlite+aiosqlite:///./autodoc.db" 
    
    @property
    def resolved_database_url(self) -> str:
        """解析后的真实数据库路径"""
        if self.database_url != "sqlite+aiosqlite:///./autodoc.db":
            return self.database_url
            
        import os
        import sys
        # 确保数据目录存在
        os.makedirs(self.data_dir, exist_ok=True)
        db_path = os.path.join(self.data_dir, "autodoc.db")
        # 在 Windows 上 sqlite url 需要转义
        if sys.platform == "win32":
            return f"sqlite+aiosqlite:///{db_path}"
        return f"sqlite+aiosqlite:///{db_path}"

    # 应用
    debug: bool = True
    allowed_origins: List[str] = [
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
        "http://localhost:8002",
        "http://127.0.0.1:8002",
        "http://localhost:8003",
        "http://127.0.0.1:8003",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    
    # 文件存储
    # 同样动态解析
    upload_dir: str = "./uploads"
    output_dir: str = "./outputs"
    
    @property
    def resolved_upload_dir(self) -> str:
        if self.upload_dir != "./uploads":
            return self.upload_dir
        import os
        return os.path.join(self.data_dir, "uploads")
        
    @property
    def resolved_output_dir(self) -> str:
        if self.output_dir != "./outputs":
            return self.output_dir
        import os
        return os.path.join(self.data_dir, "outputs")

    # LLM 配置 (可选,由用户在前端设置)
    llm_provider: str = "openai"
    llm_api_key: str = ""
    llm_base_url: str = ""
    llm_model: str = "gpt-4"

    # Security
    secret_key: str = "09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7" # Openssl rand -hex 32
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080  # 7 days

    # 更新服务器配置
    # 设置为 version.json 文件的完整下载链接
    # 例如: https://your-server.com/updates/version.json
    update_server_url: str = "https://gist.githubusercontent.com/wll6262/774462bcd4d2af70d113c805677302e4/raw/version.json"
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        
        # 允许从 data_dir 加载 .env
        @classmethod
        def customise_sources(
            cls,
            init_settings,
            env_settings,
            file_secret_settings,
        ):
            # 获取 data_dir (逻辑复制一遍因为无法访问实例方法)
            import os
            import sys
            
            data_dir = None
            custom_dir = os.getenv("AUTODOC_DATA_DIR")
            if custom_dir:
                data_dir = custom_dir
            elif sys.platform == "win32":
                data_dir = os.path.join(os.getenv("APPDATA"), "AutoDocAI")
            else:
                data_dir = os.path.expanduser("~/.config/autodoc-ai")
            
            # 如果存在 .portable，则使用当前目录
            base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            if getattr(sys, 'frozen', False):
                 base_dir = os.path.dirname(sys.executable)
            if os.path.exists(os.path.join(base_dir, ".portable")):
                data_dir = base_dir
            
            # 优先加载 data_dir 下的 .env
            user_env_file = os.path.join(data_dir, ".env")
            
            from pydantic_settings import PydanticBaseSettingsSource, DotEnvSettingsSource
            
            class UserEnvSettingsSource(DotEnvSettingsSource):
                def __init__(self, settings_cls):
                    super().__init__(settings_cls, env_file=user_env_file)
            
            return (
                init_settings,
                UserEnvSettingsSource(settings_cls=cls),
                env_settings,
                file_secret_settings,
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

