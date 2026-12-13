import os, json
from contextlib import contextmanager
from pathlib import Path
from dotenv import load_dotenv
import redis.asyncio as redis
import mysql.connector
from file_lock import acquire_file_lock
load_dotenv()
API_ID=int(os.environ['TELEGRAM_API_ID'])
API_HASH=os.environ['TELEGRAM_API_HASH']
SESSION_DIR=Path(os.getenv('SESSION_DIR','./private_sessions')).resolve()
SESSION_DIR.mkdir(mode=0o700,parents=True,exist_ok=True)
try: SESSION_DIR.chmod(0o700)
except OSError: pass

def session_path(account_id): return str(SESSION_DIR / f'account_{int(account_id)}')
@contextmanager
def account_session_lease(account_id):
 with open(SESSION_DIR / f'account_{int(account_id)}.lock', 'a+') as lease:
  try: acquire_file_lock(lease)
  except BlockingIOError: raise RuntimeError('This account session is already in use by a login flow or worker.') from None
  yield
def redis_client(): return redis.from_url(os.getenv('REDIS_URL','redis://localhost:6379/0'),decode_responses=True)
def mysql_connection():
 return mysql.connector.connect(host=os.getenv('MYSQL_HOST','127.0.0.1'),port=int(os.getenv('MYSQL_PORT','3306')),user=os.environ['MYSQL_USER'],password=os.environ['MYSQL_PASSWORD'],database=os.environ['MYSQL_DATABASE'])
async def publish(r,payload):
 await r.xadd('crm:telegram:events',{'payload':json.dumps(payload,ensure_ascii=False,default=str)})
