import sqlite3

con = sqlite3.connect('laravel/database/database.sqlite')
tables = con.execute("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')").fetchall()
print("TABLES:", [t[0] for t in tables])

for t in tables:
    name = t[0]
    cols = [c[1] for c in con.execute(f"PRAGMA table_info({name})").fetchall()]
    if any('dept' in c.lower() or 'department' in c.lower() for c in cols):
        print(f"Table {name} has department column: {cols}")
    # Also check if any rows contain department
    try:
        sample = con.execute(f"SELECT * FROM {name} LIMIT 5").fetchall()
        for row in sample:
            row_str = str(list(row))
            if 'department' in row_str.lower() or 'ផ្នែក' in row_str:
                print(f"Table {name} has department/ផ្នែក data: {row_str[:120]}")
    except Exception as e:
        pass

