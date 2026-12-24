'use client';

import React from 'react';
import { Language } from '../i18n/translations';
import { ApiWebBeaconInput } from '../services/api';

export interface MajlisBeacon {
  enabled: boolean;
  uuid: string;
  major: string;
  minor: string;
}

/** Same defaults as the mobile app. */
export const DEFAULT_MAJLIS_BEACON: MajlisBeacon = {
  enabled: false,
  uuid: 'f7826da6-4fa2-4e98-8024-bc5b71e0893e',
  major: '1',
  minor: '1',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isBeaconNumber(value: string): boolean {
  return /^\d{1,5}$/.test(value.trim()) && Number(value) <= 65535;
}

/** Returns an error message, or `null` when the beacon is off or valid. */
export function majlisBeaconError(value: MajlisBeacon, lang: Language): string | null {
  if (
    !value.enabled ||
    (UUID_RE.test(value.uuid.trim()) &&
      isBeaconNumber(value.major) &&
      isBeaconNumber(value.minor))
  ) {
    return null;
  }
  return lang === 'ar'
    ? 'بيانات الإشارة غير صحيحة (UUID، من 0 إلى 65535)'
    : 'Invalid iBeacon: check the UUID and Major/Minor (0–65535).';
}

export function majlisBeaconTakenError(lang: Language): string {
  return lang === 'ar'
    ? 'هذه الإشارة مستخدمة في مجلس آخر. غيّر Major أو Minor.'
    : 'This beacon is already used by another Majlis. Change the Major or Minor.';
}

/** The API value, or `undefined` when the beacon is off. */
export function toBeaconInput(value: MajlisBeacon): ApiWebBeaconInput | undefined {
  if (!value.enabled) return undefined;
  return {
    uuid: value.uuid.trim().toLowerCase(),
    major: Number(value.major),
    minor: Number(value.minor),
  };
}

const FIELD =
  'w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#EEECE4]';

export const MajlisBeaconFields: React.FC<{
  lang: Language;
  value: MajlisBeacon;
  onChange: (value: MajlisBeacon) => void;
}> = ({ lang, value, onChange }) => (
  <div className="pt-2 border-t border-white/10 space-y-3">
    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#EEECE4] cursor-pointer">
      <input
        type="checkbox"
        checked={value.enabled}
        onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        className="accent-[#D4AF37]"
      />
      <span>
        {lang === 'ar'
          ? 'استخدام إشارة iBeacon لهذا المجلس'
          : 'Use an iBeacon for this Majlis'}
      </span>
    </label>

    {value.enabled && (
      <>
        <label className="block">
          <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">UUID</span>
          <input
            type="text"
            dir="ltr"
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            value={value.uuid}
            onChange={(e) => onChange({ ...value, uuid: e.target.value })}
            className={FIELD}
          />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          {(['major', 'minor'] as const).map((key) => (
            <label key={key} className="block min-w-0">
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {key === 'major' ? 'Major' : 'Minor'}
              </span>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                maxLength={5}
                autoComplete="off"
                value={value[key]}
                onChange={(e) => onChange({ ...value, [key]: e.target.value })}
                className={FIELD}
              />
            </label>
          ))}
        </div>
        <p className="text-[11px] text-[#9cb2a9]">
          {lang === 'ar'
            ? 'ستكتشف هواتف أندرويد التي عليها التطبيق هذا المجلس عندما تكون قرب الإشارة.'
            : 'Phones with the Android app will detect this Majlis when they are near the beacon.'}
        </p>
      </>
    )}
  </div>
);
