import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import {
  DEFAULT_BEACON_UUID,
  isValidBeaconNumber,
  isValidBeaconUuid,
} from '../services/beacons';
import { FONTS } from '../theme/colors';
import { MobileUser } from './AuthScreen';
import { MobileLanguage, MOBILE_TRANSLATIONS } from '../i18n/translations';
import {
  CheckSmallIcon,
  CloseIcon,
  CommunityIcon,
  EditPencilIcon,
  HeadphonesIcon,
  LockIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SignOutIcon,
  SkipNextIcon,
  TrashIcon,
  VoteArrowUpIcon,
} from '../components/HomeIcons';
import {
  ALL_QURAN_SURAHS,
  FAMOUS_RECITERS,
  MobileRiwayah,
  normalizeQuranSearchText,
  reciterSupportsRiwayah,
  resolveMobileReciterMoshaf,
  resolveMobileTrackRef,
} from '../data/quranCatalog';
import {
  ApiTrackRef,
  ApiVoteEventDetail,
  ApiVoteEventSummary,
  ApiVoteInviteOut,
  ApiVoteSuggestion,
  MobileApiError,
  TrackVoteLicense,
  TrackVoteVisibility,
  VoteRoomPlaybackSync,
  VoteRoomRealtimeClient,
  advanceVoteEventMobile,
  createVoteEventMobile,
  deleteVoteEventMobile,
  getVoteEventMobile,
  inviteToVoteEventMobile,
  joinVoteEventMobile,
  leaveVoteEventMobile,
  listVoteEventInvitesMobile,
  listVoteEventsMobile,
  recordMobileRecentRecitation,
  removeVoteEventInviteMobile,
  removeVoteSuggestionMobile,
  suggestVoteTrackMobile,
  unvoteSuggestionMobile,
  updateVoteEventMobile,
  voteSuggestionMobile,
  trackMobileAction,
} from '../services/api';

type RoomFilterTab = 'all' | 'joined' | 'public';

interface CommunityScreenProps {
  lang: MobileLanguage;
  onToggleLang: () => void;
  user: MobileUser;
  onBackToHome: () => void;
  initialSelectedEventId?: number | null;
  onConsumedInitialEvent?: () => void;
}

