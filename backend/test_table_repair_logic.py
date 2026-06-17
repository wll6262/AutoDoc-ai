
import re

def repair_tables(content: str) -> str:
    lines = content.split('\n')
    new_lines = []
    
    in_table = False
    expected_pipes = 0
    
    # Regex for table separator: | :--- | --- |
    sep_pattern = re.compile(r'^\s*\|([-:]+\s*\|)+')
    
    for line in lines:
        stripped = line.strip()
        
        # Check for Separator
        if sep_pattern.match(stripped):
            # Count pipes to determine columns
            # Assuming format | - | - |
            pipes = stripped.count('|')
            if stripped.startswith('|') and stripped.endswith('|'):
                # | - | - | -> 3 pipes, 2 cols? No.
                # | col1 | col2 | -> 3 pipes, 2 cols.
                # Standard GFM: | matches outer borders usually.
                expected_pipes = pipes
                in_table = True
            new_lines.append(line)
            continue
            
        if in_table:
            # Check if line is empty or not a table line -> End Table
            if not stripped.startswith('|'):
                in_table = False
                new_lines.append(line)
                continue
            
            # Count pipes in this line
            # Naive count (ignoring escaped pipes for now)
            current_pipes = stripped.count('|')
            
            # Heuristic: If we have significantly more pipes than expected, 
            # and it's a multiple (or close to), it's likely merged rows.
            # AND we specifically see `||` or `| |` patterns?
            # User case: `...| 通过 | || ENV-02 ...`
            # End of row 1 pipe + Start of row 2 pipe = `||`
            
            # Strategy: Split by `||` if it helps match pipe counts?
            # Or just strictly split after `expected_pipes - 1` columns?
            # Let's try splitting by `||` first as it's the observed symptom.
            
            if current_pipes > expected_pipes:
                # Check for double pipes that might indicate merge
                # But be careful of empty cells `||`
                # If we assume standard table doesn't have empty cells... risky.
                # But the user pattern `| ||` (space between?)
                
                # Let's try to find indices of all pipes
                # If we find `expected_pipes`th pipe, does it look like end of line?
                
                # Simple Regex Replace approach for the specific user issue
                # Replace `||` with `|\n|` IF we are in a likely merged line?
                
                # Correction: The text has `|...| 通过 | || ENV-02 ...`
                # That is `|` (end) space `|` (start) -> `| |` ?
                # User said: `【...| 通过 || ENV-02...】`
                # It looks like immediate `||`.
                
                # Let's replace `||` with `|\n|` globally in this line if valid?
                # This fixes the user issue but might break valid empty cells.
                
                # BETTER: Use pipe counting.
                # If expected = 6.
                # Find the 6th pipe. Insert newline after it.
                # Repeat for remainder.
                
                repaired_parts = []
                remaining = stripped
                
                # Only proceed if strictly > expected
                # And divisible? 
                # e.g. 6 pipes expected. 11 pipes found? (2 rows merged, 1 overlapping pipe `||` -> 6+6-1 = 11?)
                # Or 12 pipes? (6 + 6)
                
                # Let's look at split points.
                
                # Manual char scan to ignore escaped pipes
                pipes_indices = [m.start() for m in re.finditer(r'(?<!\\)\|', remaining)]
                
                if len(pipes_indices) >= (expected_pipes * 2 - 2): # At least 2 rows
                     # Attempt to split at expected_pipes minus 1 index?
                     # No, if standard row is `| a | b |` (3 pipes).
                     # Merged: `| a | b || c | d |` (5 pipes? shared middle?)
                     # Or `| a | b | | c | d |` (6 pipes)
                     
                     # User case: `|...| 通过 | || ENV-02 ...`
                     # 5 cols -> 6 pipes.
                     # Last pipe of row 1 is index 5 (0-based).
                     # If we see `||` at that position?
                     
                     # Split Strategy:
                     # Take `expected_pipes` chunks.
                     # Check if we can split there.
                     
                     processed = ""
                     curr_line_pipes = 0
                     last_idx = 0
                     
                     # Iterate through chars is safer
                     
                     # Quick fix logic for the prototype:
                     # Just replace `||` with `|\n|` if line is too long.
                     temp_line = remaining.replace('||', '|\n|')
                     
                     # If we split, we should verify column counts of parts?
                     parts = temp_line.split('\n')
                     valid_split = True
                     for p in parts:
                         if p.strip().count('|') != expected_pipes:
                             # This heuristic might be too strict if empty cells exist
                             pass
                             
                     new_lines.extend(parts)
                     continue

        new_lines.append(line)
        
    return '\n'.join(new_lines)


def test_script():
    input_md = """
| 序号 | 组件 | 功能说明 | 适配测试结果 | 备注 |
| :--- | :--- | :--- | :--- | :--- |
| ENV-01 | 国产数据库 | 支持主键自增 | 通过 | || ENV-02 | Nginx 负载均衡 | 静态资源分发 | 通过 || ENV-03 | 数据安全 | 123 | 通过 |
    """
    
    print("Original:")
    print(input_md)
    
    repaired = repair_tables(input_md)
    
    print("\nRepaired:")
    print(repaired)

if __name__ == "__main__":
    test_script()
