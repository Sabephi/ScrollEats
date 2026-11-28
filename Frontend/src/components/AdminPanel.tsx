import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Utensils,
  MessageSquare,
  ShieldAlert,
  ScrollText,
  Search,
  RefreshCw,
  Download,
  Trash2,
  Eye,
  EyeOff,
  AlertTriangle,
  Shield,
  Ban,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from 'lucide-react';
import './AdminPanel.css';

type AdminTab = 'overview' | 'users' | 'recipes' | 'comments' | 'moderation' | 'logs';
type LogActionType = 'CREATE' | 'DELETE' | 'REPORT' | 'BAN' | 'UPDATE';
type LogEntityType = 'PROFILE' | 'RECIPE' | 'COMMENT' | 'MODERATION';
type UserSortField = 'id' | 'username' | 'role' | 'recipes_count' | 'comments_count' | 'date_joined';
type RecipeSortField = 'id' | 'author_username' | 'calories' | 'protein' | 'fat' | 'carbs' | 'rating' | 'created_at';
type CommentSortField = 'id' | 'author_username' | 'recipe_id' | 'created_at' | 'status';
type SortDirection = 'asc' | 'desc';

interface AdminUser {
  id: number;
  username: string;
  email: string;
  role: 'Admin' | 'Moderator' | 'User';
  recipes_count: number;
  comments_count: number;
  date_joined: string;
  date_joined_raw?: string;
}

interface AdminRecipe {
  id: number;
  title: string;
  author_username: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  prep_time: number | null;
  difficulty: string;
  rating: number;
  created_at: string;
  created_at_ts: number;
  updated_at?: string;
  updated_at_ts?: number;
  status: 'PUBLISHED' | 'HIDDEN';
}

interface AdminComment {
  id: number;
  author_username: string;
  recipe_id: number;
  recipe_title: string;
  content: string;
  created_at: string;
  created_at_ts: number;
  updated_at?: string;
  updated_at_ts?: number;
  is_flagged: boolean;
}

interface ModerationReport {
  id: number;
  target_type: 'RECIPE' | 'COMMENT' | 'PROFILE';
  target_id: number;
  recipe_id?: number;
  target_title: string;
  target_author: string;
  reason_badge: string;
  description: string;
  reported_by: string;
  reports_count: number;
  created_at: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
}

export interface AuditLogEntry {
  id: number;
  event_key?: string;
  timestamp: string;
  timestamp_ms: number;
  action: LogActionType;
  entity_type: LogEntityType;
  action_label: string;
  actor: string;
  target: string;
  details: string;
  ip_address: string;
}

const AUDIT_LOGS_STORAGE_KEY = 'scrolleats_audit_logs';

const MACRO_SORT_SEQUENCE: Array<{ field: 'calories' | 'protein' | 'fat' | 'carbs'; dir: SortDirection; label: string }> = [
  { field: 'calories', dir: 'desc', label: 'K ↓' },
  { field: 'calories', dir: 'asc', label: 'K ↑' },
  { field: 'protein', dir: 'desc', label: 'P ↓' },
  { field: 'protein', dir: 'asc', label: 'P ↑' },
  { field: 'fat', dir: 'desc', label: 'F ↓' },
  { field: 'fat', dir: 'asc', label: 'F ↑' },
  { field: 'carbs', dir: 'desc', label: 'C ↓' },
  { field: 'carbs', dir: 'asc', label: 'C ↑' },
];

const parseTimestampMs = (raw: string | number | null | undefined): number => {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return raw;
  if (!raw) return 0;
  const str = String(raw).trim();
  const direct = Date.parse(str);
  if (!Number.isNaN(direct)) return direct;

  const plMatch = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (plMatch) {
    const [, dd, mm, yyyy, hh = '0', min = '0', ss = '0'] = plMatch;
    const parsed = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(ss)
    ).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }

  return 0;
};

const formatTimestampDisplay = (raw: string | number | null | undefined): string => {
  if (!raw) return new Date().toLocaleString('pl-PL');
  if (typeof raw === 'number') return new Date(raw).toLocaleString('pl-PL');
  const str = String(raw).trim();
  if (/^\d{1,2}\.\d{1,2}\.\d{4}/.test(str)) return str;
  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) return new Date(parsed).toLocaleString('pl-PL');
  return str;
};

const readStoredArray = (key: string): any[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const readStoredAuditLogs = (): AuditLogEntry[] => {
  const raw = readStoredArray(AUDIT_LOGS_STORAGE_KEY);
  return raw.map((item, idx) => {
    const tsMs = parseTimestampMs(item.timestamp_ms ?? item.timestamp);
    return {
      id: Number(item.id) || Date.now() + idx,
      event_key: item.event_key,
      timestamp: formatTimestampDisplay(item.timestamp || tsMs),
      timestamp_ms: tsMs || Date.now() - idx,
      action: (['CREATE', 'DELETE', 'REPORT', 'BAN', 'UPDATE'].includes(item.action)
        ? item.action
        : 'UPDATE') as LogActionType,
      entity_type: (['PROFILE', 'RECIPE', 'COMMENT', 'MODERATION'].includes(item.entity_type)
        ? item.entity_type
        : 'MODERATION') as LogEntityType,
      action_label: String(item.action_label || 'Zdarzenie systemowe'),
      actor: String(item.actor || 'system'),
      target: String(item.target || '—'),
      details: String(item.details || ''),
      ip_address: String(item.ip_address || '127.0.0.1'),
    };
  });
};

const saveStoredAuditLogs = (entries: AuditLogEntry[]) => {
  try {
    localStorage.setItem(AUDIT_LOGS_STORAGE_KEY, JSON.stringify(entries.slice(0, 500)));
  } catch {
    // ignoruj błąd limitu localStorage
  }
};

export const logAuditEvent = (params: {
  action: LogActionType;
  entity_type: LogEntityType;
  action_label: string;
  target: string;
  details: string;
  actor?: string;
  ip_address?: string;
  event_key?: string;
  timestamp?: string | number;
}) => {
  const nowMs = parseTimestampMs(params.timestamp) || Date.now();
  const entry: AuditLogEntry = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    event_key: params.event_key,
    timestamp: formatTimestampDisplay(params.timestamp || nowMs),
    timestamp_ms: nowMs,
    action: params.action,
    entity_type: params.entity_type,
    action_label: params.action_label,
    actor: params.actor || localStorage.getItem('username') || 'system',
    target: params.target,
    details: params.details,
    ip_address: params.ip_address || '127.0.0.1',
  };

  const existing = readStoredAuditLogs();
  if (entry.event_key && existing.some((e) => e.event_key === entry.event_key)) {
    return;
  }

  const updated = [entry, ...existing].sort((a, b) => b.timestamp_ms - a.timestamp_ms);
  saveStoredAuditLogs(updated);
  window.dispatchEvent(new CustomEvent('scrolleats:audit-log', { detail: entry }));
};

const formatDifficultyShort = (diff: string): string => {
  const normalized = (diff || '').trim().toLowerCase();
  if (!normalized) return '—';
  if (normalized.startsWith('b') || normalized.startsWith('e') || normalized.startsWith('ł')) return 'B';
  if (normalized.startsWith('m') || normalized.startsWith('ś')) return 'M';
  if (normalized.startsWith('a') || normalized.startsWith('h') || normalized.startsWith('t')) return 'A';
  return diff.trim().charAt(0).toUpperCase();
};

const toRelativeApiUrl = (rawUrl: string | null | undefined): string | null => {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
};

const fetchAllPages = async (initialUrl: string, headers: Record<string, string>) => {
  const allItems: any[] = [];
  let nextUrl: string | null = initialUrl;
  let safetyCounter = 0;
  let ok = true;
  let status = 200;

  while (nextUrl && safetyCounter < 50) {
    safetyCounter += 1;
    const res = await fetch(nextUrl, { headers });
    status = res.status;
    if (!res.ok) {
      ok = false;
      break;
    }
    const data = await res.json();

    if (Array.isArray(data)) {
      allItems.push(...data);
      break;
    }

    if (Array.isArray(data.results)) {
      allItems.push(...data.results);
    }
    nextUrl = toRelativeApiUrl(data.next);
  }

  return { items: allItems, ok, status };
};

