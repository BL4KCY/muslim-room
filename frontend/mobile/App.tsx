import React, { useState, useEffect } from 'react';
import { SafeAreaView, StatusBar, StyleSheet, View, ActivityIndicator, Platform } from 'react-native';
import { useFonts } from 'expo-font';
import * as ExpoLinking from 'expo-linking';
import { AuthScreen, MobileUser } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { COLORS } from './src/theme/colors';
import { MobileLanguage } from './src/i18n/translations';
import {
  clearMobileSession,
  completeGoogleCallbackUrlMobile,
  maskEmailMobile,
  restoreMobileSession,
} from './src/services/api';

export default function App() {
  const [lang, setLang] = useState<MobileLanguage>('en');
  const [user, setUser] = useState<MobileUser | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);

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
          setUser({
            id: String(oauthUser.id),
            displayName: oauthUser.username,
            maskedEmail: maskEmailMobile(oauthUser.email),
          });
          return true;
        }
      } catch {
        // Handled by AuthScreen when triggered via openAuthSessionAsync
      }
      return false;
    };

    (async () => {
      const initialUrl = await ExpoLinking.getInitialURL().catch(() => null);
      const handledByOAuth = await handleDeepLinkUrl(initialUrl);
      if (!handledByOAuth) {
        const currentUser = await restoreMobileSession();
        if (!cancelled && currentUser) {
          setUser({
            id: String(currentUser.id),
            displayName: currentUser.username,
            maskedEmail: maskEmailMobile(currentUser.email),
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

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  };

  if (!fontsLoaded || isRestoringSession) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color="#D4AF37" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      {!user ? (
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
          onLogout={() => {
            clearMobileSession();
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
