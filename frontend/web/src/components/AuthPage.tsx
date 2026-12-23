'use client';

import React, { useState } from 'react';
import {
  VERIFICATION_CODE_LENGTH,
  getWebGoogleAuthStartUrl,
  loadWebCustomAvatar,
  loadWebCustomDisplayName,
  loadWebDownloadCount,
  loginWithPasswordWeb,
  maskEmailAddress,
  toWebSubscription,
  registerWebAccount,
  validatePasswordStrength,
  verifyEmailCodeWeb,
} from '../services/api';
import { UserProfile } from '../types/quran';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { quranKareemCalligraphyUrl } from '../data/assets';
import { ForgotPasswordForm } from './ForgotPasswordForm';

interface AuthPageProps {
  lang: Language;
  initialMode?: 'login' | 'signup';
  initialError?: string | null;
  initialResetToken?: string | null;
  onToggleLang: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onBackToLanding?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  lang,
  initialMode = 'login',
  initialError = null,
  initialResetToken = null,
  onToggleLang,
  onAuthenticated,
  onBackToLanding,
}) => {
  const t = TRANSLATIONS[lang];
  const [isSignup, setIsSignup] = useState(initialMode === 'signup');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(
    Boolean(initialResetToken)
  );
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // Email verification step after sign up
  const [pendingVerification, setPendingVerification] = useState<{
    userId: number;
    loginIdentifier: string;
    maskedEmail: string;
  } | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [isVerifiedSuccess, setIsVerifiedSuccess] = useState(false);

  const completeBackendLogin = async (identifier: string, pwd: string) => {
    const currentUser = await loginWithPasswordWeb(identifier, pwd);
    const uid = String(currentUser.id);
    const customName = loadWebCustomDisplayName(uid);
    const customAvatar = loadWebCustomAvatar(uid);
    const backendAvatar =
      typeof currentUser.picture_url === 'string' &&
      currentUser.picture_url.startsWith('https://')
        ? currentUser.picture_url
        : null;
    const sub = toWebSubscription(currentUser);
    const dlCount = loadWebDownloadCount(uid, currentUser.download_count);

    onAuthenticated({
      id: uid,
      displayName: customName || currentUser.username,
      accountUsername: currentUser.username,
      maskedEmail: maskEmailAddress(currentUser.email),
      avatarUrl: customAvatar || backendAvatar,
      isPro: sub.isPro,
      plan: sub.isPro ? 'premium' : 'free',
      proStartedAt: sub.startedAt,
      proEndsAt: sub.endsAt,
      downloadCount: dlCount,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);
    setNoticeMessage(null);

    const trimmedFullName = fullName.trim().replace(/\s+/g, ' ');
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (isSignup) {
      if (!/^[a-zA-Z]{2,30}(?:[ '-][a-zA-Z]{2,30}){1,4}$/.test(trimmedFullName)) {
        setErrorMessage(
          lang === 'ar'
            ? 'يرجى إدخال الاسم الأول والعائلة بالحروف اللاتينية (مثال: Hamid Sgalo).'
            : 'Please enter your first and last name (letters only, e.g. Hamid Sgalo).'
        );
        return;
      }
      if (!/^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(trimmedUsername)) {
        setErrorMessage(
          lang === 'ar'
            ? 'يجب أن يتكون اسم المستخدم من 3 إلى 20 حرفاً أو رقماً بدون مسافات.'
            : 'Username must be 3–20 characters (letters, numbers, or _, no spaces).'
        );
        return;
      }
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setErrorMessage(t.invalidEmailError);
        return;
      }
    } else if (!trimmedEmail) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.'
          : 'Please enter your username or email address.'
      );
      return;
    }

    const pwdValidation = validatePasswordStrength(password);
    if (!pwdValidation.isValid) {
      setErrorMessage(t.shortPasswordError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (isSignup) {
        const reg = await registerWebAccount({
          fullname: trimmedFullName,
          username: trimmedUsername,
          email: trimmedEmail,
          password,
        });
        setVerificationCode('');
        setIsVerifiedSuccess(false);
        setPendingVerification({
          userId: reg.user_id,
          loginIdentifier: trimmedUsername,
          maskedEmail: maskEmailAddress(trimmedEmail),
        });
        return;
      }

      await completeBackendLogin(trimmedEmail, password);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر الاتصال بخادم المصادقة.'
            : 'Unable to connect to authentication server.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerification || isSubmitting || isVerifiedSuccess) return;
    setErrorMessage(null);

    const cleanCode = verificationCode.replace(/\D/g, '');
    if (cleanCode.length !== VERIFICATION_CODE_LENGTH) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى إدخال رمز التحقق المكون من 8 أرقام كاملاً.'
          : 'Please enter the full 8-digit verification code.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyEmailCodeWeb(pendingVerification.userId, cleanCode);
      setIsVerifiedSuccess(true);
      try {
        await completeBackendLogin(pendingVerification.loginIdentifier, password);
        setPassword('');
      } catch {
        setPendingVerification(null);
        setIsSignup(false);
        setEmail(pendingVerification.loginIdentifier);
        setPassword('');
        setErrorMessage(
          lang === 'ar'
            ? 'تم تأكيد بريدك بنجاح! يرجى تسجيل الدخول للمتابعة.'
            : 'Your email is verified! Please sign in to continue.'
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'رمز التحقق غير صحيح أو منتهي الصلاحية.'
            : 'Invalid or expired verification code.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    if (typeof window !== 'undefined' && !isSubmitting) {
      window.location.href = getWebGoogleAuthStartUrl();
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden p-6 bg-gradient-to-b from-[#113D30] via-[#09241C] to-[#04120E] font-tajawal text-ivory"
      dir={t.dir}
    >
      {/* Main Centered Stage */}
      <main className="relative z-10 w-full max-w-[440px] flex flex-col items-center gap-6">
        {/* Big Illuminated Golden Quran Icon & App Title */}
        <div className="flex items-center justify-center gap-4 mb-1">
          <div
            className="flex items-center justify-center drop-shadow-[0_6px_18px_rgba(212,175,55,0.4)]"
            aria-hidden="true"
          >
            <svg
              width="68"
              height="76"
              viewBox="0 0 66 74"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="mushaf-gold" x1="0" y1="0" x2="66" y2="74">
                  <stop offset="0%" stopColor="#FFE89E" />
                  <stop offset="50%" stopColor="#D4AF37" />
                  <stop offset="100%" stopColor="#9A7418" />
                </linearGradient>
              </defs>
              <rect
                x="8"
                y="6"
                width="50"
                height="58"
                rx="6"
                fill="url(#mushaf-gold)"
                stroke="#FFF3C4"
                strokeWidth="1.5"
              />
              <rect
                x="13"
                y="11"
                width="40"
                height="46"
                rx="3"
                stroke="#071B15"
                strokeOpacity="0.7"
                strokeWidth="1.3"
              />
              <image
                href={quranKareemCalligraphyUrl}
                x="16"
                y="16"
                width="34"
                height="34"
                preserveAspectRatio="xMidYMid meet"
              />
              <path
                d="M10 60 C10 57 14 57 16 57 L56 57 L56 64 L14 64 C11 64 10 62 10 60 Z"
                fill="#0A231C"
                stroke="#E5C158"
                strokeWidth="1.3"
              />
              <path d="M18 63 L18 71 L22 68 L26 71 L26 63 Z" fill="#E5C158" />
            </svg>
          </div>

          <h1 className="font-tajawal text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white m-0">
            {t.appName}
          </h1>
        </div>

        {/* Emerald panel: Login / Signup / Email Verification Card */}
        <div className="w-full bg-[#062319]/90 backdrop-blur-md border border-white/10 rounded-3xl px-7 pt-6 pb-7 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
          {pendingVerification ? (
            <div className="flex flex-col">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#EEECE4] text-center mb-1.5 font-tajawal">
                {lang === 'ar' ? 'تأكيد البريد الإلكتروني' : 'Verify your email'}
              </h2>
              <p className="text-xs text-sage text-center mb-1 font-tajawal">
                {lang === 'ar'
                  ? 'أرسلنا رمز تحقق مكوّناً من 8 أرقام إلى'
                  : 'We sent an 8-digit verification code to'}
              </p>
              <p className="text-sm font-bold text-ivory text-center mb-4 font-tajawal" dir="ltr">
                {pendingVerification.maskedEmail}
              </p>

              {errorMessage && (
                <div
                  className="bg-red-400/15 border border-red-400 text-red-100 rounded-xl p-3 text-sm text-center mb-4 font-tajawal"
                  role="alert"
                >
                  {errorMessage}
                </div>
              )}

              {isVerifiedSuccess && (
                <div
                  className="bg-teal-400/15 border border-teal-400 text-teal-100 rounded-xl p-3 text-sm text-center mb-4 font-tajawal"
                  role="status"
                >
                  {lang === 'ar'
                    ? 'تم تأكيد بريدك! جاري تسجيل الدخول...'
                    : 'Email verified! Signing you in...'}
                </div>
              )}

              <form onSubmit={handleVerifySubmit} className="flex flex-col gap-4" noValidate>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  dir="ltr"
                  maxLength={VERIFICATION_CODE_LENGTH}
                  value={verificationCode}
                  onChange={(e) => {
                    setVerificationCode(
                      e.target.value.replace(/\D/g, '').slice(0, VERIFICATION_CODE_LENGTH)
                    );
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="12345678"
                  aria-label={lang === 'ar' ? 'رمز التحقق' : 'Verification code'}
                  className="w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-center tracking-[0.45em] font-mono text-lg font-bold text-white placeholder:text-white/30 focus:outline-none focus:border-[#D4AF37] transition"
                />

                <button
                  type="submit"
                  disabled={isSubmitting || isVerifiedSuccess}
                  className="w-full bg-[#EEECE4] hover:bg-white text-[#061713] rounded-full py-3 px-7 font-tajawal text-sm font-bold shadow-md cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting
                    ? lang === 'ar'
                      ? 'جاري التحقق...'
                      : 'Verifying...'
                    : lang === 'ar'
                      ? 'تأكيد ومتابعة'
                      : 'Verify & Continue'}
                </button>
              </form>

              <p className="text-[0.78rem] text-sage/80 text-center mt-3.5 font-tajawal">
                {lang === 'ar'
                  ? 'يمكنك أيضاً الضغط على رابط التفعيل في البريد الإلكتروني ثم تسجيل الدخول.'
                  : 'You can also click the verification link in the email, then sign in.'}
              </p>

              <div className="mt-3 text-center">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setPendingVerification(null);
                    setErrorMessage(null);
                  }}
                  className="bg-transparent border-0 text-[#F0CE63] font-bold underline cursor-pointer font-tajawal text-[0.83rem] px-1 hover:text-[#FFF5CC]"
                >
                  {lang === 'ar' ? 'استخدام بريد إلكتروني آخر' : 'Use a different email'}
                </button>
              </div>
            </div>
          ) : isForgotPassword ? (
            <ForgotPasswordForm
              lang={lang}
              initialEmail={email.includes('@') ? email.trim() : ''}
              initialToken={initialResetToken}
              onBackToSignIn={() => setIsForgotPassword(false)}
              onResetComplete={() => {
                setIsForgotPassword(false);
                setPassword('');
                setNoticeMessage(
                  lang === 'ar'
                    ? 'تم تغيير كلمة المرور. يرجى تسجيل الدخول.'
                    : 'Password changed. Please sign in.'
                );
              }}
            />
          ) : (
            <>
              {/* Top Mode Tabs */}
              <div className="grid grid-cols-2 border-b border-white/10 mb-5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignup}
                  className={`bg-transparent border-0 border-b-2 py-2.5 px-2 font-tajawal text-[0.95rem] cursor-pointer transition ${
                    !isSignup
                      ? 'text-ivory font-bold border-[#F0CE63]'
                      : 'text-sage font-medium border-transparent hover:text-ivory'
                  }`}
                  onClick={() => {
                    setIsSignup(false);
                    setErrorMessage(null);
                  }}
                >
                  {t.loginTitle}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignup}
                  className={`bg-transparent border-0 border-b-2 py-2.5 px-2 font-tajawal text-[0.95rem] cursor-pointer transition ${
                    isSignup
                      ? 'text-ivory font-bold border-[#F0CE63]'
                      : 'text-sage font-medium border-transparent hover:text-ivory'
                  }`}
                  onClick={() => {
                    setIsSignup(true);
                    setErrorMessage(null);
                    setNoticeMessage(null);
                  }}
                >
                  {t.signupTitle}
                </button>
              </div>

              {errorMessage && (
                <div
                  className="bg-red-400/15 border border-red-400 text-red-100 rounded-xl p-3 text-sm text-center mb-4 font-tajawal"
                  role="alert"
                >
                  {errorMessage}
                </div>
              )}

              {noticeMessage && (
                <div
                  className="bg-teal-400/15 border border-teal-400 text-teal-100 rounded-xl p-3 text-sm text-center mb-4 font-tajawal"
                  role="status"
                >
                  {noticeMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
                {isSignup && (
                  <>
                    <input
                      type="text"
                      className="w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-white font-tajawal text-sm placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37] transition"
                      required
                      maxLength={60}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'الاسم الكامل (مثال: Hamid Sgalo)'
                          : 'Full Name (e.g. Hamid Sgalo)'
                      }
                    />
                    <input
                      type="text"
                      className="w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-white font-tajawal text-sm placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37] transition"
                      required
                      maxLength={20}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={lang === 'ar' ? 'اسم المستخدم' : 'Username'}
                    />
                  </>
                )}

                <input
                  type={isSignup ? 'email' : 'text'}
                  className="w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-white font-tajawal text-sm placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37] transition"
                  required
                  autoComplete={isSignup ? 'email' : 'username'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    isSignup
                      ? t.emailLabel
                      : lang === 'ar'
                        ? 'اسم المستخدم أو البريد الإلكتروني'
                        : 'Username or Email Address'
                  }
                />

                <input
                  type="password"
                  className="w-full bg-white/10 border border-white/15 rounded-full px-5 py-3 text-white font-tajawal text-sm placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37] transition"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordLabel}
                />

                {!isSignup && (
                  <button
                    type="button"
                    className="self-end bg-transparent border-0 text-[#F0CE63] underline cursor-pointer font-tajawal text-[0.83rem] px-1 hover:text-[#FFF5CC]"
                    onClick={() => {
                      setErrorMessage(null);
                      setNoticeMessage(null);
                      setIsForgotPassword(true);
                    }}
                  >
                    {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full mt-1.5 bg-[#EEECE4] hover:bg-white text-[#061713] rounded-full py-3 px-7 font-tajawal text-sm font-bold shadow-md cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting
                    ? lang === 'ar'
                      ? 'جاري المعالجة...'
                      : 'Please wait...'
                    : isSignup
                      ? t.signupBtn
                      : t.loginBtn}
                </button>
              </form>

              {/* Bottom prompt under the button */}
              <div className="mt-3.5 text-center text-[0.83rem] text-sage font-tajawal">
                <span>{isSignup ? t.haveAccountPrompt : t.noAccountPrompt}</span>{' '}
                <button
                  type="button"
                  className="bg-transparent border-0 text-[#F0CE63] font-bold underline cursor-pointer font-tajawal text-[0.83rem] px-1 hover:text-[#FFF5CC]"
                  onClick={() => {
                    setIsSignup(!isSignup);
                    setErrorMessage(null);
                  }}
                >
                  {isSignup ? t.signInLink : t.createAccountLink}
                </button>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3 my-4 text-sage text-[0.76rem] font-tajawal before:content-[''] before:flex-1 before:h-px before:bg-white/10 after:content-[''] after:flex-1 after:h-px after:bg-white/10">
                <span>{t.orContinue}</span>
              </div>

              {/* Single Google Login Pill Button (secondary style + gold logo) */}
              <button
                type="button"
                className="w-full bg-[#133A30] hover:bg-[#194B3E] border border-white/15 text-[#EEECE4] rounded-full py-3 px-5 font-tajawal text-sm font-bold flex items-center justify-center gap-3 cursor-pointer transition"
                onClick={handleGoogleLogin}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <defs>
                    <linearGradient id="google-gold-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FFE89E" />
                      <stop offset="55%" stopColor="#D4AF37" />
                      <stop offset="100%" stopColor="#9A7418" />
                    </linearGradient>
                  </defs>
                  <path
                    fill="url(#google-gold-grad)"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>{t.googleBtn}</span>
              </button>
            </>
          )}
        </div>

        {/* Bottom Circular Language Switcher: "ض" for Arabic, "eng" for English */}
        <div className="flex flex-col items-center gap-3 mt-1">
          {onBackToLanding && (
            <button
              type="button"
              className="bg-transparent border-0 text-sage hover:text-[#F0CE63] text-sm font-tajawal cursor-pointer transition"
              onClick={onBackToLanding}
            >
              {t.backToLanding}
            </button>
          )}
          <button
            type="button"
            className="w-10 h-10 rounded-full bg-[#133A30] hover:bg-[#1B5243] border border-white/10 text-white font-tajawal text-xs font-bold flex items-center justify-center cursor-pointer transition"
            onClick={onToggleLang}
            title={lang === 'en' ? 'Switch to Arabic (العربية)' : 'Switch to English'}
          >
            {lang === 'en' ? 'ض' : 'eng'}
          </button>
        </div>
      </main>
    </div>
  );
};
