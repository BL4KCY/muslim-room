'use client';

import { useState, useEffect } from 'react';
import { LandingPage } from '../components/LandingPage';
import { AuthPage } from '../components/AuthPage';
import { UserProfile } from '../types/quran';
import { Language } from '../i18n/translations';
import {
  completeWebGoogleCallbackFromUrl,
  logoutWebSession,
  maskEmailAddress,
  restoreWebSession,
} from '../services/api';

export default function Page() {
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [authInitialError, setAuthInitialError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const oauthResult = await completeWebGoogleCallbackFromUrl();
      if (cancelled) return;
      if (oauthResult.user) {
        setUser({
          id: String(oauthResult.user.id),
          displayName: oauthResult.user.username,
          maskedEmail: maskEmailAddress(oauthResult.user.email),
          plan:
            oauthResult.user.is_pro ||
            oauthResult.user.plan === 'pro' ||
            oauthResult.user.plan === 'premium'
              ? 'premium'
              : 'free',
        });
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
      setUser({
        id: String(restoredUser.id),
        displayName: restoredUser.username,
        maskedEmail: maskEmailAddress(restoredUser.email),
        plan:
          restoredUser.is_pro ||
          restoredUser.plan === 'pro' ||
          restoredUser.plan === 'premium'
            ? 'premium'
            : 'free',
      });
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
        onToggleLang={toggleLanguage}
        onAuthenticated={(loggedInUser) => {
          setAuthInitialError(null);
          setUser(loggedInUser);
          setView('landing');
        }}
        onBackToLanding={() => {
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
