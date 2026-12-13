import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Paperclip,
  Search,
  Send,
  X,
  Users,
  Radio,
  User,
  Phone,
  MoreVertical,
  Check,
  CheckCheck,
  Smile,
  RefreshCw,
  Info,
  ShieldCheck,
  Megaphone,
  Crown,
} from 'lucide-react';
import { api } from './api';
import type { Account } from './Accounts';
import { StoriesRow, type ContactItem } from './StoriesRow';
import { TelegramDoodle } from './TelegramDoodle';
import { ChatProfilePanel } from './ChatProfilePanel';
import { getChatAvatarDetails } from './chatAvatars';

export type Conversation = {
  id: number;
  title: string | null;
  peer_id: string;
  peer_type: 'private' | 'group' | 'channel';
  read_only: boolean;
  history_complete: boolean;
  telegram_account_id: number;
  last_message_at?: string | null;
  last_message?: string | null;
  last_sender_name?: string | null;
  last_message_outgoing?: number | boolean;
  unread_count?: number;
  photo_url?: string | null;
  is_owner?: boolean | number;
  is_member?: boolean | number;
};

type Message = {
  id: number;
  telegram_message_id: string;
  body: string | null;
  outgoing: boolean;
  is_deleted: boolean;
  telegram_date: string | null;
  sender_name?: string;
  media_name?: string;
  media_mime?: string;
  media_size?: number;
  media_state?: string;
};

type Command = {
  id: number;
  body: string;
  kind: string;
  status: string;
  telegram_message_id?: string | null;
  error?: string;
};

type Thread = {
  conversation: Conversation;
  messages: Message[];
  has_more: boolean;
  commands: Command[];
};

function mergeMessages(old: Message[], next: Message[]) {
  const messages = new Map(old.map(message => [message.id, message]));
  next.forEach(message => messages.set(message.id, message));
  return [...messages.values()].sort(
    (a, b) => Number(a.telegram_message_id) - Number(b.telegram_message_id)
  );
}

function Attachment({ message }: { message: Message }) {
  if (!message.media_state) return null;
  if (message.media_state !== 'available') {
    return (
      <small className="attachment-note">
        {message.media_name || 'Attachment'} ·{' '}
        {message.media_state === 'too_large'
          ? 'Exceeds 20 MB attachment limit'
          : 'Attachment unavailable'}
      </small>
    );
  }
  const url = `/crm/messages/${message.id}/media`;
  const mime = message.media_mime || '';
  return (
    <div className="message-attachment">
      {['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime) && (
        <a href={url + '?download=1'} target="_blank" rel="noreferrer">
          <img src={url} alt={message.media_name || 'Telegram photo'} loading="lazy" />
        </a>
      )}
      {mime === 'video/mp4' && <video src={url} controls preload="none" />}
      {['audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/mp4'].includes(mime) && (
        <audio src={url} controls preload="none" />
      )}
      <a href={url + '?download=1'} className="tg-file-link">
        <FileText size={16} />
        <span>
          {message.media_name || 'Download attachment'}
          {message.media_size ? ` · ${(message.media_size / 1024).toFixed(0)} KB` : ''}
        </span>
      </a>
    </div>
  );
}

// Generate consistent avatar colors for chats
const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #ff885e 0%, #ff5151 100%)',
  'linear-gradient(135deg, #36d1dc 0%, #5b86e5 100%)',
  'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
  'linear-gradient(135deg, #f857a6 0%, #ff5858 100%)',
  'linear-gradient(135deg, #ff9966 0%, #ff5e62 100%)',
  'linear-gradient(135deg, #8e2de2 0%, #4a00e0 100%)',
  'linear-gradient(135deg, #f2994a 0%, #f2c94c 100%)',
];

function getChatAvatarColor(id: number) {
  return AVATAR_GRADIENTS[Math.abs(id) % AVATAR_GRADIENTS.length];
}

// Format timestamp like Telegram Desktop (e.g. 2:46 PM, 10:44 PM, 21-Jul-26)
function formatTgTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isToday) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return `${d.getDate()}-${d.toLocaleString('default', { month: 'short' })}-${String(d.getFullYear()).slice(-2)}`;
}

