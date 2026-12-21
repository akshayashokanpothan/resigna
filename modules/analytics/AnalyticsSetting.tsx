'use client';

import { useEffect, useState } from 'react';
import { Switch } from '@/shared/components/Choice';
import { onConsentChange, readConsent, writeConsent } from './consent';

/** Settings switch: share anonymous usage data (page views and click positions) from this browser. */
export function AnalyticsSwitch() {
  const [on, setOn] = useState(true);

  useEffect(() => {
    const sync = () => setOn(readConsent() !== 'denied');
    sync();
    return onConsentChange(sync);
  }, []);

  return (
    <Switch
      label="Share usage data to improve Resigna"
      hideLabel
      checked={on}
      onCheckedChange={(next) => writeConsent(next ? 'granted' : 'denied')}
    />
  );
}
