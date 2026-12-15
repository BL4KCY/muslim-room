'use client';

import React, { useState } from 'react';
import { Language } from '../i18n/translations';
import { UserProfile } from '../types/quran';
import {
  POPULAR_RECITERS,
  WEB_QURAN_SURAHS,
  PopularReciter,
  RiwayahType,
  WebSurahItem,
  buildSurahAudioUrl,
} from '../data/recitersCatalog';

export type SettingsSection = 'profile' | 'settings' | 'upgrade' | 'download' | 'recents';

export const SETTINGS_SECTIONS: { key: SettingsSection; en: string; ar: string; iconPath: string }[] = [
  { key: 'profile', en: 'User Profile', ar: 'الملف الشخصي', iconPath: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z' },
  { key: 'settings', en: 'Settings', ar: 'الإعدادات', iconPath: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.7 1.7 0 003 15.1H3a2 2 0 110-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1A1.7 1.7 0 009 4.6V3a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z' },
  { key: 'upgrade', en: 'Upgrade', ar: 'الترقية', iconPath: 'M12 19V5M5 12l7-7 7 7' },
  { key: 'download', en: 'Download', ar: 'التحميل', iconPath: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3' },
  { key: 'recents', en: 'Recents', ar: 'التلاوات الأخيرة', iconPath: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2' },
];

export interface SettingsRecentEntry {
  reciterId: string;
  surahNumber: number;
  riwayah: RiwayahType;
  playedAt: number;
}

interface SettingsPageProps {
  lang: Language;
  dir: 'ltr' | 'rtl';
  user: UserProfile;
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  onBack: () => void;
  onLogout?: () => void;
  onToggleLang: () => void;
  stats: { myPlaylists: number; savedPlaylists: number; majlisRooms: number };
  preferredRiwayah: RiwayahType;
  onChangePreferredRiwayah: (riwayah: RiwayahType) => void;
  webRecents: SettingsRecentEntry[];
  onClearRecents: () => void;
  onPlayRecent: (reciter: PopularReciter, surah: WebSurahItem, riwayah: RiwayahType) => void;
  renderReciterPortrait: (reciter: PopularReciter) => React.ReactNode;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  lang,
  dir,
  user,
  section,
  onSectionChange,
  onBack,
  onLogout,
  onToggleLang,
  stats,
  preferredRiwayah,
  onChangePreferredRiwayah,
  webRecents,
  onClearRecents,
  onPlayRecent,
  renderReciterPortrait,
}) => {
  const [downloadReciterId, setDownloadReciterId] = useState<string>(POPULAR_RECITERS[0].id);
  const [downloadRiwayah, setDownloadRiwayah] = useState<RiwayahType>(
    POPULAR_RECITERS[0].defaultRiwayah
  );
  const [downloadSurahNumber, setDownloadSurahNumber] = useState<number>(1);

  const activeItem = SETTINGS_SECTIONS.find((i) => i.key === section);

  return (
    <div dir={dir} className="w-full min-h-[calc(100vh-8rem)] flex flex-col text-[#f8f5ee]">
      {/* Page Header */}
      <div className="flex items-center gap-3 pb-5 mb-6 border-b border-white/10">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer shrink-0"
          aria-label={lang === 'ar' ? 'العودة إلى الرئيسية' : 'Back to home'}
          title={lang === 'ar' ? 'العودة إلى الرئيسية' : 'Back to home'}
        >
          <svg
            className={`w-5 h-5 ${dir === 'rtl' ? 'rotate-180' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {lang === 'ar' ? 'الحساب والإعدادات' : 'Account & Settings'}
          </h1>
          <p className="text-sm text-[#9CB2A9] truncate">@{user.displayName}</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 flex-1">
        {/* Section Navigation */}
        <nav
          aria-label={lang === 'ar' ? 'أقسام الإعدادات' : 'Settings sections'}
          className="lg:w-60 shrink-0 flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible"
        >
          {SETTINGS_SECTIONS.map((item) => {
            const isActive = item.key === section;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSectionChange(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-start whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-[#D4AF37] text-[#061713]'
                    : 'text-[#C9D6D0] hover:bg-white/5'
                }`}
              >
                <svg
                  className={`w-[18px] h-[18px] shrink-0 ${isActive ? '' : 'text-[#D4AF37]'}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={item.iconPath} />
                </svg>
                {lang === 'ar' ? item.ar : item.en}
              </button>
            );
          })}
          {onLogout && (
            <>
              <div className="hidden lg:block my-1.5 h-px bg-white/10" />
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-start whitespace-nowrap text-[#F87171] hover:bg-white/5 transition cursor-pointer"
              >
                <svg
                  className="w-[18px] h-[18px] shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
                {lang === 'ar' ? 'تسجيل الخروج' : 'Sign out'}
              </button>
            </>
          )}
        </nav>

        {/* Section Content */}
        <section className="flex-1 min-w-0 max-w-2xl rounded-2xl bg-black/15 border border-white/10 px-6 py-5">
          <h2 className="text-xl font-extrabold mb-5">
            {activeItem ? (lang === 'ar' ? activeItem.ar : activeItem.en) : ''}
          </h2>
      {section === 'profile' && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <span className="w-16 h-16 rounded-full bg-[#D4AF37] text-[#061713] font-extrabold text-2xl flex items-center justify-center uppercase shrink-0">
              {(user.displayName || '?').trim().charAt(0) || '?'}
            </span>
            <div className="min-w-0">
              <div className="text-lg font-bold truncate">@{user.displayName}</div>
              <div className="text-sm text-[#9CB2A9] truncate">{user.maskedEmail}</div>
              <span className="inline-block mt-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10">
                {user.plan === 'premium'
                  ? lang === 'ar' ? 'داعم' : 'Supporter'
                  : lang === 'ar' ? 'مجاني' : 'Free'}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              {
                value: stats.myPlaylists,
                en: 'My Playlists',
                ar: 'قوائمي',
              },
              {
                value: stats.savedPlaylists,
                en: 'Saved',
                ar: 'المحفوظة',
              },
              {
                value: stats.majlisRooms,
                en: 'Majlis Rooms',
                ar: 'المجالس',
              },
            ].map((stat) => (
              <div key={stat.en} className="rounded-2xl bg-black/20 py-3">
                <div className="text-2xl font-extrabold text-[#F0CE63]">{stat.value}</div>
                <div className="text-xs text-[#9CB2A9] mt-0.5">{lang === 'ar' ? stat.ar : stat.en}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="space-y-6">
          <div>
            <div className="text-sm font-bold mb-2">{lang === 'ar' ? 'اللغة' : 'Language'}</div>
            <div className="flex gap-2">
              {(['en', 'ar'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    if (lang !== code) onToggleLang();
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                    lang === code ? 'bg-[#D4AF37] text-[#061713]' : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                  }`}
                >
                  {code === 'en' ? 'English' : 'العربية'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-sm font-bold mb-1">{lang === 'ar' ? 'الرواية الافتراضية' : 'Default Riwayah'}</div>
            <p className="text-xs text-[#9CB2A9] mb-2">
              {lang === 'ar'
                ? 'تُستخدم عند فتح صفحة أي قارئ.'
                : 'Used when opening any reciter.'}
            </p>
            <div className="flex gap-2">
              {(['hafs', 'warsh'] as const).map((riw) => (
                <button
                  key={riw}
                  type="button"
                  onClick={() => onChangePreferredRiwayah(riw)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                    preferredRiwayah === riw ? 'bg-[#D4AF37] text-[#061713]' : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                  }`}
                >
                  {riw === 'hafs'
                    ? lang === 'ar' ? 'حفص عن عاصم' : "Hafs 'an 'Asim"
                    : lang === 'ar' ? 'ورش عن نافع' : "Warsh 'an Nafi'"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'upgrade' && (
        <div className="space-y-3">
          {[
            {
              key: 'free',
              en: 'Free Listener',
              ar: 'مستمع مجاني',
              featuresEn: ['All 114 Surahs', 'Hafs & Warsh recitations', 'Playlists & Majlis rooms'],
              featuresAr: ['جميع السور ١١٤', 'روايتا حفص وورش', 'القوائم والمجالس'],
            },
            {
              key: 'premium',
              en: 'Sanctuary Supporter',
              ar: 'داعم المنصة',
              featuresEn: ['Everything in Free', 'Offline listening on mobile', 'Support the project'],
              featuresAr: ['كل مزايا المجاني', 'الاستماع دون اتصال على الجوال', 'دعم استمرار المشروع'],
            },
          ].map((tier) => {
            const isCurrent = (user.plan || 'free') === tier.key;
            return (
              <div
                key={tier.key}
                className={`rounded-2xl p-4 ${isCurrent ? 'bg-[#1B5243]' : 'bg-black/25'}`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="font-bold">{lang === 'ar' ? tier.ar : tier.en}</div>
                  {isCurrent && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-[#061713]">
                      {lang === 'ar' ? 'خطتك الحالية' : 'Current plan'}
                    </span>
                  )}
                </div>
                <ul className="text-sm text-[#C9D6D0] space-y-1">
                  {(lang === 'ar' ? tier.featuresAr : tier.featuresEn).map((f) => (
                    <li key={f}>• {f}</li>
                  ))}
                </ul>
              </div>
            );
          })}
          <p className="text-xs text-[#9CB2A9] text-center pt-1">
            {lang === 'ar' ? 'الترقية المدفوعة قادمة قريباً إن شاء الله.' : 'Paid upgrades are coming soon, in sha Allah.'}
          </p>
        </div>
      )}

      {section === 'download' && (() => {
        const dlReciter =
          POPULAR_RECITERS.find((r) => r.id === downloadReciterId) || POPULAR_RECITERS[0];
        const allowedList = downloadRiwayah === 'warsh' ? dlReciter.warshSurahs : dlReciter.hafsSurahs;
        const dlSurahs = WEB_QURAN_SURAHS.filter((s) => !allowedList || allowedList.includes(s.number));
        const dlSurah = dlSurahs.find((s) => s.number === downloadSurahNumber) || dlSurahs[0];
        const dlUrl = dlSurah ? buildSurahAudioUrl(dlReciter, downloadRiwayah, dlSurah.number) : '';
        return (
          <div className="space-y-6">
            <div className="rounded-2xl bg-black/25 p-4">
              <div className="font-bold mb-1">{lang === 'ar' ? 'تطبيق Quran Room للجوال' : 'Quran Room Mobile App'}</div>
              <p className="text-sm text-[#9CB2A9]">
                {lang === 'ar'
                  ? 'متوفر لأجهزة Android و iOS — نفس حسابك وقوائمك ومجالسك.'
                  : 'Available for Android & iOS — same account, playlists and Majlis rooms.'}
              </p>
            </div>
            <div className="space-y-3">
              <div className="font-bold">{lang === 'ar' ? 'تحميل سورة (MP3)' : 'Download a Surah (MP3)'}</div>
              <select
                value={dlReciter.id}
                onChange={(e) => {
                  const next = POPULAR_RECITERS.find((r) => r.id === e.target.value);
                  if (next) {
                    setDownloadReciterId(next.id);
                    setDownloadRiwayah(next.defaultRiwayah);
                  }
                }}
                className="w-full rounded-xl bg-[#0A221C] border border-white/10 px-3 py-2.5 text-sm"
              >
                {POPULAR_RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>{lang === 'ar' ? r.nameAr : r.nameEn}</option>
                ))}
              </select>
              <div className="flex gap-2">
                {(['hafs', 'warsh'] as const).map((riw) => (
                  <button
                    key={riw}
                    type="button"
                    onClick={() => setDownloadRiwayah(riw)}
                    className={`flex-1 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
                      downloadRiwayah === riw ? 'bg-[#D4AF37] text-[#061713]' : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                    }`}
                  >
                    {riw === 'hafs' ? (lang === 'ar' ? 'حفص' : 'Hafs') : (lang === 'ar' ? 'ورش' : 'Warsh')}
                  </button>
                ))}
              </div>
              <select
                value={dlSurah?.number ?? ''}
                onChange={(e) => setDownloadSurahNumber(Number(e.target.value))}
                className="w-full rounded-xl bg-[#0A221C] border border-white/10 px-3 py-2.5 text-sm"
              >
                {dlSurahs.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {lang === 'ar' ? s.nameAr : s.nameEn}
                  </option>
                ))}
              </select>
              {dlUrl && (
                <a
                  href={dlUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center py-3 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-sm transition"
                >
                  {lang === 'ar' ? 'تحميل MP3' : 'Download MP3'}
                </a>
              )}
            </div>
          </div>
        );
      })()}

      {section === 'recents' && (
        <div>
          {webRecents.length === 0 ? (
            <p className="text-sm text-[#9CB2A9] text-center py-8">
              {lang === 'ar'
                ? 'لم تستمع إلى أي تلاوة بعد.'
                : "You haven't listened to any recitation yet."}
            </p>
          ) : (
            <>
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={onClearRecents}
                  className="text-xs font-bold text-[#9CB2A9] hover:text-white transition cursor-pointer"
                >
                  {lang === 'ar' ? 'مسح السجل' : 'Clear history'}
                </button>
              </div>
              <ul className="-mx-6 divide-y divide-white/5">
                {webRecents.map((entry) => {
                  const rec = POPULAR_RECITERS.find((r) => r.id === entry.reciterId);
                  const sur = WEB_QURAN_SURAHS.find((s) => s.number === entry.surahNumber);
                  if (!rec || !sur) return null;
                  return (
                    <li key={`${entry.reciterId}-${entry.surahNumber}-${entry.riwayah}`}>
                      <button
                        type="button"
                        onClick={() => {
                          onPlayRecent(rec, sur, entry.riwayah);
                        }}
                        className="w-full flex items-center gap-3 px-6 py-3 text-start hover:bg-white/5 transition cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-xl overflow-hidden shrink-0">
                          {renderReciterPortrait(rec)}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block font-bold truncate">
                            {lang === 'ar' ? `سورة ${sur.nameAr}` : `Surah ${sur.nameEn}`}
                          </span>
                          <span className="block text-xs text-[#9CB2A9] truncate">
                            {lang === 'ar' ? rec.nameAr : rec.nameEn} •{' '}
                            {entry.riwayah === 'warsh' ? (lang === 'ar' ? 'ورش' : 'Warsh') : (lang === 'ar' ? 'حفص' : 'Hafs')}
                          </span>
                        </span>
                        <span className="text-[11px] text-[#6B8E7C] shrink-0">
                          {new Date(entry.playedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en')}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
        </section>
      </div>
    </div>
  );
};
