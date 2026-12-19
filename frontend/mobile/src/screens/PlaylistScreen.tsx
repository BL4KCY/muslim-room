import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Modal,
  Animated,
  PanResponder,
  ActivityIndicator,
  RefreshControl,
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
  FolderIcon,
  QuranBookIcon,
  StarFavoriteIcon,
  HeadphonesIcon,
  SearchIcon,
  CloseIcon,
  PlusIcon,
  PlayIcon,
  PauseIcon,
  ShuffleIcon,
  SkipNextIcon,
  SkipPrevIcon,
  CheckSmallIcon,
  TrashIcon,
  LockIcon,
  GlobeIcon,
  EditPencilIcon,
  CommunityIcon,
  BookmarkRibbonIcon,
  DragHandleIcon,
  DownloadIcon,
  DownloadedCheckIcon,
} from '../components/HomeIcons';
import {
  ALL_QURAN_SURAHS,
  FAMOUS_RECITERS,
  MobileRiwayah,
  buildMobileSurahAudioUrl,
  detectMobileTrackRiwayah,
  findReciterByMp3Id,
  findSurahByNumber,
  reciterSupportsRiwayah,
  resolveMobileReciterMoshaf,
} from '../data/quranCatalog';
import {
  ApiInviteOut,
  ApiPlaylistDetail,
  ApiTrackOut,
  FREE_OFFLINE_SURAH_LIMIT,
  MobileApiError,
  MobileOfflineDownload,
  OfflineDownloadLimitError,
  PlaylistEditLicense,
  PlaylistRealtimeClient,
  PlaylistVisibility,
  addPlaylistTrackMobile,
  buildMobileOfflineDownloadKey,
  createPlaylistMobile,
  deletePlaylistMobile,
  downloadMobileSurahOffline,
  getPlaylistMobile,
  isMobileUserPremium,
  joinPlaylistMobile,
  leavePlaylistMobile,
  listPlaylistDetailsMobile,
  listPlaylistInvitesMobile,
  movePlaylistTrackMobile,
  recordMobileRecentRecitation,
  removePlaylistInviteMobile,
  removePlaylistTrackMobile,
  setPlaylistInviteMobile,
  updatePlaylistMobile,
} from '../services/api';

type FilterTab = 'all' | 'saved' | 'mine' | 'public' | 'private';

function formatClockSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTrackDisplayNames(track: ApiTrackOut, lang: MobileLanguage): {
  surahLabel: string;
  qariLabel: string;
  riwayahLabel: string;
  riwayah: MobileRiwayah;
} {
  const surah = findSurahByNumber(track.surah_number);
  const reciter = findReciterByMp3Id(track.reciter_id);
  const riwayah = detectMobileTrackRiwayah(track.reciter_id, track.moshaf_id);

  const surahLabel = surah
    ? lang === 'ar'
      ? `سورة ${surah.nameAr}`
      : `${surah.number}. Surah ${surah.nameEn}`
    : `${track.surah_number}. ${track.title}`;

  const qariLabel = reciter
    ? lang === 'ar'
      ? reciter.nameAr
      : reciter.nameEn
    : track.reciter_name;

  const riwayahLabel =
    riwayah === 'warsh'
      ? lang === 'ar'
        ? 'ورش'
        : 'Warsh'
      : lang === 'ar'
        ? 'حفص'
        : 'Hafs';

  return { surahLabel, qariLabel, riwayahLabel, riwayah };
}

interface DraggableTrackRowProps {
  track: ApiTrackOut;
  index: number;
  totalTracks: number;
  canEdit: boolean;
  canReorder: boolean;
  isRtl: boolean;
  lang: MobileLanguage;
  isPlaying: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  draggingIndex: number | null;
  hoverIndex: number | null;
  rowStepHeight: number;
  onRowMeasured: (heightWithGap: number) => void;
  onDragStart: (index: number) => void;
  onDragHover: (targetIndex: number) => void;
  onDragRelease: (fromIndex: number, toIndex: number) => void;
  onPlayPress: () => void;
  onDownloadPress: () => void;
  onDeletePress: () => void;
}

