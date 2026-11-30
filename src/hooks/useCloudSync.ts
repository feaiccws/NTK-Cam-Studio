import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../lib/firebase';
import type {
  SlideItem,
  StageConfig,
  StageDesignConfig,
  StudioScenePreset,
  ThemePreference,
} from '../types/studio';
import type { TeleprompterSettings } from '../components/Teleprompter';
import {
  buildMediaAssetMutableFields,
  buildPreferencesMutableFields,
  buildScenePresetMutableFields,
  buildSlideDeckMutableFields,
  buildSlideDocMutableFields,
  buildWorkspaceMutableFields,
  compressMediaAssetForCloud,
  compressSlideDataUrlForCloud,
  computeSyncFingerprint,
  DEFAULT_CLOUD_DECK_ID,
  DEFAULT_CLOUD_DECK_TITLE,
  hydrateMediaAssetFromCloud,
  hydratePreferencesFromCloud,
  hydrateScenePresetFromCloud,
  hydrateSlideFromCloud,
  MAX_CLOUD_SLIDES,
  sanitizeFirestoreId,
  STUDIO_PREFS_DOC_ID,
  type CloudMediaAssetKind,
  type HydratedCloudPreferences,
} from '../utils/cloudSync';

export type CloudSyncStatus = 'signed-out' | 'connecting' | 'syncing' | 'synced' | 'error';

export interface CloudDeckSummary {
  id: string;
  title: string;
  slideCount: number;
  activeSlideIndex: number;
  autoAdvanceLoop: boolean;
}

export interface CloudSyncLocalState {
  slides: SlideItem[];
  activeSlideIndex: number;
  autoAdvanceLoop: boolean;
  scenes: StudioScenePreset[];
  activeSceneId: string | null;
  themePreference: ThemePreference;
  stageConfig: StageConfig;
  stageDesign: StageDesignConfig;
  customVirtualBgUrl: string | null;
  teleprompter: TeleprompterSettings;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
}

export interface UseCloudSyncOptions {
  localState: CloudSyncLocalState;
  onApplyRemotePreferences: (prefs: HydratedCloudPreferences) => void;
  onApplyRemoteScenes: (scenes: StudioScenePreset[]) => void;
  onApplyRemoteActiveSceneId: (sceneId: string | null) => void;
  onApplyRemoteDeckSlides: (slides: SlideItem[], activeIndex?: number) => void;
  onApplyRemoteDeckMeta: (meta: { activeSlideIndex?: number; autoAdvanceLoop?: boolean }) => void;
  onApplyRemoteMediaAssets?: (assets: {
    watermarkLogoDataUrl: string | null;
    customVirtualBgUrl: string | null;
  }) => void;
}

export interface UseCloudSyncReturn {
  user: User | null;
  authReady: boolean;
  status: CloudSyncStatus;
  errorMessage: string | null;
  lastSyncedAt: Date | null;
  activeDeckId: string;
  activeDeckTitle: string;
  cloudDecks: CloudDeckSummary[];
  syncedCounts: {
    slides: number;
    scenes: number;
    assets: number;
    hasPreferences: boolean;
  };
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncNow: () => Promise<void>;
  switchCloudDeck: (deckId: string) => Promise<void>;
  createCloudDeck: (title: string) => Promise<void>;
  deleteCloudDeck: (deckId: string) => Promise<void>;
  renameActiveDeck: (title: string) => Promise<void>;
  dismissError: () => void;
}

