import { useEffect, useMemo, useState } from 'react';

function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0s';
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export function useClaimWindowCountdown(params: {
  startTime?: number;
  endTime?: number;
  windowActive?: boolean | null;
  hasStarted?: boolean | null;
}): string {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  return useMemo(() => {
    const { startTime, endTime, windowActive, hasStarted } = params;

    if (startTime == null && endTime == null) {
      return 'Checking…';
    }

    if (hasStarted === false && startTime != null && now < startTime) {
      return `Opens in ${formatCountdown(startTime - now)}`;
    }

    if (windowActive === false) {
      return 'Closed';
    }

    if (endTime == null) {
      return windowActive ? 'Open' : 'Checking…';
    }

    const remaining = endTime - now;
    if (remaining <= 0) {
      return 'Closed';
    }

    return `${formatCountdown(remaining)} left`;
  }, [params.startTime, params.endTime, params.windowActive, params.hasStarted, now]);
}
