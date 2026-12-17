import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from 'expo-audio';
import { FONTS } from '../theme/colors';
import { MobileUser } from './AuthScreen';
import { MobileLanguage } from '../i18n/translations';
import {
  FREE_OFFLINE_SURAH_LIMIT,
  MobileOfflineDownload,
  MobileOfflinePlan,
  OfflineDownloadLimitError,
  buildMobileOfflineDownloadKey,
  downloadMobileSurahOffline,
  loadMobileOfflineDownloads,
  recordMobileRecentRecitation,
  removeMobileOfflineDownload,
} from '../services/api';
import {
  ALL_QURAN_SURAHS,
  FAMOUS_RECITERS,
  MobileRiwayah,
  buildMobileSurahAudioUrl,
  findReciterById,
  findSurahByNumber,
  normalizeQuranSearchText,
  reciterSupportsRiwayah,
  resolveMobileReciterMoshaf,
} from '../data/quranCatalog';
import {
  ArrowBackIcon,
  CheckSmallIcon,
  CloseIcon,
  CrownProIcon,
  DownloadedCheckIcon,
  DownloadIcon,
  MobileReciterPortrait,
  OfflineCloudIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SkipNextIcon,
  SkipPrevIcon,
  TrashIcon,
} from '../components/HomeIcons';

interface OfflineScreenProps {
  lang: MobileLanguage;
  user: MobileUser;
  userPlan: MobileOfflinePlan;
  onUpgradeToPro: () => void;
  /** Provided only when opened manually via Profile -> Offline Downloads while online */
  onBack?: () => void;
  /** True when the device connection is down and Offline Mode replaces the whole app */
  isFullAppOfflineMode?: boolean;
  onRetryConnection?: () => Promise<boolean>;
  onDownloadsChanged?: (items: MobileOfflineDownload[]) => void;
}

function formatFileSizeMb(sizeBytes: number, lang: MobileLanguage): string {
  if (!sizeBytes || sizeBytes <= 0) {
    return lang === 'ar' ? 'محفوظ على الجهاز' : 'Saved on device';
  }
  const mb = sizeBytes / (1024 * 1024);
  if (mb < 1) {
    const kb = Math.max(1, Math.round(sizeBytes / 1024));
    return lang === 'ar' ? `${kb} ك.ب` : `${kb} KB`;
  }
  return lang === 'ar' ? `${mb.toFixed(1)} م.ب` : `${mb.toFixed(1)} MB`;
}

