import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AdminAnnouncement,
  AdminExclusivePreset,
  CollabParticipant,
  CollabRole,
  MediaAsset,
  Project,
} from './src/types/editor.ts';
import {
  hashPasscode,
  isSafeId,
  loadServerState,
  MEDIA_DIR,
  resolveSafeMediaMetaPath,
  resolveSafeMediaPath,
  saveServerState,
  sha256Hex,
  verifyConstantTimeString,
  verifyPasscodeHash,
  type ServerState,
  type StoredCollabProject,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const STARTED_AT = Date.now();
const state: ServerState = loadServerState();

// Rate-limiter state for admin login (per IP)
const loginAttempts = new Map<string, { count: number; windowStart: number; lockedUntil: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function isAdminConfigured(): { configured: boolean; mode: 'env' | 'claimed' | 'bootstrap' } {
  if (state.adminSecurity.passcodeHash && state.adminSecurity.passcodeSalt) {
    return { configured: true, mode: 'claimed' };
  }
  if (getEnvPasscode().length > 0) return { configured: true, mode: 'env' };
  return { configured: false, mode: 'bootstrap' };
}

function pruneExpiredSessions() {
  const now = Date.now();
  let removed = 0;
  for (const [id, sess] of Object.entries(state.adminSessions)) {
    if (sess.expiresAt <= now) {
      delete state.adminSessions[id];
      removed++;
    }
  }
  if (removed > 0) saveServerState(state);
}

function getAdminSessionFromRequest(req: Request) {
  pruneExpiredSessions();
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = sha256Hex(rawToken);
  const found = Object.values(state.adminSessions).find((s) => s.tokenHash === tokenHash);
  if (!found || found.expiresAt <= Date.now()) return null;
  found.lastActiveAt = Date.now();
  return found;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const sess = getAdminSessionFromRequest(req);
  if (!sess) {
    res.status(401).json({ error: 'Sessão administrativa inválida ou expirada.' });
    return;
  }
  (req as Request & { adminSessionId?: string }).adminSessionId = sess.id;
  next();
}

function sanitizeParticipants(proj: StoredCollabProject): CollabParticipant[] {
  return Object.values(proj.participants).map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    color: p.color,
    online: p.online,
    joinedAt: p.joinedAt,
    lastSeenAt: p.lastSeenAt,
    cursorTime: p.cursorTime,
  }));
}

function recordTelemetry(key: keyof Omit<ServerState['telemetry'], 'dailyActivity'>) {
  state.telemetry[key] = (state.telemetry[key] || 0) + 1;
  const day = new Date().toISOString().slice(0, 10);
  state.telemetry.dailyActivity[day] = (state.telemetry.dailyActivity[day] || 0) + 1;
  saveServerState(state);
}

// WebSocket Room Tracking
interface WsClientMeta {
  ws: WebSocket;
  projectId: string | null;
  participantId: string | null;
  name: string;
  role: CollabRole;
}

const rooms = new Map<string, Set<WsClientMeta>>();
const allSockets = new Set<WsClientMeta>();

