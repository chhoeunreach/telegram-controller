import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / 'laravel/database/database.sqlite'
OUT_PATH = Path(__file__).resolve().parent / 'db_dump.txt'

conn = sqlite3.connect(str(DB_PATH))
cursor = conn.cursor()

lines = []
lines.append("=== TELEGRAM ACCOUNTS ===")
for row in cursor.execute("SELECT id, label, phone_e164, status, telegram_name, telegram_username, last_seen_at FROM telegram_accounts").fetchall():
    lines.append(str(row))

lines.append("\n=== CONVERSATIONS (Top 30) ===")
for row in cursor.execute("SELECT id, telegram_account_id, peer_id, title, peer_type, photo_path, last_message_at FROM crm_conversations ORDER BY id DESC LIMIT 30").fetchall():
    lines.append(f"ID:{row[0]} ACC:{row[1]} PEER:{row[2]} TYPE:{row[4]} PHOTO:{row[5]} TITLE:{row[3]}")

conv_count = cursor.execute("SELECT count(*) FROM crm_conversations").fetchone()[0]
msg_count = cursor.execute("SELECT count(*) FROM crm_messages").fetchone()[0]
contact_count = cursor.execute("SELECT count(*) FROM telegram_contacts").fetchone()[0]

lines.append(f"\nTotal Conversations: {conv_count}")
lines.append(f"Total Messages: {msg_count}")
lines.append(f"Total Contacts: {contact_count}")

OUT_PATH.write_text('\n'.join(lines), encoding='utf-8')
print("Dumped successfully.")
conn.close()
