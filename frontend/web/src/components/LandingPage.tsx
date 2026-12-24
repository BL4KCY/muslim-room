'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { quranKareemCalligraphyUrl } from '../data/assets';
import { UserProfile } from '../types/quran';
import {
  POPULAR_RECITERS,
  WEB_QURAN_SURAHS,
  MOST_LISTENED_SURAHS,
  PopularReciter,
  RiwayahType,
  WebSurahItem,
  buildSurahAudioUrl,
  resolveReciterMp3Target,
  resolveWebTrackDisplay,
  resolveWebVoteTrackRef,
} from '../data/recitersCatalog';
import {
  ApiWebInviteOut,
  ApiWebPlaylistDetail,
  ApiWebTrackOut,
  ApiWebTrackRef,
  ApiWebVoteEventDetail,
  ApiWebVoteEventSummary,
  ApiWebVoteInviteOut,
  ApiWebVoteSuggestion,
  WebApiError,
  WebPlaylistEditLicense,
  WebPlaylistRealtimeClient,
  WebPlaylistVisibility,
  WebVoteLicense,
  WebVoteRoomPlaybackSync,
  WebVoteRoomRealtimeClient,
  WebVoteVisibility,
  addWebPlaylistTrack,
  advanceWebVoteEvent,
  createWebPlaylist,
  createWebVoteEvent,
  deleteWebPlaylist,
  deleteWebVoteEvent,
  getWebPlaylist,
  getWebVoteEvent,
  inviteToWebVoteEvent,
  joinWebPlaylist,
  joinWebVoteEvent,
  leaveWebPlaylist,
  leaveWebVoteEvent,
  listWebPlaylistDetails,
  listWebPlaylistInvites,
  listWebVoteEventInvites,
  listWebVoteEvents,
  loadWebPreferredReciterId,
  moveWebPlaylistTrack,
  removeWebPlaylistInvite,
  removeWebPlaylistTrack,
  removeWebVoteEventInvite,
  removeWebVoteSuggestion,
  saveWebPreferredReciterId,
  setWebPlaylistInvite,
  suggestWebVoteTrack,
  unvoteWebSuggestion,
  updateWebPlaylist,
  updateWebVoteEvent,
  voteWebSuggestion,
} from '../services/api';
import {
  DEFAULT_MAJLIS_BEACON,
  MajlisBeacon,
  MajlisBeaconFields,
  majlisBeaconError,
  majlisBeaconTakenError,
  toBeaconInput,
} from './MajlisBeacon';
import {
  EMPTY_PLACE_TIME,
  MajlisPlaceTime,
  MajlisPlaceTimeBadges,
  MajlisPlaceTimeFields,
  fromLocalInput,
  placeTimeError,
  toLocalInput,
} from './MajlisSchedule';
import { SettingsPage, SettingsSection, SETTINGS_SECTIONS } from './SettingsPage';
import { createPortal } from 'react-dom';
import { PRIVACY_POLICY } from '../content/privacy';

interface LandingPageProps {
  lang: Language;
  onToggleLang: () => void;
  onNavigateAuth: (initialMode: 'login' | 'signup') => void;
  user?: UserProfile | null;
  onUpdateUser?: (patch: Partial<UserProfile>) => void;
  onLogout?: () => void;
}

interface ReciterPortraitProps {
  reciter: PopularReciter;
  className?: string;
}

interface WebRecentEntry {
  reciterId: string;
  surahNumber: number;
  riwayah: RiwayahType;
  playedAt: number;
}

const WEB_RECENTS_LIMIT = 20;

