
import sys
import os
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock chart service
sys.modules['app.services.chart_service'] = MagicMock()
sys.modules['app.services.chart_service'].chart_service = MagicMock()

from app.services.ast_renderer import MarkdownToDocxRenderer

def test_malformed_table():
    # User provided snippet (simulated)
    # It seems to lack newlines between rows, shown as ||
    malformed_md = """
| 序号 | 组件 | 功能说明 | 适配测试结果 | 备注 |
| :--- | :--- | :--- | :--- | :--- |
| ENV-01 | 国产数据库 | 支持主键自增、国产SQL语法、事务ACID特性。| 通过 | || ENV-02 | Nginx 负载均衡 | 静态资源分发与反向代理 | 适配国产CPU指令集，API 请求分发延迟 < 50ms。 | 通过 || ENV-03 | 数据安全加密 | 数据库字段加密测试6666666+2| 对中身份证、手机号进行加密存储。 | 通过 |
    """
    
    print("--- Testing Malformed Markdown ---")
    print(malformed_md)
    
    renderer = MarkdownToDocxRenderer()
    doc = renderer.render(malformed_md)
    
    print(f"\nGenerated Tables: {len(doc.tables)}")
    
    if len(doc.tables) > 0:
        table = doc.tables[0]
        print(f"Table 0: {len(table.rows)} rows, {len(table.columns)} columns")
        print("First row content:", [c.text for c in table.rows[0].cells])
        if len(table.rows) > 2:
            print("Third row content:", [c.text for c in table.rows[2].cells])
            
    # Always print tokens to understand parsing
    tokens = renderer.md.parse(malformed_md)
    for t in tokens:
        print(f"Token: {t.type} tag={t.tag} (content len={len(t.content) if t.content else 0})")


if __name__ == "__main__":
    test_malformed_table()
