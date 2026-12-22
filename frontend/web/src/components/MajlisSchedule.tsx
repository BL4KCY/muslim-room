'use client';

import React, { useEffect, useState } from 'react';
import { Language } from '../i18n/translations';
import {
  WEB_CITIES,
  WebCity,
  fetchWebCurrentUser,
  parseApiDate,
  updateWebCity,
} from '../services/api';

const CITY_AR: Record<WebCity, string> = {
  Casablanca: 'الدار البيضاء',
  Rabat: 'الرباط',
  Sidi_Slimane: 'سيدي سليمان',
  Berlin: 'برلين',
  BenGuerir: 'ابن جرير',
  Guercif: 'جرسيف',
  Taoujdate: 'تاوجطات',
  Marrakech: 'مراكش',
  Sidi_Bibi: 'سيدي بيبي',
  Khmissate: 'الخميسات',
  Global: 'كل المدن',
};

export function webCityLabel(city: WebCity, lang: Language): string {
  return lang === 'ar' ? CITY_AR[city] ?? city : city.replace('_', ' ');
}

/** API date -> value of an `<input type="datetime-local">` (local time). */
export function toLocalInput(value: string | null | undefined): string {
  const ms = parseApiDate(value);
  if (ms === null) return '';
  const offset = new Date(ms).getTimezoneOffset() * 60_000;
  return new Date(ms - offset).toISOString().slice(0, 16);
}

/** The backend requires a timezone; an empty field clears the date. */
export function fromLocalInput(value: string): string | null {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export interface MajlisPlaceTime {
  city: WebCity;
  startsAt: string;
  endsAt: string;
}

export const EMPTY_PLACE_TIME: MajlisPlaceTime = {
  city: 'Global',
  startsAt: '',
  endsAt: '',
};

/** Returns an error message, or `null` when the times are consistent. */
export function placeTimeError(value: MajlisPlaceTime, lang: Language): string | null {
  if (value.startsAt && value.endsAt && value.endsAt <= value.startsAt) {
    return lang === 'ar'
      ? 'يجب أن يكون وقت النهاية بعد وقت البداية.'
      : 'The end time must be after the start time.';
  }
  return null;
}

const FIELD =
  'w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#EEECE4] [color-scheme:dark]';

export const MajlisPlaceTimeFields: React.FC<{
  lang: Language;
  value: MajlisPlaceTime;
  onChange: (value: MajlisPlaceTime) => void;
}> = ({ lang, value, onChange }) => (
  <div className="space-y-3">
    <label className="block">
      <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
        {lang === 'ar' ? 'المدينة' : 'City'}
      </span>
      <select
        value={value.city}
        onChange={(e) => onChange({ ...value, city: e.target.value as WebCity })}
        className={FIELD}
      >
        {WEB_CITIES.map((city) => (
          <option key={city} value={city}>
            {webCityLabel(city, lang)}
          </option>
        ))}
      </select>
      {value.city !== 'Global' && (
        <span className="block text-[11px] text-[#9cb2a9] mt-1">
          {lang === 'ar'
            ? 'لن يرى المجلس إلا من هم في هذه المدينة (وأنت).'
            : 'Only people in this city (and you) will see this Majlis.'}
        </span>
      )}
    </label>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {(['startsAt', 'endsAt'] as const).map((key) => (
        <label key={key} className="block min-w-0">
          <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
            {key === 'startsAt'
              ? lang === 'ar' ? 'البداية (اختياري)' : 'Starts (optional)'
              : lang === 'ar' ? 'النهاية (اختياري)' : 'Ends (optional)'}
          </span>
          <input
            type="datetime-local"
            value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            className={FIELD}
          />
        </label>
      ))}
    </div>
  </div>
);

export const MajlisPlaceTimeBadges: React.FC<{
  lang: Language;
  city: WebCity;
  startsAt: string | null;
  endsAt: string | null;
}> = ({ lang, city, startsAt, endsAt }) => {
  const start = parseApiDate(startsAt);
  const end = parseApiDate(endsAt);
  const format = (ms: number) =>
    new Date(ms).toLocaleString(lang === 'ar' ? 'ar-MA' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const now = Date.now();
  const status =
    end !== null && end <= now
      ? { en: 'Ended', ar: 'انتهى', style: 'bg-white/10 text-[#9cb2a9]' }
      : start !== null && start > now
        ? { en: 'Upcoming', ar: 'قادم', style: 'bg-[#D4AF37]/20 text-[#F0CE63]' }
        : start !== null || end !== null
          ? { en: 'Live now', ar: 'جارٍ الآن', style: 'bg-teal-500/20 text-[#2dd4bf]' }
          : null;

  const time =
    start !== null && end !== null
      ? `${format(start)} – ${format(end)}`
      : start !== null
        ? `${lang === 'ar' ? 'يبدأ' : 'Starts'} ${format(start)}`
        : end !== null
          ? `${lang === 'ar' ? 'حتى' : 'Until'} ${format(end)}`
          : null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#9cb2a9]">
      {status && (
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${status.style}`}>
          {lang === 'ar' ? status.ar : status.en}
        </span>
      )}
      <span>📍 {webCityLabel(city, lang)}</span>
      {time && <span>🕒 {time}</span>}
    </div>
  );
};

/** City rooms are only listed for users from that city, so users must set theirs. */
export const MyCityPicker: React.FC<{
  lang: Language;
  onChanged: () => void;
  onError: (message: string) => void;
}> = ({ lang, onChanged, onError }) => {
  const [city, setCity] = useState<WebCity | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchWebCurrentUser()
      .then((user) => setCity(user.city ?? 'Global'))
      .catch(() => undefined);
  }, []);

  if (city === null) return null;

  return (
    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#9cb2a9]">
      {lang === 'ar' ? 'مدينتي' : 'My city'}
      <select
        value={city}
        disabled={isSaving}
        onChange={async (e) => {
          const next = e.target.value as WebCity;
          setIsSaving(true);
          try {
            await updateWebCity(next);
            setCity(next);
            onChanged();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Could not update your city.');
          } finally {
            setIsSaving(false);
          }
        }}
        className="h-9 rounded-full bg-[#133A30] border border-white/15 px-3 text-xs text-white cursor-pointer focus:outline-none"
      >
        {WEB_CITIES.map((option) => (
          <option key={option} value={option}>
            {option === 'Global' ? (lang === 'ar' ? 'غير محددة' : 'Not set') : webCityLabel(option, lang)}
          </option>
        ))}
      </select>
    </label>
  );
};
