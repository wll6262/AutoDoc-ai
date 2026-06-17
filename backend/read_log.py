with open("query_log.txt", "r", encoding="utf-8", errors="ignore") as f:
    for line in f:
        if "FAILURE" in line or "Error" in line or "Exception" in line:
            print(line.strip())