export function useCloudSync({
  localState,
  onApplyRemotePreferences,
  onApplyRemoteScenes,
  onApplyRemoteActiveSceneId,
  onApplyRemoteDeckSlides,
  onApplyRemoteDeckMeta,
  onApplyRemoteMediaAssets,
}: UseCloudSyncOptions): UseCloudSyncReturn {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [status, setStatus] = useState<CloudSyncStatus>('signed-out');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [activeDeckId, setActiveDeckId] = useState<string>(DEFAULT_CLOUD_DECK_ID);
  const [activeDeckTitle, setActiveDeckTitle] = useState<string>(DEFAULT_CLOUD_DECK_TITLE);
  const [cloudDecks, setCloudDecks] = useState<CloudDeckSummary[]>([]);
  const [syncedCounts, setSyncedCounts] = useState({
    slides: 0,
    scenes: 0,
    assets: 0,
    hasPreferences: false,
  });

  // Always-fresh refs for callbacks and local studio state (prevents effect churn)
  const localStateRef = useRef(localState);
  localStateRef.current = localState;
  const activeDeckIdRef = useRef(activeDeckId);
  activeDeckIdRef.current = activeDeckId;
  const activeDeckTitleRef = useRef(activeDeckTitle);
  activeDeckTitleRef.current = activeDeckTitle;

  const callbacksRef = useRef({
    onApplyRemotePreferences,
    onApplyRemoteScenes,
    onApplyRemoteActiveSceneId,
    onApplyRemoteDeckSlides,
    onApplyRemoteDeckMeta,
    onApplyRemoteMediaAssets,
  });
  callbacksRef.current = {
    onApplyRemotePreferences,
    onApplyRemoteScenes,
    onApplyRemoteActiveSceneId,
    onApplyRemoteDeckSlides,
    onApplyRemoteDeckMeta,
    onApplyRemoteMediaAssets,
  };

  // Sync bookkeeping refs (echo-loop prevention + create vs update tracking)
  const hydratedRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const workspaceExistsRef = useRef(false);
  const prefsExistRef = useRef(false);
  const knownDeckIdsRef = useRef<Set<string>>(new Set());
  const knownSceneIdsRef = useRef<Set<string>>(new Set());
  const knownAssetIdsRef = useRef<Set<CloudMediaAssetKind>>(new Set());
  const knownSlideIdsRef = useRef<Set<string>>(new Set());

  const lastWorkspaceFpRef = useRef<string>('');
  const lastPrefsFpRef = useRef<string>('');
  const lastDeckMetaFpRef = useRef<string>('');
  const lastSceneFpsRef = useRef<Map<string, string>>(new Map());
  const lastAssetFpsRef = useRef<Map<CloudMediaAssetKind, string>>(new Map());
  const lastSlideFpsRef = useRef<Map<string, string>>(new Map());
  const compressedSlideCacheRef = useRef<
    Map<string, { dataUrl: string; width: number; height: number }>
  >(new Map());

  const reportSyncError = useCallback(
    (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch {
        // handleFirestoreError logs structured JSON diagnostics; surface friendly UI error
      }
      if (isFirestoreQuotaError(err)) {
        setErrorMessage(
          'Daily Cloud Sync quota reached. Your studio continues working locally; try again later.'
        );
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMessage(
          msg.toLowerCase().includes('permission')
            ? 'Cloud Sync permission denied. Please sign out and sign back in with a verified Google account.'
            : 'Cloud Sync could not reach Firestore. Check your connection and click Sync Now.'
        );
      }
      setStatus('error');
    },
    []
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        hydratedRef.current = false;
        workspaceExistsRef.current = false;
        prefsExistRef.current = false;
        knownDeckIdsRef.current.clear();
        knownSceneIdsRef.current.clear();
        knownAssetIdsRef.current.clear();
        knownSlideIdsRef.current.clear();
        lastWorkspaceFpRef.current = '';
        lastPrefsFpRef.current = '';
        lastDeckMetaFpRef.current = '';
        lastSceneFpsRef.current.clear();
        lastAssetFpsRef.current.clear();
        lastSlideFpsRef.current.clear();
        setCloudDecks([]);
        setActiveDeckId(DEFAULT_CLOUD_DECK_ID);
        setActiveDeckTitle(DEFAULT_CLOUD_DECK_TITLE);
        setSyncedCounts({ slides: 0, scenes: 0, assets: 0, hasPreferences: false });
        setLastSyncedAt(null);
        setErrorMessage(null);
        setStatus('signed-out');
      } else if (!nextUser.emailVerified) {
        setErrorMessage('Please verify your Google account email to enable Cloud Sync.');
        setStatus('error');
      }
    });
    return () => unsub();
  }, []);

  // Push local changes to Firestore (create vs update strictly respecting firestore.rules)
  const pushLocalChangesToCloud = useCallback(
    async (uid: string, forceAll = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setStatus('syncing');
      setErrorMessage(null);

      const cur = localStateRef.current;
      const deckId = sanitizeFirestoreId(activeDeckIdRef.current, DEFAULT_CLOUD_DECK_ID);
      const deckTitle = activeDeckTitleRef.current || DEFAULT_CLOUD_DECK_TITLE;

      try {
        // 1. Ensure Root Workspace Document (Master Gate for all subcollections)
        const workspacePath = `users/${uid}`;
        const workspaceRef = doc(db, 'users', uid);
        const workspaceMutable = buildWorkspaceMutableFields({
          displayName: auth.currentUser?.displayName || auth.currentUser?.email || 'Presenter',
          activeDeckId: deckId,
          activeSceneId: cur.activeSceneId,
        });
        const workspaceFp = computeSyncFingerprint(workspaceMutable);

        if (!workspaceExistsRef.current) {
          try {
            await setDoc(workspaceRef, {
              ownerId: uid,
              ...workspaceMutable,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            workspaceExistsRef.current = true;
            lastWorkspaceFpRef.current = workspaceFp;
          } catch (err) {
            reportSyncError(err, OperationType.CREATE, workspacePath);
            return;
          }
        } else if (forceAll || workspaceFp !== lastWorkspaceFpRef.current) {
          try {
            await updateDoc(workspaceRef, {
              ...workspaceMutable,
              updatedAt: serverTimestamp(),
            });
            lastWorkspaceFpRef.current = workspaceFp;
          } catch (err) {
            reportSyncError(err, OperationType.UPDATE, workspacePath);
            return;
          }
        }

        // 2. Sync Studio Preferences (/users/{uid}/preferences/studio)
        const prefsPath = `users/${uid}/preferences/${STUDIO_PREFS_DOC_ID}`;
        const prefsRef = doc(db, 'users', uid, 'preferences', STUDIO_PREFS_DOC_ID);
        const prefsMutable = buildPreferencesMutableFields({
          themePreference: cur.themePreference,
          stageConfig: cur.stageConfig,
          stageDesign: cur.stageDesign,
          teleprompter: cur.teleprompter,
          audioNormalizationEnabled: cur.audioNormalizationEnabled,
          audioTargetPeakDbfs: cur.audioTargetPeakDbfs,
        });
        const prefsFp = computeSyncFingerprint(prefsMutable);

        if (!prefsExistRef.current) {
          try {
            await setDoc(prefsRef, {
              ownerId: uid,
              ...prefsMutable,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            prefsExistRef.current = true;
            lastPrefsFpRef.current = prefsFp;
          } catch (err) {
            reportSyncError(err, OperationType.CREATE, prefsPath);
            return;
          }
        } else if (forceAll || prefsFp !== lastPrefsFpRef.current) {
          try {
            await updateDoc(prefsRef, {
              ...prefsMutable,
              updatedAt: serverTimestamp(),
            });
            lastPrefsFpRef.current = prefsFp;
          } catch (err) {
            reportSyncError(err, OperationType.UPDATE, prefsPath);
            return;
          }
        }

        // 3. Sync Scene Presets (/users/{uid}/scenes/{sceneId})
        const activeSceneIdSet = new Set<string>();
        for (const scene of cur.scenes) {
          const safeSceneId = sanitizeFirestoreId(scene.id, `scene-${activeSceneIdSet.size + 1}`);
          activeSceneIdSet.add(safeSceneId);
          const sceneMutable = buildScenePresetMutableFields(scene);
          const sceneFp = computeSyncFingerprint(sceneMutable);
          const scenePath = `users/${uid}/scenes/${safeSceneId}`;
          const sceneRef = doc(db, 'users', uid, 'scenes', safeSceneId);

          if (!knownSceneIdsRef.current.has(safeSceneId)) {
            try {
              await setDoc(sceneRef, {
                ownerId: uid,
                ...sceneMutable,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              knownSceneIdsRef.current.add(safeSceneId);
              lastSceneFpsRef.current.set(safeSceneId, sceneFp);
            } catch (err) {
              reportSyncError(err, OperationType.CREATE, scenePath);
              return;
            }
          } else if (forceAll || lastSceneFpsRef.current.get(safeSceneId) !== sceneFp) {
            try {
              await updateDoc(sceneRef, {
                ...sceneMutable,
                updatedAt: serverTimestamp(),
              });
              lastSceneFpsRef.current.set(safeSceneId, sceneFp);
            } catch (err) {
              reportSyncError(err, OperationType.UPDATE, scenePath);
              return;
            }
          }
        }

        // Delete scenes removed locally
        for (const existingSceneId of Array.from(knownSceneIdsRef.current)) {
          if (!activeSceneIdSet.has(existingSceneId)) {
            const delPath = `users/${uid}/scenes/${existingSceneId}`;
            try {
              await deleteDoc(doc(db, 'users', uid, 'scenes', existingSceneId));
              knownSceneIdsRef.current.delete(existingSceneId);
              lastSceneFpsRef.current.delete(existingSceneId);
            } catch (err) {
              reportSyncError(err, OperationType.DELETE, delPath);
              return;
            }
          }
        }

        // 4. Ensure Active Cloud Slide Deck (/users/{uid}/decks/{deckId}) before writing slides (Master Gate)
        const cappedSlides = cur.slides.slice(0, MAX_CLOUD_SLIDES);
        const deckPath = `users/${uid}/decks/${deckId}`;
        const deckRef = doc(db, 'users', uid, 'decks', deckId);
        const deckMutable = buildSlideDeckMutableFields({
          title: deckTitle,
          slideCount: cappedSlides.length,
          activeSlideIndex: cur.activeSlideIndex,
          autoAdvanceLoop: cur.autoAdvanceLoop,
        });
        const deckFp = computeSyncFingerprint(deckMutable);

        if (!knownDeckIdsRef.current.has(deckId)) {
          try {
            await setDoc(deckRef, {
              ownerId: uid,
              ...deckMutable,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            knownDeckIdsRef.current.add(deckId);
            lastDeckMetaFpRef.current = deckFp;
          } catch (err) {
            reportSyncError(err, OperationType.CREATE, deckPath);
            return;
          }
        } else if (forceAll || deckFp !== lastDeckMetaFpRef.current) {
          try {
            await updateDoc(deckRef, {
              ...deckMutable,
              updatedAt: serverTimestamp(),
            });
            lastDeckMetaFpRef.current = deckFp;
          } catch (err) {
            reportSyncError(err, OperationType.UPDATE, deckPath);
            return;
          }
        }

        // 5. Sync Slides (/users/{uid}/decks/{deckId}/slides/{slideId})
        const activeSlideIdSet = new Set<string>();
        for (let i = 0; i < cappedSlides.length; i += 1) {
          const slide = cappedSlides[i];
          const safeSlideId = sanitizeFirestoreId(slide.id, `slide-${i + 1}`);
          activeSlideIdSet.add(safeSlideId);

          const cacheKey = `${safeSlideId}:${slide.dataUrl.length}:${slide.dataUrl.slice(0, 48)}`;
          let compressed = compressedSlideCacheRef.current.get(cacheKey);
          if (!compressed) {
            const nextCompressed = await compressSlideDataUrlForCloud(
              slide.dataUrl,
              slide.width,
              slide.height
            );
            if (!nextCompressed) continue;
            compressed = nextCompressed;
            compressedSlideCacheRef.current.set(cacheKey, compressed);
          }

          const slideMutable = buildSlideDocMutableFields(
            slide,
            i,
            compressed.dataUrl,
            compressed.width,
            compressed.height
          );
          const slideFp = computeSyncFingerprint(slideMutable);
          const slidePath = `users/${uid}/decks/${deckId}/slides/${safeSlideId}`;
          const slideRef = doc(db, 'users', uid, 'decks', deckId, 'slides', safeSlideId);

          if (!knownSlideIdsRef.current.has(safeSlideId)) {
            try {
              await setDoc(slideRef, {
                ownerId: uid,
                deckId,
                ...slideMutable,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              knownSlideIdsRef.current.add(safeSlideId);
              lastSlideFpsRef.current.set(safeSlideId, slideFp);
            } catch (err) {
              reportSyncError(err, OperationType.CREATE, slidePath);
              return;
            }
          } else if (forceAll || lastSlideFpsRef.current.get(safeSlideId) !== slideFp) {
            try {
              await updateDoc(slideRef, {
                ...slideMutable,
                updatedAt: serverTimestamp(),
              });
              lastSlideFpsRef.current.set(safeSlideId, slideFp);
            } catch (err) {
              reportSyncError(err, OperationType.UPDATE, slidePath);
              return;
            }
          }
        }

        // Delete slides removed locally
        for (const existingSlideId of Array.from(knownSlideIdsRef.current)) {
          if (!activeSlideIdSet.has(existingSlideId)) {
            const delPath = `users/${uid}/decks/${deckId}/slides/${existingSlideId}`;
            try {
              await deleteDoc(doc(db, 'users', uid, 'decks', deckId, 'slides', existingSlideId));
              knownSlideIdsRef.current.delete(existingSlideId);
              lastSlideFpsRef.current.delete(existingSlideId);
            } catch (err) {
              reportSyncError(err, OperationType.DELETE, delPath);
              return;
            }
          }
        }

        // 6. Sync Custom Studio Media Assets (/users/{uid}/assets/{watermark-logo|virtual-bg})
        const desiredAssets: Array<{ kind: CloudMediaAssetKind; dataUrl: string | null }> = [
          { kind: 'watermark-logo', dataUrl: cur.stageDesign.watermark.logoDataUrl },
          { kind: 'virtual-bg', dataUrl: cur.customVirtualBgUrl },
        ];
        let syncedAssetCount = 0;

        for (const asset of desiredAssets) {
          const assetPath = `users/${uid}/assets/${asset.kind}`;
          const assetRef = doc(db, 'users', uid, 'assets', asset.kind);

          if (!asset.dataUrl) {
            if (knownAssetIdsRef.current.has(asset.kind)) {
              try {
                await deleteDoc(assetRef);
                knownAssetIdsRef.current.delete(asset.kind);
                lastAssetFpsRef.current.delete(asset.kind);
              } catch (err) {
                reportSyncError(err, OperationType.DELETE, assetPath);
                return;
              }
            }
            continue;
          }

          const cacheKey = `asset:${asset.kind}:${asset.dataUrl.length}:${asset.dataUrl.slice(0, 48)}`;
          let compressed = compressedSlideCacheRef.current.get(cacheKey);
          if (!compressed) {
            const nextCompressed = await compressMediaAssetForCloud(asset.dataUrl, asset.kind);
            if (!nextCompressed) continue;
            compressed = nextCompressed;
            compressedSlideCacheRef.current.set(cacheKey, compressed);
          }

          const assetMutable = buildMediaAssetMutableFields({
            kind: asset.kind,
            dataUrl: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
          });
          const assetFp = computeSyncFingerprint(assetMutable);
          syncedAssetCount += 1;

          if (!knownAssetIdsRef.current.has(asset.kind)) {
            try {
              await setDoc(assetRef, {
                ownerId: uid,
                ...assetMutable,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              knownAssetIdsRef.current.add(asset.kind);
              lastAssetFpsRef.current.set(asset.kind, assetFp);
            } catch (err) {
              reportSyncError(err, OperationType.CREATE, assetPath);
              return;
            }
          } else if (forceAll || lastAssetFpsRef.current.get(asset.kind) !== assetFp) {
            try {
              await updateDoc(assetRef, {
                dataUrl: assetMutable.dataUrl,
                width: assetMutable.width,
                height: assetMutable.height,
                updatedAt: serverTimestamp(),
              });
              lastAssetFpsRef.current.set(asset.kind, assetFp);
            } catch (err) {
              reportSyncError(err, OperationType.UPDATE, assetPath);
              return;
            }
          }
        }

        setSyncedCounts({
          slides: activeSlideIdSet.size,
          scenes: activeSceneIdSet.size,
          assets: syncedAssetCount,
          hasPreferences: prefsExistRef.current,
        });
        setLastSyncedAt(new Date());
        setStatus('synced');
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [reportSyncError]
  );

  // Bootstrap workspace & subscribe to top-level listeners (workspace, preferences, scenes, decks)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    let cancelled = false;
    const unsubs: Unsubscribe[] = [];

    const startSync = async () => {
      setStatus('connecting');
      setErrorMessage(null);
      hydratedRef.current = false;

      const workspacePath = `users/${uid}`;
      const workspaceRef = doc(db, 'users', uid);

      let initialWorkspaceExists = false;
      try {
        const snap = await getDoc(workspaceRef);
        if (cancelled) return;
        if (snap.exists()) {
          initialWorkspaceExists = true;
          workspaceExistsRef.current = true;
          const data = snap.data() as Record<string, unknown>;
          const remoteDeckId = sanitizeFirestoreId(
            typeof data.activeDeckId === 'string' ? data.activeDeckId : DEFAULT_CLOUD_DECK_ID,
            DEFAULT_CLOUD_DECK_ID
          );
          const remoteSceneId =
            typeof data.activeSceneId === 'string' && data.activeSceneId.trim()
              ? data.activeSceneId.trim()
              : null;

          activeDeckIdRef.current = remoteDeckId;
          setActiveDeckId(remoteDeckId);
          lastWorkspaceFpRef.current = computeSyncFingerprint(
            buildWorkspaceMutableFields({
              displayName: typeof data.displayName === 'string' ? data.displayName : '',
              activeDeckId: remoteDeckId,
              activeSceneId: remoteSceneId,
            })
          );
          if (remoteSceneId !== null) {
            callbacksRef.current.onApplyRemoteActiveSceneId(remoteSceneId);
          }
        }
      } catch (err) {
        if (!cancelled) {
          reportSyncError(err, OperationType.GET, workspacePath);
        }
        return;
      }

      if (!initialWorkspaceExists) {
        // Brand-new account: seed cloud workspace from current local studio state first!
        await pushLocalChangesToCloud(uid, true);
        if (cancelled) return;
      }

      // Attach real-time workspace listener
      unsubs.push(
        onSnapshot(
          workspaceRef,
          (snap) => {
            if (!snap.exists()) return;
            workspaceExistsRef.current = true;
            const data = snap.data() as Record<string, unknown>;
            const remoteDeckId = sanitizeFirestoreId(
              typeof data.activeDeckId === 'string' ? data.activeDeckId : DEFAULT_CLOUD_DECK_ID,
              DEFAULT_CLOUD_DECK_ID
            );
            const remoteSceneId =
              typeof data.activeSceneId === 'string' && data.activeSceneId.trim()
                ? data.activeSceneId.trim()
                : null;

            lastWorkspaceFpRef.current = computeSyncFingerprint(
              buildWorkspaceMutableFields({
                displayName: typeof data.displayName === 'string' ? data.displayName : '',
                activeDeckId: remoteDeckId,
                activeSceneId: remoteSceneId,
              })
            );

            if (remoteDeckId !== activeDeckIdRef.current) {
              activeDeckIdRef.current = remoteDeckId;
              setActiveDeckId(remoteDeckId);
            }
            callbacksRef.current.onApplyRemoteActiveSceneId(remoteSceneId);
          },
          (err) => reportSyncError(err, OperationType.GET, workspacePath)
        )
      );

      // Attach real-time studio preferences listener
      const prefsPath = `users/${uid}/preferences/${STUDIO_PREFS_DOC_ID}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', uid, 'preferences', STUDIO_PREFS_DOC_ID),
          (snap) => {
            if (!snap.exists()) {
              prefsExistRef.current = false;
              return;
            }
            prefsExistRef.current = true;
            const data = snap.data() as Record<string, unknown>;
            const hydrated = hydratePreferencesFromCloud(data);
            lastPrefsFpRef.current = computeSyncFingerprint(
              buildPreferencesMutableFields({
                themePreference: hydrated.themePreference,
                stageConfig: {
                  ...localStateRef.current.stageConfig,
                  ...hydrated.stagePatch,
                },
                stageDesign: {
                  ...localStateRef.current.stageDesign,
                  lowerThird: {
                    ...localStateRef.current.stageDesign.lowerThird,
                    ...hydrated.lowerThirdPatch,
                  },
                  watermark: {
                    ...localStateRef.current.stageDesign.watermark,
                    ...hydrated.watermarkPatch,
                  },
                },
                teleprompter: {
                  ...localStateRef.current.teleprompter,
                  ...hydrated.teleprompterPatch,
                },
                audioNormalizationEnabled: hydrated.audioNormalizationEnabled,
                audioTargetPeakDbfs: hydrated.audioTargetPeakDbfs,
              })
            );
            callbacksRef.current.onApplyRemotePreferences(hydrated);
            setSyncedCounts((prev) => ({ ...prev, hasPreferences: true }));
            setLastSyncedAt(new Date());
            setStatus('synced');
          },
          (err) => reportSyncError(err, OperationType.GET, prefsPath)
        )
      );

      // Attach real-time scenes listener (ownerId filter satisfies allow list)
      const scenesPath = `users/${uid}/scenes`;
      const scenesQuery = query(collection(db, 'users', uid, 'scenes'), where('ownerId', '==', uid));
      unsubs.push(
        onSnapshot(
          scenesQuery,
          (snap) => {
            const nextIds = new Set<string>();
            const nextFps = new Map<string, string>();
            const remoteScenes: StudioScenePreset[] = [];

            snap.forEach((docSnap) => {
              const hydrated = hydrateScenePresetFromCloud(
                docSnap.id,
                docSnap.data() as Record<string, unknown>
              );
              if (hydrated) {
                nextIds.add(hydrated.id);
                nextFps.set(
                  hydrated.id,
                  computeSyncFingerprint(buildScenePresetMutableFields(hydrated))
                );
                remoteScenes.push(hydrated);
              }
            });

            // Sort deterministically: built-in scenes first, then alphabetical by name
            remoteScenes.sort((a, b) => {
              if (Boolean(a.isBuiltIn) !== Boolean(b.isBuiltIn)) {
                return a.isBuiltIn ? -1 : 1;
              }
              return a.name.localeCompare(b.name);
            });

            knownSceneIdsRef.current = nextIds;
            lastSceneFpsRef.current = nextFps;

            if (remoteScenes.length > 0) {
              callbacksRef.current.onApplyRemoteScenes(remoteScenes);
            }
            setSyncedCounts((prev) => ({ ...prev, scenes: remoteScenes.length }));
            setLastSyncedAt(new Date());
            setStatus('synced');
          },
          (err) => reportSyncError(err, OperationType.LIST, scenesPath)
        )
      );

      // Attach real-time custom media assets listener (watermark logo + virtual background)
      const assetsPath = `users/${uid}/assets`;
      const assetsQuery = query(collection(db, 'users', uid, 'assets'), where('ownerId', '==', uid));
      unsubs.push(
        onSnapshot(
          assetsQuery,
          (snap) => {
            const nextAssetIds = new Set<CloudMediaAssetKind>();
            const nextAssetFps = new Map<CloudMediaAssetKind, string>();
            let watermarkLogoDataUrl: string | null = null;
            let customVirtualBgUrl: string | null = null;

            snap.forEach((docSnap) => {
              const hydrated = hydrateMediaAssetFromCloud(
                docSnap.id,
                docSnap.data() as Record<string, unknown>
              );
              if (hydrated) {
                nextAssetIds.add(hydrated.kind);
                nextAssetFps.set(
                  hydrated.kind,
                  computeSyncFingerprint(buildMediaAssetMutableFields(hydrated))
                );
                if (hydrated.kind === 'watermark-logo') {
                  watermarkLogoDataUrl = hydrated.dataUrl;
                } else if (hydrated.kind === 'virtual-bg') {
                  customVirtualBgUrl = hydrated.dataUrl;
                }
              }
            });

            knownAssetIdsRef.current = nextAssetIds;
            lastAssetFpsRef.current = nextAssetFps;
            callbacksRef.current.onApplyRemoteMediaAssets?.({
              watermarkLogoDataUrl,
              customVirtualBgUrl,
            });
            setSyncedCounts((prev) => ({ ...prev, assets: nextAssetIds.size }));
            setLastSyncedAt(new Date());
          },
          (err) => reportSyncError(err, OperationType.LIST, assetsPath)
        )
      );

      // Attach real-time cloud decks list listener
      const decksPath = `users/${uid}/decks`;
      const decksQuery = query(collection(db, 'users', uid, 'decks'), where('ownerId', '==', uid));
      unsubs.push(
        onSnapshot(
          decksQuery,
          (snap) => {
            const nextDeckIds = new Set<string>();
            const summaries: CloudDeckSummary[] = [];

            snap.forEach((docSnap) => {
              const d = docSnap.data() as Record<string, unknown>;
              nextDeckIds.add(docSnap.id);
              summaries.push({
                id: docSnap.id,
                title:
                  typeof d.title === 'string' && d.title.trim()
                    ? d.title.trim()
                    : DEFAULT_CLOUD_DECK_TITLE,
                slideCount: typeof d.slideCount === 'number' ? d.slideCount : 0,
                activeSlideIndex: typeof d.activeSlideIndex === 'number' ? d.activeSlideIndex : 0,
                autoAdvanceLoop: Boolean(d.autoAdvanceLoop),
              });
            });

            knownDeckIdsRef.current = nextDeckIds;
            summaries.sort((a, b) => a.title.localeCompare(b.title));
            setCloudDecks(summaries);

            const currentSummary = summaries.find((d) => d.id === activeDeckIdRef.current);
            if (currentSummary) {
              setActiveDeckTitle(currentSummary.title);
              activeDeckTitleRef.current = currentSummary.title;
              lastDeckMetaFpRef.current = computeSyncFingerprint(
                buildSlideDeckMutableFields({
                  title: currentSummary.title,
                  slideCount: currentSummary.slideCount,
                  activeSlideIndex: currentSummary.activeSlideIndex,
                  autoAdvanceLoop: currentSummary.autoAdvanceLoop,
                })
              );
              callbacksRef.current.onApplyRemoteDeckMeta({
                activeSlideIndex: currentSummary.activeSlideIndex,
                autoAdvanceLoop: currentSummary.autoAdvanceLoop,
              });
            }
          },
          (err) => reportSyncError(err, OperationType.LIST, decksPath)
        )
      );

      hydratedRef.current = true;
      setStatus('synced');
    };

    void startSync();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, pushLocalChangesToCloud, reportSyncError, user]);

  // Subscribe to the currently active deck's slides subcollection
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    const safeDeckId = sanitizeFirestoreId(activeDeckId, DEFAULT_CLOUD_DECK_ID);
    const slidesPath = `users/${uid}/decks/${safeDeckId}/slides`;
    const slidesQuery = query(
      collection(db, 'users', uid, 'decks', safeDeckId, 'slides'),
      where('ownerId', '==', uid),
      where('deckId', '==', safeDeckId)
    );

    const unsub = onSnapshot(
      slidesQuery,
      (snap) => {
        const nextSlideIds = new Set<string>();
        const nextSlideFps = new Map<string, string>();
        const ordered: Array<{ orderIndex: number; slide: SlideItem }> = [];

        snap.forEach((docSnap) => {
          const hydrated = hydrateSlideFromCloud(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (hydrated) {
            nextSlideIds.add(hydrated.slide.id);
            nextSlideFps.set(
              hydrated.slide.id,
              computeSyncFingerprint(
                buildSlideDocMutableFields(
                  hydrated.slide,
                  hydrated.orderIndex,
                  hydrated.slide.dataUrl,
                  hydrated.slide.width,
                  hydrated.slide.height
                )
              )
            );
            ordered.push(hydrated);
          }
        });

        ordered.sort((a, b) => a.orderIndex - b.orderIndex);
        knownSlideIdsRef.current = nextSlideIds;
        lastSlideFpsRef.current = nextSlideFps;

        if (ordered.length > 0) {
          callbacksRef.current.onApplyRemoteDeckSlides(ordered.map((o) => o.slide));
        }
        setSyncedCounts((prev) => ({ ...prev, slides: ordered.length }));
        setLastSyncedAt(new Date());
        if (hydratedRef.current) {
          setStatus('synced');
        }
      },
      (err) => reportSyncError(err, OperationType.LIST, slidesPath)
    );

    return () => unsub();
  }, [activeDeckId, authReady, reportSyncError, user]);

  // Debounced local -> cloud synchronization whenever studio state changes while signed in
  const localChangeSignature = useRef('');
  const nextSignature = computeSyncFingerprint({
    activeDeckId,
    activeDeckTitle,
    activeSlideIndex: localState.activeSlideIndex,
    autoAdvanceLoop: localState.autoAdvanceLoop,
    slideCount: localState.slides.length,
    slideMeta: localState.slides.map((s) => ({
      id: s.id,
      title: s.title,
      len: s.dataUrl.length,
      notes: s.notes ?? '',
      sec: s.autoAdvanceSec ?? 0,
      tr: s.transition ?? 'fade',
      adj: s.adjustments,
    })),
    scenes: localState.scenes,
    activeSceneId: localState.activeSceneId,
    themePreference: localState.themePreference,
    stage: {
      aspectRatio: localState.stageConfig.aspectRatio,
      resolution: localState.stageConfig.resolution,
      layout: localState.stageConfig.layout,
      backdropId: localState.stageConfig.backdropId,
      slidePadding: localState.stageConfig.slidePadding,
      slideRadius: localState.stageConfig.slideRadius,
    },
    lowerThird: {
      name: localState.stageDesign.lowerThird.name,
      title: localState.stageDesign.lowerThird.title,
      style: localState.stageDesign.lowerThird.style,
      accentColor: localState.stageDesign.lowerThird.accentColor,
    },
    watermark: {
      text: localState.stageDesign.watermark.text,
      opacity: localState.stageDesign.watermark.opacity,
      size: localState.stageDesign.watermark.size,
      logoLen: localState.stageDesign.watermark.logoDataUrl?.length ?? 0,
      logoHead: localState.stageDesign.watermark.logoDataUrl?.slice(0, 40) ?? '',
    },
    customBg: {
      len: localState.customVirtualBgUrl?.length ?? 0,
      head: localState.customVirtualBgUrl?.slice(0, 40) ?? '',
    },
    teleprompter: {
      script: localState.teleprompter.script,
      fontSize: localState.teleprompter.fontSize,
      scrollSpeed: localState.teleprompter.scrollSpeed,
    },
    audioNorm: localState.audioNormalizationEnabled,
    audioPeak: localState.audioTargetPeakDbfs,
  });

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !hydratedRef.current) return;
    if (localChangeSignature.current === nextSignature) return;
    localChangeSignature.current = nextSignature;

    const timer = window.setTimeout(() => {
      void pushLocalChangesToCloud(user.uid, false);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [authReady, nextSignature, pushLocalChangesToCloud, user]);

  const signInWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    setStatus('connecting');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setStatus(auth.currentUser ? 'synced' : 'signed-out');
        return;
      }
      setErrorMessage(
        code === 'auth/popup-blocked'
          ? 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.'
          : 'Google sign-in could not be completed. Please try again.'
      );
      setStatus('error');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setErrorMessage(null);
    await signOut(auth);
  }, []);

  const syncNow = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    await pushLocalChangesToCloud(user.uid, true);
  }, [pushLocalChangesToCloud, user]);

  const switchCloudDeck = useCallback(
    async (nextDeckId: string) => {
      if (!user || !user.emailVerified) return;
      const safeId = sanitizeFirestoreId(nextDeckId, DEFAULT_CLOUD_DECK_ID);
      const target = cloudDecks.find((d) => d.id === safeId);
      activeDeckIdRef.current = safeId;
      setActiveDeckId(safeId);
      if (target) {
        activeDeckTitleRef.current = target.title;
        setActiveDeckTitle(target.title);
      }
      knownSlideIdsRef.current.clear();
      lastSlideFpsRef.current.clear();

      const workspacePath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          activeDeckId: safeId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportSyncError(err, OperationType.UPDATE, workspacePath);
      }
    },
    [cloudDecks, reportSyncError, user]
  );

  const createCloudDeck = useCallback(
    async (rawTitle: string) => {
      if (!user || !user.emailVerified) return;
      const title = rawTitle.trim().slice(0, 100) || `Deck ${cloudDecks.length + 1}`;
      const newDeckId = sanitizeFirestoreId(`deck-${Date.now()}`, `deck-${Date.now()}`);
      activeDeckIdRef.current = newDeckId;
      activeDeckTitleRef.current = title;
      setActiveDeckId(newDeckId);
      setActiveDeckTitle(title);
      knownSlideIdsRef.current.clear();
      lastSlideFpsRef.current.clear();
      await pushLocalChangesToCloud(user.uid, true);
    },
    [cloudDecks.length, pushLocalChangesToCloud, user]
  );

  const deleteCloudDeck = useCallback(
    async (deckIdToDelete: string) => {
      if (!user || !user.emailVerified) return;
      const safeId = sanitizeFirestoreId(deckIdToDelete, '');
      if (!safeId) return;

      const remainingDecks = cloudDecks.filter((d) => d.id !== safeId);
      if (remainingDecks.length === 0) {
        setErrorMessage('Keep at least one cloud deck in your workspace.');
        return;
      }

      setStatus('syncing');
      setErrorMessage(null);
      const uid = user.uid;

      try {
        // Delete all slides inside the deck first so no orphaned slide documents remain
        const slidesSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'decks', safeId, 'slides'),
            where('ownerId', '==', uid),
            where('deckId', '==', safeId)
          )
        );
        for (const slideDoc of slidesSnap.docs) {
          await deleteDoc(doc(db, 'users', uid, 'decks', safeId, 'slides', slideDoc.id));
        }

        // Delete the deck document itself
        await deleteDoc(doc(db, 'users', uid, 'decks', safeId));
        knownDeckIdsRef.current.delete(safeId);

        if (activeDeckIdRef.current === safeId) {
          const fallback = remainingDecks[0];
          activeDeckIdRef.current = fallback.id;
          activeDeckTitleRef.current = fallback.title;
          setActiveDeckId(fallback.id);
          setActiveDeckTitle(fallback.title);
          knownSlideIdsRef.current.clear();
          lastSlideFpsRef.current.clear();

          await updateDoc(doc(db, 'users', uid), {
            activeDeckId: fallback.id,
            updatedAt: serverTimestamp(),
          });
        }

        setLastSyncedAt(new Date());
        setStatus('synced');
      } catch (err) {
        reportSyncError(err, OperationType.DELETE, `users/${uid}/decks/${safeId}`);
      }
    },
    [cloudDecks, reportSyncError, user]
  );

  const renameActiveDeck = useCallback(
    async (rawTitle: string) => {
      const nextTitle = rawTitle.trim().slice(0, 100);
      if (!nextTitle) return;
      activeDeckTitleRef.current = nextTitle;
      setActiveDeckTitle(nextTitle);
      if (user && user.emailVerified) {
        await pushLocalChangesToCloud(user.uid, false);
      }
    },
    [pushLocalChangesToCloud, user]
  );

  const dismissError = useCallback(() => {
    setErrorMessage(null);
    setStatus(user ? 'synced' : 'signed-out');
  }, [user]);

  return {
    user,
    authReady,
    status,
    errorMessage,
    lastSyncedAt,
    activeDeckId,
    activeDeckTitle,
    cloudDecks,
    syncedCounts,
    signInWithGoogle,
    signOutUser,
    syncNow,
    switchCloudDeck,
    createCloudDeck,
    deleteCloudDeck,
    renameActiveDeck,
    dismissError,
  };
}
