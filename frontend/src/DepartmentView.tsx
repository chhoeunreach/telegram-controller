import React, { useState, useMemo } from 'react';
import {
  Building2,
  Filter,
  ChevronDown,
  ChevronUp,
  Search,
  Download,
  RefreshCw,
  X,
  Users,
  Radio,
  User,
  Shield,
  ArrowUpDown,
  Check,
  Columns3,
  MessageCircle,
  Info,
  Calendar,
  Layers,
} from 'lucide-react';
import type { Conversation } from './Inbox';
import type { Account } from './Accounts';
import { accountName } from './AccountIdentity';
import { getChatAvatarDetails } from './chatAvatars';

export interface DepartmentViewProps {
  chats: Conversation[];
  accounts: Account[];
  onOpenChat: (chat: Conversation) => void;
  onOpenProfile?: (chat: Conversation) => void;
  onRefresh?: () => void;
  onClose?: () => void;
}

export type DepartmentKey =
  | 'all'
  | 'stock'
  | 'sales'
  | 'hr'
  | 'loans'
  | 'service'
  | 'finance'
  | 'admin'
  | 'general';

export interface DepartmentInfo {
  key: DepartmentKey;
  label: string;
  khmerLabel: string;
  color: string;
  bgLight: string;
  borderColor: string;
}

