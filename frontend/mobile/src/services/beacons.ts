import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { BleManager, ScanMode } from 'react-native-ble-plx';

export interface DetectedBeacon {
  uuid: string;
  major: number;
  minor: number;
  rssi: number | null;
}

/** Default iBeacon UUID suggested when a host enables a beacon for a Majlis. */
export const DEFAULT_BEACON_UUID = 'f7826da6-4fa2-4e98-8024-bc5b71e0893e';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidBeaconUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function isValidBeaconNumber(value: string): boolean {
  if (!/^\d{1,5}$/.test(value.trim())) return false;
  const n = Number(value);
  return n >= 0 && n <= 65535;
}

function base64ToBytes(b64: string): Uint8Array | null {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/=+$/, '');
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const ch of clean) {
    const v = chars.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/**
 * iBeacon frame inside BLE manufacturer data:
 * 4C 00 (Apple) | 02 15 | 16B uuid | 2B major | 2B minor | 1B tx power
 */
export function parseIBeacon(manufacturerDataB64: string | null): Omit<DetectedBeacon, 'rssi'> | null {
  if (!manufacturerDataB64) return null;
  const b = base64ToBytes(manufacturerDataB64);
  if (!b || b.length < 25) return null;
  if (b[0] !== 0x4c || b[1] !== 0x00 || b[2] !== 0x02 || b[3] !== 0x15) return null;
  const hex = Array.from(b.slice(4, 20), (x) => x.toString(16).padStart(2, '0')).join('');
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { uuid, major: (b[20] << 8) | b[21], minor: (b[22] << 8) | b[23] };
}

async function ensureScanPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const api = Number(Platform.Version);
  const wanted =
    api >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const res = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
}

let manager: BleManager | null = null;

export type BeaconListenerStatus = 'scanning' | 'denied' | 'unsupported' | 'bluetooth_off' | 'error';

/**
 * Continuously listens for iBeacons while the app is in the foreground.
 * `onBeacon` fires for every advertisement (callers must throttle).
 * Restarts by itself when Bluetooth is toggled or the app returns to the
 * foreground. Returns a function that stops everything.
 *
 * Android only: iOS hides iBeacon advertisements from CoreBluetooth, so it
 * would need CoreLocation ranging (not implemented). Scanning stops when the
 * app is backgrounded; true background scanning needs a foreground service.
 */
export function startBeaconListener(
  onBeacon: (beacon: DetectedBeacon) => void,
  onStatus: (status: BeaconListenerStatus) => void
): () => void {
  if (Platform.OS !== 'android') {
    onStatus('unsupported');
    return () => {};
  }
  let stopped = false;
  let scanning = false;
  let permitted: boolean | null = null;
  manager = manager ?? new BleManager();
  const m = manager;

  const stopScan = () => {
    if (scanning) {
      m.stopDeviceScan();
      scanning = false;
    }
  };

  const startScan = async () => {
    if (stopped || scanning || AppState.currentState !== 'active') return;
    if (permitted === null) permitted = await ensureScanPermissions();
    if (!permitted) {
      onStatus('denied');
      return;
    }
    if (stopped || scanning) return;
    if ((await m.state()) !== 'PoweredOn') {
      onStatus('bluetooth_off');
      return;
    }
    scanning = true;
    onStatus('scanning');
    m.startDeviceScan(null, { allowDuplicates: true, scanMode: ScanMode.LowPower }, (error, device) => {
      if (error) {
        stopScan();
        onStatus('error');
        return;
      }
      const parsed = parseIBeacon(device?.manufacturerData ?? null);
      if (parsed) onBeacon({ ...parsed, rssi: device?.rssi ?? null });
    });
  };

  const stateSub = m.onStateChange((state) => {
    if (state === 'PoweredOn') void startScan();
    else {
      stopScan();
      onStatus('bluetooth_off');
    }
  }, true);

  const appSub = AppState.addEventListener('change', (next) => {
    if (next === 'active') void startScan();
    else stopScan();
  });

  return () => {
    stopped = true;
    stateSub.remove();
    appSub.remove();
    stopScan();
  };
}
