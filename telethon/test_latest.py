import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / 'laravel/database/database.sqlite'
conn = sqlite3.connect(str(DB_PATH))
cursor = conn.cursor()

conv_ids = [r[0] for r in cursor.execute("SELECT id FROM crm_conversations WHERE telegram_account_id IN (4, 5) LIMIT 50").fetchall()]

id_list = ','.join(str(i) for i in conv_ids)
query = f"""
SELECT m.crm_conversation_id, m.body, m.sender_name, m.telegram_date, m.outgoing, m.media_name, m.media_mime, latest.incoming_cnt
FROM crm_messages m
JOIN (
    SELECT crm_conversation_id, MAX(id) as max_id, COUNT(CASE WHEN outgoing = 0 THEN 1 END) as incoming_cnt
    FROM crm_messages
    WHERE crm_conversation_id IN ({id_list})
    GROUP BY crm_conversation_id
) latest ON m.id = latest.max_id
"""

rows = cursor.execute(query).fetchall()
print(f"Loaded {len(rows)} latest messages!")
for r in rows[:5]:
    print(r[0], r[2], r[3], r[7], (r[1] or '')[:40])

conn.close()

