'use client';

import React, { useEffect, useRef, useState } from 'react';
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
import {
  FREE_WEB_DOWNLOAD_LIMIT,
  WEB_MOCK_PREMIUM_PLANS,
  WebPremiumPlanTierId,
  WebPremiumSubscription,
  activateWebPremiumMock,
  cancelWebPremiumMock,
  clearWebCustomAvatar,
  clearWebCustomDisplayName,
  consumeWebDownloadSlot,
  getWebPremiumPlanById,
  loadWebCustomAvatar,
  loadWebDownloadCount,
  loadWebPremiumSubscription,
  processAndSaveWebAvatarFile,
  saveWebCustomDisplayName,
  subscribeWebPremiumChanges,
} from '../services/api';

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
  onUpdateUser?: (patch: Partial<UserProfile>) => void;
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  onBack: () => void;
  onLogout?: () => void;
  onToggleLang: () => void;
  stats: { myPlaylists: number; savedPlaylists: number; majlisRooms: number };
  preferredRiwayah: RiwayahType;
  onChangePreferredRiwayah: (riwayah: RiwayahType) => void;
  preferredReciterId: string;
  onChangePreferredReciter: (reciterId: string) => void;
  webRecents: SettingsRecentEntry[];
  onClearRecents: () => void;
  onPlayRecent: (reciter: PopularReciter, surah: WebSurahItem, riwayah: RiwayahType) => void;
  renderReciterPortrait: (reciter: PopularReciter) => React.ReactNode;
}