const readAllStoredReports = (): ModerationReport[] => {
  const storedRecipes = readStoredArray('scrolleats_reported_recipes');
  const storedComments = readStoredArray('scrolleats_reported_comments');
  const storedProfiles = readStoredArray('scrolleats_reported_profiles');

  const mappedRecipes: ModerationReport[] = storedRecipes.map((sr, idx) => {
    const targetId = Number(sr.recipe_id ?? sr.id ?? 0);
    return {
      id: Number(sr.id) || 100000 + targetId + idx,
      target_type: 'RECIPE',
      target_id: targetId,
      recipe_id: targetId,
      target_title: sr.recipe_title || sr.title || `Przepis #${targetId}`,
      target_author: sr.author_username || sr.author || 'Użytkownik',
      reason_badge: 'ZGŁOSZENIE PRZEPISU',
      description: `Powód: ${sr.reason || 'Naruszenie regulaminu'}`,
      reported_by: sr.reported_by || 'Użytkownik',
      reports_count: Number(sr.reports_count || 1),
      created_at: sr.created_at || 'Przed chwilą',
      status: 'PENDING',
    };
  });

  const mappedComments: ModerationReport[] = storedComments.map((sc, idx) => {
    const targetId = Number(sc.comment_id ?? sc.id ?? 0);
    const recipeId = Number(sc.recipe_id ?? 0);
    return {
      id: Number(sc.id) || 200000 + targetId + idx,
      target_type: 'COMMENT',
      target_id: targetId,
      recipe_id: recipeId > 0 ? recipeId : undefined,
      target_title: sc.recipe_title || `Przepis #${sc.recipe_id ?? ''}`,
      target_author: sc.author_username || 'Użytkownik',
      reason_badge: 'ZGŁOSZENIE KOMENTARZA',
      description: sc.content
        ? `Komentarz: "${sc.content}" — Powód: ${sc.reason || 'Naruszenie regulaminu'}`
        : `Powód: ${sc.reason || 'Naruszenie regulaminu'}`,
      reported_by: sc.reported_by || 'Użytkownik',
      reports_count: Number(sc.reports_count || 1),
      created_at: sc.created_at || 'Przed chwilą',
      status: 'PENDING',
    };
  });

  const mappedProfiles: ModerationReport[] = storedProfiles.map((sp, idx) => {
    const targetId = Number(sp.user_id ?? sp.id ?? 0);
    const uname = sp.username || 'Użytkownik';
    return {
      id: Number(sp.id) || 300000 + targetId + idx,
      target_type: 'PROFILE',
      target_id: targetId,
      target_title: `@${uname}`,
      target_author: uname,
      reason_badge: 'ZGŁOSZENIE PROFILU',
      description: `Powód: ${sp.reason || 'Naruszenie regulaminu społeczności'}`,
      reported_by: sp.reported_by || 'Użytkownik',
      reports_count: Number(sp.reports_count || 1),
      created_at: sp.created_at || 'Przed chwilą',
      status: 'PENDING',
    };
  });

  return [...mappedRecipes, ...mappedComments, ...mappedProfiles];
};

const removeStoredRecipeReport = (recipeId: number) => {
  try {
    const stored = readStoredArray('scrolleats_reported_recipes');
    const updated = stored.filter(
      (item) => Number(item.recipe_id ?? item.id) !== Number(recipeId)
    );
    localStorage.setItem('scrolleats_reported_recipes', JSON.stringify(updated));
  } catch {
    // ignoruj
  }
};

const removeStoredCommentReport = (commentId: number) => {
  try {
    const stored = readStoredArray('scrolleats_reported_comments');
    const updated = stored.filter(
      (item) => Number(item.comment_id ?? item.id) !== Number(commentId)
    );
    localStorage.setItem('scrolleats_reported_comments', JSON.stringify(updated));
  } catch {
    // ignoruj
  }
};

const removeStoredProfileReport = (userId: number, username?: string) => {
  try {
    const stored = readStoredArray('scrolleats_reported_profiles');
    const updated = stored.filter((item) => {
      const sameId = Number(userId) > 0 && Number(item.user_id ?? item.id) === Number(userId);
      const sameUsername = Boolean(username) && item.username === username;
      return !sameId && !sameUsername;
    });
    localStorage.setItem('scrolleats_reported_profiles', JSON.stringify(updated));
  } catch {
    // ignoruj
  }
};

