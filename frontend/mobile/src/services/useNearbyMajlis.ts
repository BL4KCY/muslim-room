import { useEffect, useRef, useState } from 'react';
import { detectBeaconMobile } from './api';
import { BeaconListenerStatus, DetectedBeacon, startBeaconListener } from './beacons';

export interface NearbyMajlis {
  eventId: number;
  title: string;
}

const RECHECK_UNKNOWN_MS = 60_000; // beacon not registered: ask the server again after this
const RETRY_AFTER_ERROR_MS = 5_000; // lookup failed (offline/signed out): retry after this
const LOST_AFTER_MS = 30_000; // beacon not heard for this long = we left

/**
 * Always-on nearby Majlis detection (foreground). Listens for iBeacons,
 * resolves each new one once through `/beacons/detect`, and exposes the
 * Majlis you're next to until you walk away or dismiss it.
 */
export function useNearbyMajlis(enabled: boolean) {
  const [nearby, setNearby] = useState<NearbyMajlis | null>(null);
  const [status, setStatus] = useState<BeaconListenerStatus | null>(null);
  const dismissedRef = useRef<Set<number>>(new Set());
  const nearbyRef = useRef<NearbyMajlis | null>(null);
  nearbyRef.current = nearby;

  useEffect(() => {
    if (!enabled) {
      setNearby(null);
      return;
    }
    const known = new Map<string, { checkedAt: number; eventId: number | null; lastSeen: number }>();
    const inFlight = new Set<string>();
    const failedAt = new Map<string, number>();

    const handle = (b: DetectedBeacon) => {
      const key = `${b.uuid}/${b.major}/${b.minor}`;
      const now = Date.now();
      const entry = known.get(key);
      if (entry) {
        entry.lastSeen = now;
        if (entry.eventId !== null || now - entry.checkedAt < RECHECK_UNKNOWN_MS) return;
      }
      if (inFlight.has(key)) return;
      const failed = failedAt.get(key);
      if (failed !== undefined && now - failed < RETRY_AFTER_ERROR_MS) return;
      inFlight.add(key);
      detectBeaconMobile(b.uuid, b.major, b.minor)
        .then((res) => {
          const eventId = res.detected && res.event ? res.event.id : null;
          known.set(key, { checkedAt: Date.now(), eventId, lastSeen: Date.now() });
          if (eventId !== null && res.event && !dismissedRef.current.has(eventId)) {
            setNearby({ eventId, title: res.event.title });
          }
        })
        .catch(() => {
          // Offline or signed out: don't cache, so the next advertisement retries
          failedAt.set(key, Date.now());
        })
        .finally(() => inFlight.delete(key));
    };

    const stop = startBeaconListener(handle, setStatus);

    const sweep = setInterval(() => {
      const current = nearbyRef.current;
      if (!current) return;
      const now = Date.now();
      let stillHere = false;
      for (const e of known.values()) {
        if (e.eventId === current.eventId && now - e.lastSeen < LOST_AFTER_MS) stillHere = true;
      }
      if (!stillHere) {
        dismissedRef.current.delete(current.eventId);
        setNearby(null);
      }
    }, 5_000);

    return () => {
      stop();
      clearInterval(sweep);
    };
  }, [enabled]);

  const dismiss = () => {
    if (nearbyRef.current) dismissedRef.current.add(nearbyRef.current.eventId);
    setNearby(null);
  };

  return { nearby, status, dismiss };
}