function formatWebSubDate(timestampMs: number | null, lang: Language): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return '—';
  try {
    return new Date(timestampMs).toLocaleDateString(
      lang === 'ar' ? 'ar-MA' : 'en-US',
      { year: 'numeric', month: 'short', day: 'numeric' }
    );
  } catch {
    return new Date(timestampMs).toISOString().slice(0, 10);
  }
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  lang,
  dir,
  user,
  onUpdateUser,
  section,
  onSectionChange,
  onBack,
  onLogout,
  onToggleLang,
  stats,
  preferredRiwayah,
  onChangePreferredRiwayah,
  preferredReciterId,
  onChangePreferredReciter,
  webRecents,
  onClearRecents,
  onPlayRecent,
  renderReciterPortrait,
}) => {
  // Profile Modification State
  const [nameInput, setNameInput] = useState<string>(user.displayName);
  const [profileStatusMsg, setProfileStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState<boolean>(false);
  const [isReciterDropdownOpen, setIsReciterDropdownOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Structured Premium Upgrade & Quota State (mirrors Mobile App)
  const [premiumSub, setPremiumSub] = useState<WebPremiumSubscription>(() =>
    loadWebPremiumSubscription(user.id, user.isPro)
  );
  const [selectedTier, setSelectedTier] = useState<WebPremiumPlanTierId>(() => {
    const initial = loadWebPremiumSubscription(user.id, user.isPro);
    return initial.planId || 'yearly';
  });
  const [justActivatedReceipt, setJustActivatedReceipt] =
    useState<WebPremiumSubscription | null>(null);
  const [downloadCount, setDownloadCount] = useState<number>(() =>
    loadWebDownloadCount(user.id, user.downloadCount)
  );
  const [downloadBanner, setDownloadBanner] = useState<{
    type: 'limit' | 'info';
    text: string;
  } | null>(null);
  const [isDownloadingMp3, setIsDownloadingMp3] = useState<boolean>(false);

  // Download Section Picker State (defaults to user's Preferred Reciter)
  const [downloadReciterId, setDownloadReciterId] = useState<string>(preferredReciterId);
  const [downloadRiwayah, setDownloadRiwayah] = useState<RiwayahType>(() => {
    const rec =
      POPULAR_RECITERS.find((r) => r.id === preferredReciterId) || POPULAR_RECITERS[0];
    return rec.defaultRiwayah;
  });
  const [downloadSurahNumber, setDownloadSurahNumber] = useState<number>(1);

  useEffect(() => {
    setNameInput(user.displayName);
  }, [user.displayName]);

  useEffect(() => {
    const loaded = loadWebPremiumSubscription(user.id, user.isPro);
    setPremiumSub(loaded);
    setSelectedTier(loaded.planId || 'yearly');
    setDownloadCount(loadWebDownloadCount(user.id, user.downloadCount));

    const unsub = subscribeWebPremiumChanges((changedId, nextSub) => {
      if (changedId === user.id) {
        setPremiumSub(nextSub);
      }
    });
    return () => {
      unsub();
    };
  }, [user.id, user.isPro, user.downloadCount]);

  useEffect(() => {
    setDownloadReciterId(preferredReciterId);
    const rec =
      POPULAR_RECITERS.find((r) => r.id === preferredReciterId) || POPULAR_RECITERS[0];
    setDownloadRiwayah(rec.defaultRiwayah);
  }, [preferredReciterId]);

  useEffect(() => {
    if (section !== 'upgrade') {
      setJustActivatedReceipt(null);
    }
    if (section !== 'download') {
      setDownloadBanner(null);
    }
  }, [section]);

  const activeItem = SETTINGS_SECTIONS.find((i) => i.key === section);
  const isPremiumActive =
    premiumSub.status === 'active' || user.plan === 'premium' || Boolean(user.isPro);
  const activePlanOption = getWebPremiumPlanById(premiumSub.planId);
  const selectedPlanOption =
    getWebPremiumPlanById(selectedTier) || WEB_MOCK_PREMIUM_PLANS[1];
  const preferredReciterObj =
    POPULAR_RECITERS.find((r) => r.id === preferredReciterId) || POPULAR_RECITERS[0];
  const hasCustomStoredAvatar = Boolean(loadWebCustomAvatar(user.id));

  const showProfileNotice = (type: 'success' | 'error', text: string) => {
    setProfileStatusMsg({ type, text });
    window.setTimeout(() => {
      setProfileStatusMsg((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleSaveProfileName = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const saved = saveWebCustomDisplayName(user.id, nameInput);
      setNameInput(saved);
      onUpdateUser?.({ displayName: saved });
      showProfileNotice(
        'success',
        lang === 'ar'
          ? 'تم تحديث الاسم بنجاح.'
          : 'Display name updated successfully.'
      );
    } catch (err) {
      showProfileNotice(
        'error',
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'يرجى إدخال اسم لا يقل عن حرفين.'
            : 'Please enter a name with at least 2 characters.'
      );
    }
  };

  const handleResetProfileName = () => {
    clearWebCustomDisplayName(user.id);
    const baseUsername = user.accountUsername || user.displayName;
    setNameInput(baseUsername);
    onUpdateUser?.({ displayName: baseUsername });
    showProfileNotice(
      'success',
      lang === 'ar'
        ? 'تمت استعادة اسم الحساب الأصلي.'
        : 'Restored default account username.'
    );
  };

  const handleAvatarFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isUploadingAvatar) return;

    setIsUploadingAvatar(true);
    try {
      const dataUrl = await processAndSaveWebAvatarFile(user.id, file);
      onUpdateUser?.({ avatarUrl: dataUrl });
      showProfileNotice(
        'success',
        lang === 'ar'
          ? 'تم تحديث الصورة الشخصية بنجاح.'
          : 'Profile picture updated successfully.'
      );
    } catch (err) {
      showProfileNotice(
        'error',
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر تحديث الصورة الشخصية.'
            : 'Could not update profile picture.'
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleResetAvatar = () => {
    clearWebCustomAvatar(user.id);
    onUpdateUser?.({ avatarUrl: null });
    showProfileNotice(
      'success',
      lang === 'ar'
        ? 'تمت إزالة الصورة المخصصة.'
        : 'Custom profile picture removed.'
    );
  };

  const handleActivateWebPremium = () => {
    const updated = activateWebPremiumMock(user.id, selectedTier);
    setPremiumSub(updated);
    setJustActivatedReceipt(updated);
    onUpdateUser?.({ plan: 'premium', isPro: true });
  };

  const handleCancelWebPremium = () => {
    const downgraded = cancelWebPremiumMock(user.id);
    setPremiumSub(downgraded);
    setJustActivatedReceipt(null);
    onUpdateUser?.({ plan: 'free', isPro: false });
  };

  const handleWebMp3Download = async (dlUrl: string, surahName: string) => {
    if (!dlUrl || isDownloadingMp3) return;
    setDownloadBanner(null);
    setIsDownloadingMp3(true);
    try {
      const slot = await consumeWebDownloadSlot(user.id, user.isPro);
      setDownloadCount(slot.downloadCount);
      onUpdateUser?.({ downloadCount: slot.downloadCount });

      if (!slot.allowed) {
        setDownloadBanner({
          type: 'limit',
          text:
            lang === 'ar'
              ? `وصلت إلى حد الخطة المجانية (${FREE_WEB_DOWNLOAD_LIMIT} سور). قم بتفعيل عضوية Premium لتحميل عدد غير محدود من التلاوات.`
              : `Free limit reached (${FREE_WEB_DOWNLOAD_LIMIT}/${FREE_WEB_DOWNLOAD_LIMIT} Surahs). Activate Premium to download unlimited Quran recitations.`,
        });
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = dlUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.setAttribute('download', `${surahName}.mp3`);
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setDownloadBanner({
        type: 'info',
        text:
          lang === 'ar'
            ? `بدأ تحميل سورة ${surahName}.`
            : `Started downloading Surah ${surahName}.`,
      });
    } finally {
      setIsDownloadingMp3(false);
    }
  };

  const renderPreferredReciterPicker = () => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-[#f8f5ee]">
            {lang === 'ar' ? 'القارئ المفضل' : 'Preferred Reciter'}
          </div>
          <p className="text-xs text-[#9CB2A9]">
            {lang === 'ar'
              ? 'يُستخدم تلقائياً عند البحث عن سورة أو فتح صفحة التحميل.'
              : 'Used automatically when selecting a Surah from search or opening Downloads.'}
          </p>
        </div>
      </div>

      {/* Selected Preferred Reciter Summary Button */}
      <button
        type="button"
        onClick={() => setIsReciterDropdownOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#0A221C] border border-white/10 hover:border-[#D4AF37]/50 px-3.5 py-2.5 transition cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-xl overflow-hidden shrink-0">
            {renderReciterPortrait(preferredReciterObj)}
          </span>
          <div className="text-start min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {lang === 'ar' ? preferredReciterObj.nameAr : preferredReciterObj.nameEn}
            </div>
            <div className="text-xs text-[#9CB2A9] truncate">
              {lang === 'ar'
                ? preferredReciterObj.nationalityAr
                : preferredReciterObj.nationalityEn}
            </div>
          </div>
        </div>
        <span className="text-xs font-bold text-[#F0CE63] shrink-0">
          {isReciterDropdownOpen
            ? lang === 'ar'
              ? 'إخفاء القائمة ▲'
              : 'Hide ▲'
            : lang === 'ar'
              ? 'تغيير القارئ ▼'
              : 'Change ▼'}
        </span>
      </button>

      {isReciterDropdownOpen && (
        <div className="max-h-64 overflow-y-auto rounded-xl bg-[#071A15] border border-white/10 divide-y divide-white/5">
          {POPULAR_RECITERS.map((rec) => {
            const isSelected = rec.id === preferredReciterObj.id;
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => {
                  onChangePreferredReciter(rec.id);
                  setIsReciterDropdownOpen(false);
                  showProfileNotice(
                    'success',
                    lang === 'ar'
                      ? `تم اختيار ${rec.nameAr} قارئاً مفضلاً.`
                      : `${rec.nameEn} set as your preferred reciter.`
                  );
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-start transition cursor-pointer ${
                  isSelected ? 'bg-[#174638]' : 'hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl overflow-hidden shrink-0">
                    {renderReciterPortrait(rec)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {lang === 'ar' ? rec.nameAr : rec.nameEn}
                    </div>
                    <div className="text-xs text-[#9CB2A9] truncate">
                      {lang === 'ar' ? rec.nationalityAr : rec.nationalityEn}
                    </div>
                  </div>
                </div>
                {isSelected && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-[#061713] shrink-0">
                    {lang === 'ar' ? 'مختار' : 'Selected'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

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
          <p className="text-sm text-[#9CB2A9] truncate">{user.displayName}</p>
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

          {profileStatusMsg && (section === 'profile' || section === 'settings') && (
            <div
              className={`mb-5 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                profileStatusMsg.type === 'success'
                  ? 'bg-[#2DD4BF]/15 text-[#5EEAD4]'
                  : 'bg-red-500/15 text-red-300'
              }`}
            >
              {profileStatusMsg.text}
            </div>
          )}

          {/* ================= 1. USER PROFILE (Modify Name, Avatar, Preferred Reciter) ================= */}
          {section === 'profile' && (
            <div className="space-y-6">
              {/* Avatar + Plan Overview */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
                <div className="flex items-center gap-4 min-w-0">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="w-20 h-20 rounded-full object-cover border-2 border-[#D4AF37]/60 shrink-0"
                    />
                  ) : (
                    <span className="w-20 h-20 rounded-full bg-[#D4AF37] text-[#061713] font-extrabold text-3xl flex items-center justify-center uppercase shrink-0">
                      {(user.displayName || '?').trim().charAt(0) || '?'}
                    </span>
                  )}

                  <div className="min-w-0">
                    <div className="text-lg font-bold truncate">{user.displayName}</div>
                    {user.accountUsername && user.accountUsername !== user.displayName && (
                      <div className="text-xs text-[#6B8E7C] truncate">
                        @{user.accountUsername}
                      </div>
                    )}
                    <div className="text-sm text-[#9CB2A9] truncate">{user.maskedEmail}</div>
                    <button
                      type="button"
                      onClick={() => onSectionChange('upgrade')}
                      className={`inline-flex items-center gap-1.5 mt-1.5 text-[11px] font-bold px-3 py-1 rounded-full transition cursor-pointer ${
                        isPremiumActive
                          ? 'bg-[#D4AF37]/20 text-[#F0CE63] border border-[#D4AF37]/40'
                          : 'bg-white/10 text-[#C9D6D0] hover:bg-white/15'
                      }`}
                    >
                      <span>★</span>
                      <span>
                        {isPremiumActive
                          ? lang === 'ar'
                            ? `${activePlanOption ? activePlanOption.titleAr : 'عضو Premium'} • غير محدود`
                            : `${activePlanOption ? activePlanOption.titleEn : 'Premium Member'} • Unlimited`
                          : lang === 'ar'
                            ? `مجاني • ${Math.min(downloadCount, FREE_WEB_DOWNLOAD_LIMIT)}/${FREE_WEB_DOWNLOAD_LIMIT} سور`
                            : `Free Plan • ${Math.min(downloadCount, FREE_WEB_DOWNLOAD_LIMIT)}/${FREE_WEB_DOWNLOAD_LIMIT} Downloads`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Change / Remove Profile Picture Controls */}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarFileSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs transition cursor-pointer disabled:opacity-60"
                  >
                    {isUploadingAvatar
                      ? lang === 'ar'
                        ? 'جاري الرفع...'
                        : 'Updating...'
                      : lang === 'ar'
                        ? 'تغيير الصورة'
                        : 'Change Photo'}
                  </button>
                  {(hasCustomStoredAvatar || user.avatarUrl) && (
                    <button
                      type="button"
                      onClick={handleResetAvatar}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#FCA5A5] transition cursor-pointer"
                    >
                      {lang === 'ar' ? 'إزالة' : 'Remove'}
                    </button>
                  )}
                </div>
              </div>

              {/* Change Display Name Form */}
              <form onSubmit={handleSaveProfileName} className="space-y-2.5">
                <label className="block text-sm font-bold text-[#f8f5ee]">
                  {lang === 'ar' ? 'الاسم المعروض' : 'Display Name'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={60}
                    placeholder={
                      lang === 'ar' ? 'أدخل اسمك المعروض' : 'Enter your display name'
                    }
                    className="flex-1 rounded-xl bg-[#0A221C] border border-white/10 focus:border-[#D4AF37] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-sm transition cursor-pointer shrink-0"
                  >
                    {lang === 'ar' ? 'حفظ الاسم' : 'Save Name'}
                  </button>
                  {user.accountUsername && nameInput !== user.accountUsername && (
                    <button
                      type="button"
                      onClick={handleResetProfileName}
                      className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#C9D6D0] transition cursor-pointer shrink-0"
                    >
                      {lang === 'ar' ? 'استعادة الافتراضي' : 'Reset'}
                    </button>
                  )}
                </div>
              </form>

              {/* Change Preferred Reciter */}
              <div className="pt-2 border-t border-white/10">
                {renderPreferredReciterPicker()}
              </div>

              {/* Activity Stats */}
              <div className="grid grid-cols-3 gap-3 text-center pt-2">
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
                    <div className="text-xs text-[#9CB2A9] mt-0.5">
                      {lang === 'ar' ? stat.ar : stat.en}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 2. SETTINGS (Language, Preferred Reciter, Default Riwayah) ================= */}
          {section === 'settings' && (
            <div className="space-y-6">
              <div>
                <div className="text-sm font-bold mb-2">
                  {lang === 'ar' ? 'اللغة' : 'Language'}
                </div>
                <div className="flex gap-2">
                  {(['en', 'ar'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        if (lang !== code) onToggleLang();
                      }}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                        lang === code
                          ? 'bg-[#D4AF37] text-[#061713]'
                          : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                      }`}
                    >
                      {code === 'en' ? 'English' : 'العربية'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10">
                {renderPreferredReciterPicker()}
              </div>

              <div className="pt-2 border-t border-white/10">
                <div className="text-sm font-bold mb-1">
                  {lang === 'ar' ? 'الرواية الافتراضية' : 'Default Riwayah'}
                </div>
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
                        preferredRiwayah === riw
                          ? 'bg-[#D4AF37] text-[#061713]'
                          : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                      }`}
                    >
                      {riw === 'hafs'
                        ? lang === 'ar'
                          ? 'حفص عن عاصم'
                          : "Hafs 'an 'Asim"
                        : lang === 'ar'
                          ? 'ورش عن نافع'
                          : "Warsh 'an Nafi'"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= 3. UPGRADE (Structured Mock Premium Activation — Same as Mobile App) ================= */}
          {section === 'upgrade' && (
            <div className="space-y-5">
              {justActivatedReceipt && justActivatedReceipt.status === 'active' ? (
                <div className="rounded-2xl bg-[#133A30] border border-[#2DD4BF]/30 p-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-[#2DD4BF]/15 text-[#2DD4BF] mx-auto flex items-center justify-center text-2xl font-extrabold">
                    ✓
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-white">
                      {lang === 'ar'
                        ? 'تم تفعيل عضوية Premium بنجاح!'
                        : 'Premium Activated Successfully!'}
                    </h3>
                    <p className="text-sm text-[#A9C2B8] mt-1">
                      {lang === 'ar'
                        ? 'يمكنك الآن تحميل عدد غير محدود من التلاوات القرآنية بجميع القراء والروايات.'
                        : 'You can now download unlimited Quran recitations across all reciters and Riwayat.'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-black/30 p-4 text-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8A9E96]">
                        {lang === 'ar' ? 'الباقة المفعلة' : 'Selected Plan'}
                      </span>
                      <span className="font-bold text-white">
                        {activePlanOption
                          ? lang === 'ar'
                            ? activePlanOption.titleAr
                            : activePlanOption.titleEn
                          : selectedPlanOption.titleEn}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8A9E96]">
                        {lang === 'ar' ? 'رمز المرجع (تجريبي)' : 'Mock Reference'}
                      </span>
                      <span className="font-mono font-bold text-[#F0CE63]">
                        {justActivatedReceipt.referenceCode || 'QR-MOCK-ACTIVE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8A9E96]">
                        {lang === 'ar' ? 'الصلاحية' : 'Validity'}
                      </span>
                      <span className="font-bold text-white">
                        {justActivatedReceipt.renewsAt === null
                          ? lang === 'ar'
                            ? 'مدى الحياة (دائم)'
                            : 'Lifetime (Never expires)'
                          : lang === 'ar'
                            ? `صالح حتى ${formatWebSubDate(justActivatedReceipt.renewsAt, lang)}`
                            : `Valid until ${formatWebSubDate(justActivatedReceipt.renewsAt, lang)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8A9E96]">
                        {lang === 'ar' ? 'وضع الفوترة' : 'Billing Mode'}
                      </span>
                      <span className="font-bold text-[#2DD4BF]">
                        {lang === 'ar'
                          ? 'تفعيل تجريبي (0$ بدون دفع)'
                          : 'Mock Activation ($0 Charged)'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSectionChange('download')}
                      className="flex-1 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-sm transition cursor-pointer"
                    >
                      {lang === 'ar'
                        ? 'الانتقال لتحميل السور'
                        : 'Continue to Surah Downloads'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setJustActivatedReceipt(null)}
                      className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-[#C9D6D0] transition cursor-pointer"
                    >
                      {lang === 'ar' ? 'إدارة الاشتراك' : 'Manage Plan'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Active Subscription Summary Banner */}
                  {isPremiumActive && (
                    <div className="rounded-2xl bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#2DD4BF]/20 text-[#2DD4BF]">
                          ✓ {lang === 'ar' ? 'مفعل • غير محدود' : 'ACTIVE • UNLIMITED'}
                        </span>
                        {premiumSub.referenceCode && (
                          <span className="font-mono text-xs text-[#9CB2A9]">
                            {premiumSub.referenceCode}
                          </span>
                        )}
                      </div>
                      <div className="text-base font-extrabold text-white">
                        {activePlanOption
                          ? lang === 'ar'
                            ? activePlanOption.titleAr
                            : activePlanOption.titleEn
                          : lang === 'ar'
                            ? 'عضوية Premium'
                            : 'Premium Membership'}
                      </div>
                      <div className="text-xs text-[#A9C2B8]">
                        {premiumSub.renewsAt === null
                          ? lang === 'ar'
                            ? 'صلاحية دائمة • جميع السور الـ ١١٤ متاحة للتحميل بدون حدود'
                            : 'Lifetime validity • All 114 Surahs unlocked for download'
                          : lang === 'ar'
                            ? `صالح حتى ${formatWebSubDate(premiumSub.renewsAt, lang)} • التلاوات المحملة: ${downloadCount}`
                            : `Valid through ${formatWebSubDate(premiumSub.renewsAt, lang)} • Downloads used: ${downloadCount}`}
                      </div>
                    </div>
                  )}

                  {/* Plan Tier Cards (`Monthly`, `Annual`, `Lifetime`) */}
                  <div className="space-y-2.5">
                    <div className="text-sm font-bold text-[#C9D6D0]">
                      {isPremiumActive
                        ? lang === 'ar'
                          ? 'تغيير باقة الاشتراك التجريبية'
                          : 'Switch Mock Subscription Tier'
                        : lang === 'ar'
                          ? 'اختر باقة Muslim Room Premium'
                          : 'Choose Your Muslim Room Premium Plan'}
                    </div>

                    {WEB_MOCK_PREMIUM_PLANS.map((plan) => {
                      const isSelected = selectedTier === plan.id;
                      const isCurrentTier =
                        isPremiumActive && premiumSub.planId === plan.id;
                      const badge = lang === 'ar' ? plan.badgeAr : plan.badgeEn;

                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedTier(plan.id)}
                          className={`w-full text-start rounded-2xl p-4 border transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#164236] border-[#D4AF37]'
                              : 'bg-black/25 border-white/10 hover:bg-black/35'
                          }`}
                        >
                          {badge && (
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-[#D4AF37]/20 text-[#F0CE63]">
                                {badge}
                              </span>
                              {isCurrentTier && (
                                <span className="text-xs font-bold text-[#2DD4BF]">
                                  {lang === 'ar' ? 'باقتك الحالية' : 'Current'}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                className={`mt-1 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-[#F0CE63]' : 'border-[#6B8E7C]'
                                }`}
                              >
                                {isSelected && (
                                  <span className="w-2 h-2 rounded-full bg-[#F0CE63]" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-white">
                                  {lang === 'ar' ? plan.titleAr : plan.titleEn}
                                </div>
                                <div className="text-xs text-[#9CB2A9] mt-0.5">
                                  {lang === 'ar'
                                    ? plan.descriptionAr
                                    : plan.descriptionEn}
                                </div>
                              </div>
                            </div>

                            <div className="text-end shrink-0">
                              <div className="text-lg font-extrabold text-[#F0CE63]">
                                {lang === 'ar' ? plan.priceAr : plan.priceEn}
                              </div>
                              <div className="text-xs text-[#9CB2A9]">
                                {lang === 'ar' ? plan.periodAr : plan.periodEn}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Perks List */}
                  <div className="rounded-2xl bg-[#133A30]/70 p-4 space-y-2 text-sm text-[#E2ECE8]">
                    {(lang === 'ar'
                      ? [
                          'تحميل غير محدود لجميع سور القرآن الكريم (١١٤ سورة MP3)',
                          'جميع القراء بروايتي حفص عن عاصم وورش عن نافع',
                          'نفس تجربة الاشتراك المميز المتوفرة في تطبيق الجوال',
                          'تفعيل تجريبي فوري بدون بطاقة بنكية أو بوابة دفع',
                        ]
                      : [
                          'Unlimited Quran MP3 downloads across all 114 Surahs',
                          'Every reciter in both Hafs & Warsh Riwayat',
                          'Matches the Mobile App Premium subscription tiers',
                          'Instant structured mock activation — no payment card required',
                        ]
                    ).map((perk) => (
                      <div key={perk} className="flex items-center gap-2.5">
                        <span className="text-[#2DD4BF] font-bold">✓</span>
                        <span>{perk}</span>
                      </div>
                    ))}
                  </div>

                  {/* Mock Activation Notice */}
                  <div className="rounded-xl bg-white/5 px-3.5 py-2.5 text-xs text-[#9DB5AC]">
                    {lang === 'ar'
                      ? 'وضع التفعيل التجريبي (Mock Data): الخادم لا يتطلب دفعاً حقيقياً حالياً. التفعيل يفتح صلاحيات التحميل غير المحدود فوراً بتكلفة 0$.'
                      : 'Mock Activation Mode: The backend does not require payment processing. Activating unlocks unlimited Quran downloads immediately at $0.'}
                  </div>

                  {/* Activate / Switch Button */}
                  <button
                    type="button"
                    disabled={isPremiumActive && premiumSub.planId === selectedTier}
                    onClick={handleActivateWebPremium}
                    className="w-full py-3 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-extrabold text-sm transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    {isPremiumActive
                      ? premiumSub.planId === selectedTier
                        ? lang === 'ar'
                          ? 'هذه الباقة مفعلة حالياً'
                          : 'Current Plan Active'
                        : lang === 'ar'
                          ? `التبديل إلى ${selectedPlanOption.titleAr}`
                          : `Switch to ${selectedPlanOption.titleEn}`
                      : lang === 'ar'
                        ? `تفعيل ${selectedPlanOption.titleAr} (تجريبي)`
                        : `Activate ${selectedPlanOption.titleEn} (Mock)`}
                  </button>

                  {isPremiumActive && premiumSub.source !== 'backend' && (
                    <button
                      type="button"
                      onClick={handleCancelWebPremium}
                      className="w-full py-2 text-xs font-semibold text-[#F87171] hover:text-red-300 transition cursor-pointer"
                    >
                      {lang === 'ar'
                        ? 'إلغاء الاشتراك التجريبي والعودة للخطة المجانية'
                        : 'Cancel Mock Subscription (Revert to Free Plan)'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* ================= 4. DOWNLOAD (Enforces 3-Surah Free Limit / Unlimited Premium) ================= */}
          {section === 'download' && (() => {
            const dlReciter =
              POPULAR_RECITERS.find((r) => r.id === downloadReciterId) ||
              preferredReciterObj;
            const allowedList =
              downloadRiwayah === 'warsh' ? dlReciter.warshSurahs : dlReciter.hafsSurahs;
            const dlSurahs = WEB_QURAN_SURAHS.filter(
              (s) => !allowedList || allowedList.includes(s.number)
            );
            const dlSurah =
              dlSurahs.find((s) => s.number === downloadSurahNumber) || dlSurahs[0];
            const dlUrl = dlSurah
              ? buildSurahAudioUrl(dlReciter, downloadRiwayah, dlSurah.number)
              : '';
            const quotaUsed = Math.min(downloadCount, FREE_WEB_DOWNLOAD_LIMIT);
            const quotaPercent = Math.min(
              100,
              Math.round((downloadCount / FREE_WEB_DOWNLOAD_LIMIT) * 100)
            );

            return (
              <div className="space-y-6">
                {/* Plan & Quota Strip */}
                <div className="rounded-2xl bg-black/25 border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-bold">
                      {isPremiumActive
                        ? lang === 'ar'
                          ? '★ عضو Premium • تحميل تلاوات غير محدود'
                          : '★ Premium Member • Unlimited Downloads'
                        : lang === 'ar'
                          ? `الخطة المجانية • ${quotaUsed} من ${FREE_WEB_DOWNLOAD_LIMIT} سور`
                          : `Free Plan • ${quotaUsed} of ${FREE_WEB_DOWNLOAD_LIMIT} Surahs`}
                    </div>
                    {!isPremiumActive && (
                      <button
                        type="button"
                        onClick={() => onSectionChange('upgrade')}
                        className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs transition cursor-pointer shrink-0"
                      >
                        {lang === 'ar' ? 'ترقية إلى Premium' : 'Go Premium'}
                      </button>
                    )}
                  </div>

                  {!isPremiumActive && (
                    <>
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            downloadCount >= FREE_WEB_DOWNLOAD_LIMIT
                              ? 'bg-[#F87171]'
                              : 'bg-[#D4AF37]'
                          }`}
                          style={{ width: `${quotaPercent}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#9CB2A9]">
                        {downloadCount >= FREE_WEB_DOWNLOAD_LIMIT
                          ? lang === 'ar'
                            ? 'وصلت إلى الحد المجاني (٣ سور). قم بتفعيل عضوية Premium لتحميل المصحف كاملاً.'
                            : 'You reached the 3-Surah free limit. Activate Premium for unlimited downloads.'
                          : lang === 'ar'
                            ? `متبقٍ ${FREE_WEB_DOWNLOAD_LIMIT - downloadCount} تحميلات مجانية — أو قم بالترقية لتحميل غير محدود.`
                            : `${FREE_WEB_DOWNLOAD_LIMIT - downloadCount} free download${
                                FREE_WEB_DOWNLOAD_LIMIT - downloadCount === 1 ? '' : 's'
                              } remaining — upgrade to Premium for unlimited Surahs.`}
                      </p>
                    </>
                  )}
                </div>

                {downloadBanner && (
                  <div
                    className={`rounded-xl p-3.5 text-sm flex flex-wrap items-center justify-between gap-3 ${
                      downloadBanner.type === 'limit'
                        ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F0CE63]'
                        : 'bg-[#2DD4BF]/15 text-[#5EEAD4]'
                    }`}
                  >
                    <span>{downloadBanner.text}</span>
                    {downloadBanner.type === 'limit' && (
                      <button
                        type="button"
                        onClick={() => onSectionChange('upgrade')}
                        className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#061713] font-bold text-xs cursor-pointer"
                      >
                        {lang === 'ar' ? 'تفعيل Premium' : 'Activate Premium'}
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="font-bold">
                    {lang === 'ar' ? 'تحميل سورة (MP3)' : 'Download a Surah (MP3)'}
                  </div>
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
                      <option key={r.id} value={r.id}>
                        {lang === 'ar' ? r.nameAr : r.nameEn}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    {(['hafs', 'warsh'] as const).map((riw) => (
                      <button
                        key={riw}
                        type="button"
                        onClick={() => setDownloadRiwayah(riw)}
                        className={`flex-1 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
                          downloadRiwayah === riw
                            ? 'bg-[#D4AF37] text-[#061713]'
                            : 'bg-black/25 text-[#9CB2A9] hover:bg-black/40'
                        }`}
                      >
                        {riw === 'hafs'
                          ? lang === 'ar'
                            ? 'حفص'
                            : 'Hafs'
                          : lang === 'ar'
                            ? 'ورش'
                            : 'Warsh'}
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
                  {dlUrl && dlSurah && (
                    <button
                      type="button"
                      disabled={isDownloadingMp3}
                      onClick={() =>
                        void handleWebMp3Download(
                          dlUrl,
                          lang === 'ar' ? dlSurah.nameAr : dlSurah.nameEn
                        )
                      }
                      className="block w-full text-center py-3 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-sm transition cursor-pointer disabled:opacity-60"
                    >
                      {isDownloadingMp3
                        ? lang === 'ar'
                          ? 'جاري التحقق والتحميل...'
                          : 'Checking quota & downloading...'
                        : lang === 'ar'
                          ? 'تحميل MP3'
                          : 'Download MP3'}
                    </button>
                  )}
                </div>

                <div className="rounded-2xl bg-black/25 p-4">
                  <div className="font-bold mb-1">
                    {lang === 'ar'
                      ? 'تطبيق Muslim Room للجوال'
                      : 'Muslim Room Mobile App'}
                  </div>
                  <p className="text-sm text-[#9CB2A9]">
                    {lang === 'ar'
                      ? 'متوفر لأجهزة Android و iOS — نفس حسابك وقوائمك ومجالسك.'
                      : 'Available for Android & iOS — same account, playlists and Majlis rooms.'}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* ================= 5. RECENTS ================= */}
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
                                {entry.riwayah === 'warsh'
                                  ? lang === 'ar'
                                    ? 'ورش'
                                    : 'Warsh'
                                  : lang === 'ar'
                                    ? 'حفص'
                                    : 'Hafs'}
                              </span>
                            </span>
                            <span className="text-[11px] text-[#6B8E7C] shrink-0">
                              {new Date(entry.playedAt).toLocaleDateString(
                                lang === 'ar' ? 'ar' : 'en'
                              )}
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