function broadcastRoom(projectId: string, payload: unknown, excludeWs?: WebSocket) {
  const set = rooms.get(projectId);
  if (!set) return;
  const msg = JSON.stringify(payload);
  for (const client of set) {
    if (excludeWs && client.ws === excludeWs) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

function broadcastGlobal(payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const client of allSockets) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

const PARTICIPANT_COLORS = ['#F59E0B', '#A855F7', '#00E5EE', '#10B981', '#FB7185', '#38BDF8'];

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.use(express.json({ limit: '10mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, uptimeMs: Date.now() - STARTED_AT });
  });

  // Public Feature Flags & ADM Published Site Config
  app.get('/api/config/public', (_req, res) => {
    res.json({
      featureFlags: state.featureFlags,
      siteConfig: state.adminSiteConfig,
    });
  });

  // Telemetry Events
  app.post('/api/telemetry/event', (req, res) => {
    const event = String(req.body?.event || '');
    const allowed = new Set([
      'projectsCreated',
      'exportsCompleted',
      'smartPresetsApplied',
      'masksAnimated',
      'audioEdits',
      'collabJoins',
    ]);
    if (allowed.has(event)) {
      recordTelemetry(event as keyof Omit<ServerState['telemetry'], 'dailyActivity'>);
    }
    res.json({ ok: true });
  });

  // ==================== COLLABORATION ROUTES ====================

  // Publish or sync owner project into server collaboration store
  app.post('/api/collab/projects', (req, res) => {
    if (!state.featureFlags.collaborationEnabled) {
      res.status(403).json({ error: 'Colaboração temporariamente desativada pelo administrador.' });
      return;
    }
    const body = req.body as {
      project?: Project;
      ownerId?: string;
      ownerName?: string;
      ownerKey?: string;
      assetsMeta?: Record<string, MediaAsset>;
    };
    const proj = body?.project;
    if (!proj || !isSafeId(proj.id)) {
      res.status(400).json({ error: 'Projeto inválido.' });
      return;
    }

    const existing = state.projects[proj.id];
    const ownerId = isSafeId(body.ownerId) ? body.ownerId : `usr_${crypto.randomBytes(6).toString('hex')}`;
    const ownerName = String(body.ownerName || 'Proprietário').trim().slice(0, 40) || 'Proprietário';

    if (existing) {
      // Verify ownerKey if already registered
      if (!body.ownerKey || !verifyConstantTimeString(sha256Hex(body.ownerKey), existing.ownerKeyHash)) {
        res.status(403).json({ error: 'Chave de proprietário inválida para este projeto.' });
        return;
      }
      existing.project = proj;
      if (body.assetsMeta) {
        existing.assetsMeta = { ...existing.assetsMeta, ...body.assetsMeta };
      }
      existing.updatedAt = Date.now();
      saveServerState(state);
      res.json({
        project: existing.project,
        assetsMeta: existing.assetsMeta,
        participants: sanitizeParticipants(existing),
        history: existing.history,
        invites: Object.values(state.invites).filter((i) => i.projectId === proj.id),
        requests: Object.values(state.requests).filter((r) => r.projectId === proj.id && r.status === 'pending'),
        version: existing.version,
        ownerId: existing.ownerId,
      });
      return;
    }

    const rawOwnerKey = crypto.randomBytes(24).toString('hex');
    const created: StoredCollabProject = {
      project: proj,
      assetsMeta: body.assetsMeta || {},
      ownerId,
      ownerName,
      ownerKeyHash: sha256Hex(rawOwnerKey),
      version: 1,
      locked: false,
      participants: {
        [ownerId]: {
          id: ownerId,
          name: ownerName,
          role: 'owner',
          color: '#F59E0B',
          online: true,
          joinedAt: Date.now(),
          lastSeenAt: Date.now(),
        },
      },
      history: [
        {
          id: `hist_${crypto.randomBytes(5).toString('hex')}`,
          actorId: ownerId,
          actorName: ownerName,
          action: 'Abriu sessão colaborativa em tempo real',
          timestamp: Date.now(),
        },
      ],
      updatedAt: Date.now(),
    };
    state.projects[proj.id] = created;
    saveServerState(state);

    res.json({
      ownerKey: rawOwnerKey,
      ownerId,
      project: created.project,
      assetsMeta: created.assetsMeta,
      participants: sanitizeParticipants(created),
      history: created.history,
      invites: [],
      requests: [],
      version: created.version,
    });
  });

  // Get live project room summary (authenticated via ownerKey OR participantToken)
  app.get('/api/collab/projects/:projectId', (req, res) => {
    const projectId = req.params.projectId;
    if (!isSafeId(projectId) || !state.projects[projectId]) {
      res.status(404).json({ error: 'Projeto colaborativo não encontrado.' });
      return;
    }
    const room = state.projects[projectId];
    const ownerKey = String(req.headers['x-owner-key'] || '');
    const participantId = String(req.headers['x-participant-id'] || '');
    const participantToken = String(req.headers['x-participant-token'] || '');

    const isOwner = ownerKey.length > 0 && verifyConstantTimeString(sha256Hex(ownerKey), room.ownerKeyHash);
    const part = isSafeId(participantId) ? room.participants[participantId] : undefined;
    const isPart = Boolean(part && part.tokenHash && participantToken && verifyConstantTimeString(sha256Hex(participantToken), part.tokenHash));

    if (!isOwner && !isPart) {
      res.status(403).json({ error: 'Acesso negado ao projeto.' });
      return;
    }

    res.json({
      project: room.project,
      assetsMeta: room.assetsMeta,
      participants: sanitizeParticipants(room),
      history: room.history.slice(-80),
      invites: isOwner ? Object.values(state.invites).filter((i) => i.projectId === projectId) : [],
      requests: isOwner
        ? Object.values(state.requests).filter((r) => r.projectId === projectId && r.status === 'pending')
        : [],
      version: room.version,
      locked: room.locked,
    });
  });

  // Create individual invite link
  app.post('/api/collab/invites', (req, res) => {
    if (!state.featureFlags.collaborationEnabled) {
      res.status(403).json({ error: 'Colaboração desativada.' });
      return;
    }
    const { projectId, ownerKey, guestLabel, role, requiresApproval } = req.body || {};
    if (!isSafeId(projectId) || !state.projects[projectId]) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    const room = state.projects[projectId];
    if (!ownerKey || !verifyConstantTimeString(sha256Hex(String(ownerKey)), room.ownerKeyHash)) {
      res.status(403).json({ error: 'Somente o proprietário pode gerar convites.' });
      return;
    }

    const token = `inv_${crypto.randomBytes(12).toString('hex')}`;
    const invite = {
      token,
      projectId,
      projectName: room.project.name,
      guestLabel: String(guestLabel || 'Convidado').trim().slice(0, 40) || 'Convidado',
      role: (role === 'viewer' ? 'viewer' : 'editor') as 'editor' | 'viewer',
      requiresApproval: Boolean(requiresApproval),
      status: 'active' as const,
      createdAt: Date.now(),
      createdBy: room.ownerName,
      usesCount: 0,
    };
    state.invites[token] = invite;
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: room.ownerId,
      actorName: room.ownerName,
      action: `Criou link individual para "${invite.guestLabel}" (${invite.role === 'editor' ? 'Editor' : 'Visualizador'})`,
      timestamp: Date.now(),
    });
    saveServerState(state);

    res.json({ invite });
  });

  // Revoke an individual invite link
  app.delete('/api/collab/invites/:token', (req, res) => {
    const token = req.params.token;
    const ownerKey = String(req.headers['x-owner-key'] || req.body?.ownerKey || '');
    const inv = state.invites[token];
    if (!inv) {
      res.status(404).json({ error: 'Convite não encontrado.' });
      return;
    }
    const room = state.projects[inv.projectId];
    if (!room || !ownerKey || !verifyConstantTimeString(sha256Hex(ownerKey), room.ownerKeyHash)) {
      res.status(403).json({ error: 'Sem permissão para revogar este convite.' });
      return;
    }
    inv.status = 'revoked';
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: room.ownerId,
      actorName: room.ownerName,
      action: `Revogou o convite de "${inv.guestLabel}"`,
      timestamp: Date.now(),
    });
    saveServerState(state);
    broadcastRoom(inv.projectId, { type: 'invite:revoked', token, invites: Object.values(state.invites).filter((i) => i.projectId === inv.projectId) });
    res.json({ ok: true });
  });

  // Resolve invite link metadata before joining
  app.get('/api/collab/resolve/:token', (req, res) => {
    const token = req.params.token;
    const inv = state.invites[token];
    if (!inv || inv.status !== 'active') {
      res.status(404).json({ error: 'Este link de convite é inválido ou foi revogado pelo proprietário.' });
      return;
    }
    const room = state.projects[inv.projectId];
    if (!room || room.locked) {
      res.status(404).json({ error: 'Este projeto compartilhado não está mais disponível.' });
      return;
    }
    res.json({
      invite: inv,
      projectName: room.project.name,
      aspectRatio: room.project.aspectRatio,
      ownerName: room.ownerName,
      participantCount: Object.keys(room.participants).length,
    });
  });

  // Join project via invite link (immediate OR pending owner approval)
  app.post('/api/collab/join', (req, res) => {
    if (!state.featureFlags.collaborationEnabled) {
      res.status(403).json({ error: 'Colaboração desativada pelo administrador.' });
      return;
    }
    const { token, participantId, participantName } = req.body || {};
    const inv = state.invites[String(token || '')];
    if (!inv || inv.status !== 'active') {
      res.status(404).json({ error: 'Convite inválido ou revogado.' });
      return;
    }
    const room = state.projects[inv.projectId];
    if (!room || room.locked) {
      res.status(404).json({ error: 'Projeto indisponível.' });
      return;
    }

    const pid = isSafeId(participantId) ? participantId : `part_${crypto.randomBytes(6).toString('hex')}`;
    if (state.bannedParticipants.some((b) => b.participantId === pid)) {
      res.status(403).json({ error: 'Participante suspenso pelo administrador.' });
      return;
    }
    const cleanName = String(participantName || inv.guestLabel || 'Convidado').trim().slice(0, 40) || 'Convidado';

    // Check if already approved or existing participant
    const existingPart = room.participants[pid];
    if (existingPart) {
      const freshToken = crypto.randomBytes(20).toString('hex');
      existingPart.tokenHash = sha256Hex(freshToken);
      existingPart.online = true;
      existingPart.lastSeenAt = Date.now();
      saveServerState(state);
      res.json({
        status: 'joined',
        project: room.project,
        assetsMeta: room.assetsMeta,
        participants: sanitizeParticipants(room),
        history: room.history.slice(-80),
        role: existingPart.role,
        participantId: pid,
        participantToken: freshToken,
        version: room.version,
      });
      return;
    }

    if (inv.requiresApproval) {
      const existingReq = Object.values(state.requests).find(
        (r) => r.projectId === inv.projectId && r.participantId === pid && r.token === inv.token
      );
      if (existingReq && existingReq.status === 'rejected') {
        res.status(403).json({ error: 'Sua solicitação de acesso foi recusada pelo proprietário.' });
        return;
      }
      if (!existingReq) {
        const reqObj = {
          id: `req_${crypto.randomBytes(6).toString('hex')}`,
          token: inv.token,
          projectId: inv.projectId,
          participantId: pid,
          participantName: cleanName,
          status: 'pending' as const,
          requestedAt: Date.now(),
        };
        state.requests[reqObj.id] = reqObj;
        saveServerState(state);
        broadcastRoom(inv.projectId, {
          type: 'access:requested',
          request: reqObj,
          requests: Object.values(state.requests).filter((r) => r.projectId === inv.projectId && r.status === 'pending'),
        });
        res.json({ status: 'pending', requestId: reqObj.id, participantId: pid, projectId: inv.projectId });
        return;
      }
      if (existingReq.status === 'pending') {
        res.json({ status: 'pending', requestId: existingReq.id, participantId: pid, projectId: inv.projectId });
        return;
      }
      // If approved, continue to join below!
    }

    const pToken = crypto.randomBytes(20).toString('hex');
    const color = PARTICIPANT_COLORS[Object.keys(room.participants).length % PARTICIPANT_COLORS.length];
    room.participants[pid] = {
      id: pid,
      name: cleanName,
      role: inv.role,
      color,
      online: true,
      joinedAt: Date.now(),
      lastSeenAt: Date.now(),
      tokenHash: sha256Hex(pToken),
    };
    inv.usesCount += 1;
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: pid,
      actorName: cleanName,
      action: `Entrou no projeto via link (${inv.role === 'editor' ? 'Pode editar' : 'Apenas ver'})`,
      timestamp: Date.now(),
    });
    recordTelemetry('collabJoins');
    saveServerState(state);

    broadcastRoom(inv.projectId, {
      type: 'participant:joined',
      participants: sanitizeParticipants(room),
      history: room.history.slice(-80),
    });

    res.json({
      status: 'joined',
      project: room.project,
      assetsMeta: room.assetsMeta,
      participants: sanitizeParticipants(room),
      history: room.history.slice(-80),
      role: inv.role,
      participantId: pid,
      participantToken: pToken,
      version: room.version,
    });
  });

  // Poll approval status for waiting friend
  app.get('/api/collab/requests/:requestId/status', (req, res) => {
    const r = state.requests[req.params.requestId];
    if (!r) {
      res.status(404).json({ error: 'Solicitação não encontrada.' });
      return;
    }
    res.json({ status: r.status });
  });

  // Owner approves or rejects pending access request
  app.post('/api/collab/requests/:requestId/resolve', (req, res) => {
    const r = state.requests[req.params.requestId];
    if (!r) {
      res.status(404).json({ error: 'Solicitação não encontrada.' });
      return;
    }
    const room = state.projects[r.projectId];
    const ownerKey = String(req.body?.ownerKey || req.headers['x-owner-key'] || '');
    if (!room || !ownerKey || !verifyConstantTimeString(sha256Hex(ownerKey), room.ownerKeyHash)) {
      res.status(403).json({ error: 'Somente o proprietário pode aprovar solicitações.' });
      return;
    }
    const approved = Boolean(req.body?.approved);
    r.status = approved ? 'approved' : 'rejected';
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: room.ownerId,
      actorName: room.ownerName,
      action: `${approved ? 'Aprovou' : 'Recusou'} o acesso de "${r.participantName}"`,
      timestamp: Date.now(),
    });
    saveServerState(state);

    broadcastRoom(r.projectId, {
      type: 'access:resolved',
      requestId: r.id,
      status: r.status,
      requests: Object.values(state.requests).filter((x) => x.projectId === r.projectId && x.status === 'pending'),
      history: room.history.slice(-80),
    });
    res.json({ ok: true, status: r.status });
  });

  // Owner changes participant role (editor <-> viewer)
  app.patch('/api/collab/projects/:projectId/participants/:participantId', (req, res) => {
    const { projectId, participantId } = req.params;
    const room = state.projects[projectId];
    const ownerKey = String(req.body?.ownerKey || req.headers['x-owner-key'] || '');
    if (!room || !ownerKey || !verifyConstantTimeString(sha256Hex(ownerKey), room.ownerKeyHash)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }
    const part = room.participants[participantId];
    if (!part || part.role === 'owner') {
      res.status(404).json({ error: 'Participante não encontrado.' });
      return;
    }
    const nextRole: CollabRole = req.body?.role === 'viewer' ? 'viewer' : 'editor';
    part.role = nextRole;
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: room.ownerId,
      actorName: room.ownerName,
      action: `Alterou permissão de "${part.name}" para ${nextRole === 'editor' ? 'Editor' : 'Visualizador'}`,
      timestamp: Date.now(),
    });
    saveServerState(state);
    broadcastRoom(projectId, {
      type: 'participant:updated',
      participantId,
      role: nextRole,
      participants: sanitizeParticipants(room),
      history: room.history.slice(-80),
    });
    res.json({ ok: true, participants: sanitizeParticipants(room) });
  });

  // Owner removes participant from project
  app.delete('/api/collab/projects/:projectId/participants/:participantId', (req, res) => {
    const { projectId, participantId } = req.params;
    const room = state.projects[projectId];
    const ownerKey = String(req.headers['x-owner-key'] || req.body?.ownerKey || '');
    if (!room || !ownerKey || !verifyConstantTimeString(sha256Hex(ownerKey), room.ownerKeyHash)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }
    const part = room.participants[participantId];
    if (!part || part.role === 'owner') {
      res.status(404).json({ error: 'Participante não encontrado.' });
      return;
    }
    const removedName = part.name;
    delete room.participants[participantId];
    room.history.push({
      id: `hist_${crypto.randomBytes(5).toString('hex')}`,
      actorId: room.ownerId,
      actorName: room.ownerName,
      action: `Removeu "${removedName}" do projeto`,
      timestamp: Date.now(),
    });
    saveServerState(state);
    broadcastRoom(projectId, {
      type: 'participant:kicked',
      participantId,
      participants: sanitizeParticipants(room),
      history: room.history.slice(-80),
    });
    res.json({ ok: true, participants: sanitizeParticipants(room) });
  });

  // Upload & Download shared project media binaries (so remote friends see real video/photo/audio)
  app.post(
    '/api/collab/media/:projectId/:assetId',
    express.raw({ type: '*/*', limit: '50mb' }),
    (req, res) => {
      const { projectId, assetId } = req.params;
      if (!isSafeId(projectId) || !isSafeId(assetId)) {
        res.status(400).json({ error: 'Identificadores inválidos.' });
        return;
      }
      const room = state.projects[projectId];
      if (!room) {
        res.status(404).json({ error: 'Projeto colaborativo não encontrado.' });
        return;
      }
      const binPath = resolveSafeMediaPath(projectId, assetId);
      const metaPath = resolveSafeMediaMetaPath(projectId, assetId);
      if (!binPath || !metaPath) {
        res.status(400).json({ error: 'Caminho de arquivo inválido.' });
        return;
      }
      const dir = path.dirname(binPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      fs.writeFileSync(binPath, buf);
      const mimeType = String(req.headers['content-type'] || 'application/octet-stream');
      const assetMetaHeader = req.headers['x-asset-meta'];
      if (typeof assetMetaHeader === 'string') {
        try {
          const parsedMeta = JSON.parse(decodeURIComponent(assetMetaHeader)) as MediaAsset;
          room.assetsMeta[assetId] = parsedMeta;
          fs.writeFileSync(metaPath, JSON.stringify({ mimeType, asset: parsedMeta }));
          saveServerState(state);
        } catch {
          fs.writeFileSync(metaPath, JSON.stringify({ mimeType }));
        }
      } else {
        fs.writeFileSync(metaPath, JSON.stringify({ mimeType }));
      }
      res.json({ ok: true, size: buf.length });
    }
  );

  app.get('/api/collab/media/:projectId/:assetId', (req, res) => {
    const { projectId, assetId } = req.params;
    const binPath = resolveSafeMediaPath(projectId, assetId);
    const metaPath = resolveSafeMediaMetaPath(projectId, assetId);
    if (!binPath || !metaPath || !fs.existsSync(binPath)) {
      res.status(404).json({ error: 'Mídia não encontrada.' });
      return;
    }
    let mimeType = 'application/octet-stream';
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { mimeType?: string };
        if (meta.mimeType) mimeType = meta.mimeType;
      } catch {
        // default binary
      }
    }
    res.setHeader('Content-Type', mimeType);
    res.sendFile(binPath);
  });

  // Report a shared project (feeds Admin Panel -> Denúncias)
  app.post('/api/collab/report', (req, res) => {
    const { projectId, reporterName, reason } = req.body || {};
    if (!isSafeId(projectId) || !state.projects[projectId]) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    const cleanReason = String(reason || '').trim().slice(0, 300);
    if (!cleanReason) {
      res.status(400).json({ error: 'Informe o motivo da denúncia.' });
      return;
    }
    const report = {
      id: `rep_${crypto.randomBytes(5).toString('hex')}`,
      projectId,
      projectName: state.projects[projectId].project.name,
      reporterName: String(reporterName || 'Participante').trim().slice(0, 40),
      reason: cleanReason,
      status: 'open' as const,
      createdAt: Date.now(),
    };
    state.reports.unshift(report);
    saveServerState(state);
    res.json({ ok: true, report });
  });

  // ==================== ADMIN AUTH & PANEL ROUTES ====================

  app.get('/api/admin/auth/status', (req, res) => {
    const cfg = isAdminConfigured();
    const ip = getClientIp(req);
    const att = loginAttempts.get(ip);
    const now = Date.now();
    const retryAfterSeconds =
      att && att.lockedUntil > now ? Math.ceil((att.lockedUntil - now) / 1000) : 0;

    res.json({
      configured: cfg.configured,
      mode: cfg.mode,
      lockedOut: retryAfterSeconds > 0,
      retryAfterSeconds,
      maxAttempts: state.adminSecurity.maxAttempts,
    });
  });

  // First-run atomic admin credential setup (only allowed when ADMIN_PASSCODE unset and no hash claimed yet)
  app.post('/api/admin/auth/bootstrap', (req, res) => {
    const cfg = isAdminConfigured();
    if (cfg.configured) {
      res.status(409).json({ error: 'A senha administrativa já foi configurada.' });
      return;
    }
    const passcode = String(req.body?.passcode || '').trim();
    if (passcode.length < 4) {
      res.status(400).json({ error: 'A senha precisa ter pelo menos 4 caracteres.' });
      return;
    }
    const { hash, salt } = hashPasscode(passcode);
    state.adminSecurity.passcodeHash = hash;
    state.adminSecurity.passcodeSalt = salt;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const sessionId = `adm_${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
    state.adminSessions[sessionId] = {
      id: sessionId,
      tokenHash: sha256Hex(rawToken),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      expiresAt,
      userAgent: String(req.headers['user-agent'] || 'Navegador').slice(0, 120),
    };
    saveServerState(state);

    res.json({ token: rawToken, sessionId, expiresAt });
  });

  // Secure Server-Side Admin Login with Brute-Force Rate Limiting
  app.post('/api/admin/auth/login', (req, res) => {
    const cfg = isAdminConfigured();
    if (!cfg.configured) {
      res.status(400).json({ error: 'Nenhuma senha administrativa configurada ainda.' });
      return;
    }

    const ip = getClientIp(req);
    const now = Date.now();
    const maxAttempts = Math.max(3, state.adminSecurity.maxAttempts || 5);
    const lockoutMs = Math.max(1, state.adminSecurity.lockoutMinutes || 15) * 60 * 1000;

    let entry = loginAttempts.get(ip);
    if (entry && entry.lockedUntil > now) {
      const retryAfterSeconds = Math.ceil((entry.lockedUntil - now) / 1000);
      res.status(429).json({
        error: `Muitas tentativas inválidas. Aguarde ${retryAfterSeconds}s para tentar novamente.`,
        retryAfterSeconds,
      });
      return;
    }
    if (!entry || now - entry.windowStart > lockoutMs) {
      entry = { count: 0, windowStart: now, lockedUntil: 0 };
    }

    const passcode = String(req.body?.passcode || '').trim();
    const envPass = getEnvPasscode();
    let valid = false;

    if (state.adminSecurity.passcodeHash && state.adminSecurity.passcodeSalt) {
      valid = verifyPasscodeHash(
        passcode,
        state.adminSecurity.passcodeHash,
        state.adminSecurity.passcodeSalt
      );
    } else if (envPass.length > 0) {
      valid = verifyConstantTimeString(passcode, envPass);
    }

    if (!valid) {
      entry.count += 1;
      if (entry.count >= maxAttempts) {
        entry.lockedUntil = now + lockoutMs;
      }
      loginAttempts.set(ip, entry);
      const remaining = Math.max(0, maxAttempts - entry.count);
      res.status(entry.lockedUntil > now ? 429 : 401).json({
        error:
          remaining === 0
            ? `Acesso bloqueado por ${state.adminSecurity.lockoutMinutes} minutos devido a tentativas inválidas.`
            : `Senha incorreta. Tentativas restantes: ${remaining}.`,
        remainingAttempts: remaining,
        retryAfterSeconds: entry.lockedUntil > now ? Math.ceil(lockoutMs / 1000) : 0,
      });
      return;
    }

    loginAttempts.delete(ip);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const sessionId = `adm_${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
    state.adminSessions[sessionId] = {
      id: sessionId,
      tokenHash: sha256Hex(rawToken),
      createdAt: now,
      lastActiveAt: now,
      expiresAt,
      userAgent: String(req.headers['user-agent'] || 'Navegador').slice(0, 120),
    };
    saveServerState(state);

    res.json({ token: rawToken, sessionId, expiresAt });
  });

  app.post('/api/admin/auth/logout', requireAdminAuth, (req, res) => {
    const sid = (req as Request & { adminSessionId?: string }).adminSessionId;
    if (sid && state.adminSessions[sid]) {
      delete state.adminSessions[sid];
      saveServerState(state);
    }
    res.json({ ok: true });
  });

  // Full Admin Dashboard State
  app.get('/api/admin/dashboard', requireAdminAuth, (req, res) => {
    pruneExpiredSessions();
    const currentSid = (req as Request & { adminSessionId?: string }).adminSessionId;
    const projectsList = Object.values(state.projects).map((p) => ({
      id: p.project.id,
      name: p.project.name,
      aspectRatio: p.project.aspectRatio,
      ownerName: p.ownerName,
      ownerId: p.ownerId,
      clipsCount: p.project.clips.length,
      participantsCount: Object.keys(p.participants).length,
      onlineCount: Object.values(p.participants).filter((u) => u.online).length,
      locked: p.locked,
      updatedAt: p.updatedAt,
    }));

    // Unique participants directory across all collaborative projects
    const usersMap = new Map<
      string,
      { id: string; name: string; projectsCount: number; lastSeenAt: number; online: boolean; banned: boolean }
    >();
    const bannedSet = new Set(state.bannedParticipants.map((b) => b.participantId));
    for (const p of Object.values(state.projects)) {
      for (const u of Object.values(p.participants)) {
        const cur = usersMap.get(u.id);
        if (!cur) {
          usersMap.set(u.id, {
            id: u.id,
            name: u.name,
            projectsCount: 1,
            lastSeenAt: u.lastSeenAt,
            online: u.online,
            banned: bannedSet.has(u.id),
          });
        } else {
          cur.projectsCount += 1;
          cur.lastSeenAt = Math.max(cur.lastSeenAt, u.lastSeenAt);
          cur.online = cur.online || u.online;
        }
      }
    }

    const sessions = Object.values(state.adminSessions).map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      expiresAt: s.expiresAt,
      userAgent: s.userAgent,
      isCurrent: s.id === currentSid,
    }));

    res.json({
      overview: {
        uptimeMs: Date.now() - STARTED_AT,
        activeWsConnections: allSockets.size,
        activeRooms: rooms.size,
        totalSharedProjects: projectsList.length,
        activeInvites: Object.values(state.invites).filter((i) => i.status === 'active').length,
        openReports: state.reports.filter((r) => r.status === 'open').length,
        activeAdminSessions: sessions.length,
      },
      telemetry: state.telemetry,
      featureFlags: state.featureFlags,
      siteConfig: state.adminSiteConfig,
      projects: projectsList,
      users: Array.from(usersMap.values()),
      bannedParticipants: state.bannedParticipants,
      invites: Object.values(state.invites).sort((a, b) => b.createdAt - a.createdAt),
      reports: state.reports,
      sessions,
      securitySettings: {
        maxAttempts: state.adminSecurity.maxAttempts,
        lockoutMinutes: state.adminSecurity.lockoutMinutes,
        envOverrideActive:
          !(state.adminSecurity.passcodeHash && state.adminSecurity.passcodeSalt) &&
          getEnvPasscode().length > 0,
      },
    });
  });

  // Update ADM Site Content (Official Badge, Announcements, Exclusive Presets)
  app.post('/api/admin/site-content', requireAdminAuth, (req, res) => {
    const body = (req.body || {}) as {
      action?: string;
      officialAdmBadge?: boolean;
      announcement?: Partial<AdminAnnouncement>;
      announcementId?: string;
      preset?: Partial<AdminExclusivePreset>;
      presetId?: string;
      active?: boolean;
    };

    if (typeof body.officialAdmBadge === 'boolean') {
      state.adminSiteConfig.officialAdmBadge = body.officialAdmBadge;
    }

    if (body.action === 'add-announcement' && body.announcement) {
      const title = String(body.announcement.title || '').trim().slice(0, 80);
      const message = String(body.announcement.message || '').trim().slice(0, 320);
      const kind = body.announcement.kind === 'aviso' ? 'aviso' : 'novidade';
      if (!title || !message) {
        res.status(400).json({ error: 'Informe título e mensagem do aviso.' });
        return;
      }
      const created: AdminAnnouncement = {
        id: `ann_${crypto.randomBytes(5).toString('hex')}`,
        title,
        message,
        kind,
        createdAt: Date.now(),
        active: true,
      };
      state.adminSiteConfig.announcements.unshift(created);
    } else if (body.action === 'toggle-announcement' && typeof body.announcementId === 'string') {
      const target = state.adminSiteConfig.announcements.find((a) => a.id === body.announcementId);
      if (target) {
        target.active = typeof body.active === 'boolean' ? body.active : !target.active;
      }
    } else if (body.action === 'delete-announcement' && typeof body.announcementId === 'string') {
      state.adminSiteConfig.announcements = state.adminSiteConfig.announcements.filter(
        (a) => a.id !== body.announcementId
      );
    } else if (body.action === 'add-preset' && body.preset) {
      const name = String(body.preset.name || '').trim().slice(0, 60);
      const description = String(body.preset.description || '').trim().slice(0, 140);
      const badge = String(body.preset.badge || 'ADM 67').trim().slice(0, 24) || 'ADM 67';
      if (!name) {
        res.status(400).json({ error: 'Informe o nome do preset exclusivo.' });
        return;
      }
      const rawColor = body.preset.color || ({} as Partial<AdminExclusivePreset['color']>);
      const clampNum = (v: unknown, min: number, max: number, def: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;

      const createdPreset: AdminExclusivePreset = {
        id: `adm_pre_${crypto.randomBytes(5).toString('hex')}`,
        name,
        description: description || 'Preset exclusivo publicado pela Central ADM 67',
        badge,
        ratio:
          body.preset.ratio === '16:9' ||
          body.preset.ratio === '1:1' ||
          body.preset.ratio === '4:5' ||
          body.preset.ratio === '2.35:1'
            ? body.preset.ratio
            : '9:16',
        color: {
          preset: String(rawColor.preset || name).slice(0, 40),
          brightness: clampNum(rawColor.brightness, -100, 100, 8),
          contrast: clampNum(rawColor.contrast, -100, 100, 22),
          saturation: clampNum(rawColor.saturation, -100, 100, 24),
          exposure: clampNum(rawColor.exposure, -100, 100, 4),
          sharpness: clampNum(rawColor.sharpness, 0, 100, 26),
          highlights: clampNum(rawColor.highlights, -100, 100, -8),
          shadows: clampNum(rawColor.shadows, -100, 100, 10),
          temperature: clampNum(rawColor.temperature, -100, 100, 10),
          hue: clampNum(rawColor.hue, -180, 180, 0),
          vignette: clampNum(rawColor.vignette, 0, 100, 20),
          grain: clampNum(rawColor.grain, 0, 100, 0),
          hslShadowsHue: clampNum(rawColor.hslShadowsHue, 0, 360, 200),
          hslShadowsSat: clampNum(rawColor.hslShadowsSat, 0, 100, 0),
          hslMidHue: clampNum(rawColor.hslMidHue, 0, 360, 180),
          hslMidSat: clampNum(rawColor.hslMidSat, 0, 100, 0),
          hslHighHue: clampNum(rawColor.hslHighHue, 0, 360, 40),
          hslHighSat: clampNum(rawColor.hslHighSat, 0, 100, 0),
        },
        createdAt: Date.now(),
        active: true,
      };
      state.adminSiteConfig.exclusivePresets.unshift(createdPreset);
    } else if (body.action === 'toggle-preset' && typeof body.presetId === 'string') {
      const target = state.adminSiteConfig.exclusivePresets.find((p) => p.id === body.presetId);
      if (target) {
        target.active = typeof body.active === 'boolean' ? body.active : !target.active;
      }
    } else if (body.action === 'delete-preset' && typeof body.presetId === 'string') {
      state.adminSiteConfig.exclusivePresets = state.adminSiteConfig.exclusivePresets.filter(
        (p) => p.id !== body.presetId
      );
    }

    saveServerState(state);
    broadcastGlobal({ type: 'site-config:updated', siteConfig: state.adminSiteConfig });
    res.json({ ok: true, siteConfig: state.adminSiteConfig });
  });

  // Update Feature Flags (broadcast live!)
  app.patch('/api/admin/features', requireAdminAuth, (req, res) => {
    const patch = req.body || {};
    for (const key of Object.keys(state.featureFlags) as (keyof typeof state.featureFlags)[]) {
      if (typeof patch[key] === 'boolean') {
        state.featureFlags[key] = patch[key];
      }
    }
    saveServerState(state);
    broadcastGlobal({ type: 'featureFlags:updated', featureFlags: state.featureFlags });
    res.json({ ok: true, featureFlags: state.featureFlags });
  });

  // Ban / Unban participant
  app.post('/api/admin/users/:participantId/ban', requireAdminAuth, (req, res) => {
    const pid = req.params.participantId;
    if (!isSafeId(pid)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const ban = Boolean(req.body?.ban);
    if (ban) {
      if (!state.bannedParticipants.some((b) => b.participantId === pid)) {
        state.bannedParticipants.push({
          participantId: pid,
          name: String(req.body?.name || 'Usuário').slice(0, 40),
          reason: String(req.body?.reason || 'Suspenso pelo administrador').slice(0, 120),
          bannedAt: Date.now(),
        });
      }
      // Kick from all rooms
      for (const [projId, room] of Object.entries(state.projects)) {
        if (room.participants[pid]) {
          delete room.participants[pid];
          broadcastRoom(projId, {
            type: 'participant:kicked',
            participantId: pid,
            participants: sanitizeParticipants(room),
          });
        }
      }
    } else {
      state.bannedParticipants = state.bannedParticipants.filter((b) => b.participantId !== pid);
    }
    saveServerState(state);
    res.json({ ok: true });
  });

  // Lock / Unlock or Delete project from Admin
  app.patch('/api/admin/projects/:projectId', requireAdminAuth, (req, res) => {
    const room = state.projects[req.params.projectId];
    if (!room) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    if (typeof req.body?.locked === 'boolean') {
      room.locked = req.body.locked;
    }
    saveServerState(state);
    res.json({ ok: true });
  });

  app.delete('/api/admin/projects/:projectId', requireAdminAuth, (req, res) => {
    const pid = req.params.projectId;
    if (!isSafeId(pid) || !state.projects[pid]) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    delete state.projects[pid];
    for (const [tok, inv] of Object.entries(state.invites)) {
      if (inv.projectId === pid) delete state.invites[tok];
    }
    const mediaFolder = path.resolve(MEDIA_DIR, pid);
    if (mediaFolder.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(mediaFolder)) {
      fs.rmSync(mediaFolder, { recursive: true, force: true });
    }
    saveServerState(state);
    res.json({ ok: true });
  });

  // Resolve report
  app.patch('/api/admin/reports/:reportId', requireAdminAuth, (req, res) => {
    const rep = state.reports.find((r) => r.id === req.params.reportId);
    if (!rep) {
      res.status(404).json({ error: 'Denúncia não encontrada.' });
      return;
    }
    if (req.body?.status === 'resolved' || req.body?.status === 'dismissed' || req.body?.status === 'open') {
      rep.status = req.body.status;
    }
    saveServerState(state);
    res.json({ ok: true });
  });

  // Admin revoke any invite
  app.delete('/api/admin/invites/:token', requireAdminAuth, (req, res) => {
    const inv = state.invites[req.params.token];
    if (!inv) {
      res.status(404).json({ error: 'Convite não encontrado.' });
      return;
    }
    inv.status = 'revoked';
    saveServerState(state);
    broadcastRoom(inv.projectId, {
      type: 'invite:revoked',
      token: inv.token,
      invites: Object.values(state.invites).filter((i) => i.projectId === inv.projectId),
    });
    res.json({ ok: true });
  });

  // Terminate single or all admin sessions
  app.post('/api/admin/sessions/:sessionId/revoke', requireAdminAuth, (req, res) => {
    const sid = req.params.sessionId;
    delete state.adminSessions[sid];
    saveServerState(state);
    res.json({ ok: true });
  });

  app.post('/api/admin/sessions/revoke-all', requireAdminAuth, (_req, res) => {
    state.adminSessions = {};
    saveServerState(state);
    res.json({ ok: true });
  });

  // Maintenance Actions
  app.post('/api/admin/maintenance', requireAdminAuth, (req, res) => {
    const action = String(req.body?.action || '');
    if (action === 'purge-revoked-invites') {
      let count = 0;
      for (const [tok, inv] of Object.entries(state.invites)) {
        if (inv.status === 'revoked') {
          delete state.invites[tok];
          count++;
        }
      }
      saveServerState(state);
      res.json({ ok: true, message: `${count} convites revogados removidos.` });
      return;
    }
    if (action === 'prune-expired-sessions') {
      const before = Object.keys(state.adminSessions).length;
      pruneExpiredSessions();
      const after = Object.keys(state.adminSessions).length;
      res.json({ ok: true, message: `${before - after} sessões expiradas limpas.` });
      return;
    }
    if (action === 'clean-orphan-media') {
      let cleaned = 0;
      if (fs.existsSync(MEDIA_DIR)) {
        for (const folder of fs.readdirSync(MEDIA_DIR)) {
          if (!state.projects[folder]) {
            const p = path.resolve(MEDIA_DIR, folder);
            if (p.startsWith(MEDIA_DIR + path.sep)) {
              fs.rmSync(p, { recursive: true, force: true });
              cleaned++;
            }
          }
        }
      }
      res.json({ ok: true, message: `${cleaned} pastas de mídia órfãs limpas.` });
      return;
    }
    if (action === 'export-backup') {
      const safeSnapshot = {
        exportedAt: new Date().toISOString(),
        featureFlags: state.featureFlags,
        telemetry: state.telemetry,
        projectsCount: Object.keys(state.projects).length,
        invitesCount: Object.keys(state.invites).length,
        reports: state.reports,
      };
      res.json({ ok: true, backup: safeSnapshot });
      return;
    }
    res.status(400).json({ error: 'Ação de manutenção desconhecida.' });
  });

  // Update Admin Security Settings / Rotate Passcode
  app.post('/api/admin/settings/security', requireAdminAuth, (req, res) => {
    const { newPasscode, maxAttempts, lockoutMinutes } = req.body || {};
    if (typeof maxAttempts === 'number' && maxAttempts >= 3 && maxAttempts <= 20) {
      state.adminSecurity.maxAttempts = Math.round(maxAttempts);
    }
    if (typeof lockoutMinutes === 'number' && lockoutMinutes >= 1 && lockoutMinutes <= 120) {
      state.adminSecurity.lockoutMinutes = Math.round(lockoutMinutes);
    }
    if (typeof newPasscode === 'string' && newPasscode.trim().length > 0) {
      if (newPasscode.trim().length < 4) {
        res.status(400).json({ error: 'Nova senha deve ter no mínimo 4 caracteres.' });
        return;
      }
      const { hash, salt } = hashPasscode(newPasscode);
      state.adminSecurity.passcodeHash = hash;
      state.adminSecurity.passcodeSalt = salt;
    }
    saveServerState(state);
    res.json({ ok: true });
  });

  const server = http.createServer(app);

  // ==================== VITE / STATIC SERVING ====================
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use('/Eclipse-edit', express.static(distDir));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'attach-hmr-http-server',
          config(cfg) {
            cfg.server = cfg.server || {};
            cfg.server.hmr = { server };
          },
        },
      ],
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // ==================== WEBSOCKET SERVER (/ws) ====================
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath !== '/ws') {
      // Allow Vite HMR upgrade listener attached to `server` to handle non-/ws upgrades
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const meta: WsClientMeta = {
      ws,
      projectId: null,
      participantId: null,
      name: 'Visitante',
      role: 'viewer',
    };
    allSockets.add(meta);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          projectId?: string;
          participantId?: string;
          participantToken?: string;
          ownerKey?: string;
          project?: Project;
          actionLabel?: string;
          currentTime?: number;
        };

        if (msg.type === 'join' && isSafeId(msg.projectId)) {
          const room = state.projects[msg.projectId];
          if (!room || room.locked) {
            ws.send(JSON.stringify({ type: 'error', error: 'Sala não encontrada.' }));
            return;
          }

          const isOwner = Boolean(
            msg.ownerKey && verifyConstantTimeString(sha256Hex(msg.ownerKey), room.ownerKeyHash)
          );
          const pid = isSafeId(msg.participantId) ? msg.participantId : room.ownerId;
          const part = room.participants[pid];
          const isPartValid = Boolean(
            part &&
              part.tokenHash &&
              msg.participantToken &&
              verifyConstantTimeString(sha256Hex(msg.participantToken), part.tokenHash)
          );

          if (!isOwner && !isPartValid) {
            ws.send(JSON.stringify({ type: 'error', error: 'Não autorizado na sala.' }));
            return;
          }

          // Leave old room if any
          if (meta.projectId && rooms.get(meta.projectId)) {
            rooms.get(meta.projectId)?.delete(meta);
          }

          meta.projectId = msg.projectId;
          meta.participantId = isOwner ? room.ownerId : pid;
          meta.name = isOwner ? room.ownerName : part?.name || 'Editor';
          meta.role = isOwner ? 'owner' : part?.role || 'viewer';

          if (!rooms.has(msg.projectId)) rooms.set(msg.projectId, new Set());
          rooms.get(msg.projectId)!.add(meta);

          if (room.participants[meta.participantId]) {
            room.participants[meta.participantId].online = true;
            room.participants[meta.participantId].lastSeenAt = Date.now();
          }

          ws.send(
            JSON.stringify({
              type: 'init',
              project: room.project,
              assetsMeta: room.assetsMeta,
              participants: sanitizeParticipants(room),
              history: room.history.slice(-80),
              version: room.version,
              role: meta.role,
            })
          );

          broadcastRoom(
            msg.projectId,
            {
              type: 'presence:update',
              participants: sanitizeParticipants(room),
            },
            ws
          );
          return;
        }

        if (msg.type === 'project:sync' && meta.projectId && msg.project) {
          const room = state.projects[meta.projectId];
          if (!room || room.locked) return;
          if (meta.role === 'viewer') {
            ws.send(JSON.stringify({ type: 'error', error: 'Modo somente leitura.' }));
            return;
          }
          room.project = msg.project;
          room.version += 1;
          room.updatedAt = Date.now();
          if (msg.actionLabel) {
            room.history.push({
              id: `hist_${crypto.randomBytes(4).toString('hex')}`,
              actorId: meta.participantId || 'unknown',
              actorName: meta.name,
              action: String(msg.actionLabel).slice(0, 90),
              timestamp: Date.now(),
            });
            if (room.history.length > 120) {
              room.history = room.history.slice(-120);
            }
          }
          saveServerState(state);

          broadcastRoom(
            meta.projectId,
            {
              type: 'project:updated',
              project: room.project,
              version: room.version,
              actorId: meta.participantId,
              actorName: meta.name,
              history: room.history.slice(-80),
            },
            ws
          );
          return;
        }

        if (msg.type === 'cursor:move' && meta.projectId && typeof msg.currentTime === 'number') {
          const room = state.projects[meta.projectId];
          if (room && meta.participantId && room.participants[meta.participantId]) {
            room.participants[meta.participantId].cursorTime = msg.currentTime;
            room.participants[meta.participantId].lastSeenAt = Date.now();
            broadcastRoom(
              meta.projectId,
              {
                type: 'presence:update',
                participants: sanitizeParticipants(room),
              },
              ws
            );
          }
        }
      } catch {
        // ignore malformed websocket JSON
      }
    });

    ws.on('close', () => {
      allSockets.delete(meta);
      if (meta.projectId) {
        const set = rooms.get(meta.projectId);
        if (set) {
          set.delete(meta);
          if (set.size === 0) rooms.delete(meta.projectId);
        }
        const room = state.projects[meta.projectId];
        if (room && meta.participantId && room.participants[meta.participantId]) {
          room.participants[meta.participantId].online = false;
          room.participants[meta.participantId].lastSeenAt = Date.now();
          broadcastRoom(meta.projectId, {
            type: 'presence:update',
            participants: sanitizeParticipants(room),
          });
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Eclipse Edit server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
