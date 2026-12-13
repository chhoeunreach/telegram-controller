import React from 'react';
import type { Conversation } from './Inbox';
import {
  CABLES_RED_SVG,
  FAN_AVATAR_SVG,
  YA_AVATAR_SVG,
  STORE_071_SVG,
  getChatAvatarDetails,
} from './chatAvatars';

interface StoryContact {
  id: string | number;
  name: string;
  avatarText?: string;
  avatarBg?: string;
  hasStory?: boolean;
  avatarImg?: string;
}

const DEFAULT_STORIES: StoryContact[] = [
  { id: 's1', name: 'លីង', avatarImg: CABLES_RED_SVG, hasStory: true },
  { id: 's2', name: 'Fan', avatarImg: FAN_AVATAR_SVG, hasStory: true },
  { id: 's3', name: 'Ya', avatarImg: YA_AVATAR_SVG, hasStory: true },
  { id: 's4', name: 'ហាង071...', avatarImg: STORE_071_SVG, hasStory: true },
];

export interface ContactItem {
  id: number;
  name: string;
  username?: string | null;
  phone?: string | null;
  peer_id?: string;
  telegram_account_id?: number;
}

interface StoriesRowProps {
  chats: Conversation[];
  contacts?: ContactItem[];
  onSelectChat: (chat: Conversation) => void;
  onSelectContact?: (contact: ContactItem) => void;
}

export const StoriesRow: React.FC<StoriesRowProps> = ({
  chats,
  contacts = [],
  onSelectChat,
  onSelectContact,
}) => {
  // Combine authentic story favorites with real contacts and active chats
  const items: StoryContact[] = [
    ...DEFAULT_STORIES,
    ...contacts.slice(0, 10).map(c => {
      const details = getChatAvatarDetails(c.name, c.peer_id || String(c.id));
      const shortName = c.name.length > 9 ? c.name.slice(0, 7) + '...' : c.name;
      return {
        id: `contact_${c.id}`,
        name: shortName,
        avatarText: details.text,
        avatarBg: details.bg,
        avatarImg: details.image,
        hasStory: true,
      };
    }),
    ...chats.slice(0, 5).map(chat => {
      const details = getChatAvatarDetails(chat.title, chat.peer_id);
      const title = chat.title || chat.peer_id || 'Chat';
      const shortName = title.length > 8 ? title.slice(0, 6) + '...' : title;
      return {
        id: chat.id,
        name: shortName,
        avatarText: details.text,
        avatarBg: details.bg,
        avatarImg: chat.photo_url || details.image,
        hasStory: true,
      };
    }),
  ];

  // De-duplicate by name to ensure clean aesthetic
  const seen = new Set<string>();
  const uniqueItems = items.filter(item => {
    if (seen.has(item.name)) return false;
    seen.add(item.name);
    return true;
  });

  return (
    <div className="tg-stories-container">
      <div className="tg-stories-scroll">
        {uniqueItems.map(item => (
          <button
            key={item.id}
            type="button"
            className="tg-story-item"
            onClick={() => {
              const matched = chats.find(c => c.id === item.id);
              if (matched) {
                onSelectChat(matched);
              } else if (typeof item.id === 'string' && item.id.startsWith('contact_')) {
                const cId = Number(item.id.replace('contact_', ''));
                const cMatch = contacts.find(c => c.id === cId);
                if (cMatch && onSelectContact) onSelectContact(cMatch);
              }
            }}
            title={item.name}
          >
            <div className={`tg-story-avatar-wrap ${item.hasStory ? 'has-story' : ''}`}>
              <div
                className="tg-story-avatar"
                style={{ backgroundColor: item.avatarBg || '#2a9d8f' }}
              >
                {item.avatarImg ? (
                  <img src={item.avatarImg} alt={item.name} className="tg-avatar-img" />
                ) : (
                  <span>{item.avatarText}</span>
                )}
              </div>
            </div>
            <span className="tg-story-name">{item.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
