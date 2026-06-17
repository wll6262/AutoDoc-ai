# Chart Test

Here is a flowchart:

```mermaid
graph TD;
    A[Start] --> B{Is it working?};
    B -- Yes --> C[Great!];
    B -- No --> D[Debug];
    D --> B;
```

Here is a Gantt chart:

```mermaid
gantt
    title Project Timeline
    dateFormat  YYYY-MM-DD
    section Planning
    Requirement Analysis :a1, 2023-01-01, 10d
    Design              :after a1, 10d
    section Implementation
    Coding              :2023-01-21, 20d
    Testing             : 10d
```

End of test.