function sameTrackRef(a: ApiTrackRef | null, b: ApiTrackRef | null): boolean {
  if (!a || !b) return false;
  return (
    a.reciter_id === b.reciter_id &&
    a.moshaf_id === b.moshaf_id &&
    a.surah_number === b.surah_number
  );
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CommunityScreen: React.FC<CommunityScreenProps> = ({
  lang,
  user,
  initialSelectedEventId,
  onConsumedInitialEvent,
}) => {
  const t = MOBILE_TRANSLATIONS[lang];
  const isRtl = t.isRtl;
  const currentUserIdNum = Number(user.id);

  // List & filter state
  const [eventsList, setEventsList] = useState<ApiVoteEventSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<RoomFilterTab>('all');

  // Active joined/opened room state
  const [activeEvent, setActiveEvent] = useState<ApiVoteEventDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isMutatingRoom, setIsMutatingRoom] = useState<boolean>(false);

  // Toast / inline banner feedback (no native alert/confirm)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Create Circle Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  // Shown inside the create sheet: the screen toast is hidden behind the Modal.
  const [createError, setCreateError] = useState<string | null>(null);
  useEffect(() => {
    setCreateError(null);
  }, [isCreateModalOpen]);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomVisibility, setNewRoomVisibility] =
    useState<TrackVoteVisibility>('public');
  const [newRoomLicense, setNewRoomLicense] =
    useState<TrackVoteLicense>('everyone');
  const [includeStarterTrack, setIncludeStarterTrack] = useState(true);
  const [useBeacon, setUseBeacon] = useState(false);
  const [beaconUuid, setBeaconUuid] = useState(DEFAULT_BEACON_UUID);
  const [beaconMajor, setBeaconMajor] = useState('1');
  const [beaconMinor, setBeaconMinor] = useState('1');
  const [createTab, setCreateTab] = useState<'surah' | 'reciter'>('surah');
  const [createSurahNumber, setCreateSurahNumber] = useState<number>(18);
  const [createReciterId, setCreateReciterId] = useState<string>(
    FAMOUS_RECITERS[0].id
  );
  const [createRiwayah, setCreateRiwayah] = useState<MobileRiwayah>('hafs');
  const [createSurahSearch, setCreateSurahSearch] = useState('');
  const [createReciterSearch, setCreateReciterSearch] = useState('');
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);

  // Suggest Track Modal state
  const [isSuggestModalOpen, setIsSuggestModalOpen] = useState(false);
  const [suggestTab, setSuggestTab] = useState<'surah' | 'reciter'>('surah');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(18);
  const [selectedReciterId, setSelectedReciterId] = useState<string>(
    FAMOUS_RECITERS[0].id
  );
  const [selectedRiwayah, setSelectedRiwayah] = useState<MobileRiwayah>('hafs');
  const [surahSearchText, setSurahSearchText] = useState('');
  const [reciterSearchText, setReciterSearchText] = useState('');
  const [isSubmittingSuggestion, setIsSubmittingSuggestion] = useState(false);

  // Owner Manage & Invites state (inside Active Room Sheet)
  const [isManageExpanded, setIsManageExpanded] = useState(false);
  const [editRoomName, setEditRoomName] = useState('');
  const [editVisibility, setEditVisibility] =
    useState<TrackVoteVisibility>('public');
  const [editLicense, setEditLicense] = useState<TrackVoteLicense>('everyone');
  const [invitesList, setInvitesList] = useState<ApiVoteInviteOut[]>([]);
  const [inviteUsernameInput, setInviteUsernameInput] = useState('');
  const [isInvitingUser, setIsInvitingUser] = useState(false);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);

  // Audio player for `now_playing` inside the active room
  const roomPlayer = useAudioPlayer(null);
  const roomPlayerStatus = useAudioPlayerStatus(roomPlayer);
  const loadedTrackRef = useRef<ApiTrackRef | null>(null);
  const advancingAutoRef = useRef<boolean>(false);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Ignore on unsupported runtimes
    });
  }, []);

  const stopRoomAudio = useCallback(() => {
    loadedTrackRef.current = null;
    try {
      roomPlayer.pause();
    } catch {
      // Ignore pause error
    }
  }, [roomPlayer]);

  // Sync summary row inside eventsList whenever we receive an EventDetail
  const syncSummaryFromDetail = useCallback((detail: ApiVoteEventDetail) => {
    setEventsList((prev) => {
      const exists = prev.some((item) => item.id === detail.id);
      if (!exists) return [detail, ...prev];
      return prev.map((item) => (item.id === detail.id ? detail : item));
    });
  }, []);

  const loadEventsList = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingList(true);
      try {
        const items = await listVoteEventsMobile();
        setEventsList(items);
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error
              ? err.message
              : lang === 'ar'
                ? 'تعذر تحميل حلقات المجتمع'
                : 'Could not load Majlis rooms.'
          );
        }
      } finally {
        if (!silent) setIsLoadingList(false);
      }
    },
    [lang, showToast]
  );

  const loadInvitesForOwner = useCallback(async (eventId: number) => {
    try {
      const list = await listVoteEventInvitesMobile(eventId);
      setInvitesList(list);
    } catch {
      setInvitesList([]);
    }
  }, []);

  const applyOpenedDetail = useCallback(
    (detail: ApiVoteEventDetail, resetManage = false) => {
      setActiveEvent(detail);
      syncSummaryFromDetail(detail);
      setEditRoomName(detail.title);
      setEditVisibility(detail.visibility);
      setEditLicense(detail.vote_license);
      if (resetManage) {
        setIsManageExpanded(false);
        setConfirmDeleteRoom(false);
      }
      if (detail.is_owner) {
        void loadInvitesForOwner(detail.id);
      } else {
        setInvitesList([]);
      }
    },
    [loadInvitesForOwner, syncSummaryFromDetail]
  );

  const openEventById = useCallback(
    async (eventId: number) => {
      setIsLoadingDetail(true);
      try {
        const detail = await getVoteEventMobile(eventId);
        applyOpenedDetail(detail, true);
      } catch (err) {
        if (err instanceof MobileApiError && err.status === 404) {
          showToast(
            lang === 'ar'
              ? 'هذه الحلقة لم تعد متاحة'
              : 'This circle is no longer available.'
          );
          void loadEventsList(true);
        } else {
          showToast(
            err instanceof Error
              ? err.message
              : lang === 'ar'
                ? 'تعذر فتح الحلقة'
                : 'Could not open circle.'
          );
        }
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [applyOpenedDetail, lang, loadEventsList, showToast]
  );

  useEffect(() => {
    void loadEventsList();
  }, [loadEventsList]);

  useEffect(() => {
    if (
      typeof initialSelectedEventId === 'number' &&
      initialSelectedEventId > 0
    ) {
      void openEventById(initialSelectedEventId);
      onConsumedInitialEvent?.();
    }
  }, [initialSelectedEventId, onConsumedInitialEvent, openEventById]);

  // Keep latest activeEvent in ref for WebSocket callbacks
  const activeEventRef = useRef<ApiVoteEventDetail | null>(null);
  useEffect(() => {
    activeEventRef.current = activeEvent;
  }, [activeEvent]);

  const roomPlayerStatusRef = useRef(roomPlayerStatus);
  useEffect(() => {
    roomPlayerStatusRef.current = roomPlayerStatus;
  }, [roomPlayerStatus]);

  // Realtime WebSocket client for `trackvote:<event_id>`
  const wsClientRef = useRef<VoteRoomRealtimeClient | null>(null);

  const reloadActiveEventFromServer = useCallback(
    async (eventId: number) => {
      try {
        const fresh = await getVoteEventMobile(eventId);
        applyOpenedDetail(fresh, false);
      } catch (err) {
        if (err instanceof MobileApiError && err.status === 404) {
          stopRoomAudio();
          setActiveEvent(null);
          showToast(
            lang === 'ar'
              ? 'أُغلقت هذه الحلقة أو تغيرت صلاحية الوصول إليها'
              : 'This circle was closed or access changed.'
          );
          void loadEventsList(true);
        }
      }
    },
    [applyOpenedDetail, lang, loadEventsList, showToast, stopRoomAudio]
  );

  useEffect(() => {
    const client = new VoteRoomRealtimeClient({
      onEventUpdated: ({ eventId, action }) => {
        const cur = activeEventRef.current;
        if (action === 'deleted') {
          if (cur && cur.id === eventId) {
            stopRoomAudio();
            setActiveEvent(null);
            showToast(
              lang === 'ar'
                ? 'قام صاحب الحلقة بإغلاقها'
                : 'The host deleted this circle.'
            );
          }
          void loadEventsList(true);
          return;
        }
        if (cur && cur.id === eventId) {
          void reloadActiveEventFromServer(eventId);
        }
        void loadEventsList(true);
      },
      onAccessRevoked: (eventId) => {
        const cur = activeEventRef.current;
        if (cur && cur.id === eventId) {
          stopRoomAudio();
          setActiveEvent(null);
          showToast(
            lang === 'ar'
              ? 'تمت إزالة صلاحية وصولك إلى هذه الحلقة'
              : 'Your access to this private circle was removed.'
          );
        }
        void loadEventsList(true);
      },
      onPlaybackSync: (eventId, sync: VoteRoomPlaybackSync) => {
        const cur = activeEventRef.current;
        if (!cur || cur.id !== eventId || cur.is_owner) return;
        if (!sameTrackRef(cur.now_playing, sync)) return;

        const status = roomPlayerStatusRef.current;
        const networkLagSec = Math.max(
          0,
          Math.min(5, (Date.now() - sync.sent_at_ms) / 1000)
        );
        const targetPos = sync.playing
          ? sync.position_sec + networkLagSec
          : sync.position_sec;

        if (Math.abs((status.currentTime || 0) - targetPos) > 3.5) {
          void roomPlayer.seekTo(targetPos).catch(() => {
            // Ignore seek race before media metadata loads
          });
        }
        try {
          if (sync.playing && !status.playing) {
            roomPlayer.play();
          } else if (!sync.playing && status.playing) {
            roomPlayer.pause();
          }
        } catch {
          // Ignore transient player state error
        }
      },
      onReconnected: () => {
        const cur = activeEventRef.current;
        if (cur) {
          void reloadActiveEventFromServer(cur.id);
        }
        void loadEventsList(true);
      },
    });

    client.connect();
    wsClientRef.current = client;

    return () => {
      client.dispose();
      wsClientRef.current = null;
    };
  }, [
    lang,
    loadEventsList,
    reloadActiveEventFromServer,
    roomPlayer,
    showToast,
    stopRoomAudio,
  ]);

  useEffect(() => {
    wsClientRef.current?.watchEvent(activeEvent ? activeEvent.id : null);
    if (!activeEvent) {
      stopRoomAudio();
    }
  }, [activeEvent, stopRoomAudio]);

  // Auto-load & play `activeEvent.now_playing` whenever it changes
  useEffect(() => {
    const np = activeEvent?.now_playing ?? null;
    if (!activeEvent || !np) {
      if (loadedTrackRef.current) {
        stopRoomAudio();
      }
      return;
    }

    if (sameTrackRef(loadedTrackRef.current, np)) {
      return;
    }

    const resolved = resolveMobileTrackRef(
      np.reciter_id,
      np.moshaf_id,
      np.surah_number
    );
    if (!resolved.audioUrl) return;

    loadedTrackRef.current = np;
    try {
      roomPlayer.replace({
        uri: resolved.audioUrl,
        name: resolved.surahLabelEn,
      });
      roomPlayer.play();
      void recordMobileRecentRecitation(user.id, {
        surahNumber: np.surah_number,
        reciterId: np.reciter_id,
        moshafId: np.moshaf_id,
        title: resolved.surah ? resolved.surah.nameEn : resolved.surahLabelEn,
        reciterName: resolved.reciter
          ? resolved.reciter.nameEn
          : resolved.reciterLabelEn,
        audioUrl: resolved.audioUrl,
      });
    } catch {
      loadedTrackRef.current = null;
    }
  }, [activeEvent, roomPlayer, stopRoomAudio, user.id]);

  // Owner periodically broadcasts current playback position over WS `message`
  useEffect(() => {
    if (!activeEvent || !activeEvent.is_owner || !activeEvent.now_playing) {
      return;
    }
    const eventId = activeEvent.id;
    const np = activeEvent.now_playing;

    const timer = setInterval(() => {
      const st = roomPlayerStatusRef.current;
      wsClientRef.current?.sendPlaybackSync(eventId, {
        reciter_id: np.reciter_id,
        moshaf_id: np.moshaf_id,
        surah_number: np.surah_number,
        position_sec: st.currentTime || 0,
        playing: Boolean(st.playing),
      });
    }, 4000);

    return () => clearInterval(timer);
  }, [activeEvent]);

  // Owner auto-advances to next highest-voted Surah when current Surah finishes
  useEffect(() => {
    if (!roomPlayerStatus.didJustFinish) return;
    const cur = activeEventRef.current;
    if (
      !cur ||
      !cur.is_owner ||
      cur.suggestions.length === 0 ||
      advancingAutoRef.current
    ) {
      return;
    }
    advancingAutoRef.current = true;
    advanceVoteEventMobile(cur.id)
      .then((detail) => {
        applyOpenedDetail(detail, false);
      })
      .catch(() => {
        // Ignore if queue emptied concurrently
      })
      .finally(() => {
        advancingAutoRef.current = false;
      });
  }, [applyOpenedDetail, roomPlayerStatus.didJustFinish]);

  const handleToggleNowPlayingAudio = () => {
    const cur = activeEvent;
    if (!cur || !cur.now_playing) return;
    try {
      const nextPlaying = !roomPlayerStatus.playing;
      if (nextPlaying) {
        roomPlayer.play();
      } else {
        roomPlayer.pause();
      }
      trackMobileAction(
        nextPlaying ? 'playback.resume' : 'playback.pause',
        `room:${cur.id}`
      );
      if (cur.is_owner) {
        wsClientRef.current?.sendPlaybackSync(cur.id, {
          reciter_id: cur.now_playing.reciter_id,
          moshaf_id: cur.now_playing.moshaf_id,
          surah_number: cur.now_playing.surah_number,
          position_sec: roomPlayerStatus.currentTime || 0,
          playing: nextPlaying,
        });
      }
    } catch {
      // Ignore audio toggle error
    }
  };

  // Picker helpers
  const selectedSurahObj = useMemo(
    () =>
      ALL_QURAN_SURAHS.find((s) => s.number === selectedSurahNumber) ||
      ALL_QURAN_SURAHS[17],
    [selectedSurahNumber]
  );
  const selectedReciterObj = useMemo(
    () =>
      FAMOUS_RECITERS.find((r) => r.id === selectedReciterId) ||
      FAMOUS_RECITERS[0],
    [selectedReciterId]
  );

  const createSurahObj = useMemo(
    () =>
      ALL_QURAN_SURAHS.find((s) => s.number === createSurahNumber) ||
      ALL_QURAN_SURAHS[17],
    [createSurahNumber]
  );
  const createReciterObj = useMemo(
    () =>
      FAMOUS_RECITERS.find((r) => r.id === createReciterId) ||
      FAMOUS_RECITERS[0],
    [createReciterId]
  );

  const filteredSurahs = useMemo(() => {
    const q = normalizeQuranSearchText(surahSearchText);
    if (!q) return ALL_QURAN_SURAHS;
    return ALL_QURAN_SURAHS.filter(
      (s) =>
        String(s.number) === q ||
        normalizeQuranSearchText(s.nameAr).includes(q) ||
        normalizeQuranSearchText(s.nameEn).includes(q)
    );
  }, [surahSearchText]);

  const filteredReciters = useMemo(() => {
    const q = normalizeQuranSearchText(reciterSearchText);
    if (!q) return FAMOUS_RECITERS;
    return FAMOUS_RECITERS.filter(
      (r) =>
        normalizeQuranSearchText(r.nameAr).includes(q) ||
        normalizeQuranSearchText(r.nameEn).includes(q) ||
        normalizeQuranSearchText(r.originAr).includes(q) ||
        normalizeQuranSearchText(r.originEn).includes(q)
    );
  }, [reciterSearchText]);

  const createFilteredSurahs = useMemo(() => {
    const q = normalizeQuranSearchText(createSurahSearch);
    if (!q) return ALL_QURAN_SURAHS;
    return ALL_QURAN_SURAHS.filter(
      (s) =>
        String(s.number) === q ||
        normalizeQuranSearchText(s.nameAr).includes(q) ||
        normalizeQuranSearchText(s.nameEn).includes(q)
    );
  }, [createSurahSearch]);

  const createFilteredReciters = useMemo(() => {
    const q = normalizeQuranSearchText(createReciterSearch);
    if (!q) return FAMOUS_RECITERS;
    return FAMOUS_RECITERS.filter(
      (r) =>
        normalizeQuranSearchText(r.nameAr).includes(q) ||
        normalizeQuranSearchText(r.nameEn).includes(q) ||
        normalizeQuranSearchText(r.originAr).includes(q) ||
        normalizeQuranSearchText(r.originEn).includes(q)
    );
  }, [createReciterSearch]);

  // Filtered rooms list
  const filteredEvents = useMemo(() => {
    const q = normalizeQuranSearchText(searchQuery);
    return eventsList.filter((ev) => {
      if (filterTab === 'joined') {
        const isMine = ev.is_member || ev.owner_id === currentUserIdNum;
        if (!isMine) return false;
      } else if (filterTab === 'public') {
        if (ev.visibility !== 'public') return false;
      }

      if (!q) return true;
      if (normalizeQuranSearchText(ev.title).includes(q)) return true;

      if (ev.now_playing) {
        const np = resolveMobileTrackRef(
          ev.now_playing.reciter_id,
          ev.now_playing.moshaf_id,
          ev.now_playing.surah_number
        );
        if (
          normalizeQuranSearchText(np.surahLabelAr).includes(q) ||
          normalizeQuranSearchText(np.surahLabelEn).includes(q) ||
          normalizeQuranSearchText(np.reciterLabelAr).includes(q) ||
          normalizeQuranSearchText(np.reciterLabelEn).includes(q)
        ) {
          return true;
        }
      }

      if (ev.next_track) {
        const nt = resolveMobileTrackRef(
          ev.next_track.reciter_id,
          ev.next_track.moshaf_id,
          ev.next_track.surah_number
        );
        if (
          normalizeQuranSearchText(nt.surahLabelAr).includes(q) ||
          normalizeQuranSearchText(nt.surahLabelEn).includes(q) ||
          normalizeQuranSearchText(nt.reciterLabelAr).includes(q) ||
          normalizeQuranSearchText(nt.reciterLabelEn).includes(q)
        ) {
          return true;
        }
      }
      return false;
    });
  }, [currentUserIdNum, eventsList, filterTab, searchQuery]);

  const totalMembersAcrossVisible = useMemo(
    () => eventsList.reduce((acc, item) => acc + (item.member_count || 0), 0),
    [eventsList]
  );

  const featuredEvent = eventsList[0] ?? null;

  // Actions
  const handleCreateRoom = async () => {
    if (isCreatingRoom) return;
    const cleanName =
      newRoomName.trim() ||
      (lang === 'ar'
        ? `حلقة تدارس سورة ${createSurahObj.nameAr}`
        : `Surah ${createSurahObj.nameEn} Circle`);

    if (
      useBeacon &&
      (!isValidBeaconUuid(beaconUuid) ||
        !isValidBeaconNumber(beaconMajor) ||
        !isValidBeaconNumber(beaconMinor))
    ) {
      setCreateError(
        lang === 'ar'
          ? 'بيانات الإشارة غير صحيحة (UUID، من 0 إلى 65535)'
          : 'Invalid iBeacon: check the UUID and major/minor (0–65535).'
      );
      return;
    }

    setCreateError(null);
    setIsCreatingRoom(true);
    try {
      let detail = await createVoteEventMobile({
        title: cleanName.slice(0, 100),
        visibility: newRoomVisibility,
        vote_license: newRoomLicense,
        ...(useBeacon
          ? {
              beacon: {
                uuid: beaconUuid.trim().toLowerCase(),
                major: Number(beaconMajor),
                minor: Number(beaconMinor),
                is_active: true,
              },
            }
          : {}),
      });

      if (includeStarterTrack) {
        const moshafTarget = resolveMobileReciterMoshaf(
          createReciterObj,
          createRiwayah
        );
        try {
          detail = await suggestVoteTrackMobile(detail.id, {
            reciter_id: moshafTarget.reciterId,
            moshaf_id: moshafTarget.moshafId,
            surah_number: createSurahObj.number,
          });
          detail = await advanceVoteEventMobile(detail.id);
        } catch {
          // Room is still created cleanly even if starter track step fails
        }
      }

      setIsCreateModalOpen(false);
      setNewRoomName('');
      setUseBeacon(false);
      await loadEventsList(true);
      applyOpenedDetail(detail, true);
    } catch (err) {
      const isBeaconTaken =
        useBeacon && err instanceof MobileApiError && err.status === 409;
      setCreateError(
        isBeaconTaken
          ? lang === 'ar'
            ? 'هذه الإشارة مستخدمة في مجلس آخر. غيّر Major أو Minor.'
            : 'This beacon is already used by another Majlis. Change the Major or Minor.'
          : err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إنشاء الحلقة'
            : 'Could not create circle.'
      );
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const handleToggleMembership = async () => {
    if (!activeEvent || activeEvent.is_owner || isMutatingRoom) return;
    setIsMutatingRoom(true);
    try {
      if (activeEvent.is_member) {
        const wasPrivate = activeEvent.visibility === 'private';
        await leaveVoteEventMobile(activeEvent.id);
        if (wasPrivate) {
          stopRoomAudio();
          setActiveEvent(null);
        } else {
          const refreshed = await getVoteEventMobile(activeEvent.id);
          applyOpenedDetail(refreshed, false);
        }
      } else {
        const joined = await joinVoteEventMobile(activeEvent.id);
        applyOpenedDetail(joined, false);
      }
      await loadEventsList(true);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر تحديث العضوية'
            : 'Could not update membership.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const handleSuggestTrack = async () => {
    if (!activeEvent || isSubmittingSuggestion) return;
    setIsSubmittingSuggestion(true);
    try {
      const target = resolveMobileReciterMoshaf(
        selectedReciterObj,
        selectedRiwayah
      );
      let detail = await suggestVoteTrackMobile(activeEvent.id, {
        reciter_id: target.reciterId,
        moshaf_id: target.moshafId,
        surah_number: selectedSurahObj.number,
      });

      // If the user has not voted on another track yet, vote on their suggestion automatically
      const hasAnyVote = detail.suggestions.some((s) => s.voted);
      if (!hasAnyVote) {
        const createdSuggestion = detail.suggestions.find(
          (s) =>
            s.reciter_id === target.reciterId &&
            s.moshaf_id === target.moshafId &&
            s.surah_number === selectedSurahObj.number
        );
        if (createdSuggestion) {
          try {
            detail = await voteSuggestionMobile(
              activeEvent.id,
              createdSuggestion.id
            );
          } catch {
            // Keep suggestion even if auto-vote is skipped
          }
        }
      }

      applyOpenedDetail(detail, false);
      setIsSuggestModalOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر اقتراح السورة'
            : 'Could not suggest Surah.'
      );
    } finally {
      setIsSubmittingSuggestion(false);
    }
  };

  const handleToggleVote = async (suggestion: ApiVoteSuggestion) => {
    if (!activeEvent || isMutatingRoom) return;
    if (!activeEvent.can_vote) {
      showToast(
        lang === 'ar'
          ? 'انضم إلى الحلقة أو اطلب دعوة للتصويت'
          : 'Join this circle or request an invite to vote.'
      );
      return;
    }
    setIsMutatingRoom(true);
    try {
      const detail = suggestion.voted
        ? await unvoteSuggestionMobile(activeEvent.id, suggestion.id)
        : await voteSuggestionMobile(activeEvent.id, suggestion.id);
      applyOpenedDetail(detail, false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر تسجيل التصويت'
            : 'Could not submit vote.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const handleRemoveSuggestion = async (suggestionId: number) => {
    if (!activeEvent || isMutatingRoom) return;
    setIsMutatingRoom(true);
    try {
      const detail = await removeVoteSuggestionMobile(
        activeEvent.id,
        suggestionId
      );
      applyOpenedDetail(detail, false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حذف الاقتراح'
            : 'Could not remove suggestion.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const handleAdvanceWinner = async () => {
    if (!activeEvent || !activeEvent.is_owner || isMutatingRoom) return;
    setIsMutatingRoom(true);
    try {
      const detail = await advanceVoteEventMobile(activeEvent.id);
      applyOpenedDetail(detail, false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'لا توجد سورة تالية لتشغيلها'
            : 'No suggested Surah available to play next.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const handleSaveRoomSettings = async () => {
    if (!activeEvent || !activeEvent.is_owner || isMutatingRoom) return;
    const cleanName = editRoomName.trim();
    if (!cleanName) return;
    setIsMutatingRoom(true);
    try {
      const detail = await updateVoteEventMobile(activeEvent.id, {
        title: cleanName,
        visibility: editVisibility,
        vote_license: editLicense,
      });
      applyOpenedDetail(detail, false);
      await loadEventsList(true);
      showToast(
        lang === 'ar' ? 'تم حفظ إعدادات الحلقة' : 'Circle settings saved.'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حفظ الإعدادات'
            : 'Could not save settings.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const handleInviteUsername = async () => {
    if (!activeEvent || !activeEvent.is_owner || isInvitingUser) return;
    const username = inviteUsernameInput.trim().replace(/^@/, '');
    if (!username) return;
    setIsInvitingUser(true);
    try {
      await inviteToVoteEventMobile(activeEvent.id, username);
      setInviteUsernameInput('');
      await loadInvitesForOwner(activeEvent.id);
      const refreshed = await getVoteEventMobile(activeEvent.id);
      applyOpenedDetail(refreshed, false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'لم يتم العثور على المستخدم'
            : 'User not found.'
      );
    } finally {
      setIsInvitingUser(false);
    }
  };

  const handleRemoveInvitedUser = async (guestId: number) => {
    if (!activeEvent || !activeEvent.is_owner) return;
    try {
      await removeVoteEventInviteMobile(activeEvent.id, guestId);
      await loadInvitesForOwner(activeEvent.id);
      const refreshed = await getVoteEventMobile(activeEvent.id);
      applyOpenedDetail(refreshed, false);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إزالة العضو'
            : 'Could not remove member.'
      );
    }
  };

  const handleDeleteActiveRoom = async () => {
    if (!activeEvent || !activeEvent.is_owner || isMutatingRoom) return;
    setIsMutatingRoom(true);
    try {
      const id = activeEvent.id;
      await deleteVoteEventMobile(id);
      stopRoomAudio();
      setActiveEvent(null);
      setConfirmDeleteRoom(false);
      await loadEventsList(true);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حذف الحلقة'
            : 'Could not delete circle.'
      );
    } finally {
      setIsMutatingRoom(false);
    }
  };

  const audioProgressPct = useMemo(() => {
    const dur = roomPlayerStatus.duration || 0;
    const cur = roomPlayerStatus.currentTime || 0;
    if (dur <= 0) return 0;
    return Math.min(100, Math.max(0, (cur / dur) * 100));
  }, [roomPlayerStatus.currentTime, roomPlayerStatus.duration]);

  const renderEventSubtitle = (ev: ApiVoteEventSummary): string => {
    if (ev.now_playing) {
      const np = resolveMobileTrackRef(
        ev.now_playing.reciter_id,
        ev.now_playing.moshaf_id,
        ev.now_playing.surah_number
      );
      return lang === 'ar'
        ? `يتلى الآن: ${np.surahLabelAr} • ${np.reciterLabelAr}`
        : `Playing: ${np.surahLabelEn} • ${np.reciterLabelEn}`;
    }
    if (ev.next_track) {
      const nt = resolveMobileTrackRef(
        ev.next_track.reciter_id,
        ev.next_track.moshaf_id,
        ev.next_track.surah_number
      );
      return lang === 'ar'
        ? `${t.nextToPlayTag}: ${nt.surahLabelAr} (${ev.next_track.votes})`
        : `${t.nextToPlayTag}: ${nt.surahLabelEn} (${ev.next_track.votes} votes)`;
    }
    return lang === 'ar'
      ? 'لا توجد سور مقترحة بعد — اقترح أول سورة'
      : 'No Surahs suggested yet — suggest the first Surah';
  };

  return (
    <View style={styles.screenWrapper}>
      {toastMessage && (
        <View style={styles.toastBanner}>
          <Text style={styles.toastBannerText}>{toastMessage}</Text>
        </View>
      )}

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Bar */}
        <View style={[styles.topHeaderRow, isRtl && styles.rtlRow]}>
          <View
            style={[
              styles.headerTitles,
              isRtl ? styles.alignRtl : styles.alignLtr,
            ]}
          >
            <Text style={[styles.screenTitle, { fontFamily: FONTS.tajawal }]}>
              {t.communityTitle}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.createCircleBtn, isRtl && styles.rtlRow]}
            onPress={() => setIsCreateModalOpen(true)}
            activeOpacity={0.85}
          >
            <PlusIcon size={16} color="#0A221C" />
            <Text style={styles.createCircleBtnText}>{t.createCircleBtn}</Text>
          </TouchableOpacity>
        </View>

        {/* Live Status Banner */}
        <View style={styles.statusBannersBox}>
          <View style={[styles.liveStatusBanner, isRtl && styles.rtlRow]}>
            <View style={styles.pulsingGreenDot} />
            <Text style={styles.liveStatusText}>
              {lang === 'ar'
                ? `${eventsList.length} حلقات نشطة • ${totalMembersAcrossVisible} أعضاء`
                : `${eventsList.length} active ${
                    eventsList.length === 1 ? 'circle' : 'circles'
                  } • ${totalMembersAcrossVisible} members`}
            </Text>
          </View>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBarWrapper, isRtl && styles.searchBarRtl]}>
          <TextInput
            style={[
              styles.searchInput,
              isRtl && styles.rtlInput,
              { fontFamily: FONTS.tajawal },
            ]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={
              lang === 'ar'
                ? 'ابحث عن حلقة أو سورة أو قارئ...'
                : 'Search circles, Surahs, or reciters...'
            }
            placeholderTextColor="#6B8E7C"
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity
              style={styles.searchIconBox}
              onPress={() => setSearchQuery('')}
            >
              <CloseIcon size={17} color="#8A9E96" />
            </TouchableOpacity>
          ) : (
            <View style={styles.searchIconBox}>
              <SearchIcon size={20} color="#6B8E7C" />
            </View>
          )}
        </View>

        {/* Filter Tabs (All / Joined / Public) */}
        <View style={[styles.filterTabsRow, isRtl && styles.rtlRow]}>
          {(
            [
              {
                key: 'all',
                label: lang === 'ar' ? 'كل الحلقات' : 'All Circles',
              },
              {
                key: 'joined',
                label: lang === 'ar' ? 'حلقاتي' : 'My Circles',
              },
              {
                key: 'public',
                label: lang === 'ar' ? 'العامة' : 'Public',
              },
            ] as const
          ).map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.categoryPill,
                filterTab === tab.key && styles.categoryPillActive,
              ]}
              onPress={() => setFilterTab(tab.key)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.categoryPillText,
                  filterTab === tab.key && styles.categoryPillTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {isLoadingList ? (
          <View style={styles.loadingCenterBox}>
            <ActivityIndicator size="large" color="#D4AF37" />
          </View>
        ) : eventsList.length === 0 ? (
          <View style={styles.emptyCirclesCard}>
            <CommunityIcon size={34} color="#D4AF37" />
            <Text style={styles.emptyCirclesTitle}>
              {lang === 'ar'
                ? 'لا توجد حلقات استماع نشطة حالياً'
                : 'No active study circles yet'}
            </Text>
            <Text style={styles.emptyCirclesSub}>
              {lang === 'ar'
                ? 'أنشئ أول حلقة استماع وتصويت مباشر وشاركها مع أصدقائك.'
                : 'Start the first live Surah voting circle and invite companions by username.'}
            </Text>
            <TouchableOpacity
              style={[styles.createCircleBtn, isRtl && styles.rtlRow]}
              onPress={() => setIsCreateModalOpen(true)}
              activeOpacity={0.85}
            >
              <PlusIcon size={16} color="#0A221C" />
              <Text style={styles.createCircleBtnText}>{t.createCircleBtn}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Featured Top Circle Card */}
            {featuredEvent &&
              filterTab === 'all' &&
              searchQuery.trim() === '' && (
                <View style={styles.featuredContainer}>
                  <View style={[styles.featuredCard, isRtl && styles.alignRtl]}>
                    <View
                      style={[styles.featuredBadgeRow, isRtl && styles.rtlRow]}
                    >
                      <View style={styles.livePulseTag}>
                        <View style={styles.pulsingRedDot} />
                        <Text style={styles.livePulseTagText}>
                          {t.liveBadge}
                        </Text>
                      </View>

                      <View style={[styles.badgeGroup, isRtl && styles.rtlRow]}>
                        <View style={styles.visibilityBadge}>
                          <Text style={styles.visibilityBadgeText}>
                            {featuredEvent.visibility === 'public'
                              ? t.visibilityPublic
                              : t.visibilityPrivate}
                          </Text>
                        </View>
                        <View style={styles.featuredListenersTag}>
                          <Text style={styles.featuredListenersText}>
                            {featuredEvent.member_count}{' '}
                            {lang === 'ar' ? 'أعضاء' : 'members'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.featuredTitle,
                        { fontFamily: FONTS.tajawal },
                      ]}
                    >
                      {featuredEvent.title}
                    </Text>

                    <Text style={styles.featuredHost}>
                      {featuredEvent.owner_id === currentUserIdNum
                        ? lang === 'ar'
                          ? 'أنت صاحب الحلقة'
                          : 'Hosted by you'
                        : featuredEvent.vote_license === 'everyone'
                          ? lang === 'ar'
                            ? 'التصويت متاح للجميع'
                            : 'Open voting for everyone'
                          : lang === 'ar'
                            ? 'التصويت للأعضاء المدعوين'
                            : 'Invited members vote'}
                    </Text>

                    <View
                      style={[
                        styles.featuredQueueBanner,
                        isRtl && styles.rtlRow,
                      ]}
                    >
                      <VoteArrowUpIcon size={14} color="#D4AF37" />
                      <Text
                        style={styles.featuredQueueBannerText}
                        numberOfLines={1}
                      >
                        {renderEventSubtitle(featuredEvent)}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.joinFeaturedBtn, isRtl && styles.rtlRow]}
                      onPress={() => void openEventById(featuredEvent.id)}
                      activeOpacity={0.85}
                    >
                      <CommunityIcon size={20} color="#0A221C" />
                      <Text style={styles.joinFeaturedBtnText}>
                        {t.joinRoom}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

            {/* List of Active Circles */}
            <View style={styles.circlesListSection}>
              <View style={[styles.circlesListHeader, isRtl && styles.rtlRow]}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { fontFamily: FONTS.tajawal },
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.communityCardTitle}
                </Text>
              </View>

              {filteredEvents.length === 0 ? (
                <View style={styles.noFilterMatchesBox}>
                  <Text style={styles.emptyCirclesSub}>
                    {lang === 'ar'
                      ? 'لا توجد حلقات مطابقة للبحث الحالي'
                      : 'No circles match your current filter'}
                  </Text>
                </View>
              ) : (
                <View style={styles.circlesStack}>
                  {filteredEvents.map((ev) => {
                    const isOpened = activeEvent?.id === ev.id;
                    const isOwner = ev.owner_id === currentUserIdNum;
                    return (
                      <TouchableOpacity
                        key={ev.id}
                        style={[
                          styles.roomCard,
                          isRtl && styles.rtlRow,
                          isOpened && styles.roomCardJoined,
                        ]}
                        onPress={() => void openEventById(ev.id)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.roomIconBox}>
                          <CommunityIcon
                            size={22}
                            color={isOpened ? '#D4AF37' : '#6B8E7C'}
                          />
                        </View>

                        <View
                          style={[
                            styles.roomDetailsCol,
                            isRtl ? styles.alignRtl : styles.alignLtr,
                          ]}
                        >
                          <View
                            style={[
                              styles.roomBadgesRow,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <View
                              style={[
                                styles.visibilityPillSmall,
                                ev.visibility === 'private' &&
                                  styles.visibilityPillPrivate,
                              ]}
                            >
                              <Text style={styles.visibilityPillSmallText}>
                                {ev.visibility === 'public'
                                  ? t.visibilityPublic
                                  : t.visibilityPrivate}
                              </Text>
                            </View>

                            {ev.vote_license === 'invited' && (
                              <View style={styles.licensePillInvited}>
                                <Text style={styles.licensePillInvitedText}>
                                  {lang === 'ar' ? 'تصويت للأعضاء' : 'Members Vote'}
                                </Text>
                              </View>
                            )}

                            {isOwner ? (
                              <View style={styles.ownerBadgeSmall}>
                                <Text style={styles.ownerBadgeSmallText}>
                                  {lang === 'ar' ? 'حلقتك' : 'Owner'}
                                </Text>
                              </View>
                            ) : ev.is_member ? (
                              <View style={styles.memberBadgeSmall}>
                                <Text style={styles.memberBadgeSmallText}>
                                  {lang === 'ar' ? 'منضم' : 'Joined'}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          <Text
                            style={[
                              styles.roomTitle,
                              { fontFamily: FONTS.tajawal },
                            ]}
                            numberOfLines={1}
                          >
                            {ev.title}
                          </Text>

                          <Text style={styles.roomNextInQueue} numberOfLines={1}>
                            {renderEventSubtitle(ev)}
                          </Text>
                        </View>

                        <View style={styles.roomActionCol}>
                          <View style={styles.liveListenersBadge}>
                            <View style={styles.liveGreenDot} />
                            <Text style={styles.liveListenersCount}>
                              {ev.member_count}
                            </Text>
                          </View>

                          <TouchableOpacity
                            style={[
                              styles.roomJoinMiniBtn,
                              isOpened && styles.roomJoinMiniBtnActive,
                            ]}
                            onPress={() => void openEventById(ev.id)}
                          >
                            <Text
                              style={[
                                styles.roomJoinMiniBtnText,
                                isOpened && styles.roomJoinMiniBtnTextActive,
                              ]}
                            >
                              {isOpened ? t.listeningNow : t.joinRoom}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* ======================================================== */}
      {/* ====== ACTIVE LIVE ROOM MODAL (Track Vote & Live Audio) == */}
      {/* ======================================================== */}
      <Modal
        visible={activeEvent !== null || isLoadingDetail}
        transparent
        animationType="slide"
        onRequestClose={() => {
          stopRoomAudio();
          setActiveEvent(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => {
              stopRoomAudio();
              setActiveEvent(null);
            }}
          />

          <View style={styles.activeRoomSheet}>
            <View style={styles.sheetHandleBar} />

            {isLoadingDetail && !activeEvent ? (
              <View style={styles.loadingCenterBox}>
                <ActivityIndicator size="large" color="#D4AF37" />
              </View>
            ) : activeEvent ? (
              <>
                {/* Room Header */}
                <View
                  style={[styles.activeRoomHeaderRow, isRtl && styles.rtlRow]}
                >
                  <View
                    style={[
                      styles.activeRoomTitleBox,
                      isRtl && styles.alignRtl,
                    ]}
                  >
                    <View
                      style={[styles.activeBadgesRow, isRtl && styles.rtlRow]}
                    >
                      <View style={styles.activeLivePill}>
                        <View style={styles.liveGreenDot} />
                        <Text style={styles.activeLivePillText}>
                          {t.liveBadge}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.visibilityPillSmall,
                          activeEvent.visibility === 'private' &&
                            styles.visibilityPillPrivate,
                        ]}
                      >
                        <Text style={styles.visibilityPillSmallText}>
                          {activeEvent.visibility === 'public'
                            ? t.visibilityPublic
                            : t.visibilityPrivate}
                        </Text>
                      </View>

                      <View style={styles.openVotePill}>
                        <Text style={styles.openVotePillText}>
                          {activeEvent.can_vote
                            ? lang === 'ar'
                              ? 'يمكنك الاقتراح والتصويت'
                              : 'Can Vote & Suggest'
                            : lang === 'ar'
                              ? 'استماع فقط'
                              : 'Listen Only'}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.activeRoomTitle,
                        { fontFamily: FONTS.tajawal },
                      ]}
                      numberOfLines={2}
                    >
                      {activeEvent.title}
                    </Text>

                    <Text style={styles.activeRoomHost}>
                      {activeEvent.member_count}{' '}
                      {lang === 'ar' ? 'أعضاء في الحلقة' : 'members'} •{' '}
                      {activeEvent.is_owner
                        ? lang === 'ar'
                          ? 'أنت مدير الحلقة'
                          : 'You are the host'
                        : activeEvent.is_member
                          ? lang === 'ar'
                            ? 'عضو منضم'
                            : 'Joined member'
                          : lang === 'ar'
                            ? 'زائر'
                            : 'Visitor'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.sheetCloseBtn}
                    onPress={() => {
                      stopRoomAudio();
                      setActiveEvent(null);
                    }}
                    activeOpacity={0.7}
                  >
                    <CloseIcon size={20} color="#8A9E96" />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.sheetScrollView}
                  contentContainerStyle={styles.sheetScrollContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* Action Row: Join/Leave (for non-owners) OR Manage & Advance (for owner) */}
                  <View style={[styles.roomToolbarRow, isRtl && styles.rtlRow]}>
                    {!activeEvent.is_owner ? (
                      <TouchableOpacity
                        style={[
                          styles.toolbarMembershipBtn,
                          activeEvent.is_member &&
                            styles.toolbarMembershipBtnJoined,
                        ]}
                        disabled={isMutatingRoom}
                        onPress={() => void handleToggleMembership()}
                        activeOpacity={0.82}
                      >
                        <Text
                          style={[
                            styles.toolbarMembershipBtnText,
                            activeEvent.is_member &&
                              styles.toolbarMembershipBtnTextJoined,
                          ]}
                        >
                          {activeEvent.is_member
                            ? lang === 'ar'
                              ? 'مغادرة العضوية'
                              : 'Leave Membership'
                            : lang === 'ar'
                              ? 'انضمام إلى الحلقة'
                              : 'Join Circle'}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={[
                            styles.toolbarManageBtn,
                            isRtl && styles.rtlRow,
                          ]}
                          onPress={() =>
                            setIsManageExpanded((prev) => !prev)
                          }
                          activeOpacity={0.82}
                        >
                          <EditPencilIcon size={14} color="#D4AF37" />
                          <Text style={styles.toolbarManageBtnText}>
                            {lang === 'ar'
                              ? 'إدارة الحلقة والدعوات'
                              : 'Manage & Invites'}
                          </Text>
                        </TouchableOpacity>

                        {activeEvent.suggestions.length > 0 && (
                          <TouchableOpacity
                            style={[
                              styles.toolbarAdvanceBtn,
                              isRtl && styles.rtlRow,
                            ]}
                            disabled={isMutatingRoom}
                            onPress={() => void handleAdvanceWinner()}
                            activeOpacity={0.85}
                          >
                            <SkipNextIcon size={14} color="#0A221C" />
                            <Text style={styles.toolbarAdvanceBtnText}>
                              {lang === 'ar'
                                ? 'تشغيل الأعلى تصويتاً'
                                : 'Play Top Voted'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                  </View>

                  {/* Owner Manage & Direct Username Invites Panel */}
                  {activeEvent.is_owner && isManageExpanded && (
                    <View style={styles.ownerManageCard}>
                      <Text
                        style={[
                          styles.manageSectionHeading,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {lang === 'ar'
                          ? 'إعدادات الحلقة'
                          : 'Circle Settings'}
                      </Text>

                      <TextInput
                        style={[
                          styles.textInput,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                        maxLength={100}
                        value={editRoomName}
                        onChangeText={setEditRoomName}
                        placeholder={t.roomTitlePlaceholder}
                        placeholderTextColor="#6B8E7C"
                      />

                      <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                        <TouchableOpacity
                          style={[
                            styles.choicePill,
                            editVisibility === 'public' &&
                              styles.choicePillActive,
                          ]}
                          onPress={() => setEditVisibility('public')}
                        >
                          <Text
                            style={[
                              styles.choicePillText,
                              editVisibility === 'public' &&
                                styles.choicePillTextActive,
                            ]}
                          >
                            {t.visibilityPublic}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.choicePill,
                            editVisibility === 'private' &&
                              styles.choicePillActive,
                          ]}
                          onPress={() => setEditVisibility('private')}
                        >
                          <Text
                            style={[
                              styles.choicePillText,
                              editVisibility === 'private' &&
                                styles.choicePillTextActive,
                            ]}
                          >
                            {t.visibilityPrivate}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                        <TouchableOpacity
                          style={[
                            styles.choicePill,
                            editLicense === 'everyone' &&
                              styles.choicePillActive,
                          ]}
                          onPress={() => setEditLicense('everyone')}
                        >
                          <Text
                            style={[
                              styles.choicePillText,
                              editLicense === 'everyone' &&
                                styles.choicePillTextActive,
                            ]}
                          >
                            {lang === 'ar'
                              ? 'التصويت للجميع'
                              : 'Everyone Votes'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.choicePill,
                            editLicense === 'invited' &&
                              styles.choicePillActive,
                          ]}
                          onPress={() => setEditLicense('invited')}
                        >
                          <Text
                            style={[
                              styles.choicePillText,
                              editLicense === 'invited' &&
                                styles.choicePillTextActive,
                            ]}
                          >
                            {lang === 'ar'
                              ? 'الأعضاء والمدعوون فقط'
                              : 'Members Only'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        style={styles.saveSettingsSmallBtn}
                        disabled={isMutatingRoom}
                        onPress={() => void handleSaveRoomSettings()}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.saveSettingsSmallBtnText}>
                          {t.saveChanges}
                        </Text>
                      </TouchableOpacity>

                      {/* Direct Invite by Username */}
                      <View style={styles.manageDivider} />
                      <Text
                        style={[
                          styles.manageSectionHeading,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {lang === 'ar'
                          ? 'دعوة الأعضاء باسم المستخدم'
                          : 'Invite Members by Username'}
                      </Text>

                      <View
                        style={[styles.inviteInputRow, isRtl && styles.rtlRow]}
                      >
                        <TextInput
                          style={[
                            styles.inviteUsernameField,
                            isRtl ? styles.alignRtlText : styles.alignLtrText,
                          ]}
                          maxLength={50}
                          autoCapitalize="none"
                          value={inviteUsernameInput}
                          onChangeText={setInviteUsernameInput}
                          placeholder={
                            lang === 'ar' ? 'اسم المستخدم...' : 'username...'
                          }
                          placeholderTextColor="#6B8E7C"
                        />
                        <TouchableOpacity
                          style={styles.inviteAddBtn}
                          disabled={
                            !inviteUsernameInput.trim() || isInvitingUser
                          }
                          onPress={() => void handleInviteUsername()}
                        >
                          <Text style={styles.inviteAddBtnText}>
                            {isInvitingUser
                              ? '...'
                              : lang === 'ar'
                                ? 'إضافة'
                                : 'Invite'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {invitesList.length > 0 && (
                        <View style={styles.invitedMembersStack}>
                          {invitesList.map((inv) => (
                            <View
                              key={inv.user_id}
                              style={[
                                styles.invitedMemberRow,
                                isRtl && styles.rtlRow,
                              ]}
                            >
                              <Text style={styles.invitedMemberName}>
                                @{inv.username || inv.user_id}
                              </Text>
                              <TouchableOpacity
                                onPress={() =>
                                  void handleRemoveInvitedUser(inv.user_id)
                                }
                                style={styles.removeInviteSmallBtn}
                              >
                                <TrashIcon size={15} color="#F87171" />
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}

                      {/* Delete Circle Inline Two-Step Confirmation */}
                      <View style={styles.manageDivider} />
                      {!confirmDeleteRoom ? (
                        <TouchableOpacity
                          style={styles.deleteRoomOutlineBtn}
                          onPress={() => setConfirmDeleteRoom(true)}
                        >
                          <Text style={styles.deleteRoomOutlineBtnText}>
                            {lang === 'ar'
                              ? 'حذف الحلقة نهائياً'
                              : 'Delete Circle'}
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.confirmDeleteInlineBox}>
                          <Text style={styles.confirmDeletePrompt}>
                            {lang === 'ar'
                              ? 'هل أنت متأكد من حذف هذه الحلقة نهائياً؟'
                              : 'Permanently delete this study circle?'}
                          </Text>
                          <View
                            style={[
                              styles.confirmButtonsRow,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <TouchableOpacity
                              style={styles.confirmCancelBtn}
                              onPress={() => setConfirmDeleteRoom(false)}
                            >
                              <Text style={styles.confirmCancelBtnText}>
                                {t.cancel}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.confirmDangerSolidBtn}
                              disabled={isMutatingRoom}
                              onPress={() => void handleDeleteActiveRoom()}
                            >
                              <Text style={styles.confirmDangerSolidBtnText}>
                                {lang === 'ar' ? 'تأكيد الحذف' : 'Delete'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Currently Playing Track Box */}
                  <View style={styles.currentlyPlayingBox}>
                    {activeEvent.now_playing ? (
                      (() => {
                        const np = resolveMobileTrackRef(
                          activeEvent.now_playing.reciter_id,
                          activeEvent.now_playing.moshaf_id,
                          activeEvent.now_playing.surah_number
                        );
                        return (
                          <>
                            <View
                              style={[
                                styles.playingHeaderRow,
                                isRtl && styles.rtlRow,
                              ]}
                            >
                              <Text style={styles.playingTag}>
                                {t.nowPlayingLabel}
                              </Text>
                              <Text style={styles.playingDuration}>
                                {formatSec(roomPlayerStatus.currentTime || 0)} /{' '}
                                {formatSec(roomPlayerStatus.duration || 0)}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.nowPlayingMainRow,
                                isRtl && styles.rtlRow,
                              ]}
                            >
                              <TouchableOpacity
                                style={styles.nowPlayingPlayBtn}
                                onPress={handleToggleNowPlayingAudio}
                                activeOpacity={0.85}
                              >
                                {roomPlayerStatus.playing ? (
                                  <PauseIcon size={18} color="#0A221C" />
                                ) : (
                                  <PlayIcon size={18} color="#0A221C" />
                                )}
                              </TouchableOpacity>

                              <View
                                style={[
                                  styles.nowPlayingInfoCol,
                                  isRtl ? styles.alignRtl : styles.alignLtr,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.playingSurah,
                                    {
                                      fontFamily:
                                        lang === 'ar'
                                          ? FONTS.amiri
                                          : FONTS.tajawal,
                                    },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar'
                                    ? np.surahLabelAr
                                    : np.surahLabelEn}
                                </Text>
                                <Text
                                  style={styles.playingQari}
                                  numberOfLines={1}
                                >
                                  {lang === 'ar'
                                    ? np.reciterLabelAr
                                    : np.reciterLabelEn}{' '}
                                  •{' '}
                                  {np.riwayah === 'warsh'
                                    ? lang === 'ar'
                                      ? 'ورش'
                                      : 'Warsh'
                                    : lang === 'ar'
                                      ? 'حفص'
                                      : 'Hafs'}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.audioProgressBarTrack}>
                              <View
                                style={[
                                  styles.audioProgressBarFill,
                                  {
                                    width: `${Math.max(
                                      audioProgressPct,
                                      roomPlayerStatus.playing ? 3 : 0
                                    )}%`,
                                  },
                                ]}
                              />
                            </View>
                          </>
                        );
                      })()
                    ) : (
                      <View style={styles.nothingPlayingBox}>
                        <Text style={styles.playingTag}>
                          {t.nowPlayingLabel}
                        </Text>
                        <Text style={styles.nothingPlayingText}>
                          {activeEvent.is_owner
                            ? activeEvent.suggestions.length > 0
                              ? lang === 'ar'
                                ? 'اضغط على "تشغيل الأعلى تصويتاً" لبدء التلاوة الفائزة.'
                                : 'Tap "Play Top Voted" above to start the winning Surah.'
                              : lang === 'ar'
                                ? 'اقترح سورة في القائمة أدناه ثم ابدأ التشغيل.'
                                : 'Suggest a Surah below to start the recitation round.'
                            : lang === 'ar'
                              ? 'بانتظار بدء السورة التالية من قِبل مدير الحلقة — صوّت للسورة القادمة أدناه!'
                              : 'Waiting for the host to start the next Surah — vote on the queue below!'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Live Recitation Voting Queue */}
                  <View style={styles.queueSectionBox}>
                    <View
                      style={[styles.queueHeaderRow, isRtl && styles.rtlRow]}
                    >
                      <View style={styles.queueTitles}>
                        <Text
                          style={[
                            styles.queueMainTitle,
                            isRtl ? styles.alignRtlText : styles.alignLtrText,
                          ]}
                        >
                          {t.liveQueueTitle}
                        </Text>
                        <Text
                          style={[
                            styles.queueSubTitle,
                            isRtl ? styles.alignRtlText : styles.alignLtrText,
                          ]}
                        >
                          {lang === 'ar'
                            ? 'صوت واحد لكل مشارك في الجولة — الأعلى تصويتاً يُشغّل تالياً (الأقدم يرجح عند التعادل).'
                            : 'One vote per member each round — highest votes play next (oldest breaks ties).'}
                        </Text>
                      </View>

                      {activeEvent.can_vote && (
                        <TouchableOpacity
                          style={[
                            styles.suggestTrackBtn,
                            isRtl && styles.rtlRow,
                          ]}
                          onPress={() => setIsSuggestModalOpen(true)}
                          activeOpacity={0.8}
                        >
                          <PlusIcon size={14} color="#0A221C" />
                          <Text style={styles.suggestTrackBtnText}>
                            {lang === 'ar' ? 'اقترح سورة' : 'Suggest Surah'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {!activeEvent.can_vote && (
                      <View style={styles.lockedVoteHintBox}>
                        <LockIcon size={14} color="#D4AF37" />
                        <Text style={styles.lockedVoteHintText}>
                          {lang === 'ar'
                            ? 'انضم إلى الحلقة لتتمكن من اقتراح السور والتصويت.'
                            : 'Join this circle above to suggest Surahs and vote.'}
                        </Text>
                      </View>
                    )}

                    {activeEvent.suggestions.length === 0 ? (
                      <View style={styles.emptyQueueBox}>
                        <Text style={styles.emptyCirclesSub}>
                          {lang === 'ar'
                            ? 'قائمة الاقتراحات فارغة حالياً — كن أول من يقترح سورة!'
                            : 'No Surahs in the voting queue yet — suggest the first one!'}
                        </Text>
                      </View>
                    ) : (
                      activeEvent.suggestions.map((sug, index) => {
                        const isTopRanked = index === 0;
                        const resolved = resolveMobileTrackRef(
                          sug.reciter_id,
                          sug.moshaf_id,
                          sug.surah_number
                        );
                        const canRemoveSug =
                          activeEvent.is_owner ||
                          sug.suggested_by === currentUserIdNum;

                        return (
                          <View
                            key={sug.id}
                            style={[
                              styles.queueTrackCard,
                              isRtl && styles.rtlRow,
                              isTopRanked && styles.queueTrackCardTop,
                            ]}
                          >
                            <View
                              style={[
                                styles.rankBox,
                                isTopRanked && styles.rankBoxTop,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.rankNumber,
                                  isTopRanked && styles.rankNumberTop,
                                ]}
                              >
                                #{index + 1}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.queueTrackInfo,
                                isRtl ? styles.alignRtl : styles.alignLtr,
                              ]}
                            >
                              {isTopRanked && (
                                <View style={styles.nextToPlayPill}>
                                  <Text style={styles.nextToPlayPillText}>
                                    {t.nextToPlayTag}
                                  </Text>
                                </View>
                              )}

                              <Text
                                style={[
                                  styles.queueSurahTitle,
                                  {
                                    fontFamily:
                                      lang === 'ar'
                                        ? FONTS.amiri
                                        : FONTS.tajawal,
                                  },
                                ]}
                              >
                                {lang === 'ar'
                                  ? resolved.surahLabelAr
                                  : resolved.surahLabelEn}
                              </Text>

                              <Text style={styles.queueQariName}>
                                {lang === 'ar'
                                  ? resolved.reciterLabelAr
                                  : resolved.reciterLabelEn}{' '}
                                •{' '}
                                {resolved.riwayah === 'warsh'
                                  ? lang === 'ar'
                                    ? 'ورش'
                                    : 'Warsh'
                                  : lang === 'ar'
                                    ? 'حفص'
                                    : 'Hafs'}
                              </Text>

                              {sug.suggested_by_username && (
                                <Text style={styles.suggestedByText}>
                                  {lang === 'ar' ? 'اقتراح:' : 'Suggested by:'}{' '}
                                  @{sug.suggested_by_username}
                                </Text>
                              )}
                            </View>

                            <View
                              style={[
                                styles.queueActionsRight,
                                isRtl && styles.rtlRow,
                              ]}
                            >
                              {canRemoveSug && (
                                <TouchableOpacity
                                  style={styles.removeSuggestionIconBtn}
                                  disabled={isMutatingRoom}
                                  onPress={() =>
                                    void handleRemoveSuggestion(sug.id)
                                  }
                                >
                                  <TrashIcon size={15} color="#E06D6D" />
                                </TouchableOpacity>
                              )}

                              <TouchableOpacity
                                style={[
                                  styles.voteActionBtn,
                                  sug.voted && styles.voteActionBtnActive,
                                  !activeEvent.can_vote &&
                                    styles.voteActionBtnDisabled,
                                ]}
                                disabled={isMutatingRoom}
                                onPress={() => void handleToggleVote(sug)}
                                activeOpacity={0.75}
                              >
                                <VoteArrowUpIcon
                                  size={15}
                                  color={sug.voted ? '#0A221C' : '#D4AF37'}
                                />
                                <Text
                                  style={[
                                    styles.voteActionBtnText,
                                    sug.voted && styles.voteActionBtnTextActive,
                                  ]}
                                >
                                  {sug.votes}
                                </Text>
                                <Text
                                  style={[
                                    styles.voteBtnSmallLabel,
                                    sug.voted && styles.voteActionBtnTextActive,
                                  ]}
                                >
                                  {sug.voted ? t.votedBtn : t.voteBtn}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>

                  {/* Close / Leave View Button */}
                  <TouchableOpacity
                    style={[styles.leaveRoomButton, isRtl && styles.rtlRow]}
                    onPress={() => {
                      stopRoomAudio();
                      setActiveEvent(null);
                    }}
                    activeOpacity={0.8}
                  >
                    <SignOutIcon size={18} color="#F87171" />
                    <Text style={styles.leaveRoomButtonText}>
                      {t.leaveRoom}
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* ======================================================== */}
      {/* ====== SUGGEST FULL SURAH MODAL (Surah + Reciter + Riwayah) */}
      {/* ======================================================== */}
      <Modal
        visible={isSuggestModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsSuggestModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsSuggestModalOpen(false)}
          />
          <View style={styles.suggestModalSheet}>
            <View style={styles.sheetHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>{t.suggestModalTitle}</Text>
              <TouchableOpacity
                onPress={() => setIsSuggestModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <View
              style={[styles.suggestSelectionBanner, isRtl && styles.rtlRow]}
            >
              <TouchableOpacity
                style={[
                  styles.suggestBannerPill,
                  suggestTab === 'surah' && styles.suggestBannerPillActive,
                  isRtl && styles.rtlRow,
                ]}
                onPress={() => setSuggestTab('surah')}
              >
                <Text style={styles.suggestBannerLabel}>
                  {lang === 'ar' ? 'السورة:' : 'Surah:'}
                </Text>
                <Text style={styles.suggestBannerValue} numberOfLines={1}>
                  {lang === 'ar'
                    ? `سورة ${selectedSurahObj.nameAr}`
                    : `Surah ${selectedSurahObj.nameEn}`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.suggestBannerPill,
                  suggestTab === 'reciter' && styles.suggestBannerPillActive,
                  isRtl && styles.rtlRow,
                ]}
                onPress={() => setSuggestTab('reciter')}
              >
                <Text style={styles.suggestBannerLabel}>
                  {lang === 'ar' ? 'القارئ:' : 'Qari:'}
                </Text>
                <Text style={styles.suggestBannerValue} numberOfLines={1}>
                  {lang === 'ar'
                    ? selectedReciterObj.nameAr
                    : selectedReciterObj.nameEn}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Riwayah Selector (Hafs / Warsh) */}
            <View style={[styles.riwayahPickerRow, isRtl && styles.rtlRow]}>
              <Text style={styles.riwayahPickerLabel}>
                {lang === 'ar' ? 'الرواية:' : 'Riwayah:'}
              </Text>
              <View style={[styles.riwayahPillsGroup, isRtl && styles.rtlRow]}>
                {(['hafs', 'warsh'] as const).map((rw) => {
                  const supported = reciterSupportsRiwayah(
                    selectedReciterObj,
                    rw
                  );
                  const active = selectedRiwayah === rw;
                  return (
                    <TouchableOpacity
                      key={rw}
                      disabled={!supported}
                      style={[
                        styles.riwayahSmallPill,
                        active && styles.riwayahSmallPillActive,
                        !supported && styles.riwayahSmallPillDisabled,
                      ]}
                      onPress={() => supported && setSelectedRiwayah(rw)}
                    >
                      <Text
                        style={[
                          styles.riwayahSmallPillText,
                          active && styles.riwayahSmallPillTextActive,
                        ]}
                      >
                        {rw === 'warsh'
                          ? lang === 'ar'
                            ? 'ورش'
                            : 'Warsh'
                          : lang === 'ar'
                            ? 'حفص'
                            : 'Hafs'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Sub-Tabs: Surahs | Reciters */}
            <View style={[styles.suggestTabRow, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={[
                  styles.suggestTabBtn,
                  suggestTab === 'surah' && styles.suggestTabBtnActive,
                ]}
                onPress={() => setSuggestTab('surah')}
              >
                <Text
                  style={[
                    styles.suggestTabBtnText,
                    suggestTab === 'surah' && styles.suggestTabBtnTextActive,
                  ]}
                >
                  {lang === 'ar' ? 'سور القرآن (١١٤)' : 'Surahs (114)'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.suggestTabBtn,
                  suggestTab === 'reciter' && styles.suggestTabBtnActive,
                ]}
                onPress={() => setSuggestTab('reciter')}
              >
                <Text
                  style={[
                    styles.suggestTabBtnText,
                    suggestTab === 'reciter' && styles.suggestTabBtnTextActive,
                  ]}
                >
                  {lang === 'ar' ? 'القراء المشاهير' : 'Famous Reciters'}
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.pickerSearchWrapper,
                isRtl && styles.searchBarRtl,
              ]}
            >
              <View style={styles.searchIconBox}>
                <SearchIcon size={16} color="#6B8E7C" />
              </View>
              <TextInput
                style={[
                  styles.pickerSearchInput,
                  isRtl && styles.rtlInput,
                  { fontFamily: FONTS.tajawal },
                ]}
                value={
                  suggestTab === 'surah' ? surahSearchText : reciterSearchText
                }
                onChangeText={
                  suggestTab === 'surah'
                    ? setSurahSearchText
                    : setReciterSearchText
                }
                placeholder={
                  suggestTab === 'surah'
                    ? lang === 'ar'
                      ? 'ابحث باسم السورة أو رقمها...'
                      : 'Search by Surah name or number...'
                    : lang === 'ar'
                      ? 'ابحث باسم القارئ...'
                      : 'Search by reciter name...'
                }
                placeholderTextColor="#6B8E7C"
              />
            </View>

            <ScrollView
              style={styles.pickerListScroll}
              contentContainerStyle={styles.pickerListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {suggestTab === 'surah'
                ? filteredSurahs.map((surah) => {
                    const isSelected = selectedSurahNumber === surah.number;
                    return (
                      <TouchableOpacity
                        key={surah.number}
                        style={[
                          styles.pickerItemRow,
                          isRtl && styles.rtlRow,
                          isSelected && styles.pickerItemRowSelected,
                        ]}
                        onPress={() => setSelectedSurahNumber(surah.number)}
                      >
                        <View
                          style={[
                            styles.surahNumBadge,
                            isSelected && styles.surahNumBadgeSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.surahNumText,
                              isSelected && styles.surahNumTextSelected,
                            ]}
                          >
                            {surah.number}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.pickerItemTextCol,
                            isRtl ? styles.alignRtl : styles.alignLtr,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pickerItemPrimary,
                              {
                                fontFamily:
                                  lang === 'ar' ? FONTS.amiri : FONTS.tajawal,
                              },
                              isSelected && styles.pickerItemPrimarySelected,
                            ]}
                          >
                            {lang === 'ar'
                              ? `سورة ${surah.nameAr}`
                              : `Surah ${surah.nameEn}`}
                          </Text>
                          <Text style={styles.pickerItemSecondary}>
                            {surah.ayahsCount}{' '}
                            {lang === 'ar' ? 'آية' : 'Ayahs'}
                          </Text>
                        </View>
                        {isSelected ? (
                          <View style={styles.pickerCheckCircle}>
                            <CheckSmallIcon size={16} color="#0A221C" />
                          </View>
                        ) : (
                          <View style={styles.pickerUncheckCircle} />
                        )}
                      </TouchableOpacity>
                    );
                  })
                : filteredReciters.map((reciter) => {
                    const isSelected = selectedReciterId === reciter.id;
                    return (
                      <TouchableOpacity
                        key={reciter.id}
                        style={[
                          styles.pickerItemRow,
                          isRtl && styles.rtlRow,
                          isSelected && styles.pickerItemRowSelected,
                        ]}
                        onPress={() => {
                          setSelectedReciterId(reciter.id);
                          if (!reciterSupportsRiwayah(reciter, selectedRiwayah)) {
                            setSelectedRiwayah(reciter.defaultRiwayah);
                          }
                        }}
                      >
                        <View
                          style={[
                            styles.qariIconBadge,
                            isSelected && styles.qariIconBadgeSelected,
                          ]}
                        >
                          <HeadphonesIcon size={18} color="#D4AF37" />
                        </View>
                        <View
                          style={[
                            styles.pickerItemTextCol,
                            isRtl ? styles.alignRtl : styles.alignLtr,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pickerItemPrimary,
                              isSelected && styles.pickerItemPrimarySelected,
                            ]}
                          >
                            {lang === 'ar' ? reciter.nameAr : reciter.nameEn}
                          </Text>
                          <Text style={styles.pickerItemSecondary}>
                            {lang === 'ar' ? reciter.styleAr : reciter.styleEn}
                          </Text>
                        </View>
                        {isSelected ? (
                          <View style={styles.pickerCheckCircle}>
                            <CheckSmallIcon size={16} color="#0A221C" />
                          </View>
                        ) : (
                          <View style={styles.pickerUncheckCircle} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
            </ScrollView>

            <TouchableOpacity
              style={styles.primaryActionButton}
              disabled={isSubmittingSuggestion}
              onPress={() => void handleSuggestTrack()}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionButtonText}>
                {isSubmittingSuggestion
                  ? lang === 'ar'
                    ? 'جاري الإضافة...'
                    : 'Submitting...'
                  : t.suggestSubmitBtn}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ======================================================== */}
      {/* ====== CREATE NEW CIRCLE MODAL ========================= */}
      {/* ======================================================== */}
      <Modal
        visible={isCreateModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsCreateModalOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsCreateModalOpen(false)}
        >
          <TouchableOpacity
            style={styles.createModalSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {t.createRoomModalTitle}
              </Text>
              <TouchableOpacity
                onPress={() => setIsCreateModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.createModalContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {t.roomTitleLabel}
                </Text>
                <TextInput
                  style={[
                    styles.textInput,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                  maxLength={100}
                  value={newRoomName}
                  onChangeText={setNewRoomName}
                  placeholder={t.roomTitlePlaceholder}
                  placeholderTextColor="#6B8E7C"
                />
              </View>

              {/* Visibility */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'الخصوصية' : 'Visibility'}
                </Text>
                <View style={[styles.pillsRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      newRoomVisibility === 'public' && styles.choicePillActive,
                    ]}
                    onPress={() => setNewRoomVisibility('public')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        newRoomVisibility === 'public' &&
                          styles.choicePillTextActive,
                      ]}
                    >
                      {t.visibilityPublic}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      newRoomVisibility === 'private' &&
                        styles.choicePillActive,
                    ]}
                    onPress={() => setNewRoomVisibility('private')}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        newRoomVisibility === 'private' &&
                          styles.choicePillTextActive,
                      ]}
                    >
                      {t.visibilityPrivate}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Voting License (`everyone` vs `invited`) */}
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'صلاحية التصويت' : 'Voting Permission'}
                </Text>
                <View style={styles.licenseSelectionCol}>
                  <TouchableOpacity
                    style={[
                      styles.licenseChoiceRow,
                      isRtl && styles.rtlRow,
                      newRoomLicense === 'everyone' &&
                        styles.licenseChoiceRowActive,
                    ]}
                    onPress={() => setNewRoomLicense('everyone')}
                  >
                    <View style={styles.licenseRadioCircle}>
                      {newRoomLicense === 'everyone' && (
                        <View style={styles.licenseRadioDot} />
                      )}
                    </View>
                    <View style={styles.licenseChoiceTextCol}>
                      <Text
                        style={[
                          styles.licenseChoiceTitle,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {t.licenseOpen}
                      </Text>
                      <Text
                        style={[
                          styles.licenseChoiceSub,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {t.licenseOpenDesc}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.licenseChoiceRow,
                      isRtl && styles.rtlRow,
                      newRoomLicense === 'invited' &&
                        styles.licenseChoiceRowActive,
                    ]}
                    onPress={() => setNewRoomLicense('invited')}
                  >
                    <View style={styles.licenseRadioCircle}>
                      {newRoomLicense === 'invited' && (
                        <View style={styles.licenseRadioDot} />
                      )}
                    </View>
                    <View style={styles.licenseChoiceTextCol}>
                      <Text
                        style={[
                          styles.licenseChoiceTitle,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {t.licenseInvitedOnly}
                      </Text>
                      <Text
                        style={[
                          styles.licenseChoiceSub,
                          isRtl ? styles.alignRtlText : styles.alignLtrText,
                        ]}
                      >
                        {t.licenseInvitedOnlyDesc}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Optional iBeacon */}
              <View style={styles.inputGroup}>
                <TouchableOpacity
                  style={[styles.starterToggleRow, isRtl && styles.rtlRow]}
                  onPress={() => setUseBeacon((p) => !p)}
                >
                  <View
                    style={[
                      styles.starterCheckbox,
                      useBeacon && styles.starterCheckboxChecked,
                    ]}
                  >
                    {useBeacon && <CheckSmallIcon size={14} color="#0A221C" />}
                  </View>
                  <Text style={styles.starterToggleLabel}>
                    {lang === 'ar'
                      ? 'استخدام إشارة iBeacon لهذا المجلس'
                      : 'Use an iBeacon for this Majlis'}
                  </Text>
                </TouchableOpacity>
                {useBeacon && (
                  <>
                    <Text style={styles.inputLabel}>UUID</Text>
                    <TextInput
                      style={[styles.textInput, { marginBottom: 8 }]}
                      value={beaconUuid}
                      onChangeText={setBeaconUuid}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholderTextColor="#6B8E7C"
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Major</Text>
                        <TextInput
                          style={styles.textInput}
                          value={beaconMajor}
                          onChangeText={setBeaconMajor}
                          keyboardType="number-pad"
                          maxLength={5}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Minor</Text>
                        <TextInput
                          style={styles.textInput}
                          value={beaconMinor}
                          onChangeText={setBeaconMinor}
                          keyboardType="number-pad"
                          maxLength={5}
                        />
                      </View>
                    </View>
                  </>
                )}
              </View>

              {/* Optional Opening Surah */}
              <View style={styles.inputGroup}>
                <TouchableOpacity
                  style={[styles.starterToggleRow, isRtl && styles.rtlRow]}
                  onPress={() => setIncludeStarterTrack((p) => !p)}
                >
                  <View
                    style={[
                      styles.starterCheckbox,
                      includeStarterTrack && styles.starterCheckboxChecked,
                    ]}
                  >
                    {includeStarterTrack && (
                      <CheckSmallIcon size={14} color="#0A221C" />
                    )}
                  </View>
                  <Text style={styles.starterToggleLabel}>
                    {lang === 'ar'
                      ? 'بدء الحلقة بسورة افتتاحية الآن'
                      : 'Start circle with an opening Surah'}
                  </Text>
                </TouchableOpacity>

                {includeStarterTrack && (
                  <>
                    <View
                      style={[
                        styles.suggestSelectionBanner,
                        isRtl && styles.rtlRow,
                      ]}
                    >
                      <TouchableOpacity
                        style={[
                          styles.suggestBannerPill,
                          createTab === 'surah' &&
                            styles.suggestBannerPillActive,
                          isRtl && styles.rtlRow,
                        ]}
                        onPress={() => setCreateTab('surah')}
                      >
                        <Text style={styles.suggestBannerLabel}>
                          {lang === 'ar' ? 'السورة:' : 'Surah:'}
                        </Text>
                        <Text
                          style={styles.suggestBannerValue}
                          numberOfLines={1}
                        >
                          {lang === 'ar'
                            ? `سورة ${createSurahObj.nameAr}`
                            : `Surah ${createSurahObj.nameEn}`}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.suggestBannerPill,
                          createTab === 'reciter' &&
                            styles.suggestBannerPillActive,
                          isRtl && styles.rtlRow,
                        ]}
                        onPress={() => setCreateTab('reciter')}
                      >
                        <Text style={styles.suggestBannerLabel}>
                          {lang === 'ar' ? 'القارئ:' : 'Qari:'}
                        </Text>
                        <Text
                          style={styles.suggestBannerValue}
                          numberOfLines={1}
                        >
                          {lang === 'ar'
                            ? createReciterObj.nameAr
                            : createReciterObj.nameEn}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View
                      style={[styles.riwayahPickerRow, isRtl && styles.rtlRow]}
                    >
                      <Text style={styles.riwayahPickerLabel}>
                        {lang === 'ar' ? 'الرواية:' : 'Riwayah:'}
                      </Text>
                      <View
                        style={[
                          styles.riwayahPillsGroup,
                          isRtl && styles.rtlRow,
                        ]}
                      >
                        {(['hafs', 'warsh'] as const).map((rw) => {
                          const supported = reciterSupportsRiwayah(
                            createReciterObj,
                            rw
                          );
                          const active = createRiwayah === rw;
                          return (
                            <TouchableOpacity
                              key={rw}
                              disabled={!supported}
                              style={[
                                styles.riwayahSmallPill,
                                active && styles.riwayahSmallPillActive,
                                !supported && styles.riwayahSmallPillDisabled,
                              ]}
                              onPress={() => supported && setCreateRiwayah(rw)}
                            >
                              <Text
                                style={[
                                  styles.riwayahSmallPillText,
                                  active && styles.riwayahSmallPillTextActive,
                                ]}
                              >
                                {rw === 'warsh'
                                  ? lang === 'ar'
                                    ? 'ورش'
                                    : 'Warsh'
                                  : lang === 'ar'
                                    ? 'حفص'
                                    : 'Hafs'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <View
                      style={[
                        styles.pickerSearchWrapper,
                        isRtl && styles.searchBarRtl,
                      ]}
                    >
                      <View style={styles.searchIconBox}>
                        <SearchIcon size={16} color="#6B8E7C" />
                      </View>
                      <TextInput
                        style={[
                          styles.pickerSearchInput,
                          isRtl && styles.rtlInput,
                          { fontFamily: FONTS.tajawal },
                        ]}
                        value={
                          createTab === 'surah'
                            ? createSurahSearch
                            : createReciterSearch
                        }
                        onChangeText={
                          createTab === 'surah'
                            ? setCreateSurahSearch
                            : setCreateReciterSearch
                        }
                        placeholder={
                          createTab === 'surah'
                            ? lang === 'ar'
                              ? 'ابحث باسم السورة...'
                              : 'Filter Surahs...'
                            : lang === 'ar'
                              ? 'ابحث باسم القارئ...'
                              : 'Filter Reciters...'
                        }
                        placeholderTextColor="#6B8E7C"
                      />
                    </View>

                    <View style={styles.createPickerListContainer}>
                      <ScrollView
                        nestedScrollEnabled
                        style={styles.createPickerScroll}
                        contentContainerStyle={styles.pickerListContent}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                      >
                        {createTab === 'surah'
                          ? createFilteredSurahs.map((surah) => {
                              const isSelected =
                                createSurahNumber === surah.number;
                              return (
                                <TouchableOpacity
                                  key={surah.number}
                                  style={[
                                    styles.pickerItemRow,
                                    isRtl && styles.rtlRow,
                                    isSelected && styles.pickerItemRowSelected,
                                  ]}
                                  onPress={() =>
                                    setCreateSurahNumber(surah.number)
                                  }
                                >
                                  <View
                                    style={[
                                      styles.surahNumBadge,
                                      isSelected &&
                                        styles.surahNumBadgeSelected,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.surahNumText,
                                        isSelected &&
                                          styles.surahNumTextSelected,
                                      ]}
                                    >
                                      {surah.number}
                                    </Text>
                                  </View>
                                  <View
                                    style={[
                                      styles.pickerItemTextCol,
                                      isRtl
                                        ? styles.alignRtl
                                        : styles.alignLtr,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.pickerItemPrimary,
                                        isSelected &&
                                          styles.pickerItemPrimarySelected,
                                      ]}
                                    >
                                      {lang === 'ar'
                                        ? `سورة ${surah.nameAr}`
                                        : `Surah ${surah.nameEn}`}
                                    </Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })
                          : createFilteredReciters.map((reciter) => {
                              const isSelected =
                                createReciterId === reciter.id;
                              return (
                                <TouchableOpacity
                                  key={reciter.id}
                                  style={[
                                    styles.pickerItemRow,
                                    isRtl && styles.rtlRow,
                                    isSelected && styles.pickerItemRowSelected,
                                  ]}
                                  onPress={() => {
                                    setCreateReciterId(reciter.id);
                                    if (
                                      !reciterSupportsRiwayah(
                                        reciter,
                                        createRiwayah
                                      )
                                    ) {
                                      setCreateRiwayah(reciter.defaultRiwayah);
                                    }
                                  }}
                                >
                                  <View
                                    style={[
                                      styles.qariIconBadge,
                                      isSelected &&
                                        styles.qariIconBadgeSelected,
                                    ]}
                                  >
                                    <HeadphonesIcon
                                      size={16}
                                      color="#D4AF37"
                                    />
                                  </View>
                                  <View
                                    style={[
                                      styles.pickerItemTextCol,
                                      isRtl
                                        ? styles.alignRtl
                                        : styles.alignLtr,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.pickerItemPrimary,
                                        isSelected &&
                                          styles.pickerItemPrimarySelected,
                                      ]}
                                    >
                                      {lang === 'ar'
                                        ? reciter.nameAr
                                        : reciter.nameEn}
                                    </Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                      </ScrollView>
                    </View>
                  </>
                )}
              </View>

              {createError && (
                <View style={styles.createErrorBox} accessibilityRole="alert">
                  <Text style={styles.createErrorText}>{createError}</Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.primaryActionButton}
                disabled={isCreatingRoom}
                onPress={() => void handleCreateRoom()}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>
                  {isCreatingRoom
                    ? lang === 'ar'
                      ? 'جاري الإنشاء...'
                      : 'Creating...'
                    : t.startCircleAction}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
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
    backgroundColor: '#0A221C',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 18 : 16,
    paddingBottom: 34,
  },
  rtlRow: {
    flexDirection: 'row-reverse',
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
  createErrorBox: {
    backgroundColor: 'rgba(224, 109, 109, 0.14)',
    borderColor: '#E06D6D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  createErrorText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#F2A0A0',
    textAlign: 'center',
  },
  toastBanner: {
    marginHorizontal: 18,
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#17483A',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  toastBannerText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#F8F5EE',
    textAlign: 'center',
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerTitles: {
    flex: 1,
  },
  screenTitle: {
    fontSize: 25,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  createCircleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    gap: 6,
  },
  createCircleBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0A221C',
  },
  statusBannersBox: {
    marginBottom: 14,
  },
  liveStatusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(45, 212, 191, 0.1)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.22)',
  },
  pulsingGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2DD4BF',
  },
  liveStatusText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '600',
    color: '#2DD4BF',
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    backgroundColor: '#133A30',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  searchBarRtl: {
    flexDirection: 'row-reverse',
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#FFFFFF',
    height: '100%',
  },
  rtlInput: {
    textAlign: 'right',
  },
  searchIconBox: {
    marginHorizontal: 4,
  },
  filterTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#133A30',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  categoryPillActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.18)',
    borderColor: '#D4AF37',
  },
  categoryPillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A9E96',
  },
  categoryPillTextActive: {
    color: '#D4AF37',
    fontWeight: '700',
  },
  loadingCenterBox: {
    paddingVertical: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCirclesCard: {
    backgroundColor: '#133A30',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.22)',
    padding: 26,
    alignItems: 'center',
    gap: 10,
  },
  emptyCirclesTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  emptyCirclesSub: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#8A9E96',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  noFilterMatchesBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  featuredContainer: {
    marginBottom: 22,
  },
  featuredCard: {
    backgroundColor: '#143D32',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
  },
  featuredBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 12,
  },
  livePulseTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 6,
  },
  pulsingRedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F87171',
  },
  livePulseTagText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FCA5A5',
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  visibilityBadge: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 10,
  },
  visibilityBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#D4AF37',
  },
  featuredListenersTag: {
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 10,
  },
  featuredListenersText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  featuredTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  featuredHost: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#9CB2A9',
    marginBottom: 10,
  },
  featuredQueueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B2720',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 7,
    marginBottom: 14,
    width: '100%',
  },
  featuredQueueBannerText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#F0CE63',
    fontWeight: '600',
  },
  joinFeaturedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D4AF37',
    borderRadius: 16,
    paddingVertical: 11,
    width: '100%',
    gap: 8,
  },
  joinFeaturedBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '800',
    color: '#0A221C',
  },
  circlesListSection: {
    gap: 12,
  },
  circlesListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  circlesStack: {
    gap: 11,
  },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 12,
  },
  roomCardJoined: {
    borderColor: '#D4AF37',
    backgroundColor: '#164438',
  },
  roomIconBox: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(107, 142, 124, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomDetailsCol: {
    flex: 1,
    gap: 3,
  },
  roomBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 2,
  },
  visibilityPillSmall: {
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  visibilityPillPrivate: {
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
  },
  visibilityPillSmallText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#D4E2DC',
  },
  licensePillInvited: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  licensePillInvitedText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '600',
    color: '#9CB2A9',
  },
  ownerBadgeSmall: {
    backgroundColor: 'rgba(212, 175, 55, 0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  ownerBadgeSmallText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#F0CE63',
  },
  memberBadgeSmall: {
    backgroundColor: 'rgba(45, 212, 191, 0.16)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  memberBadgeSmallText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  roomTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  roomNextInQueue: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#9CB2A9',
  },
  roomActionCol: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  liveListenersBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 10,
    gap: 5,
  },
  liveGreenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2DD4BF',
  },
  liveListenersCount: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  roomJoinMiniBtn: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)',
  },
  roomJoinMiniBtnActive: {
    backgroundColor: '#D4AF37',
  },
  roomJoinMiniBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#D4AF37',
  },
  roomJoinMiniBtnTextActive: {
    color: '#0A221C',
  },

  /* Active Room Bottom Sheet */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'flex-end',
  },
  activeRoomSheet: {
    backgroundColor: '#0E2D24',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    minHeight: '62%',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  sheetHandleBar: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  activeRoomHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 10,
  },
  activeRoomTitleBox: {
    flex: 1,
    gap: 4,
  },
  activeBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  activeLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 5,
  },
  activeLivePillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '800',
    color: '#2DD4BF',
  },
  openVotePill: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  openVotePillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#F0CE63',
  },
  activeRoomTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  activeRoomHost: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#8A9E96',
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#153D31',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScrollView: {
    flex: 1,
  },
  sheetScrollContent: {
    paddingBottom: 24,
    gap: 14,
  },
  roomToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolbarMembershipBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 14,
  },
  toolbarMembershipBtnJoined: {
    backgroundColor: '#153D31',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  toolbarMembershipBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A221C',
  },
  toolbarMembershipBtnTextJoined: {
    color: '#D4E2DC',
  },
  toolbarManageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#153D31',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)',
  },
  toolbarManageBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
  },
  toolbarAdvanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  toolbarAdvanceBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '800',
    color: '#0A221C',
  },

  /* Owner Manage Panel */
  ownerManageCard: {
    backgroundColor: '#0A221C',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
    gap: 10,
  },
  manageSectionHeading: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#F0CE63',
  },
  manageDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 4,
  },
  saveSettingsSmallBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
  saveSettingsSmallBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A221C',
  },
  inviteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inviteUsernameField: {
    flex: 1,
    backgroundColor: '#133A30',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  inviteAddBtn: {
    backgroundColor: '#D4AF37',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  inviteAddBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '800',
    color: '#0A221C',
  },
  invitedMembersStack: {
    gap: 6,
  },
  invitedMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#133A30',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  invitedMemberName: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  removeInviteSmallBtn: {
    padding: 4,
  },
  deleteRoomOutlineBtn: {
    borderRadius: 12,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.3)',
  },
  deleteRoomOutlineBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  confirmDeleteInlineBox: {
    backgroundColor: 'rgba(127, 29, 29, 0.35)',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  confirmDeletePrompt: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FECACA',
    textAlign: 'center',
  },
  confirmButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  confirmCancelBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  confirmDangerSolidBtn: {
    flex: 1,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  confirmDangerSolidBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* Currently Playing Card */
  currentlyPlayingBox: {
    backgroundColor: '#143D32',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)',
    gap: 10,
  },
  playingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  playingTag: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '800',
    color: '#D4AF37',
    letterSpacing: 0.8,
  },
  playingDuration: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#9CB2A9',
    fontWeight: '600',
  },
  nowPlayingMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nowPlayingPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingInfoCol: {
    flex: 1,
    gap: 2,
  },
  playingSurah: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  playingQari: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#B8CCC3',
  },
  audioProgressBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  audioProgressBarFill: {
    height: '100%',
    backgroundColor: '#D4AF37',
    borderRadius: 3,
  },
  nothingPlayingBox: {
    gap: 6,
  },
  nothingPlayingText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#9CB2A9',
    lineHeight: 19,
  },

  /* Queue Section */
  queueSectionBox: {
    gap: 10,
  },
  queueHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  queueTitles: {
    flex: 1,
    gap: 2,
  },
  queueMainTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 16.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  queueSubTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    lineHeight: 17,
  },
  suggestTrackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    gap: 5,
  },
  suggestTrackBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0A221C',
  },
  lockedVoteHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    borderRadius: 12,
    padding: 10,
  },
  lockedVoteHintText: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#F0CE63',
  },
  emptyQueueBox: {
    backgroundColor: '#0A221C',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
  },
  queueTrackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 10,
  },
  queueTrackCardTop: {
    borderColor: 'rgba(212, 175, 55, 0.55)',
    backgroundColor: '#174538',
  },
  rankBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#0A221C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBoxTop: {
    backgroundColor: 'rgba(212, 175, 55, 0.22)',
  },
  rankNumber: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '800',
    color: '#8A9E96',
  },
  rankNumberTop: {
    color: '#F0CE63',
  },
  queueTrackInfo: {
    flex: 1,
    gap: 2,
  },
  nextToPlayPill: {
    backgroundColor: 'rgba(212, 175, 55, 0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 2,
  },
  nextToPlayPillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 9.5,
    fontWeight: '800',
    color: '#F0CE63',
  },
  queueSurahTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  queueQariName: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    color: '#9CB2A9',
  },
  suggestedByText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#6B8E7C',
  },
  queueActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeSuggestionIconBtn: {
    padding: 6,
  },
  voteActionBtn: {
    minWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: '#0A221C',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    gap: 1,
  },
  voteActionBtnActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },
  voteActionBtnDisabled: {
    opacity: 0.45,
  },
  voteActionBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '800',
    color: '#D4AF37',
  },
  voteActionBtnTextActive: {
    color: '#0A221C',
  },
  voteBtnSmallLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#9CB2A9',
  },
  leaveRoomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.25)',
    marginTop: 6,
  },
  leaveRoomButtonText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#F87171',
  },

  /* Suggest & Create Modals */
  suggestModalSheet: {
    backgroundColor: '#0E2D24',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '88%',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  createModalSheet: {
    backgroundColor: '#0E2D24',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '90%',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  createModalContent: {
    paddingBottom: 20,
    gap: 4,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitleText: {
    fontFamily: FONTS.tajawal,
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#153D31',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestSelectionBanner: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  suggestBannerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0A221C',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  suggestBannerPillActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#153D31',
  },
  suggestBannerLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
  },
  suggestBannerValue: {
    flex: 1,
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#F0CE63',
  },
  riwayahPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  riwayahPickerLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4E2DC',
  },
  riwayahPillsGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  riwayahSmallPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#0A221C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  riwayahSmallPillActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },
  riwayahSmallPillDisabled: {
    opacity: 0.35,
  },
  riwayahSmallPillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#9CB2A9',
  },
  riwayahSmallPillTextActive: {
    color: '#0A221C',
  },
  suggestTabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  suggestTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#0A221C',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  suggestTabBtnActive: {
    backgroundColor: '#174538',
    borderColor: '#D4AF37',
  },
  suggestTabBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A9E96',
  },
  suggestTabBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  pickerSearchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    backgroundColor: '#0A221C',
    borderRadius: 12,
    paddingHorizontal: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#FFFFFF',
    height: '100%',
  },
  pickerListScroll: {
    maxHeight: 250,
    marginBottom: 12,
  },
  pickerListContent: {
    gap: 6,
  },
  pickerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  pickerItemRowSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#184A3C',
  },
  surahNumBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#0A221C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahNumBadgeSelected: {
    backgroundColor: '#D4AF37',
  },
  surahNumText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  surahNumTextSelected: {
    color: '#0A221C',
  },
  qariIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0A221C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qariIconBadgeSelected: {
    backgroundColor: 'rgba(212, 175, 55, 0.22)',
  },
  pickerItemTextCol: {
    flex: 1,
  },
  pickerItemPrimary: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pickerItemPrimarySelected: {
    color: '#F0CE63',
  },
  pickerItemSecondary: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
  },
  pickerCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerUncheckCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  primaryActionButton: {
    backgroundColor: '#D4AF37',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryActionButtonText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '800',
    color: '#0A221C',
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4E2DC',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#0A221C',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.22)',
  },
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
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  choicePillActive: {
    backgroundColor: '#184A3C',
    borderColor: '#D4AF37',
  },
  choicePillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A9E96',
  },
  choicePillTextActive: {
    color: '#F0CE63',
    fontWeight: '700',
  },
  licenseSelectionCol: {
    gap: 8,
  },
  licenseChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A221C',
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  licenseChoiceRowActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#164236',
  },
  licenseRadioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.8,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  licenseRadioDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#D4AF37',
  },
  licenseChoiceTextCol: {
    flex: 1,
  },
  licenseChoiceTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  licenseChoiceSub: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
    marginTop: 2,
  },
  starterToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 10,
  },
  starterCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starterCheckboxChecked: {
    backgroundColor: '#D4AF37',
  },
  starterToggleLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#D4E2DC',
  },
  createPickerListContainer: {
    maxHeight: 170,
  },
  createPickerScroll: {
    maxHeight: 170,
  },
});