export const DEPARTMENTS: Record<DepartmentKey, DepartmentInfo> = {
  all: {
    key: 'all',
    label: 'All Departments',
    khmerLabel: 'គ្រប់ផ្នែកទាំងអស់',
    color: '#3b82f6',
    bgLight: 'rgba(59, 130, 246, 0.1)',
    borderColor: 'rgba(59, 130, 246, 0.3)',
  },
  stock: {
    key: 'stock',
    label: 'Inventory & Stock',
    khmerLabel: 'ស្តុក & ឃ្លាំង',
    color: '#f97316',
    bgLight: 'rgba(249, 115, 22, 0.1)',
    borderColor: 'rgba(249, 115, 22, 0.3)',
  },
  sales: {
    key: 'sales',
    label: 'Sales & Retail',
    khmerLabel: 'ផ្នែកលក់ & តាំងបង្ហាញ',
    color: '#10b981',
    bgLight: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  hr: {
    key: 'hr',
    label: 'HR & Attendance',
    khmerLabel: 'ធនធានមនុស្ស & វត្តមាន',
    color: '#8b5cf6',
    bgLight: 'rgba(139, 92, 246, 0.1)',
    borderColor: 'rgba(139, 92, 246, 0.3)',
  },
  loans: {
    key: 'loans',
    label: 'Loans & Installments',
    khmerLabel: 'បង់រំលស់ & កម្ចី',
    color: '#ef4444',
    bgLight: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  service: {
    key: 'service',
    label: 'Service & Repair',
    khmerLabel: 'ជាង & ជួសជុល',
    color: '#06b6d4',
    bgLight: 'rgba(6, 182, 212, 0.1)',
    borderColor: 'rgba(6, 182, 212, 0.3)',
  },
  finance: {
    key: 'finance',
    label: 'Accounting & Finance',
    khmerLabel: 'គណនេយ្យ & ធនាគារ',
    color: '#eab308',
    bgLight: 'rgba(234, 179, 8, 0.12)',
    borderColor: 'rgba(234, 179, 8, 0.35)',
  },
  admin: {
    key: 'admin',
    label: 'Administration & IT',
    khmerLabel: 'រដ្ឋបាល & IT',
    color: '#6366f1',
    bgLight: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  general: {
    key: 'general',
    label: 'General Operations',
    khmerLabel: 'ប្រតិបត្តិការទូទៅ',
    color: '#64748b',
    bgLight: 'rgba(100, 116, 139, 0.1)',
    borderColor: 'rgba(100, 116, 139, 0.3)',
  },
};

export function classifyDepartment(title: string | null | undefined): DepartmentKey {
  const t = (title || '').trim();
  const lower = t.toLowerCase();

  if (
    t.includes('វត្តមាន') ||
    t.includes('បុគ្គលិក') ||
    t.includes('ច្បាប់') ||
    lower.includes('attandance') ||
    lower.includes('leave') ||
    t.includes('សន្តិសុខសង្គម')
  ) {
    return 'hr';
  }
  if (
    t.includes('ជួសជុល') ||
    t.includes('ជាង') ||
    lower.includes('fixing') ||
    lower.includes('service')
  ) {
    return 'service';
  }
  if (
    t.includes('ស្តុក') ||
    t.includes('ផ្ទេរ') ||
    t.includes('អីវ៉ាន់') ||
    t.includes('អ៊ីវ៉ាន់') ||
    t.includes('ទិញ') ||
    t.includes('សម្ភារ') ||
    t.includes('អ៊ុត') ||
    lower.includes('pos')
  ) {
    return 'stock';
  }
  if (
    t.includes('រំលស់') ||
    t.includes('ខ្ចី') ||
    lower.includes('loan') ||
    lower.includes('installment') ||
    lower.includes('sloan') ||
    lower.includes('aeon')
  ) {
    return 'loans';
  }
  if (
    lower.includes('aba') ||
    lower.includes('acleda') ||
    lower.includes('qr') ||
    t.includes('ធនាគារ') ||
    t.includes('ចំណូល') ||
    t.includes('ចំណាយ') ||
    t.includes('បេឡា') ||
    lower.includes('pay')
  ) {
    return 'finance';
  }
  if (
    t.includes('លក់') ||
    lower.includes('sell') ||
    lower.includes('shopping') ||
    lower.includes('bsr') ||
    lower.includes('display') ||
    lower.includes('accessory') ||
    t.includes('គ្រឿងក្រអូប') ||
    lower.includes('vty')
  ) {
    return 'sales';
  }
  if (
    lower.includes('admin') ||
    lower.includes('management') ||
    lower.includes('it') ||
    lower.includes('compliance') ||
    lower.includes('news') ||
    lower.includes('team')
  ) {
    return 'admin';
  }

  return 'general';
}

export function DepartmentView({
  chats,
  accounts,
  onOpenChat,
  onOpenProfile,
  onRefresh,
  onClose,
}: DepartmentViewProps) {
  // 1. Search & Filter states
  const [query, setQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<DepartmentKey>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [ownerOnly, setOwnerOnly] = useState(false);

  // 2. Collapsible Filter Panel (Collapsed by default per user request)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(true);

  // 3. Selection & Pagination states
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sortField, setSortField] = useState<'title' | 'unread_count' | 'last_message_at'>('last_message_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // 4. Visible Column toggles
  const [visibleCols, setVisibleCols] = useState({
    avatar: true,
    title: true,
    department: true,
    type: true,
    account: true,
    last_message: true,
    last_message_at: true,
    unread_count: true,
    actions: true,
  });
  const [showColPicker, setShowColPicker] = useState(false);

  // Department counts
  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = { all: chats.length };
    chats.forEach(c => {
      const dept = classifyDepartment(c.title);
      counts[dept] = (counts[dept] || 0) + 1;
    });
    return counts;
  }, [chats]);

  // Active filter count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedDept !== 'all') count++;
    if (selectedType !== 'all') count++;
    if (selectedAccount !== 'all') count++;
    if (unreadOnly) count++;
    if (ownerOnly) count++;
    return count;
  }, [selectedDept, selectedType, selectedAccount, unreadOnly, ownerOnly]);

  function resetFilters() {
    setQuery('');
    setSelectedDept('all');
    setSelectedType('all');
    setSelectedAccount('all');
    setUnreadOnly(false);
    setOwnerOnly(false);
    setPage(1);
  }

  // Filtered chats
  const filteredChats = useMemo(() => {
    return chats.filter(chat => {
      // Query filter
      if (query.trim()) {
        const q = query.toLowerCase();
        const titleMatch = (chat.title || '').toLowerCase().includes(q);
        const peerMatch = chat.peer_id.toLowerCase().includes(q);
        const msgMatch = (chat.last_message || '').toLowerCase().includes(q);
        const senderMatch = (chat.last_sender_name || '').toLowerCase().includes(q);
        if (!titleMatch && !peerMatch && !msgMatch && !senderMatch) return false;
      }

      // Department filter
      if (selectedDept !== 'all') {
        const dept = classifyDepartment(chat.title);
        if (dept !== selectedDept) return false;
      }

      // Type filter
      if (selectedType !== 'all') {
        if (chat.peer_type !== selectedType) return false;
      }

      // Account filter
      if (selectedAccount !== 'all') {
        if (String(chat.telegram_account_id) !== selectedAccount) return false;
      }

      // Unread only
      if (unreadOnly) {
        if (!(chat.unread_count && chat.unread_count > 0)) return false;
      }

      // Owner only
      if (ownerOnly) {
        if (!chat.is_owner) return false;
      }

      return true;
    });
  }, [chats, query, selectedDept, selectedType, selectedAccount, unreadOnly, ownerOnly]);

  // Sorted chats
  const sortedChats = useMemo(() => {
    return [...filteredChats].sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (sortField === 'title') {
        valA = (a.title || a.peer_id).toLowerCase();
        valB = (b.title || b.peer_id).toLowerCase();
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      if (sortField === 'unread_count') {
        valA = a.unread_count || 0;
        valB = b.unread_count || 0;
      }

      if (sortField === 'last_message_at') {
        valA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
        valB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredChats, sortField, sortOrder]);

  // Paginated chats
  const totalPages = Math.ceil(sortedChats.length / pageSize) || 1;
  const paginatedChats = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedChats.slice(start, start + pageSize);
  }, [sortedChats, page, pageSize]);

  // Toggle selection
  function toggleSelectAll() {
    if (selectedIds.size === paginatedChats.length && paginatedChats.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedChats.map(c => c.id)));
    }
  }

  function toggleSelectOne(id: number) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Export to CSV
  function exportCSV() {
    const rowsToExport =
      selectedIds.size > 0
        ? chats.filter(c => selectedIds.has(c.id))
        : sortedChats;

    const headers = [
      'ID',
      'Title',
      'Department',
      'Peer Type',
      'Account',
      'Unread Count',
      'Last Message',
      'Last Message Time',
    ];

    const csvContent = [
      headers.join(','),
      ...rowsToExport.map(c => {
        const dept = DEPARTMENTS[classifyDepartment(c.title)].label;
        const acc = accounts.find(a => a.id === c.telegram_account_id);
        const accName = acc ? accountName(acc) : `Account #${c.telegram_account_id}`;
        const escapedTitle = `"${(c.title || c.peer_id).replace(/"/g, '""')}"`;
        const escapedMsg = `"${(c.last_message || '').replace(/"/g, '""')}"`;
        return [
          c.id,
          escapedTitle,
          `"${dept}"`,
          c.peer_type,
          `"${accName}"`,
          c.unread_count || 0,
          escapedMsg,
          `"${c.last_message_at || ''}"`,
        ].join(',');
      }),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Telegram_CRM_Departments_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleSort(field: 'title' | 'unread_count' | 'last_message_at') {
    if (sortField === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  }

  return (
    <div className="tg-dept-modal-overlay">
      <div className="tg-dept-container" role="dialog" aria-modal="true" aria-label="Department Management DataTable">
        {/* Header Bar */}
        <header className="tg-dept-header">
          <div className="tg-dept-header-left">
            <div className="tg-dept-icon-box">
              <Building2 size={22} />
            </div>
            <div>
              <h2 className="tg-dept-title">Enterprise Departments & Conversations</h2>
              <p className="tg-dept-subtitle">
                {chats.length} Total Channels & Groups categorized by organizational unit
              </p>
            </div>
          </div>

          <div className="tg-dept-header-actions">
            {onRefresh && (
              <button
                type="button"
                className="tg-dept-btn tg-dept-btn-ghost"
                onClick={onRefresh}
                title="Refresh Data"
              >
                <RefreshCw size={16} />
                <span>Refresh</span>
              </button>
            )}

            <button
              type="button"
              className="tg-dept-btn tg-dept-btn-secondary"
              onClick={exportCSV}
              title="Export DataTable to CSV"
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>

            {onClose && (
              <button
                type="button"
                className="tg-dept-btn-close"
                onClick={onClose}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            )}
          </div>
        </header>

        {/* Quick Department Filter Carousel */}
        <div className="tg-dept-pills-row">
          {(Object.keys(DEPARTMENTS) as DepartmentKey[]).map(key => {
            const dept = DEPARTMENTS[key];
            const isSelected = selectedDept === key;
            const count = deptCounts[key] || 0;

            return (
              <button
                key={key}
                type="button"
                className={`tg-dept-pill ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  setSelectedDept(key);
                  setPage(1);
                }}
                style={
                  isSelected
                    ? { background: dept.color, borderColor: dept.color }
                    : { borderColor: dept.borderColor }
                }
              >
                <span
                  className="tg-dept-pill-dot"
                  style={{ background: isSelected ? '#ffffff' : dept.color }}
                />
                <span className="tg-dept-pill-name">{dept.label}</span>
                <span
                  className="tg-dept-pill-count"
                  style={{
                    background: isSelected ? 'rgba(255,255,255,0.25)' : dept.bgLight,
                    color: isSelected ? '#ffffff' : dept.color,
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Toolbar: Full Function Professional */}
        <div className="tg-dept-toolbar">
          {/* Search Box */}
          <div className="tg-dept-search">
            <Search size={16} className="tg-dept-search-icon" />
            <input
              type="text"
              placeholder="Search by title, department, sender or message body..."
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Search department datatable"
            />
            {query && (
              <button
                type="button"
                className="tg-dept-search-clear"
                onClick={() => setQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="tg-dept-toolbar-controls">
            {/* Collapse/Expand Filter Button (COLLAPSED BY DEFAULT) */}
            <button
              type="button"
              className={`tg-dept-btn tg-dept-btn-filter ${!isFilterCollapsed ? 'open' : ''} ${
                activeFiltersCount > 0 ? 'has-active' : ''
              }`}
              onClick={() => setIsFilterCollapsed(prev => !prev)}
              aria-expanded={!isFilterCollapsed}
              title="Toggle Advanced Filters"
            >
              <Filter size={15} />
              <span>Filters</span>
              {activeFiltersCount > 0 && (
                <span className="tg-dept-filter-badge">{activeFiltersCount}</span>
              )}
              {isFilterCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>

            {/* Column Visibility Selector Dropdown */}
            <div className="tg-dept-col-picker-wrap">
              <button
                type="button"
                className="tg-dept-btn tg-dept-btn-ghost"
                onClick={() => setShowColPicker(prev => !prev)}
                title="Customize Table Columns"
              >
                <Columns3 size={15} />
                <span>Columns</span>
              </button>

              {showColPicker && (
                <div className="tg-dept-col-dropdown">
                  <div className="tg-dept-col-dropdown-header">Visible Columns</div>
                  {Object.entries({
                    avatar: 'Avatar & Identity',
                    title: 'Title / Chat Name',
                    department: 'Department (ផ្នែក)',
                    type: 'Peer Type',
                    account: 'Telegram Account',
                    last_message: 'Latest Message Snippet',
                    last_message_at: 'Last Activity',
                    unread_count: 'Unread Badge',
                    actions: 'Quick Actions',
                  }).map(([key, label]) => {
                    const isVisible = visibleCols[key as keyof typeof visibleCols];
                    return (
                      <label key={key} className="tg-dept-col-option">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() =>
                            setVisibleCols(prev => ({
                              ...prev,
                              [key]: !prev[key as keyof typeof visibleCols],
                            }))
                          }
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rows Per Page */}
            <select
              className="tg-dept-pagesize-select"
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Rows per page"
            >
              <option value={15}>15 rows</option>
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
              <option value={100}>100 rows</option>
            </select>
          </div>
        </div>

        {/* Collapsible Clean Filter Panel (COLLAPSED BY DEFAULT) */}
        {!isFilterCollapsed && (
          <div className="tg-dept-filters-panel" role="region" aria-label="Advanced Filters">
            <div className="tg-dept-filters-grid">
              {/* Filter 1: Department */}
              <div className="tg-dept-filter-group">
                <label>Department (ផ្នែក)</label>
                <select
                  value={selectedDept}
                  onChange={e => {
                    setSelectedDept(e.target.value as DepartmentKey);
                    setPage(1);
                  }}
                >
                  {(Object.keys(DEPARTMENTS) as DepartmentKey[]).map(k => (
                    <option key={k} value={k}>
                      {DEPARTMENTS[k].label} ({deptCounts[k] || 0})
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter 2: Peer Type */}
              <div className="tg-dept-filter-group">
                <label>Conversation Type</label>
                <select
                  value={selectedType}
                  onChange={e => {
                    setSelectedType(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Types (Groups, Channels, Private)</option>
                  <option value="group">Groups Only (👥)</option>
                  <option value="channel">Channels Only (📡)</option>
                  <option value="private">Private Direct Chats (👤)</option>
                </select>
              </div>

              {/* Filter 3: Account */}
              <div className="tg-dept-filter-group">
                <label>Telegram Account</label>
                <select
                  value={selectedAccount}
                  onChange={e => {
                    setSelectedAccount(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Connected Accounts</option>
                  {accounts.map(a => (
                    <option key={a.id} value={String(a.id)}>
                      {accountName(a)} ({a.status})
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter 4: Toggles */}
              <div className="tg-dept-filter-group tg-dept-filter-checks">
                <label>Status & Ownership</label>
                <div className="tg-dept-checkbox-row">
                  <label className="tg-dept-checkbox-lbl">
                    <input
                      type="checkbox"
                      checked={unreadOnly}
                      onChange={e => {
                        setUnreadOnly(e.target.checked);
                        setPage(1);
                      }}
                    />
                    <span>Unread messages only</span>
                  </label>

                  <label className="tg-dept-checkbox-lbl">
                    <input
                      type="checkbox"
                      checked={ownerOnly}
                      onChange={e => {
                        setOwnerOnly(e.target.checked);
                        setPage(1);
                      }}
                    />
                    <span>Owned chats only</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Filter Actions */}
            <div className="tg-dept-filters-footer">
              <span className="tg-dept-results-hint">
                Found <strong>{filteredChats.length}</strong> matching conversations
              </span>
              <div className="tg-dept-filters-footer-btns">
                <button
                  type="button"
                  className="tg-dept-btn tg-dept-btn-ghost"
                  onClick={resetFilters}
                >
                  Reset All Filters
                </button>
                <button
                  type="button"
                  className="tg-dept-btn tg-dept-btn-primary"
                  onClick={() => setIsFilterCollapsed(true)}
                >
                  Apply & Collapse
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Selection Bar (When rows selected) */}
        {selectedIds.size > 0 && (
          <div className="tg-dept-selection-bar">
            <span>
              <strong>{selectedIds.size}</strong> conversations selected
            </span>
            <div className="tg-dept-selection-actions">
              <button
                type="button"
                className="tg-dept-btn tg-dept-btn-sm"
                onClick={exportCSV}
              >
                <Download size={13} />
                <span>Export Selected</span>
              </button>
              <button
                type="button"
                className="tg-dept-btn tg-dept-btn-sm tg-dept-btn-ghost"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* DataTable Section */}
        <div className="tg-dept-table-wrapper">
          <table className="tg-dept-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }} className="tg-col-center">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.size === paginatedChats.length && paginatedChats.length > 0
                    }
                    onChange={toggleSelectAll}
                    aria-label="Select all rows"
                  />
                </th>

                {visibleCols.avatar && (
                  <th style={{ width: '56px' }} className="tg-col-center">
                    Avatar
                  </th>
                )}

                {visibleCols.title && (
                  <th
                    style={{ minWidth: '220px' }}
                    className="sortable"
                    onClick={() => handleSort('title')}
                  >
                    <div className="tg-th-sort">
                      <span>Conversation / Group</span>
                      <ArrowUpDown size={13} />
                    </div>
                  </th>
                )}

                {visibleCols.department && (
                  <th style={{ width: '170px' }}>Department (ផ្នែក)</th>
                )}

                {visibleCols.type && <th style={{ width: '100px' }}>Type</th>}

                {visibleCols.account && <th style={{ width: '130px' }}>Account</th>}

                {visibleCols.last_message && (
                  <th style={{ minWidth: '240px' }}>Latest Activity</th>
                )}

                {visibleCols.last_message_at && (
                  <th
                    style={{ width: '140px' }}
                    className="sortable"
                    onClick={() => handleSort('last_message_at')}
                  >
                    <div className="tg-th-sort">
                      <span>Last Active</span>
                      <ArrowUpDown size={13} />
                    </div>
                  </th>
                )}

                {visibleCols.unread_count && (
                  <th
                    style={{ width: '90px' }}
                    className="tg-col-center sortable"
                    onClick={() => handleSort('unread_count')}
                  >
                    <div className="tg-th-sort" style={{ justifyContent: 'center' }}>
                      <span>Unread</span>
                      <ArrowUpDown size={13} />
                    </div>
                  </th>
                )}

                {visibleCols.actions && (
                  <th style={{ width: '130px' }} className="tg-col-center">
                    Actions
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {paginatedChats.length > 0 ? (
                paginatedChats.map(chat => {
                  const isChecked = selectedIds.has(chat.id);
                  const deptKey = classifyDepartment(chat.title);
                  const dept = DEPARTMENTS[deptKey];
                  const title = chat.title || chat.peer_id;
                  const avatarDetails = getChatAvatarDetails(title, chat.peer_id);
                  const avatarImg = chat.photo_url || avatarDetails.image;
                  const acc = accounts.find(a => a.id === chat.telegram_account_id);

                  // Type icon
                  const TypeIcon =
                    chat.peer_type === 'group'
                      ? Users
                      : chat.peer_type === 'channel'
                      ? Radio
                      : User;

                  // Format time
                  const timeFormatted = chat.last_message_at
                    ? new Date(chat.last_message_at).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—';

                  return (
                    <tr
                      key={chat.id}
                      className={isChecked ? 'selected' : ''}
                      onDoubleClick={() => onOpenChat(chat)}
                    >
                      {/* Checkbox */}
                      <td className="tg-col-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(chat.id)}
                          aria-label={`Select ${title}`}
                        />
                      </td>

                      {/* Avatar */}
                      {visibleCols.avatar && (
                        <td className="tg-col-center">
                          <div
                            className="tg-dept-table-avatar"
                            style={{
                              background: avatarImg ? 'transparent' : avatarDetails.bg,
                            }}
                          >
                            {avatarImg ? (
                              <img src={avatarImg} alt="" />
                            ) : (
                              <span>{avatarDetails.text}</span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Title */}
                      {visibleCols.title && (
                        <td>
                          <div className="tg-dept-cell-title">
                            <span className="tg-dept-chat-name" title={title}>
                              {title}
                            </span>
                            <div className="tg-dept-chat-submeta">
                              <span className="tg-dept-peer-id">#{chat.peer_id}</span>
                              {chat.is_owner && (
                                <span className="tg-dept-owner-tag">
                                  <Shield size={10} /> Owner
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                      )}

                      {/* Department Badge */}
                      {visibleCols.department && (
                        <td>
                          <span
                            className="tg-dept-table-tag"
                            style={{
                              background: dept.bgLight,
                              color: dept.color,
                              borderColor: dept.borderColor,
                            }}
                          >
                            <span
                              className="tg-dept-tag-dot"
                              style={{ background: dept.color }}
                            />
                            {dept.label}
                          </span>
                        </td>
                      )}

                      {/* Peer Type */}
                      {visibleCols.type && (
                        <td>
                          <span className={`tg-dept-type-badge ${chat.peer_type}`}>
                            <TypeIcon size={12} />
                            <span style={{ textTransform: 'capitalize' }}>
                              {chat.peer_type}
                            </span>
                          </span>
                        </td>
                      )}

                      {/* Account */}
                      {visibleCols.account && (
                        <td>
                          <div className="tg-dept-acc-cell">
                            <span className="tg-dept-acc-name">
                              {acc ? accountName(acc) : `Account #${chat.telegram_account_id}`}
                            </span>
                            <span
                              className={`tg-dept-acc-status ${
                                acc?.status === 'online' ? 'online' : 'offline'
                              }`}
                            >
                              {acc?.status || 'active'}
                            </span>
                          </div>
                        </td>
                      )}

                      {/* Latest Message Snippet */}
                      {visibleCols.last_message && (
                        <td>
                          <div className="tg-dept-msg-cell">
                            {chat.last_sender_name && (
                              <span className="tg-dept-sender">{chat.last_sender_name}: </span>
                            )}
                            <span className="tg-dept-body" title={chat.last_message || ''}>
                              {chat.last_message
                                ? chat.last_message.split('\n')[0]
                                : 'No messages'}
                            </span>
                          </div>
                        </td>
                      )}

                      {/* Last Activity */}
                      {visibleCols.last_message_at && (
                        <td className="tg-dept-time-cell">{timeFormatted}</td>
                      )}

                      {/* Unread Badge */}
                      {visibleCols.unread_count && (
                        <td className="tg-col-center">
                          {chat.unread_count && chat.unread_count > 0 ? (
                            <span className="tg-dept-unread-pill">
                              {chat.unread_count > 9999 ? '9999+' : chat.unread_count}
                            </span>
                          ) : (
                            <span className="tg-dept-read-check">✓</span>
                          )}
                        </td>
                      )}

                      {/* Quick Actions */}
                      {visibleCols.actions && (
                        <td className="tg-col-center">
                          <div className="tg-dept-row-actions">
                            <button
                              type="button"
                              className="tg-dept-action-btn primary"
                              onClick={() => onOpenChat(chat)}
                              title="Open in Telegram Chat"
                            >
                              <MessageCircle size={14} />
                              <span>Open</span>
                            </button>
                            {onOpenProfile && (
                              <button
                                type="button"
                                className="tg-dept-action-btn ghost"
                                onClick={() => onOpenProfile(chat)}
                                title="View Info / Profile"
                              >
                                <Info size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="tg-dept-empty">
                    <Building2 size={36} className="tg-empty-icon" />
                    <h4>No conversations found</h4>
                    <p>Try resetting search or adjusting your department filters.</p>
                    <button
                      type="button"
                      className="tg-dept-btn tg-dept-btn-secondary"
                      onClick={resetFilters}
                    >
                      Clear Filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: Pagination & Record Summary */}
        <footer className="tg-dept-footer">
          <div className="tg-dept-footer-summary">
            Showing{' '}
            <strong>
              {sortedChats.length === 0 ? 0 : (page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, sortedChats.length)}
            </strong>{' '}
            of <strong>{sortedChats.length}</strong> total conversations
            {selectedDept !== 'all' && ` in ${DEPARTMENTS[selectedDept].label}`}
          </div>

          <div className="tg-dept-pagination">
            <button
              type="button"
              className="tg-dept-page-btn"
              disabled={page === 1}
              onClick={() => setPage(p => p - 1)}
            >
              Previous
            </button>

            {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
              const p = i + 1;
              return (
                <button
                  key={p}
                  type="button"
                  className={`tg-dept-page-num ${page === p ? 'active' : ''}`}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              );
            })}

            {totalPages > 5 && <span className="tg-dept-ellipsis">…</span>}

            <button
              type="button"
              className="tg-dept-page-btn"
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
            >
              Next
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

