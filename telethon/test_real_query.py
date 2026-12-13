import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / 'laravel/database/database.sqlite'
OUT_PATH = Path(__file__).resolve().parent / 'real_data_sample.txt'

conn = sqlite3.connect(str(DB_PATH))
cursor = conn.cursor()

# Query conversations with their latest message
query = """
SELECT 
    c.id, c.title, c.peer_id, c.peer_type, c.photo_path,
    m.body AS last_message,
    m.sender_name AS last_sender,
    m.telegram_date AS last_date,
    m.outgoing AS last_outgoing,
    m.media_name,
    m.media_mime,
    (SELECT COUNT(*) FROM crm_messages WHERE crm_conversation_id = c.id AND outgoing = 0) AS incoming_count
FROM crm_conversations c
LEFT JOIN crm_messages m ON m.id = (
    SELECT id FROM crm_messages 
    WHERE crm_conversation_id = c.id 
    ORDER BY id DESC LIMIT 1
)
WHERE c.telegram_account_id IN (4, 5)
ORDER BY COALESCE(m.telegram_date, c.last_message_at, c.created_at) DESC
LIMIT 20
"""

rows = cursor.execute(query).fetchall()

lines = []
for r in rows:
    lines.append(f"Chat #{r[0]}: {r[1]} [{r[3]}] | LastMsg: {r[6]}: {r[5]} (date: {r[7]}, incoming: {r[11]})")

OUT_PATH.write_text('\n'.join(lines), encoding='utf-8')
print("Sample written.")
conn.close()

