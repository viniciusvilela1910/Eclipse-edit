import {
  AdminAnnouncement,
  AdminExclusivePreset,
  AdminSiteConfig,
  CollabAccessRequest,
  CollabHistoryEntry,
  CollabInvite,
  CollabParticipant,
  CollabReport,
  CollabRole,
  FeatureFlags,
  MediaAsset,
  Project,
} from '../types/editor';

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  smartPresetsEnabled: true,
  animatedMasksEnabled: true,
  advancedAudioEnabled: true,
  collaborationEnabled: true,
  export4KEnabled: true,
  maintenanceMode: false,
};

export const DEFAULT_ADMIN_SITE_CONFIG: AdminSiteConfig = {
  officialAdmBadge: false,
  announcements: [],
  exclusivePresets: [],
};

const SITE_CONFIG_STORAGE_KEY = 'eclipse_adm_site_config';

export function loadLocalAdminSiteConfig(): AdminSiteConfig {
  try {
    const raw = localStorage.getItem(SITE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_SITE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdminSiteConfig>;
    return {
      officialAdmBadge: Boolean(parsed.officialAdmBadge),
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      exclusivePresets: Array.isArray(parsed.exclusivePresets) ? parsed.exclusivePresets : [],
    };
  } catch {
    return DEFAULT_ADMIN_SITE_CONFIG;
  }
}

export function saveLocalAdminSiteConfig(cfg: AdminSiteConfig): void {
  try {
    localStorage.setItem(SITE_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota
  }
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export function getOrCreateClientIdentity(): { clientId: string; clientName: string } {
  try {
    let clientId = localStorage.getItem('eclipse_client_id');
    if (!clientId) {
      clientId = randomId('usr');
      localStorage.setItem('eclipse_client_id', clientId);
    }
    const clientName = localStorage.getItem('eclipse_client_name') || 'Criador Eclipse';
    return { clientId, clientName };
  } catch {
    return { clientId: randomId('usr'), clientName: 'Criador Eclipse' };
  }
}

export function saveClientDisplayName(name: string) {
  try {
    localStorage.setItem('eclipse_client_name', name.trim().slice(0, 40) || 'Criador Eclipse');
  } catch {
    // ignore storage restriction
  }
}

export function getStoredOwnerKey(projectId: string): string | undefined {
  try {
    const raw = localStorage.getItem('eclipse_owner_keys');
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[projectId];
  } catch {
    return undefined;
  }
}

export function saveStoredOwnerKey(projectId: string, ownerKey: string) {
  try {
    const raw = localStorage.getItem('eclipse_owner_keys');
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[projectId] = ownerKey;
    localStorage.setItem('eclipse_owner_keys', JSON.stringify(map));
  } catch {
    // ignore storage restriction
  }
}

export interface ActiveCollabSession {
  projectId: string;
  role: CollabRole;
  ownerKey?: string;
  participantId: string;
  participantName: string;
  participantToken?: string;
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(data.error || `Erro ${res.status}`) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function fetchPublicConfig(): Promise<{
  featureFlags: FeatureFlags;
  siteConfig: AdminSiteConfig;
}> {
  try {
    const res = await fetch('/api/config/public');
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return {
        featureFlags: DEFAULT_FEATURE_FLAGS,
        siteConfig: loadLocalAdminSiteConfig(),
      };
    }
    const data = (await res.json()) as {
      featureFlags?: FeatureFlags;
      siteConfig?: AdminSiteConfig;
    };
    const siteConfig = data.siteConfig || loadLocalAdminSiteConfig();
    saveLocalAdminSiteConfig(siteConfig);
    return {
      featureFlags: data.featureFlags || DEFAULT_FEATURE_FLAGS,
      siteConfig,
    };
  } catch {
    return {
      featureFlags: DEFAULT_FEATURE_FLAGS,
      siteConfig: loadLocalAdminSiteConfig(),
    };
  }
}

export async function sendTelemetryEvent(
  event:
    | 'projectsCreated'
    | 'exportsCompleted'
    | 'smartPresetsApplied'
    | 'masksAnimated'
    | 'audioEdits'
    | 'collabJoins'
) {
  try {
    await fetch('/api/telemetry/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
    });
  } catch {
    // non-blocking telemetry
  }
}

export interface RoomSnapshotResponse {
  ownerKey?: string;
  ownerId?: string;
  project: Project;
  assetsMeta: Record<string, MediaAsset>;
  participants: CollabParticipant[];
  history: CollabHistoryEntry[];
  invites: CollabInvite[];
  requests: CollabAccessRequest[];
  version: number;
  locked?: boolean;
}

export async function publishOrSyncProject(params: {
  project: Project;
  ownerId: string;
  ownerName: string;
  ownerKey?: string;
  assetsMeta?: Record<string, MediaAsset>;
}): Promise<RoomSnapshotResponse> {
  const resp = await apiJson<RoomSnapshotResponse>('/api/collab/projects', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (resp.ownerKey) {
    saveStoredOwnerKey(params.project.id, resp.ownerKey);
  }
  return resp;
}

export async function fetchProjectRoom(session: ActiveCollabSession): Promise<RoomSnapshotResponse> {
  return apiJson<RoomSnapshotResponse>(`/api/collab/projects/${encodeURIComponent(session.projectId)}`, {
    headers: {
      ...(session.ownerKey ? { 'x-owner-key': session.ownerKey } : {}),
      'x-participant-id': session.participantId,
      ...(session.participantToken ? { 'x-participant-token': session.participantToken } : {}),
    },
  });
}

export async function createCollabInvite(params: {
  projectId: string;
  ownerKey: string;
  guestLabel: string;
  role: 'editor' | 'viewer';
  requiresApproval: boolean;
}): Promise<{ invite: CollabInvite }> {
  return apiJson<{ invite: CollabInvite }>('/api/collab/invites', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function revokeCollabInvite(token: string, ownerKey: string): Promise<{ ok: boolean }> {
  return apiJson<{ ok: boolean }>(`/api/collab/invites/${encodeURIComponent(token)}`, {
    method: 'DELETE',
    headers: { 'x-owner-key': ownerKey },
    body: JSON.stringify({ ownerKey }),
  });
}

export async function resolveInviteToken(token: string): Promise<{
  invite: CollabInvite;
  projectName: string;
  aspectRatio: string;
  ownerName: string;
  participantCount: number;
}> {
  return apiJson(`/api/collab/resolve/${encodeURIComponent(token)}`);
}

export async function joinByInviteToken(params: {
  token: string;
  participantId: string;
  participantName: string;
}): Promise<
  | {
      status: 'pending';
      requestId: string;
      participantId: string;
      projectId: string;
    }
  | {
      status: 'joined';
      project: Project;
      assetsMeta: Record<string, MediaAsset>;
      participants: CollabParticipant[];
      history: CollabHistoryEntry[];
      role: CollabRole;
      participantId: string;
      participantToken: string;
      version: number;
    }
> {
  return apiJson('/api/collab/join', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function pollRequestStatus(requestId: string): Promise<{ status: 'pending' | 'approved' | 'rejected' }> {
  return apiJson(`/api/collab/requests/${encodeURIComponent(requestId)}/status`);
}

export async function resolveAccessRequest(
  requestId: string,
  ownerKey: string,
  approved: boolean
): Promise<{ ok: boolean; status: 'approved' | 'rejected' }> {
  return apiJson(`/api/collab/requests/${encodeURIComponent(requestId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ ownerKey, approved }),
  });
}

export async function updateParticipantRole(
  projectId: string,
  participantId: string,
  ownerKey: string,
  role: 'editor' | 'viewer'
): Promise<{ ok: boolean; participants: CollabParticipant[] }> {
  return apiJson(
    `/api/collab/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(participantId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ownerKey, role }),
    }
  );
}

export async function removeParticipant(
  projectId: string,
  participantId: string,
  ownerKey: string
): Promise<{ ok: boolean; participants: CollabParticipant[] }> {
  return apiJson(
    `/api/collab/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(participantId)}`,
    {
      method: 'DELETE',
      headers: { 'x-owner-key': ownerKey },
      body: JSON.stringify({ ownerKey }),
    }
  );
}

export async function uploadCollabMedia(
  projectId: string,
  asset: MediaAsset,
  blob: Blob
): Promise<boolean> {
  try {
    if (blob.size > 48 * 1024 * 1024) return false;
    const res = await fetch(
      `/api/collab/media/${encodeURIComponent(projectId)}/${encodeURIComponent(asset.id)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': asset.mimeType || blob.type || 'application/octet-stream',
          'x-asset-meta': encodeURIComponent(JSON.stringify(asset)),
        },
        body: blob,
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function downloadCollabMedia(projectId: string, assetId: string): Promise<Blob | null> {
  try {
    const res = await fetch(
      `/api/collab/media/${encodeURIComponent(projectId)}/${encodeURIComponent(assetId)}`
    );
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

export async function submitCollabReport(
  projectId: string,
  reporterName: string,
  reason: string
): Promise<{ ok: boolean; report: CollabReport }> {
  return apiJson('/api/collab/report', {
    method: 'POST',
    body: JSON.stringify({ projectId, reporterName, reason }),
  });
}

// ==================== WEBSOCKET LIVE SYNC CLIENT ====================

export interface CollabWsEvent {
  type: string;
  project?: Project;
  assetsMeta?: Record<string, MediaAsset>;
  participants?: CollabParticipant[];
  history?: CollabHistoryEntry[];
  invites?: CollabInvite[];
  requests?: CollabAccessRequest[];
  request?: CollabAccessRequest;
  featureFlags?: FeatureFlags;
  siteConfig?: AdminSiteConfig;
  participantId?: string;
  actorId?: string;
  actorName?: string;
  role?: CollabRole;
  version?: number;
  error?: string;
}

export class CollabSocketClient {
  private ws: WebSocket | null = null;
  private session: ActiveCollabSession;
  private onEvent: (ev: CollabWsEvent) => void;
  private closedManually = false;
  private reconnectTimer: number | null = null;

  constructor(session: ActiveCollabSession, onEvent: (ev: CollabWsEvent) => void) {
    this.session = session;
    this.onEvent = onEvent;
    this.connect();
  }

  private connect() {
    if (this.closedManually) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join',
            projectId: this.session.projectId,
            participantId: this.session.participantId,
            participantToken: this.session.participantToken,
            ownerKey: this.session.ownerKey,
          })
        );
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as CollabWsEvent;
          this.onEvent(parsed);
        } catch {
          // ignore invalid frame
        }
      };

      ws.onclose = () => {
        if (!this.closedManually) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
        }
      };
    } catch {
      if (!this.closedManually) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 3000);
      }
    }
  }

  syncProject(project: Project, actionLabel?: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'project:sync',
          project,
          actionLabel,
        })
      );
    }
  }

  moveCursor(currentTime: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'cursor:move',
          currentTime: Number(currentTime.toFixed(2)),
        })
      );
    }
  }

  close() {
    this.closedManually = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
  }
}

// ==================== ADMIN CLIENT (IN-MEMORY TOKEN ONLY) ====================

export interface AdminAuthStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'bootstrap';
  lockedOut: boolean;
  retryAfterSeconds: number;
  maxAttempts: number;
}

export interface AdminDashboardData {
  overview: {
    uptimeMs: number;
    activeWsConnections: number;
    activeRooms: number;
    totalSharedProjects: number;
    activeInvites: number;
    openReports: number;
    activeAdminSessions: number;
  };
  telemetry: {
    projectsCreated: number;
    exportsCompleted: number;
    smartPresetsApplied: number;
    masksAnimated: number;
    audioEdits: number;
    collabJoins: number;
    dailyActivity: Record<string, number>;
  };
  featureFlags: FeatureFlags;
  siteConfig?: AdminSiteConfig;
  projects: {
    id: string;
    name: string;
    aspectRatio: string;
    ownerName: string;
    ownerId: string;
    clipsCount: number;
    participantsCount: number;
    onlineCount: number;
    locked: boolean;
    updatedAt: number;
  }[];
  users: {
    id: string;
    name: string;
    projectsCount: number;
    lastSeenAt: number;
    online: boolean;
    banned: boolean;
  }[];
  bannedParticipants: { participantId: string; name: string; reason: string; bannedAt: number }[];
  invites: CollabInvite[];
  reports: CollabReport[];
  sessions: {
    id: string;
    createdAt: number;
    lastActiveAt: number;
    expiresAt: number;
    userAgent: string;
    isCurrent: boolean;
  }[];
  securitySettings: {
    maxAttempts: number;
    lockoutMinutes: number;
    envOverrideActive: boolean;
  };
}

const WEB_ADM_SALT = '7373109dced37ac1545867fc9a82cf12';
const WEB_ADM_HASH = 'cec027d9c6dc362afe549f8f06b175c49782bf3af84662629302537a542eee7f';

async function sha256HexClient(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  try {
    const res = await fetch('/api/admin/auth/status');
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return {
        configured: true,
        mode: 'claimed',
        lockedOut: false,
        retryAfterSeconds: 0,
        maxAttempts: 5,
      };
    }
    return (await res.json()) as AdminAuthStatus;
  } catch {
    return {
      configured: true,
      mode: 'claimed',
      lockedOut: false,
      retryAfterSeconds: 0,
      maxAttempts: 5,
    };
  }
}

export async function bootstrapAdminPasscode(
  passcode: string
): Promise<{ token: string; sessionId: string; expiresAt: number }> {
  return apiJson('/api/admin/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ passcode: passcode.trim() }),
  });
}

export async function loginAdminPasscode(
  passcode: string
): Promise<{ token: string; sessionId: string; expiresAt: number }> {
  const clean = passcode.trim();
  try {
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: clean }),
    });
    const ct = res.headers.get('content-type') || '';
    // Static host (e.g. GitHub Pages) returns 404/405/HTML for /api/*
    if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
      const digest = await sha256HexClient(`${WEB_ADM_SALT}:${clean}`);
      if (digest !== WEB_ADM_HASH) {
        throw new Error('Senha incorreta.');
      }
      return {
        token: 'static-adm-session',
        sessionId: 'local_adm',
        expiresAt: Date.now() + 12 * 60 * 60 * 1000,
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      sessionId?: string;
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok) {
      const err = new Error(data.error || `Erro ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return {
      token: String(data.token || ''),
      sessionId: String(data.sessionId || ''),
      expiresAt: Number(data.expiresAt || Date.now() + 12 * 60 * 60 * 1000),
    };
  } catch (err) {
    // Only fall back when network/server is unreachable (TypeError), never on 401/429 invalid password
    if (err instanceof TypeError) {
      const digest = await sha256HexClient(`${WEB_ADM_SALT}:${clean}`);
      if (digest !== WEB_ADM_HASH) {
        throw new Error('Senha incorreta.');
      }
      return {
        token: 'static-adm-session',
        sessionId: 'local_adm',
        expiresAt: Date.now() + 12 * 60 * 60 * 1000,
      };
    }
    throw err;
  }
}

export async function logoutAdminSession(token: string): Promise<void> {
  if (token === 'static-adm-session') return;
  try {
    await apiJson('/api/admin/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // non-fatal
  }
}

export async function fetchAdminDashboard(token: string): Promise<AdminDashboardData> {
  if (token === 'static-adm-session') {
    return {
      overview: {
        uptimeMs: 0,
        activeWsConnections: 0,
        activeRooms: 0,
        totalSharedProjects: 0,
        activeInvites: 0,
        openReports: 0,
        activeAdminSessions: 1,
      },
      telemetry: {
        projectsCreated: 0,
        exportsCompleted: 0,
        smartPresetsApplied: 0,
        masksAnimated: 0,
        audioEdits: 0,
        collabJoins: 0,
        dailyActivity: {},
      },
      featureFlags: DEFAULT_FEATURE_FLAGS,
      siteConfig: loadLocalAdminSiteConfig(),
      projects: [],
      users: [],
      bannedParticipants: [],
      invites: [],
      reports: [],
      sessions: [
        {
          id: 'local_adm',
          createdAt: Date.now(),
          lastActiveAt: Date.now(),
          expiresAt: Date.now() + 12 * 60 * 60 * 1000,
          userAgent: 'Modo Local / PWA',
          isCurrent: true,
        },
      ],
      securitySettings: {
        maxAttempts: 5,
        lockoutMinutes: 15,
        envOverrideActive: false,
      },
    };
  }
  const data = await apiJson<AdminDashboardData>('/api/admin/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (data.siteConfig) {
    saveLocalAdminSiteConfig(data.siteConfig);
  }
  return data;
}

export type AdminSiteContentPayload =
  | { officialAdmBadge: boolean }
  | { action: 'add-announcement'; announcement: Omit<AdminAnnouncement, 'id' | 'createdAt' | 'active'> }
  | { action: 'toggle-announcement'; announcementId: string; active: boolean }
  | { action: 'delete-announcement'; announcementId: string }
  | { action: 'add-preset'; preset: Omit<AdminExclusivePreset, 'id' | 'createdAt' | 'active'> }
  | { action: 'toggle-preset'; presetId: string; active: boolean }
  | { action: 'delete-preset'; presetId: string };

export async function updateAdminSiteContent(
  token: string,
  payload: AdminSiteContentPayload
): Promise<{ ok: boolean; siteConfig: AdminSiteConfig }> {
  if (token === 'static-adm-session') {
    const cur = loadLocalAdminSiteConfig();
    const next: AdminSiteConfig = {
      officialAdmBadge: cur.officialAdmBadge,
      announcements: [...cur.announcements],
      exclusivePresets: [...cur.exclusivePresets],
    };
    if ('officialAdmBadge' in payload) {
      next.officialAdmBadge = payload.officialAdmBadge;
    } else if (payload.action === 'add-announcement') {
      next.announcements.unshift({
        id: randomId('ann'),
        title: payload.announcement.title.trim(),
        message: payload.announcement.message.trim(),
        kind: payload.announcement.kind,
        createdAt: Date.now(),
        active: true,
      });
    } else if (payload.action === 'toggle-announcement') {
      next.announcements = next.announcements.map((a) =>
        a.id === payload.announcementId ? { ...a, active: payload.active } : a
      );
    } else if (payload.action === 'delete-announcement') {
      next.announcements = next.announcements.filter((a) => a.id !== payload.announcementId);
    } else if (payload.action === 'add-preset') {
      next.exclusivePresets.unshift({
        id: randomId('adm_pre'),
        name: payload.preset.name.trim(),
        description: payload.preset.description.trim(),
        badge: payload.preset.badge.trim() || 'ADM 67',
        ratio: payload.preset.ratio,
        color: payload.preset.color,
        createdAt: Date.now(),
        active: true,
      });
    } else if (payload.action === 'toggle-preset') {
      next.exclusivePresets = next.exclusivePresets.map((p) =>
        p.id === payload.presetId ? { ...p, active: payload.active } : p
      );
    } else if (payload.action === 'delete-preset') {
      next.exclusivePresets = next.exclusivePresets.filter((p) => p.id !== payload.presetId);
    }
    saveLocalAdminSiteConfig(next);
    return { ok: true, siteConfig: next };
  }

  const res = await apiJson<{ ok: boolean; siteConfig: AdminSiteConfig }>('/api/admin/site-content', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  saveLocalAdminSiteConfig(res.siteConfig);
  return res;
}

export async function clearAppCachesSafely(): Promise<{ clearedCaches: number }> {
  let clearedCaches = 0;
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      for (const k of keys) {
        const deleted = await window.caches.delete(k);
        if (deleted) clearedCaches += 1;
      }
    }
  } catch {
    // ignore CacheStorage restriction
  }
  return { clearedCaches };
}

export async function updateAdminFeatureFlags(
  token: string,
  patch: Partial<FeatureFlags>
): Promise<{ ok: boolean; featureFlags: FeatureFlags }> {
  return apiJson('/api/admin/features', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(patch),
  });
}

export async function adminBanParticipant(
  token: string,
  participantId: string,
  ban: boolean,
  name?: string,
  reason?: string
): Promise<void> {
  await apiJson(`/api/admin/users/${encodeURIComponent(participantId)}/ban`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ban, name, reason }),
  });
}

export async function adminToggleProjectLock(
  token: string,
  projectId: string,
  locked: boolean
): Promise<void> {
  await apiJson(`/api/admin/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ locked }),
  });
}

export async function adminDeleteProject(token: string, projectId: string): Promise<void> {
  await apiJson(`/api/admin/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminUpdateReportStatus(
  token: string,
  reportId: string,
  status: 'open' | 'resolved' | 'dismissed'
): Promise<void> {
  await apiJson(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
}

export async function adminRevokeInvite(token: string, inviteToken: string): Promise<void> {
  await apiJson(`/api/admin/invites/${encodeURIComponent(inviteToken)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminRevokeSession(token: string, sessionId: string): Promise<void> {
  await apiJson(`/api/admin/sessions/${encodeURIComponent(sessionId)}/revoke`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminRevokeAllSessions(token: string): Promise<void> {
  await apiJson('/api/admin/sessions/revoke-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function runAdminMaintenance(
  token: string,
  action: 'purge-revoked-invites' | 'prune-expired-sessions' | 'clean-orphan-media' | 'export-backup'
): Promise<{ ok: boolean; message?: string; backup?: unknown }> {
  return apiJson('/api/admin/maintenance', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action }),
  });
}

export async function updateAdminSecurity(
  token: string,
  payload: { newPasscode?: string; maxAttempts?: number; lockoutMinutes?: number }
): Promise<void> {
  await apiJson('/api/admin/settings/security', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}
