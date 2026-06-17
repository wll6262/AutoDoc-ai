
try:
    import docx.enum.table
    print("Attributes in docx.enum.table:")
    for x in dir(docx.enum.table):
        if not x.startswith('_'):
            print(x)
except Exception as e:
    print(e)
