from datetime import date, timedelta

class WorkingDayCalculator:
    # Format: "YYYY-MM-DD"
    # 2024 Official Holidays (State Council)
    # Holidays: Day off (including weekends that are part of the holiday)
    # Workdays: Weekend days that are adjusted to be workdays

    HOLIDAYS = {
        # 2024
        "2024-01-01", # New Year
        "2024-02-10", "2024-02-11", "2024-02-12", "2024-02-13", "2024-02-14", "2024-02-15", "2024-02-16", "2024-02-17", # CNY
        "2024-04-04", "2024-04-05", "2024-04-06", # Tomb Sweeping
        "2024-05-01", "2024-05-02", "2024-05-03", "2024-05-04", "2024-05-05", # Labor Day
        "2024-06-10", # Dragon Boat
        "2024-09-15", "2024-09-16", "2024-09-17", # Mid-Autumn
        "2024-10-01", "2024-10-02", "2024-10-03", "2024-10-04", "2024-10-05", "2024-10-06", "2024-10-07", # National Day
        
        # 2025 (Estimated/Placeholder - As user is in Dec 2025, these would be 'past' holidays)
        "2025-01-01",
        "2025-01-28", "2025-01-29", "2025-01-30", "2025-01-31", "2025-02-01", "2025-02-02", "2025-02-03", # CNY (Est)
        "2025-04-04", "2025-04-05", "2025-04-06",
        "2025-05-01", "2025-05-02", "2025-05-03", "2025-05-04", "2025-05-05",
        "2025-05-31", "2025-06-01", "2025-06-02", # Dragon Boat (Est)
        "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-04", "2025-10-05", "2025-10-06", "2025-10-07",
    }

    ADJUSTED_WORKDAYS = {
        # 2024
        "2024-02-04", "2024-02-18",
        "2024-04-07",
        "2024-04-28", "2024-05-11",
        "2024-09-14",
        "2024-09-29", "2024-10-12",
        
        # 2025 (Estimated)
        "2025-01-26", "2025-02-08",
        "2025-04-27", "2025-05-10",
        "2025-09-28", "2025-10-11",
    }

    def is_working_day(self, d: date) -> bool:
        ds = d.isoformat()
        if ds in self.ADJUSTED_WORKDAYS:
            return True
        if ds in self.HOLIDAYS:
            return False
        # 0=Mon, 6=Sun. Weekend is 5, 6
        return d.weekday() < 5

    def calculate_working_days(self, start: str, end: str) -> int:
        """Calculate working days between start and end (inclusive)"""
        try:
            s = date.fromisoformat(start)
            e = date.fromisoformat(end)
        except ValueError:
            return 0
            
        if s > e:
            return 0
            
        count = 0
        curr = s
        while curr <= e:
            if self.is_working_day(curr):
                count += 1
            curr += timedelta(days=1)
        return count
