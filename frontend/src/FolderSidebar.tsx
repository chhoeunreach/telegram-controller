import React from 'react';
import {
  MessageSquare,
  User,
  Users,
  Radio,
  Mail,
  Building2,
  SlidersHorizontal,
  Menu,
} from 'lucide-react';
import type { Conversation } from './Inbox';
import type { Account } from './Accounts';
import { accountName } from './AccountIdentity';

export type FolderItem = {
  id: string;
  name: string;
  icon: typeof MessageSquare;
  badge?: number | string;
  filter: (chat: {
    title?: string | null;
    peer_type: string;
    peer_id: string;
    unread_count?: number;
    is_owner?: boolean | number;
  }) => boolean;
};

export const DEFAULT_FOLDERS: FolderItem[] = [
  {
    id: 'all',
    name: 'All chats',
    icon: MessageSquare,
    filter: () => true,
  },
  {
    id: 'group-owner',
    name: 'Group Owner',
    icon: Users,
    filter: chat => chat.peer_type === 'group' || Boolean(chat.is_owner),
  },
  {
    id: 'channel-owner',
    name: 'Channel Owner',
    icon: Radio,
    filter: chat => chat.peer_type === 'channel',
  },
  {
    id: 'department',
    name: 'Department',
    icon: Building2,
    filter: () => true,
  },
  {
    id: 'personal',
    name: 'Personal',
    icon: User,
    filter: chat => chat.peer_type === 'private',
  },
  {
    id: 'unread',
    name: 'Unread',
    icon: Mail,
    filter: chat => (chat.unread_count || 0) > 0,
  },
];

interface FolderSidebarProps {
  activeFolderId: string;
  onSelectFolder: (folderId: string) => void;
  onOpenDrawer: () => void;
  onOpenEditFolders?: () => void;
  chats?: Conversation[];
  accounts?: Account[];
  activeAccount?: Account;
  unreadCount?: number;
}

export const FolderSidebar: React.FC<FolderSidebarProps> = ({
  activeFolderId,
  onSelectFolder,
  onOpenDrawer,
  onOpenEditFolders,
  chats,
  activeAccount,
  unreadCount,
}) => {
  // Dynamically compute unread badge count for each folder
  const getBadge = (folder: FolderItem): number | undefined => {
    if (!chats || chats.length === 0) {
      return folder.id === 'all' && unreadCount ? unreadCount : undefined;
    }
    const matching = chats.filter(folder.filter);
    const total = matching.reduce((sum, c) => sum + (c.unread_count || 0), 0);
    return total > 0 ? total : undefined;
  };

  return (
    <aside className="tg-folder-sidebar" aria-label="Folders sidebar">
      <div className="tg-sidebar-top">
        <button
          type="button"
          className="tg-hamburger-btn"
          onClick={onOpenDrawer}
          title="Open Telegram Menu"
          aria-label="Open Telegram Menu"
        >
          <Menu size={22} />
        </button>

        {activeAccount && (
          <button
            type="button"
            className="tg-sidebar-account-btn"
            onClick={onOpenDrawer}
            title={`Active Account: ${accountName(activeAccount)} · Click to switch`}
            aria-label="Switch or View Account"
          >
            <div className="tg-sidebar-account-avatar">
              {activeAccount.profile_photo_url ? (
                <img src={activeAccount.profile_photo_url} alt="" />
              ) : (
                <span>{accountName(activeAccount).slice(0, 2).toUpperCase()}</span>
              )}
              {activeAccount.status === 'online' && <span className="tg-online-indicator" />}
            </div>
          </button>
        )}
      </div>

      <div className="tg-folders-list">
        {DEFAULT_FOLDERS.map(folder => {
          const Icon = folder.icon;
          const isActive = activeFolderId === folder.id;
          const badge = getBadge(folder);

          return (
            <button
              key={folder.id}
              type="button"
              className={`tg-folder-tab ${isActive ? 'active' : ''}`}
              onClick={() => onSelectFolder(folder.id)}
              title={folder.name}
              aria-label={folder.name}
            >
              <div className="tg-folder-icon-wrap">
                <Icon size={20} strokeWidth={2.1} />
                {badge !== undefined && (
                  <span className="tg-folder-badge">
                    {badge > 9999 ? '9999+' : badge}
                  </span>
                )}
              </div>
              <span className="tg-folder-label">{folder.name}</span>
            </button>
          );
        })}
      </div>

      <div className="tg-folder-bottom">
        <button
          type="button"
          className="tg-folder-tab tg-folder-edit"
          onClick={onOpenEditFolders}
          title="Edit Folders"
          aria-label="Edit Folders"
        >
          <div className="tg-folder-icon-wrap">
            <SlidersHorizontal size={20} strokeWidth={2.1} />
          </div>
          <span className="tg-folder-label">Edit</span>
        </button>
      </div>
    </aside>
  );
};

