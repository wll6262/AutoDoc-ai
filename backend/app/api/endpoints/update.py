"""
更新检测 API
支持飞牛NAS分享链接的动态解析
"""
from fastapi import APIRouter, Query
from pydantic import BaseModel
from typing import Optional
import httpx
import re
import json
from packaging import version

from app.version import APP_VERSION, BUILD_DATE
from app.core.config import settings

router = APIRouter()


class UpdateInfo(BaseModel):
    """更新信息响应"""
    has_update: bool
    current_version: str
    latest_version: Optional[str] = None
    download_url: Optional[str] = None
    release_notes: Optional[str] = None
    force_update: bool = False
    build_date: Optional[str] = None


class VersionInfo(BaseModel):
    """版本信息响应"""
    version: str
    build_date: str


async def fetch_fnnas_version(share_url: str) -> Optional[dict]:
    """
    从飞牛NAS分享链接获取version.json内容
    
    飞牛NAS分享链接格式: https://host/s/shareId
    需要先获取页面中的文件token，然后POST请求获取下载链接
    """
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            # 1. 获取分享页面，提取文件信息
            page_resp = await client.get(share_url)
            page_resp.raise_for_status()
            page_content = page_resp.text
            
            # 提取 share-data 中的文件信息
            # 格式: <script id="share-data" type="application/json">{"code":0,"data":{"token":"xxx",...}}</script>
            match = re.search(r'<script[^>]*id="share-data"[^>]*>([^<]+)</script>', page_content)
            if not match:
                print("[FnNAS] Could not find share-data in page")
                return None
            
            share_data = json.loads(match.group(1))
            # 处理嵌套结构
            if "data" in share_data:
                file_info = share_data["data"]
            else:
                file_info = share_data
            
            file_token = file_info.get("token")
            
            if not file_token:
                print("[FnNAS] No file token in share-data")
                return None
            
            # 提取 share ID 从 URL
            share_id_match = re.search(r'/s/([a-zA-Z0-9]+)', share_url)
            if not share_id_match:
                print("[FnNAS] Could not extract share ID from URL")
                return None
            share_id = share_id_match.group(1)
            
            # 2. POST 请求获取下载链接
            download_api = f"{share_url}/api/v1/share/download"
            download_resp = await client.post(
                download_api,
                json={"tokens": [file_token]},
                headers={"Content-Type": "application/json"}
            )
            download_resp.raise_for_status()
            download_data = download_resp.json()
            
            # 提取下载URL
            download_url = download_data.get("data", {}).get("url")
            if not download_url:
                # 尝试其他可能的响应格式
                download_url = download_data.get("url")
            
            if not download_url:
                print(f"[FnNAS] Could not extract download URL from response: {download_data}")
                return None
            
            # 3. 下载 version.json 内容
            json_resp = await client.get(download_url)
            json_resp.raise_for_status()
            
            return json_resp.json()
            
    except Exception as e:
        print(f"[FnNAS] Error fetching version from FnNAS: {e}")
        return None


async def fetch_version_json(url: str) -> Optional[dict]:
    """
    获取版本信息JSON
    支持直接JSON链接和飞牛NAS分享链接
    """
    # 检测是否是飞牛NAS分享链接格式
    if '/s/' in url and '/download/' not in url:
        return await fetch_fnnas_version(url)
    
    # 普通直接链接
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            return response.json()
    except Exception as e:
        print(f"[Update Check] Failed to fetch version.json: {e}")
        return None


@router.get("/version", response_model=VersionInfo)
async def get_version():
    """获取当前应用版本"""
    return VersionInfo(
        version=APP_VERSION,
        build_date=BUILD_DATE
    )


@router.get("/check", response_model=UpdateInfo)
async def check_update(
    current_version: str = Query(default=APP_VERSION, description="当前客户端版本号")
):
    """
    检查是否有新版本可用
    
    客户端启动时调用此接口，传入当前版本号。
    服务端从远程更新服务器获取最新版本信息并比对。
    支持飞牛NAS分享链接自动解析。
    """
    # 获取更新服务器地址
    update_server = getattr(settings, 'update_server_url', None)
    
    if not update_server:
        # 未配置更新服务器，返回无更新
        return UpdateInfo(
            has_update=False,
            current_version=current_version
        )
    
    try:
        # 获取远程版本信息
        remote_info = await fetch_version_json(update_server)
        
        if not remote_info:
            return UpdateInfo(
                has_update=False,
                current_version=current_version
            )
        
        latest_version = remote_info.get("version", "0.0.0")
        min_supported = remote_info.get("min_supported_version", "0.0.0")
        
        # 版本比对
        current_ver = version.parse(current_version)
        latest_ver = version.parse(latest_version)
        min_ver = version.parse(min_supported)
        
        has_update = latest_ver > current_ver
        force_update = current_ver < min_ver  # 当前版本低于最低支持版本，强制更新
        
        return UpdateInfo(
            has_update=has_update,
            current_version=current_version,
            latest_version=latest_version,
            download_url=remote_info.get("download_url"),
            release_notes=remote_info.get("release_notes"),
            force_update=force_update,
            build_date=remote_info.get("build_date")
        )
        
    except Exception as e:
        # 网络错误或解析错误，静默返回无更新
        print(f"[Update Check] Failed to check update: {e}")
        return UpdateInfo(
            has_update=False,
            current_version=current_version
        )
