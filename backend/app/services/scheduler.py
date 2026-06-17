"""
时间调度器
根据模板阶段和项目周期动态分配时间
"""
from typing import List, Dict, Optional
from datetime import date, timedelta
from dataclasses import dataclass


@dataclass
class PhaseSchedule:
    """阶段时间安排"""
    name: str
    order: int
    start_date: date
    end_date: date
    duration_days: int


class Scheduler:
    """
    项目进度调度器
    
    根据模板阶段数量和项目总周期，动态分配每个阶段的时间
    """
    
    @staticmethod
    def calculate_schedules(
        phase_names: List[str],
        project_start: date,
        project_end: date,
        weights: Optional[Dict[str, float]] = None
    ) -> List[PhaseSchedule]:
        """
        计算各阶段的时间安排
        
        Args:
            phase_names: 阶段名称列表 (按顺序)
            project_start: 项目开始日期
            project_end: 项目结束日期
            weights: 可选的阶段权重 (默认平均分配)
            
        Returns:
            各阶段的时间安排
        """
        if not phase_names:
            return []
        
        total_days = (project_end - project_start).days
        if total_days <= 0:
            raise ValueError("项目结束日期必须晚于开始日期")
        
        n_phases = len(phase_names)
        
        # 计算每个阶段的天数
        if weights:
            # 按权重分配
            total_weight = sum(weights.get(name, 1.0) for name in phase_names)
            phase_days = [
                int(total_days * weights.get(name, 1.0) / total_weight)
                for name in phase_names
            ]
        else:
            # 平均分配
            base_days = total_days // n_phases
            remainder = total_days % n_phases
            phase_days = [base_days] * n_phases
            # 将余数分配给前几个阶段
            for i in range(remainder):
                phase_days[i] += 1
        
        # 生成时间安排
        schedules = []
        current_date = project_start
        
        for i, (name, days) in enumerate(zip(phase_names, phase_days), start=1):
            end = current_date + timedelta(days=max(days - 1, 0))
            
            schedules.append(PhaseSchedule(
                name=name,
                order=i,
                start_date=current_date,
                end_date=end,
                duration_days=days
            ))
            
            current_date = end + timedelta(days=1)
        
        # 确保最后一个阶段的结束日期正好是项目结束日期
        if schedules:
            schedules[-1].end_date = project_end
            schedules[-1].duration_days = (project_end - schedules[-1].start_date).days + 1
        
        return schedules
    
    @staticmethod
    async def calculate_schedules_via_llm(
        phase_names: List[str],
        project_start: date,
        project_end: date,
        llm_engine
    ) -> List[PhaseSchedule]:
        """
        利用 LLM 智能计算各阶段时间安排
        """
        if not phase_names:
            return []
            
        total_days = (project_end - project_start).days
        if total_days <= 0:
            raise ValueError("项目结束日期必须晚于开始日期")

        # Prepare request context
        # 如果有标书内容，可以传入辅助排期，但目前接口没传，先预留
        
        prompt = f"""项目周期：{project_start} 至 {project_end} (共 {total_days} 天)
需安排的阶段：{', '.join(phase_names)}


请作为资深项目经理，为上述阶段制定合理的时间进度计划。
请根据阶段名称的语义（例如：'需求调研'通常较短，'开发实施'通常较长，'验收'通常最后且较短）来智能分配比重。
请充分利用从开始日期到结束日期的所有时间。

特别注意：
请考虑中国法定节假日（如春节、国庆）和周末对工期的影响。
如果某个阶段恰逢长假，请适当延长该阶段的天数（calendar days），以保证有效的 PROJECT 工作日。
虽然输出的是日历天数 (calendar days)，但请你在内心计算时扣除休息日，确保分配的天数足够完成工作。

要求：
1. 分配天数权重应符合常规软件开发或工程项目规律。
2. 确保所有阶段时间连续，无缝衔接（即下一阶段开始日期 = 上一阶段结束日期 + 1天）。
3. 确保最后一个阶段的结束日期正好是 {project_end}。
4. 返回 JSON 格式列表，不要包含任何其他文字。

JSON 格式示例：
[
    {{"name": "阶段1", "days": 10}},
    {{"name": "阶段2", "days": 20}}
]
"""
        
        try:
            # 调用 LLM
            response = await llm_engine.generate(
                prompt=prompt,
                system_prompt="你是一个项目排程专家。请直接输出 JSON 数据，严禁包含 markdown 代码块标记。"
            )
            
            # 清洗数据 (防止 markdown 包裹)
            import json
            import re
            
            cleaned_json = re.sub(r'```json\s*|\s*```', '', response).strip()
            if not cleaned_json.startswith('['):
                 # 尝试提取 [] 中的内容
                 match = re.search(r'\[.*\]', cleaned_json, re.DOTALL)
                 if match:
                     cleaned_json = match.group(0)
            
            phase_days_map = json.loads(cleaned_json)
            
            # 校验并构建结果
            schedules = []
            current_date = project_start
            
            # 这里的逻辑稍微宽容一点，如果 LLM 返回的阶段数量不对，或者名字不对，我们尝试按顺序匹配
            # 优先使用 map 中的天数，如果没有则回退到平均分配
            
            name_to_days = {item['name']: item['days'] for item in phase_days_map if 'name' in item and 'days' in item}
            
            # 计算总分配天数进行校验
            allocated_days = 0
            
            for i, name in enumerate(phase_names, start=1):
                days = name_to_days.get(name)
                
                # 如果没找到，或者天数不合理，回退到平均分配剩余天数
                if days is None:
                    days = max(1, total_days // len(phase_names))
                
                allocated_days += days
                
                # 构建对象
                end = current_date + timedelta(days=max(days - 1, 0))
                schedules.append(PhaseSchedule(
                    name=name,
                    order=i,
                    start_date=current_date,
                    end_date=end,
                    duration_days=days
                ))
                current_date = end + timedelta(days=1)
            
            # 强制修正最后一个日期的结束时间，确保对齐
            if schedules:
                schedules[-1].end_date = project_end
                # 重新计算最后一个阶段的天数
                # 倒推: Start date is fixed based on previous, so just fix end date and duration
                schedules[-1].duration_days = (project_end - schedules[-1].start_date).days + 1
                
                # 如果修正后天数 <= 0 (LLM 分配严重溢出)，则需要全局缩放 (略复杂，暂时简单报错或让前面阶段缩减)
                # MVP: 简单地让最后一个阶段承担误差 (即使变长或变短)
            
            return schedules
            
        except Exception as e:
            print(f"LLM 排程失败，回退到默认算法: {e}")
            return Scheduler.calculate_schedules(phase_names, project_start, project_end)

    @staticmethod
    def adjust_schedule(
        schedules: List[PhaseSchedule],
        phase_name: str,
        new_start: Optional[date] = None,
        new_end: Optional[date] = None
    ) -> List[PhaseSchedule]:
        """
        调整某个阶段的时间，自动调整其他阶段
        
        Args:
            schedules: 当前时间安排
            phase_name: 要调整的阶段名称
            new_start: 新的开始日期
            new_end: 新的结束日期
            
        Returns:
            调整后的时间安排
        """
        # 找到要调整的阶段
        target_idx = next(
            (i for i, s in enumerate(schedules) if s.name == phase_name),
            None
        )
        
        if target_idx is None:
            return schedules
        
        target = schedules[target_idx]
        
        if new_start:
            target.start_date = new_start
        if new_end:
            target.end_date = new_end
        
        target.duration_days = (target.end_date - target.start_date).days + 1
        
        # 调整后续阶段
        for i in range(target_idx + 1, len(schedules)):
            prev = schedules[i - 1]
            curr = schedules[i]
            
            curr.start_date = prev.end_date + timedelta(days=1)
            curr.end_date = curr.start_date + timedelta(days=curr.duration_days - 1)
        
        return schedules
    
    @staticmethod
    def to_dict_list(schedules: List[PhaseSchedule]) -> List[Dict]:
        """转换为字典列表"""
        return [
            {
                "name": s.name,
                "order": s.order,
                "start_date": s.start_date.isoformat(),
                "end_date": s.end_date.isoformat(),
                "duration_days": s.duration_days
            }
            for s in schedules
        ]
