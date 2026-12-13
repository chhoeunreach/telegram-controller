import { useEffect, useState } from 'react';
import { api } from './api';

type Worker = { state: string; syncing?: boolean; dialogs_synced?: number; error?: string | null; last_sync?: number | null };

export function WorkerControls({ accountId, onChange }: { accountId: number; onChange: () => void }) {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api<Worker>(`/crm/api/accounts/${accountId}/worker/status`, { method: 'POST' });
        if (active) setWorker(data);
      } catch (error) { if (active) setError((error as Error).message); }
    }
    void load();
    const timer = window.setInterval(load, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [accountId]);
  async function action(action: string) {
    setBusy(true); setError('');
    try {
      setWorker(await api<Worker>(`/crm/api/accounts/${accountId}/worker/${action}`, { method: 'POST' }));
      onChange();
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  const running = worker?.state === 'running' || worker?.state === 'starting' || worker?.state === 'reconnecting';
  return <div className="worker-controls">
    <small>{worker ? worker.syncing ? `Importing chats… ${worker.dialogs_synced ?? 0} synced` : `Sync: ${worker.state}` : 'Checking sync…'}</small>
    <div className="worker-buttons">
      <button className="secondary" disabled={busy || !worker} onClick={() => void action(running ? 'stop' : 'start')}>{running ? 'Pause sync' : 'Start sync'}</button>
      {running && <button className="secondary" disabled={busy || worker?.syncing} onClick={() => void action('sync')}>Sync chats & contacts</button>}
    </div>
    {(error || worker?.error) && <small className="worker-error" role="alert">{error || worker?.error}</small>}
  </div>;
}
