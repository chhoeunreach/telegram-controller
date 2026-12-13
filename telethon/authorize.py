import argparse, asyncio
from telethon import TelegramClient
from common import API_ID,API_HASH,session_path,account_session_lease
async def main(account_id):
 client=TelegramClient(session_path(account_id),API_ID,API_HASH)
 # Alternate interactive terminal flow; the dashboard uses the private login service.
 await client.start()
 me=await client.get_me()
 print('Authorized Telegram user ID:',me.id)
 await client.disconnect()
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--account-id',type=int,required=True)
 account_id=p.parse_args().account_id
 with account_session_lease(account_id):
  asyncio.run(main(account_id))
