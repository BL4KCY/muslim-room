'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { INITIAL_MAJLIS_ROOMS } from '../data/mockData';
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
  formatSurahDuration,
} from '../data/recitersCatalog';

interface WebPlaylistTrack {
  id: string;
  surahNumber: number;
  reciterId: string;
  riwayah: RiwayahType;
  addedBy: string;
  durationFormatted: string;
}

interface WebUserPlaylist {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  visibility: 'public' | 'private';
  allowListenersToAdd: boolean;
  listenersCount: number;
  savedByUserIds: string[];
  inviteCode?: string;
  tracks: WebPlaylistTrack[];
}

interface LandingPageProps {
  lang: Language;
  onToggleLang: () => void;
  onNavigateAuth: (initialMode: 'login' | 'signup') => void;
  user?: UserProfile | null;
  onLogout?: () => void;
}

interface ReciterPortraitProps {
  reciter: PopularReciter;
  className?: string;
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
  onLogout,
}) => {
  const t = TRANSLATIONS[lang];

  // Left Playlists Slider & Full Playlist Page state
  const [isPlaylistSliderOpen, setIsPlaylistSliderOpen] = useState(false);
  const [showSignInRequiredNotice, setShowSignInRequiredNotice] = useState(false);
  const [isCreatePlaylistModalOpen, setIsCreatePlaylistModalOpen] = useState(false);
  const [isAddSuratModalOpen, setIsAddSuratModalOpen] = useState(false);
  const [isManagePlaylistModalOpen, setIsManagePlaylistModalOpen] = useState(false);
  const [isShuffleEnabled, setIsShuffleEnabled] = useState(false);

  const [playlists, setPlaylists] = useState<WebUserPlaylist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);

  // Create Playlist form state
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [newPlaylistVisibility, setNewPlaylistVisibility] = useState<'public' | 'private'>('public');

  // Manage Playlist form state (owner only)
  const [editPlaylistName, setEditPlaylistName] = useState('');
  const [editPlaylistDesc, setEditPlaylistDesc] = useState('');
  const [editPlaylistVisibility, setEditPlaylistVisibility] = useState<'public' | 'private'>('public');
  const [editAllowListenersToAdd, setEditAllowListenersToAdd] = useState<boolean>(false);

  // Add Surat modal form state
  const [addSurahNumber, setAddSurahNumber] = useState<number>(1);
  const [addReciterId, setAddReciterId] = useState<string>(POPULAR_RECITERS[0].id);
  const [addRiwayah, setAddRiwayah] = useState<RiwayahType>('hafs');

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const isPlaylistOwner = Boolean(
    user && activePlaylist && activePlaylist.ownerId === user.id
  );
  const canUserAddSurat = Boolean(
    user && activePlaylist && (isPlaylistOwner || activePlaylist.allowListenersToAdd)
  );

  const generateInviteCode = () => {
    const randomNum =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? (crypto.getRandomValues(new Uint32Array(1))[0] % 9000) + 1000
        : 4821;
    return `QR-${randomNum}`;
  };

  const handleClickCreatePlaylist = () => {
    if (!user) {
      setShowSignInRequiredNotice(true);
      return;
    }
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setNewPlaylistVisibility('public');
    setIsCreatePlaylistModalOpen(true);
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = newPlaylistName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleanName) return;
    const cleanDesc = newPlaylistDesc.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    const created: WebUserPlaylist = {
      id: `pl-${Date.now()}`,
      ownerId: user.id,
      ownerName: user.displayName,
      name: cleanName,
      description: cleanDesc,
      visibility: newPlaylistVisibility,
      allowListenersToAdd: false, // By default is no
      listenersCount: 1,
      savedByUserIds: [user.id],
      inviteCode: newPlaylistVisibility === 'private' ? generateInviteCode() : undefined,
      tracks: [],
    };
    setPlaylists((prev) => [created, ...prev]);
    setActivePlaylistId(created.id);
    setIsCreatePlaylistModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenManageModal = () => {
    if (!activePlaylist || !isPlaylistOwner) return;
    setEditPlaylistName(activePlaylist.name);
    setEditPlaylistDesc(activePlaylist.description);
    setEditPlaylistVisibility(activePlaylist.visibility);
    setEditAllowListenersToAdd(activePlaylist.allowListenersToAdd);
    setIsManagePlaylistModalOpen(true);
  };

  const handleSaveManagePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist || !isPlaylistOwner) return;
    const cleanName = editPlaylistName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleanName) return;
    const cleanDesc = editPlaylistDesc.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== activePlaylist.id) return pl;
        const nextInvite =
          editPlaylistVisibility === 'private'
            ? pl.inviteCode || generateInviteCode()
            : undefined;
        return {
          ...pl,
          name: cleanName,
          description: cleanDesc,
          visibility: editPlaylistVisibility,
          allowListenersToAdd: editAllowListenersToAdd,
          inviteCode: nextInvite,
        };
      })
    );
    setIsManagePlaylistModalOpen(false);
  };

  const handleAddTrackToActivePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist || !user || !canUserAddSurat) return;
    const surahObj =
      WEB_QURAN_SURAHS.find((s) => s.number === addSurahNumber) || WEB_QURAN_SURAHS[0];
    const newTrack: WebPlaylistTrack = {
      id: `trk-${Date.now()}`,
      surahNumber: surahObj.number,
      reciterId: addReciterId,
      riwayah: addRiwayah,
      addedBy: user.displayName,
      durationFormatted: formatSurahDuration(surahObj),
    };
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === activePlaylist.id ? { ...pl, tracks: [...pl.tracks, newTrack] } : pl
      )
    );
    setIsAddSuratModalOpen(false);
  };

  const handleToggleSavePlaylist = () => {
    if (!activePlaylist) return;
    if (!user) {
      setShowSignInRequiredNotice(true);
      return;
    }
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== activePlaylist.id) return pl;
        const alreadySaved = pl.savedByUserIds.includes(user.id);
        const nextSaved = alreadySaved
          ? pl.savedByUserIds.filter((id) => id !== user.id)
          : [...pl.savedByUserIds, user.id];
        return {
          ...pl,
          savedByUserIds: nextSaved,
          listenersCount: Math.max(0, nextSaved.length),
        };
      })
    );
  };

  // Navbar search state
  const [navbarSearch, setNavbarSearch] = useState('');
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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
    playlistId?: string;
    playlistTrackId?: string;
  } | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openReciterModal = (reciter: PopularReciter) => {
    setSelectedReciter(reciter);
    setActiveRiwayah(reciter.defaultRiwayah);
    setModalSurahQuery('');
  };

  const handlePlaySurah = (
    reciter: PopularReciter,
    surah: WebSurahItem,
    riwayah: RiwayahType,
    playlistContext?: { playlistId: string; playlistTrackId: string }
  ) => {
    const url = buildSurahAudioUrl(reciter, riwayah, surah.number);
    const isSameTrack =
      playingTrack &&
      playingTrack.reciter.id === reciter.id &&
      playingTrack.surah.number === surah.number &&
      playingTrack.riwayah === riwayah &&
      playingTrack.playlistTrackId === playlistContext?.playlistTrackId;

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

    setPlayingTrack({
      reciter,
      surah,
      riwayah,
      url,
      playlistId: playlistContext?.playlistId,
      playlistTrackId: playlistContext?.playlistTrackId,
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

  const playPlaylistTrackEntry = (playlist: WebUserPlaylist, trk: WebPlaylistTrack) => {
    const surah = WEB_QURAN_SURAHS.find((s) => s.number === trk.surahNumber);
    const reciter = POPULAR_RECITERS.find((r) => r.id === trk.reciterId);
    if (!surah || !reciter) return;
    handlePlaySurah(reciter, surah, trk.riwayah, {
      playlistId: playlist.id,
      playlistTrackId: trk.id,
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
    if (playingTrack?.playlistId) {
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
  const matchedRooms = normalizedQuery
    ? INITIAL_MAJLIS_ROOMS.filter(
        (r) =>
          r.name.toLowerCase().includes(normalizedQuery) ||
          r.subtitle.toLowerCase().includes(normalizedQuery) ||
          r.hostName.toLowerCase().includes(normalizedQuery)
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
    if (matchedReciters.length > 0) {
      openReciterModal(matchedReciters[0]);
      setIsSearchDropdownOpen(false);
    } else if (matchedSurahs.length > 0) {
      openReciterModal(POPULAR_RECITERS[0]);
      setModalSurahQuery(matchedSurahs[0].nameEn);
      setIsSearchDropdownOpen(false);
    } else if (matchedRooms.length > 0) {
      document.getElementById('active-rooms')?.scrollIntoView({ behavior: 'smooth' });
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

      {/* Modern Cream/Ivory Topbar — Fixed to Window Viewport */}
      <header className="fixed top-0 left-0 right-0 z-40 w-full px-4 sm:px-8 py-3.5 backdrop-blur-md bg-[#FAF7EE]/95 border-b border-[#061713]/10 shadow-sm transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 sm:gap-6">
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
            className="flex items-center gap-2 sm:gap-2.5 flex-1 max-w-2xl mx-auto"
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
            <div className="relative flex-1 min-w-0">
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
                          <span className="text-xs font-semibold text-[#0D382B]">
                            {lang === 'ar' ? 'استعراض السور' : 'View Surahs'}
                          </span>
                        </button>
                      ))}

                      {matchedSurahs.map((surah) => (
                        <button
                          key={surah.number}
                          type="button"
                          className="w-full px-4 py-2.5 text-start hover:bg-[#0D382B]/10 flex items-center justify-between gap-3 transition cursor-pointer"
                          onMouseDown={() => {
                            setIsSearchDropdownOpen(false);
                            openReciterModal(POPULAR_RECITERS[0]);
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
                            document
                              .getElementById('active-rooms')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#061713]">{room.name}</div>
                            <div className="text-xs text-[#061713]/65">{room.hostName}</div>
                          </div>
                          <span className="text-xs font-semibold text-[#0D382B]">
                            {room.listenersCount} {t.listenersLabel}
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
              <>
                <span className="text-[#061713] font-bold text-sm sm:text-base px-2 truncate max-w-36">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  className="bg-[#0D382B] hover:bg-[#07241B] text-[#FFF] font-bold text-xs sm:text-sm px-4 sm:px-5 py-2 rounded-full transition shadow-sm cursor-pointer whitespace-nowrap"
                  onClick={() => onLogout?.()}
                >
                  {t.signOut}
                </button>
              </>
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

      {/* ================= LEFT PLAYLISTS SLIDER (UNDER TOPBAR) ================= */}
      <aside
        dir="ltr"
        aria-label="Playlists Sidebar"
        className={`fixed top-[68px] sm:top-[72px] bottom-0 left-0 z-30 flex items-start transition-transform duration-300 ease-out ${
          isPlaylistSliderOpen ? 'translate-x-0' : '-translate-x-72 sm:-translate-x-80'
        }`}
      >
        {/* Sliding Drawer Panel */}
        <div
          dir={t.dir}
          className="w-72 sm:w-80 h-full bg-[#062319]/95 backdrop-blur-md border-r border-white/10 shadow-[8px_0_32px_rgba(0,0,0,0.5)] flex flex-col overflow-hidden"
        >
          {/* Slider Top Header: Bigger "Playlists" Title + Circular '+' Button */}
          <div className="px-6 pt-6 pb-5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#EEECE4] tracking-tight">
              {lang === 'ar' ? 'قوائم التشغيل' : 'Playlists'}
            </h2>

            {playlists.length > 0 && (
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

          {/* Slider Body */}
          {playlists.length === 0 ? (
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
            /* Playlists List Matching Reference Design */
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {playlists.map((pl) => {
                const isSelectedPl = activePlaylistId === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      setActivePlaylistId(pl.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-full text-start bg-transparent border-0 p-0 py-1 pr-3 cursor-pointer group transition relative ${
                      isSelectedPl ? 'border-r-2 border-[#EEECE4]/60' : ''
                    }`}
                  >
                    <div
                      className={`text-2xl sm:text-[26px] font-bold leading-tight truncate transition ${
                        isSelectedPl
                          ? 'text-white'
                          : 'text-[#EEECE4] group-hover:text-[#F0CE63]'
                      }`}
                    >
                      {pl.name}
                    </div>
                    <div className="text-xs text-[#8A9E96] font-medium mt-1.5">
                      {lang === 'ar'
                        ? `${pl.tracks.length} سور . ${pl.listenersCount} مستمعين`
                        : `${pl.tracks.length} ${pl.tracks.length === 1 ? 'surat' : 'surats'} . ${pl.listenersCount} ${pl.listenersCount === 1 ? 'listener' : 'listeners'}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* #EEECE4 Colored '<' Toggle Tab Under Topbar */}
        <button
          type="button"
          onClick={() => setIsPlaylistSliderOpen((prev) => !prev)}
          className="mt-5 w-8 h-12 rounded-r-xl bg-[#0B2E22]/95 hover:bg-[#154233] border border-l-0 border-white/15 flex items-center justify-center shadow-lg transition-colors cursor-pointer shrink-0"
          aria-label={isPlaylistSliderOpen ? 'Close playlists' : 'Open playlists'}
          title={lang === 'ar' ? 'قوائم التشغيل' : 'Playlists'}
        >
          <span className="text-[#EEECE4] font-extrabold text-lg leading-none select-none">
            &lt;
          </span>
        </button>
      </aside>

      {/* Main Content (Switches Between Playlist Page & Landing Page) */}
      <main
        id="top"
        className={`relative z-10 pt-24 sm:pt-28 pb-28 transition-all duration-300 ${
          activePlaylist
            ? isPlaylistSliderOpen
              ? 'w-full pl-4 sm:pl-8 lg:pl-[21.5rem] pr-4 sm:pr-8'
              : 'w-full pl-11 sm:pl-14 pr-4 sm:pr-8'
            : `max-w-7xl mx-auto px-4 sm:px-8 ${
                isPlaylistSliderOpen ? 'lg:pl-[22rem]' : 'pl-11 sm:pl-12'
              }`
        }`}
      >
        {activePlaylist ? (
          /* ================= BIG BOX PLAYLIST PAGE ================= */
          <div className="w-full min-h-[calc(100vh-8.5rem)] rounded-3xl overflow-hidden border border-white/10 bg-[#081F18]/95 shadow-[0_24px_70px_rgba(0,0,0,0.6)] flex flex-col">
            {/* Top Colored Banner: Name, Description, Listeners & Surat Counter */}
            <div className="bg-gradient-to-b from-[#1B5644] to-[#123C30] px-6 sm:px-10 pt-8 sm:pt-10 pb-7 border-b border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-black/25 border border-white/10 text-[#EEECE4]">
                    {activePlaylist.visibility === 'private'
                      ? lang === 'ar'
                        ? 'قائمة خاصة'
                        : 'Private Playlist'
                      : lang === 'ar'
                        ? 'قائمة عامة'
                        : 'Public Playlist'}
                  </span>
                  {isPlaylistOwner && activePlaylist.inviteCode && (
                    <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F0CE63]">
                      {lang === 'ar' ? 'الرمز:' : 'Code:'} {activePlaylist.inviteCode}
                    </span>
                  )}
                </div>

                {!isPlaylistOwner && (
                  <button
                    type="button"
                    onClick={handleToggleSavePlaylist}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      user && activePlaylist.savedByUserIds.includes(user.id)
                        ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                        : 'bg-transparent text-[#EEECE4] border-white/25 hover:border-white'
                    }`}
                  >
                    {user && activePlaylist.savedByUserIds.includes(user.id)
                      ? lang === 'ar'
                        ? 'محفوظة'
                        : 'Saved'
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

              {/* Description Under Name */}
              {activePlaylist.description && (
                <p className="text-sm sm:text-base text-[#D7E6DF] mt-3 max-w-3xl leading-relaxed">
                  {activePlaylist.description}
                </p>
              )}

              {/* Listeners & Surat Counter Under Description */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#B4C8BF] mt-4">
                <span>
                  {activePlaylist.listenersCount}{' '}
                  {lang === 'ar'
                    ? 'مستمعين'
                    : activePlaylist.listenersCount === 1
                      ? 'listener'
                      : 'listeners'}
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
              {/* Play + Shuffle Buttons (Between Top Banner and Add/Manage Buttons when Surahs Exist) */}
              {activePlaylist.tracks.length > 0 && (
                <div className="flex items-center gap-4 mb-5">
                  {/* Play / Pause Playlist Button */}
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

                  {/* Shuffle Button Beside Play */}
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

              {/* Owner Action Buttons: Add Surat + Manage Playlist (Listeners See Add Only If Allowed) */}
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
                      {lang === 'ar' ? 'إدارة القائمة' : 'Manage Playlist'}
                    </button>
                  )}
                </div>
              )}

              {/* Full-Width Playlist Surah List */}
              {activePlaylist.tracks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16 border border-dashed border-white/10 rounded-2xl bg-[#0B261E]/50">
                  <p className="text-base font-bold text-white mb-1">
                    {lang === 'ar' ? 'لا توجد سور في هذه القائمة بعد' : 'No surats in this playlist yet'}
                  </p>
                  <p className="text-xs sm:text-sm text-[#8A9E96]">
                    {isPlaylistOwner
                      ? lang === 'ar'
                        ? 'اضغط على "إضافة سورة" لإضافة أول سورة إلى قائمتك.'
                        : 'Click "Add Surat" above to add your first Surah.'
                      : lang === 'ar'
                        ? 'لم يقم صاحب القائمة بإضافة سور بعد.'
                        : 'The owner has not added any Surahs yet.'}
                  </p>
                </div>
              ) : (
                <div className="w-full">
                  {/* List Column Headers */}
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
                      {lang === 'ar' ? 'المدة' : 'Duration'}
                    </div>
                  </div>

                  {/* Full-Width Track Rows */}
                  <div className="divide-y divide-white/5 mt-1">
                    {activePlaylist.tracks.map((trk, idx) => {
                      const surah = WEB_QURAN_SURAHS.find((s) => s.number === trk.surahNumber);
                      const reciter = POPULAR_RECITERS.find((r) => r.id === trk.reciterId);
                      if (!surah || !reciter) return null;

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
                              {lang === 'ar' ? surah.nameAr : `Surah ${surah.nameEn}`}
                            </div>
                          </div>

                          {/* Column 2: Reciter Name + Riwayah Beside It (Baseline Aligned) */}
                          <div className="col-span-4 min-w-0 truncate">
                            <span className="text-xs sm:text-sm font-medium text-[#cbd5d0]">
                              {lang === 'ar' ? reciter.nameAr : reciter.nameEn}
                            </span>
                            <span className="ms-2 text-[11px] font-bold text-[#2dd4bf]">
                              {trk.riwayah === 'warsh'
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
                            {trk.addedBy}
                          </div>

                          {/* Column 4: Duration */}
                          <div className="col-span-2 text-xs sm:text-sm font-mono text-[#9cb2a9] text-end">
                            {trk.durationFormatted}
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
              {lang === 'ar' ? 'السور الأكثر استماعاً' : 'Most listened Surahs'}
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

        {/* ================= 3. ACTIVE MAJLIS ROOMS ================= */}
        <section id="active-rooms" className="pt-2">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {t.activeRoomsTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {INITIAL_MAJLIS_ROOMS.map((room) => (
              <div
                key={room.id}
                className="bg-[#133A30]/85 border border-white/10 hover:border-[#D4AF37]/50 rounded-2xl p-6 flex flex-col justify-between transition shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="inline-flex items-center gap-2 text-xs text-[#2dd4bf] font-bold">
                      <span className="w-2 h-2 rounded-full bg-[#2dd4bf] animate-pulse" />
                      {room.listenersCount} {t.listenersLabel}
                    </span>
                    {room.isBeaconNearby && (
                      <span className="text-xs bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#F0CE63] px-2.5 py-0.5 rounded-full font-semibold">
                        {lang === 'ar' ? 'مسجد قريب' : 'Masjid Nearby'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-white mb-1.5">{room.name}</h3>
                  <p className="text-xs text-[#9cb2a9] leading-relaxed mb-6">{room.subtitle}</p>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-white/10">
                  <span className="text-xs text-[#9cb2a9] font-medium">{room.hostName}</span>
                  <button
                    type="button"
                    className="text-xs font-bold text-[#F0CE63] hover:underline cursor-pointer"
                    onClick={() => onNavigateAuth('login')}
                  >
                    {t.joinRoomBtn}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
          </>
        )}
      </main>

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
                  onClick={() =>
                    handlePlaySurah(
                      playingTrack.reciter,
                      playingTrack.surah,
                      playingTrack.riwayah
                    )
                  }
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
                        ? `${playingTrack.surah.nameAr} — ${playingTrack.reciter.nameAr}`
                        : `Surah ${playingTrack.surah.nameEn} — ${playingTrack.reciter.nameEn}`}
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
              {lang === 'ar' ? 'يجب تسجيل الدخول أولاً' : 'You need to be signed in'}
            </h3>
            <p className="text-xs sm:text-sm text-[#9cb2a9] mb-5">
              {lang === 'ar'
                ? 'أنشئ حساباً لحفظ وإنشاء قوائم التشغيل الخاصة بك.'
                : 'Sign up to create and save your personal Quran playlists.'}
            </p>

            <button
              type="button"
              onClick={() => {
                setShowSignInRequiredNotice(false);
                onNavigateAuth('signup');
              }}
              className="w-full py-2.5 px-6 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {lang === 'ar' ? 'إنشاء حساب' : 'Sign Up'}
            </button>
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
                maxLength={60}
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: ورد المساء' : 'e.g. Evening Wird'}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white placeholder-[#9cb2a9]/60 focus:outline-none focus:border-[#EEECE4]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'الوصف (اختياري)' : 'Description (optional)'}
              </label>
              <input
                type="text"
                maxLength={140}
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder={
                  lang === 'ar' ? 'سور مختارة للتدبر...' : 'Selected Surahs for reflection...'
                }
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

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {lang === 'ar' ? 'إنشاء' : 'Create'}
            </button>
          </form>
        </div>
      )}

      {/* ================= ADD SURAT MODAL ================= */}
      {isAddSuratModalOpen && activePlaylist && canUserAddSurat && (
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
                {lang === 'ar' ? 'إضافة سورة إلى القائمة' : 'Add Surat to Playlist'}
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
                {lang === 'ar' ? 'السورة' : 'Select Surat'}
              </label>
              <select
                value={addSurahNumber}
                onChange={(e) => setAddSurahNumber(Number(e.target.value))}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#EEECE4]"
              >
                {WEB_QURAN_SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {lang === 'ar' ? s.nameAr : `${s.nameEn} (${formatSurahDuration(s)})`}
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
                onChange={(e) => setAddReciterId(e.target.value)}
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
                  onClick={() => setAddRiwayah('hafs')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    addRiwayah === 'hafs'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'حفص' : 'Hafs'}
                </button>
                <button
                  type="button"
                  onClick={() => setAddRiwayah('warsh')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    addRiwayah === 'warsh'
                      ? 'bg-[#EEECE4] text-[#061713] border-[#EEECE4]'
                      : 'bg-[#081F18] text-[#9cb2a9] border-white/10 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? 'ورش' : 'Warsh'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {lang === 'ar' ? 'إضافة السورة' : 'Add Surat'}
            </button>
          </form>
        </div>
      )}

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
            className="w-full max-w-md rounded-2xl bg-[#133A30] border border-white/15 shadow-2xl p-6 space-y-4"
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
                maxLength={60}
                value={editPlaylistName}
                onChange={(e) => setEditPlaylistName(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white focus:outline-none focus:border-[#EEECE4]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar' ? 'الوصف' : 'Description'}
              </label>
              <input
                type="text"
                maxLength={140}
                value={editPlaylistDesc}
                onChange={(e) => setEditPlaylistDesc(e.target.value)}
                placeholder={lang === 'ar' ? 'أضف وصفاً للقائمة...' : 'Add a description...'}
                className="w-full h-10 rounded-xl bg-[#081F18] border border-white/15 px-3.5 text-sm text-white placeholder-[#9cb2a9]/60 focus:outline-none focus:border-[#EEECE4]"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-[#EEECE4] mb-1.5">
                {lang === 'ar'
                  ? 'السماح للمستمعين بإضافة سور'
                  : 'Allow listeners to add surat'}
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
                  {lang === 'ar' ? 'لا (الافتراضي)' : 'No (Default)'}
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
                  {lang === 'ar' ? 'نعم' : 'Yes'}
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

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer"
            >
              {lang === 'ar' ? 'حفظ التغييرات' : 'Save Changes'}
            </button>
          </form>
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
            onClick={() =>
              handlePlaySurah(
                playingTrack.reciter,
                playingTrack.surah,
                playingTrack.riwayah
              )
            }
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
                  ? `${playingTrack.surah.nameAr} — ${playingTrack.reciter.nameAr}`
                  : `Surah ${playingTrack.surah.nameEn} — ${playingTrack.reciter.nameEn}`}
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