export const OfflineScreen: React.FC<OfflineScreenProps> = ({
  lang,
  user,
  userPlan,
  onUpgradeToPro,
  onBack,
  isFullAppOfflineMode = false,
  onRetryConnection,
  onDownloadsChanged,
}) => {
  const isRtl = lang === 'ar';
  const isPro = userPlan === 'pro' || Boolean(user.isPro);

  const [downloads, setDownloads] = useState<MobileOfflineDownload[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCheckingConnection, setIsCheckingConnection] =
    useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  // Local Offline Audio Player (plays local `file://` URIs without internet)
  const offlinePlayer = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(offlinePlayer);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  // Download New Surah Bottom Sheet
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [pickerTab, setPickerTab] = useState<'surah' | 'reciter'>('surah');
  const [selectedRiwayah, setSelectedRiwayah] = useState<MobileRiwayah>('hafs');
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(18);
  const [selectedReciterId, setSelectedReciterId] = useState<string>(
    FAMOUS_RECITERS[0].id
  );
  const [surahSearch, setSurahSearch] = useState<string>('');
  const [reciterSearch, setReciterSearch] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState<boolean>(false);

  // Pro Upgrade Prompt Modal (triggered when Free user hits 3-Surah limit or taps Upgrade)
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);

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
    setIsLoading(true);
    loadMobileOfflineDownloads(user.id)
      .then((items) => {
        if (!cancelled) {
          setDownloads(items);
          onDownloadsChanged?.(items);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
      toastAnimRef.current?.stop();
      try {
        offlinePlayer.pause();
      } catch {
        // Ignore cleanup pause error
      }
    };
  }, [user.id]);

  // Auto-advance to next downloaded Surah when current track finishes
  useEffect(() => {
    if (!playerStatus.didJustFinish || !playingKey) return;
    const currentIdx = downloads.findIndex((d) => d.key === playingKey);
    if (currentIdx !== -1 && currentIdx + 1 < downloads.length) {
      void handlePlayOfflineItem(downloads[currentIdx + 1]);
    } else {
      setPlayingKey(null);
    }
  }, [playerStatus.didJustFinish]);

  const showToast = (msg: string) => {
    toastAnimRef.current?.stop();
    setToastMessage(msg);
    toastOpacity.setValue(0);

    const sequence = Animated.sequence([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.delay(2200),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 550,
        useNativeDriver: true,
      }),
    ]);
    toastAnimRef.current = sequence;
    sequence.start(({ finished }) => {
      if (finished) {
        setToastMessage((prev) => (prev === msg ? null : prev));
      }
    });
  };

  const activePlayingItem = useMemo(
    () => downloads.find((d) => d.key === playingKey) || null,
    [downloads, playingKey]
  );

  const audioProgressPercent = useMemo(() => {
    const dur = playerStatus.duration;
    const cur = playerStatus.currentTime;
    if (!dur || dur <= 0) return 0;
    return Math.min(100, Math.max(0, (cur / dur) * 100));
  }, [playerStatus.currentTime, playerStatus.duration]);

  const totalStorageBytes = useMemo(
    () => downloads.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [downloads]
  );

  const downloadedKeysSet = useMemo(
    () => new Set(downloads.map((d) => d.key)),
    [downloads]
  );

  const handlePlayOfflineItem = async (item: MobileOfflineDownload) => {
    if (playingKey === item.key) {
      try {
        if (playerStatus.playing) {
          offlinePlayer.pause();
        } else {
          offlinePlayer.play();
        }
      } catch {
        // Ignore transient player error
      }
      return;
    }

    setPlayingKey(item.key);
    try {
      offlinePlayer.replace({
        uri: item.localUri,
        name: `Surah ${item.surahNameEn}`,
      });
      offlinePlayer.play();
      await recordMobileRecentRecitation(user.id, {
        surahNumber: item.surahNumber,
        reciterId: item.reciterMp3Id,
        moshafId: item.moshafId,
        title: item.surahNameEn,
        reciterName: item.reciterNameEn,
        audioUrl: item.localUri,
      });
    } catch {
      setPlayingKey(null);
      showToast(
        lang === 'ar'
          ? 'تعذر تشغيل الملف الصوتي المحفوظ.'
          : 'Unable to play the downloaded audio file.'
      );
    }
  };

  const handleSkipOffline = (direction: -1 | 1) => {
    if (downloads.length === 0) return;
    const currentIdx = downloads.findIndex((d) => d.key === playingKey);
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + direction + downloads.length) % downloads.length;
    void handlePlayOfflineItem(downloads[nextIdx]);
  };

  const handleDeleteDownload = async (item: MobileOfflineDownload) => {
    if (playingKey === item.key) {
      try {
        offlinePlayer.pause();
      } catch {
        // Ignore pause error
      }
      setPlayingKey(null);
    }
    const remaining = await removeMobileOfflineDownload(user.id, item.key);
    setDownloads(remaining);
    onDownloadsChanged?.(remaining);
    showToast(
      lang === 'ar'
        ? `تم حذف سورة ${item.surahNameAr} من التحميلات`
        : `Removed Surah ${item.surahNameEn} from offline downloads`
    );
  };

  const handleOpenAddSurahSheet = () => {
    if (!isPro && downloads.length >= FREE_OFFLINE_SURAH_LIMIT) {
      setIsUpgradeModalOpen(true);
      return;
    }
    setSurahSearch('');
    setReciterSearch('');
    setPickerTab('surah');
    setIsAddModalOpen(true);
  };

  const handleSelectRiwayahInPicker = (nextRiwayah: MobileRiwayah) => {
    setSelectedRiwayah(nextRiwayah);
    const currentRec = findReciterById(selectedReciterId);
    if (!currentRec || !reciterSupportsRiwayah(currentRec, nextRiwayah)) {
      const firstSupported = FAMOUS_RECITERS.find((r) =>
        reciterSupportsRiwayah(r, nextRiwayah)
      );
      if (firstSupported) {
        setSelectedReciterId(firstSupported.id);
      }
    }
  };

  const selectedReciterObj = useMemo(
    () => findReciterById(selectedReciterId) || FAMOUS_RECITERS[0],
    [selectedReciterId]
  );

  const selectedSurahObj = useMemo(
    () => findSurahByNumber(selectedSurahNum) || ALL_QURAN_SURAHS[0],
    [selectedSurahNum]
  );

  const filteredPickerSurahs = useMemo(() => {
    const q = normalizeQuranSearchText(surahSearch)
      .replace(/^(surah|surat|سوره)\s+/i, '')
      .trim();
    if (!q) return ALL_QURAN_SURAHS;
    return ALL_QURAN_SURAHS.filter((s) => {
      if (String(s.number) === q) return true;
      return (
        normalizeQuranSearchText(s.nameEn).includes(q) ||
        normalizeQuranSearchText(s.nameAr).includes(q)
      );
    });
  }, [surahSearch]);

  const filteredPickerReciters = useMemo(() => {
    const supported = FAMOUS_RECITERS.filter((r) =>
      reciterSupportsRiwayah(r, selectedRiwayah)
    );
    const q = normalizeQuranSearchText(reciterSearch);
    if (!q) return supported;
    return supported.filter(
      (r) =>
        normalizeQuranSearchText(r.nameEn).includes(q) ||
        normalizeQuranSearchText(r.nameAr).includes(q)
    );
  }, [reciterSearch, selectedRiwayah]);

  const candidateDownloadKey = buildMobileOfflineDownloadKey(
    selectedReciterObj.id,
    selectedRiwayah,
    selectedSurahObj.number
  );
  const isCandidateAlreadySaved = downloadedKeysSet.has(candidateDownloadKey);

  const handleConfirmDownload = async () => {
    if (isDownloading) return;
    if (isCandidateAlreadySaved) {
      setIsAddModalOpen(false);
      showToast(
        lang === 'ar'
          ? 'هذه السورة محمّلة بالفعل للاستماع بدون إنترنت'
          : 'This Surah is already downloaded for offline listening'
      );
      return;
    }

    if (!isPro && downloads.length >= FREE_OFFLINE_SURAH_LIMIT) {
      setIsAddModalOpen(false);
      setIsUpgradeModalOpen(true);
      return;
    }

    const remoteUrl = buildMobileSurahAudioUrl(
      selectedReciterObj,
      selectedRiwayah,
      selectedSurahObj.number
    );
    if (!remoteUrl) {
      showToast(
        lang === 'ar'
          ? 'هذه الرواية غير متوفرة لهذا القارئ'
          : 'Selected Riwayah is unavailable for this reciter'
      );
      return;
    }

    const target = resolveMobileReciterMoshaf(
      selectedReciterObj,
      selectedRiwayah
    );

    setIsDownloading(true);
    try {
      const result = await downloadMobileSurahOffline({
        userId: user.id,
        isPro,
        surahNumber: selectedSurahObj.number,
        surahNameEn: selectedSurahObj.nameEn,
        surahNameAr: selectedSurahObj.nameAr,
        reciterCatalogId: selectedReciterObj.id,
        reciterMp3Id: target.reciterId,
        moshafId: target.moshafId,
        reciterNameEn: selectedReciterObj.nameEn,
        reciterNameAr: selectedReciterObj.nameAr,
        riwayah: target.riwayah,
        remoteAudioUrl: remoteUrl,
      });
      setDownloads(result.allDownloads);
      onDownloadsChanged?.(result.allDownloads);
      setIsAddModalOpen(false);
      showToast(
        lang === 'ar'
          ? `تم تحميل سورة ${selectedSurahObj.nameAr} للاستماع بدون إنترنت`
          : `Downloaded Surah ${selectedSurahObj.nameEn} for offline listening`
      );
    } catch (err) {
      if (err instanceof OfflineDownloadLimitError) {
        setIsAddModalOpen(false);
        setIsUpgradeModalOpen(true);
      } else {
        showToast(
          lang === 'ar'
            ? 'تعذر التحميل — تحقق من اتصالك بالإنترنت وحاول مجدداً'
            : 'Download failed — check your connection and try again'
        );
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRetryPress = async () => {
    if (!onRetryConnection || isCheckingConnection) return;
    setIsCheckingConnection(true);
    try {
      const online = await onRetryConnection();
      if (!online) {
        showToast(
          lang === 'ar'
            ? 'لا يزال الاتصال مقطوعاً — استمتع بسورك المحمّلة'
            : 'Still offline — your downloaded Surahs are ready to play'
        );
      }
    } finally {
      setIsCheckingConnection(false);
    }
  };

  const quotaUsed = Math.min(downloads.length, FREE_OFFLINE_SURAH_LIMIT);
  const quotaRatio = Math.min(1, downloads.length / FREE_OFFLINE_SURAH_LIMIT);

  return (
    <View style={styles.screen}>
      {/* Top Bar */}
      <View style={[styles.topBar, isRtl && styles.rtlRow]}>
        {isFullAppOfflineMode || !onBack ? (
          <View style={[styles.offlineModeBadge, isRtl && styles.rtlRow]}>
            <View style={styles.offlineRedDot} />
            <Text style={styles.offlineModeBadgeText}>
              {lang === 'ar' ? 'وضع عدم الاتصال' : 'Offline Mode'}
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.backBtn, isRtl && styles.rtlRow]}
            onPress={onBack}
            activeOpacity={0.8}
          >
            <View style={isRtl ? styles.rtlFlip : undefined}>
              <ArrowBackIcon size={18} color="#D4AF37" />
            </View>
            <Text style={styles.backBtnText}>
              {lang === 'ar' ? 'رجوع' : 'Back'}
            </Text>
          </TouchableOpacity>
        )}

        <Text style={styles.topBarTitle}>
          {lang === 'ar' ? 'التحميلات' : 'Offline Downloads'}
        </Text>

        {isFullAppOfflineMode ? (
          <TouchableOpacity
            style={[styles.retryConnBtn, isRtl && styles.rtlRow]}
            onPress={() => void handleRetryPress()}
            disabled={isCheckingConnection}
            activeOpacity={0.85}
          >
            {isCheckingConnection ? (
              <ActivityIndicator size="small" color="#D4AF37" />
            ) : (
              <Text style={styles.retryConnBtnText}>
                {lang === 'ar' ? 'إعادة الاتصال' : 'Reconnect'}
              </Text>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.addSurahTopBtn, isRtl && styles.rtlRow]}
            onPress={handleOpenAddSurahSheet}
            activeOpacity={0.85}
          >
            <PlusIcon size={15} color="#0A221C" />
            <Text style={styles.addSurahTopBtnText}>
              {lang === 'ar' ? 'تحميل' : 'Add'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isFullAppOfflineMode && (
        <View style={[styles.offlineNoticeStrip, isRtl && styles.rtlRow]}>
          <OfflineCloudIcon size={16} color="#F0CE63" />
          <Text
            style={[
              styles.offlineNoticeText,
              isRtl ? styles.alignRtlText : styles.alignLtrText,
            ]}
          >
            {lang === 'ar'
              ? 'الاتصال بالإنترنت مقطوع — يظهر الآن وضع التحميلات فقط وسيعود التطبيق تلقائياً فور عودة الاتصال.'
              : 'Connection is down — showing your Offline Downloads only. The app will restore automatically when back online.'}
          </Text>
        </View>
      )}

      {/* Plan & Quota Summary Strip */}
      <View style={styles.quotaSection}>
        <View style={[styles.quotaTopRow, isRtl && styles.rtlRow]}>
          <View style={[styles.planTagGroup, isRtl && styles.rtlRow]}>
            <CrownProIcon
              size={16}
              color={isPro ? '#F0CE63' : '#8A9E96'}
            />
            <Text style={[styles.planBadgeTitle, isPro && styles.planProText]}>
              {isPro
                ? lang === 'ar'
                  ? 'اشتراك Pro مفعل • تحميل غير محدود'
                  : 'Pro Member • Unlimited Downloads'
                : lang === 'ar'
                  ? `الخطة المجانية • ${quotaUsed} من ${FREE_OFFLINE_SURAH_LIMIT} سور`
                  : `Free Plan • ${quotaUsed} of ${FREE_OFFLINE_SURAH_LIMIT} Surahs`}
            </Text>
          </View>

          {!isPro ? (
            <TouchableOpacity
              style={styles.upgradeSmallBtn}
              onPress={() => setIsUpgradeModalOpen(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.upgradeSmallBtnText}>
                {lang === 'ar' ? 'ترقية إلى Pro' : 'Go Pro'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.storageMetaText}>
              {downloads.length}{' '}
              {lang === 'ar' ? 'سور' : downloads.length === 1 ? 'Surah' : 'Surahs'}{' '}
              • {formatFileSizeMb(totalStorageBytes, lang)}
            </Text>
          )}
        </View>

        {!isPro && (
          <>
            <View style={styles.quotaTrack}>
              <View
                style={[
                  styles.quotaFill,
                  { width: `${Math.round(quotaRatio * 100)}%` },
                  downloads.length >= FREE_OFFLINE_SURAH_LIMIT &&
                    styles.quotaFillFull,
                ]}
              />
            </View>
            <Text
              style={[
                styles.quotaHintText,
                isRtl ? styles.alignRtlText : styles.alignLtrText,
              ]}
            >
              {downloads.length >= FREE_OFFLINE_SURAH_LIMIT
                ? lang === 'ar'
                  ? 'وصلت إلى الحد الأقصى (٣ سور). احذف سورة أو قم بالترقية إلى Pro لتحميل عدد غير محدود من السور.'
                  : 'You reached the 3-Surah free limit. Delete a Surah or upgrade to Pro for unlimited downloads.'
                : lang === 'ar'
                  ? `يمكنك تحميل ${FREE_OFFLINE_SURAH_LIMIT - downloads.length} سور إضافية مجاناً، أو الترقية إلى Pro لتحميل المصحف كاملاً.`
                  : `${FREE_OFFLINE_SURAH_LIMIT - downloads.length} free download${
                      FREE_OFFLINE_SURAH_LIMIT - downloads.length === 1 ? '' : 's'
                    } left — upgrade to Pro for unlimited Surahs.`}
            </Text>
          </>
        )}
      </View>

      {/* Single-Page Downloads List */}
      {isLoading ? (
        <View style={styles.centerEmptyBox}>
          <ActivityIndicator size="large" color="#D4AF37" />
        </View>
      ) : downloads.length === 0 ? (
        <View style={styles.centerEmptyBox}>
          <View style={styles.emptyIconCircle}>
            <OfflineCloudIcon size={32} color="#D4AF37" />
          </View>
          <Text style={styles.emptyTitle}>
            {lang === 'ar'
              ? 'لا توجد سور محمّلة بعد'
              : 'No Offline Downloads Yet'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {isFullAppOfflineMode
              ? lang === 'ar'
                ? 'الاتصال مقطوع حالياً ولم تقم بتحميل أي سورة مسبقاً. عند عودة الإنترنت، حمّل سورك من حسابك ← التحميلات.'
                : 'Your connection is down and no Surahs were downloaded beforehand. Once back online, download Surahs from Profile → Offline Downloads.'
              : lang === 'ar'
                ? 'حمّل سورك المفضلة للاستماع إليها في أي وقت بدون اتصال بالإنترنت.'
                : 'Download your favorite Surahs here to listen anytime without an internet connection.'}
          </Text>
          {isFullAppOfflineMode ? (
            <TouchableOpacity
              style={[styles.primaryCtaBtn, isRtl && styles.rtlRow]}
              onPress={() => void handleRetryPress()}
              disabled={isCheckingConnection}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryCtaBtnText}>
                {lang === 'ar' ? 'التحقق من الاتصال' : 'Retry Connection'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.primaryCtaBtn, isRtl && styles.rtlRow]}
              onPress={handleOpenAddSurahSheet}
              activeOpacity={0.85}
            >
              <DownloadIcon size={17} color="#0A221C" />
              <Text style={styles.primaryCtaBtnText}>
                {lang === 'ar' ? 'تحميل سورة الآن' : 'Download a Surah'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {downloads.map((item) => {
            const isThisPlaying =
              playingKey === item.key && playerStatus.playing;
            const reciterCatalog = findReciterById(item.reciterCatalogId);
            const riwayahText =
              item.riwayah === 'warsh'
                ? lang === 'ar'
                  ? 'ورش عن نافع'
                  : "Warsh 'an Nafi'"
                : lang === 'ar'
                  ? 'حفص عن عاصم'
                  : "Hafs 'an 'Asim";

            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.downloadRow,
                  isRtl && styles.rtlRow,
                  isThisPlaying && styles.downloadRowPlaying,
                ]}
                onPress={() => void handlePlayOfflineItem(item)}
                activeOpacity={0.82}
              >
                <View
                  style={[styles.downloadRowLeft, isRtl && styles.rtlRow]}
                >
                  {reciterCatalog ? (
                    <View style={styles.reciterThumbBox}>
                      <MobileReciterPortrait
                        imageUrl={reciterCatalog.imageUrl}
                        portraitStyle={reciterCatalog.portraitStyle}
                        size={44}
                      />
                    </View>
                  ) : (
                    <View style={styles.surahNumBox}>
                      <Text style={styles.surahNumBoxText}>
                        {item.surahNumber}
                      </Text>
                    </View>
                  )}

                  <View
                    style={[
                      styles.downloadTextCol,
                      isRtl ? styles.alignRtl : styles.alignLtr,
                    ]}
                  >
                    <View
                      style={[styles.titleWithBadgeRow, isRtl && styles.rtlRow]}
                    >
                      <Text style={styles.downloadSurahTitle} numberOfLines={1}>
                        {lang === 'ar'
                          ? `سورة ${item.surahNameAr}`
                          : `${item.surahNumber}. Surah ${item.surahNameEn}`}
                      </Text>
                      <DownloadedCheckIcon size={14} color="#2DD4BF" />
                    </View>

                    <Text style={styles.downloadReciterSub} numberOfLines={1}>
                      {lang === 'ar' ? item.reciterNameAr : item.reciterNameEn}
                    </Text>

                    <Text style={styles.downloadMetaTiny} numberOfLines={1}>
                      {riwayahText} • {formatFileSizeMb(item.sizeBytes, lang)}
                    </Text>
                  </View>
                </View>

                <View
                  style={[styles.downloadRowActions, isRtl && styles.rtlRow]}
                >
                  <TouchableOpacity
                    style={[
                      styles.playCircleBtn,
                      isThisPlaying && styles.playCircleBtnActive,
                    ]}
                    onPress={() => void handlePlayOfflineItem(item)}
                    activeOpacity={0.85}
                  >
                    {isThisPlaying ? (
                      <PauseIcon size={14} color="#061713" />
                    ) : (
                      <PlayIcon size={14} color="#F0CE63" />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteIconBtn}
                    onPress={() => void handleDeleteDownload(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    activeOpacity={0.75}
                  >
                    <TrashIcon size={17} color="#E06D6D" />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Offline Mini Player Footer */}
      {activePlayingItem && (
        <View style={[styles.miniPlayerFooter, isRtl && styles.rtlRow]}>
          <View style={[styles.miniControlsGroup, isRtl && styles.rtlRow]}>
            <TouchableOpacity
              onPress={() => handleSkipOffline(-1)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <SkipPrevIcon size={17} color="#D4AF37" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.miniPlayBtn}
              onPress={() => void handlePlayOfflineItem(activePlayingItem)}
              activeOpacity={0.85}
            >
              {playerStatus.playing ? (
                <PauseIcon size={15} color="#061713" />
              ) : (
                <PlayIcon size={15} color="#061713" />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleSkipOffline(1)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <SkipNextIcon size={17} color="#D4AF37" />
            </TouchableOpacity>
          </View>

          <View style={styles.miniInfoCol}>
            <View style={[styles.miniTopLine, isRtl && styles.rtlRow]}>
              <Text style={styles.miniTitleText} numberOfLines={1}>
                {lang === 'ar'
                  ? `سورة ${activePlayingItem.surahNameAr} — ${activePlayingItem.reciterNameAr}`
                  : `Surah ${activePlayingItem.surahNameEn} — ${activePlayingItem.reciterNameEn}`}
              </Text>
              <Text style={styles.miniOfflineTag}>
                {lang === 'ar' ? 'بدون إنترنت' : 'OFFLINE'}
              </Text>
            </View>
            <View style={styles.miniProgressTrack}>
              <View
                style={[
                  styles.miniProgressFill,
                  { width: `${Math.max(4, audioProgressPercent)}%` },
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* Bottom Floating Toast That Fades Away Smoothly */}
      {toastMessage && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toastBanner,
            activePlayingItem && styles.toastBannerAboveMiniPlayer,
            { opacity: toastOpacity },
          ]}
        >
          <Text style={styles.toastBannerText}>{toastMessage}</Text>
        </Animated.View>
      )}

      {/* ================= ADD / DOWNLOAD SURAH MODAL ================= */}
      <Modal
        visible={isAddModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!isDownloading) setIsAddModalOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => {
              if (!isDownloading) setIsAddModalOpen(false);
            }}
          />
          <View style={styles.pickerSheet}>
            <View style={styles.sheetHandle} />

            <View style={[styles.sheetHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.sheetTitle}>
                {lang === 'ar'
                  ? 'تحميل سورة للاستماع بدون إنترنت'
                  : 'Download Surah for Offline Mode'}
              </Text>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                disabled={isDownloading}
                onPress={() => setIsAddModalOpen(false)}
              >
                <CloseIcon size={19} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            {/* Riwayah Selector */}
            <View style={[styles.riwayahRow, isRtl && styles.rtlRow]}>
              <Text style={styles.riwayahLabel}>
                {lang === 'ar' ? 'الرواية:' : 'Riwayah:'}
              </Text>
              <View style={[styles.riwayahPills, isRtl && styles.rtlRow]}>
                {(['hafs', 'warsh'] as const).map((riw) => {
                  const active = selectedRiwayah === riw;
                  return (
                    <TouchableOpacity
                      key={riw}
                      style={[
                        styles.riwayahPill,
                        active && styles.riwayahPillActive,
                      ]}
                      onPress={() => handleSelectRiwayahInPicker(riw)}
                    >
                      <Text
                        style={[
                          styles.riwayahPillText,
                          active && styles.riwayahPillTextActive,
                        ]}
                      >
                        {riw === 'hafs'
                          ? lang === 'ar'
                            ? 'حفص عن عاصم'
                            : "Hafs 'an 'Asim"
                          : lang === 'ar'
                            ? 'ورش عن نافع'
                            : "Warsh 'an Nafi'"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Tabs: Surah vs Reciter */}
            <View style={[styles.pickerTabsRow, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={[
                  styles.pickerTabBtn,
                  pickerTab === 'surah' && styles.pickerTabBtnActive,
                ]}
                onPress={() => setPickerTab('surah')}
              >
                <Text
                  style={[
                    styles.pickerTabBtnText,
                    pickerTab === 'surah' && styles.pickerTabBtnTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {lang === 'ar'
                    ? `السورة: ${selectedSurahObj.nameAr}`
                    : `Surah: ${selectedSurahObj.nameEn}`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.pickerTabBtn,
                  pickerTab === 'reciter' && styles.pickerTabBtnActive,
                ]}
                onPress={() => setPickerTab('reciter')}
              >
                <Text
                  style={[
                    styles.pickerTabBtnText,
                    pickerTab === 'reciter' && styles.pickerTabBtnTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {lang === 'ar'
                    ? `القارئ: ${selectedReciterObj.nameAr}`
                    : `Qari: ${selectedReciterObj.nameEn}`}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Search Filter */}
            <View style={[styles.pickerSearchBox, isRtl && styles.rtlRow]}>
              <SearchIcon size={16} color="#6B8E7C" />
              <TextInput
                style={[
                  styles.pickerSearchInput,
                  isRtl ? styles.alignRtlText : styles.alignLtrText,
                ]}
                maxLength={60}
                value={pickerTab === 'surah' ? surahSearch : reciterSearch}
                onChangeText={(txt) => {
                  const clean = txt.replace(/[\u0000-\u001F\u007F]/g, '');
                  if (pickerTab === 'surah') setSurahSearch(clean);
                  else setReciterSearch(clean);
                }}
                placeholder={
                  pickerTab === 'surah'
                    ? lang === 'ar'
                      ? 'ابحث عن سورة...'
                      : 'Search Surahs (1–114)...'
                    : lang === 'ar'
                      ? 'ابحث عن قارئ...'
                      : 'Search Reciters...'
                }
                placeholderTextColor="#6B8E7C"
              />
            </View>

            {/* List */}
            <ScrollView
              style={styles.pickerScroll}
              contentContainerStyle={styles.pickerScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {pickerTab === 'surah'
                ? filteredPickerSurahs.map((s) => {
                    const isSelected = s.number === selectedSurahNum;
                    const itemKey = buildMobileOfflineDownloadKey(
                      selectedReciterObj.id,
                      selectedRiwayah,
                      s.number
                    );
                    const alreadySaved = downloadedKeysSet.has(itemKey);
                    return (
                      <TouchableOpacity
                        key={s.number}
                        style={[
                          styles.pickerRow,
                          isRtl && styles.rtlRow,
                          isSelected && styles.pickerRowSelected,
                        ]}
                        onPress={() => setSelectedSurahNum(s.number)}
                      >
                        <View
                          style={[
                            styles.surahNumBox,
                            isSelected && styles.surahNumBoxSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.surahNumBoxText,
                              isSelected && styles.surahNumBoxTextSelected,
                            ]}
                          >
                            {s.number}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.downloadTextCol,
                            isRtl ? styles.alignRtl : styles.alignLtr,
                          ]}
                        >
                          <Text style={styles.pickerPrimaryText}>
                            {lang === 'ar'
                              ? `سورة ${s.nameAr}`
                              : `Surah ${s.nameEn}`}
                          </Text>
                          <Text style={styles.pickerSecondaryText}>
                            {s.ayahsCount} {lang === 'ar' ? 'آية' : 'Ayahs'}
                            {alreadySaved
                              ? lang === 'ar'
                                ? ' • محمّلة'
                                : ' • Downloaded'
                              : ''}
                          </Text>
                        </View>
                        {alreadySaved ? (
                          <DownloadedCheckIcon size={18} color="#2DD4BF" />
                        ) : isSelected ? (
                          <View style={styles.selectedDot}>
                            <CheckSmallIcon size={14} color="#0A221C" />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                : filteredPickerReciters.map((rec) => {
                    const isSelected = rec.id === selectedReciterId;
                    return (
                      <TouchableOpacity
                        key={rec.id}
                        style={[
                          styles.pickerRow,
                          isRtl && styles.rtlRow,
                          isSelected && styles.pickerRowSelected,
                        ]}
                        onPress={() => setSelectedReciterId(rec.id)}
                      >
                        <View style={styles.reciterThumbBoxSmall}>
                          <MobileReciterPortrait
                            imageUrl={rec.imageUrl}
                            portraitStyle={rec.portraitStyle}
                            size={36}
                          />
                        </View>
                        <View
                          style={[
                            styles.downloadTextCol,
                            isRtl ? styles.alignRtl : styles.alignLtr,
                          ]}
                        >
                          <Text style={styles.pickerPrimaryText}>
                            {lang === 'ar' ? rec.nameAr : rec.nameEn}
                          </Text>
                          <Text style={styles.pickerSecondaryText}>
                            {lang === 'ar' ? rec.originAr : rec.originEn}
                          </Text>
                        </View>
                        {isSelected && (
                          <View style={styles.selectedDot}>
                            <CheckSmallIcon size={14} color="#0A221C" />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
            </ScrollView>

            {/* Confirm Download Button */}
            <TouchableOpacity
              style={[
                styles.confirmDownloadBtn,
                isRtl && styles.rtlRow,
                (isDownloading || isCandidateAlreadySaved) &&
                  styles.confirmDownloadBtnDisabled,
              ]}
              disabled={isDownloading}
              onPress={() => void handleConfirmDownload()}
              activeOpacity={0.85}
            >
              {isDownloading ? (
                <>
                  <ActivityIndicator size="small" color="#0A221C" />
                  <Text style={styles.confirmDownloadBtnText}>
                    {lang === 'ar'
                      ? 'جاري تحميل السورة...'
                      : 'Downloading Surah...'}
                  </Text>
                </>
              ) : isCandidateAlreadySaved ? (
                <>
                  <DownloadedCheckIcon size={17} color="#0A221C" />
                  <Text style={styles.confirmDownloadBtnText}>
                    {lang === 'ar'
                      ? 'محمّلة بالفعل على جهازك'
                      : 'Already Downloaded'}
                  </Text>
                </>
              ) : (
                <>
                  <DownloadIcon size={17} color="#0A221C" />
                  <Text style={styles.confirmDownloadBtnText}>
                    {lang === 'ar'
                      ? `تحميل سورة ${selectedSurahObj.nameAr}`
                      : `Download Surah ${selectedSurahObj.nameEn}`}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ================= PRO UPGRADE MODAL (3-SURAH LIMIT GATE) ================= */}
      <Modal
        visible={isUpgradeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsUpgradeModalOpen(false)}
      >
        <View style={styles.upgradeBackdrop}>
          <View style={styles.upgradeCard}>
            <View style={styles.upgradeCrownCircle}>
              <CrownProIcon size={28} color="#F0CE63" />
            </View>

            <Text style={styles.upgradeTitle}>
              {lang === 'ar'
                ? 'ترقية إلى Quran Room Pro'
                : 'Upgrade to Quran Room Pro'}
            </Text>

            <Text style={styles.upgradeDesc}>
              {lang === 'ar'
                ? `تتيح الخطة المجانية تحميل ${FREE_OFFLINE_SURAH_LIMIT} سور فقط للاستماع بدون إنترنت. اشترك في خطة Pro المدفوعة لتحميل عدد غير محدود من السور بجميع الروايات.`
                : `Free accounts can save up to ${FREE_OFFLINE_SURAH_LIMIT} Surahs offline. Upgrade to our paid Pro plan to download unlimited Surahs across all reciters and Riwayat.`}
            </Text>

            <View style={styles.upgradePerksList}>
              {[
                lang === 'ar'
                  ? 'تحميل غير محدود لجميع سور القرآن الكريم (١١٤ سورة)'
                  : 'Unlimited offline Surah downloads (all 114 Surahs)',
                lang === 'ar'
                  ? 'استماع كامل بدون إنترنت بروايتي حفص وورش'
                  : 'Full offline playback in both Hafs & Warsh Riwayat',
                lang === 'ar'
                  ? 'دعم استمرار وتطوير منصة غرفة القرآن'
                  : 'Directly supports the Quran Room sanctuary',
              ].map((perk) => (
                <View
                  key={perk}
                  style={[styles.upgradePerkRow, isRtl && styles.rtlRow]}
                >
                  <DownloadedCheckIcon size={16} color="#2DD4BF" />
                  <Text
                    style={[
                      styles.upgradePerkText,
                      isRtl ? styles.alignRtlText : styles.alignLtrText,
                    ]}
                  >
                    {perk}
                  </Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.activateProBtn, isRtl && styles.rtlRow]}
              onPress={() => {
                onUpgradeToPro();
                setIsUpgradeModalOpen(false);
                showToast(
                  lang === 'ar'
                    ? 'تم تفعيل اشتراك Pro — يمكنك الآن تحميل سور غير محدودة!'
                    : 'Pro plan activated — unlimited offline downloads unlocked!'
                );
              }}
              activeOpacity={0.85}
            >
              <CrownProIcon size={17} color="#061713" />
              <Text style={styles.activateProBtnText}>
                {lang === 'ar'
                  ? 'الترقية إلى Pro (تحميل غير محدود)'
                  : 'Upgrade to Pro — Unlimited Surahs'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.upgradeLaterBtn}
              onPress={() => setIsUpgradeModalOpen(false)}
            >
              <Text style={styles.upgradeLaterBtnText}>
                {lang === 'ar' ? 'ليس الآن' : 'Not Now'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A221C',
  },
  rtlRow: {
    flexDirection: 'row-reverse',
  },
  rtlFlip: {
    transform: [{ scaleX: -1 }],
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

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 14 : 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: '#133A30',
  },
  backBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#D4AF37',
  },
  topBarTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 17.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  addSurahTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 18,
  },
  addSurahTopBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A221C',
  },
  offlineModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(248, 113, 113, 0.14)',
  },
  offlineRedDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#F87171',
  },
  offlineModeBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FCA5A5',
  },
  retryConnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 78,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#133A30',
  },
  retryConnBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '800',
    color: '#D4AF37',
  },
  offlineNoticeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#0D2B23',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  offlineNoticeText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#C9D6D0',
    lineHeight: 17,
  },

  toastBanner: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: Platform.OS === 'ios' ? 28 : 22,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#17483A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 40,
  },
  toastBannerAboveMiniPlayer: {
    bottom: Platform.OS === 'ios' ? 84 : 76,
  },
  toastBannerText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#F8F5EE',
    textAlign: 'center',
  },

  quotaSection: {
    backgroundColor: '#10332A',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  quotaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  planTagGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  planBadgeTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#E6ECE9',
  },
  planProText: {
    color: '#F0CE63',
  },
  storageMetaText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '600',
    color: '#9CB2A9',
  },
  upgradeSmallBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 14,
  },
  upgradeSmallBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '800',
    color: '#061713',
  },
  quotaTrack: {
    height: 6,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  quotaFill: {
    height: '100%',
    backgroundColor: '#2DD4BF',
    borderRadius: 3,
  },
  quotaFillFull: {
    backgroundColor: '#D4AF37',
  },
  quotaHintText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    lineHeight: 17,
  },

  centerEmptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#133A30',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    color: '#8A9E96',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 22,
  },
  primaryCtaBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '800',
    color: '#0A221C',
  },

  /* Full-Width Square Rectangular Download Rows (No Rounded Corners / No Golden Border) */
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
    gap: 2,
  },
  downloadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#133A30',
    borderRadius: 0,
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    gap: 12,
  },
  downloadRowPlaying: {
    backgroundColor: '#1B5243',
  },
  downloadRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  reciterThumbBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#071914',
  },
  reciterThumbBoxSmall: {
    width: 36,
    height: 36,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#071914',
  },
  surahNumBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#071914',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahNumBoxSelected: {
    backgroundColor: '#D4AF37',
  },
  surahNumBoxText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#D4AF37',
  },
  surahNumBoxTextSelected: {
    color: '#061713',
  },
  downloadTextCol: {
    flex: 1,
  },
  titleWithBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downloadSurahTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  downloadReciterSub: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#C9D6D0',
    marginTop: 1,
  },
  downloadMetaTiny: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
    marginTop: 2,
  },
  downloadRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircleBtnActive: {
    backgroundColor: '#D4AF37',
  },
  deleteIconBtn: {
    padding: 5,
  },

  /* Mini Player */
  miniPlayerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#071914',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  miniControlsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniInfoCol: {
    flex: 1,
    gap: 6,
  },
  miniTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  miniTitleText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  miniOfflineTag: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '800',
    color: '#2DD4BF',
    letterSpacing: 0.5,
  },
  miniProgressTrack: {
    height: 5,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  miniProgressFill: {
    height: '100%',
    backgroundColor: '#D4AF37',
    borderRadius: 3,
  },

  /* Add Surah Bottom Sheet */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#133A30',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    height: '88%',
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  sheetTitle: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 16.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  riwayahRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#091E18',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
    gap: 8,
  },
  riwayahLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4E2DC',
  },
  riwayahPills: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  riwayahPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#0E2921',
    alignItems: 'center',
  },
  riwayahPillActive: {
    backgroundColor: '#D4AF37',
  },
  riwayahPillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#8A9E96',
  },
  riwayahPillTextActive: {
    color: '#061713',
  },
  pickerTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#0A221C',
    borderRadius: 12,
    padding: 4,
    marginBottom: 10,
    gap: 6,
  },
  pickerTabBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  pickerTabBtnActive: {
    backgroundColor: '#1B5243',
  },
  pickerTabBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#8A9E96',
  },
  pickerTabBtnTextActive: {
    color: '#F0CE63',
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A221C',
    borderRadius: 14,
    height: 42,
    paddingHorizontal: 12,
    marginBottom: 10,
    gap: 8,
  },
  pickerSearchInput: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#FFFFFF',
    height: '100%',
  },
  pickerScroll: {
    flex: 1,
    marginHorizontal: -20,
    marginBottom: 12,
  },
  pickerScrollContent: {
    gap: 2,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E2821',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    gap: 12,
  },
  pickerRowSelected: {
    backgroundColor: '#17483A',
  },
  pickerPrimaryText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pickerSecondaryText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    marginTop: 1,
  },
  selectedDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D4AF37',
    paddingVertical: 13,
    borderRadius: 14,
  },
  confirmDownloadBtnDisabled: {
    opacity: 0.72,
  },
  confirmDownloadBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '800',
    color: '#0A221C',
  },

  /* Upgrade Modal */
  upgradeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 13, 10, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  upgradeCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#123A2F',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  upgradeCrownCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  upgradeTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
  },
  upgradeDesc: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    color: '#B8CCC3',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  upgradePerksList: {
    width: '100%',
    backgroundColor: '#0A221C',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginBottom: 18,
  },
  upgradePerkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  upgradePerkText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#E6ECE9',
  },
  activateProBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D4AF37',
    paddingVertical: 13,
    borderRadius: 14,
    marginBottom: 8,
  },
  activateProBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '800',
    color: '#061713',
  },
  upgradeLaterBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  upgradeLaterBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '600',
    color: '#8A9E96',
  },
});
