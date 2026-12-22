import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS } from '../theme/colors';
import { MobileLanguage } from '../i18n/translations';
import {
  FREE_OFFLINE_SURAH_LIMIT,
  MOCK_PREMIUM_PLANS,
  MobilePremiumSubscription,
  PremiumPlanTierId,
  activateMobilePremiumMock,
  cancelMobilePremiumMock,
  getPremiumPlanOptionById,
} from '../services/api';
import {
  CloseIcon,
  CrownProIcon,
  DownloadedCheckIcon,
  SealCheckIcon,
} from './HomeIcons';

export interface PremiumActivationModalProps {
  visible: boolean;
  lang: MobileLanguage;
  userId: string;
  currentSubscription: MobilePremiumSubscription;
  downloadedCount?: number;
  triggerReason?: 'download_limit' | 'manage';
  onClose: () => void;
  onSubscriptionUpdated: (next: MobilePremiumSubscription) => void;
  onOpenOfflineDownloads?: () => void;
}

function formatSubscriptionDate(
  timestampMs: number | null,
  lang: MobileLanguage
): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) {
    return lang === 'ar' ? '—' : '—';
  }
  try {
    return new Date(timestampMs).toLocaleDateString(
      lang === 'ar' ? 'ar-MA' : 'en-US',
      {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }
    );
  } catch {
    return new Date(timestampMs).toISOString().slice(0, 10);
  }
}

