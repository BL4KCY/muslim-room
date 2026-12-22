'use client';

import React, { useEffect, useState } from 'react';
import { Language } from '../i18n/translations';
import { UserProfile } from '../types/quran';
import {
  FREE_WEB_DOWNLOAD_LIMIT,
  WEB_PREMIUM_PLANS,
  WebCurrentUser,
  WebPremiumPlanTierId,
  cancelWebPlan,
  changeWebPlan,
  fetchWebCurrentUser,
  getWebPlanId,
  getWebPremiumPlanById,
  toWebSubscription,
} from '../services/api';

interface PremiumSectionProps {
  lang: Language;
  user: UserProfile;
  onUpdateUser?: (patch: Partial<UserProfile>) => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const PRIMARY_BUTTON =
  'w-full py-3 px-7 rounded-full bg-[#EEECE4] hover:bg-white text-[#061713] font-bold text-sm shadow-md transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
const SECONDARY_BUTTON =
  'w-full py-3 px-5 rounded-full bg-[#133A30] hover:bg-[#194B3E] border border-white/15 text-[#EEECE4] font-bold text-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';

function formatDate(ms: number, lang: Language): string {
  return new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-MA' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export const PremiumSection: React.FC<PremiumSectionProps> = ({
  lang,
  user,
  onUpdateUser,
}) => {
  const tr = (en: string, ar: string) => (lang === 'ar' ? ar : en);

  const [view, setView] = useState<'current' | 'plans'>('current');
  const [selected, setSelected] = useState<WebPremiumPlanTierId | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const isPro = Boolean(user.isPro);
  const startedAt = user.proStartedAt ?? null;
  const endsAt = user.proEndsAt ?? null;
  const planId = getWebPlanId({ isPro, startedAt, endsAt });
  const plan = getWebPremiumPlanById(planId);
  const selectedPlan = getWebPremiumPlanById(selected);
  const daysLeft =
    endsAt === null ? null : Math.max(0, Math.ceil((endsAt - Date.now()) / DAY_MS));
  const downloads = user.downloadCount ?? 0;

  const applyUser = (apiUser: WebCurrentUser) => {
    const sub = toWebSubscription(apiUser);
    onUpdateUser?.({
      isPro: sub.isPro,
      plan: sub.isPro ? 'premium' : 'free',
      proStartedAt: sub.startedAt,
      proEndsAt: sub.endsAt,
      downloadCount: apiUser.download_count,
    });
  };

  // The plan may have expired or changed on another device since sign-in.
  useEffect(() => {
    fetchWebCurrentUser()
      .then(applyUser)
      .catch(() => {
        setMessage({
          ok: false,
          text: tr(
            'Could not refresh your subscription.',
            'تعذر تحديث بيانات اشتراكك.'
          ),
        });
      });
    // Once per visit to this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (action: () => Promise<WebCurrentUser>, successText: string) => {
    if (isBusy) return;
    setIsBusy(true);
    setMessage(null);
    try {
      applyUser(await action());
      setMessage({ ok: true, text: successText });
      setView('current');
    } catch (err) {
      // A switch can fail halfway, so show what the server really has.
      await fetchWebCurrentUser().then(applyUser, () => undefined);
      setMessage({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : tr('Something went wrong.', 'حدث خطأ ما.'),
      });
    } finally {
      setIsBusy(false);
      setIsConfirmingCancel(false);
    }
  };

  const openPlans = () => {
    setSelected(null);
    setMessage(null);
    setIsConfirmingCancel(false);
    setView('plans');
  };

  const notice = message && (
    <div
      role={message.ok ? 'status' : 'alert'}
      className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
        message.ok ? 'bg-[#2DD4BF]/15 text-[#5EEAD4]' : 'bg-red-500/15 text-red-300'
      }`}
    >
      {message.text}
    </div>
  );

  if (view === 'plans') {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setView('current')}
          disabled={isBusy}
          className="text-sm font-bold text-[#9CB2A9] hover:text-white transition cursor-pointer"
        >
          {tr('← Back to my subscription', '→ العودة إلى اشتراكي')}
        </button>

        <h3 className="text-2xl font-extrabold tracking-tight text-white">
          {tr('Choose your plan', 'اختر باقتك')}
        </h3>
        {notice}

        <div className="grid gap-4 md:grid-cols-3">
          {WEB_PREMIUM_PLANS.map((option) => {
            const isCurrent = option.id === planId;
            const isSelected = option.id === selected;
            const badge = lang === 'ar' ? option.badgeAr : option.badgeEn;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                disabled={isCurrent || isBusy}
                onClick={() => setSelected(option.id)}
                className={`flex flex-col items-start gap-3 text-start rounded-3xl border p-5 transition ${
                  isSelected
                    ? 'bg-[#164236] border-[#D4AF37]'
                    : 'bg-[#062319]/90 border-white/10'
                } ${isCurrent ? 'cursor-default' : 'cursor-pointer hover:border-white/30'}`}
              >
                <span className="min-h-[1.5rem]">
                  {(isCurrent || badge) && (
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        isCurrent
                          ? 'bg-teal-500/20 text-[#2dd4bf]'
                          : 'bg-[#D4AF37]/20 text-[#F0CE63]'
                      }`}
                    >
                      {isCurrent ? tr('Current plan', 'باقتك الحالية') : badge}
                    </span>
                  )}
                </span>
                <span className="font-extrabold text-white">
                  {lang === 'ar' ? option.titleAr : option.titleEn}
                </span>
                <span>
                  <span className="text-3xl font-extrabold text-[#F0CE63]">
                    {lang === 'ar' ? option.priceAr : option.priceEn}
                  </span>{' '}
                  <span className="text-xs text-[#9CB2A9]">
                    {lang === 'ar' ? option.periodAr : option.periodEn}
                  </span>
                </span>
                <span className="text-xs text-[#9CB2A9]">
                  {lang === 'ar' ? option.descriptionAr : option.descriptionEn}
                </span>
              </button>
            );
          })}
        </div>

        {isPro && selectedPlan && (
          <p className="rounded-2xl bg-[#D4AF37]/15 px-4 py-3 text-sm text-[#F0CE63]">
            {tr(
              'The new plan starts today and replaces your current one. Any time left on it is not carried over.',
              'تبدأ الباقة الجديدة اليوم وتحل محل الحالية، ولا يتم ترحيل المدة المتبقية.'
            )}
          </p>
        )}

        <button
          type="button"
          disabled={!selected || isBusy}
          onClick={() => {
            if (!selected) return;
            void run(
              () => changeWebPlan(selected, isPro),
              tr('Your subscription has been updated.', 'تم تحديث اشتراكك.')
            );
          }}
          className={PRIMARY_BUTTON}
        >
          {isBusy
            ? tr('Please wait...', 'جاري المعالجة...')
            : selectedPlan
              ? tr(`Confirm ${selectedPlan.titleEn}`, `تأكيد ${selectedPlan.titleAr}`)
              : tr('Select a plan', 'اختر باقة')}
        </button>
        <p className="text-center text-xs text-[#9CB2A9]">
          {tr('No payment is taken yet.', 'لا يتم أي دفع حالياً.')}
        </p>
      </div>
    );
  }

  const rows: [string, string][] = !isPro
    ? [
        [
          tr('Free downloads used', 'التحميلات المجانية المستخدمة'),
          `${Math.min(downloads, FREE_WEB_DOWNLOAD_LIMIT)} / ${FREE_WEB_DOWNLOAD_LIMIT}`,
        ],
      ]
    : [
        ...(startedAt !== null
          ? [[tr('Member since', 'عضو منذ'), formatDate(startedAt, lang)] as [string, string]]
          : []),
        [
          tr('Expires on', 'ينتهي في'),
          endsAt === null ? tr('Never', 'لا ينتهي') : formatDate(endsAt, lang),
        ],
        ...(daysLeft !== null
          ? [[tr('Days left', 'الأيام المتبقية'), String(daysLeft)] as [string, string]]
          : []),
        [tr('Downloads', 'التحميلات'), tr('Unlimited', 'غير محدودة')],
      ];

  return (
    <div className="space-y-5">
      {notice}

      <div className="rounded-3xl bg-[#062319]/90 border border-white/10 p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <span
            className={`inline-block text-xs font-bold px-3 py-1 rounded-full ${
              isPro ? 'bg-teal-500/20 text-[#2dd4bf]' : 'bg-white/10 text-[#C9D6D0]'
            }`}
          >
            {isPro ? tr('Active', 'مفعل') : tr('Free', 'مجاني')}
          </span>
          <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {!isPro
              ? tr('Free Plan', 'الخطة المجانية')
              : plan
                ? tr(plan.titleEn, plan.titleAr)
                : tr('Premium', 'عضوية Premium')}
          </h3>
          {plan && (
            <p className="text-sm text-[#9CB2A9]">
              {tr(`${plan.priceEn} ${plan.periodEn}`, `${plan.priceAr} ${plan.periodAr}`)}
            </p>
          )}
        </div>

        <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[#9CB2A9]">{label}</dt>
              <dd className="font-bold text-white text-end">{value}</dd>
            </div>
          ))}
        </dl>

        {!isPro && (
          <p className="text-sm text-[#E2ECE8]">
            {tr(
              'Upgrade to download all 114 Surahs, from every reciter, in Hafs and Warsh.',
              'قم بالترقية لتحميل جميع السور الـ ١١٤ من كل القراء بروايتي حفص وورش.'
            )}
          </p>
        )}

        <div className="space-y-3">
          <button type="button" onClick={openPlans} disabled={isBusy} className={PRIMARY_BUTTON}>
            {isPro ? tr('Change plan', 'تغيير الباقة') : tr('Upgrade', 'ترقية')}
          </button>

          {isPro && !isConfirmingCancel && (
            <button
              type="button"
              onClick={() => setIsConfirmingCancel(true)}
              className="w-full py-2 text-sm font-semibold text-[#F87171] hover:text-red-300 transition cursor-pointer"
            >
              {tr('Cancel subscription', 'إلغاء الاشتراك')}
            </button>
          )}

          {isPro && isConfirmingCancel && (
            <div className="rounded-2xl bg-red-500/10 border border-red-400/30 p-4 space-y-3">
              <p className="text-sm text-red-200">
                {tr(
                  'Cancel now? You lose Premium immediately, including any time left.',
                  'إلغاء الآن؟ ستفقد العضوية فوراً مع المدة المتبقية.'
                )}
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setIsConfirmingCancel(false)}
                  className={SECONDARY_BUTTON}
                >
                  {tr('Keep my plan', 'الإبقاء على باقتي')}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void run(
                      cancelWebPlan,
                      tr('Your subscription was cancelled.', 'تم إلغاء اشتراكك.')
                    )
                  }
                  className="w-full py-3 px-5 rounded-full bg-red-500/80 hover:bg-red-500 text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
                >
                  {tr('Yes, cancel', 'نعم، إلغاء')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
