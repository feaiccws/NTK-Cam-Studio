import React, { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import type { ResolvedTheme, ThemePreference } from '../types/studio';
import { getThemeDisplayLabel } from '../utils/theme';

interface ThemeSwitcherProps {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemPrefersDark: boolean;
  onChangePreference: (next: ThemePreference) => void;
}

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'dark',
    label: 'Studio Noir',
    shortLabel: 'Noir',
    desc: 'Deep obsidian broadcast desk',
    icon: Moon,
  },
  {
    id: 'light',
    label: 'Daylight Atelier',
    shortLabel: 'Daylight',
    desc: 'Warm alabaster daytime studio',
    icon: Sun,
  },
  {
    id: 'system',
    label: 'Auto (System)',
    shortLabel: 'Auto',
    desc: 'Matches device appearance',
    icon: Monitor,
  },
];

/**
 * Compact header theme switcher button with a clean 3-option popover menu (Studio Noir, Daylight Atelier, Auto).
 */
export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  preference,
  resolvedTheme,
  systemPrefersDark,
  onChangePreference,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const ActiveIcon = preference === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  const displayLabel = getThemeDisplayLabel(preference, resolvedTheme);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Change theme (currently ${displayLabel})`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Theme: ${displayLabel}`}
        data-testid="theme-switcher-button"
        className="h-8 px-2.5 rounded-lg recessed-well studio-btn text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <ActiveIcon
          className={`w-3.5 h-3.5 shrink-0 ${
            resolvedTheme === 'light'
              ? 'text-amber-600'
              : 'text-indigo-400'
          }`}
        />
        <span className="hidden 2xl:inline text-[11px] font-semibold">
          {preference === 'system' ? 'Auto' : preference === 'dark' ? 'Noir' : 'Daylight'}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Theme options"
          data-testid="theme-switcher-menu"
          className="absolute right-0 mt-2 w-60 rounded-2xl elevated-card p-1.5 z-50"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Studio Appearance
          </div>
          {THEME_OPTIONS.map(({ id, label, desc, icon: Icon }) => {
            const active = preference === id;
            const subtitle =
              id === 'system'
                ? `Matches OS (${systemPrefersDark ? 'Studio Noir' : 'Daylight Atelier'})`
                : desc;
            return (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                data-testid={`theme-option-${id}`}
                onClick={() => {
                  onChangePreference(id);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'studio-pill-active border border-transparent'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[var(--accent-brand)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      {subtitle}
                    </div>
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ThemeSegmentedControlProps {
  preference: ThemePreference;
  systemPrefersDark: boolean;
  onChangePreference: (next: ThemePreference) => void;
}

/**
 * 3-way segmented theme picker for mobile bottom sheets & settings sections.
 */
export const ThemeSegmentedControl: React.FC<ThemeSegmentedControlProps> = ({
  preference,
  systemPrefersDark,
  onChangePreference,
}) => {
  return (
    <div
      role="group"
      aria-label="App theme"
      className="grid grid-cols-3 gap-1.5 p-1 rounded-xl recessed-well"
    >
      {THEME_OPTIONS.map(({ id, shortLabel, icon: Icon }) => {
        const active = preference === id;
        const ariaText =
          id === 'system'
            ? `System theme (${systemPrefersDark ? 'Studio Noir' : 'Daylight Atelier'})`
            : `${shortLabel} theme`;
        return (
          <button
            key={id}
            type="button"
            aria-label={ariaText}
            aria-pressed={active}
            onClick={() => onChangePreference(id)}
            className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              active
                ? 'elevated-card text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
};
