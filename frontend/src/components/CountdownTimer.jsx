import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

function getRemainingMs(expiresAt) {
  return Math.max(0, new Date(expiresAt).getTime() - Date.now());
}

export default function CountdownTimer({ expiresAt, onExpire, compact = false }) {
  const [remainingMs, setRemainingMs] = useState(() => getRemainingMs(expiresAt));

  useEffect(() => {
    setRemainingMs(getRemainingMs(expiresAt));
    let expiredNotified = false;

    const timer = setInterval(() => {
      const next = getRemainingMs(expiresAt);
      setRemainingMs(next);
      if (next <= 0 && !expiredNotified) {
        expiredNotified = true;
        clearInterval(timer);
        if (typeof onExpire === 'function') {
          onExpire();
        }
      }
    }, 500);

    return () => clearInterval(timer);
  }, [expiresAt, onExpire]);

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isUrgent = totalSeconds > 0 && totalSeconds <= 30;
  const isExpired = totalSeconds <= 0;

  return (
    <span
      className={`countdown-pill ${isExpired ? 'expired' : isUrgent ? 'urgent' : ''} ${compact ? 'compact' : ''}`}
      aria-live="polite"
    >
      <Clock size={compact ? 14 : 16} />
      <span className="countdown-digits">{isExpired ? '00:00' : formatted}</span>
      {!compact && (
        <span className="countdown-label">{isExpired ? 'Expired' : 'remaining'}</span>
      )}
    </span>
  );
}
