'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export function DbHealthBanner() {
  const [status, setStatus] = useState<'idle' | 'ok' | 'down'>('idle');
  const [checking, setChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      setStatus(res.ok ? 'ok' : 'down');
    } catch {
      setStatus('down');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  if (status !== 'down') return null;

  return (
    <div className="sticky top-0 z-50 w-full bg-destructive/15 border-b border-destructive/30 px-3 py-2 text-xs sm:text-sm text-destructive">
      <div className="flex items-center justify-between gap-3">
        <span>
          We cannot reach the database right now. Some content may be missing.
        </span>
        <Button
          type="button"
          variant="outline"
          className="h-7 px-3 text-xs"
          onClick={checkHealth}
          disabled={checking}
        >
          {checking ? 'Checking...' : 'Retry'}
        </Button>
      </div>
    </div>
  );
}
