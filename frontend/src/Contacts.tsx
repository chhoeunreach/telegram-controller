import { AccountPicker, accountName } from './AccountIdentity';
import { useEffect, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { api } from './api';
import type { Account } from './Accounts';
import type { Conversation } from './Inbox';

type Contact = { id: number; name: string; username: string | null; phone: string | null; telegram_account_id: number };
export function Contacts({ accounts, onOpen }: { accounts: Account[]; onOpen: (chat: Conversation) => void }) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [query, setQuery] = useState('');
  const [account, setAccount] = useState('all');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, page: String(page) });
        if (account !== 'all') params.set('account_id', account);
        const data = await api<{ data: Contact[]; last_page: number }>('/crm/api/contacts?' + params);
        if (active) { setContacts(data.data); setLastPage(data.last_page); setError(''); }
      } catch (error) { if (active) setError((error as Error).message); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, page, account, refresh]);
  async function open(contact: Contact) {
    setBusy(contact.id); setError('');
    try { const data = await api<{ conversation: Conversation }>(`/crm/api/contacts/${contact.id}/open`, { method: 'POST' }); onOpen(data.conversation); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(null); }
  }
  return <section className="panel contacts-panel">
    <div className="accounts-heading"><h2>Telegram contacts</h2><button className="secondary" onClick={() => setRefresh(value => value + 1)}>Refresh contacts</button></div>
    <p className="muted">Contacts from your assigned accounts. Use Sync chats & contacts in Accounts to import updates from Telegram.</p>
    {error && <div className="error" role="alert">{error}</div>}
    <div className="contacts-filters"><div className="search"><Search size={17}/><input aria-label="Search contacts" placeholder="Search name or username" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}/></div><AccountPicker accounts={accounts} value={account} onChange={value => { setAccount(value); setPage(1); }} label="Contact account"/></div>
    {contacts.map(contact => <div className="account" key={contact.id}><div><b>{contact.name}</b><small>{contact.username ? '@' + contact.username : contact.phone || 'Telegram contact'} · {(() => { const owner = accounts.find(account => account.id === contact.telegram_account_id); return owner ? accountName(owner) : ''; })()}</small></div><button className="secondary" disabled={busy !== null} onClick={() => void open(contact)}><MessageCircle size={15}/>{busy === contact.id ? 'Opening…' : 'Message'}</button></div>)}
    {!contacts.length && <p className="empty">No contacts found. Sign in and start account sync first.</p>}
    <div className="contacts-pagination"><button className="secondary" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page} of {lastPage}</span><button className="secondary" disabled={page >= lastPage} onClick={() => setPage(value => value + 1)}>Next</button></div>
  </section>;
}
