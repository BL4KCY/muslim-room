import React, { useState, useEffect, useMemo } from 'react';
import { useNearbyMajlis } from '../services/useNearbyMajlis';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  FlatList,
  Keyboard,
  Platform,
  Modal,
  Image,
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
  ApiVoteEventSummary,
  FREE_OFFLINE_SURAH_LIMIT,
  FREE_SUBSCRIPTION_STATE,
  MobileOfflineDownload,
  MobileOfflinePlan,
  MobilePremiumSubscription,
  MobileRecentRecitation,
  MobileSearchHistoryItem,
  OfflineDownloadLimitError,
  buildMobileOfflineDownloadKey,
  clearMobileSearchHistory,
  downloadMobileSurahOffline,
  getSavedMobileAvatarUri,
  isMobileUserPremium,
  listPlaylistDetailsMobile,
  listVoteEventsMobile,
  loadMobileBackendDownloadCount,
  loadMobileFavoriteReciterId,
  loadMobileOfflineDownloads,
  loadMobilePremiumSubscription,
  loadMobileRecentRecitations,
  loadMobileSearchHistory,
  loadMobileUserPlan,
  recordMobileRecentRecitation,
  recordMobileSearchHistoryItem,
  removeMobileSearchHistoryItem,
  saveMobileUserPlan,
  subscribeMobileDownloadCountChanges,
  subscribeMobilePremiumChanges,
  trackMobileAction,
} from '../services/api';
import { PremiumActivationModal } from '../components/PremiumActivationModal';
import {
  ALL_QURAN_SURAHS,
  FAMOUS_RECITERS,
  MobileRiwayah,
  ReciterItem,
  SurahItem,
  buildMobileSurahAudioUrl,
  detectMobileTrackRiwayah,
  findReciterById,
  findReciterByMp3Id,
  findSurahByNumber,
  normalizeQuranSearchText,
  reciterSupportsRiwayah,
  resolveMobileReciterMoshaf,
  resolveMobileTrackRef,
} from '../data/quranCatalog';
import {
  MobileLanguage,
  MOBILE_TRANSLATIONS,
} from '../i18n/translations';
import { ProfileScreen } from './ProfileScreen';
import { CommunityScreen } from './CommunityScreen';
import { PlaylistScreen } from './PlaylistScreen';
import { OfflineScreen } from './OfflineScreen';
import {
  SearchIcon,
  CommunityIcon,
  NavHomeIcon,
  NavPlaylistIcon,
  NavCommunityIcon,
  NavProfileIcon,
  ChevronRightIcon,
  ClockIcon,
  FolderIcon,
  ThreeDotsIcon,
  GlobeIcon,
  SignOutIcon,
  PlayIcon,
  PauseIcon,
  CloseIcon,
  ArrowBackIcon,
  MobileReciterPortrait,
  QuranBookIcon,
  DownloadIcon,
  DownloadedCheckIcon,
} from '../components/HomeIcons';

const MUSLIM_AVATAR = require('../../assets/young.png');

type TabKey = 'home' | 'playlist' | 'community' | 'profile';

