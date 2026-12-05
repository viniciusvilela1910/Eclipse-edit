import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminSiteConfig,
  CollabAccessRequest,
  CollabHistoryEntry,
  CollabInvite,
  CollabParticipant,
  CollabReport,
  FeatureFlags,
  MediaAsset,
  Project,
} from '../src/types/editor.ts';

export interface StoredAdminSession {
  id: string;
  tokenHash: string;
  createdAt: number;
  lastActiveAt: number;
  expiresAt: number;
  userAgent: string;
}

export interface StoredCollabProject {
  project: Project;
  assetsMeta: Record<string, MediaAsset>;
  ownerId: string;
  ownerName: string;
  ownerKeyHash: string;
  version: number;
  locked: boolean;
  participants: Record<string, CollabParticipant & { tokenHash?: string }>;
  history: CollabHistoryEntry[];
  updatedAt: number;
}

export interface BannedParticipant {
  participantId: string;
  name: string;
  reason: string;
  bannedAt: number;
}

export interface TelemetryStats {
  projectsCreated: number;
  exportsCompleted: number;
  smartPresetsApplied: number;
  masksAnimated: number;
  audioEdits: number;
  collabJoins: number;
  dailyActivity: Record<string, number>;
}

export interface AdminSecurityConfig {
  passcodeHash: string | null;
  passcodeSalt: string | null;
  maxAttempts: number;
  lockoutMinutes: number;
}

export interface ServerState {
  projects: Record<string, StoredCollabProject>;
  invites: Record<string, CollabInvite>;
  requests: Record<string, CollabAccessRequest>;
  reports: CollabReport[];
  bannedParticipants: BannedParticipant[];
  featureFlags: FeatureFlags;
  adminSiteConfig: AdminSiteConfig;
  telemetry: TelemetryStats;
  adminSecurity: AdminSecurityConfig;
  adminSessions: Record<string, StoredAdminSession>;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STATE_FILE = path.join(DATA_DIR, 'eclipse-state.json');
export const MEDIA_DIR = path.join(DATA_DIR, 'collab-media');

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{2,90}$/;

export function isSafeId(val: unknown): val is string {
  return typeof val === 'string' && SAFE_ID_RE.test(val);
}

export function resolveSafeMediaPath(projectId: string, assetId: string): string | null {
  if (!isSafeId(projectId) || !isSafeId(assetId)) return null;
  const projectDir = path.resolve(MEDIA_DIR, projectId);
  if (!projectDir.startsWith(MEDIA_DIR + path.sep)) return null;
  const target = path.resolve(projectDir, `${assetId}.bin`);
  if (!target.startsWith(projectDir + path.sep)) return null;
  return target;
}

export function resolveSafeMediaMetaPath(projectId: string, assetId: string): string | null {
  if (!isSafeId(projectId) || !isSafeId(assetId)) return null;
  const projectDir = path.resolve(MEDIA_DIR, projectId);
  if (!projectDir.startsWith(MEDIA_DIR + path.sep)) return null;
  const target = path.resolve(projectDir, `${assetId}.json`);
  if (!target.startsWith(projectDir + path.sep)) return null;
  return target;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hashPasscode(passcode: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPasscodeHash(passcode: string, expectedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyConstantTimeString(a: string, b: string): boolean {
  const da = crypto.createHash('sha256').update(a).digest();
  const db = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

const DEFAULT_ADM_SALT = 'a3bd04ce98c327aa12a20b5afad4e5e9';
const DEFAULT_ADM_HASH =
  '4d0a7021a376b706f898e095ffafa415ad9779dde4853301a7efc86a61260f8635f034bcb7cbb7e9096ea65a5cc89e1ad9fa9e5f6eefd928f3321862429b11df';

function createDefaultState(): ServerState {
  return {
    projects: {},
    invites: {},
    requests: {},
    reports: [],
    bannedParticipants: [],
    featureFlags: {
      smartPresetsEnabled: true,
      animatedMasksEnabled: true,
      advancedAudioEnabled: true,
      collaborationEnabled: true,
      export4KEnabled: true,
      maintenanceMode: false,
    },
    adminSiteConfig: {
      officialAdmBadge: false,
      announcements: [],
      exclusivePresets: [],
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
    adminSecurity: {
      passcodeHash: DEFAULT_ADM_HASH,
      passcodeSalt: DEFAULT_ADM_SALT,
      maxAttempts: 5,
      lockoutMinutes: 15,
    },
    adminSessions: {},
  };
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

export function loadServerState(): ServerState {
  ensureDirs();
  if (!fs.existsSync(STATE_FILE)) {
    const fresh = createDefaultState();
    saveServerState(fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerState>;
    const defaults = createDefaultState();
    return {
      projects: parsed.projects || defaults.projects,
      invites: parsed.invites || defaults.invites,
      requests: parsed.requests || defaults.requests,
      reports: Array.isArray(parsed.reports) ? parsed.reports : defaults.reports,
      bannedParticipants: Array.isArray(parsed.bannedParticipants)
        ? parsed.bannedParticipants
        : defaults.bannedParticipants,
      featureFlags: { ...defaults.featureFlags, ...(parsed.featureFlags || {}) },
      adminSiteConfig: {
        officialAdmBadge: Boolean(parsed.adminSiteConfig?.officialAdmBadge),
        announcements: Array.isArray(parsed.adminSiteConfig?.announcements)
          ? parsed.adminSiteConfig.announcements
          : [],
        exclusivePresets: Array.isArray(parsed.adminSiteConfig?.exclusivePresets)
          ? parsed.adminSiteConfig.exclusivePresets
          : [],
      },
      telemetry: { ...defaults.telemetry, ...(parsed.telemetry || {}) },
      adminSecurity: {
        ...defaults.adminSecurity,
        ...(parsed.adminSecurity || {}),
        passcodeHash: parsed.adminSecurity?.passcodeHash || DEFAULT_ADM_HASH,
        passcodeSalt: parsed.adminSecurity?.passcodeSalt || DEFAULT_ADM_SALT,
      },
      adminSessions: parsed.adminSessions || defaults.adminSessions,
    };
  } catch {
    return createDefaultState();
  }
}

let writeQueue: Promise<void> = Promise.resolve();

export function saveServerState(state: ServerState): void {
  ensureDirs();
  const payload = JSON.stringify(state, null, 2);
  writeQueue = writeQueue
    .then(async () => {
      const tmp = `${STATE_FILE}.tmp`;
      await fs.promises.writeFile(tmp, payload, 'utf8');
      await fs.promises.rename(tmp, STATE_FILE);
    })
    .catch(() => {
      // ignore background disk race
    });
}
