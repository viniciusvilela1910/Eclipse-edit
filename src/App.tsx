import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { HomeStudio } from './components/HomeStudio';
import { InviteJoinScreen } from './components/InviteJoinScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { StudioEditor } from './components/StudioEditor';
import { BUILTIN_BACKGROUNDS } from './data/libraries';
import {
  AdminExclusivePreset,
  AdminSiteConfig,
  AspectRatioId,
  CustomFont,
  CustomPreset,
  FeatureFlags,
  MediaAsset,
  Project,
} from './types/editor';
import {
  ActiveCollabSession,
  DEFAULT_FEATURE_FLAGS,
  fetchPublicConfig,
  loadLocalAdminSiteConfig,
  sendTelemetryEvent,
} from './utils/collabClient';
import {
  createBaseClip,
  createEmptyProject,
  enrichMediaMetadata,
  fastPrepareMediaFile,
  recalculateMainTrackSequential,
  uid,
} from './utils/projectHelpers';
import {
  cacheMediaInMemory,
  deleteProjectDraft,
  getAllMediaRecords,
  listCustomFonts,
  listCustomPresets,
  listProjectDrafts,
  registerCustomFontInDocument,
  saveCustomFont,
  saveCustomPreset,
  saveMediaRecord,
  saveProjectDraft,
} from './utils/storage';

