export interface PrivacySection {
  title: string;
  body: string;
}

export interface PrivacyContent {
  heading: string;
  updated: string;
  sections: PrivacySection[];
}

export const PRIVACY_LAST_UPDATED = '2026-12-22';

export const PRIVACY_POLICY: Record<'en' | 'ar', PrivacyContent> = {
  en: {
    heading: 'Privacy Policy',
    updated: `Last updated: ${PRIVACY_LAST_UPDATED}`,
    sections: [
      {
        title: 'What we collect',
        body: 'Your email address, username and password (stored hashed) when you create an account. If you sign in with Google, we receive your name, email and profile picture from Google. We also store the playlists, Majlis rooms, votes and favourites you create, and a count of your offline downloads.',
      },
      {
        title: 'Bluetooth and location',
        body: 'On mobile, Muslim Room uses Bluetooth to detect iBeacons so it can show the Majlis near you. This is only used to match nearby rooms. We do not track or store your movements.',
      },
      {
        title: 'Notifications',
        body: 'If you allow them, we send daily Wird and listening reminders. You can turn them off at any time in Settings.',
      },
      {
        title: 'How we use your data',
        body: 'To run your account, sync playlists and rooms, enforce download limits, and keep the service secure. We do not sell your data and we do not show third-party ads.',
      },
      {
        title: 'Third parties',
        body: 'Quran audio and reciter information come from mp3quran.net. Your device connects to their servers to stream or download recitations. Google is used only if you choose to sign in with Google.',
      },
      {
        title: 'Storage and security',
        body: 'Sign-in tokens are kept in secure storage on your device. Connections to our servers use HTTPS. Offline downloads stay on your device.',
      },
      {
        title: 'Your choices',
        body: 'You can edit your profile, change your password, turn off notifications and sign out in Settings. You can ask for your account and data to be deleted.',
      },
      {
        title: 'Changes',
        body: 'If this policy changes, we will update the date above.',
      },
    ],
  },
  ar: {
    heading: 'سياسة الخصوصية',
    updated: `آخر تحديث: ${PRIVACY_LAST_UPDATED}`,
    sections: [
      {
        title: 'ما الذي نجمعه',
        body: 'بريدك الإلكتروني واسم المستخدم وكلمة المرور (تُحفظ مشفّرة) عند إنشاء الحساب. وعند تسجيل الدخول عبر Google نستلم اسمك وبريدك وصورتك الشخصية منها. كما نحفظ قوائم التشغيل والمجالس والأصوات والمفضلات التي تنشئها، وعدد تحميلاتك دون اتصال.',
      },
      {
        title: 'البلوتوث والموقع',
        body: 'على الهاتف يستخدم تطبيق Muslim Room البلوتوث للكشف عن أجهزة iBeacon لعرض المجالس القريبة منك. يُستخدم ذلك لمطابقة المجالس القريبة فقط، ولا نتتبع تنقلاتك ولا نخزّنها.',
      },
      {
        title: 'الإشعارات',
        body: 'إذا سمحت بها، نرسل تذكيرات الورد اليومي والاستماع. يمكنك إيقافها في أي وقت من الإعدادات.',
      },
      {
        title: 'كيف نستخدم بياناتك',
        body: 'لتشغيل حسابك ومزامنة القوائم والمجالس وتطبيق حدود التحميل وحماية الخدمة. لا نبيع بياناتك ولا نعرض إعلانات من جهات خارجية.',
      },
      {
        title: 'الجهات الخارجية',
        body: 'تأتي التلاوات ومعلومات القراء من mp3quran.net، ويتصل جهازك بخوادمهم للاستماع أو التحميل. نستخدم Google فقط إذا اخترت تسجيل الدخول به.',
      },
      {
        title: 'التخزين والأمان',
        body: 'تُحفظ رموز الدخول في تخزين آمن على جهازك، والاتصال بخوادمنا يتم عبر HTTPS. وتبقى التحميلات دون اتصال على جهازك.',
      },
      {
        title: 'خياراتك',
        body: 'يمكنك تعديل ملفك الشخصي وتغيير كلمة المرور وإيقاف الإشعارات وتسجيل الخروج من الإعدادات، كما يمكنك طلب حذف حسابك وبياناتك.',
      },
      {
        title: 'التغييرات',
        body: 'إذا تغيرت هذه السياسة سنحدّث التاريخ أعلاه.',
      },
    ],
  },
};
