import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import { FONTS } from '../theme/colors';
import { MushafEmblem } from '../components/MushafEmblem';
import {
  VERIFICATION_CODE_LENGTH,
  isMobileNetworkOfflineError,
  reportMobileConnectionState,
  verifyEmailMobile,
} from '../services/api';
import { MobileLanguage, MOBILE_TRANSLATIONS } from '../i18n/translations';

//=========================== IMPORTS  ===================================

interface VerifyEmailScreenProps {
  lang: MobileLanguage;
  /** ID returned by POST /auth/register. */
  userId: number;
  /** Already-masked email (never pass the raw address here). */
  maskedEmail: string;
  onToggleLang: () => void;
  /** Called after the backend confirms the code; may sign the user in. */
  onVerified: () => Promise<void>;
  /** Return to the signup form (e.g. typo in the email). */
  onBack: () => void;
}

export const VerifyEmailScreen: React.FC<VerifyEmailScreenProps> = ({
  lang,
  userId,
  maskedEmail,
  onToggleLang,
  onVerified,
  onBack,
}) => {
  const t = MOBILE_TRANSLATIONS[lang];
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleChangeCode = (value: string) => {
    // Digits only, capped at the expected length (also handles paste / autofill).
    setCode(value.replace(/\D/g, '').slice(0, VERIFICATION_CODE_LENGTH));
    if (errorMessage) setErrorMessage(null);
  };

  const handleVerify = async () => {
    if (isSubmitting || isVerified) return;
    setErrorMessage(null);

    if (code.length !== VERIFICATION_CODE_LENGTH) {
      setErrorMessage(t.verifyInvalidCode);
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyEmailMobile(userId, code);
      setIsVerified(true);
      await onVerified();
    } catch (err) {
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to connect to authentication server.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeIndex = Math.min(code.length, VERIFICATION_CODE_LENGTH - 1);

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
        <View style={styles.topLogoWrap}>
          <MushafEmblem />
        </View>

        <View style={styles.headerTextBlock}>
          <Text style={styles.title}>{t.verifyTitle}</Text>
          <Text style={styles.subtitle}>{t.verifySubtitle}</Text>
          {/* Masked email only — full PII is never rendered. */}
          <Text style={styles.emailText}>{maskedEmail}</Text>
          <Text style={styles.hint}>{t.verifyHint}</Text>
        </View>

        {errorMessage && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* Code boxes: one hidden TextInput drives the visual cells. */}
        <Pressable
          style={styles.codeRow}
          onPress={() => inputRef.current?.focus()}
          accessibilityRole="none"
        >
          {Array.from({ length: VERIFICATION_CODE_LENGTH }).map((_, i) => {
            const digit = code[i] ?? '';
            const isActive = isFocused && i === activeIndex && !isVerified;
            return (
              <View
                key={i}
                style={[
                  styles.codeCell,
                  digit !== '' && styles.codeCellFilled,
                  isActive && styles.codeCellActive,
                  errorMessage !== null && styles.codeCellError,
                ]}
              >
                <Text style={styles.codeDigit}>{digit}</Text>
              </View>
            );
          })}
          <TextInput
            ref={inputRef}
            style={styles.hiddenInput}
            value={code}
            onChangeText={handleChangeCode}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onSubmitEditing={handleVerify}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={VERIFICATION_CODE_LENGTH}
            editable={!isSubmitting && !isVerified}
            autoFocus
            caretHidden
            accessibilityLabel={t.verifyTitle}
          />
        </Pressable>

        <TouchableOpacity
          style={[
            styles.solidGoldButton,
            (isSubmitting || isVerified || code.length !== VERIFICATION_CODE_LENGTH) && {
              opacity: 0.65,
            },
          ]}
          onPress={handleVerify}
          disabled={isSubmitting || isVerified}
          activeOpacity={0.88}
        >
          <Text style={styles.solidGoldButtonText}>
            {isSubmitting ? t.verifyingBtn : t.verifyBtn}
          </Text>
        </TouchableOpacity>

        <Text style={styles.spamHint}>{t.verifyCheckSpam}</Text>

        <TouchableOpacity
          style={styles.backLink}
          onPress={onBack}
          disabled={isSubmitting}
        >
          <Text style={styles.backLinkText}>{t.verifyBackToSignup}</Text>
        </TouchableOpacity>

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
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  topLogoWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },

  /* Header */
  headerTextBlock: {
    alignItems: 'center',
    marginBottom: 28,
  },
  title: {
    fontFamily: FONTS.tajawal,
    fontSize: 26,
    fontWeight: '700',
    color: '#F0CE63',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONTS.tajawal,
    fontSize: 13.5,
    color: '#8A9E96',
    textAlign: 'center',
  },
  emailText: {
    fontFamily: FONTS.tajawal,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#E6ECE9',
    marginTop: 4,
    marginBottom: 10,
    textAlign: 'center',
  },
  hint: {
    fontFamily: FONTS.tajawal,
    fontSize: 12.5,
    color: '#6B857B',
    textAlign: 'center',
    paddingHorizontal: 12,
  },

  /* Banners */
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
    backgroundColor: 'rgba(45, 212, 191, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  successText: {
    fontFamily: FONTS.tajawal,
    color: '#99F6E4',
    fontSize: 12.5,
    textAlign: 'center',
  },

  /* Code cells — always LTR so digits read in order in Arabic too */
  codeRow: {
    flexDirection: 'row',
    direction: 'ltr',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 24,
  },
  codeCell: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#071914',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeCellFilled: {
    borderColor: 'rgba(197, 160, 89, 0.55)',
  },
  codeCellActive: {
    borderColor: '#F0CE63',
    borderWidth: 1.5,
  },
  codeCellError: {
    borderColor: 'rgba(239, 68, 68, 0.55)',
  },
  codeDigit: {
    fontFamily: FONTS.tajawal,
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  hiddenInput: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
    color: 'transparent',
  },

  /* Primary button (matches AuthScreen) */
  solidGoldButton: {
    backgroundColor: '#C5A059',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidGoldButtonText: {
    fontFamily: FONTS.tajawal,
    color: '#0A221C',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  spamHint: {
    fontFamily: FONTS.tajawal,
    color: '#6B857B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 18,
  },
  backLink: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  backLinkText: {
    fontFamily: FONTS.tajawal,
    color: '#C5A059',
    fontSize: 13,
    fontWeight: '600',
  },

  /* Language switcher (matches AuthScreen) */
  footerWrap: {
    alignItems: 'center',
    marginTop: 32,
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
