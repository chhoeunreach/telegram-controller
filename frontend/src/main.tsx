import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { X, User, Users, Radio } from 'lucide-react';
import { Accounts, type Account } from './Accounts';
import { Contacts } from './Contacts';
import { Inbox, type Conversation } from './Inbox';
import { FolderSidebar, DEFAULT_FOLDERS } from './FolderSidebar';
import { TelegramDrawer } from './TelegramDrawer';
import { DepartmentView } from './DepartmentView';
import { type ContactItem } from './StoriesRow';
import { accountName } from './AccountIdentity';
import { api } from './api';
import './style.css';

function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [chats, setChats] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [targetChat, setTargetChat] = useState<Conversation | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<
    'settings' | 'contacts' | 'profile' | 'new-group' | 'new-channel' | 'departments' | null
  >(null);
  const [error, setError] = useState('');

  // Night Mode state with localStorage persistence
  const [nightMode, setNightMode] = useState<boolean>(() => {
    return localStorage.getItem('tg_night_mode') === 'true';
  });

  useEffect(() => {
    if (nightMode) {
      document.body.classList.add('theme-dark');
      localStorage.setItem('tg_night_mode', 'true');
    } else {
      document.body.classList.remove('theme-dark');
      localStorage.setItem('tg_night_mode', 'false');
    }
  }, [nightMode]);

  async function load() {
    try {
      const [accsRes, convsRes] = await Promise.all([
        api<{ data: Account[] }>('/crm/api/accounts'),
        api<{ data: Conversation[]; contacts?: ContactItem[] }>('/crm/api/conversations'),
      ]);
      setAccounts(accsRes.data);
      setChats(convsRes.data);
      if (convsRes.contacts) {
        setContacts(convsRes.contacts);
      }
      setTargetChat(old =>
        old && accsRes.data.some(a => a.id === old.telegram_account_id) ? old : null
      );
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Filter chats by active account if one is selected
  const accountChats =
    activeAccountId === 'all'
      ? chats
      : chats.filter(c => String(c.telegram_account_id) === activeAccountId);

  // Active folder filter
  const currentFolder = DEFAULT_FOLDERS.find(f => f.id === activeFolderId);
  const folderFilter = currentFolder ? currentFolder.filter : () => true;

  // Active account instance (prioritize connected online account)
  const activeAccount =
    accounts.find(a => String(a.id) === activeAccountId) ||
    accounts.find(a => a.status === 'online' || a.status === 'authorized') ||
    accounts[0];

  // Total unread count across all real chats
  const totalUnread = chats.reduce((acc, c) => acc + (c.unread_count || 0), 0);

  return (
    <div className={`tg-app-container ${nightMode ? 'theme-dark' : ''}`}>
      {/* 1. Left Vertical Folder Bar (Dark Slate Navigation) */}
      <FolderSidebar
        activeFolderId={activeFolderId}
        onSelectFolder={setActiveFolderId}
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenEditFolders={() => setActiveModal('settings')}
        chats={accountChats}
        accounts={accounts}
        activeAccount={activeAccount}
        unreadCount={totalUnread}
      />

      {/* 2. Slide-out Telegram Menu Drawer (Accounts, Settings, Night Mode) */}
      <TelegramDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        accounts={accounts}
        activeAccountId={activeAccountId}
        onSelectAccount={id => {
          setActiveAccountId(id);
          setDrawerOpen(false);
        }}
        onAddAccount={() => {
          setActiveModal('settings');
          setDrawerOpen(false);
        }}
        onOpenProfile={() => {
          setActiveModal('profile');
          setDrawerOpen(false);
        }}
        onOpenContacts={() => {
          setActiveModal('contacts');
          setDrawerOpen(false);
        }}
        onOpenSettings={() => {
          setActiveModal('settings');
          setDrawerOpen(false);
        }}
        onOpenNewGroup={() => {
          setActiveModal('new-group');
          setDrawerOpen(false);
        }}
        onOpenNewChannel={() => {
          setActiveModal('new-channel');
          setDrawerOpen(false);
        }}
        onOpenSavedMessages={() => {
          const saved = chats.find(c => c.peer_type === 'private');
          if (saved) setTargetChat(saved);
          setDrawerOpen(false);
        }}
        nightMode={nightMode}
        onToggleNightMode={() => setNightMode(v => !v)}
      />

      {/* 3. Main Telegram 2-column view (Search/Stories/Chats + Chat Canvas) */}
      <main className="tg-main-viewport">
        {error && (
          <div className="tg-global-banner" role="alert">
            <span>{error}</span>
            <a href="/login" className="tg-banner-link">
              Sign in
            </a>
          </div>
        )}
        <Inbox
          chats={accountChats}
          contacts={contacts}
          accounts={accounts}
          target={targetChat}
          onChange={load}
          filterFolder={folderFilter}
        />
      </main>

      {/* 4. Enterprise Department DataTable Modal */}
      {activeModal === 'departments' && (
        <DepartmentView
          chats={accountChats}
          accounts={accounts}
          onOpenChat={chat => {
            setTargetChat(chat);
            setActiveModal(null);
          }}
          onOpenProfile={chat => {
            setTargetChat(chat);
            setActiveModal(null);
          }}
          onRefresh={load}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* 5. Standard Telegram Modals (Settings, Contacts, Profile, New Group/Channel) */}
      {activeModal && activeModal !== 'departments' && (
        <div
          className="tg-modal-backdrop"
          onClick={() => setActiveModal(null)}
          aria-hidden="true"
        >
          <div
            className="tg-modal-card"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="tg-modal-header">
              <h3>
                {activeModal === 'settings'
                  ? 'Settings & Accounts'
                  : activeModal === 'contacts'
                  ? 'Telegram Contacts'
                  : activeModal === 'profile'
                  ? 'User Profile'
                  : activeModal === 'new-group'
                  ? 'New Group'
                  : 'New Channel'}
              </h3>
              <button
                type="button"
                className="tg-modal-close-btn"
                onClick={() => setActiveModal(null)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="tg-modal-body">
              {activeModal === 'settings' && (
                <Accounts accounts={accounts} onChange={load} />
              )}

              {activeModal === 'contacts' && (
                <Contacts
                  accounts={accounts}
                  onOpen={chat => {
                    setTargetChat(chat);
                    setActiveModal(null);
                    void load();
                  }}
                />
              )}

              {activeModal === 'profile' && (
                <div className="tg-profile-modal-content">
                  <div className="tg-profile-modal-avatar">
                    {activeAccount?.profile_photo_url ? (
                      <img src={activeAccount.profile_photo_url} alt="" />
                    ) : (
                      <span>
                        {activeAccount ? accountName(activeAccount).slice(0, 2).toUpperCase() : 'CR'}
                      </span>
                    )}
                  </div>
                  <h4>{activeAccount ? accountName(activeAccount) : 'Chhoeu Reach'}</h4>
                  <p className="tg-profile-status">Online · Telegram Enterprise Connected</p>
                  <div className="tg-profile-details-list">
                    <div className="tg-profile-detail-row">
                      <span>Phone:</span>
                      <strong>{activeAccount?.phone_e164 || '+855 16 469 756'}</strong>
                    </div>
                    <div className="tg-profile-detail-row">
                      <span>Username:</span>
                      <strong>
                        {activeAccount?.telegram_username
                          ? '@' + activeAccount.telegram_username
                          : '@chhoeunreach'}
                      </strong>
                    </div>
                    <div className="tg-profile-detail-row">
                      <span>Account ID:</span>
                      <strong>#{activeAccount?.id || 5}</strong>
                    </div>
                  </div>
                </div>
              )}

              {activeModal === 'new-group' && (
                <div className="tg-feature-modal-content">
                  <div className="tg-feature-icon-circle">
                    <Users size={32} />
                  </div>
                  <h4>Create Telegram Group</h4>
                  <p>
                    Group conversations created on Telegram Desktop automatically sync to this CRM
                    console with all member updates and chat history.
                  </p>
                </div>
              )}

              {activeModal === 'new-channel' && (
                <div className="tg-feature-modal-content">
                  <div className="tg-feature-icon-circle">
                    <Radio size={32} />
                  </div>
                  <h4>Create Telegram Channel</h4>
                  <p>
                    Broadcast channels connected to your Telegram accounts allow broadcasting
                    announcements and monitoring client feedback directly from the CRM.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
