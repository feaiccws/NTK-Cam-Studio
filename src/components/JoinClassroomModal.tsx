import React, { useState } from 'react';
import { Radio, X } from 'lucide-react';
import { normalizeClassroomCode } from '../utils/liveClassroom';

interface JoinClassroomModalProps {
  open: boolean;
  onClose: () => void;
  onJoinCode: (code: string) => void;
}

export const JoinClassroomModal: React.FC<JoinClassroomModalProps> = ({
  open,
  onClose,
  onJoinCode,
}) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeClassroomCode(input);
    if (!normalized) {
      setError('Enter a valid 6-character code (e.g., ABC-123) or paste a classroom invite link.');
      return;
    }
    setError(null);
    setInput('');
    onJoinCode(normalized);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Join a Live Classroom"
      data-testid="join-classroom-modal"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl elevated-card p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] flex items-center justify-center">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Join Live Class
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">No login required</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close join class modal"
            className="w-7 h-7 rounded-lg studio-btn flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">
              Room Code or Invite Link
            </span>
            <input
              type="text"
              autoFocus
              data-testid="join-modal-code-input"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError(null);
              }}
              placeholder="ABC-123 or https://…?classroom=ABC-123"
              className="w-full h-10 px-3 rounded-xl recessed-well font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
            />
          </label>

          {error && (
            <p role="alert" className="text-[11px] text-[var(--signal-amber)]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-xl studio-btn text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="join-modal-submit-btn"
              className="h-9 px-4 rounded-xl studio-btn-active text-xs font-semibold"
            >
              Continue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
