import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Image,
  Modal,
  TextInput,
  Switch,
  ActivityIndicator,
} from 'react-native';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from 'expo-audio';
import { FONTS } from '../theme/colors';
import { MobileUser } from './AuthScreen';
import {
  ApiPlaylistDetail,
  DEFAULT_MOBILE_NOTIFICATION_PREFS,
  FREE_OFFLINE_SURAH_LIMIT,
  FREE_SUBSCRIPTION_STATE,
  MobileNotificationPrefs,
  MobileOfflinePlan,
  MobilePremiumSubscription,
  MobileRecentRecitation,
  clearMobileRecentRecitations,
  clearSavedMobileAvatar,
  getPremiumPlanOptionById,
  getSavedMobileAvatarUri,
  leavePlaylistMobile,
  listPlaylistDetailsMobile,
  loadMobileCustomDisplayName,
  loadMobileFavoriteReciterId,
  loadMobileNotificationPrefs,
  loadMobilePremiumSubscription,
  loadMobileRecentRecitations,
  pickAndPersistMobileAvatar,
  recordMobileRecentRecitation,
  requestMobilePasswordResetForCurrentUser,
  MOBILE_CITIES,
  MobileCity,
  fetchMobileCity,
  updateMobileCity,
  saveMobileCustomDisplayName,
  saveMobileFavoriteReciterId,
  sendTestMobileNotification,
  submitMobilePasswordReset,
  subscribeMobilePremiumChanges,
  syncMobileNotificationReminders,
  trackMobileAction,
} from '../services/api';
import { PremiumActivationModal } from '../components/PremiumActivationModal';
import { PRIVACY_POLICY } from '../content/privacy';
import {
  FAMOUS_RECITERS,
  detectMobileTrackRiwayah,
  findReciterById,
  findReciterByMp3Id,
  findSurahByNumber,
} from '../data/quranCatalog';
import { MobileLanguage, MOBILE_TRANSLATIONS } from '../i18n/translations';
import {
  NavProfileIcon,
  BookmarkRibbonIcon,
  NotificationBellIcon,
  GlobeIcon,
  SignOutIcon,
  ChevronRightIcon,
  CloseIcon,
  CheckSmallIcon,
  TrashIcon,
  FolderIcon,
  LockIcon,
  EditPencilIcon,
  KeyIcon,
  ClockIcon,
  PlayIcon,
  PauseIcon,
  MobileReciterPortrait,
  ChevronDownIcon,
  ChevronUpIcon,
  CrownProIcon,
  OfflineCloudIcon,
} from '../components/HomeIcons';

const MUSLIM_AVATAR = require('../../assets/young.png');

function formatReminderTimeLabel(
  hour: number,
  minute: number,
  lang: MobileLanguage
): string {
  const period =
    hour >= 12 ? (lang === 'ar' ? 'م' : 'PM') : lang === 'ar' ? 'ص' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const minPad = String(minute).padStart(2, '0');
  return `${hour12}:${minPad} ${period}`;
}

function formatRelativePlayedAt(
  playedAtMs: number,
  lang: MobileLanguage
): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - playedAtMs) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'ar' ? `منذ ${diffHr} س` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'ar' ? `منذ ${diffDay} ي` : `${diffDay}d ago`;
}

function getRecentRecitationDisplay(
  item: MobileRecentRecitation,
  lang: MobileLanguage
): { surahLabel: string; qariLabel: string; riwayahLabel: string } {
  const surah = findSurahByNumber(item.surahNumber);
  const reciter = findReciterByMp3Id(item.reciterId);
  const riwayah = detectMobileTrackRiwayah(item.reciterId, item.moshafId);

  const surahLabel = surah
    ? lang === 'ar'
      ? `سورة ${surah.nameAr}`
      : `${surah.number}. Surah ${surah.nameEn}`
    : `${item.surahNumber}. ${item.title}`;

  const qariLabel = reciter
    ? lang === 'ar'
      ? reciter.nameAr
      : reciter.nameEn
    : item.reciterName;

  const riwayahLabel =
    riwayah === 'warsh'
      ? lang === 'ar'
        ? 'ورش'
        : 'Warsh'
      : lang === 'ar'
        ? 'حفص'
        : 'Hafs';

  return { surahLabel, qariLabel, riwayahLabel };
}

const CITY_AR: Record<Exclude<MobileCity, 'Global'>, string> = {
  Casablanca: 'الدار البيضاء',
  Rabat: 'الرباط',
  Marrakech: 'مراكش',
  Sidi_Slimane: 'سيدي سليمان',
  BenGuerir: 'ابن جرير',
  Guercif: 'جرسيف',
  Taoujdate: 'تاوجطات',
  Sidi_Bibi: 'سيدي بيبي',
  Khmissate: 'الخميسات',
  Berlin: 'برلين',
};

type SettingsModalType =
  | 'none'
  | 'personalInfo'
  | 'favPlaylists'
  | 'recentRecitations'
  | 'resetPassword'
  | 'notifications'
  | 'generalSettings'
  | 'privacyPolicy'
  | 'signOutConfirm';

