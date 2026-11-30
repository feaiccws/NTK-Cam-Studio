import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed top-[106px] md:top-auto left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:bottom-4 md:right-4 z-40 flex items-center gap-2 rounded-full glass-bar px-3.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap"
    >
      <span className="w-2 h-2 rounded-full led-amber pulse-led shrink-0" aria-hidden="true" />
      <WifiOff className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" aria-hidden="true" />
      <span>Offline Mode — Local slides &amp; recording ready</span>
    </div>
  );
};