export const PremiumActivationModal: React.FC<PremiumActivationModalProps> = ({
  visible,
  lang,
  userId,
  currentSubscription,
  downloadedCount = 0,
  triggerReason = 'manage',
  onClose,
  onSubscriptionUpdated,
  onOpenOfflineDownloads,
}) => {
  const isRtl = lang === 'ar';
  const isCurrentlyActive = currentSubscription.status === 'active';

  const [selectedTier, setSelectedTier] = useState<PremiumPlanTierId>(
    currentSubscription.planId || 'yearly'
  );
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [justActivatedReceipt, setJustActivatedReceipt] =
    useState<MobilePremiumSubscription | null>(null);

  useEffect(() => {
    if (visible) {
      setSelectedTier(currentSubscription.planId || 'yearly');
      setJustActivatedReceipt(null);
      setIsProcessing(false);
    }
  }, [visible, currentSubscription.planId]);

  const activePlanOption = getPremiumPlanOptionById(currentSubscription.planId);
  const selectedPlanOption =
    getPremiumPlanOptionById(selectedTier) || MOCK_PREMIUM_PLANS[1];

  const handleActivatePress = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const updated = await activateMobilePremiumMock(userId, selectedTier);
      setJustActivatedReceipt(updated);
      onSubscriptionUpdated(updated);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelPress = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const downgraded = await cancelMobilePremiumMock(userId);
      setJustActivatedReceipt(null);
      onSubscriptionUpdated(downgraded);
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  const perks =
    lang === 'ar'
      ? [
          'تحميل غير محدود لجميع سور القرآن الكريم (١١٤ سورة)',
          'استماع أوفلاين بجميع القراء وبروايتي حفص عن عاصم وورش عن نافع',
          'تفعيل تجريبي فوري بدون الحاجة لبطاقة بنكية أو دفع حقيقي',
        ]
      : [
          'Unlimited offline Quran recitations across all 114 Surahs',
          'Full offline listening for every reciter in both Hafs & Warsh Riwayat',
          'Instant structured mock activation — no payment card required',
        ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isProcessing) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Top Header */}
          <View style={[styles.headerRow, isRtl && styles.rtlRow]}>
            <View style={[styles.headerBrandRow, isRtl && styles.rtlRow]}>
              <View style={styles.crownBadgeCircle}>
                <CrownProIcon size={20} color="#F0CE63" />
              </View>
              <View style={isRtl ? styles.alignRtl : styles.alignLtr}>
                <Text style={styles.headerTitle}>
                  {lang === 'ar'
                    ? 'عضوية Muslim Room Premium'
                    : 'Muslim Room Premium'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  {isCurrentlyActive
                    ? lang === 'ar'
                      ? 'اشتراكك المميز مفعل حالياً'
                      : 'Your Premium membership is active'
                    : lang === 'ar'
                      ? 'افتح التحميل غير المحدود للتلاوات القرآنية'
                      : 'Unlock unlimited offline Quran recitations'}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.closeIconBtn}
              onPress={onClose}
              disabled={isProcessing}
              activeOpacity={0.75}
            >
              <CloseIcon size={18} color="#8A9E96" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Limit Reached Context Banner */}
            {triggerReason === 'download_limit' && !isCurrentlyActive && (
              <View style={[styles.limitBanner, isRtl && styles.rtlRow]}>
                <CrownProIcon size={18} color="#F0CE63" />
                <View
                  style={[
                    styles.limitBannerTextCol,
                    isRtl ? styles.alignRtl : styles.alignLtr,
                  ]}
                >
                  <Text
                    style={[
                      styles.limitBannerTitle,
                      isRtl ? styles.textRtl : styles.textLtr,
                    ]}
                  >
                    {lang === 'ar'
                      ? `وصلت إلى حد الخطة المجانية (${Math.min(
                          downloadedCount,
                          FREE_OFFLINE_SURAH_LIMIT
                        )}/${FREE_OFFLINE_SURAH_LIMIT} سور)`
                      : `Free Download Limit Reached (${Math.min(
                          downloadedCount,
                          FREE_OFFLINE_SURAH_LIMIT
                        )}/${FREE_OFFLINE_SURAH_LIMIT} Surahs)`}
                  </Text>
                  <Text
                    style={[
                      styles.limitBannerDesc,
                      isRtl ? styles.textRtl : styles.textLtr,
                    ]}
                  >
                    {lang === 'ar'
                      ? 'قم بتفعيل عضوية Premium بالأسفل لتحميل المزيد من التلاوات بدون حدود.'
                      : 'Activate Premium below to download more Quran recitations with no limit.'}
                  </Text>
                </View>
              </View>
            )}

            {/* Receipt Confirmation View right after Activation */}
            {justActivatedReceipt && justActivatedReceipt.status === 'active' ? (
              <View style={styles.receiptCard}>
                <View style={styles.receiptIconWrap}>
                  <SealCheckIcon size={30} color="#2DD4BF" />
                </View>
                <Text style={styles.receiptHeading}>
                  {lang === 'ar'
                    ? 'تم تفعيل عضوية Premium بنجاح!'
                    : 'Premium Activated Successfully!'}
                </Text>
                <Text style={styles.receiptSubheading}>
                  {lang === 'ar'
                    ? 'يمكنك الآن تحميل عدد غير محدود من التلاوات القرآنية للاستماع بدون إنترنت.'
                    : 'You can now download unlimited Quran recitations for offline listening.'}
                </Text>

                <View style={styles.receiptMetaTable}>
                  <View style={[styles.receiptMetaRow, isRtl && styles.rtlRow]}>
                    <Text style={styles.receiptMetaLabel}>
                      {lang === 'ar' ? 'الباقة المفعلة' : 'Selected Plan'}
                    </Text>
                    <Text style={styles.receiptMetaValue}>
                      {activePlanOption
                        ? lang === 'ar'
                          ? activePlanOption.titleAr
                          : activePlanOption.titleEn
                        : selectedPlanOption.titleEn}
                    </Text>
                  </View>

                  <View style={[styles.receiptMetaRow, isRtl && styles.rtlRow]}>
                    <Text style={styles.receiptMetaLabel}>
                      {lang === 'ar' ? 'رمز المرجع (تجريبي)' : 'Mock Reference'}
                    </Text>
                    <Text style={styles.receiptMetaCode}>
                      {justActivatedReceipt.referenceCode || 'QR-MOCK-ACTIVE'}
                    </Text>
                  </View>

                  <View style={[styles.receiptMetaRow, isRtl && styles.rtlRow]}>
                    <Text style={styles.receiptMetaLabel}>
                      {lang === 'ar' ? 'الصلاحية' : 'Validity'}
                    </Text>
                    <Text style={styles.receiptMetaValue}>
                      {justActivatedReceipt.renewsAt === null
                        ? lang === 'ar'
                          ? 'مدى الحياة (دائم)'
                          : 'Lifetime (Never expires)'
                        : lang === 'ar'
                          ? `يتجدد في ${formatSubscriptionDate(
                              justActivatedReceipt.renewsAt,
                              lang
                            )}`
                          : `Valid until ${formatSubscriptionDate(
                              justActivatedReceipt.renewsAt,
                              lang
                            )}`}
                    </Text>
                  </View>

                  <View style={[styles.receiptMetaRow, isRtl && styles.rtlRow]}>
                    <Text style={styles.receiptMetaLabel}>
                      {lang === 'ar' ? 'حالة الدفع' : 'Billing Mode'}
                    </Text>
                    <Text style={styles.receiptMetaFreeTag}>
                      {lang === 'ar'
                        ? 'تفعيل تجريبي (بدون دفع)'
                        : 'Mock Activation ($0 Charged)'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.primaryDoneBtn}
                  onPress={onClose}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryDoneBtnText}>
                    {lang === 'ar'
                      ? 'متابعة لتحميل التلاوات'
                      : 'Continue Downloading Recitations'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* Active Subscription Summary Card (when already subscribed) */}
                {isCurrentlyActive && (
                  <View style={styles.activeSubBox}>
                    <View
                      style={[styles.activeSubTopRow, isRtl && styles.rtlRow]}
                    >
                      <View
                        style={[styles.activePillTag, isRtl && styles.rtlRow]}
                      >
                        <DownloadedCheckIcon size={14} color="#2DD4BF" />
                        <Text style={styles.activePillText}>
                          {lang === 'ar' ? 'مفعل • غير محدود' : 'ACTIVE • UNLIMITED'}
                        </Text>
                      </View>
                      {currentSubscription.referenceCode && (
                        <Text style={styles.activeRefText}>
                          {currentSubscription.referenceCode}
                        </Text>
                      )}
                    </View>

                    <Text
                      style={[
                        styles.activePlanName,
                        isRtl ? styles.textRtl : styles.textLtr,
                      ]}
                    >
                      {activePlanOption
                        ? lang === 'ar'
                          ? activePlanOption.titleAr
                          : activePlanOption.titleEn
                        : lang === 'ar'
                          ? 'عضوية Premium'
                          : 'Premium Plan'}
                    </Text>

                    <Text
                      style={[
                        styles.activePlanMeta,
                        isRtl ? styles.textRtl : styles.textLtr,
                      ]}
                    >
                      {currentSubscription.renewsAt === null
                        ? lang === 'ar'
                          ? 'صلاحية دائمة • تحميل السور مفتوح بالكامل'
                          : 'Lifetime validity • All 114 Surahs unlocked offline'
                        : lang === 'ar'
                          ? `صالح حتى ${formatSubscriptionDate(
                              currentSubscription.renewsAt,
                              lang
                            )} • التلاوات المحملة: ${downloadedCount}`
                          : `Valid through ${formatSubscriptionDate(
                              currentSubscription.renewsAt,
                              lang
                            )} • Downloaded: ${downloadedCount} Surahs`}
                    </Text>
                  </View>
                )}

                {/* Plan Tier Selection Cards */}
                <Text
                  style={[
                    styles.sectionLabel,
                    isRtl ? styles.textRtl : styles.textLtr,
                  ]}
                >
                  {isCurrentlyActive
                    ? lang === 'ar'
                      ? 'تغيير باقة الاشتراك التجريبية'
                      : 'Switch Mock Subscription Tier'
                    : lang === 'ar'
                      ? 'اختر باقة الاشتراك'
                      : 'Choose Your Premium Plan'}
                </Text>

                <View style={styles.plansStack}>
                  {MOCK_PREMIUM_PLANS.map((plan) => {
                    const isSelected = selectedTier === plan.id;
                    const isCurrentPlan =
                      isCurrentlyActive && currentSubscription.planId === plan.id;
                    const badge = lang === 'ar' ? plan.badgeAr : plan.badgeEn;

                    return (
                      <TouchableOpacity
                        key={plan.id}
                        style={[
                          styles.planCard,
                          isSelected && styles.planCardSelected,
                        ]}
                        onPress={() => setSelectedTier(plan.id)}
                        activeOpacity={0.85}
                      >
                        {badge && (
                          <View
                            style={[
                              styles.planBadgeRow,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <View style={styles.planPromoPill}>
                              <Text style={styles.planPromoPillText}>
                                {badge}
                              </Text>
                            </View>
                            {isCurrentPlan && (
                              <Text style={styles.currentTierLabel}>
                                {lang === 'ar' ? 'باقتك الحالية' : 'Current'}
                              </Text>
                            )}
                          </View>
                        )}

                        <View
                          style={[
                            styles.planMainRow,
                            isRtl && styles.rtlRow,
                          ]}
                        >
                          <View
                            style={[
                              styles.planRadioAndTitle,
                              isRtl && styles.rtlRow,
                            ]}
                          >
                            <View
                              style={[
                                styles.radioOuter,
                                isSelected && styles.radioOuterSelected,
                              ]}
                            >
                              {isSelected && <View style={styles.radioInner} />}
                            </View>

                            <View
                              style={[
                                styles.planTextCol,
                                isRtl ? styles.alignRtl : styles.alignLtr,
                              ]}
                            >
                              <Text style={styles.planTitleText}>
                                {lang === 'ar' ? plan.titleAr : plan.titleEn}
                              </Text>
                              <Text
                                style={[
                                  styles.planDescText,
                                  isRtl ? styles.textRtl : styles.textLtr,
                                ]}
                              >
                                {lang === 'ar'
                                  ? plan.descriptionAr
                                  : plan.descriptionEn}
                              </Text>
                            </View>
                          </View>

                          <View
                            style={
                              isRtl ? styles.alignLtr : styles.alignRtl
                            }
                          >
                            <Text style={styles.planPriceText}>
                              {lang === 'ar' ? plan.priceAr : plan.priceEn}
                            </Text>
                            <Text style={styles.planPeriodText}>
                              {lang === 'ar' ? plan.periodAr : plan.periodEn}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Perks Checklist */}
                <View style={styles.perksBox}>
                  {perks.map((perk) => (
                    <View
                      key={perk}
                      style={[styles.perkRow, isRtl && styles.rtlRow]}
                    >
                      <DownloadedCheckIcon size={16} color="#2DD4BF" />
                      <Text
                        style={[
                          styles.perkText,
                          isRtl ? styles.textRtl : styles.textLtr,
                        ]}
                      >
                        {perk}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Mock Payment Notice */}
                <View style={styles.mockNoticeBox}>
                  <Text
                    style={[
                      styles.mockNoticeText,
                      isRtl ? styles.textRtl : styles.textLtr,
                    ]}
                  >
                    {lang === 'ar'
                      ? 'وضع التفعيل التجريبي (Mock Data): الخادم الحالي لا يتطلب بوابة دفع. سيتم تفعيل مميزات Premium فوراً على حسابك مجاناً.'
                      : 'Mock Activation Mode: The backend does not require payment processing. Activating unlocks all Premium download privileges immediately at $0.'}
                  </Text>
                </View>

                {/* Primary Activate / Update Plan CTA */}
                <TouchableOpacity
                  style={[
                    styles.activateBtn,
                    isRtl && styles.rtlRow,
                    isCurrentlyActive &&
                      currentSubscription.planId === selectedTier &&
                      styles.activateBtnDisabled,
                  ]}
                  disabled={
                    isProcessing ||
                    (isCurrentlyActive &&
                      currentSubscription.planId === selectedTier)
                  }
                  onPress={() => void handleActivatePress()}
                  activeOpacity={0.85}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color="#061713" />
                  ) : (
                    <>
                      <CrownProIcon size={17} color="#061713" />
                      <Text style={styles.activateBtnText}>
                        {isCurrentlyActive
                          ? currentSubscription.planId === selectedTier
                            ? lang === 'ar'
                              ? 'هذه الباقة مفعلة حالياً'
                              : 'Current Plan Active'
                            : lang === 'ar'
                              ? `التبديل إلى ${selectedPlanOption.titleAr}`
                              : `Switch to ${selectedPlanOption.titleEn}`
                          : lang === 'ar'
                            ? `تفعيل ${selectedPlanOption.titleAr} (تجريبي)`
                            : `Activate ${selectedPlanOption.titleEn} (Mock)`}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {/* Secondary: Manage Downloads (when hit limit) */}
                {triggerReason === 'download_limit' &&
                  onOpenOfflineDownloads &&
                  !isCurrentlyActive && (
                    <TouchableOpacity
                      style={styles.manageDownloadsBtn}
                      onPress={() => {
                        onClose();
                        onOpenOfflineDownloads();
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.manageDownloadsBtnText}>
                        {lang === 'ar'
                          ? 'إدارة السور المحمّلة حالياً'
                          : 'Manage Existing Downloaded Surahs'}
                      </Text>
                    </TouchableOpacity>
                  )}

                {/* Secondary: Cancel Mock Subscription (when active via mock) */}
                {isCurrentlyActive &&
                  currentSubscription.source !== 'backend' && (
                    <TouchableOpacity
                      style={styles.cancelSubBtn}
                      onPress={() => void handleCancelPress()}
                      disabled={isProcessing}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.cancelSubBtnText}>
                        {lang === 'ar'
                          ? 'إلغاء الاشتراك التجريبي والعودة للخطة المجانية'
                          : 'Cancel Mock Subscription (Revert to Free Plan)'}
                      </Text>
                    </TouchableOpacity>
                  )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 15, 12, 0.86)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.bgSanctuary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingTop: 18,
    paddingBottom: 26,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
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
  textRtl: {
    textAlign: 'right',
  },
  textLtr: {
    textAlign: 'left',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.07)',
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  crownBadgeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#F0CE63',
    fontFamily: FONTS.tajawalBold,
    fontSize: 17,
  },
  headerSubtitle: {
    color: '#9DB5AC',
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: 18,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
  },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    padding: 12,
    borderRadius: 10,
  },
  limitBannerTextCol: {
    flex: 1,
    gap: 2,
  },
  limitBannerTitle: {
    color: '#F0CE63',
    fontFamily: FONTS.tajawalBold,
    fontSize: 13.5,
  },
  limitBannerDesc: {
    color: '#D7E5DF',
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    lineHeight: 18,
  },
  activeSubBox: {
    backgroundColor: 'rgba(45, 212, 191, 0.09)',
    padding: 14,
    borderRadius: 10,
    gap: 6,
  },
  activeSubTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activePillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(45, 212, 191, 0.15)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activePillText: {
    color: '#2DD4BF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 11,
  },
  activeRefText: {
    color: '#8A9E96',
    fontFamily: FONTS.tajawalMedium,
    fontSize: 11.5,
  },
  activePlanName: {
    color: '#FFFFFF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 15.5,
  },
  activePlanMeta: {
    color: '#A9C2B8',
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
  },
  sectionLabel: {
    color: '#C7D8D0',
    fontFamily: FONTS.tajawalBold,
    fontSize: 13.5,
    marginTop: 2,
  },
  plansStack: {
    gap: 9,
  },
  planCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 10,
    padding: 13,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 8,
  },
  planCardSelected: {
    backgroundColor: '#164236',
    borderColor: '#D4AF37',
  },
  planBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planPromoPill: {
    backgroundColor: 'rgba(212, 175, 55, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  planPromoPillText: {
    color: '#F0CE63',
    fontFamily: FONTS.tajawalBold,
    fontSize: 10.5,
  },
  currentTierLabel: {
    color: '#2DD4BF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 11,
  },
  planMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  planRadioAndTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  radioOuter: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.8,
    borderColor: '#6B8E7C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: '#F0CE63',
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#F0CE63',
  },
  planTextCol: {
    flex: 1,
    gap: 2,
  },
  planTitleText: {
    color: '#FFFFFF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 14.5,
  },
  planDescText: {
    color: '#95AEA4',
    fontFamily: FONTS.tajawal,
    fontSize: 12,
    lineHeight: 16.5,
  },
  planPriceText: {
    color: '#F0CE63',
    fontFamily: FONTS.tajawalBold,
    fontSize: 16,
  },
  planPeriodText: {
    color: '#8A9E96',
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
  },
  perksBox: {
    backgroundColor: 'rgba(19, 58, 48, 0.65)',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  perkText: {
    flex: 1,
    color: '#E2ECE8',
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    lineHeight: 18,
  },
  mockNoticeBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    padding: 10,
  },
  mockNoticeText: {
    color: '#9DB5AC',
    fontFamily: FONTS.tajawal,
    fontSize: 11.5,
    lineHeight: 17,
  },
  activateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D4AF37',
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 2,
  },
  activateBtnDisabled: {
    opacity: 0.55,
  },
  activateBtnText: {
    color: '#061713',
    fontFamily: FONTS.tajawalBold,
    fontSize: 14.5,
  },
  manageDownloadsBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  manageDownloadsBtnText: {
    color: '#D7E5DF',
    fontFamily: FONTS.tajawalMedium,
    fontSize: 13.5,
  },
  cancelSubBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  cancelSubBtnText: {
    color: '#F87171',
    fontFamily: FONTS.tajawalMedium,
    fontSize: 12.5,
  },
  receiptCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  receiptIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptHeading: {
    color: '#FFFFFF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 17,
    textAlign: 'center',
  },
  receiptSubheading: {
    color: '#A9C2B8',
    fontFamily: FONTS.tajawal,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  receiptMetaTable: {
    width: '100%',
    backgroundColor: 'rgba(6, 23, 19, 0.5)',
    borderRadius: 10,
    padding: 12,
    gap: 9,
    marginTop: 4,
  },
  receiptMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  receiptMetaLabel: {
    color: '#8A9E96',
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
  },
  receiptMetaValue: {
    color: '#FFFFFF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 12.5,
  },
  receiptMetaCode: {
    color: '#F0CE63',
    fontFamily: FONTS.tajawalBold,
    fontSize: 12.5,
  },
  receiptMetaFreeTag: {
    color: '#2DD4BF',
    fontFamily: FONTS.tajawalBold,
    fontSize: 12.5,
  },
  primaryDoneBtn: {
    width: '100%',
    backgroundColor: '#D4AF37',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryDoneBtnText: {
    color: '#061713',
    fontFamily: FONTS.tajawalBold,
    fontSize: 14.5,
  },
});
