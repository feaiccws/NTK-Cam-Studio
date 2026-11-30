import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutEntry {
  keys: string[];
  description: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Slides & Navigation',
    items: [
      { keys: ['←'], description: 'Previous slide' },
      { keys: ['→'], description: 'Next slide' },
    ],
  },
  {
    title: 'Stage Layouts',
    items: [
      { keys: ['1'], description: 'Picture-in-Picture (Slides + Bubble)' },
      { keys: ['2'], description: 'Side-by-Side Split View' },
      { keys: ['3'], description: 'Screen / Slides Only' },
      { keys: ['4'], description: 'Camera Only' },
    ],
  },
  {
    title: 'Live Annotation Tools',
    items: [
      { keys: ['V'], description: 'Select & drag stage elements' },
      { keys: ['P'], description: 'Pen tool' },
      { keys: ['H'], description: 'Highlighter tool' },
      { keys: ['A'], description: 'Arrow callout tool' },
      { keys: ['L'], description: 'Laser pointer' },
      { keys: ['Ctrl / ⌘', 'Z'], description: 'Undo slides, overlays, layout, or ink' },
      { keys: ['Ctrl / ⌘', 'Shift', 'Z'], description: 'Redo last undone studio change' },
    ],
  },
  {
    title: 'Studio & Panels',
    items: [
      { keys: ['F'], description: 'Toggle Clean Feed full-stage preview' },
      { keys: ['?'], description: 'Open or close Keyboard Shortcuts' },
      { keys: ['Esc'], description: 'Close modal, exit Clean Feed, or Select tool' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-title"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        data-testid="keyboard-shortcuts-modal"
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl elevated-card overflow-hidden flex flex-col max-h-[88dvh] pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-brand-soft)] border border-[var(--accent-brand-border)] text-[var(--accent-brand)] flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="keyboard-shortcuts-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Press <kbd className="font-mono font-semibold text-[var(--text-primary)]">?</kbd> anytime to toggle this cheat sheet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="w-8 h-8 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcut Groups Grid */}
        <div className="p-5 overflow-y-auto studio-scroll grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {SHORTCUT_GROUPS.map((group) => (
            <section
              key={group.title}
              className="p-3.5 rounded-xl recessed-well space-y-2.5"
            >
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </h3>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li
                    key={item.description}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[var(--text-primary)] leading-snug">
                      {item.description}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((keyLabel, idx) => (
                        <React.Fragment key={keyLabel}>
                          {idx > 0 && (
                            <span className="text-[10px] text-[var(--text-muted)]">+</span>
                          )}
                          <kbd className="min-w-[24px] h-6 px-1.5 rounded-md elevated-card text-[11px] font-mono tabular-nums font-semibold text-[var(--text-primary)] inline-flex items-center justify-center">
                            {keyLabel}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-well)]/60 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[var(--text-muted)]">
            Shortcuts pause automatically while typing in text fields.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg studio-btn-active text-xs font-semibold transition-colors shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
