'use client';

import { useState, useEffect } from 'react';
import { LandingPage } from '../components/LandingPage';
import { AuthPage } from '../components/AuthPage';
import { UserProfile } from '../types/quran';
import { Language } from '../i18n/translations';
import {
  WebCurrentUser,
  completeWebGoogleCallbackFromUrl,
  loadWebCustomAvatar,
  loadWebCustomDisplayName,
  loadWebDownloadCount,
  logoutWebSession,
  maskEmailAddress,
  toWebSubscription,
  restoreWebSession,
} from '../services/api';

function buildHydratedWebProfile(apiUser: WebCurrentUser): UserProfile {
  const uid = String(apiUser.id);
  const customName = loadWebCustomDisplayName(uid);
  const customAvatar = loadWebCustomAvatar(uid);
  const backendAvatar =
    typeof apiUser.picture_url === 'string' &&
    apiUser.picture_url.startsWith('https://')
      ? apiUser.picture_url
      : null;
  const sub = toWebSubscription(apiUser);
  const dlCount = loadWebDownloadCount(uid, apiUser.download_count);

  return {
    id: uid,
    displayName: customName || apiUser.username,
    accountUsername: apiUser.username,
    maskedEmail: maskEmailAddress(apiUser.email),
    avatarUrl: customAvatar || backendAvatar,
    isPro: sub.isPro,
    plan: sub.isPro ? 'premium' : 'free',
    proStartedAt: sub.startedAt,
    proEndsAt: sub.endsAt,
    downloadCount: dlCount,
  };
}

export default function Page() {
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [authInitialError, setAuthInitialError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  useEffect(() => {
    // Arriving from the reset email: keep the token, drop it from the address bar.
    const linkToken = new URLSearchParams(window.location.search).get('reset_token');
    if (linkToken) {
      window.history.replaceState({}, document.title, window.location.pathname);
      setResetToken(linkToken);
      setView('auth');
      return;
    }

    let cancelled = false;
    (async () => {
      const oauthResult = await completeWebGoogleCallbackFromUrl();
      if (cancelled) return;
      if (oauthResult.user) {
        setUser(buildHydratedWebProfile(oauthResult.user));
        setAuthInitialError(null);
        setView('landing');
        return;
      }
      if (oauthResult.error) {
        setAuthInitialError(oauthResult.error);
        setAuthInitialMode('login');
        setView('auth');
        return;
      }

      const restoredUser = await restoreWebSession();
      if (cancelled || !restoredUser) return;
      setUser(buildHydratedWebProfile(restoredUser));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  };

  if (view === 'auth') {
    return (
      <AuthPage
        lang={lang}
        initialMode={authInitialMode}
        initialError={authInitialError}
        initialResetToken={resetToken}
        onToggleLang={toggleLanguage}
        onAuthenticated={(loggedInUser) => {
          setAuthInitialError(null);
          setResetToken(null);
          setUser(loggedInUser);
          setView('landing');
        }}
        onBackToLanding={() => {
          setResetToken(null);
          setAuthInitialError(null);
          setView('landing');
        }}
      />
    );
  }

  return (
    <LandingPage
      lang={lang}
      onToggleLang={toggleLanguage}
      user={user}
      onUpdateUser={(patch) =>
        setUser((prev) => (prev ? { ...prev, ...patch } : prev))
      }
      onLogout={async () => {
        await logoutWebSession();
        setUser(null);
        setView('landing');
        if (typeof window !== 'undefined') {
          window.location.replace('/');
        }
      }}
      onNavigateAuth={(mode) => {
        setAuthInitialError(null);
        setAuthInitialMode(mode);
        setView('auth');
      }}
    />
  );
}