function formatHomePlayedAgo(playedAtMs: number, lang: MobileLanguage): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - playedAtMs) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'ar' ? `${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'ar' ? `${diffHr} س` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'ar' ? `${diffDay} ي` : `${diffDay}d ago`;
}

interface HomeScreenProps {
  lang: MobileLanguage;
  onToggleLang: () => void;
  user: MobileUser;
  onUpdateUser?: (patch: Partial<MobileUser>) => void;
  onLogout: () => void;
}

interface ActiveHomeAudioTrack {
  key: string;
  surahNumber: number;
  surahNameAr: string;
  surahNameEn: string;
  reciterNameAr: string;
  reciterNameEn: string;
  riwayah: MobileRiwayah;
  audioUrl: string;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lang,
  onToggleLang,
  user,
  onUpdateUser,
  onLogout,
}) => {
  const t = MOBILE_TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState<MobileSearchHistoryItem[]>(
    []
  );
  const [favoriteReciterId, setFavoriteReciterId] = useState<string>(
    FAMOUS_RECITERS[0].id
  );
  const [openSettingsOnProfileMount, setOpenSettingsOnProfileMount] =
    useState(false);

  // Case A: Selected Surah -> Favorite Reciter Popup
  const [selectedPopupSurah, setSelectedPopupSurah] =
    useState<SurahItem | null>(null);
  const [popupRiwayah, setPopupRiwayah] = useState<MobileRiwayah>('hafs');

  // Case B: Selected Reciter -> Full Reciter Page (same structure as Web)
  const [activePageReciter, setActivePageReciter] =
    useState<ReciterItem | null>(null);
  const [reciterPageRiwayah, setReciterPageRiwayah] =
    useState<MobileRiwayah>('hafs');
  const [reciterPageSurahQuery, setReciterPageSurahQuery] = useState('');

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [selectedCommunityEventId, setSelectedCommunityEventId] = useState<
    number | null
  >(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [homePlaylists, setHomePlaylists] = useState<ApiPlaylistDetail[]>([]);
  const [homeVoteEvents, setHomeVoteEvents] = useState<ApiVoteEventSummary[]>(
    []
  );
  const [recentRecitations, setRecentRecitations] = useState<
    MobileRecentRecitation[]
  >([]);
  const [playingRecentKey, setPlayingRecentKey] = useState<string | null>(null);
  const [activeAudioTrack, setActiveAudioTrack] =
    useState<ActiveHomeAudioTrack | null>(null);
  const homePlayer = useAudioPlayer(null);
  const homePlayerStatus = useAudioPlayerStatus(homePlayer);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);

  // Offline Mode state (accessible manually via Profile -> Offline Downloads)
  const [isProfileOfflineOpen, setIsProfileOfflineOpen] =
    useState<boolean>(false);
  const [offlineDownloads, setOfflineDownloads] = useState<
    MobileOfflineDownload[]
  >([]);
  const [backendDownloadCount, setBackendDownloadCount] = useState<number>(
    user.downloadCount ?? 0
  );
  const [userPlan, setUserPlan] = useState<MobileOfflinePlan>(
    user.isPro ? 'pro' : 'free'
  );
  const [premiumSub, setPremiumSub] = useState<MobilePremiumSubscription>(
    FREE_SUBSCRIPTION_STATE
  );
  const [downloadingSurahKey, setDownloadingSurahKey] = useState<string | null>(
    null
  );
  const [homeToast, setHomeToast] = useState<string | null>(null);
  const [isHomeUpgradeOpen, setIsHomeUpgradeOpen] = useState<boolean>(false);

  const isProUser =
    premiumSub.status === 'active' ||
    userPlan === 'pro' ||
    Boolean(user.isPro);

  const downloadedMapByKey = useMemo(() => {
    const map = new Map<string, MobileOfflineDownload>();
    for (const item of offlineDownloads) {
      map.set(item.key, item);
    }
    return map;
  }, [offlineDownloads]);

  const showHomeToast = (msg: string) => {
    setHomeToast(msg);
    setTimeout(() => {
      setHomeToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const favoriteReciter = useMemo(
    () => findReciterById(favoriteReciterId) || FAMOUS_RECITERS[0],
    [favoriteReciterId]
  );

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Ignore audio mode error on unsupported runtime
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    getSavedMobileAvatarUri(user.id).then((saved) => {
      if (!cancelled) setAvatarUri(saved);
    });
    loadMobileFavoriteReciterId(user.id).then((savedRecId) => {
      if (!cancelled) setFavoriteReciterId(savedRecId);
    });
    loadMobileSearchHistory(user.id).then((hist) => {
      if (!cancelled) setSearchHistory(hist);
    });
    loadMobileUserPlan(user.id, user.isPro).then((plan) => {
      if (!cancelled) setUserPlan(plan);
    });
    loadMobilePremiumSubscription(user.id, user.isPro).then((sub) => {
      if (!cancelled) {
        setPremiumSub(sub);
        setUserPlan(sub.status === 'active' ? 'pro' : 'free');
      }
    });
    loadMobileOfflineDownloads(user.id).then((items) => {
      if (!cancelled) setOfflineDownloads(items);
    });
    loadMobileBackendDownloadCount(user.id, user.downloadCount).then((cnt) => {
      if (!cancelled) setBackendDownloadCount(cnt);
    });
    const unsubPremium = subscribeMobilePremiumChanges((changedId, sub) => {
      if (!cancelled && changedId === user.id) {
        setPremiumSub(sub);
        setUserPlan(sub.status === 'active' ? 'pro' : 'free');
      }
    });
    const unsubDlCount = subscribeMobileDownloadCountChanges(
      (changedId, cnt) => {
        if (!cancelled && changedId === user.id) {
          setBackendDownloadCount(cnt);
        }
      }
    );
    return () => {
      cancelled = true;
      unsubPremium();
      unsubDlCount();
    };
  }, [user.id, user.isPro, user.downloadCount]);

  useEffect(() => {
    if (activeTab !== 'home') {
      try {
        homePlayer.pause();
      } catch {
        // Ignore pause error
      }
      setPlayingRecentKey(null);
      setActiveAudioTrack(null);
      return;
    }
    let cancelled = false;
    loadMobileFavoriteReciterId(user.id).then((savedRecId) => {
      if (!cancelled) setFavoriteReciterId(savedRecId);
    });
    loadMobileRecentRecitations(user.id).then((items) => {
      if (!cancelled) setRecentRecitations(items);
    });
    loadMobileOfflineDownloads(user.id).then((items) => {
      if (!cancelled) setOfflineDownloads(items);
    });
    listPlaylistDetailsMobile()
      .then((items) => {
        if (!cancelled) setHomePlaylists(items.slice(0, 3));
      })
      .catch(() => {
        // Keep previous preview items on transient network error
      });
    listVoteEventsMobile()
      .then((events) => {
        if (!cancelled) setHomeVoteEvents(events.slice(0, 3));
      })
      .catch(() => {
        // Keep previous preview items on transient network error
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, homePlayer, user.id]);

  useEffect(() => {
    if (homePlayerStatus.didJustFinish) {
      setPlayingRecentKey(null);
    }
  }, [homePlayerStatus.didJustFinish]);

  // Live search filtering: two cases — Reciters and Surahs
  const normalizedSearch = useMemo(
    () => normalizeQuranSearchText(searchQuery),
    [searchQuery]
  );

  const matchedReciters = useMemo(() => {
    if (!normalizedSearch) return [];
    return FAMOUS_RECITERS.filter((rec) => {
      const en = normalizeQuranSearchText(rec.nameEn);
      const ar = normalizeQuranSearchText(rec.nameAr);
      return en.includes(normalizedSearch) || ar.includes(normalizedSearch);
    });
  }, [normalizedSearch]);

  const matchedSurahs = useMemo(() => {
    if (!normalizedSearch) return [];
    const strippedQuery = normalizedSearch
      .replace(/^(surah|surat|سوره)\s+/i, '')
      .trim();
    if (!strippedQuery) return ALL_QURAN_SURAHS.slice(0, 12);

    return ALL_QURAN_SURAHS.filter((surah) => {
      if (String(surah.number) === strippedQuery) return true;
      const en = normalizeQuranSearchText(surah.nameEn);
      const enNoAl = en.replace(/^al\s+/, '');
      const ar = normalizeQuranSearchText(surah.nameAr);
      const arNoAl = ar.replace(/^ال/, '');
      const qNoAl = strippedQuery.replace(/^(al\s+|ال)/, '');
      return (
        en.includes(strippedQuery) ||
        enNoAl.includes(strippedQuery) ||
        ar.includes(strippedQuery) ||
        (qNoAl.length >= 2 &&
          (enNoAl.includes(qNoAl) || arNoAl.includes(qNoAl)))
      );
    }).slice(0, 15);
  }, [normalizedSearch]);

  // Filtered Surahs inside the Reciter Page
  const reciterPageFilteredSurahs = useMemo(() => {
    const q = normalizeQuranSearchText(reciterPageSurahQuery)
      .replace(/^(surah|surat|سوره)\s+/i, '')
      .trim();
    if (!q) return ALL_QURAN_SURAHS;
    return ALL_QURAN_SURAHS.filter((surah) => {
      if (String(surah.number) === q) return true;
      const en = normalizeQuranSearchText(surah.nameEn);
      const ar = normalizeQuranSearchText(surah.nameAr);
      return en.includes(q) || ar.includes(q);
    });
  }, [reciterPageSurahQuery]);

  const audioProgressPercent = useMemo(() => {
    const dur = homePlayerStatus.duration;
    const cur = homePlayerStatus.currentTime;
    if (!dur || dur <= 0) return 0;
    return Math.min(100, Math.max(0, (cur / dur) * 100));
  }, [homePlayerStatus.currentTime, homePlayerStatus.duration]);

  const handleOpenPlaylist = (playlistId: number) => {
    setSelectedPlaylistId(String(playlistId));
    setActiveTab('playlist');
  };

  const handleUpgradeToPro = async () => {
    setUserPlan('pro');
    await saveMobileUserPlan(user.id, 'pro');
  };

  const handleToggleProPlanFromProfile = async () => {
    const sub = await loadMobilePremiumSubscription(user.id, user.isPro);
    setPremiumSub(sub);
    setUserPlan(sub.status === 'active' ? 'pro' : 'free');
  };

  const handleQuickDownloadCatalogSurah = async (
    reciter: ReciterItem,
    surah: SurahItem,
    riwayah: MobileRiwayah
  ) => {
    if (!reciterSupportsRiwayah(reciter, riwayah)) return;
    const target = resolveMobileReciterMoshaf(reciter, riwayah);
    const dlKey = buildMobileOfflineDownloadKey(
      reciter.id,
      target.riwayah,
      surah.number
    );

    if (downloadedMapByKey.has(dlKey)) {
      showHomeToast(
        lang === 'ar'
          ? 'هذه السورة محمّلة مسبقاً — تجدها في حسابي ← التحميلات'
          : 'Already downloaded — find it in Profile → Offline Downloads'
      );
      return;
    }

    if (downloadingSurahKey) return;

    const verifiedPremium =
      isProUser || (await isMobileUserPremium(user.id, user.isPro));
    const effectiveUsedCount = Math.max(
      offlineDownloads.length,
      backendDownloadCount
    );
    if (!verifiedPremium && effectiveUsedCount >= FREE_OFFLINE_SURAH_LIMIT) {
      setIsHomeUpgradeOpen(true);
      return;
    }

    const remoteUrl = buildMobileSurahAudioUrl(
      reciter,
      target.riwayah,
      surah.number
    );
    if (!remoteUrl) return;

    setDownloadingSurahKey(dlKey);
    try {
      const result = await downloadMobileSurahOffline({
        userId: user.id,
        isPro: isProUser,
        surahNumber: surah.number,
        surahNameEn: surah.nameEn,
        surahNameAr: surah.nameAr,
        reciterCatalogId: reciter.id,
        reciterMp3Id: target.reciterId,
        moshafId: target.moshafId,
        reciterNameEn: reciter.nameEn,
        reciterNameAr: reciter.nameAr,
        riwayah: target.riwayah,
        remoteAudioUrl: remoteUrl,
      });
      setOfflineDownloads(result.allDownloads);
      showHomeToast(
        lang === 'ar'
          ? `تم تحميل سورة ${surah.nameAr} للاستماع بدون إنترنت`
          : `Downloaded Surah ${surah.nameEn} for offline listening`
      );
    } catch (err) {
      if (err instanceof OfflineDownloadLimitError) {
        setIsHomeUpgradeOpen(true);
      } else {
        showHomeToast(
          lang === 'ar'
            ? 'تعذر تحميل السورة — تحقق من الاتصال بالإنترنت'
            : 'Download failed — please check your internet connection'
        );
      }
    } finally {
      setDownloadingSurahKey(null);
    }
  };

  const handlePlayCatalogSurah = async (
    reciter: ReciterItem,
    surah: SurahItem,
    riwayah: MobileRiwayah
  ) => {
    if (!reciterSupportsRiwayah(reciter, riwayah)) return;
    const remoteAudioUrl = buildMobileSurahAudioUrl(
      reciter,
      riwayah,
      surah.number
    );
    if (!remoteAudioUrl) return;

    const target = resolveMobileReciterMoshaf(reciter, riwayah);
    const offlineKey = buildMobileOfflineDownloadKey(
      reciter.id,
      target.riwayah,
      surah.number
    );
    const offlineEntry = downloadedMapByKey.get(offlineKey);
    const audioUrl = offlineEntry ? offlineEntry.localUri : remoteAudioUrl;
    const trackKey = `${target.reciterId}-${target.moshafId}-${surah.number}`;

    if (playingRecentKey === trackKey) {
      try {
        if (homePlayerStatus.playing) {
          homePlayer.pause();
          trackMobileAction('playback.pause');
        } else {
          homePlayer.play();
          trackMobileAction('playback.resume');
        }
      } catch {
        // Ignore player error
      }
      return;
    }

    setPlayingRecentKey(trackKey);
    setActiveAudioTrack({
      key: trackKey,
      surahNumber: surah.number,
      surahNameAr: surah.nameAr,
      surahNameEn: surah.nameEn,
      reciterNameAr: reciter.nameAr,
      reciterNameEn: reciter.nameEn,
      riwayah: target.riwayah,
      audioUrl,
    });

    try {
      homePlayer.replace({
        uri: audioUrl,
        name: `Surah ${surah.nameEn}`,
      });
      homePlayer.play();
      const updated = await recordMobileRecentRecitation(user.id, {
        surahNumber: surah.number,
        reciterId: target.reciterId,
        moshafId: target.moshafId,
        title: surah.nameEn,
        reciterName: reciter.nameEn,
        audioUrl,
      });
      setRecentRecitations(updated);
    } catch {
      setPlayingRecentKey(null);
    }
  };

  const handleToggleActiveMiniPlayer = () => {
    if (!activeAudioTrack) return;
    try {
      if (homePlayerStatus.playing) {
        homePlayer.pause();
        trackMobileAction('playback.pause');
      } else {
        homePlayer.play();
        trackMobileAction('playback.resume');
      }
    } catch {
      // Ignore transient player error
    }
  };

  const handleSelectSearchSurah = async (surah: SurahItem) => {
    Keyboard.dismiss();
    setIsSearchFocused(false);
    setSearchQuery('');
    setPopupRiwayah(favoriteReciter.defaultRiwayah);
    setSelectedPopupSurah(surah);
    const updatedHistory = await recordMobileSearchHistoryItem(user.id, {
      kind: 'surah',
      surahNumber: surah.number,
    });
    setSearchHistory(updatedHistory);
  };

  const handleSelectSearchReciter = async (reciter: ReciterItem) => {
    Keyboard.dismiss();
    setIsSearchFocused(false);
    setSearchQuery('');
    setSelectedPopupSurah(null);
    setReciterPageSurahQuery('');
    setReciterPageRiwayah(reciter.defaultRiwayah);
    setActivePageReciter(reciter);
    const updatedHistory = await recordMobileSearchHistoryItem(user.id, {
      kind: 'reciter',
      reciterId: reciter.id,
    });
    setSearchHistory(updatedHistory);
  };

  const handleRemoveHistoryItem = async (key: string) => {
    const updated = await removeMobileSearchHistoryItem(user.id, key);
    setSearchHistory(updated);
  };

  const handleClearAllSearchHistory = async () => {
    await clearMobileSearchHistory(user.id);
    setSearchHistory([]);
  };

  const handleTogglePlayRecentHome = async (item: MobileRecentRecitation) => {
    if (playingRecentKey === item.key) {
      try {
        if (homePlayerStatus.playing) {
          homePlayer.pause();
          trackMobileAction('playback.pause');
        } else {
          homePlayer.play();
          trackMobileAction('playback.resume');
        }
      } catch {
        // Ignore player error
      }
      return;
    }

    const surah = findSurahByNumber(item.surahNumber);
    const reciter = findReciterByMp3Id(item.reciterId);
    const riwayah = detectMobileTrackRiwayah(item.reciterId, item.moshafId);

    setPlayingRecentKey(item.key);
    setActiveAudioTrack({
      key: item.key,
      surahNumber: item.surahNumber,
      surahNameAr: surah ? surah.nameAr : item.title,
      surahNameEn: surah ? surah.nameEn : item.title,
      reciterNameAr: reciter ? reciter.nameAr : item.reciterName,
      reciterNameEn: reciter ? reciter.nameEn : item.reciterName,
      riwayah,
      audioUrl: item.audioUrl,
    });

    try {
      homePlayer.replace({ uri: item.audioUrl, name: item.title });
      homePlayer.play();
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

  const isRtl = t.isRtl;
  const { nearby: nearbyMajlis, dismiss: dismissNearbyMajlis } =
    useNearbyMajlis(true);

  return (
    <View style={styles.screen}>
      {nearbyMajlis && activeTab !== 'community' && (
        <View style={styles.nearbyMajlisBanner}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={0.85}
            onPress={() => {
              setSelectedCommunityEventId(nearbyMajlis.eventId);
              setActiveTab('community');
              dismissNearbyMajlis();
            }}
          >
            <Text style={styles.nearbyMajlisTitle}>
              {lang === 'ar' ? 'أنت قرب مجلس' : 'You are near a Majlis'}
            </Text>
            <Text style={styles.nearbyMajlisName} numberOfLines={1}>
              {nearbyMajlis.title} ·{' '}
              {lang === 'ar' ? 'اضغط للانضمام' : 'Tap to open'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={dismissNearbyMajlis} hitSlop={10}>
            <Text style={styles.nearbyMajlisClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
      {homeToast && (
        <View style={styles.homeFloatingToast}>
          <Text style={styles.homeFloatingToastText}>{homeToast}</Text>
        </View>
      )}

      {activeTab === 'profile' ? (
        isProfileOfflineOpen ? (
          <OfflineScreen
            lang={lang}
            user={user}
            userPlan={userPlan}
            onUpgradeToPro={() => void handleUpgradeToPro()}
            onBack={() => setIsProfileOfflineOpen(false)}
            onDownloadsChanged={setOfflineDownloads}
          />
        ) : (
          <ProfileScreen
            lang={lang}
            onToggleLang={onToggleLang}
            user={user}
            onLogout={onLogout}
            onBackToHome={() => setActiveTab('home')}
            onOpenPlaylist={handleOpenPlaylist}
            onOpenOfflineMode={() => setIsProfileOfflineOpen(true)}
            offlineDownloadsCount={
              isProUser
                ? offlineDownloads.length
                : Math.max(offlineDownloads.length, backendDownloadCount)
            }
            userPlan={userPlan}
            onToggleProPlan={() => void handleToggleProPlanFromProfile()}
            avatarUri={avatarUri}
            onAvatarChange={setAvatarUri}
            onDisplayNameChange={(newName) =>
              onUpdateUser?.({ displayName: newName })
            }
            favoriteReciterId={favoriteReciterId}
            onFavoriteReciterChange={setFavoriteReciterId}
            initialOpenGeneralSettings={openSettingsOnProfileMount}
            onConsumedInitialSettings={() => setOpenSettingsOnProfileMount(false)}
          />
        )
      ) : activeTab === 'community' ? (
        <CommunityScreen
          lang={lang}
          onToggleLang={onToggleLang}
          user={user}
          onBackToHome={() => setActiveTab('home')}
          initialSelectedEventId={selectedCommunityEventId}
          onConsumedInitialEvent={() => setSelectedCommunityEventId(null)}
        />
      ) : activeTab === 'playlist' ? (
        <PlaylistScreen
          lang={lang}
          onToggleLang={onToggleLang}
          user={user}
          onBackToHome={() => setActiveTab('home')}
          initialSelectedPlaylistId={selectedPlaylistId}
          isPremiumUser={isProUser}
          offlineDownloads={offlineDownloads}
          backendDownloadCount={backendDownloadCount}
          onDownloadsChanged={setOfflineDownloads}
          onRequestPremiumActivation={() => setIsHomeUpgradeOpen(true)}
        />
      ) : activePageReciter ? (
        /* ================= FULL RECITER PAGE (Mirrors Web Reciter View) ================= */
        <View style={styles.reciterPageContainer}>
          {/* Top Navigation Bar: Back to Home */}
          <View style={[styles.reciterPageTopBar, isRtl && styles.rtlRow]}>
            <TouchableOpacity
              style={[styles.reciterBackBtn, isRtl && styles.rtlRow]}
              onPress={() => setActivePageReciter(null)}
              activeOpacity={0.8}
            >
              <View style={isRtl ? styles.rtlArrow : undefined}>
                <ArrowBackIcon size={18} color="#D4AF37" />
              </View>
              <Text style={styles.reciterBackBtnText}>
                {lang === 'ar' ? 'الرئيسية' : 'Back'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Header Card: Corner Reciter Portrait + Big Name + Origin Under It */}
          <View style={[styles.reciterHeroHeader, isRtl && styles.rtlRow]}>
            <View style={styles.reciterHeroPortraitBox}>
              <MobileReciterPortrait
                imageUrl={activePageReciter.imageUrl}
                portraitStyle={activePageReciter.portraitStyle}
                size={76}
              />
            </View>
            <View
              style={[
                styles.reciterHeroTextCol,
                isRtl ? styles.alignRtl : styles.alignLtr,
              ]}
            >
              <Text style={styles.reciterHeroName} numberOfLines={2}>
                {lang === 'ar'
                  ? activePageReciter.nameAr
                  : activePageReciter.nameEn}
              </Text>
              <Text style={styles.reciterHeroOrigin} numberOfLines={1}>
                {lang === 'ar'
                  ? activePageReciter.originAr
                  : activePageReciter.originEn}
              </Text>
            </View>
          </View>

          {/* Riwayah Navigation Bar (Warsh / Hafs) + Quick Surah Filter */}
          <View style={[styles.reciterControlsBar, isRtl && styles.rtlRow]}>
            <View style={[styles.riwayahSegmentedNav, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={[
                  styles.riwayahTabBtn,
                  reciterPageRiwayah === 'warsh' && styles.riwayahTabBtnActive,
                ]}
                onPress={() => setReciterPageRiwayah('warsh')}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.riwayahTabBtnText,
                    reciterPageRiwayah === 'warsh' &&
                      styles.riwayahTabBtnTextActive,
                    !reciterSupportsRiwayah(activePageReciter, 'warsh') &&
                      reciterPageRiwayah !== 'warsh' &&
                      styles.riwayahTabBtnTextMuted,
                  ]}
                >
                  {lang === 'ar' ? 'ورش' : 'Warsh'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.riwayahTabBtn,
                  reciterPageRiwayah === 'hafs' && styles.riwayahTabBtnActive,
                ]}
                onPress={() => setReciterPageRiwayah('hafs')}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.riwayahTabBtnText,
                    reciterPageRiwayah === 'hafs' &&
                      styles.riwayahTabBtnTextActive,
                    !reciterSupportsRiwayah(activePageReciter, 'hafs') &&
                      reciterPageRiwayah !== 'hafs' &&
                      styles.riwayahTabBtnTextMuted,
                  ]}
                >
                  {lang === 'ar' ? 'حفص' : 'Hafs'}
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.reciterSurahFilterBox,
                isRtl && styles.searchBarRtl,
              ]}
            >
              <TextInput
                style={[
                  styles.reciterSurahFilterInput,
                  isRtl && styles.rtlInput,
                ]}
                maxLength={60}
                value={reciterPageSurahQuery}
                onChangeText={(txt) =>
                  setReciterPageSurahQuery(
                    txt.replace(/[\u0000-\u001F\u007F]/g, '')
                  )
                }
                placeholder={
                  lang === 'ar' ? 'ابحث عن سورة...' : 'Filter Surahs...'
                }
                placeholderTextColor="#6B8E7C"
              />
              {reciterPageSurahQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setReciterPageSurahQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <CloseIcon size={14} color="#8A9E96" />
                </TouchableOpacity>
              ) : (
                <SearchIcon size={14} color="#6B8E7C" />
              )}
            </View>
          </View>

          {/* Surahs List or Unavailable Riwayah Notice */}
          {!reciterSupportsRiwayah(activePageReciter, reciterPageRiwayah) ? (
            <View style={styles.unavailableRiwayahBox}>
              <Text style={styles.unavailableRiwayahText}>
                {lang === 'ar'
                  ? `تلاوات القارئ ${activePageReciter.nameAr} متوفرة برواية ${
                      activePageReciter.defaultRiwayah === 'warsh'
                        ? 'ورش عن نافع'
                        : 'حفص عن عاصم'
                    } فقط.`
                  : `${activePageReciter.nameEn}'s recordings are available in ${
                      activePageReciter.defaultRiwayah === 'warsh'
                        ? "Warsh 'an Nafi'"
                        : "Hafs 'an 'Asim"
                    } only.`}
              </Text>
              <TouchableOpacity
                style={styles.switchSupportedRiwayahBtn}
                onPress={() =>
                  setReciterPageRiwayah(activePageReciter.defaultRiwayah)
                }
                activeOpacity={0.85}
              >
                <Text style={styles.switchSupportedRiwayahBtnText}>
                  {lang === 'ar'
                    ? `التبديل إلى رواية ${
                        activePageReciter.defaultRiwayah === 'warsh'
                          ? 'ورش'
                          : 'حفص'
                      }`
                    : `Switch to ${
                        activePageReciter.defaultRiwayah === 'warsh'
                          ? 'Warsh'
                          : 'Hafs'
                      }`}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={reciterPageFilteredSurahs}
              keyExtractor={(item) => `${reciterPageRiwayah}-${item.number}`}
              contentContainerStyle={styles.reciterSurahsListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: surah }) => {
                const target = resolveMobileReciterMoshaf(
                  activePageReciter,
                  reciterPageRiwayah
                );
                const rowKey = `${target.reciterId}-${target.moshafId}-${surah.number}`;
                const isThisPlaying =
                  playingRecentKey === rowKey && homePlayerStatus.playing;
                const dlKey = buildMobileOfflineDownloadKey(
                  activePageReciter.id,
                  target.riwayah,
                  surah.number
                );
                const isDownloaded = downloadedMapByKey.has(dlKey);
                const isThisDownloading = downloadingSurahKey === dlKey;

                return (
                  <TouchableOpacity
                    style={[
                      styles.reciterSurahRow,
                      isRtl && styles.rtlRow,
                      isThisPlaying && styles.reciterSurahRowPlaying,
                    ]}
                    onPress={() =>
                      void handlePlayCatalogSurah(
                        activePageReciter,
                        surah,
                        reciterPageRiwayah
                      )
                    }
                    activeOpacity={0.82}
                  >
                    <View
                      style={[
                        styles.reciterSurahRowLeft,
                        isRtl && styles.rtlRow,
                      ]}
                    >
                      <View style={styles.surahNumberSquare}>
                        <Text style={styles.surahNumberSquareText}>
                          {surah.number}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.reciterSurahRowTextCol,
                          isRtl ? styles.alignRtl : styles.alignLtr,
                        ]}
                      >
                        <Text
                          style={styles.reciterSurahTitleText}
                          numberOfLines={1}
                        >
                          {lang === 'ar'
                            ? `سورة ${surah.nameAr}`
                            : `Surah ${surah.nameEn}`}
                        </Text>
                        <Text
                          style={styles.reciterSurahMetaText}
                          numberOfLines={1}
                        >
                          {surah.ayahsCount}{' '}
                          {lang === 'ar' ? 'آية' : 'Ayahs'} •{' '}
                          {reciterPageRiwayah === 'warsh'
                            ? lang === 'ar'
                              ? 'رواية ورش عن نافع'
                              : "Warsh 'an Nafi'"
                            : lang === 'ar'
                              ? 'رواية حفص عن عاصم'
                              : "Hafs 'an 'Asim"}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.reciterSurahRowRight,
                        isRtl && styles.rtlRow,
                      ]}
                    >
                      {lang !== 'ar' && (
                        <Text style={styles.surahArabicCalligraphy}>
                          {surah.nameAr}
                        </Text>
                      )}
                      <TouchableOpacity
                        style={[
                          styles.surahOfflineDownloadBtn,
                          isDownloaded && styles.surahOfflineDownloadBtnSaved,
                        ]}
                        onPress={() =>
                          void handleQuickDownloadCatalogSurah(
                            activePageReciter,
                            surah,
                            reciterPageRiwayah
                          )
                        }
                        disabled={isThisDownloading}
                        activeOpacity={0.8}
                      >
                        {isThisDownloading ? (
                          <ActivityIndicator size="small" color="#F0CE63" />
                        ) : isDownloaded ? (
                          <DownloadedCheckIcon size={16} color="#2DD4BF" />
                        ) : (
                          <DownloadIcon size={15} color="#D4AF37" />
                        )}
                      </TouchableOpacity>
                      <View
                        style={[
                          styles.surahPlayCircle,
                          isThisPlaying && styles.surahPlayCircleActive,
                        ]}
                      >
                        {isThisPlaying ? (
                          <PauseIcon size={14} color="#061713" />
                        ) : (
                          <PlayIcon size={14} color="#F0CE63" />
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}

          {/* Active Audio Mini-Player Footer on Reciter Page */}
          {activeAudioTrack && (
            <View style={[styles.miniPlayerFooter, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={styles.miniPlayerPlayBtn}
                onPress={handleToggleActiveMiniPlayer}
                activeOpacity={0.85}
              >
                {homePlayerStatus.playing ? (
                  <PauseIcon size={15} color="#061713" />
                ) : (
                  <PlayIcon size={15} color="#061713" />
                )}
              </TouchableOpacity>

              <View style={styles.miniPlayerInfoCol}>
                <View
                  style={[styles.miniPlayerTopRow, isRtl && styles.rtlRow]}
                >
                  <Text style={styles.miniPlayerTitleText} numberOfLines={1}>
                    {lang === 'ar'
                      ? `سورة ${activeAudioTrack.surahNameAr} — ${activeAudioTrack.reciterNameAr}`
                      : `Surah ${activeAudioTrack.surahNameEn} — ${activeAudioTrack.reciterNameEn}`}
                  </Text>
                  <Text style={styles.miniPlayerRiwayahBadge}>
                    {activeAudioTrack.riwayah === 'warsh'
                      ? lang === 'ar'
                        ? 'ورش'
                        : 'WARSH'
                      : lang === 'ar'
                        ? 'حفص'
                        : 'HAFS'}
                  </Text>
                </View>
                <View style={styles.miniPlayerProgressTrack}>
                  <View
                    style={[
                      styles.miniPlayerProgressFill,
                      { width: `${Math.max(audioProgressPercent, 4)}%` },
                    ]}
                  />
                </View>
              </View>
            </View>
          )}
        </View>
      ) : isSearchFocused || searchQuery.trim().length > 0 ? (
        /* ================= FULL-PAGE SEARCH & SEARCH HISTORY VIEW ================= */
        <View style={styles.fullPageSearchContainer}>
          <View style={[styles.fullPageSearchHeader, isRtl && styles.rtlRow]}>
            <TouchableOpacity
              style={styles.fullPageSearchBackBtn}
              onPress={() => {
                setSearchQuery('');
                setIsSearchFocused(false);
                Keyboard.dismiss();
              }}
              activeOpacity={0.75}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <View style={isRtl ? styles.rtlArrow : undefined}>
                <ArrowBackIcon size={20} color="#E6ECE9" />
              </View>
            </TouchableOpacity>

            <View
              style={[
                styles.searchBarWrapper,
                styles.searchBarWrapperFullPage,
                styles.searchBarWrapperFocused,
                isRtl && styles.searchBarRtl,
              ]}
            >
              <TextInput
                autoFocus
                style={[
                  styles.searchInput,
                  isRtl && styles.rtlInput,
                  { fontFamily: FONTS.tajawal },
                ]}
                maxLength={100}
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onChangeText={(txt) => {
                  setSearchQuery(txt.replace(/[\u0000-\u001F\u007F]/g, ''));
                  setIsSearchFocused(true);
                }}
                placeholder={
                  lang === 'ar'
                    ? 'ابحث عن سورة أو قارئ...'
                    : 'Search Surahs or Reciters...'
                }
                placeholderTextColor="#6B8E7C"
                returnKeyType="search"
              />
              <TouchableOpacity
                style={styles.searchIconBox}
                onPress={() => {
                  if (searchQuery.length > 0) {
                    setSearchQuery('');
                  } else {
                    setIsSearchFocused(false);
                    Keyboard.dismiss();
                  }
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <CloseIcon size={18} color="#8A9E96" />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.fullPageSearchScroll}
            contentContainerStyle={styles.fullPageSearchContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {normalizedSearch.length === 0 ? (
              /* 1) Empty Query -> Full-Page Search History Space */
              <View style={styles.searchHistoryBox}>
                <View
                  style={[
                    styles.searchPanelHeaderRow,
                    isRtl && styles.rtlRow,
                  ]}
                >
                  <View
                    style={[
                      styles.searchPanelHeaderLeft,
                      isRtl && styles.rtlRow,
                    ]}
                  >
                    <ClockIcon size={15} color="#D4AF37" />
                    <Text style={styles.searchPanelHeaderTitle}>
                      {lang === 'ar' ? 'سجل البحث' : 'Search History'}
                    </Text>
                  </View>

                  {searchHistory.length > 0 && (
                    <TouchableOpacity
                      onPress={() => void handleClearAllSearchHistory()}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.searchHistoryClearText}>
                        {lang === 'ar' ? 'مسح الكل' : 'Clear'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {searchHistory.length === 0 ? (
                  <View style={styles.searchHistoryEmptySpace}>
                    <ClockIcon size={28} color="#6B8E7C" />
                    <Text style={styles.searchHistoryEmptyHint}>
                      {lang === 'ar'
                        ? 'لا يوجد سجل بحث بعد — ابحث عن سورة أو قارئ'
                        : 'No search history yet — search for a Surah or Reciter'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.searchResultsList}>
                    {searchHistory.map((hist) => {
                      if (hist.kind === 'reciter' && hist.reciterId) {
                        const rec = findReciterById(hist.reciterId);
                        if (!rec) return null;
                        return (
                          <View
                            key={hist.key}
                            style={[
                              styles.searchResultRow,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <TouchableOpacity
                              style={[
                                styles.searchResultMainTap,
                                isRtl && styles.rtlRow,
                              ]}
                              onPress={() =>
                                void handleSelectSearchReciter(rec)
                              }
                              activeOpacity={0.78}
                            >
                              <View style={styles.searchResultAvatarThumb}>
                                <MobileReciterPortrait
                                  imageUrl={rec.imageUrl}
                                  portraitStyle={rec.portraitStyle}
                                  size={38}
                                />
                              </View>
                              <View
                                style={[
                                  styles.searchResultTextCol,
                                  isRtl ? styles.alignRtl : styles.alignLtr,
                                ]}
                              >
                                <Text
                                  style={styles.searchResultPrimaryText}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar' ? rec.nameAr : rec.nameEn}
                                </Text>
                                <Text
                                  style={styles.searchResultSecondaryText}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar'
                                    ? `قارئ • ${rec.originAr}`
                                    : `Reciter • ${rec.originEn}`}
                                </Text>
                              </View>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.historyRemoveItemBtn}
                              onPress={() =>
                                void handleRemoveHistoryItem(hist.key)
                              }
                              hitSlop={{
                                top: 8,
                                bottom: 8,
                                left: 8,
                                right: 8,
                              }}
                            >
                              <CloseIcon size={15} color="#6B8E7C" />
                            </TouchableOpacity>
                          </View>
                        );
                      }

                      if (hist.kind === 'surah' && hist.surahNumber) {
                        const surah = findSurahByNumber(hist.surahNumber);
                        if (!surah) return null;
                        return (
                          <View
                            key={hist.key}
                            style={[
                              styles.searchResultRow,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <TouchableOpacity
                              style={[
                                styles.searchResultMainTap,
                                isRtl && styles.rtlRow,
                              ]}
                              onPress={() =>
                                void handleSelectSearchSurah(surah)
                              }
                              activeOpacity={0.78}
                            >
                              <View style={styles.searchSurahNumberBadge}>
                                <Text
                                  style={styles.searchSurahNumberBadgeText}
                                >
                                  {surah.number}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.searchResultTextCol,
                                  isRtl ? styles.alignRtl : styles.alignLtr,
                                ]}
                              >
                                <Text
                                  style={styles.searchResultPrimaryText}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar'
                                    ? `سورة ${surah.nameAr}`
                                    : `Surah ${surah.nameEn}`}
                                </Text>
                                <Text
                                  style={styles.searchResultSecondaryText}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar'
                                    ? `سورة • ${surah.ayahsCount} آية`
                                    : `Surah • ${surah.ayahsCount} Ayahs`}
                                </Text>
                              </View>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.historyRemoveItemBtn}
                              onPress={() =>
                                void handleRemoveHistoryItem(hist.key)
                              }
                              hitSlop={{
                                top: 8,
                                bottom: 8,
                                left: 8,
                                right: 8,
                              }}
                            >
                              <CloseIcon size={15} color="#6B8E7C" />
                            </TouchableOpacity>
                          </View>
                        );
                      }

                      return null;
                    })}
                  </View>
                )}
              </View>
            ) : matchedReciters.length === 0 &&
              matchedSurahs.length === 0 ? (
              /* 2) No Matches */
              <View style={styles.searchNoMatchesBox}>
                <Text style={styles.searchHistoryEmptyHint}>
                  {lang === 'ar'
                    ? 'لا توجد سور أو قراء مطابقون لبحثك'
                    : 'No matching Surahs or Reciters found'}
                </Text>
              </View>
            ) : (
              /* 3) Live Filtered Results: Reciters & Surahs */
              <View style={styles.searchResultsList}>
                {matchedReciters.length > 0 && (
                  <View style={styles.searchGroupBlock}>
                    <Text
                      style={[
                        styles.searchGroupLabel,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                    >
                      {lang === 'ar' ? 'القراء' : 'Reciters'}
                    </Text>
                    {matchedReciters.map((rec) => (
                      <TouchableOpacity
                        key={rec.id}
                        style={[
                          styles.searchResultRow,
                          isRtl && styles.rtlRow,
                        ]}
                        onPress={() => void handleSelectSearchReciter(rec)}
                        activeOpacity={0.78}
                      >
                        <View
                          style={[
                            styles.searchResultMainTap,
                            isRtl && styles.rtlRow,
                          ]}
                        >
                          <View style={styles.searchResultAvatarThumb}>
                            <MobileReciterPortrait
                              imageUrl={rec.imageUrl}
                              portraitStyle={rec.portraitStyle}
                              size={38}
                            />
                          </View>
                          <View
                            style={[
                              styles.searchResultTextCol,
                              isRtl ? styles.alignRtl : styles.alignLtr,
                            ]}
                          >
                            <Text
                              style={styles.searchResultPrimaryText}
                              numberOfLines={1}
                            >
                              {lang === 'ar' ? rec.nameAr : rec.nameEn}
                            </Text>
                            <Text
                              style={styles.searchResultSecondaryText}
                              numberOfLines={1}
                            >
                              {lang === 'ar' ? rec.originAr : rec.originEn}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={isRtl ? styles.rtlArrow : undefined}
                        >
                          <ChevronRightIcon size={15} color="#D4AF37" />
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {matchedSurahs.length > 0 && (
                  <View style={styles.searchGroupBlock}>
                    <Text
                      style={[
                        styles.searchGroupLabel,
                        isRtl ? styles.alignRtlText : styles.alignLtrText,
                      ]}
                    >
                      {lang === 'ar' ? 'السور' : 'Surahs'}
                    </Text>
                    {matchedSurahs.map((surah) => (
                      <TouchableOpacity
                        key={surah.number}
                        style={[
                          styles.searchResultRow,
                          isRtl && styles.rtlRow,
                        ]}
                        onPress={() => void handleSelectSearchSurah(surah)}
                        activeOpacity={0.78}
                      >
                        <View
                          style={[
                            styles.searchResultMainTap,
                            isRtl && styles.rtlRow,
                          ]}
                        >
                          <View style={styles.searchSurahNumberBadge}>
                            <Text style={styles.searchSurahNumberBadgeText}>
                              {surah.number}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.searchResultTextCol,
                              isRtl ? styles.alignRtl : styles.alignLtr,
                            ]}
                          >
                            <Text
                              style={styles.searchResultPrimaryText}
                              numberOfLines={1}
                            >
                              {lang === 'ar'
                                ? `سورة ${surah.nameAr}`
                                : `${surah.number}. Surah ${surah.nameEn}`}
                            </Text>
                            <Text
                              style={styles.searchResultSecondaryText}
                              numberOfLines={1}
                            >
                              {surah.ayahsCount}{' '}
                              {lang === 'ar' ? 'آية' : 'Ayahs'} •{' '}
                              {surah.revelationType === 'meccan'
                                ? lang === 'ar'
                                  ? 'مكية'
                                  : 'Meccan'
                                : lang === 'ar'
                                  ? 'مدنية'
                                  : 'Medinan'}
                            </Text>
                          </View>
                        </View>
                        {lang !== 'ar' && (
                          <Text style={styles.searchSurahArTag}>
                            {surah.nameAr}
                          </Text>
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      ) : (
        /* Scrollable Main Content */
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Header: Greeting with User Avatar & Actions */}
          <View style={[styles.topGreetingRow, isRtl && styles.rtlRow]}>
            {/* User Avatar + Greeting Text (Tappable to go to Profile) */}
            <TouchableOpacity
              style={[styles.userBlock, isRtl && styles.rtlRow]}
              onPress={() => setActiveTab('profile')}
              activeOpacity={0.8}
            >
              <View style={styles.homeAvatarRing}>
                <Image
                  source={
                    avatarUri
                      ? { uri: avatarUri }
                      : user.pictureUrl
                        ? { uri: user.pictureUrl }
                        : MUSLIM_AVATAR
                  }
                  style={styles.homeAvatarImage}
                  resizeMode="cover"
                />
              </View>
              <View
                style={[
                  styles.greetingTextBlock,
                  isRtl ? styles.greetingBlockRtl : styles.greetingBlockLtr,
                ]}
              >
                <Text
                  style={[
                    styles.greetingSub,
                    { fontFamily: FONTS.tajawal },
                  ]}
                >
                  {t.greeting}
                </Text>
                <Text
                  style={[
                    styles.greetingName,
                    { fontFamily: FONTS.tajawal },
                  ]}
                >
                  {user.displayName}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Sleek Minimal Three-Dot Button */}
            <View style={styles.menuContainer}>
              <TouchableOpacity
                style={styles.threeDotsBtn}
                onPress={() => setIsMenuOpen(true)}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <ThreeDotsIcon size={20} color="#8A9E96" />
              </TouchableOpacity>

              {/* Elegant Dropdown Modal */}
              <Modal
                transparent
                visible={isMenuOpen}
                animationType="fade"
                onRequestClose={() => setIsMenuOpen(false)}
              >
                <TouchableOpacity
                  style={styles.modalBackdrop}
                  activeOpacity={1}
                  onPress={() => setIsMenuOpen(false)}
                >
                  <View
                    style={[
                      styles.menuDropdown,
                      isRtl ? styles.menuDropdownRtl : styles.menuDropdownLtr,
                    ]}
                  >
                    {/* View Profile */}
                    <TouchableOpacity
                      style={[styles.menuItem, isRtl && styles.menuItemRtl]}
                      onPress={() => {
                        setIsMenuOpen(false);
                        setIsProfileOfflineOpen(false);
                        setActiveTab('profile');
                      }}
                      activeOpacity={0.75}
                    >
                      <NavProfileIcon size={18} color="#D4AF37" />
                      <Text style={styles.menuItemText}>{t.navProfile}</Text>
                    </TouchableOpacity>

                    <View style={styles.menuDivider} />

                    {/* Change Language Item */}
                    <TouchableOpacity
                      style={[styles.menuItem, isRtl && styles.menuItemRtl]}
                      onPress={() => {
                        setIsMenuOpen(false);
                        onToggleLang();
                      }}
                      activeOpacity={0.75}
                    >
                      <GlobeIcon size={18} color="#6B8E7C" />
                      <Text style={styles.menuItemText}>{t.changeLanguageLabel}</Text>
                    </TouchableOpacity>

                    <View style={styles.menuDivider} />

                    {/* Sign Out Item */}
                    <TouchableOpacity
                      style={[styles.menuItem, isRtl && styles.menuItemRtl]}
                      onPress={() => {
                        setIsMenuOpen(false);
                        onLogout();
                      }}
                      activeOpacity={0.75}
                    >
                      <SignOutIcon size={18} color="#F87171" />
                      <Text style={[styles.menuItemText, styles.menuSignOutText]}>
                        {t.menuSignOut}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              </Modal>
            </View>
          </View>

          {/* Top: Sleek Search Bar (tapping opens full-page search history) */}
          <View style={styles.searchSectionContainer}>
            <TouchableOpacity
              style={[
                styles.searchBarWrapper,
                isRtl && styles.searchBarRtl,
              ]}
              onPress={() => setIsSearchFocused(true)}
              activeOpacity={0.88}
            >
              <Text
                style={[
                  styles.searchBarTriggerPlaceholder,
                  isRtl && styles.rtlInput,
                  { fontFamily: FONTS.tajawal },
                ]}
                numberOfLines={1}
              >
                {lang === 'ar'
                  ? 'ابحث عن سورة أو قارئ...'
                  : 'Search Surahs or Reciters...'}
              </Text>
              <View style={styles.searchIconBox}>
                <SearchIcon size={20} color="#6B8E7C" />
              </View>
            </TouchableOpacity>
          </View>

          {/* ================= 1. RECENT RECITATIONS (Only shown once user has played Surahs) ================= */}
          {recentRecitations.length > 0 && (
            <View style={styles.recentSection}>
              {/* Section Header: Title & "See All >" */}
              <View
                style={[styles.recentSectionHeader, isRtl && styles.rtlHeader]}
              >
                <Text
                  style={[
                    styles.recentSectionTitle,
                    { fontFamily: FONTS.tajawal },
                  ]}
                >
                  {t.recentRecitationsTitle}
                </Text>

                <TouchableOpacity
                  onPress={() => setActiveTab('profile')}
                  activeOpacity={0.7}
                  style={styles.exploreButtonUp}
                >
                  <Text style={styles.exploreButtonText}>{t.seeAllBtn}</Text>
                  <View style={[styles.arrowSmall, isRtl && styles.rtlArrow]}>
                    <ChevronRightIcon size={13} color="#D4AF37" />
                  </View>
                </TouchableOpacity>
              </View>

              {/* Horizontal Swiping Carousel of Real Listened Recitations */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentCarouselScroll}
              >
                {recentRecitations.map((item) => {
                  const isPlaying =
                    playingRecentKey === item.key && homePlayerStatus.playing;
                  const surah = findSurahByNumber(item.surahNumber);
                  const reciter = findReciterByMp3Id(item.reciterId);
                  const riwayah = detectMobileTrackRiwayah(
                    item.reciterId,
                    item.moshafId
                  );

                  const surahPillLabel = surah
                    ? lang === 'ar'
                      ? `سورة ${surah.nameAr}`
                      : `Surah ${surah.nameEn}`
                    : item.title;

                  const qariLabel = reciter
                    ? lang === 'ar'
                      ? reciter.nameAr
                      : reciter.nameEn
                    : item.reciterName;

                  const riwayahLabel =
                    riwayah === 'warsh'
                      ? lang === 'ar'
                        ? 'رواية ورش عن نافع'
                        : "Warsh 'an Nafi'"
                      : lang === 'ar'
                        ? 'رواية حفص عن عاصم'
                        : "Hafs 'an 'Asim";

                  return (
                    <View key={item.key} style={styles.recentCard}>
                      <View style={styles.surahBadgePill}>
                        <Text
                          style={[
                            styles.surahBadgeText,
                            {
                              fontFamily:
                                lang === 'ar' ? FONTS.amiri : FONTS.tajawal,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {surahPillLabel}
                        </Text>
                      </View>

                      <Text style={styles.primaryQariText} numberOfLines={1}>
                        {qariLabel}
                      </Text>

                      <Text style={styles.secondaryQariText} numberOfLines={1}>
                        {riwayahLabel}
                      </Text>

                      <View style={styles.recentCardFooter}>
                        <TouchableOpacity
                          style={[
                            styles.goldPlayButton,
                            isPlaying && styles.goldPlayButtonActive,
                          ]}
                          onPress={() => void handleTogglePlayRecentHome(item)}
                          activeOpacity={0.85}
                        >
                          {isPlaying ? (
                            <PauseIcon size={14} color="#0A221C" />
                          ) : (
                            <PlayIcon size={14} color="#0A221C" />
                          )}
                        </TouchableOpacity>

                        <View style={styles.durationClockBox}>
                          <ClockIcon size={13} color="#6B8E7C" />
                          <Text style={styles.durationClockText}>
                            {formatHomePlayedAgo(item.playedAt, lang)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* ================= 2. ACTIVE STUDY ROOMS (حلقات التدارس النشطة) ================= */}
          <View style={styles.sectionBlock}>
            {/* Header Row: Title & "استكشف >" */}
            <View style={[styles.recentSectionHeader, isRtl && styles.rtlHeader]}>
              <Text
                style={[
                  styles.recentSectionTitle,
                  { fontFamily: FONTS.tajawal },
                ]}
              >
                {t.communityCardTitle}
              </Text>

              <TouchableOpacity
                style={styles.exploreButtonUp}
                onPress={() => setActiveTab('community')}
                activeOpacity={0.8}
              >
                <Text style={styles.exploreButtonText}>{t.exploreBtn}</Text>
                <View style={[styles.arrowSmall, isRtl && styles.rtlArrow]}>
                  <ChevronRightIcon size={13} color="#D4AF37" />
                </View>
              </TouchableOpacity>
            </View>

            {/* Live Study Circles from `/trackvote` */}
            <View style={styles.studyRoomsStack}>
              {homeVoteEvents.length === 0 ? (
                <TouchableOpacity
                  style={[
                    styles.individualStudyCard,
                    isRtl && styles.rtlRow,
                  ]}
                  onPress={() => {
                    setSelectedCommunityEventId(null);
                    setActiveTab('community');
                  }}
                  activeOpacity={0.65}
                >
                  <View style={styles.studyCardIconBox}>
                    <CommunityIcon size={22} color="#D4AF37" />
                  </View>
                  <View
                    style={[
                      styles.studyCardTextBox,
                      isRtl ? styles.alignRtl : styles.alignLtr,
                    ]}
                  >
                    <Text
                      style={[
                        styles.studyCardTitle,
                        { fontFamily: FONTS.tajawal },
                      ]}
                      numberOfLines={1}
                    >
                      {lang === 'ar'
                        ? 'أنشئ أول حلقة استماع وتصويت'
                        : 'Start the first live study circle'}
                    </Text>
                    <Text style={styles.studyCardSubtitle} numberOfLines={1}>
                      {lang === 'ar'
                        ? 'اقترح السور وصوّت عليها مباشرة مع أصدقائك'
                        : 'Suggest Surahs and vote live with companions'}
                    </Text>
                  </View>
                  <View style={styles.folderMetaBadge}>
                    <Text style={styles.folderMetaBadgeText}>
                      {lang === 'ar' ? 'جديد +' : 'New +'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : (
                homeVoteEvents.map((ev) => {
                  const activeTrack = ev.now_playing || ev.next_track;
                  const resolved = activeTrack
                    ? resolveMobileTrackRef(
                        activeTrack.reciter_id,
                        activeTrack.moshaf_id,
                        activeTrack.surah_number
                      )
                    : null;
                  const subtitle = resolved
                    ? lang === 'ar'
                      ? `${resolved.surahLabelAr} • ${resolved.reciterLabelAr}`
                      : `${resolved.surahLabelEn} • ${resolved.reciterLabelEn}`
                    : ev.visibility === 'private'
                      ? lang === 'ar'
                        ? 'حلقة خاصة'
                        : 'Private circle'
                      : lang === 'ar'
                        ? 'حلقة عامة • مفتوحة للاقتراح'
                        : 'Public circle • Open for suggestions';

                  return (
                    <TouchableOpacity
                      key={ev.id}
                      style={[
                        styles.individualStudyCard,
                        isRtl && styles.rtlRow,
                      ]}
                      onPress={() => {
                        setSelectedCommunityEventId(ev.id);
                        setActiveTab('community');
                      }}
                      activeOpacity={0.65}
                    >
                      <View style={styles.studyCardIconBox}>
                        <CommunityIcon size={22} color="#6B8E7C" />
                      </View>

                      <View
                        style={[
                          styles.studyCardTextBox,
                          isRtl ? styles.alignRtl : styles.alignLtr,
                        ]}
                      >
                        <Text
                          style={[
                            styles.studyCardTitle,
                            { fontFamily: FONTS.tajawal },
                          ]}
                          numberOfLines={1}
                        >
                          {ev.title}
                        </Text>
                        <Text style={styles.studyCardSubtitle} numberOfLines={1}>
                          {subtitle}
                        </Text>
                      </View>

                      <View style={styles.liveListenersBadge}>
                        <View style={styles.liveGreenDot} />
                        <Text style={styles.liveListenersText}>
                          {ev.member_count}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </View>

          {/* ================= 3. PLAYLIST SHORTCUT: FOLDERS & PODCASTS (قوائم ومجلدات الاستماع) ================= */}
          <View style={styles.sectionBlock}>
            {/* Header Row */}
            <View style={[styles.recentSectionHeader, isRtl && styles.rtlHeader]}>
              <Text
                style={[
                  styles.recentSectionTitle,
                  { fontFamily: FONTS.tajawal },
                ]}
              >
                {t.playlistCardTitle}
              </Text>

              <TouchableOpacity
                style={styles.exploreButtonUp}
                onPress={() => {
                  setSelectedPlaylistId('');
                  setActiveTab('playlist');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.exploreButtonText}>{t.exploreBtn}</Text>
                <View style={[styles.arrowSmall, isRtl && styles.rtlArrow]}>
                  <ChevronRightIcon size={13} color="#D4AF37" />
                </View>
              </TouchableOpacity>
            </View>

            {/* BORDERLESS Playlist / Folders Card (Live from Backend) */}
            <View style={styles.borderlessCard}>
              {homePlaylists.length === 0 ? (
                <TouchableOpacity
                  style={styles.folderItemRow}
                  onPress={() => {
                    setSelectedPlaylistId('');
                    setActiveTab('playlist');
                  }}
                  activeOpacity={0.6}
                >
                  <View style={styles.folderIconCircle}>
                    <FolderIcon size={20} color="#D4AF37" />
                  </View>
                  <View style={styles.itemContentBlock}>
                    <View style={styles.folderTitleLine}>
                      <Text
                        style={[
                          styles.itemTitle,
                          { fontFamily: FONTS.tajawal },
                        ]}
                        numberOfLines={1}
                      >
                        {lang === 'ar'
                          ? 'أنشئ قائمة الاستماع الأولى'
                          : 'Create your first playlist'}
                      </Text>
                    </View>
                    <Text style={styles.itemSubtitle} numberOfLines={1}>
                      {lang === 'ar'
                        ? 'أضف سور القرآن الكريم وشاركها مع أصدقائك'
                        : 'Add full Surahs and invite companions by username'}
                    </Text>
                  </View>
                  <View style={styles.folderMetaBadge}>
                    <Text style={styles.folderMetaBadgeText}>
                      {lang === 'ar' ? 'جديد +' : 'New +'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : (
                homePlaylists.map((playlist, index) => (
                  <TouchableOpacity
                    key={playlist.id}
                    style={[
                      styles.folderItemRow,
                      index < homePlaylists.length - 1 && styles.itemDivider,
                    ]}
                    onPress={() => handleOpenPlaylist(playlist.id)}
                    activeOpacity={0.6}
                  >
                    <View style={styles.folderIconCircle}>
                      <FolderIcon size={20} color="#D4AF37" />
                    </View>

                    <View style={styles.itemContentBlock}>
                      <View style={styles.folderTitleLine}>
                        <Text
                          style={[
                            styles.itemTitle,
                            { fontFamily: FONTS.tajawal },
                          ]}
                          numberOfLines={1}
                        >
                          {playlist.name}
                        </Text>
                      </View>
                      <Text style={styles.itemSubtitle} numberOfLines={1}>
                        {playlist.tracks.length}{' '}
                        {lang === 'ar' ? 'سور' : 'Surahs'} •{' '}
                        {playlist.member_count}{' '}
                        {lang === 'ar' ? 'أعضاء' : 'members'} •{' '}
                        {playlist.is_owner || playlist.owner_id === Number(user.id)
                          ? lang === 'ar'
                            ? 'قائمتك'
                            : 'Owned by you'
                          : playlist.is_member
                            ? lang === 'ar'
                              ? 'محفوظة'
                              : 'Saved'
                            : lang === 'ar'
                              ? 'قائمة عامة'
                              : 'Public'}
                      </Text>
                    </View>

                    <View style={styles.folderMetaBadge}>
                      <Text style={styles.folderMetaBadgeText}>
                        {playlist.visibility === 'private'
                          ? lang === 'ar'
                            ? 'خاصة'
                            : 'Private'
                          : lang === 'ar'
                            ? 'عامة'
                            : 'Public'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </View>

          {/* Peaceful Reflection Footer */}
          <View style={styles.peacefulFooter}>
            <Text style={styles.peacefulQuote}>
              {lang === 'ar'
                ? '﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾'
                : '“Verily, in the remembrance of Allah do hearts find rest.”'}
            </Text>
          </View>
        </ScrollView>
      )}

      {/* ================= FAVORITE RECITER POPUP WHEN SELECTING A SURAH (Like Web Popup) ================= */}
      <Modal
        visible={selectedPopupSurah !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPopupSurah(null)}
      >
        <TouchableOpacity
          style={styles.surahPopupBackdrop}
          activeOpacity={1}
          onPress={() => setSelectedPopupSurah(null)}
        >
          <TouchableOpacity
            style={styles.surahPopupCard}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            {selectedPopupSurah && (
              <>
                {/* Top Header Division: Favorite Reciter Portrait + Name + Origin */}
                <View
                  style={[styles.surahPopupHeader, isRtl && styles.rtlRow]}
                >
                  <View
                    style={[
                      styles.surahPopupReciterInfo,
                      isRtl && styles.rtlRow,
                    ]}
                  >
                    <View style={styles.surahPopupPortraitWrap}>
                      <MobileReciterPortrait
                        imageUrl={favoriteReciter.imageUrl}
                        portraitStyle={favoriteReciter.portraitStyle}
                        size={68}
                      />
                    </View>
                    <View
                      style={[
                        styles.surahPopupReciterTextCol,
                        isRtl ? styles.alignRtl : styles.alignLtr,
                      ]}
                    >
                      <View
                        style={[
                          styles.favReciterTagRow,
                          isRtl && styles.rtlRow,
                        ]}
                      >
                        <Text style={styles.favReciterBadgeText}>
                          {lang === 'ar'
                            ? 'القارئ المفضل'
                            : 'FAVORITE RECITER'}
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedPopupSurah(null);
                            setOpenSettingsOnProfileMount(true);
                            setActiveTab('profile');
                          }}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.favReciterChangeLink}>
                            {lang === 'ar' ? 'تغيير' : 'Change'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <Text
                        style={styles.surahPopupReciterName}
                        numberOfLines={2}
                      >
                        {lang === 'ar'
                          ? favoriteReciter.nameAr
                          : favoriteReciter.nameEn}
                      </Text>
                      <Text
                        style={styles.surahPopupReciterOrigin}
                        numberOfLines={1}
                      >
                        {lang === 'ar'
                          ? favoriteReciter.originAr
                          : favoriteReciter.originEn}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.surahPopupCloseBtn}
                    onPress={() => setSelectedPopupSurah(null)}
                    activeOpacity={0.75}
                  >
                    <CloseIcon size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>

                {/* Riwayah Bar (Warsh / Hafs) */}
                <View
                  style={[
                    styles.surahPopupRiwayahBar,
                    isRtl && styles.rtlRow,
                  ]}
                >
                  <View
                    style={[styles.riwayahSegmentedNav, isRtl && styles.rtlRow]}
                  >
                    <TouchableOpacity
                      style={[
                        styles.riwayahTabBtn,
                        popupRiwayah === 'warsh' && styles.riwayahTabBtnActive,
                      ]}
                      onPress={() => setPopupRiwayah('warsh')}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.riwayahTabBtnText,
                          popupRiwayah === 'warsh' &&
                            styles.riwayahTabBtnTextActive,
                          !reciterSupportsRiwayah(favoriteReciter, 'warsh') &&
                            popupRiwayah !== 'warsh' &&
                            styles.riwayahTabBtnTextMuted,
                        ]}
                      >
                        {lang === 'ar' ? 'ورش' : 'Warsh'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.riwayahTabBtn,
                        popupRiwayah === 'hafs' && styles.riwayahTabBtnActive,
                      ]}
                      onPress={() => setPopupRiwayah('hafs')}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.riwayahTabBtnText,
                          popupRiwayah === 'hafs' &&
                            styles.riwayahTabBtnTextActive,
                          !reciterSupportsRiwayah(favoriteReciter, 'hafs') &&
                            popupRiwayah !== 'hafs' &&
                            styles.riwayahTabBtnTextMuted,
                        ]}
                      >
                        {lang === 'ar' ? 'حفص' : 'Hafs'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Selected Surah Body inside Popup */}
                <View style={styles.surahPopupBody}>
                  {!reciterSupportsRiwayah(favoriteReciter, popupRiwayah) ? (
                    <View style={styles.popupUnavailableBox}>
                      <Text style={styles.unavailableRiwayahText}>
                        {lang === 'ar'
                          ? `تلاوات ${favoriteReciter.nameAr} متوفرة برواية ${
                              favoriteReciter.defaultRiwayah === 'warsh'
                                ? 'ورش عن نافع'
                                : 'حفص عن عاصم'
                            } فقط.`
                          : `${favoriteReciter.nameEn}'s recordings are available in ${
                              favoriteReciter.defaultRiwayah === 'warsh'
                                ? "Warsh 'an Nafi'"
                                : "Hafs 'an 'Asim"
                            } only.`}
                      </Text>
                      <TouchableOpacity
                        style={styles.switchSupportedRiwayahBtn}
                        onPress={() =>
                          setPopupRiwayah(favoriteReciter.defaultRiwayah)
                        }
                        activeOpacity={0.85}
                      >
                        <Text style={styles.switchSupportedRiwayahBtnText}>
                          {lang === 'ar'
                            ? `الاستماع برواية ${
                                favoriteReciter.defaultRiwayah === 'warsh'
                                  ? 'ورش'
                                  : 'حفص'
                              }`
                            : `Listen in ${
                                favoriteReciter.defaultRiwayah === 'warsh'
                                  ? 'Warsh'
                                  : 'Hafs'
                              }`}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    (() => {
                      const target = resolveMobileReciterMoshaf(
                        favoriteReciter,
                        popupRiwayah
                      );
                      const popupTrackKey = `${target.reciterId}-${target.moshafId}-${selectedPopupSurah.number}`;
                      const isPopupPlaying =
                        playingRecentKey === popupTrackKey &&
                        homePlayerStatus.playing;
                      const popupDlKey = buildMobileOfflineDownloadKey(
                        favoriteReciter.id,
                        target.riwayah,
                        selectedPopupSurah.number
                      );
                      const isPopupDownloaded =
                        downloadedMapByKey.has(popupDlKey);
                      const isPopupDownloading =
                        downloadingSurahKey === popupDlKey;

                      return (
                        <TouchableOpacity
                          style={[
                            styles.reciterSurahRow,
                            isRtl && styles.rtlRow,
                            isPopupPlaying && styles.reciterSurahRowPlaying,
                          ]}
                          onPress={() =>
                            void handlePlayCatalogSurah(
                              favoriteReciter,
                              selectedPopupSurah,
                              popupRiwayah
                            )
                          }
                          activeOpacity={0.85}
                        >
                          <View
                            style={[
                              styles.reciterSurahRowLeft,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <View style={styles.surahNumberSquare}>
                              <Text style={styles.surahNumberSquareText}>
                                {selectedPopupSurah.number}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.reciterSurahRowTextCol,
                                isRtl ? styles.alignRtl : styles.alignLtr,
                              ]}
                            >
                              <Text
                                style={styles.reciterSurahTitleText}
                                numberOfLines={1}
                              >
                                {lang === 'ar'
                                  ? `سورة ${selectedPopupSurah.nameAr}`
                                  : `Surah ${selectedPopupSurah.nameEn}`}
                              </Text>
                              <Text
                                style={styles.reciterSurahMetaText}
                                numberOfLines={1}
                              >
                                {selectedPopupSurah.ayahsCount}{' '}
                                {lang === 'ar' ? 'آية' : 'Ayahs'} •{' '}
                                {popupRiwayah === 'warsh'
                                  ? lang === 'ar'
                                    ? 'رواية ورش عن نافع'
                                    : "Warsh 'an Nafi'"
                                  : lang === 'ar'
                                    ? 'رواية حفص عن عاصم'
                                    : "Hafs 'an 'Asim"}
                              </Text>
                            </View>
                          </View>

                          <View
                            style={[
                              styles.reciterSurahRowRight,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            {lang !== 'ar' && (
                              <Text style={styles.surahArabicCalligraphy}>
                                {selectedPopupSurah.nameAr}
                              </Text>
                            )}
                            <TouchableOpacity
                              style={[
                                styles.surahOfflineDownloadBtn,
                                isPopupDownloaded &&
                                  styles.surahOfflineDownloadBtnSaved,
                              ]}
                              onPress={() =>
                                void handleQuickDownloadCatalogSurah(
                                  favoriteReciter,
                                  selectedPopupSurah,
                                  popupRiwayah
                                )
                              }
                              disabled={isPopupDownloading}
                              activeOpacity={0.8}
                            >
                              {isPopupDownloading ? (
                                <ActivityIndicator
                                  size="small"
                                  color="#F0CE63"
                                />
                              ) : isPopupDownloaded ? (
                                <DownloadedCheckIcon size={16} color="#2DD4BF" />
                              ) : (
                                <DownloadIcon size={15} color="#D4AF37" />
                              )}
                            </TouchableOpacity>
                            <View
                              style={[
                                styles.surahPlayCircle,
                                isPopupPlaying && styles.surahPlayCircleActive,
                              ]}
                            >
                              {isPopupPlaying ? (
                                <PauseIcon size={14} color="#061713" />
                              ) : (
                                <PlayIcon size={14} color="#F0CE63" />
                              )}
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })()
                  )}

                  {/* Quick Link to Open Full Reciter Page for Favorite Reciter */}
                  <TouchableOpacity
                    style={[styles.openFullReciterLink, isRtl && styles.rtlRow]}
                    onPress={() => {
                      const rec = favoriteReciter;
                      setSelectedPopupSurah(null);
                      setReciterPageSurahQuery('');
                      setReciterPageRiwayah(rec.defaultRiwayah);
                      setActivePageReciter(rec);
                    }}
                    activeOpacity={0.8}
                  >
                    <QuranBookIcon size={15} color="#D4AF37" />
                    <Text style={styles.openFullReciterLinkText}>
                      {lang === 'ar'
                        ? `عرض جميع السور بصوت ${favoriteReciter.nameAr}`
                        : `Browse all 114 Surahs by ${favoriteReciter.nameEn}`}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Active Audio Mini-Player Footer Inside Popup */}
                {activeAudioTrack && (
                  <View
                    style={[styles.popupMiniPlayerFooter, isRtl && styles.rtlRow]}
                  >
                    <TouchableOpacity
                      style={styles.miniPlayerPlayBtn}
                      onPress={handleToggleActiveMiniPlayer}
                      activeOpacity={0.85}
                    >
                      {homePlayerStatus.playing ? (
                        <PauseIcon size={15} color="#061713" />
                      ) : (
                        <PlayIcon size={15} color="#061713" />
                      )}
                    </TouchableOpacity>

                    <View style={styles.miniPlayerInfoCol}>
                      <View
                        style={[
                          styles.miniPlayerTopRow,
                          isRtl && styles.rtlRow,
                        ]}
                      >
                        <Text
                          style={styles.miniPlayerTitleText}
                          numberOfLines={1}
                        >
                          {lang === 'ar'
                            ? `سورة ${activeAudioTrack.surahNameAr} — ${activeAudioTrack.reciterNameAr}`
                            : `Surah ${activeAudioTrack.surahNameEn} — ${activeAudioTrack.reciterNameEn}`}
                        </Text>
                        <Text style={styles.miniPlayerRiwayahBadge}>
                          {activeAudioTrack.riwayah === 'warsh'
                            ? lang === 'ar'
                              ? 'ورش'
                              : 'WARSH'
                            : lang === 'ar'
                              ? 'حفص'
                              : 'HAFS'}
                        </Text>
                      </View>
                      <View style={styles.miniPlayerProgressTrack}>
                        <View
                          style={[
                            styles.miniPlayerProgressFill,
                            { width: `${Math.max(audioProgressPercent, 4)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                )}
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ================= STRUCTURED PREMIUM ACTIVATION MODAL ================= */}
      <PremiumActivationModal
        visible={isHomeUpgradeOpen}
        lang={lang}
        userId={user.id}
        currentSubscription={premiumSub}
        downloadedCount={Math.max(
          offlineDownloads.length,
          backendDownloadCount
        )}
        triggerReason="download_limit"
        onClose={() => setIsHomeUpgradeOpen(false)}
        onSubscriptionUpdated={(next) => {
          setPremiumSub(next);
          setUserPlan(next.status === 'active' ? 'pro' : 'free');
          if (next.status === 'active') {
            showHomeToast(
              lang === 'ar'
                ? 'تم تفعيل عضوية Premium — تحميل التلاوات الآن غير محدود!'
                : 'Premium activated — unlimited offline downloads unlocked!'
            );
          }
        }}
        onOpenOfflineDownloads={() => {
          setSelectedPopupSurah(null);
          setActivePageReciter(null);
          setIsProfileOfflineOpen(true);
          setActiveTab('profile');
        }}
      />

      {/* Bottom: Clean Bottom Navigation Bar with 4 Minimalist Icons Evenly Spaced */}
      <View style={styles.bottomNav}>
        {/* 1. Home (Highlighted in glowing gold #D4AF37) */}
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setIsProfileOfflineOpen(false);
            setActivePageReciter(null);
            setActiveTab('home');
          }}
          activeOpacity={0.8}
        >
          <View style={styles.navIconBox}>
            <NavHomeIcon
              size={22}
              color={activeTab === 'home' ? '#D4AF37' : '#6B8E7C'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'home'
                ? styles.navLabelActive
                : styles.navLabelInactive,
            ]}
          >
            {t.navHome}
          </Text>
          {activeTab === 'home' && <View style={styles.activeGlowDot} />}
        </TouchableOpacity>

        {/* 2. Playlist (Muted sage green #6B8E7C) */}
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setIsProfileOfflineOpen(false);
            setSelectedPlaylistId('');
            setActiveTab('playlist');
          }}
          activeOpacity={0.8}
        >
          <View style={styles.navIconBox}>
            <NavPlaylistIcon
              size={22}
              color={activeTab === 'playlist' ? '#D4AF37' : '#6B8E7C'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'playlist'
                ? styles.navLabelActive
                : styles.navLabelInactive,
            ]}
          >
            {t.navPlaylist}
          </Text>
          {activeTab === 'playlist' && <View style={styles.activeGlowDot} />}
        </TouchableOpacity>

        {/* 3. Community (Muted sage green #6B8E7C) */}
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setIsProfileOfflineOpen(false);
            setActiveTab('community');
          }}
          activeOpacity={0.8}
        >
          <View style={styles.navIconBox}>
            <NavCommunityIcon
              size={22}
              color={activeTab === 'community' ? '#D4AF37' : '#6B8E7C'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'community'
                ? styles.navLabelActive
                : styles.navLabelInactive,
            ]}
          >
            {t.navCommunity}
          </Text>
          {activeTab === 'community' && <View style={styles.activeGlowDot} />}
        </TouchableOpacity>

        {/* 4. Profile (Muted sage green #6B8E7C) */}
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setIsProfileOfflineOpen(false);
            setActiveTab('profile');
          }}
          activeOpacity={0.8}
        >
          <View style={styles.navIconBox}>
            <NavProfileIcon
              size={22}
              color={activeTab === 'profile' ? '#D4AF37' : '#6B8E7C'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'profile'
                ? styles.navLabelActive
                : styles.navLabelInactive,
            ]}
          >
            {t.navProfile}
          </Text>
          {activeTab === 'profile' && <View style={styles.activeGlowDot} />}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A221C', // Solid deep emerald green
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 40,
  },

  /* Top Greeting & User Avatar Header */
  topGreetingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  rtlRow: {
    flexDirection: 'row-reverse',
  },
  userBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  homeAvatarRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#D4AF37', // Gold ring matching screenshot
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  homeAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 23,
    backgroundColor: '#F4EFE6',
  },
  greetingTextBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  greetingBlockLtr: {
    alignItems: 'flex-start',
  },
  greetingBlockRtl: {
    alignItems: 'flex-end',
  },
  greetingSub: {
    fontSize: 13.5,
    color: '#8A9E96',
    letterSpacing: 0.2,
  },
  greetingName: {
    fontSize: 25,
    fontWeight: '700',
    color: '#D4AF37', // Radiant Gold
    letterSpacing: 0.3,
    marginTop: 1,
  },

  /* Sleek Three-Dot Menu */
  menuContainer: {
    marginLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  threeDotsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#133A30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  menuDropdown: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 76 : 58,
    backgroundColor: '#133A30',
    borderRadius: 16,
    paddingVertical: 6,
    minWidth: 200,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.28)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  menuDropdownLtr: {
    right: 20,
  },
  menuDropdownRtl: {
    left: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 10,
  },
  menuItemRtl: {
    flexDirection: 'row-reverse',
  },
  menuItemIcon: {
    fontSize: 16,
  },
  menuItemText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  menuSignOutText: {
    color: '#F87171',
  },
  menuDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 12,
  },

  /* Sleek, Pill-Shaped Search Bar + Full-Page Search History / Results */
  searchSectionContainer: {
    marginBottom: 26,
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    backgroundColor: '#133A30',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 18,
  },
  searchBarWrapperFullPage: {
    flex: 1,
  },
  searchBarWrapperFocused: {
    borderColor: 'rgba(212, 175, 55, 0.45)',
    backgroundColor: '#154236',
  },
  searchBarTriggerPlaceholder: {
    flex: 1,
    fontSize: 14,
    color: '#6B8E7C',
  },
  searchBarRtl: {
    flexDirection: 'row-reverse',
  },
  searchIconBox: {
    marginHorizontal: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#FFFFFF',
    height: '100%',
  },
  rtlInput: {
    textAlign: 'right',
  },
  alignRtlText: {
    textAlign: 'right',
  },
  alignLtrText: {
    textAlign: 'left',
  },
  fullPageSearchContainer: {
    flex: 1,
    backgroundColor: '#0A221C',
  },
  fullPageSearchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  fullPageSearchBackBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#133A30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullPageSearchScroll: {
    flex: 1,
  },
  fullPageSearchContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  searchHistoryBox: {
    flex: 1,
    width: '100%',
  },
  searchPanelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  searchPanelHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  searchPanelHeaderTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#D4AF37',
    letterSpacing: 0.3,
  },
  searchHistoryClearText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A9E96',
  },
  searchHistoryEmptySpace: {
    flex: 1,
    minHeight: 340,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  searchHistoryEmptyHint: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    color: '#6B8E7C',
    textAlign: 'center',
    lineHeight: 20,
  },
  searchNoMatchesBox: {
    flex: 1,
    minHeight: 300,
    paddingVertical: 32,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResultsList: {
    gap: 6,
  },
  searchGroupBlock: {
    marginBottom: 12,
    gap: 6,
  },
  searchGroupLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0B261F',
    borderRadius: 14,
    marginHorizontal: 20,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    gap: 10,
  },
  searchResultMainTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchResultAvatarThumb: {
    width: 38,
    height: 38,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  searchSurahNumberBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSurahNumberBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
  },
  searchResultTextCol: {
    flex: 1,
  },
  searchResultPrimaryText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  searchResultSecondaryText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    marginTop: 1,
  },
  searchSurahArTag: {
    fontFamily: FONTS.amiri,
    fontSize: 16,
    color: '#F0CE63',
    fontWeight: '700',
  },
  historyRemoveItemBtn: {
    padding: 4,
  },

  /* ================= SURAH POPUP WITH FAVORITE RECITER (WEB POPUP STYLE) ================= */
  surahPopupBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 13, 10, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  surahPopupCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#11382E',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.65,
    shadowRadius: 28,
    elevation: 14,
  },
  surahPopupHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 18,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    gap: 12,
  },
  surahPopupReciterInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  surahPopupPortraitWrap: {
    width: 68,
    height: 68,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  surahPopupReciterTextCol: {
    flex: 1,
  },
  favReciterTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  favReciterBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '800',
    color: '#D4AF37',
    letterSpacing: 0.7,
  },
  favReciterChangeLink: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#9CB2A9',
    textDecorationLine: 'underline',
  },
  surahPopupReciterName: {
    fontFamily: FONTS.tajawal,
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  surahPopupReciterOrigin: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '600',
    color: '#9CB2A9',
    marginTop: 2,
  },
  surahPopupCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahPopupRiwayahBar: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  surahPopupBody: {
    padding: 18,
    gap: 14,
  },
  popupUnavailableBox: {
    backgroundColor: '#0A221C',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  openFullReciterLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  openFullReciterLinkText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#F0CE63',
  },
  popupMiniPlayerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 13,
    backgroundColor: '#071914',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },

  /* ================= FULL RECITER PAGE (WEB STRUCTURE) ================= */
  reciterPageContainer: {
    flex: 1,
    backgroundColor: '#0A221C',
  },
  reciterPageTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  reciterBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: '#133A30',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  reciterBackBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#D4AF37',
  },
  reciterHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  reciterHeroPortraitBox: {
    width: 76,
    height: 76,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  reciterHeroTextCol: {
    flex: 1,
  },
  reciterHeroName: {
    fontFamily: FONTS.tajawal,
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 28,
  },
  reciterHeroOrigin: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '600',
    color: '#9CB2A9',
    marginTop: 3,
  },
  reciterControlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  riwayahSegmentedNav: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  riwayahTabBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 9,
  },
  riwayahTabBtnActive: {
    backgroundColor: '#D4AF37',
  },
  riwayahTabBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#9CB2A9',
  },
  riwayahTabBtnTextActive: {
    color: '#061713',
    fontWeight: '800',
  },
  riwayahTabBtnTextMuted: {
    opacity: 0.48,
  },
  reciterSurahFilterBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    borderRadius: 18,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    gap: 6,
  },
  reciterSurahFilterInput: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#FFFFFF',
    height: '100%',
    paddingVertical: 0,
  },
  reciterSurahsListContent: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
  },
  reciterSurahRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0D2B23',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 10,
  },
  reciterSurahRowPlaying: {
    backgroundColor: '#1B5243',
    borderColor: 'rgba(212, 175, 55, 0.7)',
  },
  reciterSurahRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  surahNumberSquare: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahNumberSquareText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
  },
  reciterSurahRowTextCol: {
    flex: 1,
  },
  reciterSurahTitleText: {
    fontFamily: FONTS.tajawal,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reciterSurahMetaText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#9CB2A9',
    marginTop: 1,
  },
  reciterSurahRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  surahArabicCalligraphy: {
    fontFamily: FONTS.amiri,
    fontSize: 17,
    color: '#F0CE63',
    fontWeight: '700',
  },
  surahPlayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahPlayCircleActive: {
    backgroundColor: '#D4AF37',
  },
  surahOfflineDownloadBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#071914',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahOfflineDownloadBtnSaved: {
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
  },
  homeFloatingToast: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 24,
    alignSelf: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 22,
    zIndex: 9999,
    elevation: 10,
  },
  homeFloatingToastText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A221C',
    textAlign: 'center',
  },
  homeUpgradeCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#123A2F',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 10,
  },
  homeUpgradeIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeUpgradeTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 18.5,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  homeUpgradeDesc: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#B8CCC3',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  homeUpgradePrimaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#D4AF37',
    paddingVertical: 12,
    borderRadius: 14,
  },
  homeUpgradePrimaryBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#061713',
  },
  homeUpgradeSecondaryBtn: {
    width: '100%',
    backgroundColor: '#0A221C',
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
  },
  homeUpgradeSecondaryBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#D4AF37',
  },
  homeUpgradeCancelText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A9E96',
  },
  unavailableRiwayahBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 14,
  },
  unavailableRiwayahText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    color: '#9CB2A9',
    textAlign: 'center',
    lineHeight: 22,
  },
  switchSupportedRiwayahBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: '#D4AF37',
  },
  switchSupportedRiwayahBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '800',
    color: '#061713',
  },
  miniPlayerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#071914',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  miniPlayerPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPlayerInfoCol: {
    flex: 1,
    gap: 6,
  },
  miniPlayerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  miniPlayerTitleText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  miniPlayerRiwayahBadge: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '800',
    color: '#F0CE63',
  },
  miniPlayerProgressTrack: {
    height: 5,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  miniPlayerProgressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#D4AF37',
  },

  /* ================= RECENT RECITATIONS SECTION ================= */
  recentSection: {
    marginBottom: 28,
  },
  recentSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  rtlHeader: {
    flexDirection: 'row-reverse',
  },
  recentSectionTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  seeAllButton: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  seeAllText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#8A9E96',
    fontWeight: '500',
  },

  /* Horizontal Swiping Carousel */
  recentCarouselScroll: {
    gap: 14,
    paddingRight: 10,
  },
  recentCard: {
    width: 205,
    backgroundColor: '#133A30',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  surahBadgePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 14,
    marginBottom: 10,
  },
  surahBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  primaryQariText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '700',
    marginBottom: 2,
    textAlign: 'center',
  },
  secondaryQariText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#6B8E7C',
    textAlign: 'center',
    marginBottom: 14,
  },
  recentCardFooter: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  goldPlayButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#D4AF37', // Solid Gold Play Button
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldPlayButtonActive: {
    backgroundColor: '#F0CE63',
  },
  playArrowIcon: {
    fontSize: 12,
    color: '#0A221C',
    fontWeight: '900',
    marginLeft: 2,
  },
  durationClockBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  durationClockText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#8A9E96',
    fontWeight: '600',
  },

  /* ================= COMMON SECTION BLOCKS ================= */
  sectionBlock: {
    marginBottom: 26,
    width: '100%',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  sectionTitleBlock: {
    flex: 1,
  },
  shortcutTag: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    color: '#D4AF37',
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  sectionTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 21,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  exploreButtonUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
  },
  exploreButtonText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
    letterSpacing: 0.2,
  },
  arrowSmall: {
    marginTop: 1,
  },
  rtlArrow: {
    transform: [{ rotate: '180deg' }],
  },

  cleanSectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  studyRoomsStack: {
    gap: 10,
  },
  individualStudyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  individualStudyCardSelected: {
    backgroundColor: '#174438',
    borderColor: '#D4AF37',
  },
  studyCardIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(107, 142, 124, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studyCardTextBox: {
    flex: 1,
  },
  studyCardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    marginBottom: 2,
  },
  studyCardSubtitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#8A9E96',
  },
  alignRtl: {
    alignItems: 'flex-end',
  },
  alignLtr: {
    alignItems: 'flex-start',
  },

  /* Card */
  borderlessCard: {
    backgroundColor: '#133A30',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 6,
    paddingHorizontal: 16,
  },

  /* Community Items */
  communityItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  itemIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },

  /* Folder Items */
  folderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  folderIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  folderTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  folderMetaBadge: {
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 12,
  },
  folderMetaBadgeText: {
    fontFamily: FONTS.tajawal,
    color: '#D4AF37',
    fontSize: 11,
    fontWeight: '700',
  },

  /* Shared Row Elements */
  itemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  itemRowSelected: {
    backgroundColor: 'rgba(212, 175, 55, 0.04)',
    borderRadius: 14,
    paddingHorizontal: 8,
    marginHorizontal: -8,
  },
  itemContentBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    marginBottom: 2,
  },
  itemSubtitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#8A9E96',
  },
  liveListenersBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 5,
  },
  liveGreenDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#2DD4BF',
  },
  liveListenersText: {
    fontFamily: FONTS.tajawal,
    color: '#2DD4BF',
    fontSize: 11,
    fontWeight: '700',
  },

  /* Peaceful Quranic Reflection */
  peacefulFooter: {
    alignItems: 'center',
    marginTop: 26,
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  peacefulQuote: {
    fontFamily: FONTS.amiri,
    color: 'rgba(212, 175, 55, 0.55)',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 22,
  },

  /* Clean Bottom Navigation Bar */
  nearbyMajlisBanner: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 40 : 56,
    left: 16,
    right: 16,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#12352B',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  nearbyMajlisTitle: { color: '#D4AF37', fontSize: 13, fontWeight: '700' },
  nearbyMajlisName: { color: '#D4E2DC', fontSize: 12, marginTop: 2 },
  nearbyMajlisClose: { color: '#D4E2DC', fontSize: 16 },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#08231cff',
    borderTopWidth: 1,
    borderTopColor: 'rgba(212, 175, 55, 0.14)',
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  navIconBox: {
    marginBottom: 4,
    height: 24,
    justifyContent: 'center',
  },
  navLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  navLabelActive: {
    color: '#D4AF37',
    fontWeight: '700',
  },
  navLabelInactive: {
    color: '#6B8E7C',
  },
  activeGlowDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D4AF37',
    marginTop: 3,
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.9,
    shadowRadius: 3,
    elevation: 3,
  },
});
