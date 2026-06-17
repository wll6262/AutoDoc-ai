from typing import Any
from fastapi import APIRouter
import random

import httpx

router = APIRouter()

# 本地备用语录 (当网络请求失败时使用)
QUOTES = [
    "每一个今天都是明天的起点。",
    "成功不是终点，失败也不是终结，唯有前行的勇气才是永恒。",
    "不积跬步，无以至千里。",
    "机会总是留给有准备的人。",
    "星光不负赶路人，时光不负有心人。",
    "越努力，越幸运。",
    "梦想不会逃跑，逃跑的永远是自己。",
    "今日事，今日毕。",
    "行动是治愈恐惧的良药，而犹豫只会不断滋养恐惧。",
    "世上无难事，只怕有心人。",
    "千里之行，始于足下。",
    "一分耕耘，一分收获。",
    "天道酬勤，功不唐捐。",
    "志不强者智不达。",
    "业精于勤，荒于嬉；行成于思，毁于随。",
    "宝剑锋从磨砺出，梅花香自苦寒来。",
    "锲而不舍，金石可镂。",
    "功崇惟志，业广惟勤。",
    "有志者事竟成。",
    "路漫漫其修远兮，吾将上下而求索。",
]

@router.get("/quote")
async def get_quote() -> Any:
    """
    Get a random quote for the dashboard.
    Tries to fetch from Hitokoto API first, falls back to local list.
    """
    try:
        # 类别: d=文学, i=诗词, k=哲学
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get("https://v1.hitokoto.cn/?c=d&c=i&c=k")
            if resp.status_code == 200:
                data = resp.json()
                content = data.get("hitokoto", "")
                from_who = data.get("from_who")
                from_source = data.get("from")
                
                # 构建来源后缀
                suffix = ""
                if from_who and from_who != "null":
                    suffix = f" —— {from_who}"
                elif from_source and from_source != "null":
                    suffix = f" —— 《{from_source}》"
                
                return {"quote": f"{content}{suffix}"}
    except Exception:
        # Log error or pass silently
        pass
    
    # Fallback to local
    return {"quote": random.choice(QUOTES)}