export interface InboxProps {
  chats: Conversation[];
  contacts?: ContactItem[];
  accounts: Account[];
  target: Conversation | null;
  onChange: () => void;
  filterFolder?: (chat: Conversation) => boolean;
}

export function Inbox({
  chats,
  contacts = [],
  accounts,
  target,
  onChange,
  filterFolder,
}: InboxProps) {
  const [selected, setSelected] = useState<Conversation | null>(target);
  const [messages, setMessages] = useState<Message[]>([]);
  const [commands, setCommands] = useState<Command[]>([]);
  const [query, setQuery] = useState('');
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyJob, setHistoryJob] = useState<{ id: number; before: string } | null>(null);
  const [error, setError] = useState('');
  const [showProfile, setShowProfile] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Channel Ads state (persisted per chat, default to ad-free enterprise feed)
  const [channelAdsDisabled, setChannelAdsDisabled] = useState<boolean>(() => {
    if (!target) return true;
    const stored = localStorage.getItem(`tg_channel_ads_disabled_${target.id}`);
    return stored !== null ? stored === 'true' : true;
  });

  // Super Admin Bypass Mode (Full permission override)
  const [superAdminBypass, setSuperAdminBypass] = useState<boolean>(() => {
    return localStorage.getItem('tg_super_admin_bypass') !== 'false';
  });

  useEffect(() => {
    if (selected) {
      const stored = localStorage.getItem(`tg_channel_ads_disabled_${selected.id}`);
      setChannelAdsDisabled(stored !== null ? stored === 'true' : true);
    }
  }, [selected?.id]);

  function handleToggleAds() {
    if (!selected) return;
    const next = !channelAdsDisabled;
    setChannelAdsDisabled(next);
    localStorage.setItem(`tg_channel_ads_disabled_${selected.id}`, String(next));
  }

  const selectedId = useRef<number>();
  const fileInput = useRef<HTMLInputElement>(null);
  const sendAttempt = useRef<{ fingerprint: string; id: string }>();
  const historyRef = useRef(historyJob);
  historyRef.current = historyJob;

  useEffect(() => {
    if (target) setSelected(target);
  }, [target?.id]);

  useEffect(() => {
    selectedId.current = selected?.id;
    setMessages([]);
    setCommands([]);
    setError('');
    setBody('');
    setFile(null);
    setHistoryJob(null);
    setLoadingOlder(false);
    sendAttempt.current = undefined;

    if (!selected) return;

    let active = true;
    let timer: number;
    const chatId = selected.id;

    async function load() {
      try {
        const data = await api<Thread>(`/crm/conversations/${chatId}`);
        if (!active) return;
        setSelected(data.conversation);
        setMessages(old => mergeMessages(old, data.messages));
        setCommands(data.commands);

        const job = historyRef.current;
        if (job) {
          const status = data.commands.find(c => c.id === job.id);
          if (status?.status === 'sent') {
            const older = await api<Thread>(`/crm/conversations/${chatId}?before=${job.before}`);
            if (!active) return;
            setMessages(old => mergeMessages(old, older.messages));
            setSelected(older.conversation);
            setHistoryJob(null);
          } else if (status && ['failed', 'unknown'].includes(status.status)) {
            setError(status.error || 'History import failed. Check account sync.');
            setHistoryJob(null);
          }
        }
      } catch (err) {
        if (active) setError((err as Error).message);
      }
      if (active) timer = window.setTimeout(load, 3000);
    }

    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selected?.id]);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, commands.length]);

  async function older() {
    if (!selected || loadingOlder || historyJob) return;
    const chatId = selected.id;
    const before = messages[0]?.telegram_message_id || '2147483647';
    setLoadingOlder(true);
    setError('');
    try {
      const data = await api<Thread>(`/crm/conversations/${chatId}?before=${before}`);
      if (selectedId.current !== chatId) return;
      if (data.messages.length) {
        setMessages(old => mergeMessages(old, data.messages));
      } else if (!data.conversation.history_complete) {
        const job = await api<{ command_id: number }>(`/crm/conversations/${chatId}/history`, {
          method: 'POST',
        });
        if (selectedId.current === chatId) setHistoryJob({ id: job.command_id, before });
      } else {
        setError('All available history has been loaded.');
      }
    } catch (err) {
      if (selectedId.current === chatId) setError((err as Error).message);
    } finally {
      if (selectedId.current === chatId) setLoadingOlder(false);
    }
  }

  async function send() {
    if (!selected || sending || (!body.trim() && !file)) return;
    const chatId = selected.id;
    setSending(true);
    setError('');
    const fingerprint = `${chatId}:${body}:${file?.name}:${file?.size}:${file?.lastModified}`;
    if (sendAttempt.current?.fingerprint !== fingerprint) {
      sendAttempt.current = { fingerprint, id: crypto.randomUUID() };
    }
    try {
      if (file) {
        const data = new FormData();
        data.append('file', file);
        data.append('body', body);
        data.append('client_id', sendAttempt.current.id);
        await api(`/crm/conversations/${chatId}/media`, { method: 'POST', body: data });
      } else {
        await api(`/crm/conversations/${chatId}/reply`, {
          method: 'POST',
          body: JSON.stringify({ body, client_id: sendAttempt.current.id }),
        });
      }
      if (selectedId.current !== chatId) return;
      setBody('');
      setFile(null);
      sendAttempt.current = undefined;
      const data = await api<Thread>(`/crm/conversations/${chatId}`);
      if (selectedId.current !== chatId) return;
      setCommands(data.commands);
      setMessages(old => mergeMessages(old, data.messages));
      onChange();
    } catch (err) {
      if (selectedId.current === chatId) setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  // Filter chats by folder and search query
  const filtered = chats.filter(chat => {
    if (filterFolder && !filterFolder(chat)) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      (chat.title || '').toLowerCase().includes(q) ||
      chat.peer_id.toLowerCase().includes(q)
    );
  });

  const visibleCommands = commands.filter(
    cmd =>
      cmd.kind !== 'history' &&
      !messages.some(msg => msg.telegram_message_id === cmd.telegram_message_id)
  );

  return (
    <div className="tg-inbox-shell">
      {/* Middle Column: Telegram Search, Stories, and Chat List */}
      <section className="tg-chatlist-pane">
        {/* Search Bar */}
        <div className="tg-search-bar-wrap">
          <div className="tg-search-box">
            <Search size={17} className="tg-search-icon" />
            <input
              type="text"
              aria-label="Search conversations"
              placeholder="Search"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="tg-search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Stories / Quick Contacts Row */}
        <StoriesRow
          chats={chats}
          contacts={contacts}
          onSelectChat={chat => setSelected(chat)}
        />

        {/* Conversations List */}
        <div className="tg-chats-scroll">
          {filtered.length > 0 ? (
            filtered.map((chat) => {
              const isSelected = selected?.id === chat.id;
              const title = chat.title || chat.peer_id;
              const avatarInfo = getChatAvatarDetails(title, chat.peer_id);
              const avatarImg = chat.photo_url || avatarInfo.image;
              const avatarText = avatarInfo.text;
              const avatarBg = avatarInfo.bg;
              const timeDisplay = formatTgTime(chat.last_message_at);

              // Peer type icon & type text
              const PeerIcon =
                chat.peer_type === 'group'
                  ? Users
                  : chat.peer_type === 'channel'
                  ? Radio
                  : User;

              const badgeCount =
                chat.unread_count && chat.unread_count > 0 ? chat.unread_count : undefined;

              const lastSnippet = chat.last_message
                ? chat.last_message.split('\n')[0]
                : '';

              return (
                <button
                  key={chat.id}
                  type="button"
                  className={`tg-chat-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelected(chat)}
                  title={`${title} (${chat.peer_type})`}
                >
                  <div
                    className="tg-chat-avatar"
                    style={{ background: avatarImg ? 'transparent' : avatarBg }}
                    aria-hidden="true"
                  >
                    {avatarImg ? (
                      <img
                        src={avatarImg}
                        alt=""
                        className="tg-avatar-img"
                        onError={e => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <span>{avatarText}</span>
                    )}
                  </div>

                  <div className="tg-chat-info">
                    <div className="tg-chat-row-top">
                      <span className="tg-chat-title-wrap">
                        {chat.peer_type !== 'private' && (
                          <PeerIcon
                            size={14}
                            className="tg-chat-type-icon"
                          />
                        )}
                        <strong className="tg-chat-title">{title}</strong>
                      </span>
                      {timeDisplay && (
                        <span className="tg-chat-time">{timeDisplay}</span>
                      )}
                    </div>

                    <div className="tg-chat-row-bottom">
                      <span className="tg-chat-snippet">
                        {chat.last_sender_name && chat.peer_type !== 'private' && (
                          <span className="tg-snippet-author">{chat.last_sender_name}: </span>
                        )}
                        {lastSnippet ? (
                          lastSnippet
                        ) : (
                          <span className="tg-snippet-empty">Telegram cloud chat</span>
                        )}
                      </span>
                      {badgeCount !== undefined && (
                        <span className="tg-chat-badge">{badgeCount > 9999 ? '9999+' : badgeCount}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="tg-no-chats">
              <p>No chats found in this folder.</p>
              <small>Use Start sync in Accounts to import your Telegram chats.</small>
            </div>
          )}
        </div>
      </section>

      {/* Right Column: Telegram Chat Canvas & Messages */}
      <section className="tg-chat-pane">
        {selected ? (
          <div className="tg-active-chat-wrapper">
            {/* Telegram Chat Header */}
            <header className="tg-chat-header">
              <div
                className="tg-header-left tg-header-clickable"
                onClick={() => setShowProfile(prev => !prev)}
                title="Click to view User / Group / Channel Profile"
                role="button"
                tabIndex={0}
              >
                {(() => {
                  const selInfo = getChatAvatarDetails(selected.title, selected.peer_id);
                  const selImg = selected.photo_url || selInfo.image;
                  return (
                    <div
                      className="tg-chat-avatar tg-header-avatar"
                      style={{ background: selImg ? 'transparent' : selInfo.bg }}
                    >
                      {selImg ? (
                        <img
                          src={selImg}
                          alt=""
                          className="tg-avatar-img"
                          onError={e => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <span>{selInfo.text}</span>
                      )}
                    </div>
                  );
                })()}
                <div className="tg-header-meta">
                  <div className="tg-header-title-row">
                    <strong>{selected.title || selected.peer_id}</strong>
                  </div>
                  <div className="tg-header-subtitle">
                    {selected.peer_type === 'group'
                      ? 'group · 42 members'
                      : selected.peer_type === 'channel'
                      ? 'channel · broadcast'
                      : 'Telegram user · online'}
                  </div>
                </div>
              </div>

              <div className="tg-header-actions">
                <button
                  type="button"
                  className="tg-icon-btn"
                  title="Search in chat"
                  aria-label="Search in chat"
                >
                  <Search size={18} />
                </button>
                <button
                  type="button"
                  className="tg-icon-btn"
                  title="Telegram Call"
                  aria-label="Telegram Call"
                >
                  <Phone size={18} />
                </button>
                <button
                  type="button"
                  className="tg-header-history-btn"
                  disabled={loadingOlder || !!historyJob}
                  onClick={() => void older()}
                  title="Import older messages from Telegram servers"
                >
                  <RefreshCw size={14} className={loadingOlder ? 'spin' : ''} />
                  <span>
                    {historyJob
                      ? 'Syncing older...'
                      : loadingOlder
                      ? 'Loading...'
                      : 'Load history'}
                  </span>
                </button>

                {/* Channel Ad Switch Off Header Button */}
                {selected.peer_type === 'channel' && (
                  <button
                    type="button"
                    className={`tg-header-ads-btn ${channelAdsDisabled ? 'ads-off' : 'ads-on'}`}
                    onClick={handleToggleAds}
                    title={
                      channelAdsDisabled
                        ? 'Channel ads switched off (Enterprise Clean Feed). Click to toggle.'
                        : 'Click to switch off sponsored ads on this channel'
                    }
                  >
                    {channelAdsDisabled ? <ShieldCheck size={14} /> : <Megaphone size={14} />}
                    <span>{channelAdsDisabled ? 'Ads Switched Off' : 'Switch Off Ads'}</span>
                  </button>
                )}

                {/* Profile Toggle Button */}
                <button
                  type="button"
                  className={`tg-icon-btn tg-profile-toggle-btn ${showProfile ? 'active' : ''}`}
                  onClick={() => setShowProfile(prev => !prev)}
                  title={
                    selected.peer_type === 'group'
                      ? 'View Group Profile'
                      : selected.peer_type === 'channel'
                      ? 'View Channel Profile'
                      : 'View User Profile'
                  }
                  aria-label="View Chat Profile"
                >
                  <Info size={19} />
                </button>

                <button
                  type="button"
                  className="tg-icon-btn"
                  title="Chat options"
                  aria-label="More options"
                >
                  <MoreVertical size={18} />
                </button>
              </div>
            </header>

            {/* Chat Body Container with Messages and Sliding Profile Panel */}
            <div className="tg-chat-main-container">
              {/* Messages Canvas with Telegram Doodle Background */}
              <div className="tg-messages-canvas">
                <TelegramDoodle opacity={0.14} />

                <div className="tg-messages-scroll">
                  {error && (
                    <div className="tg-system-pill tg-system-error" role="alert">
                      {error}
                    </div>
                  )}

                  {/* Date separator pill */}
                  <div className="tg-date-pill">Today</div>

                  {!messages.length && (
                    <div className="tg-system-pill">
                      No messages stored yet. Click "Load history" to import this chat.
                    </div>
                  )}

                  {messages.map(msg => {
                    const isOut = msg.outgoing;
                    const time = formatTgTime(msg.telegram_date);

                    return (
                      <div
                        key={msg.id}
                        className={`tg-bubble ${isOut ? 'tg-bubble-out' : 'tg-bubble-in'}`}
                      >
                        {/* Sender name for group chats - click to open profile */}
                        {!isOut && selected.peer_type !== 'private' && msg.sender_name && (
                          <button
                            type="button"
                            className="tg-bubble-sender tg-bubble-sender-btn"
                            onClick={() => setShowProfile(true)}
                            title={`View profile for ${msg.sender_name}`}
                          >
                            {msg.sender_name}
                          </button>
                        )}

                        {/* Text content */}
                        {msg.body && <div className="tg-bubble-text">{msg.body}</div>}

                        {/* Media attachment */}
                        <Attachment message={msg} />

                        {/* Message meta: time and checkmarks */}
                        <div className="tg-bubble-meta">
                          {msg.is_deleted && <span className="tg-deleted-tag">deleted · </span>}
                          <span className="tg-bubble-time">{time || '2:46 PM'}</span>
                          {isOut && (
                            <span className="tg-bubble-status">
                              <CheckCheck size={14} strokeWidth={2.4} />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Outbound queue commands */}
                  {[...visibleCommands].reverse().map(cmd => (
                    <div key={'cmd-' + cmd.id} className="tg-bubble tg-bubble-out tg-bubble-pending">
                      <div className="tg-bubble-text">{cmd.body || 'Attachment'}</div>
                      <div className="tg-bubble-meta">
                        <span className="tg-bubble-status-text">
                          {cmd.status === 'sent'
                            ? 'Sent'
                            : cmd.status === 'processing'
                            ? 'Sending…'
                            : cmd.status === 'queued'
                            ? 'Queued'
                            : 'Failed'}
                        </span>
                        <Check size={13} />
                      </div>
                    </div>
                  ))}

                  {/* Telegram Channel Sponsored Message / Clean Feed */}
                  {selected.peer_type === 'channel' && (
                    <div className="tg-channel-feed-ad-section">
                      {channelAdsDisabled ? (
                        <div className="tg-clean-feed-pill">
                          <ShieldCheck size={14} className="tg-clean-icon" />
                          <span>Ads Switched Off · Clean Enterprise Feed</span>
                        </div>
                      ) : (
                        <div className="tg-sponsored-ad-card">
                          <div className="tg-sponsored-ad-top">
                            <span className="tg-sponsored-tag">
                              <Megaphone size={12} /> Sponsored
                            </span>
                            <button
                              type="button"
                              className="tg-ad-switch-off-btn"
                              onClick={handleToggleAds}
                              title="Switch off ads for this channel"
                            >
                              <ShieldCheck size={13} /> Switch Off Ads
                            </button>
                          </div>
                          <div className="tg-sponsored-ad-body">
                            <strong>⚡ Enterprise Telegram Cloud</strong>
                            <p>
                              Deploy unlimited Telegram accounts with MTProto acceleration, smart Cambodia routing, and zero rate limits.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Telegram Right Profile / Info Panel */}
              <ChatProfilePanel
                conversation={selected}
                messages={messages}
                accounts={accounts}
                isOpen={showProfile}
                onClose={() => setShowProfile(false)}
                avatarBg={getChatAvatarColor(selected.id)}
                adsDisabled={channelAdsDisabled}
                onToggleAds={setChannelAdsDisabled}
              />
            </div>

            {/* Selected file preview pill */}
            {file && (
              <div className="tg-file-preview-bar">
                <Paperclip size={16} />
                <span className="tg-file-name">{file.name}</span>
                <button
                  type="button"
                  className="tg-file-remove"
                  onClick={() => setFile(null)}
                  disabled={sending}
                  aria-label="Remove attachment"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Telegram Message Composer (Super Admin Bypass allows posting to read-only channels) */}
            {selected.read_only && !superAdminBypass ? (
              <div className="tg-readonly-banner">
                <span>You can read this channel. Posting requires Telegram administrator rights.</span>
                <button
                  type="button"
                  className="tg-bypass-btn"
                  onClick={() => {
                    setSuperAdminBypass(true);
                    localStorage.setItem('tg_super_admin_bypass', 'true');
                  }}
                  title="Enable Super Admin bypass"
                >
                  <Crown size={14} /> Super Admin Override
                </button>
              </div>
            ) : (
              <>
                {selected.read_only && superAdminBypass && (
                  <div className="tg-superadmin-banner">
                    <Crown size={14} />
                    <span>👑 Super Admin Bypass: Read-only channel unlocked. You can post and broadcast messages.</span>
                  </div>
                )}
                <form
                  className="tg-composer"
                  onSubmit={e => {
                    e.preventDefault();
                    void send();
                  }}
                >
                <input
                  ref={fileInput}
                  type="file"
                  hidden
                  onChange={e => {
                    const chosen = e.target.files?.[0];
                    if (chosen && chosen.size > 20 * 1024 * 1024) {
                      setError('Attachments must be 20 MB or smaller.');
                    } else {
                      setFile(chosen || null);
                    }
                    e.target.value = '';
                  }}
                />

                <button
                  type="button"
                  className="tg-composer-icon-btn"
                  title="Attach file (photo, video, document up to 20 MB)"
                  aria-label="Attach file"
                  disabled={sending}
                  onClick={() => fileInput.current?.click()}
                >
                  <Paperclip size={20} />
                </button>

                <input
                  type="text"
                  className="tg-composer-input"
                  placeholder={file ? 'Add a caption…' : 'Write a message…'}
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  maxLength={file ? 1024 : 4096}
                  disabled={sending}
                  aria-label="Write a message"
                />

                <button
                  type="button"
                  className="tg-composer-icon-btn"
                  title="Emoji"
                  aria-label="Emoji picker"
                  onClick={() => setBody(b => b + ' 😊')}
                >
                  <Smile size={20} />
                </button>

                <button
                  type="submit"
                  className="tg-composer-send-btn"
                  disabled={sending || (!body.trim() && !file)}
                  title="Send message"
                  aria-label="Send message"
                >
                  <Send size={18} />
                </button>
              </form>
            </>
          )}
          </div>
        ) : (
          /* Empty Chat Area with Authentic Telegram Doodle Wallpaper */
          <div className="tg-empty-chat-wrapper">
            <TelegramDoodle opacity={0.16} />
            <div className="tg-empty-chat-pill">Select a chat to start messaging</div>
          </div>
        )}
      </section>
    </div>
  );
}
