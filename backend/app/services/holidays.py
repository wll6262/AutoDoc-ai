"""
中国法定节假日服务
提供节假日查询功能，用于甘特图时间轴跳过节假日
"""
from datetime import date, timedelta
from typing import List, Set
import json
import os

# 默认节假日配置（可通过配置文件覆盖）
# 格式: {"年份": {"节假日列表": [...], "调休工作日列表": [...]}}
DEFAULT_HOLIDAYS = {
    "2024": {
        "holidays": [
            "2024-01-01", "2024-02-10", "2024-02-11", "2024-02-12", "2024-02-13", "2024-02-14", "2024-02-15", "2024-02-16", "2024-02-17",
            "2024-04-04", "2024-04-05", "2024-04-06", "2024-05-01", "2024-05-02", "2024-05-03", "2024-05-04", "2024-05-05",
            "2024-06-08", "2024-06-09", "2024-06-10", "2024-09-15", "2024-09-16", "2024-09-17",
            "2024-10-01", "2024-10-02", "2024-10-03", "2024-10-04", "2024-10-05", "2024-10-06", "2024-10-07"
        ],
        "workdays": ["2024-02-04", "2024-02-18", "2024-04-07", "2024-04-28", "2024-05-11", "2024-09-14", "2024-09-29", "2024-10-12"]
    },
    "2025": {
        "holidays": [
            "2025-01-01", "2025-01-28", "2025-01-29", "2025-01-30", "2025-01-31", "2025-02-01", "2025-02-02", "2025-02-03", "2025-02-04",
            "2025-04-04", "2025-04-05", "2025-04-06", "2025-05-01", "2025-05-02", "2025-05-03", "2025-05-04", "2025-05-05",
            "2025-05-31", "2025-06-01", "2025-06-02", "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-04",
            "2025-10-05", "2025-10-06", "2025-10-07", "2025-10-08"
        ],
        "workdays": ["2025-01-26", "2025-02-08", "2025-04-27", "2025-09-28", "2025-10-11"]
    },
    "2026": {
        "holidays": [
            "2026-01-01", "2026-01-02", "2026-01-03", "2026-02-15", "2026-02-16", "2026-02-17", "2026-02-18", "2026-02-19",
            "2026-02-20", "2026-02-21", "2026-02-22", "2026-02-23", "2026-04-04", "2026-04-05", "2026-04-06",
            "2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-06-19", "2026-06-20", "2026-06-21",
            "2026-09-25", "2026-09-26", "2026-09-27", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04",
            "2026-10-05", "2026-10-06", "2026-10-07"
        ],
        "workdays": ["2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10"]
    }
}

DEFAULT_NAMES = {
    "2024-01-01": "元旦", "2024-02-10": "春节", "2024-04-04": "清明节", "2024-05-01": "劳动节", "2024-06-10": "端午节", "2024-09-17": "中秋节", "2024-10-01": "国庆节",
    "2025-01-01": "元旦", "2025-01-28": "春节", "2025-01-29": "春节", "2025-01-30": "春节", "2025-01-31": "春节", "2025-02-01": "春节",
    "2025-02-02": "春节", "2025-02-03": "春节", "2025-02-04": "春节", "2025-04-04": "清明节", "2025-04-05": "清明节", "2025-04-06": "清明节",
    "2025-05-01": "劳动节", "2025-05-02": "劳动节", "2025-05-03": "劳动节", "2025-05-04": "劳动节", "2025-05-05": "劳动节",
    "2025-05-31": "端午节", "2025-06-01": "端午节", "2025-06-02": "端午节", "2025-10-01": "国庆节", "2025-10-02": "国庆节",
    "2025-10-03": "国庆节", "2025-10-04": "国庆节", "2025-10-05": "国庆节", "2025-10-06": "国庆节", "2025-10-07": "国庆节", "2025-10-08": "国庆节",
    "2026-01-01": "元旦", "2026-02-17": "春节", "2026-04-05": "清明节", "2026-05-01": "劳动节", "2026-06-20": "端午节", "2026-09-25": "中秋节", "2026-10-01": "国庆节"
}