export default function App() {
  const [drafts, setDrafts] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [assetsMap, setAssetsMap] = useState<Map<string, MediaAsset>>(new Map());
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);

  // Public feature flags, ADM published site config & secret Admin session (strictly in React memory)
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [siteConfig, setSiteConfig] = useState<AdminSiteConfig>(() => loadLocalAdminSiteConfig());
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [showAdminAuth, setShowAdminAuth] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  // Collaboration Invite onboarding
  const [inviteTokenFromUrl, setInviteTokenFromUrl] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('invite');
    } catch {
      return null;
    }
  });
  const [initialCollabSession, setInitialCollabSession] = useState<ActiveCollabSession | null>(null);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<Project[]>([]);
  const [redoStack, setRedoStack] = useState<Project[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  // Hydrate drafts, media metadata, custom fonts, custom presets & public flags
  useEffect(() => {
    const init = async () => {
      void fetchPublicConfig().then((cfg) => {
        setFeatureFlags(cfg.featureFlags);
        setSiteConfig(cfg.siteConfig);
      });
      try {
        const [loadedDrafts, loadedMedia, loadedFonts, loadedPresets] = await Promise.all([
          listProjectDrafts(),
          getAllMediaRecords(),
          listCustomFonts(),
          listCustomPresets(),
        ]);
        setDrafts(loadedDrafts);
        const map = new Map<string, MediaAsset>();
        for (const rec of loadedMedia) {
          map.set(rec.id, rec.asset);
          cacheMediaInMemory(rec.asset, rec.blob);
        }
        setAssetsMap(map);

        for (const f of loadedFonts) {
          await registerCustomFontInDocument(f);
        }
        setCustomFonts(loadedFonts);
        setCustomPresets(loadedPresets);
      } catch {
        // Fallback cleanly if IndexedDB restricted
      }
    };
    void init();
  }, []);

  const persistDraftSoon = useCallback((proj: Project) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveProjectDraft(proj).then(async () => {
        const refreshed = await listProjectDrafts();
        setDrafts(refreshed);
      });
    }, 350);
  }, []);

  const handleChangeProject = useCallback(
    (next: Project, recordHistory = true) => {
      setActiveProject((prev) => {
        if (prev && recordHistory) {
          setUndoStack((u) => [...u.slice(-29), prev]);
          setRedoStack([]);
        }
        const stamped = { ...next, updatedAt: Date.now() };
        persistDraftSoon(stamped);
        return stamped;
      });
    },
    [persistDraftSoon]
  );

  const handleUndo = useCallback(() => {
    if (!activeProject || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, activeProject]);
    setActiveProject(prev);
    persistDraftSoon(prev);
  }, [activeProject, undoStack, persistDraftSoon]);

  const handleRedo = useCallback(() => {
    if (!activeProject || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, activeProject]);
    setActiveProject(next);
    persistDraftSoon(next);
  }, [activeProject, redoStack, persistDraftSoon]);

  // Global keyboard shortcuts (Ctrl+Z / Ctrl+Y)
  useEffect(() => {
    if (!activeProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProject, handleUndo, handleRedo]);

  const handleCreateProject = async (
    name: string,
    aspectRatio: AspectRatioId,
    files: File[],
    starterBgId?: string
  ) => {
    const project = createEmptyProject(name, aspectRatio);
    const nextAssets = new Map(assetsMap);
    const clips = [];
    const pendingJobs: { file: File; asset: MediaAsset; clipId: string }[] = [];

    if (files.length > 0) {
      for (const file of files) {
        const { asset } = fastPrepareMediaFile(file);
        nextAssets.set(asset.id, asset);
        const clip = createBaseClip({
          trackType: 'main',
          assetId: asset.id,
          name: asset.name,
          startTime: 0,
          duration: Math.min(15, asset.duration),
          sourceDuration: asset.duration,
        });
        clips.push(clip);
        pendingJobs.push({ file, asset, clipId: clip.id });
      }
      project.clips = recalculateMainTrackSequential(clips);
    } else if (starterBgId) {
      const bg = BUILTIN_BACKGROUNDS.find((b) => b.id === starterBgId) || BUILTIN_BACKGROUNDS[2];
      nextAssets.set(bg.id, {
        id: bg.id,
        name: bg.label,
        kind: 'background',
        mimeType: 'text/plain',
        duration: 5,
        bgStyle: bg.style,
      });
      project.clips = [
        createBaseClip({
          trackType: 'main',
          assetId: bg.id,
          name: bg.label,
          startTime: 0,
          duration: 5,
        }),
      ];
    }

    // Open editor IMMEDIATELY with 0ms wait on disk/video seek
    setAssetsMap(nextAssets);
    setInitialCollabSession(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProject(project);
    void sendTelemetryEvent('projectsCreated');

    // Persist draft + enrich thumbnails & exact video durations in parallel background
    void (async () => {
      try {
        await saveProjectDraft(project);
        const enrichedPairs = await Promise.all(
          pendingJobs.map(async ({ file, asset, clipId }) => {
            const patch = await enrichMediaMetadata(file, asset.id);
            const updatedAsset: MediaAsset = { ...asset, ...patch };
            await saveMediaRecord(updatedAsset, file);
            return { clipId, updatedAsset };
          })
        );

        if (enrichedPairs.length > 0) {
          setAssetsMap((prev) => {
            const m = new Map(prev);
            for (const { updatedAsset } of enrichedPairs) {
              m.set(updatedAsset.id, updatedAsset);
            }
            return m;
          });

          const byClip = new Map(enrichedPairs.map((p) => [p.clipId, p.updatedAsset]));
          const firstThumb = enrichedPairs.find((p) => p.updatedAsset.thumbnailUrl)?.updatedAsset.thumbnailUrl;

          setActiveProject((curr) => {
            if (!curr || curr.id !== project.id) return curr;
            const nextClips = recalculateMainTrackSequential(
              curr.clips.map((c) => {
                const ua = byClip.get(c.id);
                if (!ua) return c;
                const nextDur = ua.kind === 'video' ? Math.min(15, ua.duration) : c.duration;
                return {
                  ...c,
                  duration: nextDur,
                  sourceDuration: ua.duration,
                };
              })
            );
            const updatedProj: Project = {
              ...curr,
              thumbnailDataUrl: curr.thumbnailDataUrl || firstThumb,
              clips: nextClips,
              updatedAt: Date.now(),
            };
            void saveProjectDraft(updatedProj).then(async () => {
              setDrafts(await listProjectDrafts());
            });
            return updatedProj;
          });
        } else {
          setDrafts(await listProjectDrafts());
        }
      } catch {
        // ignore background persistence failure
      }
    })();
  };

  const handleImportFont = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    const customFont: CustomFont = {
      id: uid('font'),
      name: cleanName,
      fontFamily: `"Custom_${cleanName.replace(/[^a-zA-Z0-9]/g, '')}"`,
      dataUrl,
    };
    await registerCustomFontInDocument(customFont);
    await saveCustomFont(customFont);
    setCustomFonts((prev) => [customFont, ...prev]);
  };

  const handleSaveCustomPreset = async (preset: CustomPreset) => {
    await saveCustomPreset(preset);
    setCustomPresets((prev) => [preset, ...prev]);
  };

  const handleLaunchExclusivePreset = async (preset: AdminExclusivePreset) => {
    // Save into local CustomPresets if not already stored
    if (!customPresets.some((p) => p.id === preset.id)) {
      const savedPreset: CustomPreset = {
        id: preset.id,
        name: preset.name,
        description: preset.description,
        lightingSummary: preset.badge,
        createdAt: preset.createdAt,
        color: preset.color,
      };
      await saveCustomPreset(savedPreset);
      setCustomPresets((prev) => [savedPreset, ...prev]);
    }

    // Create starter project with preset color grading and ratio
    const bg = BUILTIN_BACKGROUNDS[2];
    const nextAssets = new Map(assetsMap);
    nextAssets.set(bg.id, {
      id: bg.id,
      name: bg.label,
      kind: 'background',
      mimeType: 'text/plain',
      duration: 5,
      bgStyle: bg.style,
    });
    const project = createEmptyProject(preset.name, preset.ratio);
    project.clips = [
      {
        ...createBaseClip({
          trackType: 'main',
          assetId: bg.id,
          name: `${preset.name} · Base`,
          startTime: 0,
          duration: 5,
        }),
        color: { ...preset.color },
      },
    ];
    setAssetsMap(nextAssets);
    setInitialCollabSession(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProject(project);
    void saveProjectDraft(project).then(async () => {
      setDrafts(await listProjectDrafts());
    });
  };

  const clearInviteParam = () => {
    setInviteTokenFromUrl(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history error
    }
  };

  return (
    <>
      {activeProject ? (
        <StudioEditor
          key={activeProject.id}
          project={activeProject}
          initialAssets={assetsMap}
          customFonts={customFonts}
          customPresets={customPresets}
          featureFlags={featureFlags}
          initialCollabSession={initialCollabSession}
          onNotifyFlagsUpdated={setFeatureFlags}
          onChangeProject={handleChangeProject}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onBackHome={async () => {
            await saveProjectDraft(activeProject);
            setDrafts(await listProjectDrafts());
            setInitialCollabSession(null);
            setActiveProject(null);
          }}
          onRegisterAsset={(asset) => {
            setAssetsMap((prev) => new Map(prev).set(asset.id, asset));
          }}
          onImportFont={handleImportFont}
          onSaveCustomPreset={handleSaveCustomPreset}
        />
      ) : (
        <HomeStudio
          drafts={drafts}
          maintenanceMode={featureFlags.maintenanceMode}
          siteConfig={siteConfig}
          onTriggerSecretAdmin={() => {
            if (adminToken) setShowAdminPanel(true);
            else setShowAdminAuth(true);
          }}
          onLaunchExclusivePreset={(preset) => void handleLaunchExclusivePreset(preset)}
          onCreateProject={handleCreateProject}
          onOpenProject={(p) => {
            setInitialCollabSession(null);
            setUndoStack([]);
            setRedoStack([]);
            setActiveProject(p);
          }}
          onDuplicateProject={async (p) => {
            const copy: Project = {
              ...p,
              id: uid('proj'),
              name: `${p.name} (Cópia)`,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
            await saveProjectDraft(copy);
            setDrafts(await listProjectDrafts());
          }}
          onDeleteProject={async (id) => {
            await deleteProjectDraft(id);
            setDrafts(await listProjectDrafts());
          }}
        />
      )}

      {inviteTokenFromUrl && !activeProject && (
        <InviteJoinScreen
          inviteToken={inviteTokenFromUrl}
          onCancel={clearInviteParam}
          onJoined={({ project, assets, session }) => {
            setAssetsMap((prev) => {
              const merged = new Map(prev);
              assets.forEach((v, k) => merged.set(k, v));
              return merged;
            });
            setInitialCollabSession(session);
            setUndoStack([]);
            setRedoStack([]);
            setActiveProject(project);
            clearInviteParam();
          }}
        />
      )}

      {showAdminAuth && (
        <AdminAuthModal
          onClose={() => setShowAdminAuth(false)}
          onSuccess={(token) => {
            setAdminToken(token);
            setShowAdminAuth(false);
            setShowAdminPanel(true);
          }}
        />
      )}

      {showAdminPanel && adminToken && (
        <AdminPanelModal
          token={adminToken}
          localDraftsCount={drafts.length}
          siteConfig={siteConfig}
          onSiteConfigChanged={setSiteConfig}
          onFlagsChanged={setFeatureFlags}
          onExitAdmMode={() => {
            setAdminToken(null);
            setShowAdminPanel(false);
          }}
        />
      )}

      <OfflineIndicator />
    </>
  );
}
