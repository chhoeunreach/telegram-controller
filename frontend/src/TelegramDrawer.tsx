import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  User,
  Users,
  Radio,
  ContactRound,
  Building2,
  Phone,
  Bookmark,
  Settings,
  Moon,
  Plus,
  Check,
  Smile,
  LogOut,
  Crown,
  ShieldCheck,
} from 'lucide-react';
import type { Account } from './Accounts';
import { accountName } from './AccountIdentity';

interface TelegramDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  activeAccountId: string;
  onSelectAccount: (accountId: string) => void;
  onAddAccount: () => void;
  onOpenProfile: () => void;
  onOpenContacts: () => void;
  onOpenDepartments?: () => void;
  onOpenSettings: () => void;
  onOpenNewGroup: () => void;
  onOpenNewChannel: () => void;
  onOpenSavedMessages: () => void;
  nightMode: boolean;
  onToggleNightMode: () => void;
}

export const TelegramDrawer: React.FC<TelegramDrawerProps> = ({
  isOpen,
  onClose,
  accounts,
  activeAccountId,
  onSelectAccount,
  onAddAccount,
  onOpenProfile,
  onOpenContacts,
  onOpenDepartments,
  onOpenSettings,
  onOpenNewGroup,
  onOpenNewChannel,
  onOpenSavedMessages,
  nightMode,
  onToggleNightMode,
}) => {
  const [accountsExpanded, setAccountsExpanded] = useState(true);

  if (!isOpen) return null;

  // Active account or fallback (prioritize online/authorized accounts with photos)
  const activeAccount =
    accounts.find(a => String(a.id) === activeAccountId) ||
    accounts.find(a => a.status === 'online' || a.status === 'authorized') ||
    accounts[0];
  const displayName = activeAccount ? accountName(activeAccount) : 'Chhoeu Reach';
  const displayAvatar = displayName.slice(0, 2).toUpperCase();

  // Show only real configured accounts in the switcher
  const validAccounts = accounts.filter(
    a => a.status === 'online' || a.status === 'authorized' || a.phone_e164
  );
  const displayAccounts = validAccounts.length > 0 ? validAccounts : accounts;

  return (
    <>
      <div className="tg-drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="tg-drawer" role="dialog" aria-modal="true" aria-label="Telegram Menu">
        {/* Drawer Header with Active User Profile */}
        <div className="tg-drawer-header">
          <div className="tg-drawer-user-info">
            <div className="tg-drawer-avatar">
              {activeAccount?.profile_photo_url ? (
                <img src={activeAccount.profile_photo_url} alt={displayName} />
              ) : (
                <span className="tg-avatar-initials">{displayAvatar}</span>
              )}
            </div>
            <div className="tg-drawer-names">
              <span className="tg-drawer-name">{displayName}</span>
              <button
                type="button"
                className="tg-drawer-status-btn"
                onClick={onOpenProfile}
                title="Set Emoji Status"
              >
                <Smile size={13} className="tg-status-icon" />
                <span>Set Emoji Status</span>
              </button>
            </div>
            <button
              type="button"
              className="tg-drawer-chevron-btn"
              onClick={() => setAccountsExpanded(prev => !prev)}
              aria-label={accountsExpanded ? 'Collapse accounts' : 'Expand accounts'}
            >
              {accountsExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </div>

          {/* Accounts List Dropdown */}
          {accountsExpanded && (
            <div className="tg-drawer-accounts-list">
              {/* All Accounts (Super Admin Bypass) */}
              <button
                type="button"
                className={`tg-drawer-account-item ${activeAccountId === 'all' ? 'active' : ''}`}
                onClick={() => onSelectAccount('all')}
              >
                <div className="tg-account-mini-avatar tg-superadmin-avatar">
                  👑
                  {activeAccountId === 'all' && (
                    <span className="tg-account-check-dot">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="tg-drawer-account-name">All Accounts</span>
                <span className="tg-superadmin-tag">SUPER ADMIN</span>
              </button>
              {displayAccounts.length > 0 ? (
                displayAccounts.map(acc => {
                  const isSelected =
                    String(acc.id) === activeAccountId ||
                    (activeAccountId === 'all' && acc.id === activeAccount?.id);
                  const name = accountName(acc);
                  const initials = name.slice(0, 2).toUpperCase();
                  const isSupport = name.toLowerCase().includes('support') || acc.id === 2 || acc.id === 4;

                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className={`tg-drawer-account-item ${isSelected ? 'active' : ''}`}
                      onClick={() => onSelectAccount(String(acc.id))}
                    >
                      <div className="tg-account-mini-avatar">
                        {acc.profile_photo_url ? (
                          <img src={acc.profile_photo_url} alt={name} />
                        ) : (
                          initials
                        )}
                        {isSelected && (
                          <span className="tg-account-check-dot">
                            <Check size={11} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <span className="tg-drawer-account-name">{name}</span>
                      {isSupport && <span className="tg-pro-badge">PRO</span>}
                      {acc.status === 'online' && (
                        <span className="tg-drawer-unread-pill">114</span>
                      )}
                    </button>
                  );
                })
              ) : (
                <button
                  type="button"
                  className="tg-drawer-account-item active"
                  onClick={() => onSelectAccount('1')}
                >
                  <div className="tg-account-mini-avatar">CR</div>
                  <span className="tg-drawer-account-name">Chhoeu Reach</span>
                </button>
              )}

              {/* Add Account row */}
              <button
                type="button"
                className="tg-drawer-account-item tg-drawer-add-account"
                onClick={() => {
                  onClose();
                  onAddAccount();
                }}
              >
                <div className="tg-account-mini-avatar add-icon">
                  <Plus size={16} strokeWidth={2.5} />
                </div>
                <span className="tg-drawer-account-name">+ Add Account</span>
              </button>
            </div>
          )}
        </div>

        {/* Menu Items List */}
        <div className="tg-drawer-menu">
          <div className="tg-drawer-divider" />

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
          >
            <User size={19} className="tg-menu-icon" />
            <span>My Profile</span>
          </button>

          <div className="tg-drawer-divider" />

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenNewGroup();
            }}
          >
            <Users size={19} className="tg-menu-icon" />
            <span>New Group</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenNewChannel();
            }}
          >
            <Radio size={19} className="tg-menu-icon" />
            <span>New Channel</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenContacts();
            }}
          >
            <ContactRound size={19} className="tg-menu-icon" />
            <span>Contacts</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              if (onOpenDepartments) onOpenDepartments();
            }}
          >
            <Building2 size={19} className="tg-menu-icon" />
            <span>Departments & DataTable</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              alert('Telegram Calls feature is active through connected accounts.');
            }}
          >
            <Phone size={19} className="tg-menu-icon" />
            <span>Calls</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenSavedMessages();
            }}
          >
            <Bookmark size={19} className="tg-menu-icon" />
            <span>Saved Messages</span>
          </button>

          <button
            type="button"
            className="tg-drawer-menu-item"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            <Settings size={19} className="tg-menu-icon" />
            <span>Settings</span>
          </button>

          {/* Super Admin Bypass Status */}
          <div className="tg-drawer-menu-item tg-drawer-superadmin-item">
            <div className="tg-night-mode-left">
              <Crown size={19} className="tg-menu-icon text-gold" />
              <span>Super Admin Bypass</span>
            </div>
            <span className="tg-superadmin-status-badge">
              <ShieldCheck size={12} /> ACTIVE
            </span>
          </div>

          {/* Night Mode Switch */}
          <div className="tg-drawer-menu-item tg-drawer-night-mode-item">
            <div className="tg-night-mode-left">
              <Moon size={19} className="tg-menu-icon" />
              <span>Night Mode</span>
            </div>
            <label className="tg-switch" aria-label="Toggle Night Mode">
              <input
                type="checkbox"
                checked={nightMode}
                onChange={onToggleNightMode}
              />
              <span className="tg-switch-slider" />
            </label>
          </div>

          <div className="tg-drawer-divider" />

          <form action="/logout" method="POST" style={{ margin: 0, padding: 0 }}>
            <button type="submit" className="tg-drawer-menu-item tg-drawer-logout-btn">
              <LogOut size={19} className="tg-menu-icon" />
              <span>Log Out CRM</span>
            </button>
          </form>
        </div>

        {/* Telegram Desktop Footer Info */}
        <div className="tg-drawer-footer">
          <div className="tg-footer-app-name">Telegram Desktop</div>
          <div className="tg-footer-version">
            Version 7.3.3 x64 · <button type="button" onClick={() => alert('Telegram CRM Enterprise\nVersion 7.3.3 x64\nConnected with Telethon MTProto and Laravel 12.')}>About</button>
          </div>
        </div>
      </div>
    </>
  );
};