const downloadExcelWorkbook = (
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) => {
  const escapeXml = (value: string | number | null | undefined) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const dataRows = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number' && !Number.isNaN(cell);
          const type = isNum ? 'Number' : 'String';
          return `<Cell><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="11"/>
  </Style>
  <Style ss:ID="Header">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#10B981" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName)}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob(['\uFEFF' + xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export const AdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [isDbConnected, setIsDbConnected] = useState<boolean>(true);
  const [lastSync, setLastSync] = useState<string>(() => new Date().toLocaleTimeString('pl-PL'));

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<AdminRecipe[]>([]);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>(() => readAllStoredReports());
  const [logs, setLogs] = useState<AuditLogEntry[]>(() => readStoredAuditLogs());

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'Admin' | 'Moderator' | 'User'>('ALL');
  const [userSortField, setUserSortField] = useState<UserSortField>('id');
  const [userSortDirection, setUserSortDirection] = useState<SortDirection>('desc');

  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeSortField, setRecipeSortField] = useState<RecipeSortField>('id');
  const [recipeSortDirection, setRecipeSortDirection] = useState<SortDirection>('desc');

  const [commentSearch, setCommentSearch] = useState('');
  const [commentStatusFilter, setCommentStatusFilter] = useState<'ALL' | 'REPORTED' | 'OK'>('ALL');
  const [commentSortField, setCommentSortField] = useState<CommentSortField>('id');
  const [commentSortDirection, setCommentSortDirection] = useState<SortDirection>('desc');

  const [reportFilter, setReportFilter] = useState<'ALL' | 'RECIPE' | 'COMMENT' | 'PROFILE'>('ALL');
  const [logActionFilter, setLogActionFilter] = useState<'ALL' | LogActionType>('ALL');
  const [logEntityFilter, setLogEntityFilter] = useState<'ALL' | LogEntityType>('ALL');
  const [logSearch, setLogSearch] = useState('');

  const currentAdmin = localStorage.getItem('username') || 'admin';

  const appendLog = (
    action: LogActionType,
    entity_type: LogEntityType,
    action_label: string,
    target: string,
    details: string,
    actorOverride?: string
  ) => {
    const nowMs = Date.now();
    const newEntry: AuditLogEntry = {
      id: nowMs + Math.floor(Math.random() * 1000),
      timestamp: formatTimestampDisplay(nowMs),
      timestamp_ms: nowMs,
      action,
      entity_type,
      action_label,
      actor: actorOverride || currentAdmin,
      target,
      details,
      ip_address: '127.0.0.1',
    };
    setLogs((prev) => {
      const updated = [newEntry, ...prev].sort((a, b) => b.timestamp_ms - a.timestamp_ms);
      saveStoredAuditLogs(updated);
      return updated;
    });
  };

  const buildSynchronizedAuditLogs = (
    fetchedUsers: AdminUser[],
    fetchedRecipes: AdminRecipe[],
    fetchedComments: AdminComment[],
    currentReports: ModerationReport[]
  ): AuditLogEntry[] => {
    const existingLogs = readStoredAuditLogs();
    const byKey = new Map<string, AuditLogEntry>();

    existingLogs.forEach((entry) => {
      const key = entry.event_key || `manual-${entry.id}`;
      byKey.set(key, entry);
    });

    const addSynthesized = (entry: Omit<AuditLogEntry, 'id'> & { event_key: string }) => {
      if (!byKey.has(entry.event_key)) {
        byKey.set(entry.event_key, {
          ...entry,
          id: Math.abs(
            entry.event_key.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
          ),
        });
      }
    };

    // 1. Profile: rejestracja nowego konta
    fetchedUsers.forEach((u) => {
      const tsMs = parseTimestampMs(u.date_joined_raw || u.date_joined);
      addSynthesized({
        event_key: `user-create-${u.id}`,
        timestamp: formatTimestampDisplay(u.date_joined_raw || u.date_joined),
        timestamp_ms: tsMs,
        action: 'CREATE',
        entity_type: 'PROFILE',
        action_label: 'Nowy profil',
        actor: u.username,
        target: `Profil @${u.username} (#${u.id})`,
        details: `Rejestracja nowego konta użytkownika (${u.email})`,
        ip_address: '—',
      });
    });

    // 2. Przepisy: dodanie, edycja, ukrycie
    fetchedRecipes.forEach((r) => {
      addSynthesized({
        event_key: `recipe-create-${r.id}`,
        timestamp: r.created_at,
        timestamp_ms: r.created_at_ts,
        action: 'CREATE',
        entity_type: 'RECIPE',
        action_label: 'Dodanie przepisu',
        actor: r.author_username,
        target: `Przepis #${r.id} (${r.title})`,
        details: `Opublikowano nowy przepis (${r.calories} kcal, B: ${r.protein}g / T: ${r.fat}g / W: ${r.carbs}g)`,
        ip_address: '—',
      });

      if (
        r.updated_at &&
        r.updated_at_ts &&
        r.created_at_ts > 0 &&
        r.updated_at_ts - r.created_at_ts > 60_000
      ) {
        addSynthesized({
          event_key: `recipe-update-${r.id}-${r.updated_at_ts}`,
          timestamp: r.updated_at,
          timestamp_ms: r.updated_at_ts,
          action: 'UPDATE',
          entity_type: 'RECIPE',
          action_label: 'Edycja przepisu',
          actor: r.author_username,
          target: `Przepis #${r.id} (${r.title})`,
          details: 'Zaktualizowano treść lub parametry przepisu',
          ip_address: '—',
        });
      }

      if (r.status === 'HIDDEN') {
        addSynthesized({
          event_key: `recipe-hidden-${r.id}`,
          timestamp: r.updated_at || r.created_at,
          timestamp_ms: r.updated_at_ts || r.created_at_ts,
          action: 'UPDATE',
          entity_type: 'RECIPE',
          action_label: 'Ukrycie przepisu',
          actor: 'moderator',
          target: `Przepis #${r.id} (${r.title})`,
          details: 'Przepis ma status HIDDEN (ukryty w feedzie)',
          ip_address: '—',
        });
      }
    });

    // 3. Komentarze: dodanie, edycja
    fetchedComments.forEach((c) => {
      addSynthesized({
        event_key: `comment-create-${c.id}`,
        timestamp: c.created_at,
        timestamp_ms: c.created_at_ts,
        action: 'CREATE',
        entity_type: 'COMMENT',
        action_label: 'Dodanie komentarza',
        actor: c.author_username,
        target: `Komentarz #${c.id} → ${c.recipe_title}`,
        details: `"${c.content}"`,
        ip_address: '—',
      });

      if (
        c.updated_at &&
        c.updated_at_ts &&
        c.created_at_ts > 0 &&
        c.updated_at_ts - c.created_at_ts > 60_000
      ) {
        addSynthesized({
          event_key: `comment-update-${c.id}-${c.updated_at_ts}`,
          timestamp: c.updated_at,
          timestamp_ms: c.updated_at_ts,
          action: 'UPDATE',
          entity_type: 'COMMENT',
          action_label: 'Edycja komentarza',
          actor: c.author_username,
          target: `Komentarz #${c.id} → ${c.recipe_title}`,
          details: `Zmieniono treść komentarza: "${c.content}"`,
          ip_address: '—',
        });
      }
    });

    // 4. Zgłoszenia: profil, przepis, komentarz
    currentReports.forEach((rep) => {
      const tsMs = parseTimestampMs(rep.created_at) || Date.now();
      if (rep.target_type === 'PROFILE') {
        addSynthesized({
          event_key: `report-profile-${rep.target_id || rep.target_author}-${rep.created_at}`,
          timestamp: formatTimestampDisplay(rep.created_at),
          timestamp_ms: tsMs,
          action: 'REPORT',
          entity_type: 'PROFILE',
          action_label: 'Zgłoszenie profilu',
          actor: rep.reported_by,
          target: `Profil ${rep.target_title}`,
          details: rep.description,
          ip_address: '—',
        });
      } else if (rep.target_type === 'RECIPE') {
        addSynthesized({
          event_key: `report-recipe-${rep.target_id}-${rep.created_at}`,
          timestamp: formatTimestampDisplay(rep.created_at),
          timestamp_ms: tsMs,
          action: 'REPORT',
          entity_type: 'RECIPE',
          action_label: 'Zgłoszenie przepisu',
          actor: rep.reported_by,
          target: `Przepis #${rep.target_id} (${rep.target_title})`,
          details: `${rep.description} (autor: @${rep.target_author})`,
          ip_address: '—',
        });
      } else if (rep.target_type === 'COMMENT') {
        addSynthesized({
          event_key: `report-comment-${rep.target_id}-${rep.created_at}`,
          timestamp: formatTimestampDisplay(rep.created_at),
          timestamp_ms: tsMs,
          action: 'REPORT',
          entity_type: 'COMMENT',
          action_label: 'Zgłoszenie komentarza',
          actor: rep.reported_by,
          target: `Komentarz #${rep.target_id} (${rep.target_title})`,
          details: `${rep.description} (autor: @${rep.target_author})`,
          ip_address: '—',
        });
      }
    });

    const merged = Array.from(byKey.values()).sort((a, b) => b.timestamp_ms - a.timestamp_ms);
    saveStoredAuditLogs(merged);
    return merged;
  };

  const handleNavigateToReportTarget = (rep: ModerationReport) => {
    if (rep.target_type === 'RECIPE') {
      if (rep.target_id > 0) {
        navigate(`/recipes/${rep.target_id}`);
      }
      return;
    }

    if (rep.target_type === 'PROFILE') {
      const cleanUsername = (rep.target_author || rep.target_title.replace(/^@/, '')).trim();
      if (cleanUsername) {
        navigate(`/profile/${cleanUsername}`);
      }
      return;
    }

    if (rep.target_type === 'COMMENT') {
      const matchedComment = comments.find((c) => Number(c.id) === Number(rep.target_id));
      const targetRecipeId = Number(rep.recipe_id || matchedComment?.recipe_id || 0);
      if (targetRecipeId > 0) {
        navigate(`/recipes/${targetRecipeId}#comment-${rep.target_id}`);
      }
    }
  };

  const syncWithBackend = async () => {
    setLoading(true);
    const token = localStorage.getItem('access_token');
    const headers: Record<string, string> = {
      'Cache-Control': 'no-cache',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const cacheBuster = `_t=${Date.now()}`;

    const latestReports = readAllStoredReports();
    setReports(latestReports);

    let fetchedComments: AdminComment[] = [];
    let fetchedRecipes: AdminRecipe[] = [];
    let fetchedUsers: AdminUser[] = [];

    try {
      const [recipesResult, commentsResult, usersRes] = await Promise.all([
        fetchAllPages(`/api/recipes/?${cacheBuster}`, headers),
        fetchAllPages(`/api/comments/?${cacheBuster}`, headers),
        fetch(`/api/users/admin/users/?${cacheBuster}`, { headers }),
      ]);

      const recipesList = recipesResult.items;
      const commentsList = commentsResult.items;

      const hasServerError =
        recipesResult.status >= 500 ||
        commentsResult.status >= 500 ||
        usersRes.status >= 500;

      const allEndpointsFailed =
        !recipesResult.ok && !commentsResult.ok && !usersRes.ok;

      setIsDbConnected(!hasServerError && !allEndpointsFailed);

      const ratingMap = new Map<number, { sum: number; count: number }>();
      commentsList.forEach((c: any) => {
        const recId = Number(typeof c.recipe === 'object' ? c.recipe?.id : c.recipe);
        const val = Number(c.rating ?? 0);
        if (recId > 0 && !Number.isNaN(val) && val > 0) {
          const curr = ratingMap.get(recId) || { sum: 0, count: 0 };
          ratingMap.set(recId, { sum: curr.sum + val, count: curr.count + 1 });
        }
      });

      const storedCommentReports = readStoredArray('scrolleats_reported_comments');
      const reportedIdsFromStorage = new Set<number>(
        storedCommentReports.map((r) => Number(r.comment_id ?? r.id))
      );

      fetchedComments = commentsList
        .filter((c: any) => c.content && String(c.content).trim().length > 0)
        .map((c: any) => {
          const backendFlagged =
            Boolean(c.is_flagged) ||
            Boolean(c.is_reported) ||
            Number(c.reports_count ?? 0) > 0 ||
            String(c.status || '').toUpperCase() === 'REPORTED' ||
            reportedIdsFromStorage.has(Number(c.id));

          return {
            id: c.id,
            author_username: c.author_username || 'Użytkownik',
            recipe_id: Number(typeof c.recipe === 'object' ? c.recipe?.id : c.recipe),
            recipe_title: c.recipe_title || `Przepis #${typeof c.recipe === 'object' ? c.recipe?.id : c.recipe}`,
            content: String(c.content),
            created_at: c.created_at ? new Date(c.created_at).toLocaleString('pl-PL') : '—',
            created_at_ts: c.created_at ? Date.parse(c.created_at) || 0 : 0,
            updated_at: c.updated_at ? new Date(c.updated_at).toLocaleString('pl-PL') : undefined,
            updated_at_ts: c.updated_at ? Date.parse(c.updated_at) || 0 : 0,
            is_flagged: backendFlagged,
          };
        });
      setComments(fetchedComments);

      fetchedRecipes = recipesList.map((r: any) => {
        const commentStats = ratingMap.get(Number(r.id));
        const serializerAvg =
          r.average_rating !== null && r.average_rating !== undefined
            ? Number(r.average_rating)
            : 0;

        const finalRating = commentStats
          ? Number((commentStats.sum / commentStats.count).toFixed(1))
          : serializerAvg > 0
          ? Number(serializerAvg.toFixed(1))
          : 0;

        return {
          id: r.id,
          title: r.title || 'Bez tytułu',
          author_username: r.author_username || 'Chef',
          calories: Number(r.calories ?? 0),
          protein: Number(r.protein ?? 0),
          carbs: Number(r.carbs ?? 0),
          fat: Number(r.fat ?? 0),
          prep_time: r.prep_time ?? null,
          difficulty: r.difficulty ?? '',
          rating: finalRating,
          created_at: r.created_at ? new Date(r.created_at).toLocaleString('pl-PL') : '—',
          created_at_ts: r.created_at ? Date.parse(r.created_at) || 0 : 0,
          updated_at: r.updated_at ? new Date(r.updated_at).toLocaleString('pl-PL') : undefined,
          updated_at_ts: r.updated_at ? Date.parse(r.updated_at) || 0 : 0,
          status: r.is_hidden ? 'HIDDEN' : 'PUBLISHED',
        };
      });
      setRecipes(fetchedRecipes);

      if (usersRes.ok) {
        const uData = await usersRes.json();
        const rawUsers = Array.isArray(uData) ? uData : uData.results || [];
        fetchedUsers = rawUsers.map((u: any) => ({
          id: u.id,
          username: u.username || 'user',
          email: u.email || '—',
          role: u.role === 'Admin' || u.role === 'Moderator' ? u.role : 'User',
          recipes_count: Number(u.recipes_count ?? 0),
          comments_count: Number(u.comments_count ?? 0),
          date_joined: u.date_joined || '—',
          date_joined_raw: u.date_joined,
        }));
        setUsers(fetchedUsers);
        setUsersError(null);
      } else if (usersRes.status === 401 || usersRes.status === 403) {
        setUsersError('Brak uprawnień administratora — zaloguj się na konto z is_staff=True.');
      } else if (usersRes.status === 404) {
        setUsersError('Endpoint /api/users/admin/users/ nie jest jeszcze zarejestrowany w urls.py backendu.');
      } else {
        setUsersError(`Błąd pobierania użytkowników z bazy (HTTP ${usersRes.status}).`);
      }
    } catch (err) {
      console.warn('Błąd połączenia z backendem:', err);
      setIsDbConnected(false);
      setUsersError('Nie udało się połączyć z serwerem Django.');
    } finally {
      const mergedLogs = buildSynchronizedAuditLogs(
        fetchedUsers,
        fetchedRecipes,
        fetchedComments,
        latestReports
      );
      setLogs(mergedLogs);
      setLastSync(new Date().toLocaleTimeString('pl-PL'));
      setLoading(false);
    }
  };

  useEffect(() => {
    syncWithBackend();

    const handleStorageOrFocus = () => {
      const latestReports = readAllStoredReports();
      setReports(latestReports);
      setLogs(readStoredAuditLogs());
    };
    const handleCustomAuditEvent = () => {
      setLogs(readStoredAuditLogs());
    };

    window.addEventListener('storage', handleStorageOrFocus);
    window.addEventListener('focus', handleStorageOrFocus);
    window.addEventListener('scrolleats:audit-log', handleCustomAuditEvent);
    return () => {
      window.removeEventListener('storage', handleStorageOrFocus);
      window.removeEventListener('focus', handleStorageOrFocus);
      window.removeEventListener('scrolleats:audit-log', handleCustomAuditEvent);
    };
  }, []);

  const reportedCommentIds = useMemo(() => {
    const ids = new Set<number>();
    reports.forEach((r) => {
      if (r.target_type === 'COMMENT' && r.status === 'PENDING') {
        ids.add(Number(r.target_id));
      }
    });
    return ids;
  }, [reports]);

  const enrichedComments = useMemo(
    () =>
      comments.map((c) => ({
        ...c,
        is_reported: c.is_flagged || reportedCommentIds.has(Number(c.id)),
      })),
    [comments, reportedCommentIds]
  );

  const handleUserSort = (field: UserSortField) => {
    if (userSortField === field) {
      setUserSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setUserSortField(field);
      setUserSortDirection('asc');
    }
  };

  const renderUserSortIcon = (field: UserSortField) => {
    if (userSortField !== field) {
      return <ArrowUpDown size={13} className="sort-icon inactive" />;
    }
    return userSortDirection === 'asc' ? (
      <ArrowUp size={13} className="sort-icon active" />
    ) : (
      <ArrowDown size={13} className="sort-icon active" />
    );
  };

  const handleRecipeSort = (field: Exclude<RecipeSortField, 'calories' | 'protein' | 'fat' | 'carbs'>) => {
    if (recipeSortField === field) {
      setRecipeSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setRecipeSortField(field);
      setRecipeSortDirection(field === 'author_username' ? 'asc' : 'desc');
    }
  };

  const handleRecipeMacroSort = () => {
    const currentIndex = MACRO_SORT_SEQUENCE.findIndex(
      (step) => step.field === recipeSortField && step.dir === recipeSortDirection
    );
    const nextStep = MACRO_SORT_SEQUENCE[(currentIndex + 1) % MACRO_SORT_SEQUENCE.length];
    setRecipeSortField(nextStep.field);
    setRecipeSortDirection(nextStep.dir);
  };

  const renderRecipeSortIcon = (field: Exclude<RecipeSortField, 'calories' | 'protein' | 'fat' | 'carbs'>) => {
    if (recipeSortField !== field) {
      return <ArrowUpDown size={13} className="sort-icon inactive" />;
    }
    return recipeSortDirection === 'asc' ? (
      <ArrowUp size={13} className="sort-icon active" />
    ) : (
      <ArrowDown size={13} className="sort-icon active" />
    );
  };

  const handleCommentSort = (field: CommentSortField) => {
    if (commentSortField === field) {
      setCommentSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setCommentSortField(field);
      setCommentSortDirection(field === 'author_username' ? 'asc' : 'desc');
    }
  };

  const renderCommentSortIcon = (field: CommentSortField) => {
    if (commentSortField !== field) {
      return <ArrowUpDown size={13} className="sort-icon inactive" />;
    }
    return commentSortDirection === 'asc' ? (
      <ArrowUp size={13} className="sort-icon active" />
    ) : (
      <ArrowDown size={13} className="sort-icon active" />
    );
  };

  const activeMacroStep = MACRO_SORT_SEQUENCE.find(
    (step) => step.field === recipeSortField && step.dir === recipeSortDirection
  );

  const toggleUserRole = async (user: AdminUser) => {
    const nextRole = user.role === 'User' ? 'Moderator' : user.role === 'Moderator' ? 'Admin' : 'User';
    const token = localStorage.getItem('access_token');

    try {
      const res = await fetch(`/api/users/admin/users/${user.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ role: nextRole }),
      });

      if (!res.ok) {
        alert(`Nie udało się zmienić roli użytkownika (HTTP ${res.status}).`);
        return;
      }

      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u)));
      appendLog(
        'UPDATE',
        'PROFILE',
        'Edycja profilu',
        `Profil @${user.username} (#${user.id})`,
        `Zmieniono rolę użytkownika z ${user.role} na ${nextRole}`
      );
    } catch {
      alert('Błąd sieci podczas zmiany roli.');
    }
  };

  const deleteUser = async (user: AdminUser) => {
    if (!window.confirm(`Czy na pewno trwale zablokować i usunąć konto @${user.username} (#${user.id}) z bazy danych?`)) return;
    const token = localStorage.getItem('access_token');

    try {
      const res = await fetch(`/api/users/admin/users/${user.id}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || `Nie udało się zablokować konta (HTTP ${res.status}).`);
        return;
      }

      removeStoredProfileReport(user.id, user.username);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setReports((prev) =>
        prev.filter(
          (r) =>
            !(
              r.target_type === 'PROFILE' &&
              (Number(r.target_id) === Number(user.id) || r.target_author === user.username)
            )
        )
      );
      appendLog(
        'DELETE',
        'PROFILE',
        'Usunięcie profilu',
        `Profil @${user.username} (#${user.id})`,
        'Trwale zablokowano i usunięto profil użytkownika z bazy danych'
      );
      syncWithBackend();
    } catch {
      alert('Błąd sieci podczas blokowania konta.');
    }
  };

  const banUserByUsername = async (username: string) => {
    if (!username || username === currentAdmin) {
      alert('Nie możesz zablokować własnego konta.');
      return;
    }

    const foundUser = users.find((u) => u.username === username);
    if (foundUser) {
      await deleteUser(foundUser);
      return;
    }

    if (!window.confirm(`Czy na pewno zablokować i usunąć użytkownika @${username}?`)) return;
    const token = localStorage.getItem('access_token');

    try {
      const res = await fetch('/api/users/admin/users/', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        alert(`Nie udało się pobrać listy użytkowników (HTTP ${res.status}).`);
        return;
      }
      const uData = await res.json();
      const rawUsers = Array.isArray(uData) ? uData : uData.results || [];
      const target = rawUsers.find((u: any) => u.username === username);
      if (!target) {
        alert(`Nie znaleziono użytkownika @${username} w bazie.`);
        return;
      }

      const delRes = await fetch(`/api/users/admin/users/${target.id}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!delRes.ok) {
        const errData = await delRes.json().catch(() => ({}));
        alert(errData.error || `Nie udało się zablokować użytkownika (HTTP ${delRes.status}).`);
        return;
      }

      removeStoredProfileReport(target.id, username);
      appendLog(
        'BAN',
        'PROFILE',
        'Blokada i usunięcie profilu',
        `Profil @${username} (#${target.id})`,
        'Zablokowano i usunięto konto użytkownika z bazy'
      );
      syncWithBackend();
    } catch {
      alert('Błąd sieci podczas blokowania użytkownika.');
    }
  };

  const toggleRecipeVisibility = async (recipe: AdminRecipe) => {
    const nextHidden = recipe.status === 'PUBLISHED';
    const nextStatus = nextHidden ? 'HIDDEN' : 'PUBLISHED';
    const token = localStorage.getItem('access_token');

    try {
      const res = await fetch(`/api/recipes/${recipe.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ is_hidden: nextHidden }),
      });

      if (!res.ok) {
        alert(`Nie udało się zmienić widoczności przepisu (HTTP ${res.status}).`);
        return;
      }

      setRecipes((prev) => prev.map((r) => (r.id === recipe.id ? { ...r, status: nextStatus } : r)));
      appendLog(
        'UPDATE',
        'RECIPE',
        'Edycja przepisu',
        `Przepis #${recipe.id} (${recipe.title})`,
        nextStatus === 'HIDDEN' ? 'Ukryto przepis w feedzie' : 'Przywrócono publikację przepisu'
      );
    } catch {
      alert('Błąd sieci podczas zmiany widoczności przepisu.');
    }
  };

  const deleteRecipe = async (recipe: AdminRecipe) => {
    if (!window.confirm(`Usunąć trwale przepis "${recipe.title}" (#${recipe.id})?`)) return;
    const token = localStorage.getItem('access_token');
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok && res.status !== 204 && res.status !== 404) {
        alert(`Nie udało się usunąć przepisu (HTTP ${res.status}).`);
        return;
      }
    } catch {
      alert('Błąd sieci podczas usuwania przepisu.');
      return;
    }
    removeStoredRecipeReport(recipe.id);
    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    setReports((prev) =>
      prev.filter((r) => !(r.target_type === 'RECIPE' && Number(r.target_id) === Number(recipe.id)))
    );
    appendLog(
      'DELETE',
      'RECIPE',
      'Usunięcie przepisu',
      `Przepis #${recipe.id} (${recipe.title})`,
      `Usunięto przepis autora @${recipe.author_username}`
    );
  };

  const deleteComment = async (comment: AdminComment) => {
    if (!window.confirm(`Usunąć trwale komentarz #${comment.id} autora @${comment.author_username}?`)) return;
    const token = localStorage.getItem('access_token');

    try {
      const res = await fetch(`/api/comments/${comment.id}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok && res.status !== 204 && res.status !== 404) {
        alert(`Nie udało się usunąć komentarza (HTTP ${res.status}).`);
        return;
      }

      removeStoredCommentReport(comment.id);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      setReports((prev) =>
        prev.filter((r) => !(r.target_type === 'COMMENT' && Number(r.target_id) === Number(comment.id)))
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.username === comment.author_username
            ? { ...u, comments_count: Math.max(0, u.comments_count - 1) }
            : u
        )
      );
      appendLog(
        'DELETE',
        'COMMENT',
        'Usunięcie komentarza',
        `Komentarz #${comment.id}`,
        `Usunięto komentarz użytkownika @${comment.author_username} pod przepisem #${comment.recipe_id}`
      );
      syncWithBackend();
    } catch {
      alert('Błąd sieci podczas usuwania komentarza.');
    }
  };

  const handleResolveReport = async (report: ModerationReport, action: 'REMOVE_TARGET' | 'DISMISS') => {
    const token = localStorage.getItem('access_token');
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    if (action === 'DISMISS') {
      const entityType: LogEntityType =
        report.target_type === 'PROFILE'
          ? 'PROFILE'
          : report.target_type === 'RECIPE'
          ? 'RECIPE'
          : 'COMMENT';

      if (report.target_type === 'RECIPE') {
        removeStoredRecipeReport(report.target_id);
      } else if (report.target_type === 'COMMENT') {
        removeStoredCommentReport(report.target_id);
        setComments((prev) =>
          prev.map((c) => (Number(c.id) === Number(report.target_id) ? { ...c, is_flagged: false } : c))
        );
        try {
          await fetch(`/api/comments/${report.target_id}/`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({ is_flagged: false }),
          });
        } catch {
          // ignoruj jeśli backend nie ma pola is_flagged
        }
      } else if (report.target_type === 'PROFILE') {
        removeStoredProfileReport(report.target_id, report.target_author);
      }

      setReports((prev) => prev.filter((r) => r.id !== report.id));
      appendLog(
        'UPDATE',
        entityType,
        'Odrzucenie zgłoszenia',
        `Zgłoszenie #${report.id} (${report.target_title})`,
        `Odrzucono zgłoszenie dla ${report.target_title}`
      );
      return;
    }

    try {
      if (report.target_type === 'RECIPE') {
        if (report.target_id > 0) {
          const res = await fetch(`/api/recipes/${report.target_id}/`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!res.ok && res.status !== 204 && res.status !== 404) {
            alert(`Nie udało się usunąć przepisu z bazy (HTTP ${res.status}).`);
            return;
          }
        }
        removeStoredRecipeReport(report.target_id);
        setRecipes((prev) => prev.filter((r) => Number(r.id) !== Number(report.target_id)));
        appendLog(
          'DELETE',
          'RECIPE',
          'Usunięcie przepisu',
          `Przepis #${report.target_id} (${report.target_title})`,
          `Usunięto przepis po zgłoszeniu (${report.reason_badge})`
        );
      } else if (report.target_type === 'COMMENT') {
        if (report.target_id > 0) {
          const res = await fetch(`/api/comments/${report.target_id}/`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!res.ok && res.status !== 204 && res.status !== 404) {
            alert(`Nie udało się usunąć komentarza z bazy (HTTP ${res.status}).`);
            return;
          }
        }
        removeStoredCommentReport(report.target_id);
        setComments((prev) => prev.filter((c) => Number(c.id) !== Number(report.target_id)));
        appendLog(
          'DELETE',
          'COMMENT',
          'Usunięcie komentarza',
          `Komentarz #${report.target_id}`,
          `Usunięto komentarz po zgłoszeniu (${report.reason_badge})`
        );
      } else if (report.target_type === 'PROFILE') {
        let userIdToDelete = Number(report.target_id);
        if (userIdToDelete <= 0 && report.target_author) {
          const matchedUser = users.find((u) => u.username === report.target_author);
          if (matchedUser) {
            userIdToDelete = matchedUser.id;
          }
        }

        if (userIdToDelete > 0) {
          const res = await fetch(`/api/users/admin/users/${userIdToDelete}/`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!res.ok && res.status !== 204 && res.status !== 404) {
            const errData = await res.json().catch(() => ({}));
            alert(errData.error || `Nie udało się usunąć konta z bazy (HTTP ${res.status}).`);
            return;
          }
        }

        removeStoredProfileReport(userIdToDelete, report.target_author);
        setUsers((prev) =>
          prev.filter(
            (u) => Number(u.id) !== userIdToDelete && u.username !== report.target_author
          )
        );
        appendLog(
          'DELETE',
          'PROFILE',
          'Usunięcie profilu',
          `Profil ${report.target_title}`,
          `Usunięto profil po zgłoszeniu (${report.reason_badge})`
        );
      }
    } catch {
      alert('Błąd sieci podczas wykonywania akcji moderacyjnej.');
      return;
    }

    setReports((prev) => prev.filter((r) => r.id !== report.id));
  };

  const exportUsersExcel = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadExcelWorkbook(
      `scrolleats_users_${dateStamp}.xls`,
      'Uzytkownicy',
      ['ID', 'Username', 'Email', 'Role', 'Recipes', 'Comments', 'DateJoined'],
      filteredUsers.map((u) => [
        u.id,
        u.username,
        u.email,
        u.role,
        u.recipes_count,
        u.comments_count,
        u.date_joined,
      ])
    );
  };

  const exportRecipesExcel = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadExcelWorkbook(
      `scrolleats_recipes_${dateStamp}.xls`,
      'Przepisy',
      ['ID', 'Title', 'Author', 'Calories', 'Protein', 'Fat', 'Carbs', 'PrepTime', 'Difficulty', 'Rating', 'CreatedAt', 'Status'],
      filteredRecipes.map((r) => [
        r.id,
        r.title,
        r.author_username,
        r.calories,
        r.protein,
        r.fat,
        r.carbs,
        r.prep_time ?? '',
        r.difficulty,
        r.rating,
        r.created_at,
        r.status,
      ])
    );
  };

  const exportCommentsExcel = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadExcelWorkbook(
      `scrolleats_comments_${dateStamp}.xls`,
      'Komentarze',
      ['ID', 'Author', 'RecipeID', 'RecipeTitle', 'Content', 'CreatedAt', 'Status'],
      filteredComments.map((c) => [
        c.id,
        c.author_username,
        c.recipe_id,
        c.recipe_title,
        c.content,
        c.created_at,
        c.is_reported ? 'REPORTED' : 'OK',
      ])
    );
  };

  const exportLogsJSON = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scrolleats_audit_logs_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredUsers = useMemo(() => {
    const filtered = users.filter((u) => {
      const matchesQuery =
        (u.username || '').toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(userSearch.toLowerCase()) ||
        String(u.id).includes(userSearch);
      const matchesRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
      return matchesQuery && matchesRole;
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;

      switch (userSortField) {
        case 'id':
        case 'recipes_count':
        case 'comments_count':
          comparison = a[userSortField] - b[userSortField];
          break;
        case 'username':
          comparison = (a.username || '').localeCompare(b.username || '', 'pl', { sensitivity: 'base' });
          break;
        case 'role':
          comparison = (a.role || '').localeCompare(b.role || '', 'pl', { sensitivity: 'base' });
          break;
        case 'date_joined': {
          const timeA = Date.parse(a.date_joined) || 0;
          const timeB = Date.parse(b.date_joined) || 0;
          comparison = timeA !== timeB ? timeA - timeB : (a.date_joined || '').localeCompare(b.date_joined || '');
          break;
        }
      }

      return userSortDirection === 'asc' ? comparison : -comparison;
    });
  }, [users, userSearch, userRoleFilter, userSortField, userSortDirection]);

  const filteredRecipes = useMemo(() => {
    const filtered = recipes.filter(
      (r) =>
        (r.title || '').toLowerCase().includes(recipeSearch.toLowerCase()) ||
        (r.author_username || '').toLowerCase().includes(recipeSearch.toLowerCase()) ||
        String(r.id).includes(recipeSearch)
    );

    return [...filtered].sort((a, b) => {
      let comparison = 0;

      switch (recipeSortField) {
        case 'id':
        case 'calories':
        case 'protein':
        case 'fat':
        case 'carbs':
        case 'rating':
          comparison = a[recipeSortField] - b[recipeSortField];
          break;
        case 'author_username':
          comparison = (a.author_username || '').localeCompare(b.author_username || '', 'pl', { sensitivity: 'base' });
          break;
        case 'created_at':
          comparison = a.created_at_ts - b.created_at_ts;
          break;
      }

      return recipeSortDirection === 'asc' ? comparison : -comparison;
    });
  }, [recipes, recipeSearch, recipeSortField, recipeSortDirection]);

  const filteredComments = useMemo(() => {
    const query = commentSearch.toLowerCase();
    const filtered = enrichedComments.filter((c) => {
      const matchesSearch =
        (c.content || '').toLowerCase().includes(query) ||
        (c.author_username || '').toLowerCase().includes(query) ||
        (c.recipe_title || '').toLowerCase().includes(query) ||
        String(c.id).includes(query) ||
        String(c.recipe_id).includes(query);

      const matchesStatus =
        commentStatusFilter === 'ALL' ||
        (commentStatusFilter === 'REPORTED' && c.is_reported) ||
        (commentStatusFilter === 'OK' && !c.is_reported);

      return matchesSearch && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;

      switch (commentSortField) {
        case 'id':
        case 'recipe_id':
          comparison = a[commentSortField] - b[commentSortField];
          break;
        case 'author_username':
          comparison = (a.author_username || '').localeCompare(b.author_username || '', 'pl', {
            sensitivity: 'base',
          });
          break;
        case 'created_at':
          comparison = a.created_at_ts - b.created_at_ts;
          break;
        case 'status': {
          const statusA = a.is_reported ? 1 : 0;
          const statusB = b.is_reported ? 1 : 0;
          comparison = statusA - statusB;
          break;
        }
      }

      return commentSortDirection === 'asc' ? comparison : -comparison;
    });
  }, [enrichedComments, commentSearch, commentStatusFilter, commentSortField, commentSortDirection]);

  const filteredReports = useMemo(
    () => reports.filter((r) => reportFilter === 'ALL' || r.target_type === reportFilter),
    [reports, reportFilter]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.toLowerCase().trim();
    return logs.filter((l) => {
      const matchesAction = logActionFilter === 'ALL' || l.action === logActionFilter;
      const matchesEntity = logEntityFilter === 'ALL' || l.entity_type === logEntityFilter;
      const matchesSearch =
        !q ||
        (l.actor || '').toLowerCase().includes(q) ||
        (l.target || '').toLowerCase().includes(q) ||
        (l.action_label || '').toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q);
      return matchesAction && matchesEntity && matchesSearch;
    });
  }, [logs, logActionFilter, logEntityFilter, logSearch]);

  const recipeReports = reports.filter((r) => r.target_type === 'RECIPE');
  const commentReports = reports.filter((r) => r.target_type === 'COMMENT');
  const profileReports = reports.filter((r) => r.target_type === 'PROFILE');
  const reportedCommentsCount = enrichedComments.filter((c) => c.is_reported).length;

  const getTargetLinkTooltip = (rep: ModerationReport) => {
    if (rep.target_type === 'RECIPE') return 'Przejdź do zgłoszonego przepisu';
    if (rep.target_type === 'PROFILE') return 'Przejdź do zgłoszonego profilu';
    return 'Przejdź do przepisu ze zgłoszonym komentarzem';
  };

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-brand-title">ScrollEats</span>
          <span className="admin-brand-sub">ADMIN CONSOLE</span>
        </div>

        <nav className="admin-nav">
          <button
            className={`admin-nav-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <LayoutDashboard size={18} />
            <span>Podgląd</span>
          </button>

          <button
            className={`admin-nav-item ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <Users size={18} />
            <span>Użytkownicy</span>
          </button>

          <button
            className={`admin-nav-item ${activeTab === 'recipes' ? 'active' : ''}`}
            onClick={() => setActiveTab('recipes')}
          >
            <Utensils size={18} />
            <span>Przepisy</span>
          </button>

          <button
            className={`admin-nav-item ${activeTab === 'comments' ? 'active' : ''}`}
            onClick={() => setActiveTab('comments')}
          >
            <MessageSquare size={18} />
            <span>Komentarze</span>
          </button>

          <button
            className={`admin-nav-item ${activeTab === 'moderation' ? 'active' : ''}`}
            onClick={() => setActiveTab('moderation')}
          >
            <ShieldAlert size={18} />
            <span>Zgłoszenia</span>
            {reports.length > 0 && <span className="nav-badge-alert">{reports.length}</span>}
          </button>

          <button
            className={`admin-nav-item ${activeTab === 'logs' ? 'active' : ''}`}
            onClick={() => setActiveTab('logs')}
          >
            <ScrollText size={18} />
            <span>Logi systemowe</span>
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <div
            className="db-status-indicator"
            title={
              isDbConnected
                ? 'Połączono z bazą PostgreSQL / Django API'
                : 'Brak połączenia z bazą danych lub serwerem Django'
            }
          >
            <span className={isDbConnected ? 'status-dot-live' : 'status-dot-offline'}></span>
            <span>PostgreSQL / Django API</span>
          </div>
          <button className="btn-back-app" onClick={() => navigate('/')}>
            ← Wróć do aplikacji
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <h1 className="admin-page-title">
              {activeTab === 'overview' && 'Centrum dowodzenia platformą ScrollEats'}
              {activeTab === 'users' && 'Baza Danych: Użytkownicy (auth_user)'}
              {activeTab === 'recipes' && 'Baza Danych: Przepisy (recipes_recipe)'}
              {activeTab === 'comments' && 'Baza Danych: Komentarze (recipes_comment)'}
              {activeTab === 'moderation' && 'Kolejka Zgłoszeń i Moderacji'}
              {activeTab === 'logs' && 'Dziennik Zdarzeń i Rejestr Audytowy'}
            </h1>
            <p className="admin-sync-info">Ostatnia synchronizacja z bazą: {lastSync}</p>
          </div>

          <div className="admin-topbar-actions">
            <button className="btn-admin-secondary" onClick={syncWithBackend} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              <span>Odśwież bazę</span>
            </button>
            <button className="btn-admin-primary" onClick={exportLogsJSON}>
              <Download size={15} />
              <span>Eksportuj raport</span>
            </button>
          </div>
        </header>

        {activeTab === 'overview' && (
          <div className="admin-overview-stack">
            <section className="kpi-grid">
              <div className="kpi-card" onClick={() => setActiveTab('users')}>
                <div className="kpi-header">
                  <span>UŻYTKOWNICY</span>
                  <Users size={16} className="kpi-icon" />
                </div>
                <div className="kpi-value">{users.length}</div>
                <div className="kpi-sub">
                  <p>Admini / Mod: {users.filter((u) => u.role !== 'User').length}</p>
                  <p>Zwykli użytkownicy: {users.filter((u) => u.role === 'User').length}</p>
                </div>
              </div>

              <div className="kpi-card" onClick={() => setActiveTab('recipes')}>
                <div className="kpi-header">
                  <span>PRZEPISY W BAZIE</span>
                  <Utensils size={16} className="kpi-icon" />
                </div>
                <div className="kpi-value">{recipes.length}</div>
                <div className="kpi-sub">
                  Opublikowane: {recipes.filter((r) => r.status === 'PUBLISHED').length}
                </div>
              </div>

              <div className="kpi-card" onClick={() => setActiveTab('comments')}>
                <div className="kpi-header">
                  <span>KOMENTARZE</span>
                  <MessageSquare size={16} className="kpi-icon" />
                </div>
                <div className="kpi-value">{enrichedComments.length}</div>
                <div className="kpi-sub">
                  Zgłoszone: {reportedCommentsCount}
                </div>
              </div>

              <div className="kpi-card alert" onClick={() => setActiveTab('moderation')}>
                <div className="kpi-header">
                  <span>DO MODERACJI</span>
                  <ShieldAlert size={16} className="kpi-icon-alert" />
                </div>
                <div className="kpi-value">{reports.length}</div>
                <div className="kpi-sub">
                  <p>Przepisy: {recipeReports.length}</p>
                  <p>Komentarze: {commentReports.length}</p>
                  <p>Profile: {profileReports.length}</p>
                </div>
              </div>

              <div className="kpi-card" onClick={() => setActiveTab('logs')}>
                <div className="kpi-header">
                  <span>ZDARZENIA AUDYTU</span>
                  <ScrollText size={16} className="kpi-icon" />
                </div>
                <div className="kpi-value">{logs.length}</div>
                <div className="kpi-sub">Rejestr zmian i moderacji</div>
              </div>
            </section>

            <section className="admin-panel-box">
              <div className="box-header">
                <div>
                  <h2>
                    <AlertTriangle size={18} className="inline-icon-warn" /> Aktywna Kolejka Zgłoszeń
                  </h2>
                  <p>Najnowsze zgłoszenia wymagające decyzji moderatora</p>
                </div>
                <button className="btn-link-more" onClick={() => setActiveTab('moderation')}>
                  Pełna kolejka ({reports.length}) <ArrowUpRight size={15} />
                </button>
              </div>

              <div className="moderation-columns-3">
                <div className="mod-col">
                  <div className="mod-col-title">
                    <span className="dot-red"></span> ZGŁOSZONE PRZEPISY ({recipeReports.length})
                  </div>
                  {recipeReports.length === 0 ? (
                    <div className="empty-mod-box">Brak zgłoszonych przepisów</div>
                  ) : (
                    recipeReports.slice(0, 2).map((rep) => (
                      <div key={rep.id} className="report-card">
                        <div className="report-card-top">
                          <span className="report-time">{rep.created_at}</span>
                        </div>
                        <h4
                          className="report-title-link"
                          title={getTargetLinkTooltip(rep)}
                          onClick={() => handleNavigateToReportTarget(rep)}
                        >
                          {rep.target_title}
                        </h4>
                        <div className="report-meta">
                          <div>Autor: @{rep.target_author}</div>
                          <div>Zgłoszeń: {rep.reports_count}</div>
                        </div>
                        <p className="report-desc">{rep.description}</p>
                        <div className="report-actions">
                          <button
                            className="btn-danger-sm"
                            onClick={() => handleResolveReport(rep, 'REMOVE_TARGET')}
                          >
                            Usuń przepis
                          </button>
                          <button
                            className="btn-ghost-sm"
                            onClick={() => handleResolveReport(rep, 'DISMISS')}
                          >
                            Odrzuć
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mod-col">
                  <div className="mod-col-title">
                    <span className="dot-yellow"></span> ZGŁOSZONE KOMENTARZE ({commentReports.length})
                  </div>
                  {commentReports.length === 0 ? (
                    <div className="empty-mod-box">Brak zgłoszonych komentarzy</div>
                  ) : (
                    commentReports.slice(0, 2).map((rep) => (
                      <div key={rep.id} className="report-card">
                        <div className="report-card-top">
                          <span className="report-type-tag">{rep.target_type}</span>
                          <span className="report-time">{rep.created_at}</span>
                        </div>
                        <h4
                          className="report-title-link"
                          title={getTargetLinkTooltip(rep)}
                          onClick={() => handleNavigateToReportTarget(rep)}
                        >
                          {rep.target_title}
                        </h4>
                        <div className="report-meta">
                          <div>Dotyczy: @{rep.target_author}</div>
                          <div>Zgłosił: {rep.reported_by} ({rep.reports_count}x)</div>
                        </div>
                        <p className="report-desc">{rep.description}</p>
                        <div className="report-actions">
                          <button
                            className="btn-danger-sm"
                            onClick={() => handleResolveReport(rep, 'REMOVE_TARGET')}
                          >
                            Usuń komentarz
                          </button>
                          <button
                            className="btn-ghost-sm"
                            onClick={() => handleResolveReport(rep, 'DISMISS')}
                          >
                            Ignoruj
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mod-col">
                  <div className="mod-col-title">
                    <span className="dot-green"></span> ZGŁOSZONE PROFILE ({profileReports.length})
                  </div>
                  {profileReports.length === 0 ? (
                    <div className="empty-mod-box">Brak zgłoszonych profili</div>
                  ) : (
                    profileReports.slice(0, 2).map((rep) => (
                      <div key={rep.id} className="report-card">
                        <div className="report-card-top">
                          <span className="report-time">{rep.created_at}</span>
                        </div>
                        <h4
                          className="report-title-link"
                          title={getTargetLinkTooltip(rep)}
                          onClick={() => handleNavigateToReportTarget(rep)}
                        >
                          {rep.target_title}
                        </h4>
                        <div className="report-meta">
                          <div>Dotyczy: @{rep.target_author}</div>
                          <div>Zgłosił: {rep.reported_by} ({rep.reports_count}x)</div>
                        </div>
                        <p className="report-desc">{rep.description}</p>
                        <div className="report-actions">
                          <button
                            className="btn-danger-sm"
                            onClick={() => handleResolveReport(rep, 'REMOVE_TARGET')}
                          >
                            Usuń konto
                          </button>
                          <button
                            className="btn-ghost-sm"
                            onClick={() => handleResolveReport(rep, 'DISMISS')}
                          >
                            Odrzuć
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="admin-panel-box">
              <div className="box-header">
                <div>
                  <h2>Eksplorator Bazy Użytkowników (Podgląd)</h2>
                  <p>Ostatnio zarejestrowani użytkownicy w tabeli auth_user</p>
                </div>
                <button className="btn-link-more" onClick={() => setActiveTab('users')}>
                  Zobacz wszystkich ({users.length}) <ArrowUpRight size={15} />
                </button>
              </div>

              {usersError ? (
                <div className="empty-mod-box">{usersError}</div>
              ) : (
                <div className="sql-table-wrapper">
                  <table className="sql-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>UŻYTKOWNIK / EMAIL</th>
                        <th>ROLA</th>
                        <th>PRZEPISY</th>
                        <th>KOMENTARZE</th>
                        <th>REJESTRACJA</th>
                        <th>AKCJE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.slice(0, 4).map((u) => (
                        <tr key={u.id}>
                          <td className="mono-id">#{u.id}</td>
                          <td>
                            <div className="user-cell">
                              <strong>@{u.username}</strong>
                              <span>{u.email}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`role-pill role-${(u.role || 'User').toLowerCase()}`}>
                              {u.role || 'User'}
                            </span>
                          </td>
                          <td className="mono-num">{u.recipes_count}</td>
                          <td className="mono-num">{u.comments_count}</td>
                          <td>{u.date_joined}</td>
                          <td>
                            <button
                              className="btn-table-icon"
                              title="Zmień rolę (User / Moderator / Admin)"
                              onClick={() => toggleUserRole(u)}
                            >
                              <Shield size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="overview-bottom-grid">
              <section className="admin-panel-box">
                <div className="box-header">
                  <div>
                    <h2>Ostatnie Przepisy w Bazie</h2>
                    <p>Podgląd tabeli recipes_recipe</p>
                  </div>
                  <button className="btn-link-more" onClick={() => setActiveTab('recipes')}>
                    Wszystkie ({recipes.length}) <ArrowUpRight size={15} />
                  </button>
                </div>
                <div className="sql-table-wrapper">
                  <table className="sql-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>TYTUŁ</th>
                        <th>AUTOR</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recipes.slice(0, 4).map((r) => (
                        <tr key={r.id}>
                          <td className="mono-id">#{r.id}</td>
                          <td>{r.title}</td>
                          <td>@{r.author_username}</td>
                          <td>
                            <span className={`status-pill ${r.status === 'PUBLISHED' ? 'active' : 'hidden'}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="admin-panel-box">
                <div className="box-header">
                  <div>
                    <h2>Ostatnie Logi Audytowe</h2>
                    <p>Kto co dodał, edytował, usunął lub zgłosił</p>
                  </div>
                  <button className="btn-link-more" onClick={() => setActiveTab('logs')}>
                    Pełny dziennik <ArrowUpRight size={15} />
                  </button>
                </div>
                <div className="logs-list compact">
                  {logs.slice(0, 4).map((log) => (
                    <div key={log.id} className="log-row">
                      <span className="log-time">{log.timestamp}</span>
                      <span className={`log-badge log-${(log.action || 'UPDATE').toLowerCase()}`}>
                        {log.action}
                      </span>
                      <span className="log-category-tag">{log.action_label}</span>
                      <span className="log-text">
                        <strong>@{log.actor}</strong> → {log.target}: {log.details}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <section className="admin-panel-box">
            <div className="table-toolbar">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Szukaj po ID, nicku lub adresie e-mail..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>

              <div className="toolbar-right">
                <select
                  className="admin-select"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as any)}
                >
                  <option value="ALL">Rola: Wszystkie</option>
                  <option value="Admin">Admin</option>
                  <option value="Moderator">Moderator</option>
                  <option value="User">User</option>
                </select>

                <button className="btn-admin-secondary" onClick={exportUsersExcel} disabled={filteredUsers.length === 0}>
                  <Download size={15} /> Eksport Excel
                </button>
              </div>
            </div>

            {usersError ? (
              <div className="empty-mod-box">{usersError}</div>
            ) : filteredUsers.length === 0 ? (
              <div className="empty-mod-box">Brak użytkowników spełniających kryteria.</div>
            ) : (
              <div className="sql-table-wrapper">
                <table className="sql-table">
                  <thead>
                    <tr>
                      <th
                        className={`sortable-th ${userSortField === 'id' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('id')}
                      >
                        <span className="th-sort-content">
                          ID {renderUserSortIcon('id')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${userSortField === 'username' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('username')}
                      >
                        <span className="th-sort-content">
                          USERNAME / EMAIL {renderUserSortIcon('username')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${userSortField === 'role' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('role')}
                      >
                        <span className="th-sort-content">
                          ROLE {renderUserSortIcon('role')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${userSortField === 'recipes_count' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('recipes_count')}
                      >
                        <span className="th-sort-content">
                          RECIPES_COUNT {renderUserSortIcon('recipes_count')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${userSortField === 'comments_count' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('comments_count')}
                      >
                        <span className="th-sort-content">
                          COMMENTS_COUNT {renderUserSortIcon('comments_count')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${userSortField === 'date_joined' ? 'sorted' : ''}`}
                        onClick={() => handleUserSort('date_joined')}
                      >
                        <span className="th-sort-content">
                          DATE_JOINED {renderUserSortIcon('date_joined')}
                        </span>
                      </th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="mono-id">#{u.id}</td>
                        <td>
                          <div className="user-cell">
                            <strong>@{u.username}</strong>
                            <span>{u.email}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`role-pill role-${(u.role || 'User').toLowerCase()}`}>
                            {u.role || 'User'}
                          </span>
                        </td>
                        <td className="mono-num">{u.recipes_count}</td>
                        <td className="mono-num">{u.comments_count}</td>
                        <td>{u.date_joined}</td>
                        <td>
                          <div className="table-actions-cell">
                            <button
                              className="btn-table-icon"
                              title="Zmień rolę (User / Moderator / Admin)"
                              onClick={() => toggleUserRole(u)}
                            >
                              <Shield size={15} />
                            </button>
                            <button
                              className="btn-table-icon danger"
                              title="Zablokuj / usuń konto z bazy"
                              onClick={() => deleteUser(u)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'recipes' && (
          <section className="admin-panel-box">
            <div className="table-toolbar">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Szukaj po ID, tytule lub autorze..."
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                />
              </div>

              <div className="toolbar-right">
                <button className="btn-admin-secondary" onClick={exportRecipesExcel} disabled={filteredRecipes.length === 0}>
                  <Download size={15} /> Eksport Excel
                </button>
              </div>
            </div>

            {filteredRecipes.length === 0 ? (
              <div className="empty-mod-box">Brak przepisów w bazie danych.</div>
            ) : (
              <div className="sql-table-wrapper">
                <table className="sql-table">
                  <thead>
                    <tr>
                      <th
                        className={`sortable-th ${recipeSortField === 'id' ? 'sorted' : ''}`}
                        onClick={() => handleRecipeSort('id')}
                      >
                        <span className="th-sort-content">
                          ID {renderRecipeSortIcon('id')}
                        </span>
                      </th>
                      <th>TITLE</th>
                      <th
                        className={`sortable-th ${recipeSortField === 'author_username' ? 'sorted' : ''}`}
                        onClick={() => handleRecipeSort('author_username')}
                      >
                        <span className="th-sort-content">
                          AUTHOR {renderRecipeSortIcon('author_username')}
                        </span>
                      </th>
                      <th
                        className={`macros-col sortable-th ${activeMacroStep ? 'sorted' : ''}`}
                        onClick={handleRecipeMacroSort}
                        title="Klikaj kolejno: K ↓, K ↑, P ↓, P ↑, F ↓, F ↑, C ↓, C ↑"
                      >
                        <span className="th-sort-content">
                          {activeMacroStep ? `MACROS (${activeMacroStep.label})` : 'MACROS (K / P / F / C)'}
                          {!activeMacroStep && <ArrowUpDown size={13} className="sort-icon inactive" />}
                        </span>
                      </th>
                      <th>TIME</th>
                      <th>DIFF</th>
                      <th
                        className={`sortable-th ${recipeSortField === 'rating' ? 'sorted' : ''}`}
                        onClick={() => handleRecipeSort('rating')}
                      >
                        <span className="th-sort-content">
                          RATING {renderRecipeSortIcon('rating')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${recipeSortField === 'created_at' ? 'sorted' : ''}`}
                        onClick={() => handleRecipeSort('created_at')}
                      >
                        <span className="th-sort-content">
                          CREATED_AT {renderRecipeSortIcon('created_at')}
                        </span>
                      </th>
                      <th>STATUS</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecipes.map((r) => (
                      <tr key={r.id}>
                        <td className="mono-id">#{r.id}</td>
                        <td>
                          <strong>{r.title}</strong>
                        </td>
                        <td>@{r.author_username}</td>
                        <td className="mono-num macros-cell">
                          <div className="macros-stack">
                            <strong>{r.calories}k</strong>
                            <span>
                              {r.protein}p / {r.fat}f / {r.carbs}c
                            </span>
                          </div>
                        </td>
                        <td className="mono-num">{r.prep_time != null ? r.prep_time : '—'}</td>
                        <td title={r.difficulty || undefined}>{formatDifficultyShort(r.difficulty)}</td>
                        <td className="rating-cell">★ {r.rating > 0 ? r.rating.toFixed(1) : 'New'}</td>
                        <td>{r.created_at}</td>
                        <td>
                          <span className={`status-pill ${r.status === 'PUBLISHED' ? 'active' : 'hidden'}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>
                          <div className="table-actions-cell">
                            <button
                              className="btn-table-icon"
                              title="Otwórz przepis"
                              onClick={() => navigate(`/recipes/${r.id}`)}
                            >
                              <ArrowUpRight size={15} />
                            </button>
                            <button
                              className="btn-table-icon"
                              title={r.status === 'PUBLISHED' ? 'Ukryj przepis' : 'Opublikuj przepis'}
                              onClick={() => toggleRecipeVisibility(r)}
                            >
                              {r.status === 'PUBLISHED' ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                            <button
                              className="btn-table-icon danger"
                              title="Usuń przepis z bazy"
                              onClick={() => deleteRecipe(r)}
                            >
                              <Trash2 size={15} />
                            </button>
                            {r.author_username && r.author_username !== currentAdmin && (
                              <button
                                className="btn-table-icon danger"
                                title={`Zablokuj twórcę przepisu (@${r.author_username})`}
                                onClick={() => banUserByUsername(r.author_username)}
                              >
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'comments' && (
          <section className="admin-panel-box">
            <div className="table-toolbar">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Szukaj w treści komentarza, po ID, autorze lub przepisie..."
                  value={commentSearch}
                  onChange={(e) => setCommentSearch(e.target.value)}
                />
              </div>

              <div className="toolbar-right">
                <select
                  className="admin-select"
                  value={commentStatusFilter}
                  onChange={(e) => setCommentStatusFilter(e.target.value as any)}
                >
                  <option value="ALL">Status: Wszystkie</option>
                  <option value="REPORTED">Reported ({reportedCommentsCount})</option>
                  <option value="OK">OK</option>
                </select>

                <button
                  className="btn-admin-secondary"
                  onClick={exportCommentsExcel}
                  disabled={filteredComments.length === 0}
                >
                  <Download size={15} /> Eksport Excel
                </button>
              </div>
            </div>

            {filteredComments.length === 0 ? (
              <div className="empty-mod-box">Brak komentarzy w bazie danych.</div>
            ) : (
              <div className="sql-table-wrapper">
                <table className="sql-table">
                  <thead>
                    <tr>
                      <th
                        className={`sortable-th ${commentSortField === 'id' ? 'sorted' : ''}`}
                        onClick={() => handleCommentSort('id')}
                      >
                        <span className="th-sort-content">
                          ID {renderCommentSortIcon('id')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${commentSortField === 'author_username' ? 'sorted' : ''}`}
                        onClick={() => handleCommentSort('author_username')}
                      >
                        <span className="th-sort-content">
                          AUTHOR {renderCommentSortIcon('author_username')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${commentSortField === 'recipe_id' ? 'sorted' : ''}`}
                        onClick={() => handleCommentSort('recipe_id')}
                      >
                        <span className="th-sort-content">
                          RECIPE_ID / TITLE {renderCommentSortIcon('recipe_id')}
                        </span>
                      </th>
                      <th>CONTENT</th>
                      <th
                        className={`sortable-th ${commentSortField === 'created_at' ? 'sorted' : ''}`}
                        onClick={() => handleCommentSort('created_at')}
                      >
                        <span className="th-sort-content">
                          CREATED_AT {renderCommentSortIcon('created_at')}
                        </span>
                      </th>
                      <th
                        className={`sortable-th ${commentSortField === 'status' ? 'sorted' : ''}`}
                        onClick={() => handleCommentSort('status')}
                      >
                        <span className="th-sort-content">
                          STATUS {renderCommentSortIcon('status')}
                        </span>
                      </th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComments.map((c) => (
                      <tr key={c.id}>
                        <td className="mono-id">#{c.id}</td>
                        <td>@{c.author_username}</td>
                        <td>
                          <span className="mono-id">#{c.recipe_id}</span> {c.recipe_title}
                        </td>
                        <td className="comment-content-cell">{c.content}</td>
                        <td>{c.created_at}</td>
                        <td>
                          {c.is_reported ? (
                            <span className="status-pill banned">REPORTED</span>
                          ) : (
                            <span className="status-pill active">OK</span>
                          )}
                        </td>
                        <td>
                          <div className="table-actions-cell">
                            <button
                              className="btn-table-icon"
                              title="Otwórz przepis"
                              onClick={() => navigate(`/recipes/${c.recipe_id}`)}
                            >
                              <ArrowUpRight size={15} />
                            </button>
                            <button
                              className="btn-table-icon danger"
                              title="Usuń komentarz z bazy"
                              onClick={() => deleteComment(c)}
                            >
                              <Trash2 size={15} />
                            </button>
                            {c.author_username && c.author_username !== currentAdmin && (
                              <button
                                className="btn-table-icon danger"
                                title={`Zablokuj twórcę komentarza (@${c.author_username})`}
                                onClick={() => banUserByUsername(c.author_username)}
                              >
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'moderation' && (
          <section className="admin-panel-box">
            <div className="table-toolbar">
              <div className="filter-pills-row">
                {(
                  [
                    { key: 'ALL', label: `Wszystkie (${reports.length})` },
                    { key: 'RECIPE', label: `Przepisy (${recipeReports.length})` },
                    { key: 'COMMENT', label: `Komentarze (${commentReports.length})` },
                    { key: 'PROFILE', label: `Profile (${profileReports.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    className={`filter-pill ${reportFilter === item.key ? 'active' : ''}`}
                    onClick={() => setReportFilter(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <div className="empty-mod-box">Brak aktywnych zgłoszeń w tej kategorii.</div>
            ) : (
              <div className="moderation-grid-full">
                {filteredReports.map((rep) => (
                  <div key={rep.id} className="report-card">
                    <div className="report-card-top">
                      <span className="report-type-tag">{rep.target_type}</span>
                      <span className="report-time">{rep.created_at}</span>
                    </div>
                    <h4
                      className="report-title-link"
                      title={getTargetLinkTooltip(rep)}
                      onClick={() => handleNavigateToReportTarget(rep)}
                    >
                      {rep.target_title}
                    </h4>
                    <div className="report-meta">
                      <div>Dotyczy: @{rep.target_author}</div>
                      <div>Zgłosił: {rep.reported_by} ({rep.reports_count}x)</div>
                    </div>
                    <p className="report-desc">{rep.description}</p>
                    <div className="report-actions">
                      <button
                        className="btn-danger-sm"
                        onClick={() => handleResolveReport(rep, 'REMOVE_TARGET')}
                      >
                        {rep.target_type === 'PROFILE' ? 'Usuń konto' : 'Usuń z bazy'}
                      </button>
                      <button
                        className="btn-ghost-sm"
                        onClick={() => handleResolveReport(rep, 'DISMISS')}
                      >
                        Odrzuć zgłoszenie
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'logs' && (
          <section className="admin-panel-box">
            <div className="table-toolbar">
              <div className="filter-pills-row">
                {(['ALL', 'CREATE', 'UPDATE', 'DELETE', 'REPORT', 'BAN'] as const).map((act) => (
                  <button
                    key={act}
                    className={`filter-pill ${logActionFilter === act ? 'active' : ''}`}
                    onClick={() => setLogActionFilter(act)}
                  >
                    {act === 'ALL' ? 'Wszystkie' : act}
                  </button>
                ))}
              </div>

              <div className="toolbar-right">
                <select
                  className="admin-select"
                  value={logEntityFilter}
                  onChange={(e) => setLogEntityFilter(e.target.value as any)}
                >
                  <option value="ALL">Obiekt: Wszystkie</option>
                  <option value="PROFILE">Profile</option>
                  <option value="RECIPE">Przepisy</option>
                  <option value="COMMENT">Komentarze</option>
                  <option value="MODERATION">Moderacja</option>
                </select>

                <div className="admin-search-box small">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Szukaj w logach..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                  />
                </div>
                <button className="btn-admin-secondary" onClick={exportLogsJSON}>
                  <Download size={15} /> JSON
                </button>
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="empty-mod-box">Brak wpisów w dzienniku spełniających kryteria.</div>
            ) : (
              <div className="logs-list">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="log-row">
                    <span className="log-time">{log.timestamp}</span>
                    <span className={`log-badge log-${(log.action || 'UPDATE').toLowerCase()}`}>
                      {log.action}
                    </span>
                    <span className="log-category-tag">{log.action_label}</span>
                    <span className="log-text">
                      <strong>@{log.actor}</strong> · <span className="log-target">{log.target}</span> —{' '}
                      {log.details}
                    </span>
                    <span className="log-ip">IP: {log.ip_address}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default AdminPanel;