const DraggableTrackRow: React.FC<DraggableTrackRowProps> = ({
  track,
  index,
  totalTracks,
  canEdit,
  canReorder,
  isRtl,
  lang,
  isPlaying,
  isDownloaded,
  isDownloading,
  draggingIndex,
  hoverIndex,
  rowStepHeight,
  onRowMeasured,
  onDragStart,
  onDragHover,
  onDragRelease,
  onPlayPress,
  onDownloadPress,
  onDeletePress,
}) => {
  const dragY = useRef(new Animated.Value(0)).current;
  const latestRef = useRef({
    index,
    totalTracks,
    canReorder,
    rowStepHeight,
    onDragStart,
    onDragHover,
    onDragRelease,
  });
  latestRef.current = {
    index,
    totalTracks,
    canReorder,
    rowStepHeight,
    onDragStart,
    onDragHover,
    onDragRelease,
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => latestRef.current.canReorder,
      onMoveShouldSetPanResponder: () => latestRef.current.canReorder,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        dragY.setValue(0);
        latestRef.current.onDragStart(latestRef.current.index);
      },
      onPanResponderMove: (_, gestureState) => {
        const { index: curIdx, totalTracks: count, rowStepHeight: step } =
          latestRef.current;
        const minDy = -curIdx * step;
        const maxDy = (count - 1 - curIdx) * step;
        const clampedDy = Math.max(minDy - 12, Math.min(maxDy + 12, gestureState.dy));
        dragY.setValue(clampedDy);
        const slot = Math.round(curIdx + clampedDy / step);
        const target = Math.max(0, Math.min(count - 1, slot));
        latestRef.current.onDragHover(target);
      },
      onPanResponderRelease: (_, gestureState) => {
        const { index: curIdx, totalTracks: count, rowStepHeight: step } =
          latestRef.current;
        const minDy = -curIdx * step;
        const maxDy = (count - 1 - curIdx) * step;
        const clampedDy = Math.max(minDy, Math.min(maxDy, gestureState.dy));
        const slot = Math.round(curIdx + clampedDy / step);
        const target = Math.max(0, Math.min(count - 1, slot));
        dragY.setValue(0);
        latestRef.current.onDragRelease(curIdx, target);
      },
      onPanResponderTerminate: (_, gestureState) => {
        const { index: curIdx, totalTracks: count, rowStepHeight: step } =
          latestRef.current;
        const minDy = -curIdx * step;
        const maxDy = (count - 1 - curIdx) * step;
        const clampedDy = Math.max(minDy, Math.min(maxDy, gestureState.dy));
        const slot = Math.round(curIdx + clampedDy / step);
        const target = Math.max(0, Math.min(count - 1, slot));
        dragY.setValue(0);
        latestRef.current.onDragRelease(curIdx, target);
      },
    })
  ).current;

  const isBeingDragged = draggingIndex === index;
  let neighborOffset = 0;
  if (
    draggingIndex !== null &&
    hoverIndex !== null &&
    draggingIndex !== index
  ) {
    if (draggingIndex < index && index <= hoverIndex) {
      neighborOffset = -rowStepHeight;
    } else if (hoverIndex <= index && index < draggingIndex) {
      neighborOffset = rowStepHeight;
    }
  }

  const names = getTrackDisplayNames(track, lang);

  return (
    <Animated.View
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (h > 30) {
          onRowMeasured(h + 8);
        }
      }}
      style={[
        styles.trackItemRow,
        isRtl && styles.rtlRow,
        isPlaying && styles.trackItemRowPlaying,
        isBeingDragged && styles.trackItemRowDragging,
        isBeingDragged
          ? { transform: [{ translateY: dragY }, { scale: 1.02 }] }
          : neighborOffset !== 0
            ? { transform: [{ translateY: neighborOffset }] }
            : undefined,
      ]}
    >
      {canReorder && (
        <View
          style={styles.dragHandleTouchZone}
          {...panResponder.panHandlers}
        >
          <DragHandleIcon
            size={18}
            color={isBeingDragged ? '#F0CE63' : '#D4AF37'}
          />
        </View>
      )}

      <View
        style={[
          styles.trackIndexBadge,
          isPlaying && styles.trackIndexBadgePlaying,
        ]}
      >
        <Text
          style={[
            styles.trackIndexText,
            isPlaying && styles.trackIndexTextPlaying,
          ]}
        >
          #{index + 1}
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.trackDetailsCol,
          isRtl ? styles.alignRtl : styles.alignLtr,
        ]}
        onPress={onPlayPress}
        disabled={draggingIndex !== null}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.trackSurahTitle,
            {
              fontFamily: lang === 'ar' ? FONTS.amiri : FONTS.tajawal,
            },
            isPlaying && styles.trackSurahTitlePlaying,
          ]}
          numberOfLines={1}
        >
          {names.surahLabel}
        </Text>

        <View style={[styles.trackSubMetaRow, isRtl && styles.rtlRow]}>
          <Text style={styles.trackQariName} numberOfLines={1}>
            {names.qariLabel}
            {track.added_by_username
              ? lang === 'ar'
                ? ` • @${track.added_by_username}`
                : ` • @${track.added_by_username}`
              : ''}
          </Text>
          <View
            style={[
              styles.trackRiwayahPill,
              names.riwayah === 'warsh' && styles.trackRiwayahPillWarsh,
            ]}
          >
            <Text
              style={[
                styles.trackRiwayahPillText,
                names.riwayah === 'warsh' && styles.trackRiwayahPillTextWarsh,
              ]}
            >
              {names.riwayahLabel}
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      <View style={[styles.trackActionsRow, isRtl && styles.rtlRow]}>
        <TouchableOpacity
          style={[
            styles.trackDownloadBtn,
            isDownloaded && styles.trackDownloadBtnSaved,
          ]}
          onPress={onDownloadPress}
          disabled={draggingIndex !== null || isDownloading}
          activeOpacity={0.8}
        >
          {isDownloading ? (
            <ActivityIndicator size="small" color="#D4AF37" />
          ) : isDownloaded ? (
            <DownloadedCheckIcon size={14} color="#2DD4BF" />
          ) : (
            <DownloadIcon size={14} color="#D4AF37" />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.trackPlayBtn,
            isPlaying && styles.trackPlayBtnPlaying,
          ]}
          onPress={onPlayPress}
          disabled={draggingIndex !== null}
          activeOpacity={0.8}
        >
          {isPlaying ? (
            <PauseIcon size={12} color="#0A221C" />
          ) : (
            <PlayIcon size={12} color="#D4AF37" />
          )}
        </TouchableOpacity>

        {canEdit && (
          <TouchableOpacity
            style={styles.trackDeleteBtn}
            onPress={onDeletePress}
            disabled={draggingIndex !== null}
            activeOpacity={0.7}
          >
            <TrashIcon size={15} color="#E06D6D" />
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
};

interface SwipeablePlaylistItemProps {
  playlist: ApiPlaylistDetail;
  isRtl: boolean;
  lang: MobileLanguage;
  isPlayingThis: boolean;
  isOwner: boolean;
  onPress: () => void;
  onQuickPlay: () => void;
  onToggleSave: () => void;
  onDeleteRequest: (playlist: ApiPlaylistDetail) => void;
  onEditRequest: (playlist: ApiPlaylistDetail) => void;
}

const SwipeablePlaylistItem: React.FC<SwipeablePlaylistItemProps> = ({
  playlist,
  isRtl,
  lang,
  isPlayingThis,
  isOwner,
  onPress,
  onQuickPlay,
  onToggleSave,
  onDeleteRequest,
  onEditRequest,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpen = useRef<'none' | 'delete' | 'edit'>('none');

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 12 &&
        Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
      onPanResponderGrant: () => {
        translateX.stopAnimation();
      },
      onPanResponderMove: (_, gestureState) => {
        let dx = gestureState.dx;
        if (dx > 110) dx = 110 + (dx - 110) * 0.2;
        if (dx < -110) dx = -110 + (dx + 110) * 0.2;
        translateX.setValue(dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx > 50 || gestureState.vx > 0.4) {
          isOpen.current = 'delete';
          Animated.spring(translateX, {
            toValue: 90,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        } else if (gestureState.dx < -50 || gestureState.vx < -0.4) {
          isOpen.current = 'edit';
          Animated.spring(translateX, {
            toValue: -90,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        } else {
          isOpen.current = 'none';
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
    })
  ).current;

  const handleClose = () => {
    isOpen.current = 'none';
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  };

  const handleCardPress = () => {
    if (isOpen.current !== 'none') {
      handleClose();
      return;
    }
    onPress();
  };

  const deleteOpacity = translateX.interpolate({
    inputRange: [0, 18, 55],
    outputRange: [0, 0.35, 1],
    extrapolate: 'clamp',
  });

  const editOpacity = translateX.interpolate({
    inputRange: [-55, -18, 0],
    outputRange: [1, 0.35, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeableContainer}>
      {/* Underlying Delete Action (Left) */}
      <Animated.View
        style={[
          styles.swipeActionDeleteFull,
          { opacity: deleteOpacity },
          !isOwner && { backgroundColor: '#1E293B' },
        ]}
      >
        <TouchableOpacity
          style={styles.swipeActionContentLeft}
          onPress={() => {
            handleClose();
            onDeleteRequest(playlist);
          }}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.swipeIconCircle,
              !isOwner && { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
            ]}
          >
            {isOwner ? (
              <TrashIcon size={20} color="#FFFFFF" />
            ) : (
              <LockIcon size={18} color="#94A3B8" />
            )}
          </View>
          <Text
            style={[
              styles.swipeActionDeleteText,
              !isOwner && { color: '#94A3B8', fontSize: 10.5 },
            ]}
          >
            {isOwner
              ? lang === 'ar'
                ? 'حذف'
                : 'Delete'
              : lang === 'ar'
                ? 'المشرف فقط'
                : 'Owner Only'}
          </Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Underlying Edit Action (Right) */}
      <Animated.View
        style={[styles.swipeActionEditFull, { opacity: editOpacity }]}
      >
        <TouchableOpacity
          style={styles.swipeActionContentRight}
          onPress={() => {
            handleClose();
            onEditRequest(playlist);
          }}
          activeOpacity={0.75}
        >
          <View style={styles.swipeEditIconCircle}>
            <EditPencilIcon size={18} color="#FFFFFF" />
          </View>
          <Text style={styles.swipeActionEditText}>
            {lang === 'ar' ? 'تعديل' : 'Edit'}
          </Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Foreground Card */}
      <Animated.View
        style={[
          styles.swipeableCardFront,
          { transform: [{ translateX }] },
        ]}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={[
            styles.playlistCard,
            isRtl && styles.rtlRow,
            isPlayingThis && styles.playlistCardPlaying,
          ]}
          onPress={handleCardPress}
          activeOpacity={0.92}
        >
          <View
            style={[
              styles.playlistIconCircle,
              playlist.visibility === 'private' && styles.masterpieceIconCircle,
            ]}
          >
            {playlist.visibility === 'private' ? (
              <LockIcon size={20} color="#D4AF37" />
            ) : (
              <FolderIcon size={22} color="#D4AF37" />
            )}
          </View>

          <View
            style={[
              styles.playlistDetailsCol,
              isRtl ? styles.alignRtl : styles.alignLtr,
            ]}
          >
            <View style={[styles.playlistBadgeRow, isRtl && styles.rtlRow]}>
              {isOwner ? (
                <View style={styles.playlistBadgePill}>
                  <Text style={styles.playlistBadgeText}>
                    {lang === 'ar' ? 'مشرف القائمة' : 'Owner'}
                  </Text>
                </View>
              ) : playlist.is_member ? (
                <View style={styles.savedBadgePill}>
                  <Text style={styles.savedBadgeText}>
                    {lang === 'ar' ? 'محفوظة' : 'Saved'}
                  </Text>
                </View>
              ) : null}

              {playlist.visibility === 'private' ? (
                <View style={styles.cardLockPill}>
                  <LockIcon size={11} color="#D4AF37" />
                  <Text style={styles.cardLockText}>
                    {lang === 'ar' ? 'خاصة' : 'Private'}
                  </Text>
                </View>
              ) : (
                <View style={styles.cardPublicPill}>
                  <GlobeIcon size={11} color="#2DD4BF" />
                  <Text style={styles.cardPublicText}>
                    {lang === 'ar' ? 'عامة' : 'Public'}
                  </Text>
                </View>
              )}

              {playlist.edit_license === 'everyone' && (
                <View style={styles.cardCollabPill}>
                  <Text style={styles.cardCollabText}>
                    {lang === 'ar' ? 'تعاوني' : 'Collab'}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={[
                styles.playlistCardTitle,
                { fontFamily: FONTS.tajawal },
              ]}
              numberOfLines={1}
            >
              {playlist.name}
            </Text>

            <Text style={styles.playlistMetaSmall}>
              {playlist.tracks.length}{' '}
              {lang === 'ar' ? 'سور' : playlist.tracks.length === 1 ? 'Surah' : 'Surahs'} •{' '}
              {playlist.member_count}{' '}
              {lang === 'ar'
                ? playlist.member_count === 1
                  ? 'عضو'
                  : 'أعضاء'
                : playlist.member_count === 1
                  ? 'member'
                  : 'members'}
            </Text>
          </View>

          {!isOwner && (
            <TouchableOpacity
              style={[
                styles.cardSaveMiniBtn,
                playlist.is_member && styles.cardSaveMiniBtnActive,
              ]}
              onPress={(e) => {
                e.stopPropagation();
                onToggleSave();
              }}
              activeOpacity={0.8}
            >
              <BookmarkRibbonIcon
                size={15}
                color={playlist.is_member ? '#0A221C' : '#D4AF37'}
              />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[
              styles.playlistPlayMiniBtn,
              isPlayingThis && styles.playlistPlayMiniBtnActive,
            ]}
            onPress={(e) => {
              e.stopPropagation();
              onQuickPlay();
            }}
            activeOpacity={0.8}
          >
            {isPlayingThis ? (
              <PauseIcon size={14} color="#0A221C" />
            ) : (
              <PlayIcon size={14} color="#D4AF37" />
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

interface PlaylistScreenProps {
  lang: MobileLanguage;
  onToggleLang: () => void;
  user: MobileUser;
  onBackToHome: () => void;
  initialSelectedPlaylistId?: string;
  isPremiumUser?: boolean;
  offlineDownloads?: MobileOfflineDownload[];
  backendDownloadCount?: number;
  onDownloadsChanged?: (items: MobileOfflineDownload[]) => void;
  onRequestPremiumActivation?: () => void;
}

export const PlaylistScreen: React.FC<PlaylistScreenProps> = ({
  lang,
  user,
  initialSelectedPlaylistId,
  isPremiumUser = false,
  offlineDownloads = [],
  backendDownloadCount = 0,
  onDownloadsChanged,
  onRequestPremiumActivation,
}) => {
  const isRtl = lang === 'ar';
  const currentUserId = Number(user.id);

  // Playlists list & loading state (hydrated via GET /playlists/{id})
  const [playlistsList, setPlaylistsList] = useState<ApiPlaylistDetail[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterTab>('all');
  const [downloadingTrackKey, setDownloadingTrackKey] = useState<string | null>(
    null
  );

  const resolvePlaylistTrackDownloadKey = useCallback((track: ApiTrackOut): string => {
    const reciter = findReciterByMp3Id(track.reciter_id);
    const riwayah = detectMobileTrackRiwayah(track.reciter_id, track.moshaf_id);
    const catalogId = reciter ? reciter.id : `rec${track.reciter_id}`;
    return buildMobileOfflineDownloadKey(catalogId, riwayah, track.surah_number);
  }, []);

  // Active opened playlist detail sheet
  const [activePlaylist, setActivePlaylist] = useState<ApiPlaylistDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);

  // Owner Invites Management state (inside Playlist Details modal)
  const [isInvitesExpanded, setIsInvitesExpanded] = useState<boolean>(false);
  const [invitesList, setInvitesList] = useState<ApiInviteOut[]>([]);
  const [inviteUsername, setInviteUsername] = useState<string>('');
  const [inviteCanEdit, setInviteCanEdit] = useState<boolean>(false);
  const [isSubmittingInvite, setIsSubmittingInvite] = useState<boolean>(false);

  // Add Track Modal state (Full Surahs 1..114 + Riwayah + verified Qaris)
  const [isAddTrackModalOpen, setIsAddTrackModalOpen] = useState(false);
  const [addSurahNumber, setAddSurahNumber] = useState<number>(18);
  const [addRiwayah, setAddRiwayah] = useState<MobileRiwayah>('hafs');
  const [addReciterId, setAddReciterId] = useState<string>(FAMOUS_RECITERS[0].id);
  const [addModalTab, setAddModalTab] = useState<'surah' | 'reciter'>('surah');
  const [addSurahSearch, setAddSurahSearch] = useState('');
  const [addReciterSearch, setAddReciterSearch] = useState('');
  const [isAddingTrack, setIsAddingTrack] = useState(false);

  // Sliding Drag-to-Reorder state for playlist tracks
  const [draggingTrackIndex, setDraggingTrackIndex] = useState<number | null>(
    null
  );
  const [hoverTrackIndex, setHoverTrackIndex] = useState<number | null>(null);
  const [measuredRowStep, setMeasuredRowStep] = useState<number>(66);

  // Create Playlist Modal state (Name, Visibility, Edit License — no description)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newVisibility, setNewVisibility] = useState<PlaylistVisibility>('public');
  const [newEditLicense, setNewEditLicense] = useState<PlaylistEditLicense>('invited');
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);

  // Edit Playlist Modal state (Owner only)
  const [editingPlaylist, setEditingPlaylist] = useState<ApiPlaylistDetail | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editVisibility, setEditVisibility] = useState<PlaylistVisibility>('public');
  const [editLicense, setEditLicense] = useState<PlaylistEditLicense>('invited');
  const [isSavingEdits, setIsSavingEdits] = useState(false);

  // Delete Playlist Confirmation state
  const [deletingPlaylist, setDeletingPlaylist] = useState<ApiPlaylistDetail | null>(null);
  const [isDeletingPlaylist, setIsDeletingPlaylist] = useState(false);

  // Real Streaming Audio Player state (expo-audio)
  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);
  const [playingTrack, setPlayingTrack] = useState<ApiTrackOut | null>(null);
  const [playingPlaylistId, setPlayingPlaylistId] = useState<number | null>(null);
  const [playingQueue, setPlayingQueue] = useState<ApiTrackOut[]>([]);
  const [isShuffleOn, setIsShuffleOn] = useState(false);
  const handledFinishKeyRef = useRef<string | null>(null);

  // Toast alert
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2800);
  }, []);

  // Configure iOS/Android audio mode once on mount
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Ignore if running in an environment where audio session isn't supported
    });

    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const stopAudioPlayback = useCallback(() => {
    try {
      player.pause();
    } catch {
      // Ignore pause error on unloaded player
    }
    setPlayingTrack(null);
    setPlayingPlaylistId(null);
    setPlayingQueue([]);
  }, [player]);

  const startTrackPlayback = useCallback(
    (track: ApiTrackOut, playlistId: number, queue: ApiTrackOut[]) => {
      handledFinishKeyRef.current = null;
      setPlayingTrack(track);
      setPlayingPlaylistId(playlistId);
      setPlayingQueue(queue);
      try {
        player.replace({ uri: track.audio_url, name: track.title });
        player.play();
        void recordMobileRecentRecitation(user.id, {
          surahNumber: track.surah_number,
          reciterId: track.reciter_id,
          moshafId: track.moshaf_id,
          title: track.title,
          reciterName: track.reciter_name,
          audioUrl: track.audio_url,
          playlistId,
        });
      } catch {
        showToast(
          lang === 'ar'
            ? 'تعذر تشغيل الملف الصوتي حالياً'
            : 'Unable to stream audio track right now.'
        );
      }
    },
    [lang, player, showToast, user.id]
  );

  // Load visible playlists + full details (/playlists/{id}) from backend
  const loadPlaylists = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingList(true);
      setListError(null);
      try {
        const items = await listPlaylistDetailsMobile();
        setPlaylistsList(items);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : lang === 'ar'
              ? 'تعذر تحميل قوائم الاستماع.'
              : 'Unable to load playlists.';
        setListError(msg);
      } finally {
        setIsLoadingList(false);
        setIsRefreshing(false);
      }
    },
    [lang]
  );

  // Load owner's invite list for a playlist
  const loadInvitesForOwner = useCallback(async (playlistId: number) => {
    try {
      const list = await listPlaylistInvitesMobile(playlistId);
      setInvitesList(list);
    } catch {
      setInvitesList([]);
    }
  }, []);

  // Apply fresh PlaylistDetail from API to active modal + summary list + active audio queue
  const applyPlaylistDetail = useCallback(
    (detail: ApiPlaylistDetail) => {
      setActivePlaylist((prev) =>
        prev && prev.id === detail.id ? detail : prev
      );
      setPlaylistsList((prev) => {
        const exists = prev.some((item) => item.id === detail.id);
        if (!exists) return [detail, ...prev];
        return prev.map((item) => (item.id === detail.id ? detail : item));
      });
      setPlayingQueue((prevQueue) =>
        playingPlaylistId === detail.id ? detail.tracks : prevQueue
      );
      if (playingPlaylistId === detail.id && playingTrack) {
        const stillThere = detail.tracks.find((t) => t.id === playingTrack.id);
        if (!stillThere) {
          stopAudioPlayback();
        }
      }
    },
    [playingPlaylistId, playingTrack, stopAudioPlayback]
  );

  const openPlaylistById = useCallback(
    async (playlistId: number, autoPlayFirst = false) => {
      setIsLoadingDetail(true);
      try {
        const detail = await getPlaylistMobile(playlistId);
        if (!autoPlayFirst) {
          setActivePlaylist(detail);
          setIsInvitesExpanded(false);
          if (detail.is_owner) {
            loadInvitesForOwner(detail.id);
          } else {
            setInvitesList([]);
          }
        }
        setPlaylistsList((prev) =>
          prev.map((item) => (item.id === detail.id ? detail : item))
        );
        if (autoPlayFirst) {
          if (detail.tracks.length === 0) {
            showToast(
              lang === 'ar'
                ? 'هذه القائمة لا تحتوي على سور بعد'
                : 'This playlist has no Surahs yet.'
            );
            setActivePlaylist(detail);
            if (detail.is_owner) loadInvitesForOwner(detail.id);
          } else {
            const track = isShuffleOn
              ? detail.tracks[Math.floor(Math.random() * detail.tracks.length)]
              : detail.tracks[0];
            startTrackPlayback(track, detail.id, detail.tracks);
          }
        }
      } catch (err) {
        if (err instanceof MobileApiError && err.status === 404) {
          showToast(
            lang === 'ar'
              ? 'لم تعد هذه القائمة متاحة'
              : 'This playlist is no longer available.'
          );
          loadPlaylists(true);
        } else {
          showToast(
            err instanceof Error
              ? err.message
              : lang === 'ar'
                ? 'تعذر فتح القائمة'
                : 'Could not open playlist.'
          );
        }
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [isShuffleOn, lang, loadInvitesForOwner, loadPlaylists, showToast, startTrackPlayback]
  );

  // Initial load + optional initialSelectedPlaylistId from HomeScreen
  const openedInitialRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    loadPlaylists();
  }, [loadPlaylists]);

  useEffect(() => {
    if (
      initialSelectedPlaylistId &&
      openedInitialRef.current !== initialSelectedPlaylistId &&
      /^\d+$/.test(initialSelectedPlaylistId)
    ) {
      openedInitialRef.current = initialSelectedPlaylistId;
      openPlaylistById(Number(initialSelectedPlaylistId));
    }
  }, [initialSelectedPlaylistId, openPlaylistById]);

  // Keep refs of current state for WebSocket event handlers
  const activePlaylistRef = useRef<ApiPlaylistDetail | null>(null);
  activePlaylistRef.current = activePlaylist;
  const playingPlaylistIdRef = useRef<number | null>(null);
  playingPlaylistIdRef.current = playingPlaylistId;

  const reloadActiveById = useCallback(
    async (playlistId: number) => {
      try {
        const detail = await getPlaylistMobile(playlistId);
        applyPlaylistDetail(detail);
        if (detail.is_owner) {
          loadInvitesForOwner(detail.id);
        }
      } catch (err) {
        if (err instanceof MobileApiError && err.status === 404) {
          if (activePlaylistRef.current?.id === playlistId) {
            setActivePlaylist(null);
          }
          if (playingPlaylistIdRef.current === playlistId) {
            stopAudioPlayback();
          }
          loadPlaylists(true);
        }
      }
    },
    [applyPlaylistDetail, loadInvitesForOwner, loadPlaylists, stopAudioPlayback]
  );

  // Connect WebSocket /ws/rooms client on mount
  const realtimeRef = useRef<PlaylistRealtimeClient | null>(null);

  useEffect(() => {
    const client = new PlaylistRealtimeClient({
      onPlaylistUpdated: ({ playlistId, action }) => {
        loadPlaylists(true);
        if (action === 'deleted') {
          if (activePlaylistRef.current?.id === playlistId) {
            setActivePlaylist(null);
            showToast(
              lang === 'ar'
                ? 'تم حذف هذه القائمة من قِبل المشرف'
                : 'This playlist was deleted by its owner.'
            );
          }
          if (playingPlaylistIdRef.current === playlistId) {
            stopAudioPlayback();
          }
          return;
        }
        if (
          activePlaylistRef.current?.id === playlistId ||
          playingPlaylistIdRef.current === playlistId
        ) {
          reloadActiveById(playlistId);
        }
      },
      onAccessRevoked: (playlistId) => {
        if (activePlaylistRef.current?.id === playlistId) {
          setActivePlaylist(null);
          showToast(
            lang === 'ar'
              ? 'تم إيقاف صلاحية وصولك إلى هذه القائمة'
              : 'Your access to this playlist was removed.'
          );
        }
        if (playingPlaylistIdRef.current === playlistId) {
          stopAudioPlayback();
        }
        loadPlaylists(true);
      },
      onReconnected: () => {
        loadPlaylists(true);
        if (activePlaylistRef.current) {
          reloadActiveById(activePlaylistRef.current.id);
        }
      },
    });

    client.connect();
    realtimeRef.current = client;
    return () => {
      client.dispose();
      realtimeRef.current = null;
    };
  }, [lang, loadPlaylists, reloadActiveById, showToast, stopAudioPlayback]);

  // Subscribe/unsubscribe WebSocket room when activePlaylist changes
  useEffect(() => {
    realtimeRef.current?.watchPlaylist(activePlaylist ? activePlaylist.id : null);
  }, [activePlaylist]);

  // Audio player navigation & auto-advance on finish
  const handleSkipNext = useCallback(() => {
    if (!playingTrack || playingQueue.length === 0 || playingPlaylistId === null) {
      return;
    }
    if (isShuffleOn && playingQueue.length > 1) {
      const others = playingQueue.filter((t) => t.id !== playingTrack.id);
      const randomNext = others[Math.floor(Math.random() * others.length)];
      startTrackPlayback(randomNext, playingPlaylistId, playingQueue);
      return;
    }
    const idx = playingQueue.findIndex((t) => t.id === playingTrack.id);
    const nextTrack =
      idx >= 0 && idx < playingQueue.length - 1
        ? playingQueue[idx + 1]
        : playingQueue[0];
    startTrackPlayback(nextTrack, playingPlaylistId, playingQueue);
  }, [isShuffleOn, playingPlaylistId, playingQueue, playingTrack, startTrackPlayback]);

  const handleSkipPrev = useCallback(() => {
    if (!playingTrack || playingQueue.length === 0 || playingPlaylistId === null) {
      return;
    }
    const idx = playingQueue.findIndex((t) => t.id === playingTrack.id);
    const prevTrack =
      idx > 0 ? playingQueue[idx - 1] : playingQueue[playingQueue.length - 1];
    startTrackPlayback(prevTrack, playingPlaylistId, playingQueue);
  }, [playingPlaylistId, playingQueue, playingTrack, startTrackPlayback]);

  useEffect(() => {
    if (!playerStatus.didJustFinish || !playingTrack) return;
    const finishKey = `${playingTrack.id}-${Math.round(playerStatus.duration)}`;
    if (handledFinishKeyRef.current === finishKey) return;
    handledFinishKeyRef.current = finishKey;
    handleSkipNext();
  }, [handleSkipNext, playerStatus.didJustFinish, playerStatus.duration, playingTrack]);

  const handleToggleMiniPlayPause = () => {
    if (!playingTrack) return;
    try {
      if (playerStatus.playing) {
        player.pause();
      } else {
        player.play();
      }
    } catch {
      // Ignore transient audio state error
    }
  };

  const handlePlayTrackInActive = (track: ApiTrackOut) => {
    if (!activePlaylist) return;
    if (playingTrack?.id === track.id) {
      handleToggleMiniPlayPause();
      return;
    }
    startTrackPlayback(track, activePlaylist.id, activePlaylist.tracks);
  };

  const handleDownloadPlaylistTrack = async (track: ApiTrackOut) => {
    const dlKey = resolvePlaylistTrackDownloadKey(track);
    if (offlineDownloads.some((d) => d.key === dlKey)) {
      showToast(
        lang === 'ar'
          ? 'هذه السورة محمّلة مسبقاً — تجدها في حسابي ← التحميلات'
          : 'Already downloaded — find it in Profile → Offline Downloads'
      );
      return;
    }
    if (downloadingTrackKey) return;

    const verifiedPremium =
      isPremiumUser || (await isMobileUserPremium(user.id, user.isPro));
    const effectiveUsed = Math.max(
      offlineDownloads.length,
      backendDownloadCount
    );
    if (!verifiedPremium && effectiveUsed >= FREE_OFFLINE_SURAH_LIMIT) {
      setActivePlaylist(null);
      onRequestPremiumActivation?.();
      return;
    }

    const reciter = findReciterByMp3Id(track.reciter_id);
    const riwayah = detectMobileTrackRiwayah(track.reciter_id, track.moshaf_id);
    const surah = findSurahByNumber(track.surah_number);
    const remoteAudioUrl =
      (reciter
        ? buildMobileSurahAudioUrl(reciter, riwayah, track.surah_number)
        : null) || track.audio_url;

    if (!remoteAudioUrl) {
      showToast(
        lang === 'ar'
          ? 'رابط تحميل التلاوة غير متوفر'
          : 'Download link unavailable for this recitation.'
      );
      return;
    }

    setDownloadingTrackKey(dlKey);
    try {
      const target = reciter
        ? resolveMobileReciterMoshaf(reciter, riwayah)
        : {
            reciterId: track.reciter_id,
            moshafId: track.moshaf_id,
            riwayah,
          };
      const result = await downloadMobileSurahOffline({
        userId: user.id,
        isPro: verifiedPremium,
        surahNumber: track.surah_number,
        surahNameEn: surah ? surah.nameEn : track.title,
        surahNameAr: surah ? surah.nameAr : track.title,
        reciterCatalogId: reciter ? reciter.id : `rec${track.reciter_id}`,
        reciterMp3Id: target.reciterId,
        moshafId: target.moshafId,
        reciterNameEn: reciter ? reciter.nameEn : track.reciter_name,
        reciterNameAr: reciter ? reciter.nameAr : track.reciter_name,
        riwayah: target.riwayah,
        remoteAudioUrl,
      });
      onDownloadsChanged?.(result.allDownloads);
      showToast(
        lang === 'ar'
          ? `تم تحميل ${surah ? `سورة ${surah.nameAr}` : track.title} للاستماع بدون إنترنت`
          : `Downloaded ${surah ? `Surah ${surah.nameEn}` : track.title} for offline listening`
      );
    } catch (err) {
      if (err instanceof OfflineDownloadLimitError) {
        setActivePlaylist(null);
        onRequestPremiumActivation?.();
      } else {
        showToast(
          lang === 'ar'
            ? 'تعذر تحميل التلاوة — تحقق من الاتصال بالإنترنت'
            : 'Download failed — please check your internet connection'
        );
      }
    } finally {
      setDownloadingTrackKey(null);
    }
  };

  const handlePlayAllActive = (detail: ApiPlaylistDetail) => {
    if (detail.tracks.length === 0) {
      showToast(
        lang === 'ar'
          ? 'لا توجد سور لتشغيلها بعد'
          : 'No Surahs in this playlist yet.'
      );
      return;
    }
    const first = isShuffleOn
      ? detail.tracks[Math.floor(Math.random() * detail.tracks.length)]
      : detail.tracks[0];
    startTrackPlayback(first, detail.id, detail.tracks);
  };

  // Join / Save or Leave / Unsave playlist
  const handleToggleSaveMembership = async (playlist: ApiPlaylistDetail) => {
    const isOwner = playlist.is_owner || playlist.owner_id === currentUserId;
    if (isOwner) return;

    try {
      if (playlist.is_member) {
        await leavePlaylistMobile(playlist.id);
        if (playlist.visibility === 'private') {
          if (activePlaylist?.id === playlist.id) {
            setActivePlaylist(null);
          }
          if (playingPlaylistId === playlist.id) {
            stopAudioPlayback();
          }
        } else if (activePlaylist?.id === playlist.id) {
          await reloadActiveById(playlist.id);
        }
        await loadPlaylists(true);
        showToast(
          lang === 'ar'
            ? 'تمت إزالة القائمة من المحفوظات'
            : 'Removed from your saved playlists.'
        );
      } else {
        const detail = await joinPlaylistMobile(playlist.id);
        applyPlaylistDetail(detail);
        await loadPlaylists(true);
        showToast(
          lang === 'ar'
            ? 'تم حفظ القائمة في قوائمك'
            : 'Saved to your playlists!'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر تحديث حالة الانضمام'
            : 'Could not update saved state.'
      );
    }
  };

  // Create Playlist
  const handleCreatePlaylistSubmit = async () => {
    const cleanName = newTitle.trim();
    if (!cleanName || isCreatingPlaylist) return;

    setIsCreatingPlaylist(true);
    try {
      const created = await createPlaylistMobile({
        name: cleanName,
        visibility: newVisibility,
        edit_license: newEditLicense,
      });
      setIsCreateModalOpen(false);
      setNewTitle('');
      setNewVisibility('public');
      setNewEditLicense('invited');
      await loadPlaylists(true);
      setActivePlaylist(created);
      setInvitesList([]);
      setIsInvitesExpanded(created.visibility === 'private');
      showToast(
        lang === 'ar'
          ? 'تم إنشاء القائمة بنجاح! يمكنك الآن إضافة السور.'
          : 'Playlist created! You can now add Surahs.'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إنشاء القائمة'
            : 'Failed to create playlist.'
      );
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

  // Open Edit Modal (Owner only)
  const handleOpenEditModal = (playlist: ApiPlaylistDetail) => {
    if (!playlist.is_owner && playlist.owner_id !== currentUserId) {
      showToast(
        lang === 'ar'
          ? 'فقط مشرف القائمة يملك صلاحية تعديل إعداداتها'
          : 'Only the playlist owner can edit settings.'
      );
      return;
    }
    setEditingPlaylist(playlist);
    setEditTitle(playlist.name);
    setEditVisibility(playlist.visibility);
    setEditLicense(playlist.edit_license);
  };

  const handleSavePlaylistEdits = async () => {
    if (!editingPlaylist || isSavingEdits) return;
    const cleanName = editTitle.trim();
    if (!cleanName) return;

    setIsSavingEdits(true);
    try {
      const updated = await updatePlaylistMobile(editingPlaylist.id, {
        name: cleanName,
        visibility: editVisibility,
        edit_license: editLicense,
      });
      applyPlaylistDetail(updated);
      await loadPlaylists(true);
      setEditingPlaylist(null);
      showToast(
        lang === 'ar'
          ? 'تم تحديث إعدادات القائمة بنجاح'
          : 'Playlist settings updated!'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حفظ التعديلات'
            : 'Failed to update playlist.'
      );
    } finally {
      setIsSavingEdits(false);
    }
  };

  // Quick toggle edit_license inside active modal (Owner)
  const handleToggleEditLicenseQuick = async () => {
    if (!activePlaylist || !activePlaylist.is_owner) return;
    const nextLicense: PlaylistEditLicense =
      activePlaylist.edit_license === 'everyone' ? 'invited' : 'everyone';
    try {
      const updated = await updatePlaylistMobile(activePlaylist.id, {
        edit_license: nextLicense,
      });
      setActivePlaylist(updated);
      await loadPlaylists(true);
      showToast(
        nextLicense === 'everyone'
          ? lang === 'ar'
            ? 'تم السماح للجميع بإضافة وترتيب السور'
            : 'Collaborative editing enabled for everyone'
          : lang === 'ar'
            ? 'أصبح التعديل مقتصراً على المشرف والمدعوين بصلاحية تعديل'
            : 'Editing restricted to owner & allowed members'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update permission.'
      );
    }
  };

  // Delete Playlist (Owner)
  const handleDeletePlaylistRequest = (playlist: ApiPlaylistDetail) => {
    if (!playlist.is_owner && playlist.owner_id !== currentUserId) {
      showToast(
        lang === 'ar'
          ? 'لا يمكن حذف القائمة إلا من قِبل مشرفها'
          : 'Only the playlist owner can delete it.'
      );
      return;
    }
    setDeletingPlaylist(playlist);
  };

  const handleConfirmDeletePlaylist = async () => {
    if (!deletingPlaylist || isDeletingPlaylist) return;
    const target = deletingPlaylist;
    setIsDeletingPlaylist(true);
    try {
      await deletePlaylistMobile(target.id);
      if (activePlaylist?.id === target.id) {
        setActivePlaylist(null);
      }
      if (playingPlaylistId === target.id) {
        stopAudioPlayback();
      }
      setDeletingPlaylist(null);
      await loadPlaylists(true);
      showToast(
        lang === 'ar'
          ? `تم حذف قائمة «${target.name}»`
          : `Deleted «${target.name}»`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete playlist.'
      );
    } finally {
      setIsDeletingPlaylist(false);
    }
  };

  // Select Riwayah in Add Surah Modal (auto-switches Qari if current doesn't support it)
  const handleSelectAddRiwayah = (nextRiwayah: MobileRiwayah) => {
    setAddRiwayah(nextRiwayah);
    const currentRec = FAMOUS_RECITERS.find((r) => r.id === addReciterId);
    if (!currentRec || !reciterSupportsRiwayah(currentRec, nextRiwayah)) {
      const firstMatch = FAMOUS_RECITERS.find((r) =>
        reciterSupportsRiwayah(r, nextRiwayah)
      );
      if (firstMatch) {
        setAddReciterId(firstMatch.id);
      }
    }
  };

  // Add Track (Full Surah + Selected Riwayah + Verified Reciter)
  const handleAddTrackSubmit = async () => {
    if (!activePlaylist || isAddingTrack) return;
    const reciterObj =
      FAMOUS_RECITERS.find((r) => r.id === addReciterId) || FAMOUS_RECITERS[0];
    const resolved = resolveMobileReciterMoshaf(reciterObj, addRiwayah);

    setIsAddingTrack(true);
    try {
      const updated = await addPlaylistTrackMobile(activePlaylist.id, {
        reciter_id: resolved.reciterId,
        moshaf_id: resolved.moshafId,
        surah_number: addSurahNumber,
      });
      setActivePlaylist(updated);
      applyPlaylistDetail(updated);
      setIsAddTrackModalOpen(false);
      showToast(
        lang === 'ar'
          ? 'تمت إضافة السورة إلى القائمة'
          : 'Surah added to playlist!'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إضافة السورة'
            : 'Could not add Surah.'
      );
    } finally {
      setIsAddingTrack(false);
    }
  };

  // Remove Track
  const handleDeleteTrack = async (trackId: number) => {
    if (!activePlaylist) return;
    try {
      const updated = await removePlaylistTrackMobile(activePlaylist.id, trackId);
      setActivePlaylist(updated);
      applyPlaylistDetail(updated);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not remove track.'
      );
    }
  };

  // Sliding Drag-to-Reorder Track Handler
  const handleSlideReorderTrack = async (
    fromIndex: number,
    toIndex: number
  ) => {
    setDraggingTrackIndex(null);
    setHoverTrackIndex(null);
    if (!activePlaylist || fromIndex === toIndex) return;
    const tracks = activePlaylist.tracks;
    const movedTrack = tracks[fromIndex];
    if (!movedTrack || toIndex < 0 || toIndex >= tracks.length) return;

    const remaining = tracks.filter((_, idx) => idx !== fromIndex);
    const afterTrackId = toIndex === 0 ? null : remaining[toIndex - 1].id;

    // Optimistically update local track order so sliding feels instantaneous
    const optimisticTracks = [
      ...remaining.slice(0, toIndex),
      movedTrack,
      ...remaining.slice(toIndex),
    ];
    const optimisticDetail: ApiPlaylistDetail = {
      ...activePlaylist,
      tracks: optimisticTracks,
    };
    setActivePlaylist(optimisticDetail);
    applyPlaylistDetail(optimisticDetail);

    try {
      const updated = await movePlaylistTrackMobile(
        activePlaylist.id,
        movedTrack.id,
        afterTrackId
      );
      setActivePlaylist(updated);
      applyPlaylistDetail(updated);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not reorder track.'
      );
      await reloadActiveById(activePlaylist.id);
    }
  };

  // Direct Username Invites (Owner)
  const handleInviteUserSubmit = async () => {
    if (!activePlaylist || !activePlaylist.is_owner || isSubmittingInvite) return;
    const cleanUsername = inviteUsername.trim();
    if (!cleanUsername) return;

    setIsSubmittingInvite(true);
    try {
      await setPlaylistInviteMobile(activePlaylist.id, {
        username: cleanUsername,
        can_edit: inviteCanEdit,
      });
      setInviteUsername('');
      await Promise.all([
        loadInvitesForOwner(activePlaylist.id),
        reloadActiveById(activePlaylist.id),
        loadPlaylists(true),
      ]);
      showToast(
        lang === 'ar'
          ? `تمت إضافة @${cleanUsername} إلى القائمة مباشرة`
          : `Added @${cleanUsername} to the playlist!`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'لم يتم العثور على المستخدم'
            : 'Could not invite user.'
      );
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  const handleToggleMemberCanEdit = async (invite: ApiInviteOut) => {
    if (!activePlaylist || !activePlaylist.is_owner || !invite.username) return;
    try {
      await setPlaylistInviteMobile(activePlaylist.id, {
        username: invite.username,
        can_edit: !invite.can_edit,
      });
      await loadInvitesForOwner(activePlaylist.id);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update member permission.'
      );
    }
  };

  const handleRemoveInvitedMember = async (invite: ApiInviteOut) => {
    if (!activePlaylist || !activePlaylist.is_owner) return;
    try {
      await removePlaylistInviteMobile(activePlaylist.id, invite.user_id);
      await Promise.all([
        loadInvitesForOwner(activePlaylist.id),
        reloadActiveById(activePlaylist.id),
        loadPlaylists(true),
      ]);
      showToast(
        lang === 'ar'
          ? `تمت إزالة @${invite.username || invite.user_id}`
          : `Removed @${invite.username || invite.user_id}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  // Filtered playlists (searches playlist name, Surah names, and Reciter names)
  const filteredPlaylists = playlistsList.filter((p) => {
    const matchesTab =
      selectedFilter === 'all'
        ? true
        : selectedFilter === 'saved'
          ? p.is_member
          : selectedFilter === 'mine'
            ? p.is_owner || p.owner_id === currentUserId
            : selectedFilter === 'public'
              ? p.visibility === 'public'
              : p.visibility === 'private';

    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesTab;
    const matchesTitle = p.name.toLowerCase().includes(q);
    const matchesTracks = p.tracks.some((tr) => {
      const names = getTrackDisplayNames(tr, lang);
      return (
        tr.title.toLowerCase().includes(q) ||
        tr.reciter_name.toLowerCase().includes(q) ||
        names.surahLabel.toLowerCase().includes(q) ||
        names.qariLabel.toLowerCase().includes(q)
      );
    });
    return matchesTab && (matchesTitle || matchesTracks);
  });

  // Filtered catalog lists for Add Track Modal
  const addFilteredSurahs = ALL_QURAN_SURAHS.filter((s) => {
    if (!addSurahSearch.trim()) return true;
    const q = addSurahSearch.trim().toLowerCase();
    return (
      s.number.toString() === q ||
      s.nameAr.includes(q) ||
      s.nameEn.toLowerCase().includes(q)
    );
  });

  const addFilteredReciters = FAMOUS_RECITERS.filter((r) => {
    if (!reciterSupportsRiwayah(r, addRiwayah)) return false;
    if (!addReciterSearch.trim()) return true;
    const q = addReciterSearch.trim().toLowerCase();
    return (
      r.nameAr.includes(q) ||
      r.nameEn.toLowerCase().includes(q) ||
      r.styleAr.includes(q) ||
      r.styleEn.toLowerCase().includes(q)
    );
  });

  const addSelectedSurahObj =
    ALL_QURAN_SURAHS.find((s) => s.number === addSurahNumber) ||
    ALL_QURAN_SURAHS[17];
  const addSelectedReciterObj =
    FAMOUS_RECITERS.find((r) => r.id === addReciterId) ||
    FAMOUS_RECITERS[0];

  const featuredPlaylist = playlistsList[0] || null;
  const isAudioPlaying = playerStatus.playing;

  return (
    <View style={styles.screenWrapper}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadPlaylists(true);
            }}
            tintColor="#D4AF37"
            colors={['#D4AF37']}
          />
        }
      >
        {/* Top Header Bar */}
        <View style={[styles.topHeaderRow, isRtl && styles.rtlRow]}>
          <View
            style={[
              styles.headerTitles,
              isRtl ? styles.alignRtl : styles.alignLtr,
            ]}
          >
            <Text
              style={[
                styles.screenTitle,
                isRtl ? styles.alignRtlText : styles.alignLtrText,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {lang === 'ar' ? 'قوائم الاستماع' : 'Playlists'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.createPlaylistBtn, isRtl && styles.rtlRow]}
            onPress={() => setIsCreateModalOpen(true)}
            activeOpacity={0.85}
          >
            <PlusIcon size={16} color="#0A221C" />
            <Text style={styles.createPlaylistBtnText}>
              {lang === 'ar' ? 'قائمة جديدة' : 'New Playlist'}
            </Text>
          </TouchableOpacity>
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
                ? 'ابحث باسم قائمة الاستماع...'
                : 'Search playlists by name...'
            }
            placeholderTextColor="#6B8E7C"
            returnKeyType="search"
          />
          <View style={styles.searchIconBox}>
            <SearchIcon size={20} color="#6B8E7C" />
          </View>
        </View>

        {/* Filter Chips: All (Saved first), Saved, Mine, Public, Private */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.categoriesScroll,
            isRtl && styles.rtlRow,
          ]}
        >
          {(
            [
              { key: 'all', ar: 'الكل', en: 'All' },
              { key: 'saved', ar: 'المحفوظة', en: 'Saved' },
              { key: 'mine', ar: 'قوائمي', en: 'My Playlists' },
              { key: 'public', ar: 'العامة', en: 'Public' },
              { key: 'private', ar: 'الخاصة', en: 'Private' },
            ] as const
          ).map((tab) => {
            const isSelected = selectedFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.categoryChip,
                  isSelected && styles.categoryChipActive,
                ]}
                onPress={() => setSelectedFilter(tab.key)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.categoryChipText,
                    isSelected && styles.categoryChipTextActive,
                    { fontFamily: FONTS.tajawal },
                  ]}
                >
                  {lang === 'ar' ? tab.ar : tab.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Loading / Error State */}
        {isLoadingList ? (
          <View style={styles.emptyTracksContainer}>
            <ActivityIndicator size="large" color="#D4AF37" />
            <Text style={[styles.emptyTracksSubtitle, { marginTop: 12, marginBottom: 0 }]}>
              {lang === 'ar'
                ? 'جاري تحميل قوائم الاستماع...'
                : 'Loading playlists...'}
            </Text>
          </View>
        ) : listError ? (
          <View style={styles.emptyTracksContainer}>
            <Text style={styles.emptyTracksTitle}>
              {lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Connection Issue'}
            </Text>
            <Text style={styles.emptyTracksSubtitle}>{listError}</Text>
            <TouchableOpacity
              style={styles.emptyTracksAddBtn}
              onPress={() => loadPlaylists()}
            >
              <Text style={styles.emptyTracksAddBtnText}>
                {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>

            {/* Section Title */}
            <View style={[styles.sectionTitleRow, isRtl && styles.rtlRow]}>
              <Text
                style={[
                  styles.sectionTitleText,
                  { fontFamily: FONTS.tajawal },
                ]}
              >
                {lang === 'ar' ? 'قوائم الاستماع المتاحة' : 'Visible Playlists'}
              </Text>
              <Text style={styles.sectionCountBadge}>
                {filteredPlaylists.length} {lang === 'ar' ? 'قوائم' : 'items'}
              </Text>
            </View>

            {/*empty playlist*/}
            {filteredPlaylists.length === 0 ? (
              <View style={styles.emptyTracksContainer}>
                <View style={{ marginBottom: 12 }}>
                  <FolderIcon size={34} color="#6B8E7C" />
                </View>
                <Text
                  style={[
                    styles.emptyTracksTitle,
                    { fontFamily: FONTS.tajawal },
                  ]}
                >
                  {lang === 'ar'
                    ? 'لا توجد قوائم استماع هنا بعد'
                    : 'No playlists found'}
                </Text>
                <Text style={styles.emptyTracksSubtitle}>
                  {lang === 'ar'
                    ? 'أنشئ قائمتك الأولى وأضف سور القرآن الكريم أو ادعُ أصدقاءك باسم المستخدم.'
                    : 'Create your first playlist, add full Surahs, or invite friends by username.'}
                </Text>
                <TouchableOpacity
                  style={[styles.emptyTracksAddBtn, isRtl && styles.rtlRow]}
                  onPress={() => setIsCreateModalOpen(true)}
                >
                  <PlusIcon size={16} color="#0A221C" />
                  <Text style={styles.emptyTracksAddBtnText}>
                    {lang === 'ar' ? 'إنشاء قائمة جديدة' : 'Create Playlist'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.playlistsStack}>
                {filteredPlaylists.map((playlist) => {
                  const isPlayingThis =
                    playingPlaylistId === playlist.id && isAudioPlaying;
                  const isOwner = playlist.owner_id === currentUserId;

                  return (
                    <SwipeablePlaylistItem
                      key={playlist.id}
                      playlist={playlist}
                      isRtl={isRtl}
                      lang={lang}
                      isPlayingThis={isPlayingThis}
                      isOwner={isOwner}
                      onPress={() => openPlaylistById(playlist.id)}
                      onQuickPlay={() => {
                        if (playingPlaylistId === playlist.id && playingTrack) {
                          handleToggleMiniPlayPause();
                        } else {
                          openPlaylistById(playlist.id, true);
                        }
                      }}
                      onToggleSave={() => handleToggleSaveMembership(playlist)}
                      onDeleteRequest={handleDeletePlaylistRequest}
                      onEditRequest={handleOpenEditModal}
                    />
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {isLoadingDetail && !activePlaylist && (
        <View style={styles.loadingOverlayPill}>
          <ActivityIndicator size="small" color="#0A221C" />
          <Text style={styles.loadingOverlayText}>
            {lang === 'ar' ? 'جاري فتح القائمة...' : 'Opening playlist...'}
          </Text>
        </View>
      )}

      {/* ================= FLOATING MINI AUDIO PLAYER BAR ================= */}
      {playingTrack && (
        <View style={[styles.miniPlayerBar, isRtl && styles.rtlRow]}>
          <View
            style={[
              styles.miniPlayerInfo,
              isRtl ? styles.alignRtl : styles.alignLtr,
            ]}
          >
            <View style={[styles.miniPlayerLiveRow, isRtl && styles.rtlRow]}>
              <View style={styles.pulsingGoldDot} />
              <Text style={styles.miniPlayerLiveTag}>
                {playerStatus.isBuffering
                  ? lang === 'ar'
                    ? 'جاري التحميل...'
                    : 'Buffering...'
                  : isAudioPlaying
                    ? lang === 'ar'
                      ? 'جارٍ الاستماع الآن'
                      : 'Now Playing'
                    : lang === 'ar'
                      ? 'متوقف مؤقتاً'
                      : 'Paused'}
              </Text>
            </View>
            <Text
              style={[
                styles.miniPlayerSurahTitle,
                { fontFamily: lang === 'ar' ? FONTS.amiri : FONTS.tajawal },
              ]}
              numberOfLines={1}
            >
              {getTrackDisplayNames(playingTrack, lang).surahLabel}
            </Text>
            <Text style={styles.miniPlayerQari} numberOfLines={1}>
              {getTrackDisplayNames(playingTrack, lang).qariLabel} (
              {getTrackDisplayNames(playingTrack, lang).riwayahLabel}) •{' '}
              {formatClockSeconds(playerStatus.currentTime)} /{' '}
              {formatClockSeconds(playerStatus.duration)}
            </Text>
          </View>

          <View style={[styles.miniPlayerControls, isRtl && styles.rtlRow]}>
            <TouchableOpacity
              onPress={handleSkipPrev}
              style={styles.miniCtrlBtn}
            >
              <SkipPrevIcon size={16} color="#D4AF37" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleToggleMiniPlayPause}
              style={styles.miniPlayBtn}
            >
              {isAudioPlaying ? (
                <PauseIcon size={14} color="#0A221C" />
              ) : (
                <PlayIcon size={14} color="#0A221C" />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSkipNext}
              style={styles.miniCtrlBtn}
            >
              <SkipNextIcon size={16} color="#D4AF37" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={stopAudioPlayback}
              style={styles.miniCloseBtn}
            >
              <CloseIcon size={16} color="#8A9E96" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ========================================================= */}
      {/* ====== PLAYLIST DETAILS MODAL (TRACKS & INVITES) ======== */}
      {/* ========================================================= */}
      <Modal
        visible={activePlaylist !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActivePlaylist(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setActivePlaylist(null)}
          />

          <View style={styles.playlistDetailsSheet}>
            <View style={styles.sheetHandleBar} />

            {activePlaylist && (
              <>
                <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
                  <View style={[styles.detailsHeaderCol, isRtl && styles.alignRtl]}>
                    <View style={[styles.detailsBadgeRow, isRtl && styles.rtlRow]}>
                      {activePlaylist.visibility === 'private' ? (
                        <View style={styles.visibilityPillPrivate}>
                          <LockIcon size={11} color="#D4AF37" />
                          <Text style={styles.visibilityPillTextPrivate}>
                            {lang === 'ar' ? 'قائمة خاصة' : 'Private'}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.visibilityPillPublic}>
                          <GlobeIcon size={11} color="#2DD4BF" />
                          <Text style={styles.visibilityPillTextPublic}>
                            {lang === 'ar' ? 'قائمة عامة' : 'Public'}
                          </Text>
                        </View>
                      )}

                      <Text style={styles.detailsDurationText}>
                        {activePlaylist.tracks.length}{' '}
                        {lang === 'ar' ? 'سور' : 'Surahs'} •{' '}
                        {activePlaylist.member_count}{' '}
                        {lang === 'ar' ? 'أعضاء' : 'members'}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.detailsSheetTitle,
                        { fontFamily: FONTS.tajawal },
                      ]}
                      numberOfLines={1}
                    >
                      {activePlaylist.name}
                    </Text>
                  </View>

                  <View style={[styles.headerActionBtns, isRtl && styles.rtlRow]}>
                    {activePlaylist.is_owner ? (
                      <TouchableOpacity
                        onPress={() => handleOpenEditModal(activePlaylist)}
                        style={styles.modalCloseBtn}
                      >
                        <EditPencilIcon size={16} color="#D4AF37" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => handleToggleSaveMembership(activePlaylist)}
                        style={[
                          styles.saveTogglePillBtn,
                          activePlaylist.is_member && styles.saveTogglePillBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.saveTogglePillText,
                            activePlaylist.is_member &&
                              styles.saveTogglePillTextActive,
                          ]}
                        >
                          {activePlaylist.is_member
                            ? activePlaylist.visibility === 'private'
                              ? lang === 'ar'
                                ? 'مغادرة'
                                : 'Leave'
                              : lang === 'ar'
                                ? 'محفوظة ✓'
                                : 'Saved ✓'
                            : lang === 'ar'
                              ? '+ حفظ'
                              : '+ Save'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      onPress={() => setActivePlaylist(null)}
                      style={styles.modalCloseBtn}
                    >
                      <CloseIcon size={20} color="#8A9E96" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Owner Controls: Edit License Toggle + Direct Username Invites */}
                {activePlaylist.is_owner ? (
                  <View style={styles.ownerSectionWrap}>
                    {isInvitesExpanded && (
                      <View style={styles.invitesPanelCard}>
                        <Text
                          style={[
                            styles.invitesPanelTitle,
                            isRtl ? styles.alignRtlText : styles.alignLtrText,
                          ]}
                        >
                          {lang === 'ar'
                            ? 'أضف مستخدماً مباشرة باسم المستخدم:'
                            : 'Add a user directly by username:'}
                        </Text>

                        <View style={[styles.inviteInputRow, isRtl && styles.rtlRow]}>
                          <TextInput
                            style={[
                              styles.inviteUsernameInput,
                              isRtl && styles.rtlInput,
                              { fontFamily: FONTS.tajawal },
                            ]}
                            value={inviteUsername}
                            onChangeText={setInviteUsername}
                            autoCapitalize="none"
                            autoCorrect={false}
                            placeholder={
                              lang === 'ar'
                                ? 'اسم المستخدم (مثال: ahmed)'
                                : 'username (e.g. ahmed)'
                            }
                            placeholderTextColor="#6B8E7C"
                            returnKeyType="send"
                            onSubmitEditing={handleInviteUserSubmit}
                          />

                          <TouchableOpacity
                            style={[
                              styles.inviteCanEditPill,
                              inviteCanEdit && styles.inviteCanEditPillActive,
                            ]}
                            onPress={() => setInviteCanEdit(!inviteCanEdit)}
                          >
                            <Text
                              style={[
                                styles.inviteCanEditText,
                                inviteCanEdit && styles.inviteCanEditTextActive,
                              ]}
                            >
                              {lang === 'ar' ? 'يعدّل' : 'Can Edit'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.inviteAddBtn,
                              (!inviteUsername.trim() || isSubmittingInvite) &&
                                styles.primaryActionDisabled,
                            ]}
                            onPress={handleInviteUserSubmit}
                            disabled={!inviteUsername.trim() || isSubmittingInvite}
                          >
                            <Text style={styles.inviteAddBtnText}>
                              {lang === 'ar' ? 'إضافة' : 'Add'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {invitesList.length > 0 && (
                          <View style={styles.invitedMembersList}>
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

                                <View
                                  style={[
                                    styles.invitedMemberActions,
                                    isRtl && styles.rtlRow,
                                  ]}
                                >
                                  <TouchableOpacity
                                    style={[
                                      styles.memberRoleChip,
                                      inv.can_edit && styles.memberRoleChipActive,
                                    ]}
                                    onPress={() => handleToggleMemberCanEdit(inv)}
                                  >
                                    <Text
                                      style={[
                                        styles.memberRoleChipText,
                                        inv.can_edit &&
                                          styles.memberRoleChipTextActive,
                                      ]}
                                    >
                                      {inv.can_edit
                                        ? lang === 'ar'
                                          ? 'يمكنه الإضافة'
                                          : 'Can edit'
                                        : lang === 'ar'
                                          ? 'استماع فقط'
                                          : 'Listen only'}
                                    </Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    onPress={() => handleRemoveInvitedMember(inv)}
                                    style={styles.trackDeleteBtn}
                                  >
                                    <TrashIcon size={14} color="#E06D6D" />
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={[styles.memberNoticeBar, isRtl && styles.rtlRow]}>
                    {activePlaylist.can_edit ? (
                      <>
                        <GlobeIcon size={13} color="#2DD4BF" />
                        <Text style={[styles.memberNoticeText, { color: '#2DD4BF' }]}>
                          {lang === 'ar'
                            ? 'صلاحية التعديل متاحة: يمكنك إضافة وترتيب وحذف السور'
                            : 'Collaborative: you can add, reorder, and remove Surahs'}
                        </Text>
                      </>
                    ) : (
                      <>
                        <LockIcon size={13} color="#8A9E96" />
                        <Text style={styles.memberNoticeText}>
                          {lang === 'ar'
                            ? 'وضع الاستماع فقط (تعديل السور للمشرف والمدعوين)'
                            : 'Listen only (editing restricted by playlist owner)'}
                        </Text>
                      </>
                    )}
                  </View>
                )}

                {/* Action Bar: Play All, Shuffle, Add Surah */}
                <View style={[styles.detailsActionRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={styles.playAllActionBtn}
                    onPress={() => handlePlayAllActive(activePlaylist)}
                    activeOpacity={0.85}
                  >
                    <PlayIcon size={14} color="#0A221C" />
                    <Text style={styles.playAllActionBtnText}>
                      {lang === 'ar' ? 'تشغيل الكل' : 'Play All'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.shuffleActionBtn,
                      isShuffleOn && styles.shuffleActionBtnActive,
                    ]}
                    onPress={() => setIsShuffleOn(!isShuffleOn)}
                    activeOpacity={0.8}
                  >
                    <ShuffleIcon size={16} color={isShuffleOn ? '#0A221C' : '#D4AF37'}
                    />
                  </TouchableOpacity>

                  {activePlaylist.can_edit && (
                    <TouchableOpacity
                      style={[styles.addTrackActionBtn, isRtl && styles.rtlRow]}
                      onPress={() => setIsAddTrackModalOpen(true)}
                      activeOpacity={0.8}
                    >
                      <PlusIcon size={14} color="#D4AF37" />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Scrollable Tracks List (Scroll locks while sliding a track) */}
                {activePlaylist.can_edit && activePlaylist.tracks.length > 1 && (
                  <Text
                    style={[
                      styles.dragReorderHintText,
                      isRtl ? styles.alignRtlText : styles.alignLtrText,
                    ]}
                  >
                    {lang === 'ar'
                      ? 'اسحب مقبض (⋮⋮) لأعلى أو لأسفل لترتيب السور'
                      : 'Slide the (⋮⋮) handle up or down to reorder Surahs'}
                  </Text>
                )}
                <ScrollView
                  style={styles.tracksScrollView}
                  contentContainerStyle={styles.tracksScrollContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  scrollEnabled={draggingTrackIndex === null}
                >
                  {activePlaylist.tracks.length === 0 ? (
                    <View style={styles.emptyTracksContainer}>
                      <View style={{ marginBottom: 12 }}>
                        <QuranBookIcon size={34} color="#6B8E7C" />
                      </View>
                      <Text
                        style={[
                          styles.emptyTracksTitle,
                          { fontFamily: FONTS.tajawal },
                        ]}
                      >
                        {lang === 'ar'
                          ? 'لا توجد سور في هذه القائمة بعد'
                          : 'No Surahs in this playlist yet'}
                      </Text>
                      <Text style={styles.emptyTracksSubtitle}>
                        {activePlaylist.can_edit
                          ? lang === 'ar'
                            ? 'اضغط على «إضافة سورة» لاختيار السورة والرواية والقارئ من المصحف الكامل (١١٤ سورة).'
                            : 'Tap "Add Surah" to pick any full Surah (114 Surahs), Riwayah, and reciter.'
                          : lang === 'ar'
                            ? 'لم تتم إضافة سور إلى هذه القائمة بعد.'
                            : 'No recitations have been added yet.'}
                      </Text>
                      {activePlaylist.can_edit && (
                        <TouchableOpacity
                          style={[styles.emptyTracksAddBtn, isRtl && styles.rtlRow]}
                          onPress={() => setIsAddTrackModalOpen(true)}
                          activeOpacity={0.85}
                        >
                          <PlusIcon size={16} color="#0A221C" />
                          <Text style={styles.emptyTracksAddBtnText}>
                            {lang === 'ar'
                              ? 'إضافة أول سورة الآن'
                              : 'Add First Surah'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    activePlaylist.tracks.map((track, index) => {
                      const trackDlKey = resolvePlaylistTrackDownloadKey(track);
                      const isTrackSaved = offlineDownloads.some(
                        (d) => d.key === trackDlKey
                      );
                      return (
                        <DraggableTrackRow
                          key={track.id}
                          track={track}
                          index={index}
                          totalTracks={activePlaylist.tracks.length}
                          canEdit={activePlaylist.can_edit}
                          canReorder={
                            activePlaylist.can_edit &&
                            activePlaylist.tracks.length > 1
                          }
                          isRtl={isRtl}
                          lang={lang}
                          isPlaying={
                            playingTrack?.id === track.id && isAudioPlaying
                          }
                          isDownloaded={isTrackSaved}
                          isDownloading={downloadingTrackKey === trackDlKey}
                          draggingIndex={draggingTrackIndex}
                          hoverIndex={hoverTrackIndex}
                          rowStepHeight={measuredRowStep}
                          onRowMeasured={(stepH) => {
                            if (Math.abs(stepH - measuredRowStep) > 1.5) {
                              setMeasuredRowStep(stepH);
                            }
                          }}
                          onDragStart={(idx) => {
                            setDraggingTrackIndex(idx);
                            setHoverTrackIndex(idx);
                          }}
                          onDragHover={(targetIdx) => {
                            setHoverTrackIndex((prev) =>
                              prev === targetIdx ? prev : targetIdx
                            );
                          }}
                          onDragRelease={(fromIdx, toIdx) => {
                            void handleSlideReorderTrack(fromIdx, toIdx);
                          }}
                          onPlayPress={() => handlePlayTrackInActive(track)}
                          onDownloadPress={() =>
                            void handleDownloadPlaylistTrack(track)
                          }
                          onDeletePress={() => void handleDeleteTrack(track.id)}
                        />
                      );
                    })
                  )}
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* ====== ADD SURAH TO PLAYLIST MODAL (FULL SURAHS ONLY) === */}
      {/* ========================================================= */}
      <Modal
        visible={isAddTrackModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsAddTrackModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsAddTrackModalOpen(false)}
          />
          <View style={styles.selectorModalSheet}>
            <View style={styles.sheetHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {lang === 'ar'
                  ? 'إضافة سورة كاملة إلى القائمة'
                  : 'Add Full Surah to Playlist'}
              </Text>
              <TouchableOpacity
                onPress={() => setIsAddTrackModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            {/* Riwayah Option Selector (Hafs / Warsh) */}
            <View style={[styles.riwayahPickerBar, isRtl && styles.rtlRow]}>
              <Text style={styles.riwayahPickerLabel}>
                {lang === 'ar' ? 'الرواية:' : 'Riwayah:'}
              </Text>
              <View style={[styles.riwayahPillsGroup, isRtl && styles.rtlRow]}>
                <TouchableOpacity
                  style={[
                    styles.riwayahChoicePill,
                    addRiwayah === 'hafs' && styles.riwayahChoicePillActive,
                  ]}
                  onPress={() => handleSelectAddRiwayah('hafs')}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.riwayahChoiceText,
                      addRiwayah === 'hafs' && styles.riwayahChoiceTextActive,
                    ]}
                  >
                    {lang === 'ar' ? 'حفص عن عاصم' : "Hafs 'an 'Asim"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.riwayahChoicePill,
                    addRiwayah === 'warsh' && styles.riwayahChoicePillActive,
                  ]}
                  onPress={() => handleSelectAddRiwayah('warsh')}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.riwayahChoiceText,
                      addRiwayah === 'warsh' && styles.riwayahChoiceTextActive,
                    ]}
                  >
                    {lang === 'ar' ? 'ورش عن نافع' : "Warsh 'an Nafi'"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.suggestSelectionBanner, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={[
                  styles.suggestBannerPill,
                  addModalTab === 'surah' && styles.suggestBannerPillActive,
                  isRtl && styles.rtlRow,
                ]}
                onPress={() => setAddModalTab('surah')}
              >
                <Text style={styles.suggestBannerLabel}>
                  {lang === 'ar' ? 'السورة:' : 'Surah:'}
                </Text>
                <Text style={styles.suggestBannerValue} numberOfLines={1}>
                  {lang === 'ar'
                    ? `سورة ${addSelectedSurahObj.nameAr}`
                    : `Surah ${addSelectedSurahObj.nameEn}`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.suggestBannerPill,
                  addModalTab === 'reciter' && styles.suggestBannerPillActive,
                  isRtl && styles.rtlRow,
                ]}
                onPress={() => setAddModalTab('reciter')}
              >
                <Text style={styles.suggestBannerLabel}>
                  {lang === 'ar' ? 'القارئ:' : 'Qari:'}
                </Text>
                <Text style={styles.suggestBannerValue} numberOfLines={1}>
                  {lang === 'ar'
                    ? addSelectedReciterObj.nameAr
                    : addSelectedReciterObj.nameEn}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.suggestTabRow, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={[
                  styles.suggestTabBtn,
                  addModalTab === 'surah' && styles.suggestTabBtnActive,
                ]}
                onPress={() => setAddModalTab('surah')}
              >
                <Text
                  style={[
                    styles.suggestTabBtnText,
                    addModalTab === 'surah' && styles.suggestTabBtnTextActive,
                  ]}
                >
                  {lang === 'ar' ? 'سور القرآن (١١٤)' : 'Surahs (114)'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.suggestTabBtn,
                  addModalTab === 'reciter' && styles.suggestTabBtnActive,
                ]}
                onPress={() => setAddModalTab('reciter')}
              >
                <Text
                  style={[
                    styles.suggestTabBtnText,
                    addModalTab === 'reciter' && styles.suggestTabBtnTextActive,
                  ]}
                >
                  {lang === 'ar' ? 'القراء' : 'Reciters'} ({addFilteredReciters.length})
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[styles.pickerSearchWrapper, isRtl && styles.searchBarRtl]}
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
                  addModalTab === 'surah' ? addSurahSearch : addReciterSearch
                }
                onChangeText={
                  addModalTab === 'surah'
                    ? setAddSurahSearch
                    : setAddReciterSearch
                }
                placeholder={
                  addModalTab === 'surah'
                    ? lang === 'ar'
                      ? 'ابحث باسم السورة أو رقمها (١-١١٤)...'
                      : 'Search by surah name or number...'
                    : lang === 'ar'
                      ? 'ابحث باسم القارئ...'
                      : 'Search by reciter name...'
                }
                placeholderTextColor="#6B8E7C"
              />
              {(addModalTab === 'surah' ? addSurahSearch : addReciterSearch)
                .length > 0 && (
                <TouchableOpacity
                  onPress={() =>
                    addModalTab === 'surah'
                      ? setAddSurahSearch('')
                      : setAddReciterSearch('')
                  }
                >
                  <CloseIcon size={16} color="#8A9E96" />
                </TouchableOpacity>
              )}
            </View>

            {addModalTab === 'surah' ? (
              <ScrollView
                style={styles.pickerListScroll}
                contentContainerStyle={styles.pickerListContent}
                showsVerticalScrollIndicator={false}
              >
                {addFilteredSurahs.map((surah) => {
                  const isSelected = addSurahNumber === surah.number;
                  return (
                    <TouchableOpacity
                      key={surah.number}
                      style={[
                        styles.pickerItemRow,
                        isRtl && styles.rtlRow,
                        isSelected && styles.pickerItemRowSelected,
                      ]}
                      onPress={() => setAddSurahNumber(surah.number)}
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
                          {lang === 'ar'
                            ? `${surah.nameEn} • ${surah.ayahsCount} آية • ${
                                surah.revelationType === 'meccan'
                                  ? 'مكية'
                                  : 'مدنية'
                              }`
                            : `${surah.nameAr} • ${surah.ayahsCount} verses`}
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
            ) : (
              <ScrollView
                style={styles.pickerListScroll}
                contentContainerStyle={styles.pickerListContent}
                showsVerticalScrollIndicator={false}
              >
                {addFilteredReciters.map((reciter) => {
                  const isSelected = addReciterId === reciter.id;
                  return (
                    <TouchableOpacity
                      key={reciter.id}
                      style={[
                        styles.pickerItemRow,
                        isRtl && styles.rtlRow,
                        isSelected && styles.pickerItemRowSelected,
                      ]}
                      onPress={() => setAddReciterId(reciter.id)}
                    >
                      <View
                        style={[
                          styles.qariIconBadge,
                          isSelected && styles.qariIconBadgeSelected,
                        ]}
                      >
                        <HeadphonesIcon
                          size={18}
                          color={isSelected ? '#0A221C' : '#D4AF37'}
                        />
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
            )}

            <TouchableOpacity
              style={[
                styles.primaryActionButton,
                isAddingTrack && styles.primaryActionDisabled,
              ]}
              onPress={handleAddTrackSubmit}
              disabled={isAddingTrack}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionButtonText}>
                {isAddingTrack
                  ? lang === 'ar'
                    ? 'جاري الإضافة...'
                    : 'Adding Surah...'
                  : lang === 'ar'
                    ? 'تأكيد وإضافة السورة'
                    : 'Confirm & Add Surah'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* ====== IN-APP TOAST ALERT ================================ */}
      {/* ========================================================= */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      {/* ========================================================= */}
      {/* ====== CREATE NEW PLAYLIST MODAL ======================== */}
      {/* ========================================================= */}
      <Modal
        visible={isCreateModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsCreateModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsCreateModalOpen(false)}
          />
          <View style={styles.createModalSheet}>
            <View style={styles.sheetHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {lang === 'ar'
                  ? 'إنشاء قائمة استماع جديدة'
                  : 'Create New Playlist'}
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
              contentContainerStyle={styles.createModalScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'اسم القائمة *' : 'Playlist Name *'}
                </Text>
                <TextInput
                  style={[
                    styles.textInput,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                    { fontFamily: FONTS.tajawal },
                  ]}
                  value={newTitle}
                  onChangeText={setNewTitle}
                  maxLength={100}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: ورد الفجر، سورة الكهف، تلاوات خاشعة'
                      : 'e.g., Dawn Wird, Surah Al-Kahf, Night Prayers'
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
                  {lang === 'ar' ? 'نوع الخصوصية *' : 'Visibility *'}
                </Text>

                <View style={[styles.visChoiceRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      newVisibility === 'public' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setNewVisibility('public')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <GlobeIcon
                        size={20}
                        color={newVisibility === 'public' ? '#2DD4BF' : '#8A9E96'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        newVisibility === 'public' && styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'عامة (Public)' : 'Public'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'يمكن لأي مستخدم الاستماع وحفظ القائمة'
                        : 'Anyone signed in can listen and save'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      newVisibility === 'private' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setNewVisibility('private')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <LockIcon
                        size={20}
                        color={newVisibility === 'private' ? '#D4AF37' : '#8A9E96'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        newVisibility === 'private' && styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'خاصة (Private)' : 'Private'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'تظهر فقط لمن تضيفهم باسم المستخدم'
                        : 'Visible only to users you invite by username'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {newVisibility === 'private' && (
                  <View style={[styles.codeHintBox, isRtl && styles.rtlRow]}>
                    <CommunityIcon size={15} color="#D4AF37" />
                    <Text style={styles.codeHintText}>
                      {lang === 'ar'
                        ? 'بعد الإنشاء، يمكنك إضافة الأعضاء مباشرة عبر اسم المستخدم بدون انتظار قبول.'
                        : 'After creating, add members directly by their username (no accept step required).'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar'
                    ? 'صلاحية تعديل وإضافة السور *'
                    : 'Edit Permission *'}
                </Text>

                <View style={[styles.visChoiceRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      newEditLicense === 'invited' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setNewEditLicense('invited')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <LockIcon
                        size={20}
                        color={newEditLicense === 'invited' ? '#D4AF37' : '#8A9E96'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        newEditLicense === 'invited' &&
                          styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'المشرف والمدعوون' : 'Invited Only'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'أنت ومن تمنحه صلاحية التعديل فقط'
                        : 'Only you and members you grant edit rights'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      newEditLicense === 'everyone' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setNewEditLicense('everyone')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <GlobeIcon
                        size={20}
                        color={
                          newEditLicense === 'everyone' ? '#2DD4BF' : '#8A9E96'
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        newEditLicense === 'everyone' &&
                          styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'تعاوني للجميع' : 'Everyone'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'كل من يرى القائمة يمكنه إضافة وترتيب السور'
                        : 'Anyone who can view may add and reorder Surahs'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryActionButton,
                  (!newTitle.trim() || isCreatingPlaylist) &&
                    styles.primaryActionDisabled,
                ]}
                onPress={handleCreatePlaylistSubmit}
                disabled={!newTitle.trim() || isCreatingPlaylist}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>
                  {isCreatingPlaylist
                    ? lang === 'ar'
                      ? 'جاري الإنشاء...'
                      : 'Creating...'
                    : lang === 'ar'
                      ? 'إنشاء القائمة والبدء بإضافة السور'
                      : 'Create Playlist & Add Surahs'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* ====== DELETE PLAYLIST CONFIRMATION MODAL =============== */}
      {/* ========================================================= */}
      <Modal
        visible={deletingPlaylist !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeletingPlaylist(null)}
      >
        <View style={styles.modalBackdropCenter}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setDeletingPlaylist(null)}
          />

          <View
            style={[styles.deleteConfirmModalBox, { zIndex: 30, elevation: 30 }]}
          >
            <View style={styles.deleteModalIconBox}>
              <TrashIcon size={26} color="#FFFFFF" />
            </View>

            <Text
              style={[styles.deleteModalTitle, { fontFamily: FONTS.tajawal }]}
            >
              {lang === 'ar' ? 'حذف قائمة الاستماع' : 'Delete Playlist'}
            </Text>

            <Text style={styles.deleteModalDesc}>
              {lang === 'ar'
                ? `هل أنت متأكد من رغبتك في حذف قائمة «${deletingPlaylist?.name}» نهائياً؟`
                : `Are you sure you want to permanently delete «${deletingPlaylist?.name}»?`}
            </Text>

            <View style={[styles.unlockButtonsRow, isRtl && styles.rtlRow]}>
              <TouchableOpacity
                style={styles.unlockCancelBtn}
                onPress={() => setDeletingPlaylist(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.unlockCancelBtnText}>
                  {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.deleteConfirmBtn,
                  isDeletingPlaylist && styles.primaryActionDisabled,
                ]}
                onPress={handleConfirmDeletePlaylist}
                disabled={isDeletingPlaylist}
                activeOpacity={0.85}
              >
                <Text style={styles.deleteConfirmBtnText}>
                  {isDeletingPlaylist
                    ? lang === 'ar'
                      ? 'جاري الحذف...'
                      : 'Deleting...'
                    : lang === 'ar'
                      ? 'نعم، حذف'
                      : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* ====== EDIT PLAYLIST MODAL (OWNER ONLY) ================= */}
      {/* ========================================================= */}
      <Modal
        visible={editingPlaylist !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingPlaylist(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setEditingPlaylist(null)}
          />
          <View style={styles.createModalSheet}>
            <View style={styles.sheetHandleBar} />

            <View style={[styles.modalHeaderRow, isRtl && styles.rtlRow]}>
              <Text style={styles.modalTitleText}>
                {lang === 'ar'
                  ? 'تعديل إعدادات القائمة'
                  : 'Edit Playlist Settings'}
              </Text>
              <TouchableOpacity
                onPress={() => setEditingPlaylist(null)}
                style={styles.modalCloseBtn}
              >
                <CloseIcon size={20} color="#8A9E96" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.createModalScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'اسم القائمة *' : 'Playlist Name *'}
                </Text>
                <TextInput
                  style={[
                    styles.textInput,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                    { fontFamily: FONTS.tajawal },
                  ]}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  maxLength={100}
                  placeholder={
                    lang === 'ar' ? 'عنوان القائمة...' : 'Playlist Title...'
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
                  {lang === 'ar'
                    ? 'صلاحية تعديل وإضافة السور *'
                    : 'Edit Permission *'}
                </Text>

                <View style={[styles.visChoiceRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      editLicense === 'invited' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setEditLicense('invited')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <LockIcon
                        size={20}
                        color={editLicense === 'invited' ? '#D4AF37' : '#8A9E96'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        editLicense === 'invited' && styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'المشرف والمدعوون' : 'Invited Only'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'أنت ومن تمنحه صلاحية التعديل فقط'
                        : 'Only owner & allowed members can edit'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      editLicense === 'everyone' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setEditLicense('everyone')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <GlobeIcon
                        size={20}
                        color={
                          editLicense === 'everyone' ? '#2DD4BF' : '#8A9E96'
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        editLicense === 'everyone' && styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'تعاوني للجميع' : 'Everyone'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'كل من يرى القائمة يمكنه إضافة وترتيب السور'
                        : 'Anyone who can view may add & reorder Surahs'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    isRtl ? styles.alignRtlText : styles.alignLtrText,
                  ]}
                >
                  {lang === 'ar' ? 'نوع الخصوصية' : 'Visibility'}
                </Text>

                <View style={[styles.visChoiceRow, isRtl && styles.rtlRow]}>
                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      editVisibility === 'public' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setEditVisibility('public')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <GlobeIcon
                        size={20}
                        color={
                          editVisibility === 'public' ? '#2DD4BF' : '#8A9E96'
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        editVisibility === 'public' &&
                          styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'عامة (Public)' : 'Public'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'متاحة لجميع المستخدمين للاستماع والحفظ'
                        : 'Anyone signed in can listen and save'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.visChoiceCard,
                      editVisibility === 'private' && styles.visChoiceCardActive,
                    ]}
                    onPress={() => setEditVisibility('private')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.visIconBox}>
                      <LockIcon
                        size={20}
                        color={
                          editVisibility === 'private' ? '#D4AF37' : '#8A9E96'
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.visChoiceTitle,
                        editVisibility === 'private' &&
                          styles.visChoiceTitleActive,
                      ]}
                    >
                      {lang === 'ar' ? 'خاصة (Private)' : 'Private'}
                    </Text>
                    <Text style={styles.visChoiceDesc}>
                      {lang === 'ar'
                        ? 'مقصورة على الأعضاء والمدعوين باسم المستخدم'
                        : 'Restricted to invited/joined members'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryActionButton,
                  (!editTitle.trim() || isSavingEdits) &&
                    styles.primaryActionDisabled,
                ]}
                onPress={handleSavePlaylistEdits}
                disabled={!editTitle.trim() || isSavingEdits}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryActionButtonText}>
                  {isSavingEdits
                    ? lang === 'ar'
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : lang === 'ar'
                      ? 'حفظ التعديلات'
                      : 'Save Changes'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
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
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 120,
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

  /* Top Header Bar */
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    marginTop: Platform.OS === 'android' ? 6 : 0,
    gap: 10,
  },
  headerTitles: {
    flex: 1,
    justifyContent: 'center',
  },
  screenTitle: {
    fontFamily: FONTS.tajawalExtraBold || FONTS.tajawalBold || FONTS.tajawal,
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  createPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
    gap: 6,
  },
  createPlaylistBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#0A221C',
  },

  /* Search Bar */
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    backgroundColor: '#133A30',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  searchBarRtl: {
    flexDirection: 'row-reverse',
  },
  searchIconBox: {
    marginHorizontal: 4,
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

  /* Filter Chips */
  categoriesScroll: {
    gap: 8,
    paddingBottom: 18,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#133A30',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  categoryChipActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8A9E96',
  },
  categoryChipTextActive: {
    color: '#0A221C',
  },

  /* Hero Featured Playlist Card */
  heroCard: {
    backgroundColor: '#133A30',
    borderRadius: 22,
    padding: 18,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.4)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  heroCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroBadgePill: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 10,
  },
  heroBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#D4AF37',
    fontWeight: '700',
  },
  heroHeartBtn: {
    padding: 4,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  heroFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroMetaCol: {
    flex: 1,
  },
  heroMetaText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
  },
  heroPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    gap: 6,
  },
  heroPlayBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#0A221C',
  },

  /* Section Title Row */
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitleText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionCountBadge: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    fontWeight: '600',
  },

  /* Playlists List Stack */
  playlistsStack: {
    gap: 12,
  },
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#133A30',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 12,
  },
  playlistCardPlaying: {
    borderColor: '#D4AF37',
    backgroundColor: '#174438',
  },
  playlistIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  masterpieceIconCircle: {
    backgroundColor: 'rgba(212, 175, 55, 0.2)',
  },
  playlistDetailsCol: {
    flex: 1,
  },
  playlistBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  playlistBadgePill: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  playlistBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#D4AF37',
  },
  savedBadgePill: {
    backgroundColor: 'rgba(45, 212, 191, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  savedBadgeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  playlistCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  playlistMetaSmall: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
    fontWeight: '600',
  },
  cardSaveMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0A221C',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSaveMiniBtnActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },
  playlistPlayMiniBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0A221C',
    borderWidth: 1,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistPlayMiniBtnActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },

  loadingOverlayPill: {
    position: 'absolute',
    bottom: 92,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  loadingOverlayText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#0A221C',
  },

  /* Floating Mini Player Bar */
  miniPlayerBar: {
    position: 'absolute',
    bottom: 74,
    left: 14,
    right: 14,
    backgroundColor: '#163E32',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D4AF37',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  miniPlayerInfo: {
    flex: 1,
    marginRight: 8,
  },
  miniPlayerLiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 1,
  },
  pulsingGoldDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D4AF37',
  },
  miniPlayerLiveTag: {
    fontFamily: FONTS.tajawal,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  miniPlayerSurahTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  miniPlayerQari: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
  },
  miniPlayerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniCtrlBtn: {
    padding: 6,
  },
  miniPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCloseBtn: {
    padding: 6,
  },

  /* Modal Backdrop & Sheets */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  playlistDetailsSheet: {
    backgroundColor: '#133A30',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    height: '90%',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  sheetHandleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  detailsHeaderCol: {
    flex: 1,
  },
  detailsBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  detailsDurationText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    fontWeight: '600',
  },
  detailsSheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerActionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  saveTogglePillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#0A221C',
  },
  saveTogglePillBtnActive: {
    backgroundColor: '#D4AF37',
  },
  saveTogglePillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  saveTogglePillTextActive: {
    color: '#0A221C',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Owner Controls & Direct Username Invites Panel */
  ownerSectionWrap: {
    marginBottom: 10,
  },
  adminControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  permToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  permToggleBtnLocked: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
  },
  permToggleBtnActive: {
    backgroundColor: 'rgba(45, 212, 191, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
  },
  permToggleBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  manageInvitesToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  manageInvitesToggleText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#0A221C',
  },
  invitesPanelCard: {
    marginTop: 8,
    backgroundColor: '#0E2821',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  invitesPanelTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4AF37',
    marginBottom: 8,
  },
  inviteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inviteUsernameInput: {
    flex: 1,
    backgroundColor: '#071914',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 38,
    color: '#FFFFFF',
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  inviteCanEditPill: {
    paddingHorizontal: 9,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A221C',
  },
  inviteCanEditPillActive: {
    backgroundColor: 'rgba(45, 212, 191, 0.2)',
    borderColor: '#2DD4BF',
  },
  inviteCanEditText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    fontWeight: '700',
    color: '#8A9E96',
  },
  inviteCanEditTextActive: {
    color: '#2DD4BF',
  },
  inviteAddBtn: {
    paddingHorizontal: 13,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteAddBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#0A221C',
  },
  invitedMembersList: {
    marginTop: 10,
    gap: 6,
  },
  invitedMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0A221C',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  invitedMemberName: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  invitedMemberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberRoleChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  memberRoleChipActive: {
    backgroundColor: 'rgba(45, 212, 191, 0.16)',
  },
  memberRoleChipText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#8A9E96',
  },
  memberRoleChipTextActive: {
    color: '#2DD4BF',
  },

  memberNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 10,
  },
  memberNoticeText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#8A9E96',
    fontWeight: '500',
  },

  detailsActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  playAllActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D4AF37',
    paddingVertical: 9,
    borderRadius: 14,
    gap: 6,
  },
  playAllActionBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#0A221C',
  },
  shuffleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A221C',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D4AF37',
    gap: 6,
  },
  shuffleActionBtnActive: {
    backgroundColor: '#D4AF37',
  },
  shuffleActionBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '600',
    color: '#D4AF37',
  },
  shuffleActionBtnTextActive: {
    color: '#0A221C',
    fontWeight: '700',
  },
  addTrackActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#163E32',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    gap: 6,
  },
  addTrackActionBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4AF37',
  },

  /* Tracks Scroll */
  tracksScrollView: {
    flex: 1,
  },
  tracksScrollContent: {
    paddingBottom: 24,
    gap: 8,
  },
  trackItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E2821',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 10,
  },
  trackItemRowPlaying: {
    borderColor: '#D4AF37',
    backgroundColor: '#14382E',
  },
  trackItemRowDragging: {
    borderColor: '#F0CE63',
    backgroundColor: '#1B4B3D',
    zIndex: 40,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
  },
  dragReorderHintText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  dragHandleTouchZone: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackSubMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trackRiwayahPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
  },
  trackRiwayahPillWarsh: {
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  trackRiwayahPillText: {
    fontFamily: FONTS.tajawal,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  trackRiwayahPillTextWarsh: {
    color: '#F0CE63',
  },
  riwayahPickerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#091E18',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.22)',
    gap: 8,
  },
  riwayahPickerLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#D4E2DC',
  },
  riwayahPillsGroup: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  riwayahChoicePill: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 9,
    backgroundColor: '#0E2921',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  riwayahChoicePillActive: {
    backgroundColor: '#D4AF37',
    borderColor: '#D4AF37',
  },
  riwayahChoiceText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#8A9E96',
  },
  riwayahChoiceTextActive: {
    color: '#0A221C',
  },
  trackIndexBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackIndexBadgePlaying: {
    backgroundColor: '#D4AF37',
  },
  trackIndexText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8A9E96',
  },
  trackIndexTextPlaying: {
    color: '#0A221C',
  },
  trackDetailsCol: {
    flex: 1,
  },
  trackSurahTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  trackSurahTitlePlaying: {
    color: '#D4AF37',
  },
  trackQariName: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#D4AF37',
  },
  trackActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reorderBtnsCol: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  reorderMiniBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  trackDownloadBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackDownloadBtnSaved: {
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
  },
  trackPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0A221C',
    borderWidth: 1,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackPlayBtnPlaying: {
    backgroundColor: '#D4AF37',
  },
  trackDeleteBtn: {
    padding: 5,
  },

  /* Selector Modal Sheet */
  selectorModalSheet: {
    backgroundColor: '#133A30',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    height: '90%',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  modalTitleText: {
    fontFamily: FONTS.tajawal,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  suggestSelectionBanner: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  suggestBannerPill: {
    flex: 1,
    backgroundColor: '#0A221C',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  suggestBannerPillActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#14382E',
  },
  suggestBannerLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#8A9E96',
    fontWeight: '600',
  },
  suggestBannerValue: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4AF37',
    flex: 1,
  },
  suggestTabRow: {
    flexDirection: 'row',
    backgroundColor: '#0A221C',
    borderRadius: 14,
    padding: 4,
    marginBottom: 10,
    gap: 6,
  },
  suggestTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  suggestTabBtnActive: {
    backgroundColor: '#D4AF37',
  },
  suggestTabBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    fontWeight: '700',
    color: '#8A9E96',
  },
  suggestTabBtnTextActive: {
    color: '#0A221C',
  },
  pickerSearchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A221C',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 42,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#FFFFFF',
    height: '100%',
    marginHorizontal: 8,
  },
  pickerListScroll: {
    flex: 1,
    marginBottom: 12,
  },
  pickerListContent: {
    paddingBottom: 8,
    gap: 6,
  },
  pickerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E2821',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 12,
  },
  pickerItemRowSelected: {
    borderColor: '#D4AF37',
    backgroundColor: '#163E32',
  },
  surahNumBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahNumBadgeSelected: {
    backgroundColor: '#D4AF37',
  },
  surahNumText: {
    fontSize: 12,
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
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qariIconBadgeSelected: {
    backgroundColor: '#D4AF37',
  },
  pickerItemTextCol: {
    flex: 1,
  },
  pickerItemPrimary: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  pickerItemPrimarySelected: {
    color: '#D4AF37',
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
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  primaryActionButton: {
    backgroundColor: '#D4AF37',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionButtonText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14,
    fontWeight: '700',
    color: '#0A221C',
  },
  primaryActionDisabled: {
    opacity: 0.5,
  },

  /* Toast Alert */
  toastContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 32,
    alignSelf: 'center',
    backgroundColor: '#D4AF37',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 99999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 12,
  },
  toastText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#0A221C',
    textAlign: 'center',
  },

  /* Badges & Visibility Pills */
  visibilityPillPublic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.28)',
  },
  visibilityPillTextPublic: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  visibilityPillPrivate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.32)',
  },
  visibilityPillTextPrivate: {
    fontFamily: FONTS.tajawal,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#D4AF37',
  },
  cardLockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  cardLockText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#D4AF37',
  },
  cardPublicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(45, 212, 191, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.2)',
  },
  cardPublicText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  cardCollabPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardCollabText: {
    fontFamily: FONTS.tajawal,
    fontSize: 10,
    fontWeight: '600',
    color: '#E0E7E4',
  },

  /* Empty State */
  emptyTracksContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    borderRadius: 18,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  emptyTracksTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 16.5,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyTracksSubtitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#8A9E96',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  emptyTracksAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D4AF37',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
  },
  emptyTracksAddBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#0A221C',
  },

  /* Create & Edit Modal Styles */
  createModalSheet: {
    backgroundColor: '#133A30',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 26,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  createModalScroll: {
    paddingBottom: 24,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D4AF37',
    marginBottom: 7,
  },
  textInput: {
    backgroundColor: '#0A221C',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  visChoiceRow: {
    flexDirection: 'row',
    gap: 10,
  },
  visChoiceCard: {
    flex: 1,
    backgroundColor: '#0A221C',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  visChoiceCardActive: {
    borderColor: '#D4AF37',
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
  },
  visIconBox: {
    marginBottom: 6,
  },
  visChoiceTitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    fontWeight: '700',
    color: '#8A9E96',
    marginBottom: 3,
  },
  visChoiceTitleActive: {
    color: '#D4AF37',
  },
  visChoiceDesc: {
    fontFamily: FONTS.tajawal,
    fontSize: 11,
    color: '#6B8E7C',
    lineHeight: 15,
  },
  codeHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.18)',
  },
  codeHintText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#D4AF37',
    flex: 1,
    lineHeight: 16,
  },

  /* Gesture Tip Row */
  gestureTipRow: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.15)',
  },
  gestureTipText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    color: '#D4AF37',
    fontWeight: '600',
    textAlign: 'center',
  },

  /* Swipeable Playlist Item Styles */
  swipeableContainer: {
    position: 'relative',
    borderRadius: 18,
    marginBottom: 12,
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  swipeActionDeleteFull: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#DC2626',
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    zIndex: 1,
    elevation: 1,
  },
  swipeActionContentLeft: {
    width: 90,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeActionDeleteText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  swipeActionEditFull: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0284C7',
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 1,
    elevation: 1,
  },
  swipeActionContentRight: {
    width: 90,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeEditIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeActionEditText: {
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  swipeableCardFront: {
    zIndex: 5,
    elevation: 4,
    backgroundColor: '#133A30',
    borderRadius: 18,
    overflow: 'hidden',
  },

  /* Delete Confirmation Modal */
  deleteConfirmModalBox: {
    backgroundColor: '#133A30',
    borderRadius: 24,
    padding: 22,
    width: '90%',
    maxWidth: 380,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    alignItems: 'center',
    zIndex: 20,
    elevation: 20,
  },
  deleteModalIconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  deleteModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  deleteModalDesc: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  unlockButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 6,
  },
  unlockCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
  },
  unlockCancelBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  deleteConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmBtnText: {
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