class HolidayService:
    """节假日服务"""
    
    def __init__(self):
        self._holidays: dict = DEFAULT_HOLIDAYS.copy()
        self._holiday_names: dict = DEFAULT_NAMES.copy()
        self._load_custom_holidays()
    
    def _load_custom_holidays(self):
        """从配置文件加载自定义节假日"""
        # 1. Try Configured Upload Dir (External)
        from app.core.config import settings
        paths_to_check = [
            os.path.join(settings.upload_dir, "holidays.json"), # External: ./uploads/holidays.json
            os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "holidays.json") # Dev: ./backend/uploads/holidays.json
        ]
        
        config_path = None
        for p in paths_to_check:
            if os.path.exists(p):
                config_path = p
                break
        
        if config_path and os.path.exists(config_path):
            try:
                with open(config_path, "r", encoding="utf-8") as f:
                    custom = json.load(f)
                    
                    # Handle new schema
                    if "years" in custom:
                        self._holidays.update(custom["years"])
                        if "names" in custom:
                            self._holiday_names.update(custom["names"])
                    else:
                        # Legacy Schema
                        self._holidays.update(custom)
            except Exception:
                pass
    
    def get_holidays(self, year: int) -> List[str]:
        """获取指定年份的节假日列表"""
        year_str = str(year)
        if year_str in self._holidays:
            return self._holidays[year_str].get("holidays", [])
        return []
    
    def get_workdays(self, year: int) -> List[str]:
        """获取指定年份的调休工作日列表"""
        year_str = str(year)
        if year_str in self._holidays:
            return self._holidays[year_str].get("workdays", [])
        return []
    
    def is_workday(self, d: date) -> bool:
        """判断指定日期是否为工作日"""
        date_str = d.isoformat()
        year = d.year
        
        # 先检查是否为调休工作日
        if date_str in self.get_workdays(year):
            return True
        
        # 检查是否为节假日
        if date_str in self.get_holidays(year):
            return False
        
        # 检查是否为周末
        if d.weekday() >= 5:  # 周六=5, 周日=6
            return False
        
        return True
    
    def get_workdays_between(self, start: date, end: date) -> List[date]:
        """获取两个日期之间的工作日列表"""
        workdays = []
        current = start
        while current <= end:
            if self.is_workday(current):
                workdays.append(current)
            current += timedelta(days=1)
        return workdays
    
    def get_all_holidays_for_range(self, start: date, end: date) -> List[str]:
        """获取日期范围内所有节假日（包括周末）"""
        holidays = set()
        current = start
        while current <= end:
            if not self.is_workday(current):
                holidays.add(current.isoformat())
            current += timedelta(days=1)
        return sorted(list(holidays))

    def get_holiday_detail(self, date_str: str) -> str:
        """获取指定日期的节假日名称"""
        return self._holiday_names.get(date_str, "")

    async def update_holidays(self):
        """从远程源更新节假日数据 (NateScarlet/holiday-cn)"""
        import httpx
        import datetime
        
        current_year = datetime.date.today().year
        # 获取当前年份和未来一年的数据
        target_years = [current_year, current_year + 1]
        
        updates = {}
        names_update = {}
        
        async with httpx.AsyncClient(verify=False) as client:
            for year in target_years:
                success = False
                # 多个备选源
                sources = [
                    f"https://natescarlet.github.io/holiday-cn/{year}.json",
                    f"https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/{year}.json",
                    f"https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/{year}.json"
                ]
                
                for url in sources:
                    if success: break
                    try:
                        print(f"Fetching holidays for {year} from {url}...")
                        resp = await client.get(url, timeout=10.0)
                        if resp.status_code == 200:
                            data = resp.json()
                            days = data.get("days", [])
                            
                            holidays = []
                            workdays = []
                            
                            for day in days:
                                date_str = day.get("date")
                                is_off = day.get("isOffDay")
                                name = day.get("name", "")
                                
                                if date_str:
                                    if is_off:
                                        holidays.append(date_str)
                                        if name:
                                            names_update[date_str] = name
                                    else:
                                        workdays.append(date_str)
                                        
                            updates[str(year)] = {
                                "holidays": sorted(holidays),
                                "workdays": sorted(workdays)
                            }
                            print(f"Updated holidays for {year}: {len(holidays)} holidays, {len(workdays)} workdays")
                            success = True
                    except Exception as e:
                        print(f"Failed to fetch holidays for {year} from {url}: {e}")
        
        if updates:
            # Load existing
            from app.core.config import settings
            config_path = os.path.join(settings.upload_dir, "holidays.json")
            existing = {}
            if os.path.exists(config_path):
                try:
                    with open(config_path, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        existing = data.get("years", {})
                        # Try to load existing names? 
                        # Ideally we restructure the JSON to store names too.
                        # But for backward compatibility with my previous step, I'll store names in a separate file or same file.
                        # Let's simple format: { "years": {...}, "names": {...} }
                        # But previous step saved `existing` directly as the root dict for years.
                        # Let's detect format.
                        if "years" not in data and "2024" in data:
                             # Old format I just wrote: {"2024": ...}
                             existing = data
                except:
                    pass
            
            # Merge years
            existing.update(updates)
            
            # Merge names to self._holiday_names and save them
            # For simplicity, let's just save names in Memory for now? 
            # No, must persist.
            # Let's upgrade schema of holidays.json
            
            new_config = {
                "years": existing,
                "names": names_update # This loses old names if I don't load them. 
                # Since I am re-fetching, I mostly get names.
            }
            
            # If I want to persist names across restart without re-fetch:
            # Load old names
            if os.path.exists(config_path):
                 try:
                    with open(config_path, "r", encoding="utf-8") as f:
                        old_data = json.load(f)
                        if "names" in old_data:
                            new_config["names"].update(old_data["names"])
                 except: pass

            new_config["names"].update(names_update)
            self._holiday_names.update(new_config["names"])

            # Save
            try:
                os.makedirs(os.path.dirname(config_path), exist_ok=True)
                with open(config_path, "w", encoding="utf-8") as f:
                    json.dump(new_config, f, ensure_ascii=False, indent=2)
                
                # Update in-memory
                self._holidays.update(existing)
                print("Successfully updated local holiday cache (with names).")
            except Exception as e:
                print(f"Failed to save holiday config: {e}")


# 单例
holiday_service = HolidayService()