interface ProfileScreenProps {
  lang: MobileLanguage;
  onToggleLang: () => void;
  user: MobileUser;
  onLogout: () => void;
  onBackToHome: () => void;
  onOpenPlaylist?: (playlistId: number) => void;
  onOpenOfflineMode?: () => void;
  offlineDownloadsCount?: number;
  userPlan?: MobileOfflinePlan;
  onToggleProPlan?: () => void;
  avatarUri?: string | null;
  onAvatarChange?: (newUri: string | null) => void;
  onDisplayNameChange?: (newDisplayName: string) => void;
  favoriteReciterId?: string;
  onFavoriteReciterChange?: (reciterId: string) => void;
  initialOpenGeneralSettings?: boolean;
  onConsumedInitialSettings?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  lang,
  onToggleLang,
  user,
  onLogout,
  onOpenPlaylist,
  onOpenOfflineMode,
  offlineDownloadsCount = 0,
  userPlan = 'free',
  onToggleProPlan,
  avatarUri: externalAvatarUri,
  onAvatarChange,
  onDisplayNameChange,
  favoriteReciterId: externalFavoriteReciterId,
  onFavoriteReciterChange,
  initialOpenGeneralSettings,
  onConsumedInitialSettings,
}) => {
  const t = MOBILE_TRANSLATIONS[lang];
  const isRtl = t.isRtl;

  // Modals state
  const [activeModal, setActiveModal] = useState<SettingsModalType>('none');
  const [isPremiumModalOpen, setIsPremiumModalOpen] = useState<boolean>(false);
  const [premiumSub, setPremiumSub] = useState<MobilePremiumSubscription>(
    FREE_SUBSCRIPTION_STATE
  );

  useEffect(() => {
    let cancelled = false;
    loadMobilePremiumSubscription(user.id, user.isPro).then((sub) => {
      if (!cancelled) setPremiumSub(sub);
    });
    const unsub = subscribeMobilePremiumChanges((changedId, sub) => {
      if (!cancelled && changedId === user.id) {
        setPremiumSub(sub);
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [user.id, user.isPro]);

  const isPremiumActive =
    premiumSub.status === 'active' ||
    userPlan === 'pro' ||
    Boolean(user.isPro);
  const activeTierOption = getPremiumPlanOptionById(premiumSub.planId);

  // Avatar state (persisted per user)
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(
    externalAvatarUri ?? null
  );
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);

  useEffect(() => {
    if (externalAvatarUri !== undefined) {
      setLocalAvatarUri(externalAvatarUri);
      return;
    }
    let cancelled = false;
    getSavedMobileAvatarUri(user.id).then((saved) => {
      if (!cancelled) setLocalAvatarUri(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [externalAvatarUri, user.id]);

  // Personal Info Form State
  const [displayName, setDisplayName] = useState(user.displayName);
  const [userEmail] = useState(user.maskedEmail);
  const [wirdGoal, setWirdGoal] = useState<'half' | 'full' | 'double'>('full');
  const [saveBannerVisible, setSaveBannerVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMobileCustomDisplayName(user.id).then((savedName) => {
      if (!cancelled && savedName) {
        setDisplayName(savedName);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  // Notifications State (persisted & scheduled via expo-notifications)
  const [notifPrefs, setNotifPrefs] = useState<MobileNotificationPrefs>(
    DEFAULT_MOBILE_NOTIFICATION_PREFS
  );
  const [isSyncingNotifs, setIsSyncingNotifs] = useState(false);
  const [notifStatusMessage, setNotifStatusMessage] = useState<string | null>(
    null
  );
  const [notifPermissionDenied, setNotifPermissionDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMobileNotificationPrefs(user.id).then((loaded) => {
      if (!cancelled) {
        setNotifPrefs(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  // Reminders are scheduled with translated text: reschedule when the language changes
  const lastNotifLangRef = useRef(lang);
  useEffect(() => {
    if (lastNotifLangRef.current === lang) return;
    lastNotifLangRef.current = lang;
    if (
      notifPrefs.dailyWird ||
      notifPrefs.kahfFriday ||
      notifPrefs.halaqahs ||
      notifPrefs.adhkar
    ) {
      void syncMobileNotificationReminders(user.id, notifPrefs, lang);
    }
  }, [lang, notifPrefs, user.id]);

  // General Settings State
  const [audioQuality, setAudioQuality] = useState<'320' | '128' | '64'>('320');
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [quranScript, setQuranScript] = useState<'hafs' | 'warsh'>('hafs');
  const [favoriteReciterId, setFavoriteReciterId] = useState<string>(
    externalFavoriteReciterId || FAMOUS_RECITERS[0].id
  );
  const [isReciterPickerExpanded, setIsReciterPickerExpanded] = useState(false);

  useEffect(() => {
    if (externalFavoriteReciterId) {
      setFavoriteReciterId(externalFavoriteReciterId);
      return;
    }
    let cancelled = false;
    loadMobileFavoriteReciterId(user.id).then((savedId) => {
      if (!cancelled) setFavoriteReciterId(savedId);
    });
    return () => {
      cancelled = true;
    };
  }, [externalFavoriteReciterId, user.id]);

  useEffect(() => {
    if (initialOpenGeneralSettings) {
      setActiveModal('generalSettings');
      setIsReciterPickerExpanded(true);
      onConsumedInitialSettings?.();
    }
  }, [initialOpenGeneralSettings, onConsumedInitialSettings]);

  const selectedFavoriteReciter =
    findReciterById(favoriteReciterId) || FAMOUS_RECITERS[0];

  const handleSelectFavoriteReciter = async (reciterId: string) => {
    setFavoriteReciterId(reciterId);
    setIsReciterPickerExpanded(false);
    onFavoriteReciterChange?.(reciterId);
    await saveMobileFavoriteReciterId(user.id, reciterId);
  };

  // Shared Favorite / Preferred Reciter picker (Personal Info + General Settings)
  const renderFavoriteReciterPicker = () => (
    <>
      <TouchableOpacity
        style={[
          styles.favReciterCurrentCard,
          isRtl && styles.rtlRow,
        ]}
        onPress={() =>
          setIsReciterPickerExpanded((prev) => !prev)
        }
        activeOpacity={0.85}
      >
        <View
          style={[
            styles.favReciterCurrentInfo,
            isRtl && styles.rtlRow,
          ]}
        >
          <View style={styles.favReciterThumbWrap}>
            <MobileReciterPortrait
              imageUrl={selectedFavoriteReciter.imageUrl}
              portraitStyle={selectedFavoriteReciter.portraitStyle}
              size={44}
            />
          </View>
          <View
            style={[
              styles.favReciterTextCol,
              isRtl ? styles.alignRtl : styles.alignLtr,
            ]}
          >
            <Text
              style={styles.favReciterNameText}
              numberOfLines={1}
            >
              {lang === 'ar'
                ? selectedFavoriteReciter.nameAr
                : selectedFavoriteReciter.nameEn}
            </Text>
            <Text
              style={styles.favReciterOriginText}
              numberOfLines={1}
            >
              {lang === 'ar'
                ? selectedFavoriteReciter.originAr
                : selectedFavoriteReciter.originEn}
            </Text>
          </View>
        </View>

        <View style={styles.favReciterTogglePill}>
          {isReciterPickerExpanded ? (
            <ChevronUpIcon size={16} color="#D4AF37" />
          ) : (
            <ChevronDownIcon size={16} color="#D4AF37" />
          )}
        </View>
      </TouchableOpacity>

      {isReciterPickerExpanded && (
        <View style={styles.favRecitersDropdownList}>
          {FAMOUS_RECITERS.map((rec) => {
            const isChosen = rec.id === selectedFavoriteReciter.id;
            return (
              <TouchableOpacity
                key={rec.id}
                style={[
                  styles.reciterItem,
                  isRtl && styles.rtlRow,
                  isChosen && styles.reciterItemActive,
                ]}
                onPress={() =>
                  void handleSelectFavoriteReciter(rec.id)
                }
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.favReciterOptionLeft,
                    isRtl && styles.rtlRow,
                  ]}
                >
                  <View style={styles.favReciterOptionThumb}>
                    <MobileReciterPortrait
                      imageUrl={rec.imageUrl}
                      portraitStyle={rec.portraitStyle}
                      size={34}
                    />
                  </View>
                  <View
                    style={
                      isRtl ? styles.alignRtl : styles.alignLtr
                    }
                  >
                    <Text style={styles.reciterItemText}>
                      {lang === 'ar' ? rec.nameAr : rec.nameEn}
                    </Text>
                    <Text style={styles.favReciterOriginText}>
                      {lang === 'ar' ? rec.originAr : rec.originEn}
                    </Text>
                  </View>
                </View>

                {isChosen && (
                  <CheckSmallIcon size={18} color="#D4AF37" />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </>
  );

  // Saved Playlists State (Live from Backend)
  const [savedPlaylists, setSavedPlaylists] = useState<ApiPlaylistDetail[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);

  // Recent Recitations State + Streaming Audio Player
  const [recentRecitations, setRecentRecitations] = useState<
    MobileRecentRecitation[]
  >([]);
  const recentPlayer = useAudioPlayer(null);
  const recentPlayerStatus = useAudioPlayerStatus(recentPlayer);
  const [playingRecentKey, setPlayingRecentKey] = useState<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Ignore audio mode error on unsupported runtimes
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadMobileRecentRecitations(user.id).then((items) => {
      if (!cancelled) setRecentRecitations(items);
    });
    return () => {
      cancelled = true;
    };
  }, [user.id, activeModal]);

  useEffect(() => {
    if (recentPlayerStatus.didJustFinish) {
      setPlayingRecentKey(null);
    }
  }, [recentPlayerStatus.didJustFinish]);

  const handleTogglePlayRecent = async (item: MobileRecentRecitation) => {
    if (playingRecentKey === item.key) {
      try {
        if (recentPlayerStatus.playing) {
          recentPlayer.pause();
          trackMobileAction('playback.pause');
        } else {
          recentPlayer.play();
          trackMobileAction('playback.resume');
        }
      } catch {
        // Ignore transient player error
      }
      return;
    }

    setPlayingRecentKey(item.key);
    try {
      recentPlayer.replace({ uri: item.audioUrl, name: item.title });
      recentPlayer.play();
      const updated = await recordMobileRecentRecitation(user.id, {
        surahNumber: item.surahNumber,
        reciterId: item.reciterId,
        moshafId: item.moshafId,
        title: item.title,
        reciterName: item.reciterName,
        audioUrl: item.audioUrl,
        playlistId: item.playlistId,
      });
      setRecentRecitations(updated);
    } catch {
      setPlayingRecentKey(null);
    }
  };

  const handleClearRecentHistory = async () => {
    try {
      recentPlayer.pause();
    } catch {
      // Ignore pause error
    }
    setPlayingRecentKey(null);
    await clearMobileRecentRecitations(user.id);
    setRecentRecitations([]);
  };

  // Reset Password Modal State
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetMaskedEmail, setResetMaskedEmail] = useState<string>(
    user.maskedEmail
  );
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [isResetLoading, setIsResetLoading] = useState(false);
  const [resetStatusMsg, setResetStatusMsg] = useState<string | null>(null);
  const [resetIsError, setResetIsError] = useState(false);

  const openResetPasswordModal = () => {
    setResetStep('request');
    setResetMaskedEmail(user.maskedEmail);
    setResetTokenInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setResetStatusMsg(null);
    setResetIsError(false);
    setActiveModal('resetPassword');
  };

  const handleRequestPasswordResetCode = async () => {
    if (isResetLoading) return;
    setIsResetLoading(true);
    setResetStatusMsg(null);
    setResetIsError(false);
    try {
      const res = await requestMobilePasswordResetForCurrentUser();
      setResetMaskedEmail(res.maskedEmail);
      setResetStep('confirm');
      setResetIsError(false);
      setResetStatusMsg(
        lang === 'ar'
          ? `أرسلنا رابط/رمز إعادة التعيين إلى ${res.maskedEmail}`
          : `We sent a password reset link/token to ${res.maskedEmail}`
      );
    } catch (err) {
      setResetIsError(true);
      setResetStatusMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إرسال رمز إعادة تعيين كلمة المرور.'
            : 'Could not send password reset email.'
      );
    } finally {
      setIsResetLoading(false);
    }
  };

  const handleSubmitNewPassword = async () => {
    if (isResetLoading) return;
    setResetStatusMsg(null);
    setResetIsError(false);

    if (!resetTokenInput.trim()) {
      setResetIsError(true);
      setResetStatusMsg(
        lang === 'ar'
          ? 'يرجى إدخال رمز أو رابط إعادة التعيين المرسل إلى بريدك.'
          : 'Please paste the reset token (or reset link) from your email.'
      );
      return;
    }

    if (newPasswordInput.length < 8 || newPasswordInput.length > 128) {
      setResetIsError(true);
      setResetStatusMsg(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 8 إلى 128 حرفاً.'
          : 'New password must be between 8 and 128 characters.'
      );
      return;
    }

    if (newPasswordInput !== confirmPasswordInput) {
      setResetIsError(true);
      setResetStatusMsg(
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين.'
          : 'New password and confirmation do not match.'
      );
      return;
    }

    setIsResetLoading(true);
    try {
      await submitMobilePasswordReset(resetTokenInput, newPasswordInput);
      setResetIsError(false);
      setResetTokenInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setResetStatusMsg(
        lang === 'ar'
          ? 'تم تحديث كلمة المرور بنجاح!'
          : 'Your password has been updated successfully!'
      );
      setTimeout(() => {
        setActiveModal('none');
      }, 1100);
    } catch (err) {
      setResetIsError(true);
      setResetStatusMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'رمز إعادة التعيين غير صالح أو منتهي الصلاحية.'
            : 'Invalid or expired reset token.'
      );
    } finally {
      setIsResetLoading(false);
    }
  };

  useEffect(() => {
    if (activeModal !== 'favPlaylists') return;
    let cancelled = false;
    setIsLoadingSaved(true);
    listPlaylistDetailsMobile()
      .then((items) => {
        if (!cancelled) {
          setSavedPlaylists(items.filter((pl) => pl.is_member));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedPlaylists([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSaved(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeModal]);

  const handleChangeAvatar = async () => {
    if (isPickingAvatar) return;
    setAvatarNotice(null);
    setIsPickingAvatar(true);
    try {
      const res = await pickAndPersistMobileAvatar(user.id);
      if (res.permissionDenied) {
        setAvatarNotice(
          lang === 'ar'
            ? 'يرجى السماح بالوصول إلى الصور من إعدادات الجهاز.'
            : 'Please allow photo library access in your device settings.'
        );
        return;
      }
      if (!res.canceled && res.uri) {
        setLocalAvatarUri(res.uri);
        onAvatarChange?.(res.uri);
      }
    } catch {
      setAvatarNotice(
        lang === 'ar'
          ? 'تعذر تحديث الصورة الشخصية.'
          : 'Could not update profile picture.'
      );
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const handleResetAvatar = async () => {
    await clearSavedMobileAvatar(user.id);
    setLocalAvatarUri(null);
    onAvatarChange?.(null);
    setAvatarNotice(null);
  };

  const applyNotificationPrefs = async (nextPrefs: MobileNotificationPrefs) => {
    trackMobileAction('notifications.change');
    setNotifPrefs(nextPrefs);
    setIsSyncingNotifs(true);
    setNotifStatusMessage(null);
    try {
      const result = await syncMobileNotificationReminders(
        user.id,
        nextPrefs,
        lang
      );
      if (!result.granted) {
        setNotifPermissionDenied(true);
        setNotifPrefs((prev) => ({
          ...prev,
          dailyWird: false,
          kahfFriday: false,
          halaqahs: false,
          adhkar: false,
        }));
        setNotifStatusMessage(
          lang === 'ar'
            ? 'التنبيهات معطّلة في إعدادات الهاتف. فعّل الإشعارات لتشغيل التذكيرات.'
            : 'Notifications are disabled in device Settings. Enable permissions to schedule reminders.'
        );
        return;
      }
      setNotifPermissionDenied(false);
      setNotifStatusMessage(
        result.scheduledCount > 0
          ? lang === 'ar'
            ? `تمت جدولة ${result.scheduledCount} تذكيرات نشطة`
            : `${result.scheduledCount} active reminder${result.scheduledCount === 1 ? '' : 's'} scheduled`
          : lang === 'ar'
            ? 'تم إيقاف جميع التذكيرات المجدولة'
            : 'All scheduled reminders turned off'
      );
    } catch {
      setNotifStatusMessage(
        lang === 'ar'
          ? 'تعذر تحديث جدول التنبيهات.'
          : 'Unable to update reminder schedule.'
      );
    } finally {
      setIsSyncingNotifs(false);
    }
  };

  const handleStepDailyWirdTime = (deltaMinutes: number) => {
    const total =
      (notifPrefs.dailyWirdHour * 60 +
        notifPrefs.dailyWirdMinute +
        deltaMinutes +
        1440) %
      1440;
    const nextHour = Math.floor(total / 60);
    const nextMinute = total % 60;
    const nextPrefs: MobileNotificationPrefs = {
      ...notifPrefs,
      dailyWirdHour: nextHour,
      dailyWirdMinute: nextMinute,
    };
    if (notifPrefs.dailyWird) {
      void applyNotificationPrefs(nextPrefs);
    } else {
      setNotifPrefs(nextPrefs);
    }
  };

  const handleTestReminder = async () => {
    setNotifStatusMessage(null);
    const ok = await sendTestMobileNotification(lang);
    if (!ok) {
      setNotifPermissionDenied(true);
      setNotifStatusMessage(
        lang === 'ar'
          ? 'يرجى السماح بالإشعارات في إعدادات الجهاز لإرسال تنبيه تجريبي.'
          : 'Please allow notifications in device Settings to receive reminders.'
      );
    } else {
      setNotifPermissionDenied(false);
      setNotifStatusMessage(
        lang === 'ar'
          ? 'سيصلك تنبيه تجريبي خلال ثانيتين...'
          : 'Test reminder scheduled — arriving in 2 seconds...'
      );
    }
  };

  const handleSignOut = () => {
    setActiveModal('none');
    onLogout();
  };

  // City: loaded when Personal Information opens, saved with "Save Changes".
  const [city, setCity] = useState<MobileCity | null>(null);
  const [savedCity, setSavedCity] = useState<MobileCity | null>(null);
  const [cityError, setCityError] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'personalInfo') return;
    let cancelled = false;
    setCity(null);
    setCityError(null);
    fetchMobileCity()
      .then((current) => {
        if (cancelled) return;
        setCity(current);
        setSavedCity(current);
      })
      .catch(() => {
        if (cancelled) return;
        setCityError(lang === 'ar' ? 'تعذر تحميل المدينة.' : 'Could not load your city.');
      });
    return () => {
      cancelled = true;
    };
  }, [activeModal, lang]);

  const handleSavePersonalInfo = async () => {
    const candidate = displayName.trim();
    if (candidate.length >= 2) {
      try {
        const saved = await saveMobileCustomDisplayName(user.id, candidate);
        setDisplayName(saved);
        onDisplayNameChange?.(saved);
      } catch {
        // Keep current display name if validation fails
      }
    }
    if (city !== null && city !== savedCity) {
      try {
        await updateMobileCity(city);
        setSavedCity(city);
        setCityError(null);
      } catch {
        // Keep the sheet open so the user sees it was not saved
        setCityError(lang === 'ar' ? 'تعذر حفظ المدينة.' : 'Could not save your city.');
        return;
      }
    }
    setSaveBannerVisible(true);
    setTimeout(() => {
      setSaveBannerVisible(false);
      setActiveModal('none');
    }, 900);
  };

  const handleUnsavePlaylist = async (playlistId: number) => {
    try {
      await leavePlaylistMobile(playlistId);
      setSavedPlaylists((prev) => prev.filter((item) => item.id !== playlistId));
    } catch {
      // Keep item in list if request fails
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar Section: Large Golden-Rimmed Avatar (Tappable to change photo) + Name */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarOuterWrap}>
            <TouchableOpacity
              style={styles.avatarRing}
              onPress={handleChangeAvatar}
              disabled={isPickingAvatar}
              activeOpacity={0.85}
            >
              <Image
                source={
                  localAvatarUri
                    ? { uri: localAvatarUri }
                    : user.pictureUrl
                      ? { uri: user.pictureUrl }
                      : MUSLIM_AVATAR
                }
                style={styles.avatarImage}
                resizeMode="cover"
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.avatarEditBadge}
              onPress={handleChangeAvatar}
              disabled={isPickingAvatar}
              activeOpacity={0.85}
              accessibilityLabel={
                lang === 'ar' ? 'تغيير الصورة الشخصية' : 'Change profile photo'
              }
            >
              <EditPencilIcon size={14} color="#0A221C" />
            </TouchableOpacity>
          </View>

          <Text
            style={[
              styles.userNameText,
              { fontFamily: FONTS.tajawal },
            ]}
          >
            {displayName}
          </Text>

          <TouchableOpacity
            style={[
              styles.profilePlanBadge,
              isPremiumActive && styles.profilePlanBadgePro,
              isRtl && styles.rtlRow,
            ]}
            onPress={() => setIsPremiumModalOpen(true)}
            activeOpacity={0.8}
          >
            <CrownProIcon
              size={13}
              color={isPremiumActive ? '#F0CE63' : '#8A9E96'}
            />
            <Text
              style={[
                styles.profilePlanBadgeText,
                isPremiumActive && styles.profilePlanBadgeTextPro,
              ]}
            >
              {isPremiumActive
                ? lang === 'ar'
                  ? `${activeTierOption ? activeTierOption.titleAr : 'عضو Premium'} • تحميل غير محدود`
                  : `${activeTierOption ? activeTierOption.titleEn : 'Premium Member'} • Unlimited Offline`
                : lang === 'ar'
                  ? `مجاني • ${Math.min(
                      offlineDownloadsCount,
                      FREE_OFFLINE_SURAH_LIMIT
                    )}/${FREE_OFFLINE_SURAH_LIMIT} سور أوفلاين`
                  : `Free Plan • ${Math.min(
                      offlineDownloadsCount,
                      FREE_OFFLINE_SURAH_LIMIT
                    )}/${FREE_OFFLINE_SURAH_LIMIT} Offline Surahs`}
            </Text>
          </TouchableOpacity>
          
          {avatarNotice && (
            <Text style={styles.avatarNoticeText}>{avatarNotice}</Text>
          )}
        </View>

        {/* Section: "التلاوات الأخيرة" (Recent Recitations) */}
        <View style={styles.recentProfileSection}>
          <View
            style={[
              styles.recentProfileHeaderRow,
              isRtl && styles.rtlRow,
            ]}
          >
            <View style={[styles.recentHeaderTitleGroup, isRtl && styles.rtlRow]}>
              <ClockIcon size={17} color="#D4AF37" />
              <Text
                style={[
                  styles.recentProfileSectionTitle,
                  { fontFamily: FONTS.tajawal },
                ]}
              >
                {t.recentRecitationsTitle}
              </Text>
            </View>

            {recentRecitations.length > 0 && (
              <View style={[styles.recentHeaderActions, isRtl && styles.rtlRow]}>
                {recentRecitations.length > 3 && (
                  <TouchableOpacity
                    onPress={() => setActiveModal('recentRecitations')}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.recentHeaderActionLink}>
                      {t.seeAllBtn} ({recentRecitations.length})
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => void handleClearRecentHistory()}
                  activeOpacity={0.75}
                >
                  <Text style={styles.recentClearLink}>
                    {lang === 'ar' ? 'مسح' : 'Clear'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {recentRecitations.length === 0 ? (
            <View style={styles.recentEmptyBox}>
              <Text style={styles.recentEmptyText}>
                {lang === 'ar'
                  ? 'لم تستمع لأي سورة مؤخراً. شغّل أي سورة من قوائم الاستماع لتظهر هنا.'
                  : 'No recent recitations yet. Play any Surah from Playlists to see it here.'}
              </Text>
            </View>
          ) : (
            <View style={styles.recentCardsStack}>
              {recentRecitations.slice(0, 3).map((rec) => {
                const isThisPlaying =
                  playingRecentKey === rec.key && recentPlayerStatus.playing;
                const display = getRecentRecitationDisplay(rec, lang);
                return (
                  <TouchableOpacity
                    key={rec.key}
                    style={[
                      styles.recentProfileRow,
                      isRtl && styles.rtlRow,
                      isThisPlaying && styles.recentProfileRowPlaying,
                    ]}
                    onPress={() => void handleTogglePlayRecent(rec)}
                    activeOpacity={0.85}
                  >
                    <TouchableOpacity
                      style={[
                        styles.favPlayBtn,
                        isThisPlaying && styles.favPlayBtnActive,
                      ]}
                      onPress={() => void handleTogglePlayRecent(rec)}
                      activeOpacity={0.85}
                    >
                      {isThisPlaying ? (
                        <PauseIcon size={14} color="#0A221C" />
                      ) : (
                        <PlayIcon size={14} color="#0A221C" />
                      )}
                    </TouchableOpacity>

                    <View
                      style={[
                        styles.favItemTextCol,
                        isRtl ? styles.alignRtl : styles.alignLtr,
                      ]}
                    >
                      <Text
                        style={[
                          styles.favItemTitle,
                          {
                            fontFamily:
                              lang === 'ar' ? FONTS.amiri : FONTS.tajawal,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {display.surahLabel}
                      </Text>
                      <Text style={styles.favItemQari} numberOfLines={1}>
                        {display.qariLabel} • {display.riwayahLabel}
                      </Text>
                    </View>

                    <Text style={styles.recentPlayedAtText}>
                      {formatRelativePlayedAt(rec.playedAt, lang)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Section: "إعدادات الحساب" (Account Settings) */}
        <View style={styles.settingsSection}>
          <View
            style={[
              styles.settingsHeaderRow,
              { justifyContent: isRtl ? 'flex-end' : 'flex-start' },
            ]}
          >
            <Text style={styles.settingsHeaderTitle}>
              {t.accountSettingsSection}
            </Text>
          </View>

          {/* List of Menu Options matching the screenshot */}
          <View style={styles.menuItemsList}>
            {/* 1. بياناتي الشخصية */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => {
                setIsReciterPickerExpanded(false);
                setActiveModal('personalInfo');
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <NavProfileIcon size={21} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>{t.menuPersonalInfo}</Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 2. الاستماع بدون إنترنت (Offline Downloads) */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => onOpenOfflineMode?.()}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <OfflineCloudIcon size={20} color="#D4AF37" />
                <Text style={styles.menuOptionLabel}>
                  {lang === 'ar'
                    ? 'التحميلات (الاستماع بدون إنترنت)'
                    : 'Offline Downloads'}
                </Text>
              </View>
              <View style={[styles.menuRightMetaGroup, isRtl && styles.rtlRow]}>
                <Text style={styles.menuOfflineCountTag}>
                  {isPremiumActive
                    ? `${offlineDownloadsCount} ${
                        lang === 'ar' ? 'سور' : 'saved'
                      }`
                    : `${Math.min(
                        offlineDownloadsCount,
                        FREE_OFFLINE_SURAH_LIMIT
                      )}/${FREE_OFFLINE_SURAH_LIMIT}`}
                </Text>
                <View
                  style={[
                    styles.chevronArrowBox,
                    isRtl && styles.chevronFlipped,
                  ]}
                >
                  <ChevronRightIcon size={16} color="#6B8E7C" />
                </View>
              </View>
            </TouchableOpacity>

            {/* 2b. عضوية Premium (Structured Mock Subscription Activation & Management) */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setIsPremiumModalOpen(true)}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <CrownProIcon
                  size={20}
                  color={isPremiumActive ? '#F0CE63' : '#8A9E96'}
                />
                <Text style={styles.menuOptionLabel}>
                  {isPremiumActive
                    ? lang === 'ar'
                      ? `${activeTierOption ? activeTierOption.titleAr : 'اشتراك Premium'} مفعل (إدارة)`
                      : `${activeTierOption ? activeTierOption.titleEn : 'Premium'} Active (Manage)`
                    : lang === 'ar'
                      ? 'تفعيل عضوية Premium (تحميل غير محدود)'
                      : 'Activate Premium (Unlimited Downloads)'}
                </Text>
              </View>
              <View
                style={[
                  styles.chevronArrowBox,
                  isRtl && styles.chevronFlipped,
                ]}
              >
                <ChevronRightIcon size={16} color="#D4AF37" />
              </View>
            </TouchableOpacity>

            {/* 3. قوائمي المحفوظة */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setActiveModal('favPlaylists')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <BookmarkRibbonIcon size={20} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>
                  {t.menuFavoritePlaylists}
                </Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 3. إعادة تعيين كلمة المرور (Reset Password) */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={openResetPasswordModal}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <KeyIcon size={19} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>
                  {lang === 'ar'
                    ? 'إعادة تعيين كلمة المرور'
                    : 'Reset Password'}
                </Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 3. الإشعارات والتذكيرات */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setActiveModal('notifications')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <NotificationBellIcon size={21} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>{t.menuNotifications}</Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 4. الإعدادات العامة واللغة */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setActiveModal('generalSettings')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <GlobeIcon size={20} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>
                  {t.menuGeneralSettings}
                </Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 4b. Privacy Policy */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setActiveModal('privacyPolicy')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <GlobeIcon size={20} color="#8A9E96" />
                <Text style={styles.menuOptionLabel}>
                  {PRIVACY_POLICY[lang].heading}
                </Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#6B8E7C" />
              </View>
            </TouchableOpacity>

            {/* 5. تسجيل الخروج */}
            <TouchableOpacity
              style={[styles.menuOptionRow, isRtl && styles.rtlRow]}
              onPress={() => setActiveModal('signOutConfirm')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuRowLeftGroup, isRtl && styles.rtlRow]}>
                <SignOutIcon size={20} color="#E06D6D" />
                <Text style={[styles.menuOptionLabel, styles.signOutTextRed]}>
                  {t.menuSignOutItem}
                </Text>
              </View>
              <View
                style={[styles.chevronArrowBox, isRtl && styles.chevronFlipped]}
              >
                <ChevronRightIcon size={16} color="#E06D6D" />
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* ======================================================== */}
      {/* ============ MODAL 1: بياناتي الشخصية (Personal Info) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'personalInfo'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>{t.personalInfoTitle}</Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              {/* Avatar Preview & Photo Picker */}
              <View style={styles.modalAvatarBox}>
                <TouchableOpacity
                  style={styles.modalAvatarRing}
                  onPress={handleChangeAvatar}
                  disabled={isPickingAvatar}
                  activeOpacity={0.85}
                >
                  <Image
                    source={
                      localAvatarUri ? { uri: localAvatarUri } : MUSLIM_AVATAR
                    }
                    style={styles.modalAvatarImg}
                  />
                </TouchableOpacity>
                <View style={[styles.modalAvatarActionsRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    onPress={handleChangeAvatar}
                    disabled={isPickingAvatar}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.modalAvatarActionLink}>
                      {lang === 'ar' ? 'تغيير الصورة' : 'Change Photo'}
                    </Text>
                  </TouchableOpacity>
                  {localAvatarUri && (
                    <>
                      <Text style={styles.modalAvatarHint}>•</Text>
                      <TouchableOpacity
                        onPress={handleResetAvatar}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.modalAvatarResetLink}>
                          {lang === 'ar' ? 'إزالة الصورة' : 'Reset'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
                {avatarNotice && (
                  <Text style={styles.avatarNoticeText}>{avatarNotice}</Text>
                )}
              </View>

              {/* Full Name Input */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.fullNameLabel}
                </Text>
                <TextInput
                  style={[
                    styles.textInput,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder={t.namePlaceholder}
                  placeholderTextColor="#6B8E7C"
                />
              </View>

              {/* Email Input */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.emailAddressLabel}
                </Text>
                <TextInput
                  style={[
                    styles.textInput,
                    styles.textInputDisabled,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                  value={userEmail}
                  editable={false}
                />
              </View>

              {/* Preferred Reciter (same setting as General Settings → Favorite Reciter) */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.preferredReciterLabel}
                </Text>
                {renderFavoriteReciterPicker()}
              </View>

              {/* Wird Target Selector */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.dailyWirdTargetLabel}
                </Text>
                <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      wirdGoal === 'half' && styles.choicePillActive,
                    ]}
                    onPress={() => setWirdGoal('half')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        wirdGoal === 'half' && styles.choicePillTextActive,
                      ]}
                    >
                      {lang === 'ar' ? 'نصف جزء' : '½ Juz'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      wirdGoal === 'full' && styles.choicePillActive,
                    ]}
                    onPress={() => setWirdGoal('full')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        wirdGoal === 'full' && styles.choicePillTextActive,
                      ]}
                    >
                      {lang === 'ar' ? 'جزء كامل' : '1 Juz'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      wirdGoal === 'double' && styles.choicePillActive,
                    ]}
                    onPress={() => setWirdGoal('double')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        wirdGoal === 'double' && styles.choicePillTextActive,
                      ]}
                    >
                      {lang === 'ar' ? 'جزآن' : '2 Juz'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* City: decides which city-restricted Majalis this user can see */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'مدينتي' : 'My city'}
                </Text>
                {city !== null && (
                  <View style={[styles.cityPillsRow, isRtl && styles.rtlRow]}>
                    {MOBILE_CITIES.map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={[
                          styles.cityPill,
                          city === option && styles.choicePillActive,
                        ]}
                        onPress={() => setCity(option)}
                        accessibilityState={{ selected: city === option }}
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            city === option && styles.choicePillTextActive,
                          ]}
                        >
                          {option === 'Global'
                            ? lang === 'ar'
                              ? 'غير محددة'
                              : 'Not set'
                            : lang === 'ar'
                              ? CITY_AR[option]
                              : option.replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {cityError && <Text style={styles.cityErrorText}>{cityError}</Text>}
              </View>

              {/* Save Button */}
              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={handleSavePersonalInfo}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>
                  {saveBannerVisible ? t.savedSuccess : t.saveChanges}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 2: قوائمي المفضلة (Fav Playlists) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'favPlaylists'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>{t.favPlaylistsTitle}</Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              <Text
                style={[
                  styles.modalSubHeader,
                  isRtl ? styles.alignRtlText : styles.alignLtrText,
                ]}
              >
                {t.favPlaylistsDesc}
              </Text>

              {isLoadingSaved ? (
                <View style={styles.emptyContainer}>
                  <ActivityIndicator size="small" color="#D4AF37" />
                </View>
              ) : savedPlaylists.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>{t.favPlaylistsEmpty}</Text>
                </View>
              ) : (
                savedPlaylists.map((item) => {
                  const isOwner =
                    item.is_owner || item.owner_id === Number(user.id);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.favItemRow, isRtl && styles.rtlRow]}
                      activeOpacity={0.8}
                      onPress={() => {
                        setActiveModal('none');
                        onOpenPlaylist?.(item.id);
                      }}
                    >
                      <View style={styles.favPlayBtn}>
                        {item.visibility === 'private' ? (
                          <LockIcon size={15} color="#0A221C" />
                        ) : (
                          <FolderIcon size={16} color="#0A221C" />
                        )}
                      </View>

                      <View
                        style={[
                          styles.favItemTextCol,
                          isRtl ? styles.alignRtl : styles.alignLtr,
                        ]}
                      >
                        <Text style={styles.favItemTitle} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.favItemQari} numberOfLines={1}>
                          {item.tracks.length}{' '}
                          {lang === 'ar' ? 'سور' : 'Surahs'} •{' '}
                          {isOwner
                            ? lang === 'ar'
                              ? 'قائمتك'
                              : 'Owned by you'
                            : lang === 'ar'
                              ? 'محفوظة'
                              : 'Saved'}
                        </Text>
                      </View>

                      {!isOwner && (
                        <TouchableOpacity
                          style={styles.removeFavBtn}
                          onPress={() => handleUnsavePlaylist(item.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <TrashIcon size={17} color="#8A9E96" />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}

              {/* Close Button */}
              <TouchableOpacity
                style={styles.secondaryActionButton}
                onPress={() => setActiveModal('none')}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryActionButtonText}>{t.close}</Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 3: الإشعارات والتذكيرات (Notifications) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'notifications'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>{t.notificationsTitle}</Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              <Text
                style={[
                  styles.modalSubHeader,
                  isRtl ? styles.alignRtlText : styles.alignLtrText,
                ]}
              >
                {t.notificationsDesc}
              </Text>

              {notifStatusMessage && (
                <View
                  style={[
                    styles.notifStatusBanner,
                    notifPermissionDenied && styles.notifStatusBannerError,
                  ]}
                >
                  <Text
                    style={[
                      styles.notifStatusBannerText,
                      notifPermissionDenied &&
                        styles.notifStatusBannerTextError,
                    ]}
                  >
                    {notifStatusMessage}
                  </Text>
                </View>
              )}

              {/* Toggle 1: Daily Wird + Custom Time Stepper */}
              <View style={styles.switchCardStack}>
                <View
                  style={[
                    styles.switchOptionCardInner,
                    isRtl && styles.rtlRow,
                  ]}
                >
                  <View
                    style={[
                      styles.switchTextCol,
                      isRtl ? styles.alignRtl : styles.alignLtr,
                    ]}
                  >
                    <Text style={styles.switchTitleText}>
                      {t.notifDailyWird}
                    </Text>
                    <Text style={styles.switchSubText}>
                      {lang === 'ar'
                        ? `يومياً الساعة ${formatReminderTimeLabel(
                            notifPrefs.dailyWirdHour,
                            notifPrefs.dailyWirdMinute,
                            lang
                          )}`
                        : `Daily at ${formatReminderTimeLabel(
                            notifPrefs.dailyWirdHour,
                            notifPrefs.dailyWirdMinute,
                            lang
                          )}`}
                    </Text>
                  </View>
                  <Switch
                    value={notifPrefs.dailyWird}
                    disabled={isSyncingNotifs}
                    onValueChange={(val) =>
                      void applyNotificationPrefs({
                        ...notifPrefs,
                        dailyWird: val,
                      })
                    }
                    trackColor={{ false: '#163E33', true: '#D4AF37' }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={[styles.timePickerRow, isRtl && styles.rtlRow]}>
                  <Text style={styles.timePickerLabel}>
                    {lang === 'ar' ? 'وقت التذكير:' : 'Reminder time:'}
                  </Text>
                  <View style={styles.timeStepperControls}>
                    <TouchableOpacity
                      style={styles.timeStepBtn}
                      disabled={isSyncingNotifs}
                      onPress={() => handleStepDailyWirdTime(-30)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.timeStepBtnText}>-30m</Text>
                    </TouchableOpacity>
                    <Text style={styles.timeStepValue}>
                      {formatReminderTimeLabel(
                        notifPrefs.dailyWirdHour,
                        notifPrefs.dailyWirdMinute,
                        lang
                      )}
                    </Text>
                    <TouchableOpacity
                      style={styles.timeStepBtn}
                      disabled={isSyncingNotifs}
                      onPress={() => handleStepDailyWirdTime(30)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.timeStepBtnText}>+30m</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* Toggle 2: Friday Al-Kahf */}
              <View style={[styles.switchOptionCard, isRtl && styles.rtlRow]}>
                <View
                  style={[
                    styles.switchTextCol,
                    isRtl ? styles.alignRtl : styles.alignLtr,
                  ]}
                >
                  <Text style={styles.switchTitleText}>
                    {t.notifKahfFriday}
                  </Text>
                  <Text style={styles.switchSubText}>
                    {lang === 'ar'
                      ? 'كل يوم جمعة الساعة 9:00 ص'
                      : 'Every Friday at 9:00 AM'}
                  </Text>
                </View>
                <Switch
                  value={notifPrefs.kahfFriday}
                  disabled={isSyncingNotifs}
                  onValueChange={(val) =>
                    void applyNotificationPrefs({
                      ...notifPrefs,
                      kahfFriday: val,
                    })
                  }
                  trackColor={{ false: '#163E33', true: '#D4AF37' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Toggle 3: Live Halaqahs */}
              <View style={[styles.switchOptionCard, isRtl && styles.rtlRow]}>
                <View
                  style={[
                    styles.switchTextCol,
                    isRtl ? styles.alignRtl : styles.alignLtr,
                  ]}
                >
                  <Text style={styles.switchTitleText}>
                    {t.notifHalaqahAlerts}
                  </Text>
                  <Text style={styles.switchSubText}>
                    {lang === 'ar'
                      ? 'تذكير مسائي يومي الساعة 8:30 م لحلقات التدارس'
                      : 'Daily evening reminder at 8:30 PM for study circles'}
                  </Text>
                </View>
                <Switch
                  value={notifPrefs.halaqahs}
                  disabled={isSyncingNotifs}
                  onValueChange={(val) =>
                    void applyNotificationPrefs({
                      ...notifPrefs,
                      halaqahs: val,
                    })
                  }
                  trackColor={{ false: '#163E33', true: '#D4AF37' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Toggle 4: Adhkar Reminders */}
              <View style={[styles.switchOptionCard, isRtl && styles.rtlRow]}>
                <View
                  style={[
                    styles.switchTextCol,
                    isRtl ? styles.alignRtl : styles.alignLtr,
                  ]}
                >
                  <Text style={styles.switchTitleText}>
                    {t.notifAdhkarReminders}
                  </Text>
                  <Text style={styles.switchSubText}>
                    {lang === 'ar'
                      ? 'أذكار الصباح (7:00 ص) والمساء (5:30 م)'
                      : 'Morning (7:00 AM) & Evening (5:30 PM) Adhkar'}
                  </Text>
                </View>
                <Switch
                  value={notifPrefs.adhkar}
                  disabled={isSyncingNotifs}
                  onValueChange={(val) =>
                    void applyNotificationPrefs({
                      ...notifPrefs,
                      adhkar: val,
                    })
                  }
                  trackColor={{ false: '#163E33', true: '#D4AF37' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Send Test Reminder Button */}
              <TouchableOpacity
                style={styles.secondaryActionButton}
                onPress={() => void handleTestReminder()}
                disabled={isSyncingNotifs}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryActionButtonText}>
                  {lang === 'ar'
                    ? 'إرسال تنبيه تجريبي الآن'
                    : 'Send Test Reminder'}
                </Text>
              </TouchableOpacity>

              {/* Save / Close */}
              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={() => setActiveModal('none')}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>{t.close}</Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 4: الإعدادات العامة واللغة (General Settings) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'generalSettings'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            {/* Modal Header */}
            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {t.generalSettingsTitle}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              {/* Favorite Reciter Section (Used when selecting a Surah in Home Search) */}
              <View style={styles.settingBlockContainer}>
                <Text
                  style={[
                    styles.settingBlockTitle,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'القارئ المفضل' : 'Favorite Reciter'}
                </Text>

                {renderFavoriteReciterPicker()}
              </View>

              {/* Language Switch Section */}
              <View style={styles.settingBlockContainer}>
                <Text
                  style={[
                    styles.settingBlockTitle,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.appLanguageLabel}
                </Text>

                <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      lang === 'ar' && styles.choicePillActive,
                    ]}
                    onPress={() => {
                      if (lang !== 'ar') onToggleLang();
                    }}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        lang === 'ar' && styles.choicePillTextActive,
                      ]}
                    >
                      العربية (Arabic)
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      lang === 'en' && styles.choicePillActive,
                    ]}
                    onPress={() => {
                      if (lang !== 'en') onToggleLang();
                    }}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        lang === 'en' && styles.choicePillTextActive,
                      ]}
                    >
                      English
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Audio Streaming Quality */}
              <View style={styles.settingBlockContainer}>
                <Text
                  style={[
                    styles.settingBlockTitle,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.audioQualityLabel}
                </Text>

                <View style={styles.recitersList}>
                  <TouchableOpacity
                    style={[
                      styles.reciterItem,
                      isRtl && styles.rtlRow,
                      audioQuality === '320' && styles.reciterItemActive,
                    ]}
                    onPress={() => setAudioQuality('320')}
                  >
                    <Text style={styles.reciterItemText}>{t.qualityHigh}</Text>
                    {audioQuality === '320' && (
                      <CheckSmallIcon size={18} color="#D4AF37" />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.reciterItem,
                      isRtl && styles.rtlRow,
                      audioQuality === '128' && styles.reciterItemActive,
                    ]}
                    onPress={() => setAudioQuality('128')}
                  >
                    <Text style={styles.reciterItemText}>{t.qualityMedium}</Text>
                    {audioQuality === '128' && (
                      <CheckSmallIcon size={18} color="#D4AF37" />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.reciterItem,
                      isRtl && styles.rtlRow,
                      audioQuality === '64' && styles.reciterItemActive,
                    ]}
                    onPress={() => setAudioQuality('64')}
                  >
                    <Text style={styles.reciterItemText}>{t.qualityLow}</Text>
                    {audioQuality === '64' && (
                      <CheckSmallIcon size={18} color="#D4AF37" />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {/* Auto-Play Next Surah */}
              <View style={[styles.switchOptionCard, isRtl && styles.rtlRow]}>
                <View
                  style={[
                    styles.switchTextCol,
                    isRtl ? styles.alignRtl : styles.alignLtr,
                  ]}
                >
                  <Text style={styles.switchTitleText}>
                    {t.autoPlayNextLabel}
                  </Text>
                  <Text style={styles.switchSubText}>
                    {t.autoPlayNextDesc}
                  </Text>
                </View>
                <Switch
                  value={autoPlayNext}
                  onValueChange={setAutoPlayNext}
                  trackColor={{ false: '#163E33', true: '#D4AF37' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Quran Script Style */}
              <View style={styles.settingBlockContainer}>
                <Text
                  style={[
                    styles.settingBlockTitle,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.quranScriptLabel}
                </Text>

                <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      quranScript === 'hafs' && styles.choicePillActive,
                    ]}
                    onPress={() => setQuranScript('hafs')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        quranScript === 'hafs' && styles.choicePillTextActive,
                      ]}
                    >
                      {t.quranScriptHafs}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      quranScript === 'warsh' && styles.choicePillActive,
                    ]}
                    onPress={() => setQuranScript('warsh')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        quranScript === 'warsh' && styles.choicePillTextActive,
                      ]}
                    >
                      {t.quranScriptWarsh}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Close Button */}
              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={() => setActiveModal('none')}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>{t.close}</Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={activeModal === 'privacyPolicy'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32 }}>
              <Text
                style={[
                  { fontSize: 20, fontWeight: '800', color: '#F0CE63' },
                  isRtl && { textAlign: 'right' },
                ]}
              >
                {PRIVACY_POLICY[lang].heading}
              </Text>
              <Text
                style={[
                  { fontSize: 12, color: '#6B8E7C', marginTop: 4, marginBottom: 16 },
                  isRtl && { textAlign: 'right' },
                ]}
              >
                {PRIVACY_POLICY[lang].updated}
              </Text>
              {PRIVACY_POLICY[lang].sections.map((sec) => (
                <View key={sec.title} style={{ marginBottom: 14 }}>
                  <Text
                    style={[
                      { fontSize: 14, fontWeight: '700', color: '#EEECE4', marginBottom: 4 },
                      isRtl && { textAlign: 'right' },
                    ]}
                  >
                    {sec.title}
                  </Text>
                  <Text
                    style={[
                      { fontSize: 13, lineHeight: 20, color: '#8A9E96' },
                      isRtl && { textAlign: 'right' },
                    ]}
                  >
                    {sec.body}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 5: تأكيد تسجيل الخروج (Sign Out) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'signOutConfirm'}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.confirmDialogCard}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.confirmIconCircle}>
              <SignOutIcon size={26} color="#F87171" />
            </View>

            <Text style={styles.confirmTitleText}>{t.confirmSignOutTitle}</Text>
            <Text style={styles.confirmMessageText}>
              {t.confirmSignOutDesc}
            </Text>

            <View style={styles.confirmButtonsRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setActiveModal('none')}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmCancelBtnText}>{t.cancel}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmDangerBtn}
                onPress={handleSignOut}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmDangerBtnText}>
                  {t.confirmSignOutBtn}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 6: التلاوات الأخيرة (All Recent Recitations) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'recentRecitations'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {t.recentRecitationsTitle}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              {recentRecitations.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>
                    {lang === 'ar'
                      ? 'لا توجد تلاوات أخيرة بعد'
                      : 'No recent recitations yet'}
                  </Text>
                </View>
              ) : (
                recentRecitations.map((rec) => {
                  const isThisPlaying =
                    playingRecentKey === rec.key && recentPlayerStatus.playing;
                  const display = getRecentRecitationDisplay(rec, lang);
                  return (
                    <TouchableOpacity
                      key={rec.key}
                      style={[
                        styles.favItemRow,
                        isRtl && styles.rtlRow,
                        isThisPlaying && styles.recentProfileRowPlaying,
                      ]}
                      onPress={() => void handleTogglePlayRecent(rec)}
                      activeOpacity={0.85}
                    >
                      <View
                        style={[
                          styles.favPlayBtn,
                          isThisPlaying && styles.favPlayBtnActive,
                        ]}
                      >
                        {isThisPlaying ? (
                          <PauseIcon size={14} color="#0A221C" />
                        ) : (
                          <PlayIcon size={14} color="#0A221C" />
                        )}
                      </View>

                      <View
                        style={[
                          styles.favItemTextCol,
                          isRtl ? styles.alignRtl : styles.alignLtr,
                        ]}
                      >
                        <Text style={styles.favItemTitle} numberOfLines={1}>
                          {display.surahLabel}
                        </Text>
                        <Text style={styles.favItemQari} numberOfLines={1}>
                          {display.qariLabel} • {display.riwayahLabel}
                        </Text>
                      </View>

                      <Text style={styles.recentPlayedAtText}>
                        {formatRelativePlayedAt(rec.playedAt, lang)}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}

              {recentRecitations.length > 0 && (
                <TouchableOpacity
                  style={styles.secondaryActionButton}
                  onPress={() => void handleClearRecentHistory()}
                  activeOpacity={0.8}
                >
                  <Text style={styles.secondaryActionButtonText}>
                    {lang === 'ar' ? 'مسح السجل بالكامل' : 'Clear History'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={() => setActiveModal('none')}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>{t.close}</Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ======================================================== */}
      {/* ============ MODAL 7: إعادة تعيين كلمة المرور (Reset Password) ============ */}
      {/* ======================================================== */}
      <Modal
        visible={activeModal === 'resetPassword'}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal('none')}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActiveModal('none')}
        >
          <TouchableOpacity
            style={styles.modalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {lang === 'ar'
                  ? 'إعادة تعيين كلمة المرور'
                  : 'Reset Password'}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveModal('none')}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {resetStatusMsg && (
                <View
                  style={[
                    styles.notifStatusBanner,
                    resetIsError && styles.notifStatusBannerError,
                  ]}
                >
                  <Text
                    style={[
                      styles.notifStatusBannerText,
                      resetIsError && styles.notifStatusBannerTextError,
                    ]}
                  >
                    {resetStatusMsg}
                  </Text>
                </View>
              )}

              {resetStep === 'request' ? (
                <>
                  <Text
                    style={[
                      styles.modalSubHeader,
                      isRtl ? styles.alignRtlText : styles.alignLtrText,
                    ]}
                  >
                    {lang === 'ar'
                      ? `سنرسل رمز/رابط إعادة تعيين كلمة المرور إلى بريدك المسجل (${resetMaskedEmail}).`
                      : `We will send a password reset token to your verified email (${resetMaskedEmail}).`}
                  </Text>

                  <TouchableOpacity
                    style={[
                      styles.primaryActionButton,
                      isResetLoading && { opacity: 0.6 },
                    ]}
                    disabled={isResetLoading}
                    onPress={() => void handleRequestPasswordResetCode()}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.primaryActionButtonText}>
                      {isResetLoading
                        ? lang === 'ar'
                          ? 'جاري الإرسال...'
                          : 'Sending...'
                        : lang === 'ar'
                          ? 'إرسال رمز إعادة التعيين'
                          : 'Send Reset Email'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionButton}
                    onPress={() => {
                      setResetStatusMsg(null);
                      setResetStep('confirm');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.secondaryActionButtonText}>
                      {lang === 'ar'
                        ? 'لديّ رمز إعادة التعيين بالفعل'
                        : 'I already have a reset token'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text
                    style={[
                      styles.modalSubHeader,
                      isRtl ? styles.alignRtlText : styles.alignLtrText,
                    ]}
                  >
                    {lang === 'ar'
                      ? 'الصق رمز إعادة التعيين (أو الرابط المرسل لبريدك) وأدخل كلمة المرور الجديدة.'
                      : 'Paste the reset token (or reset link) from your email and choose a new password.'}
                  </Text>

                  <View style={styles.inputGroup}>
                    <Text
                      style={[
                        styles.inputLabel,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                    >
                      {lang === 'ar'
                        ? 'رمز أو رابط إعادة التعيين'
                        : 'Reset Token or Link'}
                    </Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                      value={resetTokenInput}
                      onChangeText={setResetTokenInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder={
                        lang === 'ar'
                          ? 'الصق الرمز من البريد الإلكتروني...'
                          : 'Paste reset token from email...'
                      }
                      placeholderTextColor="#6B8E7C"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text
                      style={[
                        styles.inputLabel,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                    >
                      {lang === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
                    </Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                      value={newPasswordInput}
                      onChangeText={setNewPasswordInput}
                      secureTextEntry
                      placeholder="••••••••••••"
                      placeholderTextColor="#6B8E7C"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text
                      style={[
                        styles.inputLabel,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                    >
                      {lang === 'ar'
                        ? 'تأكيد كلمة المرور الجديدة'
                        : 'Confirm New Password'}
                    </Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                      value={confirmPasswordInput}
                      onChangeText={setConfirmPasswordInput}
                      secureTextEntry
                      placeholder="••••••••••••"
                      placeholderTextColor="#6B8E7C"
                    />
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.primaryActionButton,
                      isResetLoading && { opacity: 0.6 },
                    ]}
                    disabled={isResetLoading}
                    onPress={() => void handleSubmitNewPassword()}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.primaryActionButtonText}>
                      {isResetLoading
                        ? lang === 'ar'
                          ? 'جاري التحديث...'
                          : 'Updating...'
                        : lang === 'ar'
                          ? 'تحديث كلمة المرور'
                          : 'Update Password'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionButton}
                    disabled={isResetLoading}
                    onPress={() => void handleRequestPasswordResetCode()}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.secondaryActionButtonText}>
                      {lang === 'ar' ? 'إعادة إرسال الرمز' : 'Resend Reset Email'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <PremiumActivationModal
        visible={isPremiumModalOpen}
        lang={lang}
        userId={user.id}
        currentSubscription={premiumSub}
        downloadedCount={offlineDownloadsCount}
        triggerReason="manage"
        onClose={() => setIsPremiumModalOpen(false)}
        onSubscriptionUpdated={(next) => {
          setPremiumSub(next);
          onToggleProPlan?.();
        }}
        onOpenOfflineDownloads={() => {
          setIsPremiumModalOpen(false);
          onOpenOfflineMode?.();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: '#0A221C',
  },
  container: {
    flex: 1,
    backgroundColor: '#0A221C', // Solid deep emerald green matching screenshot
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 90,
  },
  rtlRow: {
    flexDirection: 'row-reverse',
  },

  /* Top Header Bar */
  topHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    height: 40,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  editButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  editText: {
    fontSize: 14.5,
    color: '#8A9E96',
    fontWeight: '500',
  },

  /* Avatar Section */
  avatarSection: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 28,
  },
  avatarOuterWrap: {
    position: 'relative',
    marginBottom: 14,
  },
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2.5,
    borderColor: '#D4AF37',
    padding: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#D4AF37',
    borderWidth: 2,
    borderColor: '#0A221C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 52,
    backgroundColor: '#F4EFE6',
  },
  userNameText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    marginBottom: 6,
    textAlign: 'center',
  },
  profilePlanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#133A30',
    marginTop: 2,
  },
  profilePlanBadgePro: {
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
  },
  profilePlanBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#9CB2A9',
  },
  profilePlanBadgeTextPro: {
    color: '#F0CE63',
  },
  changePhotoInlineBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  changePhotoInlineText: {
    fontSize: 12.5,
    color: '#D4AF37',
    fontWeight: '600',
  },
  avatarNoticeText: {
    fontSize: 12,
    color: '#FCA5A5',
    marginTop: 6,
    textAlign: 'center',
  },

  /* Recent Recitations Section on Profile */
  recentProfileSection: {
    marginBottom: 24,
  },
  recentProfileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recentHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recentProfileSectionTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  recentHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recentHeaderActionLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  recentClearLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A9E96',
  },
  recentEmptyBox: {
    backgroundColor: '#133A30',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  recentEmptyText: {
    fontSize: 12.5,
    color: '#8A9E96',
    textAlign: 'center',
    lineHeight: 19,
  },
  recentCardsStack: {
    gap: 8,
  },
  recentProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 12,
  },
  recentProfileRowPlaying: {
    borderColor: '#D4AF37',
    backgroundColor: '#17483A',
  },
  recentPlayedAtText: {
    fontSize: 11,
    color: '#6B8E7C',
    fontWeight: '600',
  },
  alignRtl: {
    alignItems: 'flex-end',
  },
  alignLtr: {
    alignItems: 'flex-start',
  },
  alignRtlText: {
    textAlign: 'right',
  },
  alignLtrText: {
    textAlign: 'left',
  },

  /* Section: Account Settings (إعدادات الحساب) */
  settingsSection: {
    marginBottom: 20,
  },
  settingsHeaderRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  settingsHeaderTitle: {
    fontSize: 13.5,
    color: '#6B8E7C',
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  menuItemsList: {
    gap: 2,
  },
  menuOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  menuRowLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuOptionLabel: {
    fontSize: 15.5,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  signOutTextRed: {
    color: '#E06D6D',
  },
  chevronArrowBox: {
    paddingHorizontal: 4,
  },
  menuRightMetaGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuOfflineCountTag: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  chevronFlipped: {
    transform: [{ rotate: '180deg' }],
  },

  /* Modal Sheets Styling */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#133A30',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.22)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 20,
  },
  modalHandleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalTitleText: {
    fontSize: 18.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollContent: {
    paddingBottom: 20,
  },
  modalSubHeader: {
    fontSize: 13,
    color: '#8A9E96',
    marginBottom: 18,
    lineHeight: 19,
  },

  /* Modal Avatar Edit Preview */
  modalAvatarBox: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalAvatarRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: '#D4AF37',
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  modalAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 35,
    backgroundColor: '#F4EFE6',
  },
  modalAvatarHint: {
    fontSize: 12,
    color: '#8A9E96',
  },
  modalAvatarActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  modalAvatarActionLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  modalAvatarResetLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#E06D6D',
  },
  notifStatusBanner: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  notifStatusBannerError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  notifStatusBannerText: {
    fontSize: 12.5,
    color: '#F0CE63',
    fontWeight: '600',
    textAlign: 'center',
  },
  notifStatusBannerTextError: {
    color: '#FCA5A5',
  },
  switchCardStack: {
    backgroundColor: '#0A221C',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    gap: 10,
  },
  switchOptionCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  timePickerLabel: {
    fontSize: 12,
    color: '#8A9E96',
    fontWeight: '500',
  },
  timeStepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeStepBtn: {
    backgroundColor: '#163E32',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  timeStepBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  timeStepValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
    minWidth: 64,
    textAlign: 'center',
  },

  /* Form Inputs */
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D4E2DC',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#0A221C',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.2)',
  },
  textInputDisabled: {
    color: '#6B8E7C',
    backgroundColor: 'rgba(10, 34, 28, 0.6)',
  },

  /* Pill Selectors */
  pillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choicePill: {
    flex: 1,
    backgroundColor: '#0A221C',
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cityPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cityPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  cityErrorText: {
    color: '#F2A0A0',
    fontSize: 12,
    marginTop: 6,
  },
  choicePillActive: {
    backgroundColor: '#1B473A',
    borderColor: '#D4AF37',
  },
  choicePillText: {
    fontSize: 12.5,
    color: '#8A9E96',
    fontWeight: '600',
  },
  choicePillTextActive: {
    color: '#D4AF37',
    fontWeight: '700',
  },

  /* Reciters List & Audio Quality List */
  favReciterCurrentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0A221C',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    gap: 10,
  },
  favReciterCurrentInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  favReciterThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  favReciterTextCol: {
    flex: 1,
  },
  favReciterNameText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  favReciterOriginText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#8A9E96',
    marginTop: 1,
  },
  favReciterTogglePill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favRecitersDropdownList: {
    marginTop: 10,
    gap: 8,
  },
  favReciterOptionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  favReciterOptionThumb: {
    width: 34,
    height: 34,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  recitersList: {
    gap: 8,
  },
  reciterItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A221C',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  reciterItemActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#163E32',
  },
  reciterItemText: {
    fontSize: 13.5,
    color: '#FFFFFF',
    fontWeight: '600',
  },

  /* Switch Option Card */
  switchOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0A221C',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  switchTextCol: {
    flex: 1,
    paddingRight: 10,
  },
  switchTitleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  switchSubText: {
    fontSize: 11.5,
    color: '#8A9E96',
  },

  /* Setting Block */
  settingBlockContainer: {
    marginBottom: 18,
  },
  settingBlockTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#D4E2DC',
    marginBottom: 8,
  },

  /* Favorites List Items */
  favItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A221C',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 10,
    gap: 12,
  },
  favPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favPlayBtnActive: {
    backgroundColor: '#F0CE63',
  },
  favPlayIconChar: {
    fontSize: 12,
    color: '#0A221C',
    fontWeight: 'bold',
    marginLeft: 2,
  },
  favItemTextCol: {
    flex: 1,
  },
  favItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  favItemQari: {
    fontSize: 12,
    color: '#8A9E96',
  },
  removeFavBtn: {
    padding: 6,
  },
  emptyContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    color: '#8A9E96',
  },

  /* Action Buttons */
  primaryActionButton: {
    backgroundColor: '#D4AF37',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  primaryActionButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0A221C',
    letterSpacing: 0.2,
  },
  secondaryActionButton: {
    backgroundColor: '#163E32',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  secondaryActionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D4AF37',
  },

  /* Confirmation Dialog */
  confirmDialogCard: {
    backgroundColor: '#133A30',
    borderRadius: 22,
    marginHorizontal: 28,
    marginBottom: 'auto',
    marginTop: 'auto',
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 20,
  },
  confirmIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  confirmTitleText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmMessageText: {
    fontSize: 13.5,
    color: '#8A9E96',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  confirmButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    backgroundColor: '#163E32',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D4AF37',
  },
  confirmDangerBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDangerBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
