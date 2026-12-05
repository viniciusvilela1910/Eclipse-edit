import {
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

export async function fetchPublicConfig(): Promise<{ featureFlags: FeatureFlags }> {
  try {
    return await apiJson<{ featureFlags: FeatureFlags }>('/api/config/public');
  } catch {
    return { featureFlags: DEFAULT_FEATURE_FLAGS };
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

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return apiJson<AdminAuthStatus>('/api/admin/auth/status');
}

export async function bootstrapAdminPasscode(
  passcode: string
): Promise<{ token: string; sessionId: string; expiresAt: number }> {
  return apiJson('/api/admin/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function loginAdminPasscode(
  passcode: string
): Promise<{ token: string; sessionId: string; expiresAt: number }> {
  return apiJson('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function logoutAdminSession(token: string): Promise<void> {
  await apiJson('/api/admin/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchAdminDashboard(token: string): Promise<AdminDashboardData> {
  return apiJson<AdminDashboardData>('/api/admin/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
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
