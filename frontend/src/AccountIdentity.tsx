import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Layers } from 'lucide-react';
import type { Account } from './Accounts';

export function accountName(account: Account) {
  return account.telegram_name || account.telegram_username || account.label;
}

export function AccountAvatar({ account }: { account: Account }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [account.profile_photo_url]);
  const initials = accountName(account).trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase();
  return <span className="account-avatar" aria-hidden="true">{account.profile_photo_url && !failed
    ? <img src={account.profile_photo_url} alt="" onError={() => setFailed(true)}/>
    : initials || '?'}</span>;
}

export function AccountPicker({ accounts, value, onChange, label = 'Filter by account' }: { accounts: Account[]; value: string; onChange: (value: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const connected = accounts.filter(account => ['online', 'authorized'].includes(account.status));
  const selected = connected.find(account => String(account.id) === value);
  useEffect(() => {
    if (value !== 'all' && !accounts.some(account => String(account.id) === value && ['online', 'authorized'].includes(account.status))) onChange('all');
  }, [accounts, value]);
  useEffect(() => {
    function outside(event: PointerEvent) { if (!wrapper.current?.contains(event.target as Node)) setOpen(false); }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  useEffect(() => {
    if (open) wrapper.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]')?.focus();
  }, [open]);
  function select(value: string) { onChange(value); setOpen(false); trigger.current?.focus(); }
  return <div className="account-picker" ref={wrapper}>
    <button ref={trigger} type="button" className="account-picker-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(value => !value)} onKeyDown={event => {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true); }
    }}>
      {selected ? <><AccountAvatar account={selected}/><span className="account-picker-name">{accountName(selected)}</span></> : <><span className="account-avatar all-accounts-icon"><Layers size={18}/></span><span className="account-picker-name">All connected accounts</span></>}<ChevronDown size={15}/>
    </button>
    {open && <div role="listbox" aria-label={label} className="account-picker-options" onKeyDown={event => {
      const options = [...(wrapper.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') || [])];
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
      if (event.key === 'Tab') setOpen(false);
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[next]?.focus();
      }
    }}>
      <button type="button" role="option" aria-selected={value === 'all'} onClick={() => select('all')}><span className="account-avatar all-accounts-icon"><Layers size={18}/></span><span>All connected accounts</span></button>
      {connected.map(account => <button type="button" role="option" aria-selected={String(account.id) === value} key={account.id} onClick={() => select(String(account.id))}><AccountAvatar account={account}/><span className="account-option-identity"><b>{accountName(account)}</b><small>{account.telegram_username ? '@' + account.telegram_username : account.phone_e164 || account.label}</small></span></button>)}
    </div>}
  </div>;
}
