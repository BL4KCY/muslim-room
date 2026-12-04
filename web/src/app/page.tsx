'use client';

import { useState } from 'react';
import { LandingPage } from '../components/LandingPage';
import { AuthPage } from '../components/AuthPage';
import { UserProfile } from '../types/quran';
import { Language } from '../i18n/translations';
import { clearSecureSession } from '../services/api';

export default function Page() {
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [user, setUser] = useState<UserProfile | null>(null);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  };

  if (view === 'auth') {
    return (
      <AuthPage
        lang={lang}
        initialMode={authInitialMode}
        onToggleLang={toggleLanguage}
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setView('landing');
        }}
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  return (
    <LandingPage
      lang={lang}
      onToggleLang={toggleLanguage}
      user={user}
      onLogout={() => {
        clearSecureSession();
        setUser(null);
        setView('landing');
      }}
      onNavigateAuth={(mode) => {
        setAuthInitialMode(mode);
        setView('auth');
      }}
    />
  );
}
