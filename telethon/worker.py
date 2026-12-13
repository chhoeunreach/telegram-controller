import argparse
import asyncio
import logging
from telethon import TelegramClient, events
from telethon.errors import FloodWaitError
from common import API_ID, API_HASH, session_path, redis_client, publish, mysql_connection, account_session_lease

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("telegram-crm")

async def send_pending(client, account_id):
    """Single session actor: outbound commands share the inbound client."""
    while True:
        try:
            await asyncio.to_thread(send_batch, client, account_id)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Outbound poll failed for account %s", account_id)
        await asyncio.sleep(2)

def fetch_commands(account_id):
    db = mysql_connection()
    try:
        cur = db.cursor(dictionary=True)
        cur.execute("""SELECT c.id, c.body, v.peer_id
            FROM crm_outbound_commands c
            JOIN crm_conversations v ON v.id = c.crm_conversation_id
            WHERE v.telegram_account_id = %s AND c.status = 'queued'
            ORDER BY c.id LIMIT 10""", (account_id,))
        return cur.fetchall()
    finally:
        db.close()

def claim_command(command_id):
    db = mysql_connection()
    try:
        cur = db.cursor()
        cur.execute("""UPDATE crm_outbound_commands
            SET status='sending', updated_at=NOW()
            WHERE id=%s AND status='queued'""", (command_id,))
        claimed = cur.rowcount == 1
        db.commit()
        return claimed
    finally:
        db.close()

def finish_command(command_id, status, message_id=None, error=None):
    db = mysql_connection()
    try:
        cur = db.cursor()
        cur.execute("""UPDATE crm_outbound_commands
            SET status=%s, telegram_message_id=%s, error=%s, updated_at=NOW()
            WHERE id=%s AND status='sending'""",
            (status, str(message_id) if message_id else None, error, command_id))
        db.commit()
    finally:
        db.close()

async def outbound_loop(client, account_id):
    while True:
        try:
            rows = await asyncio.to_thread(fetch_commands, account_id)
            for row in rows:
                claimed = await asyncio.to_thread(claim_command, row["id"])
                if not claimed:
                    continue
                try:
                    peer = await client.get_input_entity(int(row["peer_id"]))
                    result = await client.send_message(peer, row["body"])
                    await asyncio.to_thread(finish_command, row["id"], "sent", result.id)
                except FloodWaitError as exc:
                    # Do not bypass rate limits; require deliberate retry.
                    await asyncio.to_thread(finish_command, row["id"], "failed",
                                            None, f"Flood wait: {exc.seconds}s")
                    log.warning("Flood wait on account %s: %s seconds", account_id, exc.seconds)
                    await asyncio.sleep(exc.seconds)
                except Exception as exc:
                    log.exception("Outbound command %s failed", row["id"])
                    await asyncio.to_thread(finish_command, row["id"], "failed",
                                            None, str(exc)[:2000])
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Outbound poll error")
        await asyncio.sleep(2)

async def main(account_id):
    redis = redis_client()
    client = TelegramClient(session_path(account_id), API_ID, API_HASH,
                            auto_reconnect=True)

    @client.on(events.NewMessage)
    async def created(event):
        if event.is_private:
            await publish(redis, {
                "event_type": "message.created", "account_id": account_id,
                "peer_id": str(event.chat_id), "message_id": str(event.id),
                "text": event.raw_text, "outgoing": event.out,
                "date": event.date.isoformat()
            })

    @client.on(events.MessageEdited)
    async def edited(event):
        if event.is_private:
            await publish(redis, {
                "event_type": "message.edited", "account_id": account_id,
                "peer_id": str(event.chat_id), "message_id": str(event.id),
                "text": event.raw_text, "outgoing": event.out,
                "date": event.date.isoformat()
            })

    @client.on(events.MessageDeleted)
    async def deleted(event):
        for mid in event.deleted_ids:
            await publish(redis, {
                "event_type": "message.deleted", "account_id": account_id,
                "peer_id": str(event.chat_id) if event.chat_id else None,
                "message_id": str(mid)
            })

    await client.connect()
    if not await client.is_user_authorized():
        await client.disconnect()
        raise RuntimeError("Authorize this account first using authorize.py")

    async def heartbeat():
        while True:
            await publish(redis, {"event_type": "account.heartbeat",
                                  "account_id": account_id})
            await asyncio.sleep(30)

    tasks = [asyncio.create_task(heartbeat()),
             asyncio.create_task(outbound_loop(client, account_id))]
    try:
        await client.run_until_disconnected()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await client.disconnect()
        await redis.aclose()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--account-id", type=int, required=True)
    args = parser.parse_args()
    with account_session_lease(args.account_id):
        asyncio.run(main(args.account_id))
