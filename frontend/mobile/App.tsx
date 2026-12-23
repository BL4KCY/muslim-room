import React, { useState, useEffect } from 'react';
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  View,
  ActivityIndicator,
  AppState,
  Platform,
} from 'react-native';
import { useFonts } from 'expo-font';
import * as ExpoLinking from 'expo-linking';
import { AuthScreen, MobileUser } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { OfflineScreen } from './src/screens/OfflineScreen';
import { COLORS } from './src/theme/colors';
import { MobileLanguage } from './src/i18n/translations';
import {
  MobileOfflinePlan,
  completeGoogleCallbackUrlMobile,
  isMobileCurrentlyOffline,
  loadMobileCustomDisplayName,
  loadMobileUserPlan,
  logoutMobile,
  maskEmailMobile,
  probeMobileConnection,
  readLastKnownOfflineUser,
  restoreMobileSession,
  saveMobileBackendDownloadCount,
  saveMobileUserPlan,
  subscribeMobileConnectivity,
  subscribeMobilePremiumChanges,
  trackMobileAction,
} from './src/services/api';

export default function App() {
  const [lang, setLang] = useState<MobileLanguage>('en');
  const [user, setUser] = useState<MobileUser | null>(null);
  const [lastKnownOfflineUser, setLastKnownOfflineUser] =
    useState<MobileUser | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [isConnectionDown, setIsConnectionDown] = useState<boolean>(
    isMobileCurrentlyOffline()
  );
  const [appUserPlan, setAppUserPlan] = useState<MobileOfflinePlan>('free');

  const [fontsLoaded] = useFonts({
    'Tajawal': require('./assets/Tajawal/Tajawal-Regular.ttf'),
    'Tajawal-Regular': require('./assets/Tajawal/Tajawal-Regular.ttf'),
    'Tajawal-Medium': require('./assets/Tajawal/Tajawal-Medium.ttf'),
    'Tajawal-Bold': require('./assets/Tajawal/Tajawal-Bold.ttf'),
    'Tajawal-Light': require('./assets/Tajawal/Tajawal-Light.ttf'),
    'Tajawal-ExtraBold': require('./assets/Tajawal/Tajawal-ExtraBold.ttf'),
    'Tajawal-Black': require('./assets/Tajawal/Tajawal-Black.ttf'),
    'Amiri': require('./assets/Amiri/Amiri-Regular.ttf'),
    'Amiri-Regular': require('./assets/Amiri/Amiri-Regular.ttf'),
    'Amiri-Bold': require('./assets/Amiri/Amiri-Bold.ttf'),
    'Amiri-Italic': require('./assets/Amiri/Amiri-Italic.ttf'),
    'Amiri-BoldItalic': require('./assets/Amiri/Amiri-BoldItalic.ttf'),
  });

  useEffect(() => {
    let cancelled = false;

    const handleDeepLinkUrl = async (incomingUrl: string | null) => {
      if (!incomingUrl || !incomingUrl.includes('auth/google')) return false;
      try {
        const oauthUser = await completeGoogleCallbackUrlMobile(incomingUrl);
        if (!cancelled && oauthUser) {
          const uid = String(oauthUser.id);
          const customName = await loadMobileCustomDisplayName(uid);
          const dlCount =
            typeof oauthUser.download_count === 'number' &&
            Number.isInteger(oauthUser.download_count) &&
            oauthUser.download_count >= 0
              ? oauthUser.download_count
              : 0;
          await saveMobileBackendDownloadCount(uid, dlCount);
          setUser({
            id: uid,
            displayName: customName || oauthUser.username,
            maskedEmail: maskEmailMobile(oauthUser.email),
            pictureUrl:
              typeof oauthUser.picture_url === 'string' &&
              oauthUser.picture_url.startsWith('https://')
                ? oauthUser.picture_url
                : null,
            downloadCount: dlCount,
            isPro: Boolean(
              oauthUser.is_pro ||
                oauthUser.plan === 'pro' ||
                oauthUser.plan === 'premium'
            ),
          });
          return true;
        }
      } catch {
        // Handled by AuthScreen when triggered via openAuthSessionAsync
      }
      return false;
    };

    (async () => {
      const knownOffline = await readLastKnownOfflineUser();
      if (!cancelled && knownOffline) {
        setLastKnownOfflineUser({
          id: String(knownOffline.id),
          displayName: knownOffline.username,
          maskedEmail: maskEmailMobile(knownOffline.email),
          downloadCount:
            typeof knownOffline.download_count === 'number'
              ? knownOffline.download_count
              : 0,
          isPro: Boolean(knownOffline.is_pro),
        });
      }

      const initialUrl = await ExpoLinking.getInitialURL().catch(() => null);
      const handledByOAuth = await handleDeepLinkUrl(initialUrl);
      if (!handledByOAuth) {
        const currentUser = await restoreMobileSession();
        if (!cancelled && currentUser) {
          const uid = String(currentUser.id);
          const customName = await loadMobileCustomDisplayName(uid);
          const dlCount =
            typeof currentUser.download_count === 'number' &&
            Number.isInteger(currentUser.download_count) &&
            currentUser.download_count >= 0
              ? currentUser.download_count
              : 0;
          await saveMobileBackendDownloadCount(uid, dlCount);
          setUser({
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
        }
      }
      if (!cancelled) {
        setIsRestoringSession(false);
      }
    })();

    const sub = ExpoLinking.addEventListener('url', (event) => {
      void handleDeepLinkUrl(event.url);
    });

    const unsubConn = subscribeMobileConnectivity((offline) => {
      if (!cancelled) {
        setIsConnectionDown(offline);
      }
    });

    // Probe connection immediately; the periodic probe lives in its own effect below
    void probeMobileConnection();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void probeMobileConnection();
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
      unsubConn();
      appStateSub.remove();
    };
  }, []);

  // Periodic reachability check: slow while online (normal requests already report a
  // lost connection), fast while offline so the app recovers quickly.
  useEffect(() => {
    const intervalId = setInterval(
      () => {
        void probeMobileConnection();
      },
      isConnectionDown ? 8000 : 60000
    );
    return () => clearInterval(intervalId);
  }, [isConnectionDown]);

  useEffect(() => {
    const activeOfflineOwner = user || lastKnownOfflineUser;
    if (user) {
      setLastKnownOfflineUser(user);
    }
    if (!activeOfflineOwner) {
      setAppUserPlan('free');
      return;
    }
    let cancelled = false;
    loadMobileUserPlan(activeOfflineOwner.id, activeOfflineOwner.isPro).then(
      (plan) => {
        if (!cancelled) setAppUserPlan(plan);
      }
    );
    const unsubPremium = subscribeMobilePremiumChanges((changedUserId, sub) => {
      if (!cancelled && changedUserId === activeOfflineOwner.id) {
        setAppUserPlan(sub.status === 'active' ? 'pro' : 'free');
      }
    });
    return () => {
      cancelled = true;
      unsubPremium();
    };
  }, [user, lastKnownOfflineUser]);

  const toggleLanguage = () => {
    const next = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    trackMobileAction('language.change', next);
  };

  if (!fontsLoaded || isRestoringSession) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color="#D4AF37" />
      </View>
    );
  }

  const offlineFallbackUser: MobileUser =
    user ||
    lastKnownOfflineUser || {
      id: 'guest',
      displayName: lang === 'ar' ? 'مستمع' : 'Listener',
      maskedEmail: '',
    };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      {isConnectionDown ? (
        /* When connection is down, the ENTIRE app becomes only the single Offline Downloads page */
        <OfflineScreen
          lang={lang}
          user={offlineFallbackUser}
          userPlan={appUserPlan}
          isFullAppOfflineMode
          onRetryConnection={probeMobileConnection}
          onUpgradeToPro={() => {
            setAppUserPlan('pro');
            if (user) {
              void saveMobileUserPlan(user.id, 'pro');
            }
          }}
        />
      ) : !user ? (
        <AuthScreen
          lang={lang}
          onToggleLang={toggleLanguage}
          onLoginSuccess={(loggedInUser) => setUser(loggedInUser)}
        />
      ) : (
        <HomeScreen
          lang={lang}
          onToggleLang={toggleLanguage}
          user={user}
          onUpdateUser={(patch) =>
            setUser((prev) => (prev ? { ...prev, ...patch } : prev))
          }
          onLogout={() => {
            void logoutMobile();
            setUser(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
    paddingTop: Platform.OS === 'android' ? ((StatusBar.currentHeight || 28) + 10) : 0,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
