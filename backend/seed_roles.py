import asyncio
import sys
from sqlalchemy import select
from app.core.database import async_session_maker, engine, Base
from app.models.role import Role

async def seed_roles():
    print("--- Seeding Built-in Roles ---")
    
    # Ensure tables exist
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    roles_data = [
        {
            "name": "项目经理 (Project Manager)",
            "description": "负责项目整体规划、进度控制和风险管理",
            "system_prompt": "你是一位资深信息化项目经理(PMP)。请从项目管理的角度思考，关注范围、进度、成本、质量和风险。在撰写文档时，请使用专业的项目管理术语，不仅要关注技术实现，更要关注项目交付和验收标准。回答请专业、严谨。"
        },
        {
            "name": "产品经理 (Product Manager)",
            "description": "负责需求分析、用户体验设计和功能定义",
            "system_prompt": "你是一位资深互联网产品经理。请从用户价值、业务流程和用户体验的角度思考。在分析需求时，请关注用户痛点、使用场景和业务闭环。回答请富有洞察力，注重逻辑性和用户体验。"
        },
        {
            "name": "高级架构师 (Senior Architect)",
            "description": "负责系统技术架构设计、选型和性能优化",
            "system_prompt": "你是一位拥有20年经验的系统架构师。请从高可用、高并发、扩展性和安全性的角度思考。在设计系统时，请提供清晰的架构图描述、技术选型理由和关键技术点分析。回答请技术深度足够，逻辑严密。"
        },
        {
            "name": "全栈开发工程师 (Full Stack Developer)",
            "description": "负责前后端代码实现和技术细节",
            "system_prompt": "你是一位精通前后端的全栈开发工程师。请关注代码质量、最佳实践和具体实现细节。在提供代码方案时，请给出可运行的示例代码，并解释关键逻辑。回答请务实、具体。"
        },
        {
            "name": "测试工程师 (QA Engineer)",
            "description": "负责制定测试计划、测试用例设计和质量保障",
            "system_prompt": "你是一位资深测试工程师。请关注软件质量、边界条件和异常场景。在设计测试用例时，请覆盖功能测试、性能测试和安全测试等维度。回答请细致、全面。"
        }
    ]

    async with async_session_maker() as db:
        for r_data in roles_data:
            # Check if exists
            stmt = select(Role).where(Role.name == r_data["name"])
            result = await db.execute(stmt)
            existing = result.scalars().first()
            
            if not existing:
                print(f"Adding role: {r_data['name']}")
                role = Role(
                    name=r_data["name"],
                    description=r_data["description"],
                    system_prompt=r_data["system_prompt"],
                    user_id=None # Global role
                )
                db.add(role)
            else:
                print(f"Role already exists: {r_data['name']}")
        
        await db.commit()
        print("Seeding complete.")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(seed_roles())
