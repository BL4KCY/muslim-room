'use client';

import React, { useState } from 'react';
import {
  extractPasswordResetToken,
  requestPasswordResetWeb,
  resetPasswordWeb,
  validatePasswordStrength,
} from '../services/api';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface ForgotPasswordFormProps {
  lang: Language;
  initialEmail?: string;
  initialToken?: string | null;
  onBackToSignIn: () => void;
  onResetComplete: () => void;
}

const inputClass =
  'w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-white font-tajawal text-sm placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37] transition';
const linkClass =
  'bg-transparent border-0 text-[#F0CE63] font-bold underline cursor-pointer font-tajawal text-[0.83rem] px-1 hover:text-[#FFF5CC]';

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({
  lang,
  initialEmail = '',
  initialToken = null,
  onBackToSignIn,
  onResetComplete,
}) => {
  const t = TRANSLATIONS[lang];
  const tr = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const [step, setStep] = useState<'request' | 'reset'>(
    initialToken ? 'reset' : 'request'
  );
  const [email, setEmail] = useState(initialEmail);
  const [tokenOrLink, setTokenOrLink] = useState(initialToken ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const goTo = (next: 'request' | 'reset') => {
    setErrorMessage(null);
    setStep(next);
  };

  const run = async (action: () => Promise<void>) => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await action();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : tr('Unable to connect to authentication server.', 'تعذر الاتصال بخادم المصادقة.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!email.trim().includes('@')) {
      setErrorMessage(t.invalidEmailError);
      return;
    }
    void run(async () => {
      await requestPasswordResetWeb(email);
      setStep('reset');
    });
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const token = extractPasswordResetToken(tokenOrLink);
    if (!token) {
      setErrorMessage(
        tr(
          'Please paste the reset token or link from your email.',
          'يرجى لصق رمز أو رابط الاستعادة من بريدك الإلكتروني.'
        )
      );
      return;
    }
    if (!validatePasswordStrength(newPassword).isValid) {
      setErrorMessage(t.shortPasswordError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(tr('New passwords do not match.', 'كلمتا المرور الجديدتان غير متطابقتين.'));
      return;
    }
    void run(async () => {
      await resetPasswordWeb(token, newPassword);
      onResetComplete();
    });
  };

  return (
    <div className="flex flex-col">
      <h2 className="text-2xl font-extrabold tracking-tight text-[#EEECE4] text-center mb-1.5 font-tajawal">
        {step === 'request'
          ? tr('Forgot password?', 'نسيت كلمة المرور؟')
          : tr('Set a new password', 'تعيين كلمة مرور جديدة')}
      </h2>
      <p className="text-xs text-sage text-center mb-4 font-tajawal" role="status">
        {step === 'request'
          ? tr(
              'Enter your email and we will send you a reset link.',
              'أدخل بريدك الإلكتروني وسنرسل إليك رابط الاستعادة.'
            )
          : initialToken
            ? tr('Choose your new password.', 'اختر كلمة المرور الجديدة.')
            : tr(
                'If an account exists for that email, a reset message was sent. Paste its link or token below.',
                'إذا كان البريد مسجلاً، فقد أرسلنا رسالة الاستعادة. الصق الرابط أو الرمز أدناه.'
              )}
      </p>

      {errorMessage && (
        <div
          className="bg-red-400/15 border border-red-400 text-red-100 rounded-xl p-3 text-sm text-center mb-4 font-tajawal"
          role="alert"
        >
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={step === 'request' ? handleRequest : handleReset}
        className="flex flex-col gap-3.5"
        noValidate
      >
        {step === 'request' ? (
          <input
            key="email"
            type="email"
            className={inputClass}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.emailLabel}
            aria-label={t.emailLabel}
          />
        ) : (
          <>
            {!initialToken && (
              <input
                key="token"
                type="text"
                dir="ltr"
                className={inputClass}
                autoComplete="off"
                value={tokenOrLink}
                onChange={(e) => setTokenOrLink(e.target.value)}
                placeholder={tr('Reset link or token', 'رابط أو رمز الاستعادة')}
                aria-label={tr('Reset link or token', 'رابط أو رمز الاستعادة')}
              />
            )}
            <input
              type="password"
              className={inputClass}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={tr('New password', 'كلمة المرور الجديدة')}
              aria-label={tr('New password', 'كلمة المرور الجديدة')}
            />
            <input
              type="password"
              className={inputClass}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={tr('Confirm new password', 'تأكيد كلمة المرور الجديدة')}
              aria-label={tr('Confirm new password', 'تأكيد كلمة المرور الجديدة')}
            />
          </>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full mt-1.5 bg-[#EEECE4] hover:bg-white text-[#061713] rounded-full py-3 px-7 font-tajawal text-sm font-bold shadow-md cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isSubmitting
            ? tr('Please wait...', 'جاري المعالجة...')
            : step === 'request'
              ? tr('Send reset link', 'إرسال رابط الاستعادة')
              : tr('Change password', 'تغيير كلمة المرور')}
        </button>
      </form>

      <div className="mt-3.5 flex flex-wrap justify-center gap-4">
        {!initialToken && (
          <button
            type="button"
            className={linkClass}
            disabled={isSubmitting}
            onClick={() => goTo(step === 'request' ? 'reset' : 'request')}
          >
            {step === 'request'
              ? tr('I already have a token', 'لدي رمز بالفعل')
              : tr('Use a different email', 'استخدام بريد إلكتروني آخر')}
          </button>
        )}
        {initialToken && errorMessage && (
          <p className="w-full text-center text-xs text-sage font-tajawal">
            {tr(
              'Link expired? Go back to sign in and choose "Forgot password?" again.',
              'انتهت صلاحية الرابط؟ عد لتسجيل الدخول واختر "نسيت كلمة المرور؟" مرة أخرى.'
            )}
          </p>
        )}
        <button type="button" className={linkClass} disabled={isSubmitting} onClick={onBackToSignIn}>
          {t.signInLink}
        </button>
      </div>
    </div>
  );
};
