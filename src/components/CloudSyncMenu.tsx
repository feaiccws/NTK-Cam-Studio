import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Download,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { UseCloudSyncReturn } from '../hooks/useCloudSync';

interface CloudSyncMenuProps {
  sync: UseCloudSyncReturn;
  align?: 'left' | 'right';
  onExportProjectBundle: () => void;
  onImportProjectBundle: (file: File) => Promise<string | null>;
}

function formatSyncTime(date: Date | null): string {
  if (!date) return 'Not synced yet';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function CloudSyncMenu({
  sync,
  align = 'left',
  onExportProjectBundle,
  onImportProjectBundle,
}: CloudSyncMenuProps) {
  const [open, setOpen] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');
  const [creatingDeck, setCreatingDeck] = useState(false);
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState(false);
  const [deletingDeck, setDeletingDeck] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const menuRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const isSignedIn = Boolean(sync.user);
  const isBusy = sync.status === 'connecting' || sync.status === 'syncing';
  const isError = sync.status === 'error';

  const initials = (sync.user?.displayName || sync.user?.email || 'U')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const handleCreateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeckName.trim()) return;
    setCreatingDeck(true);
    try {
      await sync.createCloudDeck(newDeckName);
      setNewDeckName('');
    } finally {
      setCreatingDeck(false);
    }
  };

  const handleDeleteCurrentDeck = async () => {
    setDeletingDeck(true);
    try {
      await sync.deleteCloudDeck(sync.activeDeckId);
      setConfirmDeleteDeck(false);
    } finally {
      setDeletingDeck(false);
    }
  };

  const handleExportClick = () => {
    onExportProjectBundle();
    setBackupNotice({
      kind: 'ok',
      text: 'Downloaded offline studio backup (.ntkstudio.json).',
    });
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = await onImportProjectBundle(file);
    if (err) {
      setBackupNotice({ kind: 'err', text: err });
    } else {
      setBackupNotice({ kind: 'ok', text: `Restored studio project from ${file.name}.` });
    }
  };

  const canDeleteDeck = sync.cloudDecks.length > 1;

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="cloud-sync-btn"
        onClick={() => {
          setConfirmDeleteDeck(false);
          setOpen((v) => !v);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={isSignedIn ? 'Cloud sync account and project backup' : 'Cloud sync and project backup'}
        title={isSignedIn ? `Cloud Sync · ${sync.activeDeckTitle}` : 'Cloud Sync & Offline Backup'}
        className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
          isError
            ? 'bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300'
            : isSignedIn
              ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:brightness-110'
              : 'recessed-well studio-btn text-[var(--text-primary)]'
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-brand)] shrink-0" />
        ) : isError ? (
          <span className="w-2 h-2 rounded-full led-amber shrink-0" aria-hidden="true" />
        ) : (
          <span
            className={`w-2 h-2 rounded-full led-emerald shrink-0 ${isSignedIn ? 'pulse-led' : ''}`}
            aria-hidden="true"
          />
        )}

        <span className="hidden md:inline">
          {isBusy ? 'Syncing' : isError ? 'Sync Paused' : isSignedIn ? 'Cloud Synced' : 'Cloud'}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Cloud Sync and Project Backup"
          data-testid="cloud-sync-popover"
          className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} mt-2 w-[332px] sm:w-[364px] rounded-2xl elevated-card z-50 overflow-hidden`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
              <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                Cloud Sync &amp; Project Backup
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Cloud Sync menu"
              className="w-7 h-7 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4 max-h-[80dvh] overflow-y-auto studio-scroll">
            {sync.errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-100"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0 leading-relaxed">{sync.errorMessage}</div>
                <button
                  type="button"
                  onClick={sync.dismissError}
                  aria-label="Dismiss sync error"
                  className="text-amber-700 dark:text-amber-300 hover:opacity-80"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!isSignedIn ? (
              <div className="space-y-3.5">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Sign in with Google to sync slide decks, scenes, studio settings, and uploaded
                  logos & virtual backgrounds across devices.
                </p>

                <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] p-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Slide decks, speaker notes & pacing timers</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <Palette className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Custom scene presets & webcam effects</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Custom watermark logos & virtual backgrounds</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                    <span>Theme, lower third & teleprompter script</span>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="google-signin-btn"
                  disabled={isBusy}
                  onClick={() => void sync.signInWithGoogle()}
                  className="w-full h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.28a12 12 0 0 0 0 10.76l4-3.1Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
                      />
                    </svg>
                  )}
                  <span>{isBusy ? 'Connecting...' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Account Summary */}
                <div className="flex items-center gap-3">
                  {sync.user?.photoURL ? (
                    <img
                      src={sync.user.photoURL}
                      alt={sync.user.displayName || 'Account avatar'}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full border border-slate-200 dark:border-[#2A303E] object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {sync.user?.displayName || 'Signed-In Presenter'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {sync.user?.email}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium inline-flex items-center gap-1 shrink-0 ${
                      isBusy
                        ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                        : isError
                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    ) : (
                      <Check className="w-2.5 h-2.5" />
                    )}
                    <span>{isBusy ? 'Syncing' : isError ? 'Paused' : 'Live'}</span>
                  </span>
                </div>

                {/* Synced Inventory */}
                <div className="grid grid-cols-4 gap-1.5">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] px-2 py-2 text-center">
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      {sync.syncedCounts.slides}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Slides</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] px-2 py-2 text-center">
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      {sync.syncedCounts.scenes}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Scenes</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] px-2 py-2 text-center">
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      {sync.syncedCounts.assets}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Assets</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] px-2 py-2 text-center">
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 leading-5">
                      {sync.syncedCounts.hasPreferences ? 'On' : 'Ready'}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Prefs</div>
                  </div>
                </div>

                {/* Cloud Deck Selector + Safe Delete */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="cloud-deck-select"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                    >
                      Active Cloud Deck
                    </label>
                    {canDeleteDeck && !confirmDeleteDeck && (
                      <button
                        type="button"
                        data-testid="cloud-delete-deck-btn"
                        onClick={() => setConfirmDeleteDeck(true)}
                        className="text-[11px] font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete Deck</span>
                      </button>
                    )}
                  </div>

                  <select
                    id="cloud-deck-select"
                    value={sync.activeDeckId}
                    onChange={(e) => {
                      setConfirmDeleteDeck(false);
                      void sync.switchCloudDeck(e.target.value);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B37] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  >
                    {sync.cloudDecks.length === 0 ? (
                      <option value={sync.activeDeckId}>{sync.activeDeckTitle}</option>
                    ) : (
                      sync.cloudDecks.map((deck) => (
                        <option key={deck.id} value={deck.id}>
                          {deck.title} ({deck.slideCount} slides)
                        </option>
                      ))
                    )}
                  </select>

                  {confirmDeleteDeck && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-rose-800 dark:text-rose-200 leading-snug">
                        Delete &ldquo;{sync.activeDeckTitle}&rdquo; and its slides?
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDeck(false)}
                          className="h-7 px-2 rounded-md bg-white dark:bg-[#171A22] border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid="cloud-confirm-delete-deck-btn"
                          disabled={deletingDeck}
                          onClick={() => void handleDeleteCurrentDeck()}
                          className="h-7 px-2.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold disabled:opacity-50"
                        >
                          {deletingDeck ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleCreateDeck(e)} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newDeckName}
                      onChange={(e) => setNewDeckName(e.target.value)}
                      placeholder="Save current slides as new deck..."
                      maxLength={80}
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B37] text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                    <button
                      type="submit"
                      disabled={!newDeckName.trim() || creatingDeck}
                      aria-label="Save new cloud deck"
                      className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1B1F2A] dark:hover:bg-[#252B39] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-40 transition-colors shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </form>
                </div>

                {/* Sync Footer & Actions */}
                <div className="pt-2 border-t border-slate-200 dark:border-[#1F232D] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Updated {formatSyncTime(sync.lastSyncedAt)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="cloud-sync-now-btn"
                      disabled={isBusy}
                      onClick={() => void sync.syncNow()}
                      className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1B1F2A] dark:hover:bg-[#252B39] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>Sync Now</span>
                    </button>
                    <button
                      type="button"
                      data-testid="cloud-signout-btn"
                      onClick={() => void sync.signOutUser()}
                      className="h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 dark:bg-transparent dark:hover:bg-rose-500/10 border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 hover:text-rose-700 dark:text-slate-300 dark:hover:text-rose-300 inline-flex items-center gap-1 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Offline Single-File Project Backup & Restore (Works Signed-In or Offline) */}
            <div className="pt-3 border-t border-slate-200 dark:border-[#1F232D] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <HardDrive className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Offline Project File (.ntkstudio.json)</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="export-project-bundle-btn"
                  onClick={handleExportClick}
                  className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1B1F2A] dark:hover:bg-[#252B39] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Backup</span>
                </button>
                <button
                  type="button"
                  data-testid="import-project-bundle-btn"
                  onClick={() => importInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1B1F2A] dark:hover:bg-[#252B39] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restore Backup</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,.ntkstudio.json,application/json"
                  onChange={(e) => void handleImportFileChange(e)}
                  className="hidden"
                />
              </div>
              {backupNotice && (
                <p
                  data-testid="project-backup-notice"
                  className={`text-[11px] rounded-lg px-2.5 py-1.5 border ${
                    backupNotice.kind === 'err'
                      ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200'
                      : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-200'
                  }`}
                >
                  {backupNotice.text}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