function loadWebRecents(storageId: string): WebRecentEntry[] {
  try {
    const raw = window.localStorage.getItem(`qr_web_recent_tracks_${storageId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is WebRecentEntry =>
          !!e &&
          typeof e === 'object' &&
          typeof (e as WebRecentEntry).reciterId === 'string' &&
          Number.isInteger((e as WebRecentEntry).surahNumber) &&
          (e as WebRecentEntry).surahNumber >= 1 &&
          (e as WebRecentEntry).surahNumber <= 114 &&
          ((e as WebRecentEntry).riwayah === 'hafs' || (e as WebRecentEntry).riwayah === 'warsh') &&
          typeof (e as WebRecentEntry).playedAt === 'number'
      )
      .slice(0, WEB_RECENTS_LIMIT);
  } catch {
    return [];
  }
}

function saveWebRecents(storageId: string, entries: WebRecentEntry[]) {
  try {
    window.localStorage.setItem(`qr_web_recent_tracks_${storageId}`, JSON.stringify(entries));
  } catch {
    /* storage unavailable */
  }
}

const ReciterPortrait: React.FC<ReciterPortraitProps> = ({ reciter, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (reciter.imageUrl && !imgFailed) {
    return (
      <img
        src={reciter.imageUrl}
        alt={reciter.nameEn}
        draggable={false}
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover select-none ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full flex items-center justify-center relative overflow-hidden select-none ${className}`}
      style={{
        background: `radial-gradient(circle at 50% 28%, ${reciter.accentColor} 0%, #082019 100%)`,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 160 160"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="80" cy="80" r="72" stroke="#D4AF37" strokeOpacity="0.14" strokeWidth="1.5" />
        {/* Shoulders / Attire */}
        {reciter.portraitStyle === 'gulf' && (
          <>
            {/* Ghutra Drape Behind Head */}
            <path
              d="M42 66 C38 98, 32 128, 30 156 L130 156 C128 128, 122 98, 118 66 Z"
              fill="#F4F1EA"
            />
            {/* Bisht / Cloak */}
            <path
              d="M20 160 C24 124, 44 108, 80 108 C116 108, 136 124, 140 160 Z"
              fill="#1E1915"
            />
            {/* White Thobe Center */}
            <path d="M62 108 L80 160 L98 108 Z" fill="#F7F5F0" />
            {/* Gold Bisht Trim */}
            <path d="M61 109 L75 160 M99 109 L85 160" stroke="#D4AF37" strokeWidth="2.5" />
          </>
        )}

        {reciter.portraitStyle === 'azhari' && (
          <>
            {/* Azhari Kaftan / Jubbah */}
            <path
              d="M22 160 C26 122, 46 106, 80 106 C114 106, 134 122, 138 160 Z"
              fill="#19332B"
            />
            <path d="M66 106 L80 152 L94 106 Z" fill="#F5F2EB" />
            <path d="M65 106 L78 160 M95 106 L82 160" stroke="#D4AF37" strokeOpacity="0.55" strokeWidth="1.8" />
          </>
        )}

        {reciter.portraitStyle === 'maghrebi' && (
          <>
            {/* Moroccan White Jellaba */}
            <path
              d="M22 160 C26 122, 46 106, 80 106 C114 106, 134 122, 138 160 Z"
              fill="#EFECE4"
            />
            <path d="M80 110 V160" stroke="#C8B273" strokeWidth="2" />
            <path d="M66 107 Q80 120 94 107" stroke="#C8B273" strokeWidth="2" fill="none" />
          </>
        )}

        {/* Neck & Face */}
        <rect x="69" y="92" width="22" height="18" rx="8" fill="#DFA987" />
        <ellipse cx="80" cy="72" rx="23" ry="26" fill="#EAC8A6" />

        {/* Dignified Beard */}
        <path
          d="M57 74 C57 93, 67 103, 80 103 C93 103, 103 93, 103 74 C100 84, 91 91, 80 91 C69 91, 60 84, 57 74 Z"
          fill="#2B241E"
        />
        <path
          d="M71 86 Q80 83 89 86"
          stroke="#2B241E"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Facial Features */}
        <path d="M67 66 Q72 64 76 66" stroke="#2B241E" strokeWidth="2" strokeLinecap="round" />
        <path d="M84 66 Q88 64 93 66" stroke="#2B241E" strokeWidth="2" strokeLinecap="round" />
        <circle cx="71.5" cy="71" r="2" fill="#1E1915" />
        <circle cx="88.5" cy="71" r="2" fill="#1E1915" />
        <path d="M75 89 Q80 92 85 89" stroke="#8C533E" strokeWidth="1.8" strokeLinecap="round" />

        {/* Headwear by Tradition */}
        {reciter.portraitStyle === 'gulf' && (
          <>
            <path
              d="M54 62 C54 41, 65 34, 80 34 C95 34, 106 41, 106 62 C102 55, 92 52, 80 52 C68 52, 58 55, 54 62 Z"
              fill="#FFFFFF"
            />
            {/* Black Igal */}
            <rect x="55" y="43" width="50" height="6.5" rx="3.2" fill="#181818" />
            <rect x="57" y="50" width="46" height="4.5" rx="2.2" fill="#262626" />
          </>
        )}

        {reciter.portraitStyle === 'azhari' && (
          <>
            {/* Red & White Azhari Imamah */}
            <path
              d="M56 58 C56 42, 66 36, 80 36 C94 36, 104 42, 104 58 Z"
              fill="#991B1B"
            />
            <rect x="54" y="48" width="52" height="11" rx="5.5" fill="#F8FAFC" />
          </>
        )}

        {reciter.portraitStyle === 'maghrebi' && (
          <>
            {/* White/Cream Kufi Tagiyah */}
            <path
              d="M56 60 C56 43, 66 37, 80 37 C94 37, 104 43, 104 60 Z"
              fill="#F8F5EE"
            />
            <path d="M56 59 H104" stroke="#D4AF37" strokeWidth="2" />
          </>
        )}
      </svg>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  onToggleLang,
  onNavigateAuth,
  user = null,
  onUpdateUser,
  onLogout,
}) => {
  const t = TRANSLATIONS[lang];

  // Left Playlists Sidebar (always visible) & Full Playlist Page state (connected to Backend + WebSocket)
  const [showSignInRequiredNotice, setShowSignInRequiredNotice] = useState(false);
  // Playlists sidebar: open by default on large screens, collapsed (overlay drawer) on small ones
  const [isPlaylistsOpen, setIsPlaylistsOpen] = useState(true);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsPlaylistsOpen(false);
    }
  }, []);
  const [signInNoticeTarget, setSignInNoticeTarget] = useState<'playlist' | 'community'>('playlist');
  const [isCreatePlaylistModalOpen, setIsCreatePlaylistModalOpen] = useState(false);
  const [isAddSuratModalOpen, setIsAddSuratModalOpen] = useState(false);
  const [isManagePlaylistModalOpen, setIsManagePlaylistModalOpen] = useState(false);
  const [isShuffleEnabled, setIsShuffleEnabled] = useState(false);

  const [playlists, setPlaylists] = useState<ApiWebPlaylistDetail[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [activePlaylistId, setActivePlaylistId] = useState<number | null>(null);
  const [playlistToast, setPlaylistToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  // Create Playlist form state (no description)
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistVisibility, setNewPlaylistVisibility] =
    useState<WebPlaylistVisibility>('public');
  const [newPlaylistEditLicense, setNewPlaylistEditLicense] =
    useState<WebPlaylistEditLicense>('invited');
  const [isSubmittingPlaylist, setIsSubmittingPlaylist] = useState(false);

  // Manage Playlist form state + direct username invites + delete confirmation (owner only)
  const [editPlaylistName, setEditPlaylistName] = useState('');
  const [editPlaylistVisibility, setEditPlaylistVisibility] =
    useState<WebPlaylistVisibility>('public');
  const [editAllowListenersToAdd, setEditAllowListenersToAdd] = useState<boolean>(false);
  const [invitesList, setInvitesList] = useState<ApiWebInviteOut[]>([]);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteCanEdit, setInviteCanEdit] = useState(false);
  const [isSubmittingInvite, setIsSubmittingInvite] = useState(false);
  const [confirmDeletePlaylist, setConfirmDeletePlaylist] = useState(false);

  // Add Surat modal form state
  const [addSurahNumber, setAddSurahNumber] = useState<number>(1);
  const [addReciterId, setAddReciterId] = useState<string>(POPULAR_RECITERS[0].id);
  const [addRiwayah, setAddRiwayah] = useState<RiwayahType>(POPULAR_RECITERS[0].defaultRiwayah);
  const [isAddingTrack, setIsAddingTrack] = useState(false);

  // ================= LIVE COMMUNITY / MAJLIS ROOMS (`/trackvote` + WS) =================
  const [voteEvents, setVoteEvents] = useState<ApiWebVoteEventSummary[]>([]);
  const [isLoadingVoteEvents, setIsLoadingVoteEvents] = useState(false);
  const [activeVoteEvent, setActiveVoteEvent] =
    useState<ApiWebVoteEventDetail | null>(null);
  const [isLoadingActiveVote, setIsLoadingActiveVote] = useState(false);
  const [isMutatingVoteRoom, setIsMutatingVoteRoom] = useState(false);

  // Create Majlis Room modal state
  const [isCreateVoteRoomOpen, setIsCreateVoteRoomOpen] = useState(false);
  const [newVoteRoomName, setNewVoteRoomName] = useState('');
  const [newVotePlaceTime, setNewVotePlaceTime] =
    useState<MajlisPlaceTime>(EMPTY_PLACE_TIME);
  const [editVotePlaceTime, setEditVotePlaceTime] =
    useState<MajlisPlaceTime>(EMPTY_PLACE_TIME);
  const [newVoteVisibility, setNewVoteVisibility] =
    useState<WebVoteVisibility>('public');
  const [newVoteLicense, setNewVoteLicense] =
    useState<WebVoteLicense>('everyone');
  const [newVoteBeacon, setNewVoteBeacon] = useState<MajlisBeacon>(
    DEFAULT_MAJLIS_BEACON
  );
  const [createVoteError, setCreateVoteError] = useState<string | null>(null);
  const [newVoteWithStarter, setNewVoteWithStarter] = useState(true);
  const [newVoteSurahNumber, setNewVoteSurahNumber] = useState<number>(18);
  const [newVoteReciterId, setNewVoteReciterId] = useState<string>(
    POPULAR_RECITERS[0].id
  );
  const [newVoteRiwayah, setNewVoteRiwayah] = useState<RiwayahType>(
    POPULAR_RECITERS[0].defaultRiwayah
  );
  const [isCreatingVoteRoom, setIsCreatingVoteRoom] = useState(false);

  // Suggest Surah inside Active Majlis Room
  const [isSuggestVoteModalOpen, setIsSuggestVoteModalOpen] = useState(false);
  const [suggestSurahNumber, setSuggestSurahNumber] = useState<number>(18);
  const [suggestReciterId, setSuggestReciterId] = useState<string>(
    POPULAR_RECITERS[0].id
  );
  const [suggestRiwayah, setSuggestRiwayah] = useState<RiwayahType>(
    POPULAR_RECITERS[0].defaultRiwayah
  );
  const [isSubmittingVoteSuggestion, setIsSubmittingVoteSuggestion] =
    useState(false);

  // Owner Manage & Direct Username Invites inside Active Majlis Room
  const [isVoteManageOpen, setIsVoteManageOpen] = useState(false);
  const [editVoteName, setEditVoteName] = useState('');
  const [editVoteVisibility, setEditVoteVisibility] =
    useState<WebVoteVisibility>('public');
  const [editVoteLicense, setEditVoteLicense] =
    useState<WebVoteLicense>('everyone');
  const [voteInvitesList, setVoteInvitesList] = useState<ApiWebVoteInviteOut[]>(
    []
  );
  const [voteInviteUsername, setVoteInviteUsername] = useState('');
  const [isInvitingVoteUser, setIsInvitingVoteUser] = useState(false);
  const [confirmDeleteVoteRoom, setConfirmDeleteVoteRoom] = useState(false);

  // Dedicated Audio Player for `activeVoteEvent.now_playing`
  const voteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [voteAudioSrc, setVoteAudioSrc] = useState<string | undefined>(
    undefined
  );
  const [isVoteAudioPlaying, setIsVoteAudioPlaying] = useState(false);
  const [voteAudioProgress, setVoteAudioProgress] = useState(0);
  const loadedVoteTrackRef = useRef<ApiWebTrackRef | null>(null);
  const voteRealtimeRef = useRef<WebVoteRoomRealtimeClient | null>(null);
  const activeVoteEventRef = useRef<ApiWebVoteEventDetail | null>(null);
  activeVoteEventRef.current = activeVoteEvent;

  const showWebToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setPlaylistToast(msg);
    toastTimerRef.current = setTimeout(() => setPlaylistToast(null), 3000);
  }, []);

  const currentUserId = user ? Number(user.id) : null;
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const isPlaylistOwner = Boolean(
    user &&
      activePlaylist &&
      (activePlaylist.is_owner || activePlaylist.owner_id === currentUserId)
  );
  const canUserAddSurat = Boolean(user && activePlaylist && activePlaylist.can_edit);

  const requireAuthForFeature = (target: 'playlist' | 'community') => {
    setSignInNoticeTarget(target);
    setShowSignInRequiredNotice(true);
  };

  const loadPlaylistsFromBackend = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setIsLoadingPlaylists(true);
      try {
        const items = await listWebPlaylistDetails();
        setPlaylists(items);
      } catch (err) {
        if (!silent) {
          showWebToast(
            err instanceof Error
              ? err.message
              : lang === 'ar'
                ? 'تعذر تحميل قوائم التشغيل'
                : 'Unable to load playlists.'
          );
        }
      } finally {
        setIsLoadingPlaylists(false);
      }
    },
    [lang, showWebToast, user]
  );

  const loadOwnerInvites = useCallback(async (playlistId: number) => {
    try {
      const list = await listWebPlaylistInvites(playlistId);
      setInvitesList(list);
    } catch {
      setInvitesList([]);
    }
  }, []);

  const reloadSinglePlaylist = useCallback(
    async (playlistId: number) => {
      try {
        const detail = await getWebPlaylist(playlistId);
        setPlaylists((prev) => {
          const exists = prev.some((p) => p.id === detail.id);
          if (!exists) return [detail, ...prev];
          return prev.map((p) => (p.id === detail.id ? detail : p));
        });
        if (detail.is_owner) {
          loadOwnerInvites(detail.id);
        }
      } catch (err) {
        if (err instanceof WebApiError && err.status === 404) {
          setActivePlaylistId((prev) => (prev === playlistId ? null : prev));
          loadPlaylistsFromBackend(true);
        }
      }
    },
    [loadOwnerInvites, loadPlaylistsFromBackend]
  );

  const activePlaylistIdRef = useRef<number | null>(null);
  activePlaylistIdRef.current = activePlaylistId;
  const realtimeRef = useRef<WebPlaylistRealtimeClient | null>(null);

  useEffect(() => {
    if (!user) {
      setPlaylists([]);
      setActivePlaylistId(null);
      realtimeRef.current?.dispose();
      realtimeRef.current = null;
      return;
    }

    loadPlaylistsFromBackend();

    const client = new WebPlaylistRealtimeClient({
      onPlaylistUpdated: ({ playlistId, action }) => {
        loadPlaylistsFromBackend(true);
        if (action === 'deleted') {
          if (activePlaylistIdRef.current === playlistId) {
            setActivePlaylistId(null);
            setIsManagePlaylistModalOpen(false);
            showWebToast(
              lang === 'ar'
                ? 'تم حذف هذه القائمة من قِبل صاحبها'
                : 'This playlist was deleted by its owner.'
            );
          }
          return;
        }
        if (activePlaylistIdRef.current === playlistId) {
          reloadSinglePlaylist(playlistId);
        }
      },
      onAccessRevoked: (playlistId) => {
        if (activePlaylistIdRef.current === playlistId) {
          setActivePlaylistId(null);
          setIsManagePlaylistModalOpen(false);
          showWebToast(
            lang === 'ar'
              ? 'تم إيقاف صلاحية وصولك إلى هذه القائمة'
              : 'Your access to this playlist was removed.'
          );
        }
        loadPlaylistsFromBackend(true);
      },
      onReconnected: () => {
        loadPlaylistsFromBackend(true);
        if (activePlaylistIdRef.current !== null) {
          reloadSinglePlaylist(activePlaylistIdRef.current);
        }
      },
    });

    client.connect();
    realtimeRef.current = client;

    return () => {
      client.dispose();
      realtimeRef.current = null;
    };
  }, [lang, loadPlaylistsFromBackend, reloadSinglePlaylist, showWebToast, user]);

  useEffect(() => {
    realtimeRef.current?.watchPlaylist(activePlaylistId);
  }, [activePlaylistId]);

  // ================= LIVE COMMUNITY / MAJLIS ROOMS EFFECTS & HANDLERS =================
  const stopVoteRoomAudio = useCallback(() => {
    loadedVoteTrackRef.current = null;
    if (voteAudioRef.current) {
      voteAudioRef.current.pause();
    }
    setIsVoteAudioPlaying(false);
    setVoteAudioProgress(0);
    setVoteAudioSrc(undefined);
  }, []);

  const loadVoteEventsFromBackend = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setIsLoadingVoteEvents(true);
      try {
        const list = await listWebVoteEvents();
        setVoteEvents(list);
      } catch (err) {
        if (!silent) {
          showWebToast(
            err instanceof Error
              ? err.message
              : lang === 'ar'
                ? 'تعذر تحميل المجالس النشطة'
                : 'Unable to load Majlis rooms.'
          );
        }
      } finally {
        if (!silent) setIsLoadingVoteEvents(false);
      }
    },
    [lang, showWebToast, user]
  );

  const loadVoteOwnerInvites = useCallback(async (eventId: number) => {
    try {
      const list = await listWebVoteEventInvites(eventId);
      setVoteInvitesList(list);
    } catch {
      setVoteInvitesList([]);
    }
  }, []);

  const applyWebVoteDetail = useCallback(
    (detail: ApiWebVoteEventDetail, resetManage = false) => {
      setActiveVoteEvent(detail);
      setVoteEvents((prev) => {
        const exists = prev.some((item) => item.id === detail.id);
        if (!exists) return [detail, ...prev];
        return prev.map((item) => (item.id === detail.id ? detail : item));
      });
      setEditVoteName(detail.title);
      setEditVotePlaceTime({
        city: detail.city,
        startsAt: toLocalInput(detail.starts_at),
        endsAt: toLocalInput(detail.ends_at),
      });
      setEditVoteVisibility(detail.visibility);
      setEditVoteLicense(detail.vote_license);
      if (resetManage) {
        setIsVoteManageOpen(false);
        setConfirmDeleteVoteRoom(false);
      }
      if (detail.is_owner) {
        void loadVoteOwnerInvites(detail.id);
      } else {
        setVoteInvitesList([]);
      }
    },
    [loadVoteOwnerInvites]
  );

  const openWebVoteRoomById = useCallback(
    async (eventId: number) => {
      if (!user) {
        requireAuthForFeature('community');
        return;
      }
      // Pause standalone page audio so the room audio plays cleanly
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      }
      setIsLoadingActiveVote(true);
      try {
        const detail = await getWebVoteEvent(eventId);
        applyWebVoteDetail(detail, true);
      } catch (err) {
        if (err instanceof WebApiError && err.status === 404) {
          showWebToast(
            lang === 'ar'
              ? 'هذا المجلس لم يعد متاحاً'
              : 'This Majlis room is no longer available.'
          );
          void loadVoteEventsFromBackend(true);
        } else {
          showWebToast(
            err instanceof Error ? err.message : 'Could not open Majlis room.'
          );
        }
      } finally {
        setIsLoadingActiveVote(false);
      }
    },
    [applyWebVoteDetail, lang, loadVoteEventsFromBackend, showWebToast, user]
  );

  const reloadActiveVoteRoom = useCallback(
    async (eventId: number) => {
      try {
        const fresh = await getWebVoteEvent(eventId);
        applyWebVoteDetail(fresh, false);
      } catch (err) {
        if (err instanceof WebApiError && err.status === 404) {
          stopVoteRoomAudio();
          setActiveVoteEvent(null);
          showWebToast(
            lang === 'ar'
              ? 'أُغلق هذا المجلس أو تغيرت صلاحية الوصول'
              : 'This Majlis room was closed or access changed.'
          );
          void loadVoteEventsFromBackend(true);
        }
      }
    },
    [
      applyWebVoteDetail,
      lang,
      loadVoteEventsFromBackend,
      showWebToast,
      stopVoteRoomAudio,
    ]
  );

  useEffect(() => {
    if (!user) {
      setVoteEvents([]);
      stopVoteRoomAudio();
      setActiveVoteEvent(null);
      voteRealtimeRef.current?.dispose();
      voteRealtimeRef.current = null;
      return;
    }

    void loadVoteEventsFromBackend();

    const client = new WebVoteRoomRealtimeClient({
      onEventUpdated: ({ eventId, action }) => {
        const cur = activeVoteEventRef.current;
        if (action === 'deleted') {
          if (cur && cur.id === eventId) {
            stopVoteRoomAudio();
            setActiveVoteEvent(null);
            showWebToast(
              lang === 'ar'
                ? 'قام صاحب المجلس بإغلاقه'
                : 'The host deleted this Majlis room.'
            );
          }
          void loadVoteEventsFromBackend(true);
          return;
        }
        if (cur && cur.id === eventId) {
          void reloadActiveVoteRoom(eventId);
        }
        void loadVoteEventsFromBackend(true);
      },
      onAccessRevoked: (eventId) => {
        const cur = activeVoteEventRef.current;
        if (cur && cur.id === eventId) {
          stopVoteRoomAudio();
          setActiveVoteEvent(null);
          showWebToast(
            lang === 'ar'
              ? 'تم إيقاف صلاحية وصولك إلى هذا المجلس'
              : 'Your access to this Majlis room was removed.'
          );
        }
        void loadVoteEventsFromBackend(true);
      },
      onPlaybackSync: (eventId, sync: WebVoteRoomPlaybackSync) => {
        const cur = activeVoteEventRef.current;
        const el = voteAudioRef.current;
        if (!cur || cur.id !== eventId || cur.is_owner || !el) return;
        const np = cur.now_playing;
        if (
          !np ||
          np.reciter_id !== sync.reciter_id ||
          np.moshaf_id !== sync.moshaf_id ||
          np.surah_number !== sync.surah_number
        ) {
          return;
        }
        const lagSec = Math.max(
          0,
          Math.min(5, (Date.now() - sync.sent_at_ms) / 1000)
        );
        const targetPos = sync.playing
          ? sync.position_sec + lagSec
          : sync.position_sec;
        if (Math.abs((el.currentTime || 0) - targetPos) > 3.5) {
          el.currentTime = targetPos;
        }
        if (sync.playing && el.paused) {
          el.play()
            .then(() => setIsVoteAudioPlaying(true))
            .catch(() => setIsVoteAudioPlaying(false));
        } else if (!sync.playing && !el.paused) {
          el.pause();
          setIsVoteAudioPlaying(false);
        }
      },
      onReconnected: () => {
        void loadVoteEventsFromBackend(true);
        const cur = activeVoteEventRef.current;
        if (cur) {
          void reloadActiveVoteRoom(cur.id);
        }
      },
    });

    client.connect();
    voteRealtimeRef.current = client;

    return () => {
      client.dispose();
      voteRealtimeRef.current = null;
    };
  }, [
    lang,
    loadVoteEventsFromBackend,
    reloadActiveVoteRoom,
    showWebToast,
    stopVoteRoomAudio,
    user,
  ]);

  useEffect(() => {
    voteRealtimeRef.current?.watchEvent(
      activeVoteEvent ? activeVoteEvent.id : null
    );
    if (!activeVoteEvent) {
      stopVoteRoomAudio();
    }
  }, [activeVoteEvent, stopVoteRoomAudio]);

  // Load & play `activeVoteEvent.now_playing` whenever it changes
  useEffect(() => {
    const np = activeVoteEvent?.now_playing ?? null;
    if (!activeVoteEvent || !np) {
      if (loadedVoteTrackRef.current) {
        stopVoteRoomAudio();
      }
      return;
    }
    const prev = loadedVoteTrackRef.current;
    if (
      prev &&
      prev.reciter_id === np.reciter_id &&
      prev.moshaf_id === np.moshaf_id &&
      prev.surah_number === np.surah_number
    ) {
      return;
    }
    loadedVoteTrackRef.current = np;
    const resolved = resolveWebVoteTrackRef(
      np.reciter_id,
      np.moshaf_id,
      np.surah_number
    );
    setVoteAudioSrc(resolved.audioUrl);
    setVoteAudioProgress(0);
    window.setTimeout(() => {
      if (voteAudioRef.current) {
        voteAudioRef.current.load();
        voteAudioRef.current
          .play()
          .then(() => setIsVoteAudioPlaying(true))
          .catch(() => setIsVoteAudioPlaying(false));
      }
    }, 50);
  }, [activeVoteEvent, stopVoteRoomAudio]);

  // Owner broadcasts live playback position every 4s over WS `message`
  useEffect(() => {
    if (
      !activeVoteEvent ||
      !activeVoteEvent.is_owner ||
      !activeVoteEvent.now_playing
    ) {
      return;
    }
    const eventId = activeVoteEvent.id;
    const np = activeVoteEvent.now_playing;
    const timer = window.setInterval(() => {
      const el = voteAudioRef.current;
      if (!el) return;
      voteRealtimeRef.current?.sendPlaybackSync(eventId, {
        reciter_id: np.reciter_id,
        moshaf_id: np.moshaf_id,
        surah_number: np.surah_number,
        position_sec: el.currentTime || 0,
        playing: !el.paused,
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeVoteEvent]);

  const handleToggleVoteRoomAudio = () => {
    const el = voteAudioRef.current;
    const cur = activeVoteEvent;
    if (!el || !cur || !cur.now_playing) return;
    if (!el.paused) {
      el.pause();
      setIsVoteAudioPlaying(false);
      if (cur.is_owner) {
        voteRealtimeRef.current?.sendPlaybackSync(cur.id, {
          reciter_id: cur.now_playing.reciter_id,
          moshaf_id: cur.now_playing.moshaf_id,
          surah_number: cur.now_playing.surah_number,
          position_sec: el.currentTime || 0,
          playing: false,
        });
      }
    } else {
      el.play()
        .then(() => {
          setIsVoteAudioPlaying(true);
          if (cur.is_owner && cur.now_playing) {
            voteRealtimeRef.current?.sendPlaybackSync(cur.id, {
              reciter_id: cur.now_playing.reciter_id,
              moshaf_id: cur.now_playing.moshaf_id,
              surah_number: cur.now_playing.surah_number,
              position_sec: el.currentTime || 0,
              playing: true,
            });
          }
        })
        .catch(() => setIsVoteAudioPlaying(false));
    }
  };

  const handleVoteAudioEnded = () => {
    setIsVoteAudioPlaying(false);
    setVoteAudioProgress(0);
    const cur = activeVoteEventRef.current;
    if (cur && cur.is_owner && cur.suggestions.length > 0) {
      advanceWebVoteEvent(cur.id)
        .then((detail) => applyWebVoteDetail(detail, false))
        .catch(() => {
          // Ignore concurrent advance
        });
    }
  };

  const handleCreateVoteRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isCreatingVoteRoom) return;
    const cleanName = newVoteRoomName
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim();
    if (!cleanName) return;
    const formError =
      placeTimeError(newVotePlaceTime, lang) ||
      majlisBeaconError(newVoteBeacon, lang);
    setCreateVoteError(formError);
    if (formError) return;

    setIsCreatingVoteRoom(true);
    try {
      let detail = await createWebVoteEvent({
        title: cleanName.slice(0, 100),
        city: newVotePlaceTime.city,
        starts_at: fromLocalInput(newVotePlaceTime.startsAt),
        ends_at: fromLocalInput(newVotePlaceTime.endsAt),
        visibility: newVoteVisibility,
        vote_license: newVoteLicense,
        beacon: toBeaconInput(newVoteBeacon),
      });

      if (newVoteWithStarter) {
        const rec =
          POPULAR_RECITERS.find((r) => r.id === newVoteReciterId) ||
          POPULAR_RECITERS[0];
        const target = resolveReciterMp3Target(rec, newVoteRiwayah);
        try {
          detail = await suggestWebVoteTrack(detail.id, {
            reciter_id: target.reciterId,
            moshaf_id: target.moshafId,
            surah_number: newVoteSurahNumber,
          });
          detail = await advanceWebVoteEvent(detail.id);
        } catch {
          // Keep created room even if starter track step fails
        }
      }

      setIsCreateVoteRoomOpen(false);
      setNewVoteRoomName('');
      setNewVotePlaceTime(EMPTY_PLACE_TIME);
      setNewVoteBeacon(DEFAULT_MAJLIS_BEACON);
      await loadVoteEventsFromBackend(true);
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      }
      applyWebVoteDetail(detail, true);
    } catch (err) {
      const isBeaconTaken =
        newVoteBeacon.enabled && err instanceof WebApiError && err.status === 409;
      setCreateVoteError(
        isBeaconTaken
          ? majlisBeaconTakenError(lang)
          : err instanceof Error
            ? err.message
            : 'Failed to create Majlis room.'
      );
    } finally {
      setIsCreatingVoteRoom(false);
    }
  };

  const handleToggleWebVoteMembership = async () => {
    if (!activeVoteEvent || activeVoteEvent.is_owner || isMutatingVoteRoom) {
      return;
    }
    setIsMutatingVoteRoom(true);
    try {
      if (activeVoteEvent.is_member) {
        const wasPrivate = activeVoteEvent.visibility === 'private';
        await leaveWebVoteEvent(activeVoteEvent.id);
        if (wasPrivate) {
          stopVoteRoomAudio();
          setActiveVoteEvent(null);
        } else {
          const fresh = await getWebVoteEvent(activeVoteEvent.id);
          applyWebVoteDetail(fresh, false);
        }
      } else {
        const joined = await joinWebVoteEvent(activeVoteEvent.id);
        applyWebVoteDetail(joined, false);
      }
      await loadVoteEventsFromBackend(true);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not update membership.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleSuggestWebVoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVoteEvent || isSubmittingVoteSuggestion) return;
    setIsSubmittingVoteSuggestion(true);
    try {
      const rec =
        POPULAR_RECITERS.find((r) => r.id === suggestReciterId) ||
        POPULAR_RECITERS[0];
      const target = resolveReciterMp3Target(rec, suggestRiwayah);
      let detail = await suggestWebVoteTrack(activeVoteEvent.id, {
        reciter_id: target.reciterId,
        moshaf_id: target.moshafId,
        surah_number: suggestSurahNumber,
      });

      if (!detail.suggestions.some((s) => s.voted)) {
        const created = detail.suggestions.find(
          (s) =>
            s.reciter_id === target.reciterId &&
            s.moshaf_id === target.moshafId &&
            s.surah_number === suggestSurahNumber
        );
        if (created) {
          try {
            detail = await voteWebSuggestion(activeVoteEvent.id, created.id);
          } catch {
            // Keep suggestion if auto-vote skipped
          }
        }
      }

      applyWebVoteDetail(detail, false);
      setIsSuggestVoteModalOpen(false);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not suggest Surah.'
      );
    } finally {
      setIsSubmittingVoteSuggestion(false);
    }
  };

  const handleToggleWebSuggestionVote = async (sug: ApiWebVoteSuggestion) => {
    if (!activeVoteEvent || isMutatingVoteRoom) return;
    if (!activeVoteEvent.can_vote) {
      showWebToast(
        lang === 'ar'
          ? 'انضم إلى المجلس لتتمكن من التصويت'
          : 'Join this Majlis room to vote.'
      );
      return;
    }
    setIsMutatingVoteRoom(true);
    try {
      const detail = sug.voted
        ? await unvoteWebSuggestion(activeVoteEvent.id, sug.id)
        : await voteWebSuggestion(activeVoteEvent.id, sug.id);
      applyWebVoteDetail(detail, false);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not submit vote.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleRemoveWebSuggestion = async (suggestionId: number) => {
    if (!activeVoteEvent || isMutatingVoteRoom) return;
    setIsMutatingVoteRoom(true);
    try {
      const detail = await removeWebVoteSuggestion(
        activeVoteEvent.id,
        suggestionId
      );
      applyWebVoteDetail(detail, false);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not remove suggestion.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleAdvanceWebWinner = async () => {
    if (!activeVoteEvent || !activeVoteEvent.is_owner || isMutatingVoteRoom) {
      return;
    }
    setIsMutatingVoteRoom(true);
    try {
      const detail = await advanceWebVoteEvent(activeVoteEvent.id);
      applyWebVoteDetail(detail, false);
    } catch (err) {
      showWebToast(
        err instanceof Error
          ? err.message
          : 'No suggested Surah available to play next.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleSaveWebVoteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVoteEvent || !activeVoteEvent.is_owner || isMutatingVoteRoom) {
      return;
    }
    const cleanName = editVoteName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleanName) return;
    const timeError = placeTimeError(editVotePlaceTime, lang);
    if (timeError) {
      showWebToast(timeError);
      return;
    }
    setIsMutatingVoteRoom(true);
    try {
      const detail = await updateWebVoteEvent(activeVoteEvent.id, {
        title: cleanName,
        city: editVotePlaceTime.city,
        starts_at: fromLocalInput(editVotePlaceTime.startsAt),
        ends_at: fromLocalInput(editVotePlaceTime.endsAt),
        visibility: editVoteVisibility,
        vote_license: editVoteLicense,
      });
      applyWebVoteDetail(detail, false);
      await loadVoteEventsFromBackend(true);
      showWebToast(
        lang === 'ar' ? 'تم حفظ إعدادات المجلس' : 'Majlis settings saved!'
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not save settings.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleInviteWebVoteUser = async () => {
    if (!activeVoteEvent || !activeVoteEvent.is_owner || isInvitingVoteUser) {
      return;
    }
    const cleanUser = voteInviteUsername.trim().replace(/^@/, '');
    if (!cleanUser) return;
    setIsInvitingVoteUser(true);
    try {
      await inviteToWebVoteEvent(activeVoteEvent.id, cleanUser);
      setVoteInviteUsername('');
      await loadVoteOwnerInvites(activeVoteEvent.id);
      const fresh = await getWebVoteEvent(activeVoteEvent.id);
      applyWebVoteDetail(fresh, false);
    } catch (err) {
      showWebToast(err instanceof Error ? err.message : 'User not found.');
    } finally {
      setIsInvitingVoteUser(false);
    }
  };

  const handleRemoveWebVoteInvite = async (guestId: number) => {
    if (!activeVoteEvent || !activeVoteEvent.is_owner) return;
    try {
      await removeWebVoteEventInvite(activeVoteEvent.id, guestId);
      await loadVoteOwnerInvites(activeVoteEvent.id);
      const fresh = await getWebVoteEvent(activeVoteEvent.id);
      applyWebVoteDetail(fresh, false);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not remove member.'
      );
    }
  };

  const handleDeleteWebVoteRoom = async () => {
    if (!activeVoteEvent || !activeVoteEvent.is_owner || isMutatingVoteRoom) {
      return;
    }
    setIsMutatingVoteRoom(true);
    try {
      await deleteWebVoteEvent(activeVoteEvent.id);
      stopVoteRoomAudio();
      setActiveVoteEvent(null);
      setConfirmDeleteVoteRoom(false);
      await loadVoteEventsFromBackend(true);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not delete Majlis room.'
      );
    } finally {
      setIsMutatingVoteRoom(false);
    }
  };

  const handleClickCreatePlaylist = () => {
    if (!user) {
      requireAuthForFeature('playlist');
      return;
    }
    setNewPlaylistName('');
    setNewPlaylistVisibility('public');
    setNewPlaylistEditLicense('invited');
    setIsCreatePlaylistModalOpen(true);
  };

  const handleCreatePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSubmittingPlaylist) return;
    const cleanName = newPlaylistName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleanName) return;

    setIsSubmittingPlaylist(true);
    try {
      const created = await createWebPlaylist({
        name: cleanName,
        visibility: newPlaylistVisibility,
        edit_license: newPlaylistEditLicense,
      });
      await loadPlaylistsFromBackend(true);
      setSettingsSection(null);
      setActivePlaylistId(created.id);
      setIsCreatePlaylistModalOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showWebToast(
        lang === 'ar'
          ? 'تم إنشاء القائمة بنجاح!'
          : 'Playlist created successfully!'
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Failed to create playlist.'
      );
    } finally {
      setIsSubmittingPlaylist(false);
    }
  };

  const handleOpenManageModal = () => {
    if (!activePlaylist || !isPlaylistOwner) return;
    setEditPlaylistName(activePlaylist.name);
    setEditPlaylistVisibility(activePlaylist.visibility);
    setEditAllowListenersToAdd(activePlaylist.edit_license === 'everyone');
    setInviteUsername('');
    setInviteCanEdit(false);
    setConfirmDeletePlaylist(false);
    loadOwnerInvites(activePlaylist.id);
    setIsManagePlaylistModalOpen(true);
  };

  const handleSaveManagePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist || !isPlaylistOwner || isSubmittingPlaylist) return;
    const cleanName = editPlaylistName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleanName) return;

    setIsSubmittingPlaylist(true);
    try {
      const updated = await updateWebPlaylist(activePlaylist.id, {
        name: cleanName,
        visibility: editPlaylistVisibility,
        edit_license: editAllowListenersToAdd ? 'everyone' : 'invited',
      });
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === updated.id ? updated : pl))
      );
      setIsManagePlaylistModalOpen(false);
      showWebToast(
        lang === 'ar'
          ? 'تم حفظ إعدادات القائمة'
          : 'Playlist settings saved!'
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Failed to update playlist.'
      );
    } finally {
      setIsSubmittingPlaylist(false);
    }
  };

  const handleDeleteActivePlaylist = async () => {
    if (!activePlaylist || !isPlaylistOwner || isSubmittingPlaylist) return;
    const deletedId = activePlaylist.id;
    const deletedName = activePlaylist.name;
    setIsSubmittingPlaylist(true);
    try {
      await deleteWebPlaylist(deletedId);
      setIsManagePlaylistModalOpen(false);
      setConfirmDeletePlaylist(false);
      setActivePlaylistId(null);
      await loadPlaylistsFromBackend(true);
      showWebToast(
        lang === 'ar'
          ? `تم حذف قائمة «${deletedName}»`
          : `Deleted «${deletedName}»`
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Failed to delete playlist.'
      );
    } finally {
      setIsSubmittingPlaylist(false);
    }
  };

  const handleInviteUserWeb = async () => {
    if (!activePlaylist || !isPlaylistOwner || isSubmittingInvite) return;
    const cleanUsername = inviteUsername.trim();
    if (!cleanUsername) return;

    setIsSubmittingInvite(true);
    try {
      await setWebPlaylistInvite(activePlaylist.id, {
        username: cleanUsername,
        can_edit: inviteCanEdit,
      });
      setInviteUsername('');
      await Promise.all([
        loadOwnerInvites(activePlaylist.id),
        reloadSinglePlaylist(activePlaylist.id),
        loadPlaylistsFromBackend(true),
      ]);
      showWebToast(
        lang === 'ar'
          ? `تمت إضافة @${cleanUsername} مباشرة إلى القائمة`
          : `Added @${cleanUsername} to the playlist!`
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not add user.'
      );
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  const handleToggleInviteCanEditWeb = async (inv: ApiWebInviteOut) => {
    if (!activePlaylist || !isPlaylistOwner || !inv.username) return;
    try {
      await setWebPlaylistInvite(activePlaylist.id, {
        username: inv.username,
        can_edit: !inv.can_edit,
      });
      await loadOwnerInvites(activePlaylist.id);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not update permission.'
      );
    }
  };

  const handleRemoveInviteWeb = async (inv: ApiWebInviteOut) => {
    if (!activePlaylist || !isPlaylistOwner) return;
    try {
      await removeWebPlaylistInvite(activePlaylist.id, inv.user_id);
      await Promise.all([
        loadOwnerInvites(activePlaylist.id),
        reloadSinglePlaylist(activePlaylist.id),
        loadPlaylistsFromBackend(true),
      ]);
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not remove member.'
      );
    }
  };

  const handleAddTrackToActivePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist || !user || !canUserAddSurat || isAddingTrack) return;
    const reciterObj =
      POPULAR_RECITERS.find((r) => r.id === addReciterId) || POPULAR_RECITERS[0];
    const target = resolveReciterMp3Target(reciterObj, addRiwayah);

    setIsAddingTrack(true);
    try {
      const updated = await addWebPlaylistTrack(activePlaylist.id, {
        reciter_id: target.reciterId,
        moshaf_id: target.moshafId,
        surah_number: addSurahNumber,
      });
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === updated.id ? updated : pl))
      );
      setIsAddSuratModalOpen(false);
      showWebToast(
        lang === 'ar'
          ? 'تمت إضافة السورة إلى القائمة'
          : 'Surah added to playlist!'
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not add Surah.'
      );
    } finally {
      setIsAddingTrack(false);
    }
  };

  const handleRemoveTrackWeb = async (trackId: number) => {
    if (!activePlaylist || !canUserAddSurat) return;
    try {
      const updated = await removeWebPlaylistTrack(activePlaylist.id, trackId);
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === updated.id ? updated : pl))
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not remove Surah.'
      );
    }
  };

  const handleMoveTrackWeb = async (index: number, direction: -1 | 1) => {
    if (!activePlaylist || !canUserAddSurat) return;
    const tracks = activePlaylist.tracks;
    const track = tracks[index];
    if (!track) return;
    if (direction === -1 && index === 0) return;
    if (direction === 1 && index >= tracks.length - 1) return;

    const afterTrackId =
      direction === -1
        ? index >= 2
          ? tracks[index - 2].id
          : null
        : tracks[index + 1].id;

    try {
      const updated = await moveWebPlaylistTrack(
        activePlaylist.id,
        track.id,
        afterTrackId
      );
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === updated.id ? updated : pl))
      );
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not reorder Surah.'
      );
    }
  };

  const handleToggleSavePlaylist = async () => {
    if (!activePlaylist) return;
    if (!user) {
      requireAuthForFeature('playlist');
      return;
    }
    if (isPlaylistOwner) return;

    try {
      if (activePlaylist.is_member) {
        const wasPrivate = activePlaylist.visibility === 'private';
        await leaveWebPlaylist(activePlaylist.id);
        if (wasPrivate) {
          setActivePlaylistId(null);
        } else {
          await reloadSinglePlaylist(activePlaylist.id);
        }
        await loadPlaylistsFromBackend(true);
        showWebToast(
          lang === 'ar'
            ? 'تمت إزالة القائمة من محفوظاتك'
            : 'Removed from your saved playlists.'
        );
      } else {
        const updated = await joinWebPlaylist(activePlaylist.id);
        setPlaylists((prev) =>
          prev.map((pl) => (pl.id === updated.id ? updated : pl))
        );
        await loadPlaylistsFromBackend(true);
        showWebToast(
          lang === 'ar'
            ? 'تم حفظ القائمة في قوائمك'
            : 'Saved to your playlists!'
        );
      }
    } catch (err) {
      showWebToast(
        err instanceof Error ? err.message : 'Could not update saved state.'
      );
    }
  };

  // Navbar search state
  const [navbarSearch, setNavbarSearch] = useState('');
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  // Full-page search (small screens) + persisted search history
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('qr_search_history');
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setSearchHistory(parsed.filter((x): x is string => typeof x === 'string').slice(0, 8));
      }
    } catch {
      // Ignore corrupted history
    }
  }, []);
  const persistSearchHistory = (items: string[]) => {
    setSearchHistory(items);
    try {
      window.localStorage.setItem('qr_search_history', JSON.stringify(items));
    } catch {
      // Storage unavailable (private mode)
    }
  };
  const addSearchHistory = (query: string) => {
    const q = query.trim();
    if (!q) return;
    persistSearchHistory([q, ...searchHistory.filter((h) => h.toLowerCase() !== q.toLowerCase())].slice(0, 8));
  };

  // Horizontal drag-to-swipe refs for "Reciters for you" & "Most listened Surahs"
  const recitersScrollRef = useRef<HTMLDivElement | null>(null);
  const mostListenedScrollRef = useRef<HTMLDivElement | null>(null);
  const activeSwipeContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);

  // Selected Reciter Popup Modal state
  const [selectedReciter, setSelectedReciter] = useState<PopularReciter | null>(null);
  const [activeRiwayah, setActiveRiwayah] = useState<RiwayahType>('hafs');
  const [modalSurahQuery, setModalSurahQuery] = useState('');

  // Audio playback state (works inside popup & across page)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrack, setPlayingTrack] = useState<{
    reciter: PopularReciter;
    surah: WebSurahItem;
    riwayah: RiwayahType;
    url: string;
    playlistId?: number;
    playlistTrackId?: number;
    customReciterEn?: string;
    customReciterAr?: string;
  } | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  // ================= USER BUBBLE MENU + MENU MODALS + RECENTS + PREFERENCES =================
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const [webRecents, setWebRecents] = useState<WebRecentEntry[]>([]);
  const [preferredRiwayah, setPreferredRiwayah] = useState<RiwayahType>('hafs');
  const [preferredReciterId, setPreferredReciterId] = useState<string>(
    POPULAR_RECITERS[0].id
  );

  const webUserStorageId = user ? String(user.id).replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const allowedReciterIds = POPULAR_RECITERS.map((r) => r.id);
  const preferredReciterObj =
    POPULAR_RECITERS.find((r) => r.id === preferredReciterId) || POPULAR_RECITERS[0];

  // Load per-user recents & preferences (only surah/reciter refs — never auth tokens)
  useEffect(() => {
    if (!webUserStorageId) {
      setWebRecents([]);
      setPreferredRiwayah('hafs');
      setPreferredReciterId(POPULAR_RECITERS[0].id);
      return;
    }
    setWebRecents(loadWebRecents(webUserStorageId));
    setPreferredReciterId(
      loadWebPreferredReciterId(
        webUserStorageId,
        allowedReciterIds,
        POPULAR_RECITERS[0].id
      )
    );
    try {
      const rawPref = window.localStorage.getItem(`qr_web_pref_riwayah_${webUserStorageId}`);
      setPreferredRiwayah(rawPref === 'warsh' ? 'warsh' : 'hafs');
    } catch {
      setPreferredRiwayah('hafs');
    }
  }, [webUserStorageId]);

  const recordWebRecent = (reciterId: string, surahNumber: number, riwayah: RiwayahType) => {
    if (!webUserStorageId) return;
    setWebRecents((prev) => {
      const next: WebRecentEntry[] = [
        { reciterId, surahNumber, riwayah, playedAt: Date.now() },
        ...prev.filter(
          (r) =>
            !(r.reciterId === reciterId && r.surahNumber === surahNumber && r.riwayah === riwayah)
        ),
      ].slice(0, WEB_RECENTS_LIMIT);
      saveWebRecents(webUserStorageId, next);
      return next;
    });
  };

  const handleClearWebRecents = () => {
    setWebRecents([]);
    if (webUserStorageId) saveWebRecents(webUserStorageId, []);
  };

  const handleChangePreferredRiwayah = (next: RiwayahType) => {
    setPreferredRiwayah(next);
    if (!webUserStorageId) return;
    try {
      window.localStorage.setItem(`qr_web_pref_riwayah_${webUserStorageId}`, next);
    } catch {
      /* storage unavailable — keep in-memory preference */
    }
  };

  const handleChangePreferredReciter = (nextReciterId: string) => {
    if (!allowedReciterIds.includes(nextReciterId)) return;
    setPreferredReciterId(nextReciterId);
    if (webUserStorageId) {
      saveWebPreferredReciterId(webUserStorageId, nextReciterId, allowedReciterIds);
    }
  };

  // Close user menu on outside click or Escape
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isUserMenuOpen]);

  useEffect(() => {
    if (!user) {
      setIsUserMenuOpen(false);
      setSettingsSection(null);
    }
  }, [user]);

  // Close popup on Escape key & lock body scroll when modal is open
  useEffect(() => {
    if (!selectedReciter) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedReciter(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReciter]);

  const handleScrollToTop = () => {
    setActivePlaylistId(null);
    setSettingsSection(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSettingsPage = (section: SettingsSection) => {
    setActivePlaylistId(null);
    setSettingsSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openReciterModal = (reciter: PopularReciter) => {
    setSelectedReciter(reciter);
    setActiveRiwayah(user ? preferredRiwayah : reciter.defaultRiwayah);
    setModalSurahQuery('');
  };

  const handlePlaySurah = (
    reciter: PopularReciter,
    surah: WebSurahItem,
    riwayah: RiwayahType,
    playlistContext?: {
      playlistId: number;
      playlistTrackId: number;
      audioUrl: string;
      reciterNameEn: string;
      reciterNameAr: string;
    }
  ) => {
    const url =
      playlistContext?.audioUrl || buildSurahAudioUrl(reciter, riwayah, surah.number);
    const isSameTrack =
      playingTrack &&
      (playlistContext
        ? playingTrack.playlistTrackId === playlistContext.playlistTrackId
        : !playingTrack.playlistTrackId &&
          playingTrack.reciter.id === reciter.id &&
          playingTrack.surah.number === surah.number &&
          playingTrack.riwayah === riwayah);

    if (isSameTrack && audioRef.current) {
      if (isPlayingAudio) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      } else {
        audioRef.current
          .play()
          .then(() => setIsPlayingAudio(true))
          .catch(() => setIsPlayingAudio(false));
      }
      return;
    }

    recordWebRecent(reciter.id, surah.number, riwayah);
    setPlayingTrack({
      reciter,
      surah,
      riwayah,
      url,
      playlistId: playlistContext?.playlistId,
      playlistTrackId: playlistContext?.playlistTrackId,
      customReciterEn: playlistContext?.reciterNameEn,
      customReciterAr: playlistContext?.reciterNameAr,
    });
    setAudioProgress(0);
    setIsPlayingAudio(true);

    window.setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.load();
        audioRef.current
          .play()
          .then(() => setIsPlayingAudio(true))
          .catch(() => setIsPlayingAudio(false));
      }
    }, 40);
  };

  const toggleActiveAudioPlayback = () => {
    if (!playingTrack || !audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => setIsPlayingAudio(false));
    }
  };

  const playPlaylistTrackEntry = (
    playlist: ApiWebPlaylistDetail,
    trk: ApiWebTrackOut
  ) => {
    const surah =
      WEB_QURAN_SURAHS.find((s) => s.number === trk.surah_number) ||
      WEB_QURAN_SURAHS[0];
    const resolved = resolveWebTrackDisplay(
      trk.reciter_id,
      trk.moshaf_id,
      trk.reciter_name
    );
    handlePlaySurah(resolved.reciter, surah, resolved.riwayah, {
      playlistId: playlist.id,
      playlistTrackId: trk.id,
      audioUrl: trk.audio_url,
      reciterNameEn: resolved.nameEn,
      reciterNameAr: resolved.nameAr,
    });
  };

  const handlePlayEntirePlaylist = () => {
    if (!activePlaylist || activePlaylist.tracks.length === 0) return;
    if (playingTrack?.playlistId === activePlaylist.id && audioRef.current) {
      if (isPlayingAudio) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      } else {
        audioRef.current
          .play()
          .then(() => setIsPlayingAudio(true))
          .catch(() => setIsPlayingAudio(false));
      }
      return;
    }
    const startIdx = isShuffleEnabled
      ? Math.floor(Math.random() * activePlaylist.tracks.length)
      : 0;
    playPlaylistTrackEntry(activePlaylist, activePlaylist.tracks[startIdx]);
  };

  const handleToggleShufflePlaylist = () => {
    const nextShuffle = !isShuffleEnabled;
    setIsShuffleEnabled(nextShuffle);
    if (nextShuffle && activePlaylist && activePlaylist.tracks.length > 0 && !isPlayingAudio) {
      const randIdx = Math.floor(Math.random() * activePlaylist.tracks.length);
      playPlaylistTrackEntry(activePlaylist, activePlaylist.tracks[randIdx]);
    }
  };

  const handleAudioEnded = () => {
    if (playingTrack?.playlistId !== undefined) {
      const pl = playlists.find((p) => p.id === playingTrack.playlistId);
      if (pl && pl.tracks.length > 0) {
        const currentIdx = pl.tracks.findIndex(
          (tItem) => tItem.id === playingTrack.playlistTrackId
        );
        if (isShuffleEnabled && pl.tracks.length > 1) {
          const candidates = pl.tracks.filter(
            (tItem) => tItem.id !== playingTrack.playlistTrackId
          );
          const nextRandom = candidates[Math.floor(Math.random() * candidates.length)];
          if (nextRandom) {
            playPlaylistTrackEntry(pl, nextRandom);
            return;
          }
        } else if (currentIdx !== -1 && currentIdx + 1 < pl.tracks.length) {
          playPlaylistTrackEntry(pl, pl.tracks[currentIdx + 1]);
          return;
        }
      }
    }
    setIsPlayingAudio(false);
    setAudioProgress(0);
  };

  // Mouse drag-to-swipe handlers for horizontal rows
  const handleMouseDownRow = (
    e: React.MouseEvent<HTMLDivElement>,
    container: HTMLDivElement | null
  ) => {
    if (!container) return;
    activeSwipeContainerRef.current = container;
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    dragStartXRef.current = e.pageX - container.offsetLeft;
    dragScrollLeftRef.current = container.scrollLeft;
  };

  const handleMouseMoveRow = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = activeSwipeContainerRef.current;
    if (!isDraggingRef.current || !container) return;
    const x = e.pageX - container.offsetLeft;
    const delta = x - dragStartXRef.current;
    if (Math.abs(delta) > 6) {
      dragMovedRef.current = true;
    }
    container.scrollLeft = dragScrollLeftRef.current - delta * 1.25;
  };

  const handleMouseUpOrLeaveRow = () => {
    isDraggingRef.current = false;
    activeSwipeContainerRef.current = null;
  };

  const scrollRecitersBy = (offset: number) => {
    recitersScrollRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const scrollMostListenedBy = (offset: number) => {
    mostListenedScrollRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  // Navbar search matching
  const normalizedQuery = navbarSearch.trim().toLowerCase();
  const matchedReciters = normalizedQuery
    ? POPULAR_RECITERS.filter(
        (q) =>
          q.nameEn.toLowerCase().includes(normalizedQuery) ||
          q.nameAr.includes(navbarSearch.trim()) ||
          q.nationalityEn.toLowerCase().includes(normalizedQuery) ||
          q.nationalityAr.includes(navbarSearch.trim())
      )
    : [];
  const matchedSurahs = normalizedQuery
    ? WEB_QURAN_SURAHS.filter(
        (s) =>
          s.nameEn.toLowerCase().includes(normalizedQuery) ||
          s.meaningEn.toLowerCase().includes(normalizedQuery) ||
          s.nameAr.includes(navbarSearch.trim()) ||
          String(s.number) === normalizedQuery
      ).slice(0, 6)
    : [];
  const matchedRooms =
    normalizedQuery && user
      ? voteEvents.filter((r) =>
          r.title.toLowerCase().includes(normalizedQuery)
        )
      : [];
  const hasSearchResults =
    matchedReciters.length > 0 || matchedSurahs.length > 0 || matchedRooms.length > 0;

  const handleNavbarSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedQuery) {
      searchInputRef.current?.focus();
      return;
    }
    setIsSearchDropdownOpen(true);
    addSearchHistory(navbarSearch);
    if (matchedReciters.length > 0) {
      openReciterModal(matchedReciters[0]);
      setIsSearchDropdownOpen(false);
    } else if (matchedSurahs.length > 0) {
      openReciterModal(preferredReciterObj);
      setModalSurahQuery(matchedSurahs[0].nameEn);
      setIsSearchDropdownOpen(false);
    } else if (matchedRooms.length > 0) {
      void openWebVoteRoomById(matchedRooms[0].id);
      setIsSearchDropdownOpen(false);
    }
  };

  // Surahs displayed inside the Reciter Popup filtered by Warsh/Hafs + optional search
  const availableSurahNumbers = selectedReciter
    ? activeRiwayah === 'warsh'
      ? selectedReciter.warshSurahs
      : selectedReciter.hafsSurahs
    : undefined;

  const modalFilteredSurahs = WEB_QURAN_SURAHS.filter((surah) => {
    if (availableSurahNumbers && !availableSurahNumbers.includes(surah.number)) {
      return false;
    }
    const q = modalSurahQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      surah.nameEn.toLowerCase().includes(q) ||
      surah.meaningEn.toLowerCase().includes(q) ||
      surah.nameAr.includes(modalSurahQuery.trim()) ||
      String(surah.number) === q
    );
  });

  return (
    <div
      className="min-h-screen relative text-[#f8f5ee] font-tajawal bg-gradient-to-b from-[#113D30] via-[#09241C] to-[#04120E]"
      dir={t.dir}
    >
      <audio
        ref={audioRef}
        src={playingTrack?.url}
        onTimeUpdate={() => {
          if (!audioRef.current || !audioRef.current.duration) return;
          setAudioProgress(
            (audioRef.current.currentTime / audioRef.current.duration) * 100
          );
        }}
        onEnded={handleAudioEnded}
      />
      <audio
        ref={voteAudioRef}
        src={voteAudioSrc}
        onTimeUpdate={() => {
          if (!voteAudioRef.current || !voteAudioRef.current.duration) return;
          setVoteAudioProgress(
            (voteAudioRef.current.currentTime / voteAudioRef.current.duration) *
              100
          );
        }}
        onEnded={handleVoteAudioEnded}
      />

      {/* Modern Cream/Ivory Topbar — Fixed to Window Viewport */}
      <header className="fixed top-0 left-0 right-0 z-40 w-full px-4 sm:px-8 py-3.5 backdrop-blur-md bg-[#FAF7EE]/95 border-b border-[#061713]/10 shadow-sm transition-all">
        <div className=" max-w-7xl mx-auto flex items-center justify-between gap-3 sm:gap-6">
          {/* Brand */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleScrollToTop();
            }}
            className="flex items-center gap-3 shrink-0 group"
            aria-label={t.appName}
          >
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#061713] flex items-center justify-center p-2 shadow-sm transition-transform group-hover:scale-105"
              aria-hidden="true"
            >
              <img
                src={quranKareemCalligraphyUrl}
                alt=""
                className="w-full h-full object-contain filter invert drop-shadow"
              />
            </div>
            <span className="font-tajawal text-[#061713] font-extrabold text-lg sm:text-xl tracking-tight whitespace-nowrap hidden sm:inline">
              {t.appName}
            </span>
          </a>

          {/* Center Cluster: Home Circle + Pill Search Bar + Search Circle + Language Circle */}
          <form
            onSubmit={handleNavbarSearchSubmit}
            className="flex items-center justify-center gap-2 sm:gap-2.5 flex-1 max-w-2xl mx-auto"
            role="search"
          >
            {/* Circle Home Button (between Logo and Search Bar) */}
            <button
              type="button"
              onClick={handleScrollToTop}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#061713]/20 bg-[#E5E5E5]/85 hover:bg-[#0D382B] hover:text-white hover:border-[#0D382B] text-[#061713] flex items-center justify-center transition-all cursor-pointer shrink-0"
              aria-label={t.navHome}
              title={t.navHome}
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 10.5L12 3l9 7.5" />
                <path d="M5 9.5V19a1 1 0 0 0 1 1h4.5v-5.5h3V20H18a1 1 0 0 0 1-1V9.5" />
              </svg>
            </button>

            {/* Pill Search Input + Instant Results Dropdown */}
            <div className="hidden md:block relative flex-1 min-w-0">
              <input
                ref={searchInputRef}
                type="search"
                maxLength={100}
                value={navbarSearch}
                onChange={(e) => {
                  const cleanValue = e.target.value.replace(/[\u0000-\u001F\u007F]/g, '');
                  setNavbarSearch(cleanValue);
                  setIsSearchDropdownOpen(true);
                }}
                onFocus={() => setIsSearchDropdownOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setIsSearchDropdownOpen(false), 180);
                }}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full h-10 sm:h-11 rounded-full bg-[#E5E5E5] border border-[#061713]/20 px-4 sm:px-5 text-sm text-[#061713] placeholder-[#061713]/45 focus:outline-none focus:bg-white focus:border-[#0D382B] focus:ring-2 focus:ring-[#0D382B]/15 transition"
              />

              {isSearchDropdownOpen && normalizedQuery.length > 0 && (
                <div className="absolute top-full mt-2 inset-x-0 bg-[#FAF7EE] text-[#061713] border border-[#061713]/15 rounded-2xl shadow-xl overflow-hidden z-50 max-h-80 overflow-y-auto">
                  {!hasSearchResults ? (
                    <div className="px-4 py-3.5 text-xs text-[#061713]/65 text-center">
                      {lang === 'ar'
                        ? 'لا توجد نتائج مطابقة لبحثك'
                        : 'No matching Reciters, Surahs, or Rooms found'}
                    </div>
                  ) : (
                    <div className="py-1.5 divide-y divide-[#061713]/10">
                      {matchedReciters.map((reciter) => (
                        <button
                          key={reciter.id}
                          type="button"
                          className="w-full px-4 py-2.5 text-start hover:bg-[#0D382B]/10 flex items-center justify-between gap-3 transition cursor-pointer"
                          onMouseDown={() => {
                            setIsSearchDropdownOpen(false);
                            openReciterModal(reciter);
                          }}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#061713]">
                              {lang === 'ar' ? reciter.nameAr : reciter.nameEn}
                            </div>
                            <div className="text-xs text-[#061713]/65">
                              {lang === 'ar' ? reciter.nationalityAr : reciter.nationalityEn}
                            </div>
                          </div>
                        </button>
                      ))}

                      {matchedSurahs.map((surah) => (
                        <button
                          key={surah.number}
                          type="button"
                          className="w-full px-4 py-2.5 text-start hover:bg-[#0D382B]/10 flex items-center justify-between gap-3 transition cursor-pointer"
                          onMouseDown={() => {
                            setIsSearchDropdownOpen(false);
                            openReciterModal(preferredReciterObj);
                            setModalSurahQuery(surah.nameEn);
                          }}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#061713]">
                              {surah.number}. {surah.nameEn}
                            </div>
                            <div className="text-xs text-[#061713]/65">
                              {surah.meaningEn} • {surah.ayahsCount}{' '}
                              {lang === 'ar' ? 'آية' : 'Ayahs'}
                            </div>
                          </div>
                          <span className="font-amiri text-base text-[#0D382B] font-bold">
                            {surah.nameAr}
                          </span>
                        </button>
                      ))}

                      {matchedRooms.map((room) => (
                        <button
                          key={room.id}
                          type="button"
                          className="w-full px-4 py-2.5 text-start hover:bg-[#0D382B]/10 flex items-center justify-between gap-3 transition cursor-pointer"
                          onMouseDown={() => {
                            setIsSearchDropdownOpen(false);
                            void openWebVoteRoomById(room.id);
                          }}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#061713]">{room.title}</div>
                            <div className="text-xs text-[#061713]/65">
                              {room.visibility === 'private'
                                ? lang === 'ar'
                                  ? 'مجلس خاص'
                                  : 'Private Majlis'
                                : lang === 'ar'
                                  ? 'مجلس عام'
                                  : 'Public Majlis'}
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#0D382B]">
                            {room.member_count} {t.listenersLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Circle Search Button (Logo Only, No Text) */}
            <button
              type="submit"
              onClick={(e) => {
                if (window.innerWidth < 768) {
                  e.preventDefault();
                  setIsMobileSearchOpen(true);
                }
              }}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#061713]/20 bg-[#E5E5E5]/85 hover:bg-[#0D382B] hover:text-white hover:border-[#0D382B] text-[#061713] flex items-center justify-center transition-all cursor-pointer shrink-0"
              aria-label={lang === 'ar' ? 'بحث' : 'Search'}
              title={lang === 'ar' ? 'بحث' : 'Search'}
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.8-3.8" />
              </svg>
            </button>

            {/* Circle Language Toggle Button */}
            <button
              type="button"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#061713]/20 bg-[#E5E5E5]/85 hover:bg-[#0D382B] hover:text-white hover:border-[#0D382B] text-[#061713] font-bold text-xs sm:text-sm flex items-center justify-center transition-all cursor-pointer shrink-0"
              onClick={onToggleLang}
              aria-label={lang === 'en' ? 'Switch to Arabic (العربية)' : 'Switch to English'}
              title={lang === 'en' ? 'Switch to Arabic (العربية)' : 'Switch to English'}
            >
              {lang === 'en' ? 'ض' : 'eng'}
            </button>
          </form>

          {/* Auth Actions */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {user ? (
              /* ================= USER BUBBLE TAG + DROPDOWN MENU ================= */
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={isUserMenuOpen}
                  className="flex items-center gap-2 ps-1 pe-3 py-1 rounded-full bg-[#0D382B] hover:bg-[#07241B] text-white shadow-sm transition cursor-pointer"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-[#D4AF37]/60 shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#D4AF37] text-[#061713] font-extrabold text-sm flex items-center justify-center shrink-0 uppercase">
                      {(user.displayName || '?').trim().charAt(0) || '?'}
                    </span>
                  )}
                  <span className="hidden sm:inline font-bold text-sm truncate max-w-32">
                    {user.displayName}
                  </span>
                  <svg
                    className={`w-4 h-4 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {isUserMenuOpen && (
                  <div
                    role="menu"
                    dir={t.dir}
                    className={`absolute ${
                      lang === 'ar' ? 'left-0' : 'right-0'
                    } mt-2 w-64 rounded-2xl bg-[#0A221C] border border-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.55)] py-2 z-50 text-[#EEECE4]`}
                  >
                    <div className="px-4 pt-2 pb-3 border-b border-white/10">
                      <div className="font-bold text-white truncate">{user.displayName}</div>
                      <div className="text-xs text-[#8A9E96] truncate">{user.maskedEmail}</div>
                    </div>
                    {SETTINGS_SECTIONS.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          handleOpenSettingsPage(item.key);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-start hover:bg-white/5 transition cursor-pointer"
                      >
                        <svg
                          className="w-[18px] h-[18px] text-[#D4AF37] shrink-0"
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
                    ))}
                    <div className="my-1.5 h-px bg-white/10" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onLogout?.();
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-start text-[#F87171] hover:bg-white/5 transition cursor-pointer"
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
                      {t.signOut}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="text-[#061713] font-bold text-sm sm:text-base hover:text-[#0D382B] hover:underline px-2 cursor-pointer transition whitespace-nowrap"
                  onClick={() => onNavigateAuth('login')}
                >
                  {t.navSignIn}
                </button>

                <button
                  type="button"
                  className="bg-[#0D382B] hover:bg-[#07241B] text-[#FFF] font-bold text-sm sm:text-base px-5 sm:px-6 py-2 sm:py-2.5 rounded-full transition shadow-sm cursor-pointer whitespace-nowrap"
                  onClick={() => onNavigateAuth('signup')}
                >
                  {t.navSignUp}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {isMobileSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'بحث' : 'Search'}
          dir={t.dir}
          className="md:hidden fixed inset-0 z-[70] bg-[#051510] text-[#f8f5ee] flex flex-col"
        >
          <form
            className="flex items-center gap-2 px-3 py-3 border-b border-white/10 shrink-0"
            onSubmit={(e) => {
              e.preventDefault();
              if (!normalizedQuery) return;
              addSearchHistory(navbarSearch);
              if (matchedReciters.length > 0) {
                setIsMobileSearchOpen(false);
                openReciterModal(matchedReciters[0]);
              } else if (matchedSurahs.length > 0) {
                setIsMobileSearchOpen(false);
                openReciterModal(preferredReciterObj);
                setModalSurahQuery(matchedSurahs[0].nameEn);
              } else if (matchedRooms.length > 0) {
                setIsMobileSearchOpen(false);
                void openWebVoteRoomById(matchedRooms[0].id);
              }
            }}
          >
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen(false)}
              className="w-10 h-10 rounded-full border border-white/15 hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={lang === 'ar' ? 'إغلاق البحث' : 'Close search'}
            >
              <svg className="w-5 h-5 rtl:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <input
              autoFocus
              type="search"
              maxLength={100}
              value={navbarSearch}
              onChange={(e) => setNavbarSearch(e.target.value.replace(/[\u0000-\u001F\u007F]/g, ''))}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="flex-1 min-w-0 h-11 rounded-full bg-white/10 border border-white/15 px-5 text-sm text-white placeholder-white/45 focus:outline-none focus:border-[#D4AF37]"
            />
          </form>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {normalizedQuery.length === 0 ? (
              <div>
                <div className="flex items-center justify-between px-2 pb-2">
                  <h2 className="text-sm font-bold text-white/80">
                    {lang === 'ar' ? 'سجل البحث' : 'Recent searches'}
                  </h2>
                  {searchHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => persistSearchHistory([])}
                      className="text-xs font-semibold text-[#D4AF37] cursor-pointer"
                    >
                      {lang === 'ar' ? 'مسح الكل' : 'Clear all'}
                    </button>
                  )}
                </div>
                {searchHistory.length === 0 ? (
                  <p className="px-2 py-6 text-center text-sm text-white/50">
                    {lang === 'ar' ? 'لا يوجد سجل بحث بعد' : 'No search history yet'}
                  </p>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {searchHistory.map((h) => (
                      <li key={h} className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setNavbarSearch(h)}
                          className="flex-1 min-w-0 text-start px-2 py-3 text-sm truncate cursor-pointer"
                        >
                          {h}
                        </button>
                        <button
                          type="button"
                          onClick={() => persistSearchHistory(searchHistory.filter((x) => x !== h))}
                          className="w-9 h-9 flex items-center justify-center text-white/50 hover:text-white shrink-0 cursor-pointer"
                          aria-label={lang === 'ar' ? 'حذف' : 'Remove'}
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : !hasSearchResults ? (
              <p className="px-2 py-8 text-center text-sm text-white/60">
                {lang === 'ar'
                  ? 'لا توجد نتائج مطابقة لبحثك'
                  : 'No matching Reciters, Surahs, or Rooms found'}
              </p>
            ) : (
              <ul className="divide-y divide-white/10">
                {matchedReciters.map((reciter) => (
                  <li key={`r-${reciter.id}`}>
                    <button
                      type="button"
                      className="w-full text-start px-2 py-3 cursor-pointer"
                      onClick={() => {
                        addSearchHistory(navbarSearch);
                        setIsMobileSearchOpen(false);
                        openReciterModal(reciter);
                      }}
                    >
                      <div className="text-sm font-bold">{lang === 'ar' ? reciter.nameAr : reciter.nameEn}</div>
                      <div className="text-xs text-white/60">{lang === 'ar' ? reciter.nationalityAr : reciter.nationalityEn}</div>
                    </button>
                  </li>
                ))}
                {matchedSurahs.map((surah) => (
                  <li key={`s-${surah.number}`}>
                    <button
                      type="button"
                      className="w-full text-start px-2 py-3 flex items-center justify-between gap-3 cursor-pointer"
                      onClick={() => {
                        addSearchHistory(navbarSearch);
                        setIsMobileSearchOpen(false);
                        openReciterModal(preferredReciterObj);
                        setModalSurahQuery(surah.nameEn);
                      }}
                    >
                      <div>
                        <div className="text-sm font-bold">{surah.number}. {surah.nameEn}</div>
                        <div className="text-xs text-white/60">
                          {surah.meaningEn} • {surah.ayahsCount} {lang === 'ar' ? 'آية' : 'Ayahs'}
                        </div>
                      </div>
                      <span className="font-amiri text-base text-[#D4AF37] font-bold">{surah.nameAr}</span>
                    </button>
                  </li>
                ))}
                {matchedRooms.map((room) => (
                  <li key={`m-${room.id}`}>
                    <button
                      type="button"
                      className="w-full text-start px-2 py-3 flex items-center justify-between gap-3 cursor-pointer"
                      onClick={() => {
                        addSearchHistory(navbarSearch);
                        setIsMobileSearchOpen(false);
                        void openWebVoteRoomById(room.id);
                      }}
                    >
                      <div>
                        <div className="text-sm font-bold">{room.title}</div>
                        <div className="text-xs text-white/60">
                          {room.visibility === 'private'
                            ? lang === 'ar' ? 'مجلس خاص' : 'Private Majlis'
                            : lang === 'ar' ? 'مجلس عام' : 'Public Majlis'}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#D4AF37]">{room.member_count} {t.listenersLabel}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {playlistToast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#D4AF37] text-[#061713] text-xs sm:text-sm font-bold shadow-2xl"
        >
          {playlistToast}
        </div>
      )}

      {/* ================= PAGE FRAME (UNDER TOPBAR): PLAYLISTS BOX + MAIN BOX ================= */}
      <div
        dir={t.dir}
        className={`relative z-10 flex items-start gap-3 sm:gap-4 px-3 sm:px-4 pt-[80px] sm:pt-[86px] ${
          playingTrack ? 'pb-28' : 'pb-4'
        }`}
      >
      {/* Re-open button (shown while the playlists box is collapsed) */}
      {!isPlaylistsOpen && (
        <button
          type="button"
          onClick={() => setIsPlaylistsOpen(true)}
          className="sticky top-[80px] sm:top-[86px] w-10 h-10 rounded-full bg-[#062319]/90 border border-white/10 text-[#EEECE4] hover:bg-[#0B2C22] flex items-center justify-center shadow-lg transition cursor-pointer shrink-0"
          aria-label={lang === 'ar' ? 'فتح قوائم التشغيل' : 'Open playlists'}
          title={lang === 'ar' ? 'فتح قوائم التشغيل' : 'Open playlists'}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h10" />
          </svg>
        </button>
      )}

      {/* Backdrop for the drawer on small screens */}
      {isPlaylistsOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/50"
          onClick={() => setIsPlaylistsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Playlists Box (sticks beside the main box on lg+, overlay drawer below lg) */}
      <aside
        aria-label={lang === 'ar' ? 'قوائم التشغيل' : 'Playlists'}
        className={`${
          isPlaylistsOpen ? '' : 'hidden'
        } fixed start-3 z-40 lg:sticky lg:start-auto lg:z-auto top-[80px] sm:top-[86px] w-[min(20rem,calc(100vw-1.5rem))] lg:w-80 shrink-0`}
        style={{
          height: playingTrack ? 'calc(100vh - 196px)' : 'calc(100vh - 102px)',
        }}
      >
        <div className="h-full rounded-3xl bg-[#062319]/90 backdrop-blur-md border border-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden">
          {/* Slider Top Header: Bigger "Playlists" Title + Circular '+' Button */}
          <div className="px-6 pt-6 pb-5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#EEECE4] tracking-tight">
              {lang === 'ar' ? 'قوائم التشغيل' : 'Playlists'}
            </h2>

            <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsPlaylistsOpen(false)}
              className="w-10 h-10 rounded-full border border-white/15 text-[#EEECE4] hover:bg-white/10 flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label={lang === 'ar' ? 'إغلاق قوائم التشغيل' : 'Close playlists'}
              title={lang === 'ar' ? 'إغلاق قوائم التشغيل' : 'Close playlists'}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            {(
              <button
                type="button"
                onClick={handleClickCreatePlaylist}
                className="w-10 h-10 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] flex items-center justify-center shadow-sm transition cursor-pointer shrink-0"
                aria-label={lang === 'ar' ? 'إنشاء قائمة تشغيل' : 'Create playlist'}
                title={lang === 'ar' ? 'إنشاء قائمة تشغيل' : 'Create playlist'}
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            )}
            </div>
          </div>

          {/* Slider Body */}
          {isLoadingPlaylists && playlists.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#8A9E96] px-6">
              {lang === 'ar' ? 'جاري تحميل القوائم...' : 'Loading playlists...'}
            </div>
          ) : playlists.length === 0 ? (
            /* Empty / Initial State: Centered "Create playlist" + "Create" Button */
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
              <h3 className="text-lg sm:text-xl font-bold text-white mb-3.5">
                {lang === 'ar' ? 'إنشاء قائمة تشغيل' : 'Create playlist'}
              </h3>
              <button
                type="button"
                onClick={handleClickCreatePlaylist}
                className="bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm px-7 py-2.5 rounded-full shadow-md transition cursor-pointer"
              >
                {lang === 'ar' ? 'إنشاء' : 'Create'}
              </button>
            </div>
          ) : (
            /* Playlists List (Owned & Saved Playlists First) */
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
              {playlists.map((pl) => {
                const isSelectedPl = activePlaylistId === pl.id;
                const plIsOwner = pl.is_owner || pl.owner_id === currentUserId;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      setSettingsSection(null);
                      setActivePlaylistId(pl.id);
                      if (window.innerWidth < 1024) setIsPlaylistsOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-full text-start bg-transparent border-0 p-0 py-1 pr-3 cursor-pointer group transition relative ${
                      isSelectedPl ? 'border-r-2 border-[#EEECE4]/60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`text-xl sm:text-2xl font-bold leading-tight truncate transition ${
                          isSelectedPl
                            ? 'text-white'
                            : 'text-[#EEECE4] group-hover:text-[#F0CE63]'
                        }`}
                      >
                        {pl.name}
                      </div>
                      {plIsOwner ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F0CE63] shrink-0">
                          {lang === 'ar' ? 'لك' : 'Yours'}
                        </span>
                      ) : pl.is_member ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-[#2dd4bf] shrink-0">
                          {lang === 'ar' ? 'محفوظة' : 'Saved'}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-[#8A9E96] font-medium mt-1.5">
                      {lang === 'ar'
                        ? `${pl.tracks.length} سور • ${pl.member_count} أعضاء • ${
                            pl.visibility === 'private' ? 'خاصة' : 'عامة'
                          }`
                        : `${pl.tracks.length} ${pl.tracks.length === 1 ? 'surat' : 'surats'} • ${pl.member_count} ${pl.member_count === 1 ? 'member' : 'members'} • ${pl.visibility}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Box (Home / Playlist Page / Settings Page) */}
      <div className="flex-1 min-w-0 min-h-[calc(100vh-102px)] rounded-3xl border border-white/10 bg-[#0B2C22]/55 shadow-[0_18px_50px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col">
      <main
        id="top"
        className={`relative flex-1 ${
          activePlaylist && !(user && settingsSection)
            ? 'w-full'
            : 'w-full max-w-7xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-16'
        }`}
      >
        {user && settingsSection ? (
          /* ================= SETTINGS PAGE ================= */
          <SettingsPage
            lang={lang}
            dir={t.dir}
            user={user}
            onUpdateUser={onUpdateUser}
            section={settingsSection}
            onSectionChange={handleOpenSettingsPage}
            onCityChanged={() => void loadVoteEventsFromBackend(true)}
            onBack={handleScrollToTop}
            onLogout={onLogout}
            onToggleLang={onToggleLang}
            stats={{
              myPlaylists: playlists.filter((p) => p.is_owner || p.owner_id === currentUserId).length,
              savedPlaylists: playlists.filter(
                (p) => p.is_member && !(p.is_owner || p.owner_id === currentUserId)
              ).length,
              majlisRooms: voteEvents.filter((ev) => ev.is_member || ev.owner_id === currentUserId).length,
            }}
            preferredRiwayah={preferredRiwayah}
            onChangePreferredRiwayah={handleChangePreferredRiwayah}
            preferredReciterId={preferredReciterId}
            onChangePreferredReciter={handleChangePreferredReciter}
            webRecents={webRecents}
            onClearRecents={handleClearWebRecents}
            onPlayRecent={(rec, sur, riwayah) => handlePlaySurah(rec, sur, riwayah)}
            renderReciterPortrait={(rec) => <ReciterPortrait reciter={rec} />}
          />
        ) : activePlaylist ? (
          /* ================= BIG BOX PLAYLIST PAGE ================= */
          <div className="w-full min-h-[calc(100vh-102px)] bg-[#081F18]/95 flex flex-col">
            {/* Top Colored Banner: Name, Visibility, Members & Surat Counter */}
            <div className="bg-gradient-to-b from-[#1B5644] to-[#123C30] px-6 sm:px-10 pt-8 sm:pt-10 pb-7 border-b border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-black/25 border border-white/10 text-[#EEECE4]">
                    {activePlaylist.visibility === 'private'
                      ? lang === 'ar'
                        ? 'قائمة خاصة'
                        : 'Private Playlist'
                      : lang === 'ar'
                        ? 'قائمة عامة'
                        : 'Public Playlist'}
                  </span>
                  {isPlaylistOwner ? (
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F0CE63]">
                      {lang === 'ar' ? 'أنت صاحب القائمة' : 'Owner'}
                    </span>
                  ) : activePlaylist.can_edit ? (
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-teal-500/20 border border-teal-500/40 text-[#2dd4bf]">
                      {lang === 'ar' ? 'تعاوني (يمكنك الإضافة)' : 'Collaborative'}
                    </span>
                  ) : null}
                </div>

                {!isPlaylistOwner && (
                  <button
                    type="button"
                    onClick={handleToggleSavePlaylist}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      activePlaylist.is_member
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-transparent text-[#EEECE4] border-white/25 hover:border-white'
                    }`}
                  >
                    {activePlaylist.is_member
                      ? activePlaylist.visibility === 'private'
                        ? lang === 'ar'
                          ? 'مغادرة القائمة'
                          : 'Leave Playlist'
                        : lang === 'ar'
                          ? 'محفوظة ✓'
                          : 'Saved ✓'
                      : lang === 'ar'
                        ? 'حفظ القائمة'
                        : 'Save Playlist'}
                  </button>
                )}
              </div>

              {/* Big Playlist Name */}
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight break-words">
                {activePlaylist.name}
              </h1>

              {/* Members & Surat Counter */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#B4C8BF] mt-4">
                <span>
                  {activePlaylist.member_count}{' '}
                  {lang === 'ar'
                    ? 'أعضاء'
                    : activePlaylist.member_count === 1
                      ? 'member'
                      : 'members'}
                </span>
                <span>•</span>
                <span>
                  {activePlaylist.tracks.length}{' '}
                  {lang === 'ar'
                    ? 'سور'
                    : activePlaylist.tracks.length === 1
                      ? 'surat'
                      : 'surats'}
                </span>
              </div>
            </div>

            {/* Lower Body of the Big Box */}
            <div className="flex-1 flex flex-col px-6 sm:px-10 pt-6 pb-8 bg-[#081F18]">
              {/* Play + Shuffle Buttons */}
              {activePlaylist.tracks.length > 0 && (
                <div className="flex items-center gap-4 mb-5">
                  <button
                    type="button"
                    onClick={handlePlayEntirePlaylist}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] flex items-center justify-center shadow-lg transition transform hover:scale-105 cursor-pointer"
                    aria-label={
                      playingTrack?.playlistId === activePlaylist.id && isPlayingAudio
                        ? 'Pause playlist'
                        : 'Play playlist'
                    }
                  >
                    {playingTrack?.playlistId === activePlaylist.id && isPlayingAudio ? (
                      <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="5" width="4" height="14" rx="1" />
                        <rect x="14" y="5" width="4" height="14" rx="1" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5 sm:w-6 sm:h-6 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleShufflePlaylist}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition cursor-pointer ${
                      isShuffleEnabled
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F0CE63]'
                        : 'bg-[#11362B] border-white/15 text-[#9cb2a9] hover:text-white hover:border-white/30'
                    }`}
                    aria-label="Shuffle playlist"
                    title={lang === 'ar' ? 'تشغيل عشوائي' : 'Shuffle'}
                  >
                    <svg
                      className="w-5 h-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M16 3h5v5" />
                      <path d="M4 20L21 3" />
                      <path d="M21 16v5h-5" />
                      <path d="M15 15l6 6" />
                      <path d="M4 4l5 5" />
                    </svg>
                  </button>
                </div>
              )}

              {/* Action Buttons: Add Surat + Manage Playlist / Invites */}
              {(canUserAddSurat || isPlaylistOwner) && (
                <div className="flex flex-wrap items-center gap-3 mb-6">
                  {canUserAddSurat && (
                    <button
                      type="button"
                      onClick={() => setIsAddSuratModalOpen(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      {lang === 'ar' ? 'إضافة سورة' : 'Add Surat'}
                    </button>
                  )}

                  {isPlaylistOwner && (
                    <button
                      type="button"
                      onClick={handleOpenManageModal}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#133A30] hover:bg-[#194B3E] border border-white/15 text-[#EEECE4] font-bold text-xs sm:text-sm transition cursor-pointer"
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                      {lang === 'ar'
                        ? 'إدارة القائمة والأعضاء'
                        : 'Manage & Invite Users'}
                    </button>
                  )}
                </div>
              )}

              {/* Full-Width Playlist Surah List */}
              {activePlaylist.tracks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16 border border-dashed border-white/10 rounded-2xl bg-[#0B261E]/50">
                  <p className="text-base font-bold text-white mb-1">
                    {lang === 'ar'
                      ? 'لا توجد سور في هذه القائمة بعد'
                      : 'No surats in this playlist yet'}
                  </p>
                  <p className="text-xs sm:text-sm text-[#8A9E96]">
                    {canUserAddSurat
                      ? lang === 'ar'
                        ? 'اضغط على "إضافة سورة" لإضافة أول سورة كاملة إلى القائمة.'
                        : 'Click "Add Surat" above to add your first full Surah.'
                      : lang === 'ar'
                        ? 'لم تتم إضافة سور إلى هذه القائمة بعد.'
                        : 'No Surahs have been added yet.'}
                  </p>
                </div>
              ) : (
                <div className="w-full">
                  <div className="grid grid-cols-12 items-center gap-4 px-4 pb-3 border-b border-white/10 text-xs font-semibold text-[#8A9E96] uppercase tracking-wider">
                    <div className="col-span-4 flex items-center gap-3.5">
                      <span className="w-6 shrink-0">#</span>
                      <span>{lang === 'ar' ? 'السورة' : 'Surah'}</span>
                    </div>
                    <div className="col-span-4">
                      {lang === 'ar' ? 'القارئ والرواية' : 'Reciter'}
                    </div>
                    <div className="col-span-2">
                      {lang === 'ar' ? 'أضيفت بواسطة' : 'Added by'}
                    </div>
                    <div className="col-span-2 text-end">
                      {canUserAddSurat
                        ? lang === 'ar'
                          ? 'الآيات / ترتيب'
                          : 'Ayahs / Edit'
                        : lang === 'ar'
                          ? 'الآيات'
                          : 'Ayahs'}
                    </div>
                  </div>

                  <div className="divide-y divide-white/5 mt-1">
                    {activePlaylist.tracks.map((trk, idx) => {
                      const surah = WEB_QURAN_SURAHS.find(
                        (s) => s.number === trk.surah_number
                      );
                      const resolved = resolveWebTrackDisplay(
                        trk.reciter_id,
                        trk.moshaf_id,
                        trk.reciter_name
                      );

                      const isRowPlaying =
                        playingTrack?.playlistTrackId === trk.id && isPlayingAudio;

                      return (
                        <div
                          key={trk.id}
                          onClick={() => playPlaylistTrackEntry(activePlaylist, trk)}
                          className={`grid grid-cols-12 items-center gap-4 px-4 py-3.5 rounded-xl transition cursor-pointer group ${
                            isRowPlaying
                              ? 'bg-[#17483A]/90'
                              : 'hover:bg-[#133A30]/70'
                          }`}
                        >
                          {/* Column 1: # + Surah Title */}
                          <div className="col-span-4 flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-6 text-xs font-bold shrink-0 ${
                                isRowPlaying ? 'text-[#F0CE63]' : 'text-[#8A9E96]'
                              }`}
                            >
                              {idx + 1}
                            </span>

                            <div
                              className={`text-sm sm:text-base font-bold truncate transition ${
                                isRowPlaying
                                  ? 'text-[#F0CE63]'
                                  : 'text-white group-hover:text-[#F0CE63]'
                              } ${lang === 'ar' ? 'font-amiri text-base sm:text-lg' : ''}`}
                            >
                              {surah
                                ? lang === 'ar'
                                  ? surah.nameAr
                                  : `Surah ${surah.nameEn}`
                                : trk.title}
                            </div>
                          </div>

                          {/* Column 2: Reciter Name + Riwayah */}
                          <div className="col-span-4 min-w-0 truncate">
                            <span className="text-xs sm:text-sm font-medium text-[#cbd5d0]">
                              {lang === 'ar' ? resolved.nameAr : resolved.nameEn}
                            </span>
                            <span className="ms-2 text-[11px] font-bold text-[#2dd4bf]">
                              {resolved.riwayah === 'warsh'
                                ? lang === 'ar'
                                  ? 'ورش'
                                  : 'Warsh'
                                : lang === 'ar'
                                  ? 'حفص'
                                  : 'Hafs'}
                            </span>
                          </div>

                          {/* Column 3: Who Added It */}
                          <div className="col-span-2 text-xs sm:text-sm text-[#9cb2a9] truncate">
                            {trk.added_by_username ? `@${trk.added_by_username}` : '—'}
                          </div>

                          {/* Column 4: Ayah Count + Reorder / Remove Controls */}
                          <div
                            className="col-span-2 flex items-center justify-end gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-xs text-[#9cb2a9] me-1 hidden sm:inline">
                              {surah
                                ? lang === 'ar'
                                  ? `${surah.ayahsCount} آية`
                                  : `${surah.ayahsCount} Ayahs`
                                : ''}
                            </span>

                            {canUserAddSurat && (
                              <>
                                {activePlaylist.tracks.length > 1 && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveTrackWeb(idx, -1)}
                                      title={lang === 'ar' ? 'تحريك لأعلى' : 'Move up'}
                                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-[#F0CE63] disabled:opacity-25 disabled:cursor-not-allowed flex items-center justify-center text-xs font-bold cursor-pointer transition"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === activePlaylist.tracks.length - 1}
                                      onClick={() => handleMoveTrackWeb(idx, 1)}
                                      title={lang === 'ar' ? 'تحريك لأسفل' : 'Move down'}
                                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-[#F0CE63] disabled:opacity-25 disabled:cursor-not-allowed flex items-center justify-center text-xs font-bold cursor-pointer transition"
                                    >
                                      ↓
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTrackWeb(trk.id)}
                                  title={lang === 'ar' ? 'حذف السورة' : 'Remove Surah'}
                                  className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-300 flex items-center justify-center text-xs font-bold cursor-pointer transition"
                                >
                                  ✕
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* ================= 1. FIRST DIVISION: RECITERS FOR YOU ================= */}
        <section id="reciters" className="mb-16">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {lang === 'ar' ? 'قراء مختارون لك' : 'Reciters for you'}
              </h1>
            </div>

            {/* Subtle Horizontal Scroll Arrows */}
            <div className="hidden sm:flex items-center gap-2" dir="ltr">
              <button
                type="button"
                onClick={() => scrollRecitersBy(lang === 'ar' ? 340 : -340)}
                className="w-9 h-9 rounded-full bg-[#133A30] hover:bg-[#1B5243] border border-white/10 text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Scroll left"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollRecitersBy(lang === 'ar' ? -340 : 340)}
                className="w-9 h-9 rounded-full bg-[#133A30] hover:bg-[#1B5243] border border-white/10 text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Scroll right"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>

          {/* Horizontal Swipeable Reciters Row */}
          <div
            ref={recitersScrollRef}
            onMouseDown={(e) => handleMouseDownRow(e, recitersScrollRef.current)}
            onMouseMove={handleMouseMoveRow}
            onMouseUp={handleMouseUpOrLeaveRow}
            onMouseLeave={handleMouseUpOrLeaveRow}
            className="flex items-start gap-5 sm:gap-6 overflow-x-auto no-scrollbar py-2 select-none cursor-grab active:cursor-grabbing"
          >
            {POPULAR_RECITERS.map((reciter) => {
              const isReciterPlaying =
                playingTrack?.reciter.id === reciter.id && isPlayingAudio;
              return (
                <button
                  key={reciter.id}
                  type="button"
                  onClick={() => {
                    if (dragMovedRef.current) return;
                    openReciterModal(reciter);
                  }}
                  className="w-36 sm:w-44 shrink-0 text-start group bg-transparent border-0 p-0 cursor-pointer focus:outline-none"
                >
                  {/* Squared Rounded-Corners Image */}
                  <div
                    className={`w-36 h-36 sm:w-44 sm:h-44 aspect-square rounded-2xl overflow-hidden shadow-lg border transition-all duration-200 group-hover:-translate-y-1 relative ${
                      isReciterPlaying
                        ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/30'
                        : 'border-white/10 group-hover:border-[#D4AF37]/60'
                    }`}
                  >
                    <ReciterPortrait reciter={reciter} />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  </div>

                  {/* Reciter Name Below Image */}
                  <div className="mt-3 px-0.5">
                    <h2 className="text-sm sm:text-base font-bold text-[#f8f5ee] group-hover:text-[#F0CE63] transition leading-snug line-clamp-2">
                      {lang === 'ar' ? reciter.nameAr : reciter.nameEn}
                    </h2>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ================= 2. SECOND DIVISION: MOST LISTENED SURAHS WITH RECITER ================= */}
        <section id="most-listened" className="mb-16">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {lang === 'ar' ? 'السور الأكثر استماعاً' : 'Most listened Suar'}
            </h2>

            {/* Subtle Horizontal Scroll Arrows */}
            <div className="hidden sm:flex items-center gap-2" dir="ltr">
              <button
                type="button"
                onClick={() => scrollMostListenedBy(lang === 'ar' ? 340 : -340)}
                className="w-9 h-9 rounded-full bg-[#133A30] hover:bg-[#1B5243] border border-white/10 text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Scroll left"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollMostListenedBy(lang === 'ar' ? -340 : 340)}
                className="w-9 h-9 rounded-full bg-[#133A30] hover:bg-[#1B5243] border border-white/10 text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Scroll right"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>

          {/* Single Horizontal Swipeable Row */}
          <div
            ref={mostListenedScrollRef}
            onMouseDown={(e) => handleMouseDownRow(e, mostListenedScrollRef.current)}
            onMouseMove={handleMouseMoveRow}
            onMouseUp={handleMouseUpOrLeaveRow}
            onMouseLeave={handleMouseUpOrLeaveRow}
            className="flex items-start gap-5 sm:gap-6 overflow-x-auto no-scrollbar py-2 select-none cursor-grab active:cursor-grabbing"
          >
            {MOST_LISTENED_SURAHS.map((entry) => {
              const surah = WEB_QURAN_SURAHS.find((s) => s.number === entry.surahNumber);
              const reciter = POPULAR_RECITERS.find((r) => r.id === entry.reciterId);
              if (!surah || !reciter) return null;

              const isThisPlaying =
                playingTrack?.reciter.id === reciter.id &&
                playingTrack?.surah.number === surah.number &&
                playingTrack?.riwayah === entry.riwayah &&
                isPlayingAudio;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    if (dragMovedRef.current) return;
                    handlePlaySurah(reciter, surah, entry.riwayah);
                  }}
                  className="w-36 sm:w-44 shrink-0 text-start group bg-transparent border-0 p-0 cursor-pointer focus:outline-none"
                >
                  {/* Squared Rounded-Corners Image */}
                  <div
                    className={`w-36 h-36 sm:w-44 sm:h-44 aspect-square rounded-2xl overflow-hidden shadow-lg border transition-all duration-200 group-hover:-translate-y-1 relative ${
                      isThisPlaying
                        ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/30'
                        : 'border-white/10 group-hover:border-[#D4AF37]/60'
                    }`}
                  >
                    <ReciterPortrait reciter={reciter} />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  </div>

                  {/* Surah Name + Grey Reciter Name Under It (Single Language Only) */}
                  <div className="mt-3 px-0.5">
                    <h3
                      className={`text-sm sm:text-base font-bold text-[#f8f5ee] group-hover:text-[#F0CE63] transition leading-snug truncate ${
                        lang === 'ar' ? 'font-amiri text-base sm:text-lg' : ''
                      }`}
                    >
                      {lang === 'ar' ? surah.nameAr : `Surah ${surah.nameEn}`}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#9cb2a9] font-medium mt-0.5 truncate">
                      {lang === 'ar' ? reciter.nameAr : reciter.nameEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ================= 3. ACTIVE MAJLIS ROOMS (LIVE `/trackvote`) ================= */}
        <section id="active-rooms" className="pt-2">
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {t.activeRoomsTitle}
            </h2>

            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    requireAuthForFeature('community');
                    return;
                  }
                  setNewVoteRoomName('');
                  setNewVoteVisibility('public');
                  setNewVoteLicense('everyone');
                  setNewVotePlaceTime(EMPTY_PLACE_TIME);
                  setNewVoteBeacon(DEFAULT_MAJLIS_BEACON);
                  setCreateVoteError(null);
                  setIsCreateVoteRoomOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs sm:text-sm shadow-md transition cursor-pointer"
              >
                <span>+</span>
                <span>
                  {lang === 'ar' ? 'إنشاء مجلس استماع' : 'Create Majlis Room'}
                </span>
              </button>
            </div>
          </div>

          {!user ? (
            <div className="rounded-2xl bg-[#133A30]/85 border border-white/10 p-8 text-center max-w-2xl mx-auto">
              <h3 className="text-lg sm:text-xl font-bold text-white mb-2">
                {lang === 'ar'
                  ? 'انضم إلى مجالس الاستماع والتصويت المباشر'
                  : 'Join Live Majlis Listening & Voting Circles'}
              </h3>
              <p className="text-xs sm:text-sm text-[#9cb2a9] mb-5">
                {lang === 'ar'
                  ? 'سجّل الدخول لاستكشاف المجالس العامة والخاصة، اقتراح السور، والتصويت المباشر.'
                  : 'Sign in to view live public and private circles, suggest Surahs, and vote in real time.'}
              </p>
              <button
                type="button"
                onClick={() => requireAuthForFeature('community')}
                className="px-6 py-2.5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                {lang === 'ar' ? 'تسجيل الدخول للمتابعة' : 'Sign In to Explore'}
              </button>
            </div>
          ) : isLoadingVoteEvents ? (
            <div className="text-sm text-[#9cb2a9] py-8 text-center">
              {lang === 'ar' ? 'جاري تحميل المجالس...' : 'Loading Majlis rooms...'}
            </div>
          ) : voteEvents.length === 0 ? (
            <div className="rounded-2xl bg-[#133A30]/85 border border-dashed border-white/15 p-8 text-center">
              <h3 className="text-lg font-bold text-white mb-1.5">
                {lang === 'ar'
                  ? 'لا توجد مجالس استماع نشطة حالياً'
                  : 'No active Majlis rooms yet'}
              </h3>
              <p className="text-xs sm:text-sm text-[#9cb2a9] mb-5">
                {lang === 'ar'
                  ? 'ابدأ أول مجلس تلاوة وتصويت مباشر وشارك أصدقاءك باسم المستخدم.'
                  : 'Create the first live Surah voting room and invite companions by username.'}
              </p>
              <button
                type="button"
                onClick={() => setIsCreateVoteRoomOpen(true)}
                className="px-5 py-2.5 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                {lang === 'ar' ? '+ إنشاء أول مجلس' : '+ Create First Majlis'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {voteEvents.map((room) => {
                const isRoomOwner = room.owner_id === currentUserId;
                const activeRef = room.now_playing || room.next_track;
                const resolvedRef = activeRef
                  ? resolveWebVoteTrackRef(
                      activeRef.reciter_id,
                      activeRef.moshaf_id,
                      activeRef.surah_number
                    )
                  : null;
                const subtitleText = room.now_playing && resolvedRef
                  ? lang === 'ar'
                    ? `يتلى الآن: ${resolvedRef.surah.nameAr} — ${resolvedRef.reciterNameAr}`
                    : `Now Playing: Surah ${resolvedRef.surah.nameEn} — ${resolvedRef.reciterNameEn}`
                  : room.next_track && resolvedRef
                    ? lang === 'ar'
                      ? `التالي: ${resolvedRef.surah.nameAr} (${room.next_track.votes} أصوات)`
                      : `Next up: Surah ${resolvedRef.surah.nameEn} (${room.next_track.votes} votes)`
                    : lang === 'ar'
                      ? 'لا توجد سور مقترحة بعد — اقترح أول سورة'
                      : 'No Surahs suggested yet — suggest the first Surah';

                return (
                  <div
                    key={room.id}
                    onClick={() => void openWebVoteRoomById(room.id)}
                    className="bg-[#133A30]/85 border border-white/10 hover:border-[#D4AF37]/50 rounded-2xl p-6 flex flex-col justify-between transition shadow-lg cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                        <span className="inline-flex items-center gap-2 text-xs text-[#2dd4bf] font-bold">
                          <span className="w-2 h-2 rounded-full bg-[#2dd4bf] animate-pulse" />
                          {room.member_count}{' '}
                          {lang === 'ar' ? 'أعضاء' : 'members'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] bg-white/10 border border-white/10 text-[#EEECE4] px-2.5 py-0.5 rounded-full font-semibold">
                            {room.visibility === 'private'
                              ? lang === 'ar'
                                ? 'خاص'
                                : 'Private'
                              : lang === 'ar'
                                ? 'عام'
                                : 'Public'}
                          </span>
                          {isRoomOwner && (
                            <span className="text-[11px] bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F0CE63] px-2.5 py-0.5 rounded-full font-semibold">
                              {lang === 'ar' ? 'مدير' : 'Owner'}
                            </span>
                          )}
                        </div>
                      </div>
                      <h3 className="text-lg font-bold text-white mb-1.5 break-words">
                        {room.title}
                      </h3>
                      <div className="mb-2">
                        <MajlisPlaceTimeBadges
                          lang={lang}
                          city={room.city}
                          startsAt={room.starts_at}
                          endsAt={room.ends_at}
                        />
                      </div>
                      <p className="text-xs text-[#9cb2a9] leading-relaxed mb-6">
                        {subtitleText}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-white/10">
                      <span className="text-xs text-[#9cb2a9] font-medium">
                        {room.vote_license === 'everyone'
                          ? lang === 'ar'
                            ? 'التصويت متاح للجميع'
                            : 'Open voting'
                          : lang === 'ar'
                            ? 'تصويت الأعضاء فقط'
                            : 'Members vote'}
                      </span>
                      <button
                        type="button"
                        className="text-xs font-bold text-[#F0CE63] hover:underline cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openWebVoteRoomById(room.id);
                        }}
                      >
                        {t.joinRoomBtn}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
          </>
        )}
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-white/10 bg-[#061A14]/90 text-[#C9D6D0] pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <img
                src={quranKareemCalligraphyUrl}
                alt=""
                aria-hidden="true"
                className="w-10 h-10 object-contain"
                draggable={false}
              />
              <span className="text-xl font-extrabold text-[#F0CE63]">Muslim Room</span>
            </div>
            <p className="text-sm text-[#8A9E96] leading-relaxed">
              {lang === 'ar'
                ? 'استمع إلى القرآن الكريم بأصوات كبار القراء، أنشئ قوائمك وشارك في مجالس الاستماع.'
                : 'Listen to the Holy Quran by renowned reciters, build playlists, and join live listening circles.'}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#EEECE4] mb-3">
              {lang === 'ar' ? 'روابط سريعة' : 'Quick Links'}
            </h3>
            <ul className="space-y-2 text-sm">
              {[
                { href: '#reciters', en: 'Reciters', ar: 'القراء' },
                { href: '#most-listened', en: 'Most Listened', ar: 'الأكثر استماعاً' },
                { href: '#active-rooms', en: 'Majlis Rooms', ar: 'المجالس' },
              ].map((lnk) => (
                <li key={lnk.href}>
                  <a
                    href={lnk.href}
                    onClick={() => {
                      setActivePlaylistId(null);
                      setSettingsSection(null);
                    }}
                    className="hover:text-[#F0CE63] transition"
                  >
                    {lang === 'ar' ? lnk.ar : lnk.en}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setIsPrivacyOpen(true)}
                  className="hover:text-[#F0CE63] transition cursor-pointer"
                >
                  {PRIVACY_POLICY[lang].heading}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onToggleLang}
                  className="hover:text-[#F0CE63] transition cursor-pointer"
                >
                  {lang === 'ar' ? 'English' : 'العربية'}
                </button>
              </li>
            </ul>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <p className="text-lg text-[#D4AF37]/80 leading-loose" dir="rtl">
              ﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾
            </p>
            <p className="text-xs text-[#8A9E96] mt-1">
              {lang === 'ar' ? 'سورة الرعد — ٢٨' : 'Ar-Ra\'d 13:28 — Verily, in the remembrance of Allah do hearts find rest.'}
            </p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-8 mt-8 pt-5 border-t border-white/10 text-xs text-[#6B8E7C] flex flex-wrap items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} Muslim Room</span>
          <button
            type="button"
            onClick={() => setIsPrivacyOpen(true)}
            className="hover:text-[#F0CE63] transition cursor-pointer"
          >
            {PRIVACY_POLICY[lang].heading}
          </button>
          <span>{lang === 'ar' ? 'جميع الحقوق محفوظة' : 'All rights reserved'}</span>
        </div>
      </footer>
      {isPrivacyOpen &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setIsPrivacyOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={PRIVACY_POLICY[lang].heading}
        >
          <div
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#0B2A21] p-6 text-[#C9D6D0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-1">
              <h2 className="text-xl font-extrabold text-[#F0CE63]">
                {PRIVACY_POLICY[lang].heading}
              </h2>
              <button
                type="button"
                onClick={() => setIsPrivacyOpen(false)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="text-[#8A9E96] hover:text-[#F0CE63] transition cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-[#6B8E7C] mb-5">{PRIVACY_POLICY[lang].updated}</p>
            {PRIVACY_POLICY[lang].sections.map((sec) => (
              <section key={sec.title} className="mb-4">
                <h3 className="text-sm font-bold text-[#EEECE4] mb-1">{sec.title}</h3>
                <p className="text-sm leading-relaxed text-[#8A9E96]">{sec.body}</p>
              </section>
            ))}
          </div>
        </div>,
        document.body
      )}
      </div>
      </div>

      {/* ================= CENTERED 50% RECITER POPUP WINDOW WITH CLOUDED BACKGROUND ================= */}
      {selectedReciter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030D0A]/60 backdrop-blur-md"
          onClick={() => setSelectedReciter(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reciter-modal-title"
        >
          <div
            className="w-[92vw] md:w-[68vw] lg:w-[50vw] h-[78vh] max-h-[720px] rounded-3xl bg-gradient-to-b from-[#154236] to-[#0A221C] border border-white/15 shadow-[0_28px_90px_rgba(0,0,0,0.82)] flex flex-col overflow-hidden text-[#f8f5ee]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* First Division inside Popup: Corner Reciter Image + Big Name + Nationality Under It */}
            <div className="flex items-start justify-between gap-4 p-6 pb-5 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shadow-md border border-white/15 shrink-0">
                  <ReciterPortrait reciter={selectedReciter} />
                </div>

                <div className="min-w-0">
                  <h2
                    id="reciter-modal-title"
                    className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight truncate"
                  >
                    {lang === 'ar' ? selectedReciter.nameAr : selectedReciter.nameEn}
                  </h2>
                  <p className="text-sm sm:text-base text-[#9cb2a9] font-medium mt-1">
                    {lang === 'ar'
                      ? selectedReciter.nationalityAr
                      : selectedReciter.nationalityEn}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReciter(null)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Riwayah Navigation Bar: Choosing Between Warsh or Hafs */}
            <div className="px-6 pt-4 pb-3 flex items-center justify-between gap-3 flex-wrap shrink-0 border-b border-white/5">
              <nav
                className="inline-flex p-1 rounded-xl bg-[#071914] border border-white/10"
                aria-label={lang === 'ar' ? 'اختيار الرواية' : 'Select Riwayah'}
              >
                <button
                  type="button"
                  onClick={() => setActiveRiwayah('warsh')}
                  className={`px-5 py-1.5 rounded-lg text-sm transition cursor-pointer ${
                    activeRiwayah === 'warsh'
                      ? 'bg-[#D4AF37] text-[#061713] font-extrabold shadow-sm'
                      : 'text-[#9cb2a9] hover:text-white font-semibold'
                  }`}
                >
                  {lang === 'ar' ? 'ورش' : 'Warsh'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRiwayah('hafs')}
                  className={`px-5 py-1.5 rounded-lg text-sm transition cursor-pointer ${
                    activeRiwayah === 'hafs'
                      ? 'bg-[#D4AF37] text-[#061713] font-extrabold shadow-sm'
                      : 'text-[#9cb2a9] hover:text-white font-semibold'
                  }`}
                >
                  {lang === 'ar' ? 'حفص' : 'Hafs'}
                </button>
              </nav>

              {/* Quick Filter Inside Popup */}
              <input
                type="search"
                maxLength={60}
                value={modalSurahQuery}
                onChange={(e) =>
                  setModalSurahQuery(e.target.value.replace(/[\u0000-\u001F\u007F]/g, ''))
                }
                placeholder={lang === 'ar' ? 'ابحث عن سورة...' : 'Filter Surahs...'}
                aria-label={lang === 'ar' ? 'ابحث عن سورة' : 'Filter Surahs'}
                className="h-9 w-40 sm:w-52 rounded-full bg-[#071914] border border-white/10 px-3.5 text-xs text-white placeholder-[#9cb2a9]/70 focus:outline-none focus:border-[#D4AF37]/60 transition"
              />
            </div>

            {/* Remaining Space in Popup: Scrollable Surahs List */}
            <div className="flex-1 overflow-y-auto px-6 py-3 space-y-2">
              {modalFilteredSurahs.map((surah) => {
                const isThisPlaying =
                  playingTrack?.reciter.id === selectedReciter.id &&
                  playingTrack?.surah.number === surah.number &&
                  playingTrack?.riwayah === activeRiwayah &&
                  isPlayingAudio;

                return (
                  <div
                    key={`${activeRiwayah}-${surah.number}`}
                    onClick={() =>
                      handlePlaySurah(selectedReciter, surah, activeRiwayah)
                    }
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition cursor-pointer group ${
                      isThisPlaying
                        ? 'bg-[#1B5243] border-[#D4AF37]/70 shadow-sm'
                        : 'bg-[#0D2B23]/75 hover:bg-[#174438] border-white/5 hover:border-[#D4AF37]/35'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[#071914] border border-white/10 text-xs font-bold text-[#D4AF37] flex items-center justify-center shrink-0">
                        {surah.number}
                      </span>

                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-white truncate">
                          {lang === 'ar' ? surah.nameAr : `Surah ${surah.nameEn}`}
                        </div>
                        <div className="text-xs text-[#9cb2a9] truncate">
                          {surah.ayahsCount} {lang === 'ar' ? 'آية' : 'Ayahs'} •{' '}
                          {activeRiwayah === 'warsh'
                            ? lang === 'ar'
                              ? 'رواية ورش عن نافع'
                              : "Warsh 'an Nafi'"
                            : lang === 'ar'
                              ? 'رواية حفص عن عاصم'
                              : "Hafs 'an 'Asim"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3.5 shrink-0">
                      {lang !== 'ar' && (
                        <span
                          className="font-amiri text-lg sm:text-xl text-[#F0CE63] hidden sm:inline"
                          dir="rtl"
                        >
                          {surah.nameAr}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlaySurah(selectedReciter, surah, activeRiwayah);
                        }}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                          isThisPlaying
                            ? 'bg-[#D4AF37] text-[#061713]'
                            : 'bg-[#D4AF37]/15 group-hover:bg-[#D4AF37] text-[#F0CE63] group-hover:text-[#061713]'
                        }`}
                        aria-label={isThisPlaying ? 'Pause' : 'Play'}
                      >
                        {isThisPlaying ? (
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="6" y="5" width="4" height="14" rx="1" />
                            <rect x="14" y="5" width="4" height="14" rx="1" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Audio Mini-Player Footer Inside Popup */}
            {playingTrack && (
              <div className="px-6 py-3.5 bg-[#071914] border-t border-white/10 flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={toggleActiveAudioPlayback}
                  className="w-9 h-9 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] flex items-center justify-center transition cursor-pointer shrink-0"
                  aria-label={isPlayingAudio ? 'Pause' : 'Play'}
                >
                  {isPlayingAudio ? (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className="font-bold text-white truncate">
                      {lang === 'ar'
                        ? `${playingTrack.surah.nameAr} — ${playingTrack.customReciterAr || playingTrack.reciter.nameAr}`
                        : `Surah ${playingTrack.surah.nameEn} — ${playingTrack.customReciterEn || playingTrack.reciter.nameEn}`}
                    </span>
                    <span className="text-[#F0CE63] font-semibold uppercase shrink-0">
                      {playingTrack.riwayah === 'warsh'
                        ? lang === 'ar'
                          ? 'ورش'
                          : 'Warsh'
                        : lang === 'ar'
                          ? 'حفص'
                          : 'Hafs'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D4AF37] rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(audioProgress, 3)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= NOT SIGNED IN NOTIFICATION POPUP ================= */}
      {showSignInRequiredNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowSignInRequiredNotice(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 text-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowSignInRequiredNotice(false)}
              className="absolute top-4 right-4 w-8 h-8 p-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              aria-label="Close"
            >
              <svg
                className="w-4 h-4 block"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>

            <h3 className="text-lg font-extrabold text-white mb-2">
              {signInNoticeTarget === 'community'
                ? lang === 'ar'
                  ? 'سجّل الدخول للانضمام إلى المجالس'
                  : 'Sign in to join Majlis rooms'
                : lang === 'ar'
                  ? 'سجّل الدخول للوصول إلى قوائم التشغيل'
                  : 'Sign in to access playlists'}
            </h3>
            <p className="text-xs sm:text-sm text-[#9cb2a9] mb-5">
              {signInNoticeTarget === 'community'
                ? lang === 'ar'
                  ? 'البحث والاستماع للسور متاح للزوار، بينما تتطلب المجالس والمجتمعات حساباً مسجلاً.'
                  : 'Searching and playing Surahs is open to guests, while Majlis community rooms require an account.'
                : lang === 'ar'
                  ? 'البحث والاستماع للسور متاح للزوار، بينما يتطلب عرض وحفظ وإنشاء قوائم التشغيل تسجيل الدخول.'
                  : 'Searching and playing Surahs is open to guests, while viewing, saving, and creating playlists requires signing in.'}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowSignInRequiredNotice(false);
                  onNavigateAuth('login');
                }}
                className="flex-1 py-2.5 px-5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
              >
                {lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignInRequiredNotice(false);
                  onNavigateAuth('signup');
                }}
                className="flex-1 py-2.5 px-5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-sm transition cursor-pointer"
              >
                {lang === 'ar' ? 'إنشاء حساب' : 'Sign Up'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= CREATE PLAYLIST MODAL (LOGGED-IN PATH) ================= */}
      {isCreatePlaylistModalOpen && user && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setIsCreatePlaylistModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreatePlaylistSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-xl font-extrabold text-white leading-none">
                {lang === 'ar' ? 'إنشاء قائمة تشغيل' : 'Create playlist'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCreatePlaylistModalOpen(false)}
                className="w-9 h-9 p-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                aria-label="Close"
              >
                <svg
                  className="w-4 h-4 block"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'اسم القائمة' : 'Playlist Name'}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: ورد المساء' : 'e.g. Evening Wird'}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white placeholder-[#9cb2a9]/60 focus:outline-none focus:border-[#EEECE4]"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'الخصوصية' : 'Privacy'}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewPlaylistVisibility('public')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newPlaylistVisibility === 'public'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'عامة (Public)' : 'Public'}
                </button>
                <button
                  type="button"
                  onClick={() => setNewPlaylistVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newPlaylistVisibility === 'private'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'خاصة (Private)' : 'Private'}
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'صلاحية تعديل السور' : 'Edit Permission'}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewPlaylistEditLicense('invited')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newPlaylistEditLicense === 'invited'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'المالك والمدعوون' : 'Owner & Invited Only'}
                </button>
                <button
                  type="button"
                  onClick={() => setNewPlaylistEditLicense('everyone')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newPlaylistEditLicense === 'everyone'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'الجميع' : 'Everyone'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmittingPlaylist}
              className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white disabled:opacity-50 text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {isSubmittingPlaylist
                ? lang === 'ar'
                  ? 'جاري الإنشاء...'
                  : 'Creating...'
                : lang === 'ar'
                  ? 'إنشاء'
                  : 'Create'}
            </button>
          </form>
        </div>
      )}

      {/* ================= ADD SURAT MODAL ================= */}
      {isAddSuratModalOpen && activePlaylist && canUserAddSurat && (() => {
        const selectedAddReciter =
          POPULAR_RECITERS.find((r) => r.id === addReciterId) || POPULAR_RECITERS[0];
        const supportsHafs = Boolean(selectedAddReciter.mp3HafsMoshafId);
        const supportsWarsh = Boolean(selectedAddReciter.mp3WarshMoshafId);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setIsAddSuratModalOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <form
              onSubmit={handleAddTrackToActivePlaylist}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xl font-extrabold text-white leading-none">
                  {lang === 'ar' ? 'إضافة سورة كاملة إلى القائمة' : 'Add Full Surah to Playlist'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddSuratModalOpen(false)}
                  className="w-9 h-9 p-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                  aria-label="Close"
                >
                  <svg
                    className="w-4 h-4 block"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'السورة (1–114)' : 'Select Surah (1–114)'}
                </label>
                <select
                  value={addSurahNumber}
                  onChange={(e) => setAddSurahNumber(Number(e.target.value))}
                  className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#EEECE4]"
                >
                  {WEB_QURAN_SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}.{' '}
                      {lang === 'ar'
                        ? `${s.nameAr} (${s.ayahsCount} آية)`
                        : `${s.nameEn} (${s.ayahsCount} Ayahs)`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'القارئ' : 'Select Reciter'}
                </label>
                <select
                  value={addReciterId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAddReciterId(nextId);
                    const nextReciter =
                      POPULAR_RECITERS.find((r) => r.id === nextId) || POPULAR_RECITERS[0];
                    if (addRiwayah === 'hafs' && !nextReciter.mp3HafsMoshafId) {
                      setAddRiwayah(nextReciter.defaultRiwayah);
                    } else if (addRiwayah === 'warsh' && !nextReciter.mp3WarshMoshafId) {
                      setAddRiwayah(nextReciter.defaultRiwayah);
                    }
                  }}
                  className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#EEECE4]"
                >
                  {POPULAR_RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {lang === 'ar' ? r.nameAr : r.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'الرواية' : 'Riwayah'}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!supportsHafs}
                    onClick={() => supportsHafs && setAddRiwayah('hafs')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      !supportsHafs
                        ? 'bg-[#081F18]/50 text-[#9cb2a9]/40 border-white/5 cursor-not-allowed'
                        : addRiwayah === 'hafs'
                          ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4] cursor-pointer'
                          : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white cursor-pointer'
                    }`}
                  >
                    {lang === 'ar' ? 'حفص' : 'Hafs'}
                  </button>
                  <button
                    type="button"
                    disabled={!supportsWarsh}
                    onClick={() => supportsWarsh && setAddRiwayah('warsh')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      !supportsWarsh
                        ? 'bg-[#081F18]/50 text-[#9cb2a9]/40 border-white/5 cursor-not-allowed'
                        : addRiwayah === 'warsh'
                          ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4] cursor-pointer'
                          : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white cursor-pointer'
                    }`}
                  >
                    {lang === 'ar' ? 'ورش' : 'Warsh'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAddingTrack}
                className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white disabled:opacity-50 text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
              >
                {isAddingTrack
                  ? lang === 'ar'
                    ? 'جاري الإضافة...'
                    : 'Adding...'
                  : lang === 'ar'
                    ? 'إضافة السورة'
                    : 'Add Surah'}
              </button>
            </form>
          </div>
        );
      })()}

      {/* ================= MANAGE PLAYLIST MODAL (OWNER ONLY) ================= */}
      {isManagePlaylistModalOpen && activePlaylist && isPlaylistOwner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setIsManagePlaylistModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveManagePlaylist}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-xl font-extrabold text-white leading-none">
                {lang === 'ar' ? 'إدارة قائمة التشغيل' : 'Manage Playlist'}
              </h3>
              <button
                type="button"
                onClick={() => setIsManagePlaylistModalOpen(false)}
                className="w-9 h-9 p-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                aria-label="Close"
              >
                <svg
                  className="w-4 h-4 block"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'اسم القائمة' : 'Playlist Name'}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={editPlaylistName}
                onChange={(e) => setEditPlaylistName(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white focus:outline-none focus:border-[#EEECE4]"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar'
                  ? 'السماح لجميع المستمعين بتعديل السور'
                  : 'Allow listeners to edit Surahs'}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditAllowListenersToAdd(false)}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    !editAllowListenersToAdd
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'المدعوون فقط' : 'Invited Only'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditAllowListenersToAdd(true)}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    editAllowListenersToAdd
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'الجميع' : 'Everyone'}
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'الخصوصية' : 'Visibility'}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditPlaylistVisibility('public')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    editPlaylistVisibility === 'public'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'عامة (Public)' : 'Public'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditPlaylistVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    editPlaylistVisibility === 'private'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'خاصة (Private)' : 'Private'}
                </button>
              </div>
            </div>

            {/* Direct Username Invites Section */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div>
                <span className="block text-xs font-bold text-[#EEECE4]">
                  {lang === 'ar' ? 'إضافة أعضاء باسم المستخدم' : 'Invite Members by Username'}
                </span>
                <p className="text-[11px] text-[#9cb2a9] mt-0.5">
                  {lang === 'ar'
                    ? 'يُضاف المستخدم مباشرةً دون رمز دعوة أو انتظار قبول.'
                    : 'Members are added directly by username without invite codes.'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={30}
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInviteUserWeb();
                    }
                  }}
                  placeholder={lang === 'ar' ? 'اسم المستخدم...' : 'username...'}
                  className="flex-1 min-w-0 h-9 rounded-xl bg-[#081F18] border border-white/15 px-3 text-xs text-white placeholder-[#9cb2a9]/60 focus:outline-none focus:border-[#EEECE4]"
                />
                <button
                  type="button"
                  onClick={() => setInviteCanEdit((prev) => !prev)}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold border transition cursor-pointer shrink-0 ${
                    inviteCanEdit
                      ? 'bg-[#D4AF37]/20 text-[#F0CE63] border-[#D4AF37]/50'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar'
                    ? inviteCanEdit
                      ? 'يمكنه التعديل'
                      : 'استماع فقط'
                    : inviteCanEdit
                      ? 'Can Edit'
                      : 'View Only'}
                </button>
                <button
                  type="button"
                  disabled={!inviteUsername.trim() || isSubmittingInvite}
                  onClick={handleInviteUserWeb}
                  className="h-9 px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] disabled:opacity-40 text-[#061713] font-bold text-xs transition cursor-pointer shrink-0"
                >
                  {isSubmittingInvite
                    ? '...'
                    : lang === 'ar'
                      ? 'إضافة'
                      : 'Add'}
                </button>
              </div>

              {invitesList.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {invitesList.map((inv) => (
                    <div
                      key={inv.user_id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#081F18]/85 border border-white/10 text-xs"
                    >
                      <span className="font-semibold text-white truncate">
                        @{inv.username || inv.user_id}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {inv.username && (
                          <button
                            type="button"
                            onClick={() => handleToggleInviteCanEditWeb(inv)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              inv.can_edit
                                ? 'bg-[#D4AF37]/20 text-[#F0CE63] border-[#D4AF37]/40'
                                : 'bg-white/5 text-[#9cb2a9] border-white/10 hover:text-white'
                            }`}
                          >
                            {inv.can_edit
                              ? lang === 'ar'
                                ? 'محرر'
                                : 'Editor'
                              : lang === 'ar'
                                ? 'مستمع'
                                : 'Viewer'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveInviteWeb(inv)}
                          className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[10px] font-bold transition cursor-pointer"
                        >
                          {lang === 'ar' ? 'إزالة' : 'Remove'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmittingPlaylist}
              className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white disabled:opacity-50 text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {isSubmittingPlaylist
                ? lang === 'ar'
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : lang === 'ar'
                  ? 'حفظ التغييرات'
                  : 'Save Changes'}
            </button>

            {/* Delete Playlist Two-Step Inline Confirmation */}
            <div className="pt-2 border-t border-white/10">
              {!confirmDeletePlaylist ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeletePlaylist(true)}
                  className="w-full py-2 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-200 font-bold text-xs transition cursor-pointer"
                >
                  {lang === 'ar' ? 'حذف قائمة التشغيل' : 'Delete Playlist'}
                </button>
              ) : (
                <div className="rounded-xl bg-red-950/50 border border-red-400/35 p-3 space-y-2.5">
                  <p className="text-xs text-red-200 text-center font-semibold">
                    {lang === 'ar'
                      ? 'هل أنت متأكد من حذف هذه القائمة نهائياً؟'
                      : 'Are you sure you want to permanently delete this playlist?'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSubmittingPlaylist}
                      onClick={handleDeleteActivePlaylist}
                      className="py-2 rounded-full bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer"
                    >
                      {lang === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlaylist(false)}
                      className="py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition cursor-pointer"
                    >
                      {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {/* ================= CREATE MAJLIS ROOM MODAL (`/trackvote`) ================= */}
      {isCreateVoteRoomOpen && user && (() => {
        const chosenRec =
          POPULAR_RECITERS.find((r) => r.id === newVoteReciterId) ||
          POPULAR_RECITERS[0];
        const hasHafs = Boolean(chosenRec.mp3HafsMoshafId);
        const hasWarsh = Boolean(chosenRec.mp3WarshMoshafId);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setIsCreateVoteRoomOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <form
              onSubmit={handleCreateVoteRoomSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xl font-extrabold text-white leading-none">
                  {lang === 'ar' ? 'إنشاء مجلس استماع' : 'Create Majlis Room'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCreateVoteRoomOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'اسم المجلس' : 'Room Name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={newVoteRoomName}
                  onChange={(e) => setNewVoteRoomName(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: حلقة سورة الكهف'
                      : 'e.g. Friday Surah Al-Kahf Circle'
                  }
                  className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white placeholder-[#9cb2a9]/60 focus:outline-none focus:border-[#EEECE4]"
                />
              </div>

              <MajlisPlaceTimeFields
                lang={lang}
                value={newVotePlaceTime}
                onChange={setNewVotePlaceTime}
              />

              <div>
                <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'الخصوصية' : 'Visibility'}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewVoteVisibility('public')}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      newVoteVisibility === 'public'
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'عام (Public)' : 'Public'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewVoteVisibility('private')}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      newVoteVisibility === 'private'
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'خاص (Private)' : 'Private'}
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                  {lang === 'ar' ? 'صلاحية التصويت' : 'Voting Permission'}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewVoteLicense('everyone')}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      newVoteLicense === 'everyone'
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'الجميع' : 'Everyone'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewVoteLicense('invited')}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      newVoteLicense === 'invited'
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'الأعضاء والمدعوون' : 'Invited / Members'}
                  </button>
                </div>
              </div>

              <MajlisBeaconFields
                lang={lang}
                value={newVoteBeacon}
                onChange={setNewVoteBeacon}
              />

              <div className="pt-2 border-t border-white/10 space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#EEECE4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newVoteWithStarter}
                    onChange={(e) => setNewVoteWithStarter(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  <span>
                    {lang === 'ar'
                      ? 'بدء المجلس بسورة افتتاحية'
                      : 'Start with an opening Surah'}
                  </span>
                </label>

                {newVoteWithStarter && (
                  <div className="space-y-3">
                    <select
                      value={newVoteSurahNumber}
                      onChange={(e) =>
                        setNewVoteSurahNumber(Number(e.target.value))
                      }
                      className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none"
                    >
                      {WEB_QURAN_SURAHS.map((s) => (
                        <option key={s.number} value={s.number}>
                          {s.number}. {lang === 'ar' ? s.nameAr : s.nameEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={newVoteReciterId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setNewVoteReciterId(nextId);
                        const nr =
                          POPULAR_RECITERS.find((r) => r.id === nextId) ||
                          POPULAR_RECITERS[0];
                        if (
                          (newVoteRiwayah === 'hafs' && !nr.mp3HafsMoshafId) ||
                          (newVoteRiwayah === 'warsh' && !nr.mp3WarshMoshafId)
                        ) {
                          setNewVoteRiwayah(nr.defaultRiwayah);
                        }
                      }}
                      className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none"
                    >
                      {POPULAR_RECITERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {lang === 'ar' ? r.nameAr : r.nameEn}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={!hasHafs}
                        onClick={() => hasHafs && setNewVoteRiwayah('hafs')}
                        className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                          !hasHafs
                            ? 'opacity-35 cursor-not-allowed bg-[#081F18] text-[#9cb2a9] border-white/5'
                            : newVoteRiwayah === 'hafs'
                              ? 'bg-[#D4AF37] text-[#061713] border-[#D4AF37] cursor-pointer'
                              : 'bg-[#081F18] text-[#9cb2a9] border-white/10 cursor-pointer'
                        }`}
                      >
                        {lang === 'ar' ? 'حفص' : 'Hafs'}
                      </button>
                      <button
                        type="button"
                        disabled={!hasWarsh}
                        onClick={() => hasWarsh && setNewVoteRiwayah('warsh')}
                        className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                          !hasWarsh
                            ? 'opacity-35 cursor-not-allowed bg-[#081F18] text-[#9cb2a9] border-white/5'
                            : newVoteRiwayah === 'warsh'
                              ? 'bg-[#D4AF37] text-[#061713] border-[#D4AF37] cursor-pointer'
                              : 'bg-[#081F18] text-[#9cb2a9] border-white/10 cursor-pointer'
                        }`}
                      >
                        {lang === 'ar' ? 'ورش' : 'Warsh'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {createVoteError && (
                <p role="alert" className="text-xs font-bold text-red-300">
                  {createVoteError}
                </p>
              )}

              <button
                type="submit"
                disabled={isCreatingVoteRoom}
                className="w-full py-2.5 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] disabled:opacity-50 text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
              >
                {isCreatingVoteRoom
                  ? lang === 'ar'
                    ? 'جاري الإنشاء...'
                    : 'Creating...'
                  : lang === 'ar'
                    ? 'بدء المجلس الآن'
                    : 'Start Majlis Now'}
              </button>
            </form>
          </div>
        );
      })()}

      {/* ================= ACTIVE LIVE MAJLIS ROOM MODAL (`/trackvote`) ================= */}
      {(activeVoteEvent || isLoadingActiveVote) && user && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030D0A]/70 backdrop-blur-md"
          onClick={() => {
            stopVoteRoomAudio();
            setActiveVoteEvent(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-[94vw] md:w-[76vw] lg:w-[58vw] max-h-[86vh] rounded-3xl bg-gradient-to-b from-[#154236] to-[#0A221C] border border-white/15 shadow-[0_28px_90px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-[#f8f5ee]"
            onClick={(e) => e.stopPropagation()}
          >
            {isLoadingActiveVote && !activeVoteEvent ? (
              <div className="p-12 text-center text-sm text-[#9cb2a9]">
                {lang === 'ar' ? 'جاري فتح المجلس...' : 'Opening Majlis room...'}
              </div>
            ) : activeVoteEvent ? (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-white/10 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-[#2dd4bf]/15 text-[#2dd4bf]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4bf] animate-pulse" />
                        {lang === 'ar' ? 'مباشر' : 'LIVE'}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-[#EEECE4]">
                        {activeVoteEvent.visibility === 'private'
                          ? lang === 'ar'
                            ? 'خاص'
                            : 'Private'
                          : lang === 'ar'
                            ? 'عام'
                            : 'Public'}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F0CE63]">
                        {activeVoteEvent.can_vote
                          ? lang === 'ar'
                            ? 'التصويت متاح'
                            : 'Can Vote & Suggest'
                          : lang === 'ar'
                            ? 'استماع فقط'
                            : 'Listen Only'}
                      </span>
                    </div>
                    <h2 className="text-2xl font-extrabold text-white truncate">
                      {activeVoteEvent.title}
                    </h2>
                    <div className="mt-1.5">
                      <MajlisPlaceTimeBadges
                        lang={lang}
                        city={activeVoteEvent.city}
                        startsAt={activeVoteEvent.starts_at}
                        endsAt={activeVoteEvent.ends_at}
                      />
                    </div>
                    <p className="text-xs text-[#9cb2a9] mt-1">
                      {activeVoteEvent.member_count}{' '}
                      {lang === 'ar' ? 'أعضاء في المجلس' : 'members'} •{' '}
                      {activeVoteEvent.is_owner
                        ? lang === 'ar'
                          ? 'أنت مدير المجلس'
                          : 'Hosted by you'
                        : activeVoteEvent.is_member
                          ? lang === 'ar'
                            ? 'عضو منضم'
                            : 'Joined member'
                          : lang === 'ar'
                            ? 'مستمع'
                            : 'Visitor'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      stopVoteRoomAudio();
                      setActiveVoteEvent(null);
                    }}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>

                {/* Scrollable Content */}
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
                  {/* Toolbar: Join/Leave OR Owner Manage + Advance */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {!activeVoteEvent.is_owner ? (
                      <button
                        type="button"
                        disabled={isMutatingVoteRoom}
                        onClick={() => void handleToggleWebVoteMembership()}
                        className={`px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                          activeVoteEvent.is_member
                            ? 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                            : 'bg-[#D4AF37] text-[#061713] border-[#D4AF37] hover:bg-[#F0CE63]'
                        }`}
                      >
                        {activeVoteEvent.is_member
                          ? lang === 'ar'
                            ? 'مغادرة العضوية'
                            : 'Leave Membership'
                          : lang === 'ar'
                            ? 'الانضمام للمجلس'
                            : 'Join Majlis'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsVoteManageOpen((p) => !p)}
                          className="px-4 py-2 rounded-full text-xs font-bold bg-[#133A30] hover:bg-[#194B3E] border border-[#D4AF37]/35 text-[#F0CE63] transition cursor-pointer"
                        >
                          {lang === 'ar'
                            ? 'إدارة المجلس والدعوات'
                            : 'Manage & Invites'}
                        </button>

                        {activeVoteEvent.suggestions.length > 0 && (
                          <button
                            type="button"
                            disabled={isMutatingVoteRoom}
                            onClick={() => void handleAdvanceWebWinner()}
                            className="px-4 py-2 rounded-full text-xs font-bold bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] transition cursor-pointer"
                          >
                            {lang === 'ar'
                              ? '▶ تشغيل السورة الأعلى تصويتاً'
                              : '▶ Play Top Voted Surah'}
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Owner Manage Panel */}
                  {activeVoteEvent.is_owner && isVoteManageOpen && (
                    <form
                      onSubmit={handleSaveWebVoteSettings}
                      className="rounded-2xl bg-[#081F18]/90 border border-[#D4AF37]/30 p-4 space-y-3.5"
                    >
                      <div className="text-xs font-bold text-[#F0CE63]">
                        {lang === 'ar' ? 'إعدادات المجلس' : 'Majlis Settings'}
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={editVoteName}
                        onChange={(e) => setEditVoteName(e.target.value)}
                        className="w-full h-9 rounded-xl bg-[#0D2B23] border border-white/15 px-3 text-xs text-white focus:outline-none"
                      />
                      <MajlisPlaceTimeFields
                        lang={lang}
                        value={editVotePlaceTime}
                        onChange={setEditVotePlaceTime}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditVoteVisibility('public')}
                          className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            editVoteVisibility === 'public'
                              ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                              : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10'
                          }`}
                        >
                          {lang === 'ar' ? 'عام' : 'Public'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditVoteVisibility('private')}
                          className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            editVoteVisibility === 'private'
                              ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                              : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10'
                          }`}
                        >
                          {lang === 'ar' ? 'خاص' : 'Private'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditVoteLicense('everyone')}
                          className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            editVoteLicense === 'everyone'
                              ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                              : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10'
                          }`}
                        >
                          {lang === 'ar' ? 'التصويت للجميع' : 'Everyone Votes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditVoteLicense('invited')}
                          className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            editVoteLicense === 'invited'
                              ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                              : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10'
                          }`}
                        >
                          {lang === 'ar' ? 'الأعضاء والمدعوون' : 'Members Only'}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={isMutatingVoteRoom}
                        className="w-full py-2 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs cursor-pointer"
                      >
                        {lang === 'ar' ? 'حفظ الإعدادات' : 'Save Settings'}
                      </button>

                      {/* Direct Username Invites */}
                      <div className="pt-3 border-t border-white/10 space-y-2">
                        <div className="text-xs font-bold text-[#EEECE4]">
                          {lang === 'ar'
                            ? 'دعوة الأعضاء باسم المستخدم'
                            : 'Invite Members by Username'}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={50}
                            value={voteInviteUsername}
                            onChange={(e) =>
                              setVoteInviteUsername(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleInviteWebVoteUser();
                              }
                            }}
                            placeholder={
                              lang === 'ar' ? 'اسم المستخدم...' : 'username...'
                            }
                            className="flex-1 h-9 rounded-xl bg-[#0D2B23] border border-white/15 px-3 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={
                              !voteInviteUsername.trim() || isInvitingVoteUser
                            }
                            onClick={() => void handleInviteWebVoteUser()}
                            className="h-9 px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#F0CE63] disabled:opacity-40 text-[#061713] font-bold text-xs cursor-pointer"
                          >
                            {lang === 'ar' ? 'دعوة' : 'Invite'}
                          </button>
                        </div>
                        {voteInvitesList.length > 0 && (
                          <div className="max-h-28 overflow-y-auto space-y-1">
                            {voteInvitesList.map((inv) => (
                              <div
                                key={inv.user_id}
                                className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0D2B23] text-xs"
                              >
                                <span>@{inv.username || inv.user_id}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRemoveWebVoteInvite(inv.user_id)
                                  }
                                  className="text-red-300 hover:text-red-200 font-bold text-[11px] cursor-pointer"
                                >
                                  {lang === 'ar' ? 'إزالة' : 'Remove'}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Two-Step Delete Confirmation */}
                      <div className="pt-2 border-t border-white/10">
                        {!confirmDeleteVoteRoom ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVoteRoom(true)}
                            className="w-full py-1.5 rounded-full bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-bold cursor-pointer"
                          >
                            {lang === 'ar'
                              ? 'حذف المجلس نهائياً'
                              : 'Delete Majlis Room'}
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDeleteWebVoteRoom()}
                              className="flex-1 py-1.5 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteVoteRoom(false)}
                              className="flex-1 py-1.5 rounded-full bg-white/10 text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                          </div>
                        )}
                      </div>
                    </form>
                  )}

                  {/* Now Playing Box */}
                  <div className="rounded-2xl bg-[#081F18]/90 border border-[#D4AF37]/30 p-4">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37] mb-2">
                      {lang === 'ar' ? 'يتلى الآن في المجلس' : 'NOW PLAYING'}
                    </div>
                    {activeVoteEvent.now_playing ? (
                      (() => {
                        const np = resolveWebVoteTrackRef(
                          activeVoteEvent.now_playing.reciter_id,
                          activeVoteEvent.now_playing.moshaf_id,
                          activeVoteEvent.now_playing.surah_number
                        );
                        return (
                          <div className="space-y-3">
                            <div className="flex items-center gap-3.5">
                              <button
                                type="button"
                                onClick={handleToggleVoteRoomAudio}
                                className="w-11 h-11 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                {isVoteAudioPlaying ? '❚❚' : '▶'}
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="text-base font-extrabold text-white truncate">
                                  {lang === 'ar'
                                    ? np.surah.nameAr
                                    : `Surah ${np.surah.nameEn}`}
                                </div>
                                <div className="text-xs text-[#9cb2a9] truncate">
                                  {lang === 'ar'
                                    ? np.reciterNameAr
                                    : np.reciterNameEn}{' '}
                                  •{' '}
                                  {np.riwayah === 'warsh'
                                    ? lang === 'ar'
                                      ? 'ورش'
                                      : 'Warsh'
                                    : lang === 'ar'
                                      ? 'حفص'
                                      : 'Hafs'}
                                </div>
                              </div>
                            </div>
                            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#D4AF37] rounded-full transition-all duration-200"
                                style={{
                                  width: `${Math.max(
                                    voteAudioProgress,
                                    isVoteAudioPlaying ? 3 : 0
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <p className="text-xs text-[#9cb2a9]">
                        {activeVoteEvent.is_owner
                          ? lang === 'ar'
                            ? 'اقترح سورة أدناه أو اضغط على "تشغيل السورة الأعلى تصويتاً" لبدء التلاوة.'
                            : 'Suggest a Surah below or click "Play Top Voted Surah" to begin.'
                          : lang === 'ar'
                            ? 'بانتظار بدء السورة التالية من قِبل مدير المجلس — صوّت للسورة القادمة!'
                            : 'Waiting for the host to advance the next Surah — vote on the queue below!'}
                      </p>
                    )}
                  </div>

                  {/* Live Voting Queue */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-base font-extrabold text-white">
                          {lang === 'ar'
                            ? 'قائمة السور المقترحة والتصويت المباشر'
                            : 'Live Surah Suggestion & Voting Queue'}
                        </h3>
                        <p className="text-xs text-[#9cb2a9]">
                          {lang === 'ar'
                            ? 'صوت واحد لكل مشارك في الجولة — الأعلى تصويتاً يُشغّل تالياً.'
                            : 'One vote per member each round — highest votes play next (oldest breaks ties).'}
                        </p>
                      </div>

                      {activeVoteEvent.can_vote && (
                        <button
                          type="button"
                          onClick={() =>
                            setIsSuggestVoteModalOpen((prev) => !prev)
                          }
                          className="px-4 py-2 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-xs cursor-pointer"
                        >
                          {lang === 'ar' ? '+ اقترح سورة' : '+ Suggest Surah'}
                        </button>
                      )}
                    </div>

                    {/* Inline Suggest Surah Form */}
                    {isSuggestVoteModalOpen && activeVoteEvent.can_vote && (() => {
                      const sRec =
                        POPULAR_RECITERS.find(
                          (r) => r.id === suggestReciterId
                        ) || POPULAR_RECITERS[0];
                      const sHafs = Boolean(sRec.mp3HafsMoshafId);
                      const sWarsh = Boolean(sRec.mp3WarshMoshafId);
                      return (
                        <form
                          onSubmit={handleSuggestWebVoteSubmit}
                          className="rounded-2xl bg-[#081F18] border border-white/15 p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <select
                              value={suggestSurahNumber}
                              onChange={(e) =>
                                setSuggestSurahNumber(Number(e.target.value))
                              }
                              className="h-10 rounded-xl bg-[#0D2B23] border border-white/15 px-3 text-xs text-white focus:outline-none"
                            >
                              {WEB_QURAN_SURAHS.map((s) => (
                                <option key={s.number} value={s.number}>
                                  {s.number}.{' '}
                                  {lang === 'ar' ? s.nameAr : s.nameEn}
                                </option>
                              ))}
                            </select>

                            <select
                              value={suggestReciterId}
                              onChange={(e) => {
                                const nid = e.target.value;
                                setSuggestReciterId(nid);
                                const nr =
                                  POPULAR_RECITERS.find((r) => r.id === nid) ||
                                  POPULAR_RECITERS[0];
                                if (
                                  (suggestRiwayah === 'hafs' &&
                                    !nr.mp3HafsMoshafId) ||
                                  (suggestRiwayah === 'warsh' &&
                                    !nr.mp3WarshMoshafId)
                                ) {
                                  setSuggestRiwayah(nr.defaultRiwayah);
                                }
                              }}
                              className="h-10 rounded-xl bg-[#0D2B23] border border-white/15 px-3 text-xs text-white focus:outline-none"
                            >
                              {POPULAR_RECITERS.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {lang === 'ar' ? r.nameAr : r.nameEn}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                disabled={!sHafs}
                                onClick={() =>
                                  sHafs && setSuggestRiwayah('hafs')
                                }
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                                  !sHafs
                                    ? 'opacity-35 cursor-not-allowed border-white/5 text-[#9cb2a9]'
                                    : suggestRiwayah === 'hafs'
                                      ? 'bg-[#D4AF37] text-[#061713] border-[#D4AF37] cursor-pointer'
                                      : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10 cursor-pointer'
                                }`}
                              >
                                {lang === 'ar' ? 'حفص' : 'Hafs'}
                              </button>
                              <button
                                type="button"
                                disabled={!sWarsh}
                                onClick={() =>
                                  sWarsh && setSuggestRiwayah('warsh')
                                }
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                                  !sWarsh
                                    ? 'opacity-35 cursor-not-allowed border-white/5 text-[#9cb2a9]'
                                    : suggestRiwayah === 'warsh'
                                      ? 'bg-[#D4AF37] text-[#061713] border-[#D4AF37] cursor-pointer'
                                      : 'bg-[#0D2B23] text-[#9cb2a9] border-white/10 cursor-pointer'
                                }`}
                              >
                                {lang === 'ar' ? 'ورش' : 'Warsh'}
                              </button>
                            </div>

                            <button
                              type="submit"
                              disabled={isSubmittingVoteSuggestion}
                              className="px-5 py-1.5 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] font-bold text-xs cursor-pointer"
                            >
                              {isSubmittingVoteSuggestion
                                ? '...'
                                : lang === 'ar'
                                  ? 'إضافة للاقتراحات'
                                  : 'Add Suggestion'}
                            </button>
                          </div>
                        </form>
                      );
                    })()}

                    {activeVoteEvent.suggestions.length === 0 ? (
                      <div className="rounded-2xl bg-[#081F18]/60 border border-dashed border-white/10 p-6 text-center text-xs text-[#9cb2a9]">
                        {lang === 'ar'
                          ? 'لا توجد سور مقترحة حالياً — كن أول من يقترح سورة!'
                          : 'No Surahs suggested yet — be the first to suggest one!'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {activeVoteEvent.suggestions.map((sug, idx) => {
                          const isTop = idx === 0;
                          const resolved = resolveWebVoteTrackRef(
                            sug.reciter_id,
                            sug.moshaf_id,
                            sug.surah_number
                          );
                          const canRemove =
                            activeVoteEvent.is_owner ||
                            sug.suggested_by === currentUserId;

                          return (
                            <div
                              key={sug.id}
                              className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition ${
                                isTop
                                  ? 'bg-[#17483A] border-[#D4AF37]/60'
                                  : 'bg-[#0D2B23]/80 border-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                                    isTop
                                      ? 'bg-[#D4AF37] text-[#061713]'
                                      : 'bg-[#081F18] text-[#9cb2a9]'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-bold text-white truncate">
                                      {lang === 'ar'
                                        ? resolved.surah.nameAr
                                        : `Surah ${resolved.surah.nameEn}`}
                                    </span>
                                    {isTop && (
                                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#D4AF37]/25 text-[#F0CE63]">
                                        {lang === 'ar'
                                          ? 'التالي في التلاوة'
                                          : 'NEXT TO PLAY'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-[#9cb2a9] truncate">
                                    {lang === 'ar'
                                      ? resolved.reciterNameAr
                                      : resolved.reciterNameEn}{' '}
                                    •{' '}
                                    {resolved.riwayah === 'warsh'
                                      ? lang === 'ar'
                                        ? 'ورش'
                                        : 'Warsh'
                                      : lang === 'ar'
                                        ? 'حفص'
                                        : 'Hafs'}
                                    {sug.suggested_by_username
                                      ? ` • @${sug.suggested_by_username}`
                                      : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {canRemove && (
                                  <button
                                    type="button"
                                    disabled={isMutatingVoteRoom}
                                    onClick={() =>
                                      void handleRemoveWebSuggestion(sug.id)
                                    }
                                    className="w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-300 text-xs font-bold cursor-pointer"
                                    title={lang === 'ar' ? 'حذف' : 'Remove'}
                                  >
                                    ✕
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={isMutatingVoteRoom}
                                  onClick={() =>
                                    void handleToggleWebSuggestionVote(sug)
                                  }
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                                    sug.voted
                                      ? 'bg-[#D4AF37] text-[#061713] border-[#D4AF37]'
                                      : 'bg-[#081F18] text-[#F0CE63] border-[#D4AF37]/40 hover:border-[#D4AF37]'
                                  }`}
                                >
                                  ▲ {sug.votes}{' '}
                                  {sug.voted
                                    ? lang === 'ar'
                                      ? 'تم التصويت'
                                      : 'Voted'
                                    : lang === 'ar'
                                      ? 'تصويت'
                                      : 'Vote'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Floating Bottom Audio Player Bar (when playing outside the Reciter Popup) */}
      {playingTrack && !selectedReciter && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-3xl rounded-2xl bg-[#0A221C]/95 backdrop-blur-md border border-[#D4AF37]/35 shadow-[0_16px_50px_rgba(0,0,0,0.75)] px-4 sm:px-5 py-3 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl overflow-hidden border border-white/15 shrink-0">
            <ReciterPortrait reciter={playingTrack.reciter} />
          </div>

          <button
            type="button"
            onClick={toggleActiveAudioPlayback}
            className="w-9 h-9 rounded-full bg-[#D4AF37] hover:bg-[#F0CE63] text-[#061713] flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={isPlayingAudio ? 'Pause' : 'Play'}
          >
            {isPlayingAudio ? (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <span className="font-bold text-white truncate">
                {lang === 'ar'
                  ? `${playingTrack.surah.nameAr} — ${playingTrack.customReciterAr || playingTrack.reciter.nameAr}`
                  : `Surah ${playingTrack.surah.nameEn} — ${playingTrack.customReciterEn || playingTrack.reciter.nameEn}`}
              </span>
              <span className="text-[#F0CE63] font-semibold uppercase shrink-0">
                {playingTrack.riwayah === 'warsh'
                  ? lang === 'ar'
                    ? 'ورش'
                    : 'Warsh'
                  : lang === 'ar'
                    ? 'حفص'
                    : 'Hafs'}
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#D4AF37] rounded-full transition-all duration-200"
                style={{ width: `${Math.max(audioProgress, 3)}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioRef.current?.pause();
              setIsPlayingAudio(false);
              setPlayingTrack(null);
            }}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};
