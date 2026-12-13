import { AccountAvatar, accountName } from './AccountIdentity';
import { WorkerControls } from './WorkerControls';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Phone, Plus, QrCode, Smartphone } from 'lucide-react';
import { api } from './api';

export type Account = { id: number; label: string; phone_e164?: string | null; status: string; last_seen_at: string | null; telegram_name?: string | null; telegram_username?: string | null; telegram_user_id?: string | null; profile_photo_url?: string | null };
type Configuration = { configured: boolean; can_configure: boolean };
type Flow = { account_id: number; state: string; expires_at: number; qr_image?: string; qr_expires_at?: number };

export function Accounts({ accounts, onChange }: { accounts: Account[]; onChange: () => void }) {
  const [method, setMethod] = useState<'phone' | 'qr'>('qr');
  const [qrAttempt, setQrAttempt] = useState(0);
  const [checkingSetup, setCheckingSetup] = useState(false);
  const [canConfigure, setCanConfigure] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [accountId, setAccountId] = useState<number>();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [now, setNow] = useState(Date.now() / 1000);
  const connectPanel = useRef<HTMLElement>(null);
  const accountNameInput = useRef<HTMLInputElement>(null);

  function revealForm() {
    window.requestAnimationFrame(() => {
      connectPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      accountNameInput.current?.focus({ preventScroll: true });
    });
  }

  async function addAccount() {
    if (busy) return;
    if (flow && flow.state !== 'authorized') {
      setBusy(true);
      try { await api(`/crm/api/accounts/${flow.account_id}/login/cancel`, { method: 'POST' }); }
      catch (error) { setError((error as Error).message); return; }
      finally { setBusy(false); }
    }
    setFlow(null); setAccountId(undefined); setLabel(''); setPhone('');
    setCode(''); setPassword(''); setError('');
    setMethod('qr'); setQrAttempt(attempt => attempt + 1);
    revealForm();
  }

  async function removeAccount(account: Account) {
    setRemoving(account.id); setError('');
    try {
      await api(`/crm/api/accounts/${account.id}`, { method: 'DELETE' });
      if (flow?.account_id === account.id) { setFlow(null); setAccountId(undefined); }
      setConfirmRemove(null); onChange();
    } catch (error) { setError((error as Error).message); }
    finally { setRemoving(null); }
  }

  useEffect(() => {
    let active = true;
    api<Configuration>('/crm/api/telegram-login/configuration')
      .then(data => { if (active) { setConfigured(data.configured); setCanConfigure(data.can_configure); setShowSetup(!data.configured && data.can_configure); } })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!flow || ['authorized', 'cancelled'].includes(flow.state)) return;
    const id = window.setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => window.clearInterval(id);
  }, [flow?.account_id, flow?.state]);

  useEffect(() => {
    if (!flow || flow.state !== 'qr') return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const next = await api<Flow>(`/crm/api/accounts/${flow!.account_id}/login/status`, { method: 'POST' });
        if (!active) return;
        setFlow(next);
        if (next.state === 'authorized') void signedIn(next.account_id);
        if (next.state === 'qr') timer = window.setTimeout(poll, 2000);
      } catch (error) {
        if (active) {
          setError((error as Error).message);
          if (Date.now() / 1000 < flow!.expires_at) timer = window.setTimeout(poll, 5000);
        }
      }
    }
    timer = window.setTimeout(poll, 2000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [flow?.account_id, flow?.state]);

  useEffect(() => {
    if (configured === true && method === 'qr') void start('qr');
  }, [configured, method, qrAttempt]);

  async function checkSetup() {
    setCheckingSetup(true); setError('');
    try {
      const data = await api<Configuration>('/crm/api/telegram-login/configuration');
      setConfigured(data.configured); setCanConfigure(data.can_configure);
      if (!data.configured) setError('Telegram API credentials are still missing. Add your API ID and hash to the server configuration first.');
    } catch (error) { setError((error as Error).message); }
    finally { setCheckingSetup(false); }
  }

  async function saveSetup() {
    setCheckingSetup(true); setError('');
    try {
      await api('/crm/api/telegram-login/configuration', {
        method: 'POST', body: JSON.stringify({ api_id: apiId, api_hash: apiHash }),
      });
      setApiHash(''); setApiId('');
      const data = await api<Configuration>('/crm/api/telegram-login/configuration');
      setConfigured(data.configured); setCanConfigure(data.can_configure);
      if (data.configured) { setShowSetup(false); setQrAttempt(attempt => attempt + 1); }
      else setError('Credentials were saved, but the Telegram service has not loaded them yet. Click Check setup to try again.');
    } catch (error) { setError((error as Error).message); }
    finally { setApiHash(''); setCheckingSetup(false); }
  }

  async function switchMethod(next: 'phone' | 'qr') {
    if (busy || method === next) return;
    setBusy(true); setError('');
    try {
      if (flow) await api(`/crm/api/accounts/${flow.account_id}/login/cancel`, { method: 'POST' });
      setFlow(null); setCode(''); setPassword(''); setMethod(next);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function signedIn(id: number) {
    onChange();
    try { await api(`/crm/api/accounts/${id}/worker/start`, { method: 'POST' }); }
    catch (error) { setError('Signed in. Sync could not start: ' + (error as Error).message); }
  }

  async function start(loginMethod = method) {
    setBusy(true); setError('');
    try {
      const next = await api<Flow>('/crm/api/telegram-login', {
        method: 'POST', body: JSON.stringify({ label: label.trim() || undefined, method: loginMethod, phone: loginMethod === 'phone' ? phone : null, account_id: flow?.account_id ?? accountId }),
      });
      setAccountId(next.account_id); setFlow(next); setNow(Date.now() / 1000);
      if (next.state === 'authorized') void signedIn(next.account_id);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function verify() {
    if (!flow) return;
    setBusy(true); setError('');
    const step = flow.state === 'password' ? 'password' : 'code';
    try {
      const next = await api<Flow>(`/crm/api/accounts/${flow.account_id}/login/${step}`, {
        method: 'POST', body: JSON.stringify(step === 'password' ? { password } : { code }),
      });
      setFlow(next);
      if (next.state === 'authorized') void signedIn(next.account_id);
    } catch (error) { setError((error as Error).message); }
    finally { setCode(''); setPassword(''); setBusy(false); }
  }

  async function cancel() {
    if (!flow) return;
    setBusy(true); setError('');
    try {
      await api(`/crm/api/accounts/${flow.account_id}/login/cancel`, { method: 'POST' });
      setFlow(null); setCode(''); setPassword(''); onChange();
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  const expired = !!flow && (flow.state === 'expired' || now >= flow.expires_at);
  const qrStale = flow?.state === 'qr' && now >= (flow.qr_expires_at ?? flow.expires_at);
  const finished = flow?.state === 'authorized';
  const failed = flow?.state === 'failed';
  const connectedAccounts = accounts.filter(account => ['online', 'authorized'].includes(account.status));
  const interruptedAccounts = accounts.filter(account => !['online', 'authorized'].includes(account.status) && account.phone_e164);

  return <div className="accounts-grid">
    <section className="panel">
      <div className="accounts-heading">
        <h2>Connected Telegram accounts</h2>
        <button type="button" className="primary add-account" onClick={() => void addAccount()} disabled={busy} aria-controls="telegram-connect"><Plus size={17}/>Add account</button>
      </div>
      <p className="muted">Sign in to the Telegram accounts you manage.</p>
      {connectedAccounts.map(account => <div className="account" key={account.id}>
        <div className="account-profile"><AccountAvatar account={account}/><div><b>{accountName(account)}</b><small>{account.telegram_username ? '@' + account.telegram_username + ' · ' : ''}{account.phone_e164 || account.label}</small>
          {account.status === 'authorized' && <small>Telegram session saved</small>}
          {['online', 'authorized'].includes(account.status) && <WorkerControls accountId={account.id} onChange={onChange}/>}
        </div></div>
        <div className="account-actions"><span className={'status ' + account.status}>{account.status === 'authorized' ? 'Signed in' : account.status}</span>
          {confirmRemove === account.id ? <div className="remove-account-confirm" role="group" aria-label="Confirm account removal"><p>Remove {accountName(account)} from your accounts? Sync stops if nobody else uses this account. Archived messages stay stored.</p><button className="danger-button" disabled={removing !== null} onClick={() => void removeAccount(account)}>{removing === account.id ? 'Removing…' : 'Confirm remove'}</button><button className="secondary" disabled={removing !== null} onClick={() => setConfirmRemove(null)}>Cancel</button></div> : <button className="secondary remove-account-button" disabled={removing !== null} onClick={() => setConfirmRemove(account.id)}>Remove account</button>}
          {!['online', 'authorized'].includes(account.status) && <button className="secondary" disabled={!!flow || busy} onClick={() => {
            setAccountId(account.id); setLabel(account.label); setPhone(account.phone_e164 || ''); setError('');
            setMethod('qr'); setQrAttempt(attempt => attempt + 1);
            revealForm();
          }}>Sign in</button>}
        </div>
      </div>)}
      {!connectedAccounts.length && <div className="accounts-empty"><Smartphone size={32}/><p>No Telegram accounts connected yet.</p><small>Connect your first account using a phone number or QR code.</small></div>}
      {interruptedAccounts.length > 0 && <details className="unfinished-signins"><summary>Accounts needing sign-in ({interruptedAccounts.length})</summary>{interruptedAccounts.map(account => <div className="account" key={account.id}><div><b>{account.label}</b><small>{account.phone_e164} · Not connected</small></div><button className="secondary" disabled={!!flow || busy} onClick={() => { setAccountId(account.id); setLabel(account.label); setPhone(account.phone_e164 || ''); setError(''); setMethod('qr'); setQrAttempt(attempt => attempt + 1); revealForm(); }}>Resume sign-in</button></div>)}</details>}
    </section>
    <section className="panel telegram-connect" id="telegram-connect" ref={connectPanel}>
      <h2>{finished ? 'Account signed in' : accountId ? 'Sign in to Telegram' : 'Add Telegram account'}</h2>
      {configured === false && !canConfigure && <div className="setup-note" role="status"><b>Telegram setup required</b><p>Your workspace administrator needs to configure Telegram before you can connect an account.</p><button className="secondary" disabled={checkingSetup} onClick={checkSetup}>{checkingSetup ? 'Checking…' : 'Check setup'}</button></div>}
      {canConfigure && !flow && <>
        <button className="secondary" onClick={() => setShowSetup(value => !value)} aria-expanded={showSetup} aria-controls="telegram-api-setup">{showSetup ? 'Hide setup' : 'Telegram API settings'}</button>
        {showSetup && <div className="setup-note telegram-api-setup" id="telegram-api-setup">
          <h3>Set up Telegram once</h3>
          <ol className="telegram-setup-steps"><li>Open <a href="https://my.telegram.org/apps" target="_blank" rel="noreferrer">my.telegram.org/apps</a> and sign in with your Telegram phone number.</li><li>Choose <b>API development tools</b>. Create an application with a title and a short name; choose Desktop as the platform.</li><li>Copy the <b>App api_id</b> and <b>App api_hash</b> into the fields below.</li></ol>
          <form className="telegram-form" onSubmit={event => { event.preventDefault(); void saveSetup(); }} autoComplete="off">
            <label htmlFor="telegram-api-id">API ID</label><input id="telegram-api-id" inputMode="numeric" value={apiId} onChange={event => setApiId(event.target.value.replace(/\D/g, ''))} pattern="[0-9]+" maxLength={10} placeholder="App api_id" required disabled={checkingSetup}/>
            <label htmlFor="telegram-api-hash">API hash</label><input id="telegram-api-hash" type="password" value={apiHash} onChange={event => setApiHash(event.target.value.trim())} pattern="[a-fA-F0-9]{32}" minLength={32} maxLength={32} placeholder="App api_hash" autoComplete="off" required disabled={checkingSetup}/>
            <p className="muted">Saved on this server. Your API hash is never displayed after saving.</p>
            <button className="primary" disabled={checkingSetup}>{checkingSetup ? 'Saving and checking…' : 'Save and show QR code'}</button>
          </form>
        </div>}
      </>}
      {error && <div className="error" role="alert">{error}</div>}
      {finished ? <div className="login-success"><CheckCircle2 size={42}/><h3>You're signed in</h3><p>Your Telegram session is saved securely on the server.</p><button className="primary" onClick={() => void addAccount()}>Add another account</button></div> : <>
        {(!flow || flow.state === 'qr') && <>
          <div className="login-methods" aria-label="Telegram sign-in method">
            <button className={method === 'phone' ? 'selected' : ''} disabled={busy} onClick={() => void switchMethod('phone')} aria-pressed={method === 'phone'}><Phone size={17}/>Phone number</button>
            <button className={method === 'qr' ? 'selected' : ''} disabled={busy} onClick={() => void switchMethod('qr')} aria-pressed={method === 'qr'}><QrCode size={17}/>QR code</button>
          </div>
          {!flow && method === 'qr' && <div className="telegram-qr-start" aria-live="polite">
            <div className="qr-placeholder"><QrCode size={48}/><span>{busy ? 'Generating your QR code…' : configured === false ? 'QR sign-in is waiting for server setup' : configured === null ? 'Checking Telegram connection…' : 'QR sign-in is ready'}</span></div>
            <h3>Log in to Telegram by QR Code</h3>
            <ol className="telegram-qr-steps"><li>Open Telegram on your phone.</li><li>Go to <b>Settings → Devices → Link Desktop Device</b>.</li><li>Point your phone at this screen to confirm login.</li></ol>
            {configured === true && !busy && <button className="primary" onClick={() => void start('qr')}>Retry QR sign-in</button>}
            <button className="telegram-phone-link" disabled={busy} onClick={() => void switchMethod('phone')}>Log in by phone number</button>
          </div>}
          {!flow && method === 'phone' && <form className="telegram-form" onSubmit={event => { event.preventDefault(); void start('phone'); }}>
            <label htmlFor="account-label">Account name (optional)</label><input id="account-label" ref={accountNameInput} value={label} onChange={e => setLabel(e.target.value)} placeholder="Sales team" maxLength={100} disabled={busy}/>
            <label htmlFor="telegram-phone">Phone number</label><input id="telegram-phone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/[\s()-]/g, ''))} placeholder="+85512345678" pattern="\+[1-9][0-9]{6,14}" required disabled={busy}/><p className="muted">Include your country code. Telegram chooses whether to send the code in Telegram or by SMS.</p>
            <button className="primary" disabled={busy || configured !== true}>{busy ? 'Connecting…' : 'Send login code'}</button>
          </form>}
        </>}
        {flow && <div aria-live="polite">
          {expired || failed ? <div><h3>{expired ? 'Login expired' : 'Login could not complete'}</h3><p>Start a fresh attempt to continue.</p><button className="primary" disabled={busy} onClick={() => void start()}>{method === 'qr' ? 'Generate a new QR code' : 'Send a new code'}</button></div> : flow.state === 'qr' ? <div className="qr-login">{qrStale ? <div className="qr-placeholder"><QrCode size={48}/><span>Refreshing QR code…</span></div> : <img src={flow.qr_image} alt="Scan this QR code with Telegram to sign in"/>}<h3>Log in to Telegram by QR Code</h3><ol className="telegram-qr-steps"><li>Open Telegram on your phone.</li><li>Go to <b>Settings → Devices → Link Desktop Device</b>.</li><li>Point your phone at this screen to confirm login.</li></ol><small>Waiting for approval · QR codes refresh automatically</small></div> : <form className="telegram-form" onSubmit={event => { event.preventDefault(); void verify(); }}>
            {flow.state === 'password' ? <><h3>Two-step verification</h3><label htmlFor="telegram-password">Telegram password</label><input id="telegram-password" type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} required maxLength={256} autoFocus disabled={busy}/></> : <><h3>Check Telegram for your code</h3><label htmlFor="telegram-code">Login code</label><input id="telegram-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} pattern="[0-9]{4,8}" minLength={4} maxLength={8} required autoFocus disabled={busy}/></>}
            <button className="primary" disabled={busy}>{busy ? 'Verifying…' : 'Continue'}</button>
          </form>}
          <button className="secondary cancel-login" disabled={busy} onClick={cancel}>Cancel sign-in</button>
        </div>}
        <p className="login-footer">Powered by Telethon · Telegram login codes and passwords are used only to authorize this session.</p>
      </>}
    </section>
  </div>;
}
