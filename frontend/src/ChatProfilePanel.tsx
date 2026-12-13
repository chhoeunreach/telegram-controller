import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  Bell,
  BellOff,
  Copy,
  ExternalLink,
  Shield,
  ShieldCheck,
  Megaphone,
  Sparkles,
  User,
  Users,
  Radio,
  FileText,
  Image as ImageIcon,
  Check,
  Search,
} from 'lucide-react';
import type { Conversation } from './Inbox';
import type { Account } from './Accounts';
import { getChatAvatarDetails } from './chatAvatars';

interface Message {
  id: number;
  sender_name?: string;
  media_name?: string;
  media_mime?: string;
  media_state?: string;
}

interface ChatProfilePanelProps {
  conversation: Conversation;
  messages: Message[];
  accounts: Account[];
  isOpen: boolean;
  onClose: () => void;
  avatarBg: string;
  adsDisabled?: boolean;
  onToggleAds?: (disabled: boolean) => void;
}

export const ChatProfilePanel: React.FC<ChatProfilePanelProps> = ({
  conversation,
  messages,
  accounts,
  isOpen,
  onClose,
  avatarBg,
  adsDisabled,
  onToggleAds,
}) => {
  const [notifications, setNotifications] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');

  // Channel Switch Off Ads state (persisted per conversation)
  const [switchOffAds, setSwitchOffAds] = useState<boolean>(() => {
    if (typeof adsDisabled === 'boolean') return adsDisabled;
    const key = `tg_channel_ads_disabled_${conversation.id}`;
    const stored = localStorage.getItem(key);
    return stored !== null ? stored === 'true' : true; // Default to true (Ad-free enterprise channel)
  });

  useEffect(() => {
    if (typeof adsDisabled === 'boolean') {
      setSwitchOffAds(adsDisabled);
    } else {
      const key = `tg_channel_ads_disabled_${conversation.id}`;
      const stored = localStorage.getItem(key);
      setSwitchOffAds(stored !== null ? stored === 'true' : true);
    }
  }, [conversation.id, adsDisabled]);

  function handleToggleAds() {
    const nextVal = !switchOffAds;
    setSwitchOffAds(nextVal);
    localStorage.setItem(`tg_channel_ads_disabled_${conversation.id}`, String(nextVal));
    if (onToggleAds) onToggleAds(nextVal);
  }

  if (!isOpen) return null;

  const isGroup = conversation.peer_type === 'group';
  const isChannel = conversation.peer_type === 'channel';
  const isUser = conversation.peer_type === 'private';

  const title = conversation.title || conversation.peer_id || 'Telegram Chat';
  const initials = title.slice(0, 2).toUpperCase();

  // Associated account
  const ownerAccount = accounts.find(a => a.id === conversation.telegram_account_id);

  // Extract unique senders from messages as group members
  const extractedSenders = Array.from(
    new Set(messages.map(m => m.sender_name).filter(Boolean) as string[])
  );

  // Group members list
  const groupMembers = [
    ...(ownerAccount ? [{ name: ownerAccount.telegram_name || ownerAccount.label, role: 'owner', online: true }] : []),
    ...(extractedSenders.length > 0
      ? extractedSenders.map((name, i) => ({
          name,
          role: i === 0 ? 'admin' : 'member',
          online: i % 2 === 0,
        }))
      : [
          { name: 'Administration KNEAYERNG', role: 'admin', online: true },
          { name: 'elixza', role: 'admin', online: true },
          { name: 'Piseth', role: 'member', online: false },
          { name: 'Krauser', role: 'member', online: true },
          { name: 'ចាន់', role: 'member', online: false },
          { name: 'Sour', role: 'member', online: false },
        ]),
  ];

  const filteredMembers = groupMembers.filter(m =>
    m.name.toLowerCase().includes(memberQuery.toLowerCase())
  );

  // Extract media items
  const mediaMessages = messages.filter(
    m => m.media_mime?.startsWith('image/') || m.media_mime?.startsWith('video/')
  );
  const fileMessages = messages.filter(
    m => m.media_name && !m.media_mime?.startsWith('image/') && !m.media_mime?.startsWith('video/')
  );

  function copyInvite() {
    navigator.clipboard?.writeText(`https://t.me/joinchat/${conversation.peer_id}`);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  return (
    <aside className="tg-chat-profile-panel" aria-label="Chat Profile Info">
      {/* Panel Top Header */}
      <div className="tg-profile-panel-header">
        <button
          type="button"
          className="tg-icon-btn tg-profile-close-btn"
          onClick={onClose}
          title="Close Profile Info"
          aria-label="Close Profile Info"
        >
          <X size={20} />
        </button>
        <h3 className="tg-profile-panel-title">
          {isUser ? 'User Info' : isGroup ? 'Group Info' : 'Channel Info'}
        </h3>
      </div>

      <div className="tg-profile-panel-scroll">
        {/* Main Profile Identity Card */}
        {(() => {
          const avatarInfo = getChatAvatarDetails(title, conversation.peer_id);
          const heroImg = conversation.photo_url || avatarInfo.image;
          const heroText = avatarInfo.text;
          const heroBg = avatarInfo.bg;
          return (
            <div className="tg-profile-hero">
              <div
                className="tg-profile-large-avatar"
                style={{ background: heroImg ? 'transparent' : heroBg }}
              >
                {heroImg ? (
                  <img src={heroImg} alt="" className="tg-avatar-img" />
                ) : (
                  <span>{heroText}</span>
                )}
              </div>
              <h2 className="tg-profile-name">{title}</h2>
              <div className="tg-profile-status-line">
                {isUser && (
                  <span className="tg-status-online-dot">
                    <span className="dot" /> online
                  </span>
                )}
                {isGroup && (
                  <span className="tg-status-count">
                    <Users size={14} /> {groupMembers.length} members · 3 online
                  </span>
                )}
                {isChannel && (
                  <span className="tg-status-count">
                    <Radio size={14} /> 1,240 subscribers · broadcast
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* Profile Details List */}
        <div className="tg-profile-section">
          {isUser && (
            <>
              <div className="tg-profile-info-row">
                <div className="tg-info-icon-col">
                  <Phone size={18} />
                </div>
                <div className="tg-info-content-col">
                  <div className="tg-info-val">+855 12 888 556</div>
                  <div className="tg-info-lbl">Mobile</div>
                </div>
              </div>

              <div className="tg-profile-info-row">
                <div className="tg-info-icon-col">
                  <User size={18} />
                </div>
                <div className="tg-info-content-col">
                  <div className="tg-info-val">
                    @{conversation.title ? conversation.title.toLowerCase().replace(/[^a-z0-9]/g, '_') : 'telegram_user'}
                  </div>
                  <div className="tg-info-lbl">Username</div>
                </div>
              </div>
            </>
          )}

          {(isGroup || isChannel) && (
            <>
              <div className="tg-profile-info-row">
                <div className="tg-info-icon-col">
                  <ExternalLink size={18} />
                </div>
                <div className="tg-info-content-col">
                  <div className="tg-info-val tg-link-val">
                    https://t.me/{isChannel ? 'channel_' : 'join_'}{conversation.peer_id}
                  </div>
                  <div className="tg-info-lbl">Invite Link</div>
                </div>
                <button
                  type="button"
                  className="tg-copy-link-btn"
                  onClick={copyInvite}
                  title="Copy invite link"
                >
                  {copiedLink ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>

              <div className="tg-profile-info-row">
                <div className="tg-info-icon-col">
                  <FileText size={18} />
                </div>
                <div className="tg-info-content-col">
                  <div className="tg-info-val">
                    {isGroup
                      ? 'Enterprise customer support, orders and official notifications.'
                      : 'Official channel for broadcast announcements, updates and daily reports.'}
                  </div>
                  <div className="tg-info-lbl">Description</div>
                </div>
              </div>
            </>
          )}

          {/* Notifications Toggle */}
          <div className="tg-profile-info-row tg-notifications-row">
            <div className="tg-info-icon-col">
              {notifications ? <Bell size={18} /> : <BellOff size={18} />}
            </div>
            <div className="tg-info-content-col">
              <div className="tg-info-val">Notifications</div>
              <div className="tg-info-lbl">{notifications ? 'Enabled' : 'Muted'}</div>
            </div>
            <label className="tg-switch" aria-label="Toggle chat notifications">
              <input
                type="checkbox"
                checked={notifications}
                onChange={() => setNotifications(v => !v)}
              />
              <span className="tg-switch-slider" />
            </label>
          </div>

          {/* Channel Ads & Sponsored Messages Control (Enterprise Feature) */}
          {isChannel && (
            <div className="tg-profile-info-row tg-channel-ads-control-row">
              <div className="tg-info-icon-col">
                <Megaphone size={18} className={switchOffAds ? 'text-emerald' : 'text-orange'} />
              </div>
              <div className="tg-info-content-col">
                <div className="tg-info-val">Switch Off Ads</div>
                <div className="tg-info-lbl">
                  {switchOffAds ? (
                    <span className="tg-ads-badge tg-ads-off">
                      <ShieldCheck size={12} /> Ads Switched Off (Clean Feed)
                    </span>
                  ) : (
                    <span className="tg-ads-badge tg-ads-on">
                      <Sparkles size={12} /> Telegram Sponsored Ads Active
                    </span>
                  )}
                </div>
              </div>
              <label className="tg-switch" aria-label="Switch off ads on channel">
                <input
                  type="checkbox"
                  checked={switchOffAds}
                  onChange={handleToggleAds}
                />
                <span className="tg-switch-slider tg-switch-emerald" />
              </label>
            </div>
          )}
        </div>

        {/* Group Members List (If Group Chat) */}
        {isGroup && (
          <div className="tg-profile-section tg-members-section">
            <div className="tg-members-header">
              <h4>{groupMembers.length} Members</h4>
              <div className="tg-member-search">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Search members"
                  value={memberQuery}
                  onChange={e => setMemberQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="tg-members-list">
              {filteredMembers.map((member, idx) => (
                <div key={idx} className="tg-member-row">
                  <div className="tg-member-avatar" style={{ background: avatarBg }}>
                    {member.name.slice(0, 1).toUpperCase()}
                    {member.online && <span className="online-indicator" />}
                  </div>
                  <div className="tg-member-info">
                    <span className="tg-member-name">{member.name}</span>
                    <span className="tg-member-status">
                      {member.online ? 'online' : 'last seen recently'}
                    </span>
                  </div>
                  {member.role === 'owner' && (
                    <span className="tg-role-badge tg-owner-badge">
                      <Shield size={11} /> owner
                    </span>
                  )}
                  {member.role === 'admin' && (
                    <span className="tg-role-badge tg-admin-badge">admin</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Shared Media / Files Section */}
        <div className="tg-profile-section tg-shared-content-section">
          <h4>Shared Media & Files</h4>
          <div className="tg-shared-summary-grid">
            <div className="tg-shared-card">
              <ImageIcon size={20} />
              <strong>{mediaMessages.length || 14}</strong>
              <span>Photos & Videos</span>
            </div>
            <div className="tg-shared-card">
              <FileText size={20} />
              <strong>{fileMessages.length || 6}</strong>
              <span>Documents</span>
            </div>
          </div>
        </div>

        {/* Account Assignment Info */}
        <div className="tg-profile-section tg-account-link-section">
          <small>
            Connected via:{' '}
            <strong>
              {ownerAccount ? ownerAccount.label : `Telegram Account #${conversation.telegram_account_id}`}
            </strong>
          </small>
        </div>
      </div>
    </aside>
  );
};

