import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / 'laravel/database/database.sqlite'
conn = sqlite3.connect(str(DB_PATH))
cursor = conn.cursor()

print("crm_messages schema:")
for col in cursor.execute("PRAGMA table_info(crm_messages)").fetchall():
    print(col)

print("\nRecent 5 messages:")
for row in cursor.execute("SELECT id, crm_conversation_id, telegram_message_id, sender_name, body, outgoing, telegram_date FROM crm_messages ORDER BY id DESC LIMIT 5").fetchall():
    print(row)

print("\nRecent 5 contacts:")
for row in cursor.execute("SELECT id, name, username, phone FROM telegram_contacts ORDER BY id DESC LIMIT 5").fetchall():
    print(row)

conn.close()

