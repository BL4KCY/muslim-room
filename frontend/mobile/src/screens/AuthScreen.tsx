import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { FONTS } from '../theme/colors';
import { MushafEmblem } from '../components/MushafEmblem';
import {
  maskEmailMobile,
  buildMobileHeaders,
  getMobileApiBaseUrl,
  extractMobileApiError,
  isMobileNetworkOfflineError,
  loadMobileCustomDisplayName,
  loginMobile,
  mobileFetch,
  reportMobileConnectionState,
  requestMobileForgotPasswordByEmail,
  saveMobileBackendDownloadCount,
  signInWithGoogleMobile,
  submitMobilePasswordReset,
} from '../services/api';
import { VerifyEmailScreen } from './VerifyEmailScreen';
import {
  MobileLanguage,
  MOBILE_TRANSLATIONS,
} from '../i18n/translations';

//=========================== IMPORTS  ===================================

export interface MobileUser {
  id: string;
  displayName: string;
  maskedEmail: string;
  pictureUrl?: string | null;
  isPro?: boolean;
  downloadCount?: number;
}

interface AuthScreenProps {
  lang: MobileLanguage;
  sessionExpired: boolean;
  onToggleLang: () => void;
  onLoginSuccess: (user: MobileUser) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  sessionExpired,
  onToggleLang,
  onLoginSuccess,
}) => {
  const t = MOBILE_TRANSLATIONS[lang];
  const [isSignup, setIsSignup] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(
    sessionExpired ? t.sessionExpired : null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [pendingVerification, setPendingVerification] = useState<{
    userId: number;
    username: string;
    maskedEmail: string;
  } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Forgot Password flow state ('none' | 'requestEmail' | 'confirmToken')
  const [forgotStep, setForgotStep] = useState<
    'none' | 'requestEmail' | 'confirmToken'
  >('none');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
  const [resetTokenOrLink, setResetTokenOrLink] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [isForgotSubmitting, setIsForgotSubmitting] = useState(false);

  const handleSubmit = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const trimmedFullName = fullName.trim().replace(/\s+/g, ' ');
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (isSignup) {
      if (!/^[a-zA-Z]{2,30}(?:[ '-][a-zA-Z]{2,30}){1,4}$/.test(trimmedFullName)) {
        setErrorMessage(t.invalidFullNameError);
        return;
      }
      if (!/^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(trimmedUsername)) {
        setErrorMessage(t.invalidUsernameError);
        return;
      }
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setErrorMessage(t.invalidEmailError);
        return;
      }
    } else if (!trimmedUsername) {
      setErrorMessage(t.missingLoginIdentifierError);
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setErrorMessage(t.shortPasswordError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (isSignup) {
        const regRes = await mobileFetch(`${getMobileApiBaseUrl()}/auth/register`, {
          method: 'POST',
          headers: buildMobileHeaders(),
          body: JSON.stringify({
            fullname: trimmedFullName,
            username: trimmedUsername,
            email: trimmedEmail,
            password,
          }),
        });
        const regData = await regRes.json().catch(() => null);
        if (!regRes.ok) {
          throw new Error(
            extractMobileApiError(regData, `Registration failed (HTTP ${regRes.status})`)
          );
        }
        const userId = Number(regData?.user_id);
        if (!Number.isInteger(userId) || userId <= 0) {
          throw new Error('Registration succeeded but no user ID was returned.');
        }
        // Account created but unverified: go to the email verification screen.
        setPendingVerification({
          userId,
          username: trimmedUsername,
          maskedEmail: maskEmailMobile(trimmedEmail),
        });
        return;
      }

      await completeLogin(trimmedUsername, password);
    } catch (err) {
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to connect to authentication server.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const completeLogin = async (username: string, pwd: string) => {
    const currentUser = await loginMobile(username, pwd);
    const uid = String(currentUser.id);
    const customName = await loadMobileCustomDisplayName(uid);
    const dlCount =
      typeof currentUser.download_count === 'number' &&
      Number.isInteger(currentUser.download_count) &&
      currentUser.download_count >= 0
        ? currentUser.download_count
        : 0;
    await saveMobileBackendDownloadCount(uid, dlCount);
    onLoginSuccess({
      id: uid,
      displayName: customName || currentUser.username,
      maskedEmail: maskEmailMobile(currentUser.email),
      pictureUrl:
        typeof currentUser.picture_url === 'string' &&
        currentUser.picture_url.startsWith('https://')
          ? currentUser.picture_url
          : null,
      downloadCount: dlCount,
      isPro: Boolean(
        currentUser.is_pro ||
          currentUser.plan === 'pro' ||
          currentUser.plan === 'premium'
      ),
    });
  };

  const handleVerified = async () => {
    if (!pendingVerification) return;
    try {
      await completeLogin(pendingVerification.username, password);
      setPassword('');
    } catch {
      // Email is verified; fall back to the sign-in form.
      setPendingVerification(null);
      setIsSignup(false);
      setPassword('');
      setErrorMessage(t.verifyLoginFailed);
    }
  };

  const handleGoogleLogin = async () => {
    if (isSubmitting || isGoogleSubmitting) return;
    setErrorMessage(null);
    setIsGoogleSubmitting(true);
    try {
      const currentUser = await signInWithGoogleMobile();
      if (!currentUser) return;
      const uid = String(currentUser.id);
      const customName = await loadMobileCustomDisplayName(uid);
      const dlCount =
        typeof currentUser.download_count === 'number' &&
        Number.isInteger(currentUser.download_count) &&
        currentUser.download_count >= 0
          ? currentUser.download_count
          : 0;
      await saveMobileBackendDownloadCount(uid, dlCount);
      onLoginSuccess({
        id: uid,
        displayName: customName || currentUser.username,
        maskedEmail: maskEmailMobile(currentUser.email),
        pictureUrl:
          typeof currentUser.picture_url === 'string' &&
          currentUser.picture_url.startsWith('https://')
            ? currentUser.picture_url
            : null,
        downloadCount: dlCount,
        isPro: Boolean(
          currentUser.is_pro ||
            currentUser.plan === 'pro' ||
            currentUser.plan === 'premium'
        ),
      });
    } catch (err) {
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إكمال تسجيل الدخول عبر Google.'
            : 'Google sign-in could not be completed.';
      setErrorMessage(msg);
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleRequestForgotEmail = async () => {
    if (isForgotSubmitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = forgotEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage(t.invalidEmailError);
      return;
    }

    setIsForgotSubmitting(true);
    try {
      const { maskedEmail } =
        await requestMobileForgotPasswordByEmail(trimmedEmail);
      setForgotMaskedEmail(maskedEmail);
      setForgotStep('confirmToken');
      setSuccessMessage(
        lang === 'ar'
          ? `إذا كان البريد مسجلاً، فقد أرسلنا رمز الاستعادة إلى ${maskedEmail}.`
          : `If an account exists for ${maskedEmail}, a reset token was sent.`
      );
    } catch (err) {
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إرسال طلب استعادة كلمة المرور.'
            : 'Could not send password reset request.'
      );
    } finally {
      setIsForgotSubmitting(false);
    }
  };

  const handleConfirmForgotReset = async () => {
    if (isForgotSubmitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!resetTokenOrLink.trim()) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى لصق رمز الاستعادة من بريدك الإلكتروني.'
          : 'Please paste the reset token from your email.'
      );
      return;
    }
    if (resetNewPassword.length < 8 || resetNewPassword.length > 128) {
      setErrorMessage(t.shortPasswordError);
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setErrorMessage(
        lang === 'ar'
          ? 'كلمتا المرور الجديدتان غير متطابقتين.'
          : 'New passwords do not match.'
      );
      return;
    }

    setIsForgotSubmitting(true);
    try {
      await submitMobilePasswordReset(resetTokenOrLink, resetNewPassword);
      setForgotStep('none');
      setResetTokenOrLink('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setIsSignup(false);
      setPassword('');
      setSuccessMessage(
        lang === 'ar'
          ? 'تم تعيين كلمة المرور الجديدة بنجاح! يمكنك تسجيل الدخول الآن.'
          : 'Your password has been reset! Please sign in with your new password.'
      );
    } catch (err) {
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'رمز الاستعادة غير صالح أو منتهي الصلاحية.'
            : 'Invalid or expired reset token.'
      );
    } finally {
      setIsForgotSubmitting(false);
    }
  };

  if (pendingVerification) {
    return (
      <VerifyEmailScreen
        lang={lang}
        userId={pendingVerification.userId}
        maskedEmail={pendingVerification.maskedEmail}
        onToggleLang={onToggleLang}
        onVerified={handleVerified}
        onBack={() => {
          setPendingVerification(null);
          setIsSignup(true);
          setErrorMessage(null);
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top: Authentic Mushaf Emblem Icon Matching Website */}
        <View style={styles.topLogoWrap}>
          <MushafEmblem />
        </View>

        {/* Clean Website Brand Title & Subtitle with Exact Font and Styling */}
        <View style={styles.headerTextBlock}>
          <Text
            style={[
              styles.appNameTitle,
              { fontFamily: FONTS.tajawal },
            ]}
          >
            {t.appName}
          </Text>
          <Text
            style={[
              styles.subtleTagline,
              { fontFamily: FONTS.tajawal },
            ]}
          >
            {forgotStep !== 'none'
              ? lang === 'ar'
                ? 'استعادة كلمة المرور لحسابك'
                : 'Reset your account password'
              : isSignup
                ? t.signupSubtitle
                : t.loginSubtitle}
          </Text>
        </View>

        {errorMessage && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {successMessage && (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        )}

        {forgotStep !== 'none' ? (
          <View style={styles.formSection}>
            {forgotStep === 'requestEmail' ? (
              <>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={[styles.input, t.isRtl && styles.rtlInput]}
                    value={forgotEmail}
                    onChangeText={setForgotEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={t.emailLabel}
                    placeholderTextColor="#6B857B"
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.solidGoldButton,
                    isForgotSubmitting && { opacity: 0.65 },
                  ]}
                  onPress={() => void handleRequestForgotEmail()}
                  disabled={isForgotSubmitting}
                  activeOpacity={0.88}
                >
                  <Text style={styles.solidGoldButtonText}>
                    {isForgotSubmitting
                      ? lang === 'ar'
                        ? 'جاري الإرسال...'
                        : 'Sending...'
                      : lang === 'ar'
                        ? 'إرسال رمز استعادة كلمة المرور'
                        : 'Send Password Reset Code'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.forgotInlineBtn}
                  onPress={() => {
                    setErrorMessage(null);
                    setSuccessMessage(null);
                    setForgotStep('confirmToken');
                  }}
                >
                  <Text style={styles.switchLinkText}>
                    {lang === 'ar'
                      ? 'لديّ رمز الاستعادة بالفعل'
                      : 'I already have a reset token'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {forgotMaskedEmail ? (
                  <Text style={styles.forgotHintText}>
                    {lang === 'ar'
                      ? `تحقق من بريدك (${forgotMaskedEmail}) والصق رمز الاستعادة بالأسفل (صالح لمدة 15 دقيقة).`
                      : `Check ${forgotMaskedEmail} and paste the reset token below (valid for 15 minutes).`}
                  </Text>
                ) : null}

                <View style={styles.inputWrap}>
                  <TextInput
                    style={[styles.input, t.isRtl && styles.rtlInput]}
                    value={resetTokenOrLink}
                    onChangeText={setResetTokenOrLink}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={
                      lang === 'ar'
                        ? 'رمز الاستعادة من البريد'
                        : 'Reset token from email'
                    }
                    placeholderTextColor="#6B857B"
                  />
                </View>

                <View style={styles.inputWrap}>
                  <TextInput
                    style={[styles.input, t.isRtl && styles.rtlInput]}
                    value={resetNewPassword}
                    onChangeText={setResetNewPassword}
                    secureTextEntry
                    placeholder={
                      lang === 'ar'
                        ? 'كلمة المرور الجديدة (8 أحرف على الأقل)'
                        : 'New password (min 8 characters)'
                    }
                    placeholderTextColor="#6B857B"
                  />
                </View>

                <View style={styles.inputWrap}>
                  <TextInput
                    style={[styles.input, t.isRtl && styles.rtlInput]}
                    value={resetConfirmPassword}
                    onChangeText={setResetConfirmPassword}
                    secureTextEntry
                    placeholder={
                      lang === 'ar'
                        ? 'تأكيد كلمة المرور الجديدة'
                        : 'Confirm new password'
                    }
                    placeholderTextColor="#6B857B"
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.solidGoldButton,
                    isForgotSubmitting && { opacity: 0.65 },
                  ]}
                  onPress={() => void handleConfirmForgotReset()}
                  disabled={isForgotSubmitting}
                  activeOpacity={0.88}
                >
                  <Text style={styles.solidGoldButtonText}>
                    {isForgotSubmitting
                      ? lang === 'ar'
                        ? 'جاري التحديث...'
                        : 'Updating...'
                      : lang === 'ar'
                        ? 'تعيين كلمة المرور الجديدة'
                        : 'Reset Password'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.forgotInlineBtn}
                  onPress={() => {
                    setErrorMessage(null);
                    setSuccessMessage(null);
                    setForgotStep('requestEmail');
                  }}
                >
                  <Text style={styles.switchPromptText}>
                    {lang === 'ar'
                      ? 'إعادة إرسال الرمز إلى البريد الإلكتروني'
                      : 'Resend reset email'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            <View style={styles.switchRow}>
              <TouchableOpacity
                onPress={() => {
                  setForgotStep('none');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
              >
                <Text style={styles.switchLinkText}>
                  {lang === 'ar'
                    ? 'العودة إلى تسجيل الدخول'
                    : 'Back to Sign In'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
        {/* Center: Clean Flat Input Fields with Breathing Room */}
        <View style={styles.formSection}>
          {isSignup && (
            <View style={styles.inputWrap}>
              <TextInput
                style={[styles.input, t.isRtl && styles.rtlInput]}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
                placeholder={t.nameLabel}
                placeholderTextColor="#6B857B"
                maxLength={60}
              />
            </View>
          )}

          <View style={styles.inputWrap}>
            <TextInput
              style={[styles.input, t.isRtl && styles.rtlInput]}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={isSignup ? 'default' : 'email-address'}
              placeholder={isSignup ? t.usernameLabel : t.loginIdentifierLabel}
              placeholderTextColor="#6B857B"
              maxLength={isSignup ? 20 : 254}
            />
          </View>

          {isSignup && (
            <View style={styles.inputWrap}>
              <TextInput
                style={[styles.input, t.isRtl && styles.rtlInput]}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={t.emailLabel}
                placeholderTextColor="#6B857B"
              />
            </View>
          )}

          <View style={styles.inputWrap}>
            <TextInput
              style={[styles.input, t.isRtl && styles.rtlInput]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder={t.passwordLabel}
              placeholderTextColor="#6B857B"
            />
          </View>

          {!isSignup && (
            <View
              style={[
                styles.forgotRow,
                t.isRtl ? styles.forgotRowRtl : styles.forgotRowLtr,
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setForgotEmail(email.trim());
                  setForgotStep('requestEmail');
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.forgotLinkText}>
                  {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Action: Single Solid Gold Button with Clean Typography */}
          <TouchableOpacity
            style={[styles.solidGoldButton, isSubmitting && { opacity: 0.65 }]}
            onPress={handleSubmit}
            disabled={isSubmitting}
            activeOpacity={0.88}
          >
            <Text style={styles.solidGoldButtonText}>
              {isSubmitting
                ? lang === 'ar'
                  ? 'جاري المعالجة...'
                  : 'Please wait...'
                : isSignup
                  ? t.signupBtn
                  : t.loginBtn}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Switch Between Log In & Sign Up */}
        <View style={styles.switchRow}>
          <Text style={styles.switchPromptText}>
            {isSignup ? t.haveAccountPrompt : t.noAccountPrompt}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setIsSignup(!isSignup);
              // An email typed to sign in is not a username.
              if (username.includes('@')) setUsername('');
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
          >
            <Text style={styles.switchLinkText}>
              {isSignup ? t.signInLink : t.createAccountLink}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Minimal Subtle Divider */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t.orContinue}</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Flat Minimal Google Button */}
        <TouchableOpacity
          style={[
            styles.flatGoogleButton,
            (isSubmitting || isGoogleSubmitting) && { opacity: 0.65 },
          ]}
          onPress={handleGoogleLogin}
          disabled={isSubmitting || isGoogleSubmitting}
          activeOpacity={0.85}
        >
          <Text style={styles.googleIconText}>G</Text>
          <Text style={styles.googleButtonLabel}>
            {isGoogleSubmitting
              ? lang === 'ar'
                ? 'جاري الاتصال بـ Google...'
                : 'Connecting to Google...'
              : t.googleBtn}
          </Text>
        </TouchableOpacity>
          </>
        )}

        {/* Bottom Minimalist Language Switcher */}
        <View style={styles.footerWrap}>
          <TouchableOpacity
            style={styles.minimalLangPill}
            onPress={onToggleLang}
            activeOpacity={0.8}
          >
            <Text style={styles.minimalLangText}>
              {lang === 'en' ? 'العربية  ض' : 'English  EN'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A221C',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },

  /* Top Mushaf Emblem */
  topLogoWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },

  /* Clean Typography Block Matching Website */
  headerTextBlock: {
    alignItems: 'center',
    marginBottom: 32,
  },
  appNameTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: '#F0CE63',
    letterSpacing: 0.5,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtleTagline: {
    fontSize: 13,
    fontWeight: '500',
    color: '#8A9E96',
    letterSpacing: 0.2,
    textAlign: 'center',
    paddingHorizontal: 20,
  },

  /* Error Banner */
  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  errorText: {
    fontFamily: FONTS.tajawal,
    color: '#FCA5A5',
    fontSize: 12,
    textAlign: 'center',
  },
  successBanner: {
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  successText: {
    fontFamily: FONTS.tajawal,
    color: '#5EEAD4',
    fontSize: 12.5,
    textAlign: 'center',
  },
  forgotRow: {
    width: '100%',
    marginTop: -6,
  },
  forgotRowLtr: {
    alignItems: 'flex-end',
  },
  forgotRowRtl: {
    alignItems: 'flex-start',
  },
  forgotLinkText: {
    fontFamily: FONTS.tajawal,
    color: '#C5A059',
    fontSize: 12.5,
    fontWeight: '600',
  },
  forgotInlineBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  forgotHintText: {
    fontFamily: FONTS.tajawal,
    color: '#9DB5AC',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },

  /* Center Form & Inputs with Negative Space */
  formSection: {
    width: '100%',
    gap: 16,
  },
  inputWrap: {
    width: '100%',
  },
  input: {
    fontFamily: FONTS.tajawal,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.22)',
    borderRadius: 14,
    height: 54,
    paddingHorizontal: 18,
    color: '#FFFFFF',
    fontSize: 14.5,
  },
  rtlInput: {
    textAlign: 'right',
  },

  /* Solid Gold Action Button */
  solidGoldButton: {
    backgroundColor: '#C5A059',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  solidGoldButtonText: {
    fontFamily: FONTS.tajawal,
    color: '#0A221C',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  /* Switch Row */
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 22,
  },
  switchPromptText: {
    fontFamily: FONTS.tajawal,
    color: '#8A9E96',
    fontSize: 13,
  },
  switchLinkText: {
    fontFamily: FONTS.tajawal,
    color: '#C5A059',
    fontSize: 13,
    fontWeight: '600',
  },

  /* Divider */
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  dividerText: {
    fontFamily: FONTS.tajawal,
    color: '#6B857B',
    fontSize: 12,
  },

  /* Flat Google Button */
  flatGoogleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 14,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.22)',
    gap: 10,
  },
  googleIconText: {
    color: '#C5A059',
    fontSize: 16,
    fontWeight: '800',
  },
  googleButtonLabel: {
    fontFamily: FONTS.tajawal,
    color: '#E6ECE9',
    fontSize: 13.5,
    fontWeight: '600',
  },

  /* Bottom Minimalist Language Switcher */
  footerWrap: {
    alignItems: 'center',
    marginTop: 36,
  },
  minimalLangPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.18)',
  },
  minimalLangText: {
    fontFamily: FONTS.tajawal,
    color: '#C5A059',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
