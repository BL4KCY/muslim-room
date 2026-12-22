export type MobileRiwayah = 'hafs' | 'warsh';
export type MobilePortraitStyle = 'gulf' | 'azhari' | 'maghrebi';

export interface SurahItem {
  number: number;
  nameAr: string;
  nameEn: string;
  ayahsCount: number;
  revelationType: 'meccan' | 'medinan';
}

export interface ReciterItem {
  id: string;
  nameAr: string;
  nameEn: string;
  originAr: string;
  originEn: string;
  styleAr: string;
  styleEn: string;
  portraitStyle: MobilePortraitStyle;
  imageUrl?: string;
  mp3ReciterId: number;
  mp3MoshafId: number;
  defaultRiwayah: MobileRiwayah;
  mp3HafsMoshafId?: number;
  mp3WarshMoshafId?: number;
  hafsAudioBase?: string;
  warshAudioBase?: string;
}

export const ALL_QURAN_SURAHS: SurahItem[] = [
  { number: 1, nameAr: 'الفاتحة', nameEn: 'Al-Fatihah', ayahsCount: 7, revelationType: 'meccan' },
  { number: 2, nameAr: 'البقرة', nameEn: 'Al-Baqarah', ayahsCount: 286, revelationType: 'medinan' },
  { number: 3, nameAr: 'آل عمران', nameEn: "Ali 'Imran", ayahsCount: 200, revelationType: 'medinan' },
  { number: 4, nameAr: 'النساء', nameEn: "An-Nisa'", ayahsCount: 176, revelationType: 'medinan' },
  { number: 5, nameAr: 'المائدة', nameEn: "Al-Ma'idah", ayahsCount: 120, revelationType: 'medinan' },
  { number: 6, nameAr: 'الأنعام', nameEn: "Al-An'am", ayahsCount: 165, revelationType: 'meccan' },
  { number: 7, nameAr: 'الأعراف', nameEn: "Al-A'raf", ayahsCount: 206, revelationType: 'meccan' },
  { number: 8, nameAr: 'الأنفال', nameEn: 'Al-Anfal', ayahsCount: 75, revelationType: 'medinan' },
  { number: 9, nameAr: 'التوبة', nameEn: 'At-Tawbah', ayahsCount: 129, revelationType: 'medinan' },
  { number: 10, nameAr: 'يونس', nameEn: 'Yunus', ayahsCount: 109, revelationType: 'meccan' },
  { number: 11, nameAr: 'هود', nameEn: 'Hud', ayahsCount: 123, revelationType: 'meccan' },
  { number: 12, nameAr: 'يوسف', nameEn: 'Yusuf', ayahsCount: 111, revelationType: 'meccan' },
  { number: 13, nameAr: 'الرعد', nameEn: "Ar-Ra'd", ayahsCount: 43, revelationType: 'medinan' },
  { number: 14, nameAr: 'إبراهيم', nameEn: 'Ibrahim', ayahsCount: 52, revelationType: 'meccan' },
  { number: 15, nameAr: 'الحجر', nameEn: 'Al-Hijr', ayahsCount: 99, revelationType: 'meccan' },
  { number: 16, nameAr: 'النحل', nameEn: 'An-Nahl', ayahsCount: 128, revelationType: 'meccan' },
  { number: 17, nameAr: 'الإسراء', nameEn: "Al-Isra'", ayahsCount: 111, revelationType: 'meccan' },
  { number: 18, nameAr: 'الكهف', nameEn: 'Al-Kahf', ayahsCount: 110, revelationType: 'meccan' },
  { number: 19, nameAr: 'مريم', nameEn: 'Maryam', ayahsCount: 98, revelationType: 'meccan' },
  { number: 20, nameAr: 'طه', nameEn: 'Ta-Ha', ayahsCount: 135, revelationType: 'meccan' },
  { number: 21, nameAr: 'الأنبياء', nameEn: 'Al-Anbiya', ayahsCount: 112, revelationType: 'meccan' },
  { number: 22, nameAr: 'الحج', nameEn: 'Al-Hajj', ayahsCount: 78, revelationType: 'medinan' },
  { number: 23, nameAr: 'المؤمنون', nameEn: "Al-Mu'minun", ayahsCount: 118, revelationType: 'meccan' },
  { number: 24, nameAr: 'النور', nameEn: 'An-Nur', ayahsCount: 64, revelationType: 'medinan' },
  { number: 25, nameAr: 'الفرقان', nameEn: 'Al-Furqan', ayahsCount: 77, revelationType: 'meccan' },
  { number: 26, nameAr: 'الشعراء', nameEn: "Ash-Shu'ara'", ayahsCount: 227, revelationType: 'meccan' },
  { number: 27, nameAr: 'النمل', nameEn: 'An-Naml', ayahsCount: 93, revelationType: 'meccan' },
  { number: 28, nameAr: 'القصص', nameEn: 'Al-Qasas', ayahsCount: 88, revelationType: 'meccan' },
  { number: 29, nameAr: 'العنكبوت', nameEn: "Al-'Ankabut", ayahsCount: 69, revelationType: 'meccan' },
  { number: 30, nameAr: 'الروم', nameEn: 'Ar-Rum', ayahsCount: 60, revelationType: 'meccan' },
  { number: 31, nameAr: 'لقمان', nameEn: 'Luqman', ayahsCount: 34, revelationType: 'meccan' },
  { number: 32, nameAr: 'السجدة', nameEn: 'As-Sajdah', ayahsCount: 30, revelationType: 'meccan' },
  { number: 33, nameAr: 'الأحزاب', nameEn: 'Al-Ahzab', ayahsCount: 73, revelationType: 'medinan' },
  { number: 34, nameAr: 'سبأ', nameEn: "Saba'", ayahsCount: 54, revelationType: 'meccan' },
  { number: 35, nameAr: 'فاطر', nameEn: 'Fatir', ayahsCount: 45, revelationType: 'meccan' },
  { number: 36, nameAr: 'يس', nameEn: 'Ya-Sin', ayahsCount: 83, revelationType: 'meccan' },
  { number: 37, nameAr: 'الصافات', nameEn: 'As-Saffat', ayahsCount: 182, revelationType: 'meccan' },
  { number: 38, nameAr: 'ص', nameEn: 'Sad', ayahsCount: 88, revelationType: 'meccan' },
  { number: 39, nameAr: 'الزمر', nameEn: 'Az-Zumar', ayahsCount: 75, revelationType: 'meccan' },
  { number: 40, nameAr: 'غافر', nameEn: 'Ghafir', ayahsCount: 85, revelationType: 'meccan' },
  { number: 41, nameAr: 'فصلت', nameEn: 'Fussilat', ayahsCount: 54, revelationType: 'meccan' },
  { number: 42, nameAr: 'الشورى', nameEn: 'Ash-Shura', ayahsCount: 53, revelationType: 'meccan' },
  { number: 43, nameAr: 'الزخرف', nameEn: 'Az-Zukhruf', ayahsCount: 89, revelationType: 'meccan' },
  { number: 44, nameAr: 'الدخان', nameEn: 'Ad-Dukhan', ayahsCount: 59, revelationType: 'meccan' },
  { number: 45, nameAr: 'الجاثية', nameEn: 'Al-Jathiyah', ayahsCount: 37, revelationType: 'meccan' },
  { number: 46, nameAr: 'الأحقاف', nameEn: 'Al-Ahqaf', ayahsCount: 35, revelationType: 'meccan' },
  { number: 47, nameAr: 'محمد', nameEn: 'Muhammad', ayahsCount: 38, revelationType: 'medinan' },
  { number: 48, nameAr: 'الفتح', nameEn: 'Al-Fath', ayahsCount: 29, revelationType: 'medinan' },
  { number: 49, nameAr: 'الحجرات', nameEn: 'Al-Hujurat', ayahsCount: 18, revelationType: 'medinan' },
  { number: 50, nameAr: 'ق', nameEn: 'Qaf', ayahsCount: 45, revelationType: 'meccan' },
  { number: 51, nameAr: 'الذاريات', nameEn: 'Adh-Dhariyat', ayahsCount: 60, revelationType: 'meccan' },
  { number: 52, nameAr: 'الطور', nameEn: 'At-Tur', ayahsCount: 49, revelationType: 'meccan' },
  { number: 53, nameAr: 'النجم', nameEn: 'An-Najm', ayahsCount: 62, revelationType: 'meccan' },
  { number: 54, nameAr: 'القمر', nameEn: 'Al-Qamar', ayahsCount: 55, revelationType: 'meccan' },
  { number: 55, nameAr: 'الرحمن', nameEn: 'Ar-Rahman', ayahsCount: 78, revelationType: 'medinan' },
  { number: 56, nameAr: 'الواقعة', nameEn: "Al-Waqi'ah", ayahsCount: 96, revelationType: 'meccan' },
  { number: 57, nameAr: 'الحديد', nameEn: 'Al-Hadid', ayahsCount: 29, revelationType: 'medinan' },
  { number: 58, nameAr: 'المجادلة', nameEn: 'Al-Mujadilah', ayahsCount: 22, revelationType: 'medinan' },
  { number: 59, nameAr: 'الحشر', nameEn: 'Al-Hashr', ayahsCount: 24, revelationType: 'medinan' },
  { number: 60, nameAr: 'الممتحنة', nameEn: 'Al-Mumtahanah', ayahsCount: 13, revelationType: 'medinan' },
  { number: 61, nameAr: 'الصف', nameEn: 'As-Saff', ayahsCount: 14, revelationType: 'medinan' },
  { number: 62, nameAr: 'الجمعة', nameEn: "Al-Jumu'ah", ayahsCount: 11, revelationType: 'medinan' },
  { number: 63, nameAr: 'المنافقون', nameEn: 'Al-Munafiqun', ayahsCount: 11, revelationType: 'medinan' },
  { number: 64, nameAr: 'التغابن', nameEn: 'At-Taghabun', ayahsCount: 18, revelationType: 'medinan' },
  { number: 65, nameAr: 'الطلاق', nameEn: 'At-Talaq', ayahsCount: 12, revelationType: 'medinan' },
  { number: 66, nameAr: 'التحريم', nameEn: 'At-Tahrim', ayahsCount: 12, revelationType: 'medinan' },
  { number: 67, nameAr: 'الملك', nameEn: 'Al-Mulk', ayahsCount: 30, revelationType: 'meccan' },
  { number: 68, nameAr: 'القلم', nameEn: 'Al-Qalam', ayahsCount: 52, revelationType: 'meccan' },
  { number: 69, nameAr: 'الحاقة', nameEn: 'Al-Haqqah', ayahsCount: 52, revelationType: 'meccan' },
  { number: 70, nameAr: 'المعارج', nameEn: "Al-Ma'arij", ayahsCount: 44, revelationType: 'meccan' },
  { number: 71, nameAr: 'نوح', nameEn: 'Nuh', ayahsCount: 28, revelationType: 'meccan' },
  { number: 72, nameAr: 'الجن', nameEn: 'Al-Jinn', ayahsCount: 28, revelationType: 'meccan' },
  { number: 73, nameAr: 'المزمل', nameEn: 'Al-Muzzammil', ayahsCount: 20, revelationType: 'meccan' },
  { number: 74, nameAr: 'المدثر', nameEn: 'Al-Muddaththir', ayahsCount: 56, revelationType: 'meccan' },
  { number: 75, nameAr: 'القيامة', nameEn: 'Al-Qiyamah', ayahsCount: 40, revelationType: 'meccan' },
  { number: 76, nameAr: 'الإنسان', nameEn: 'Al-Insan', ayahsCount: 31, revelationType: 'medinan' },
  { number: 77, nameAr: 'المرسلات', nameEn: 'Al-Mursalat', ayahsCount: 50, revelationType: 'meccan' },
  { number: 78, nameAr: 'النبأ', nameEn: "An-Naba'", ayahsCount: 40, revelationType: 'meccan' },
  { number: 79, nameAr: 'النازعات', nameEn: "An-Nazi'at", ayahsCount: 46, revelationType: 'meccan' },
  { number: 80, nameAr: 'عبس', nameEn: "'Abasa", ayahsCount: 42, revelationType: 'meccan' },
  { number: 81, nameAr: 'التكوير', nameEn: 'At-Takwir', ayahsCount: 29, revelationType: 'meccan' },
  { number: 82, nameAr: 'الانفطار', nameEn: 'Al-Infitar', ayahsCount: 19, revelationType: 'meccan' },
  { number: 83, nameAr: 'المطففين', nameEn: 'Al-Mutaffifin', ayahsCount: 36, revelationType: 'meccan' },
  { number: 84, nameAr: 'الانشقاق', nameEn: 'Al-Inshiqaq', ayahsCount: 25, revelationType: 'meccan' },
  { number: 85, nameAr: 'البروج', nameEn: 'Al-Buruj', ayahsCount: 22, revelationType: 'meccan' },
  { number: 86, nameAr: 'الطارق', nameEn: 'At-Tariq', ayahsCount: 17, revelationType: 'meccan' },
  { number: 87, nameAr: 'الأعلى', nameEn: "Al-A'la", ayahsCount: 19, revelationType: 'meccan' },
  { number: 88, nameAr: 'الغاشية', nameEn: 'Al-Ghashiyah', ayahsCount: 26, revelationType: 'meccan' },
  { number: 89, nameAr: 'الفجر', nameEn: 'Al-Fajr', ayahsCount: 30, revelationType: 'meccan' },
  { number: 90, nameAr: 'البلد', nameEn: 'Al-Balad', ayahsCount: 20, revelationType: 'meccan' },
  { number: 91, nameAr: 'الشمس', nameEn: 'Ash-Shams', ayahsCount: 15, revelationType: 'meccan' },
  { number: 92, nameAr: 'الليل', nameEn: 'Al-Layl', ayahsCount: 21, revelationType: 'meccan' },
  { number: 93, nameAr: 'الضحى', nameEn: 'Ad-Duha', ayahsCount: 11, revelationType: 'meccan' },
  { number: 94, nameAr: 'الشرح', nameEn: 'Ash-Sharh', ayahsCount: 8, revelationType: 'meccan' },
  { number: 95, nameAr: 'التين', nameEn: 'At-Tin', ayahsCount: 8, revelationType: 'meccan' },
  { number: 96, nameAr: 'العلق', nameEn: "Al-'Alaq", ayahsCount: 19, revelationType: 'meccan' },
  { number: 97, nameAr: 'القدر', nameEn: 'Al-Qadr', ayahsCount: 5, revelationType: 'meccan' },
  { number: 98, nameAr: 'البينة', nameEn: 'Al-Bayyinah', ayahsCount: 8, revelationType: 'medinan' },
  { number: 99, nameAr: 'الزلزلة', nameEn: 'Az-Zalzalah', ayahsCount: 8, revelationType: 'medinan' },
  { number: 100, nameAr: 'العاديات', nameEn: "Al-'Adiyat", ayahsCount: 11, revelationType: 'meccan' },
  { number: 101, nameAr: 'القارعة', nameEn: "Al-Qari'ah", ayahsCount: 11, revelationType: 'meccan' },
  { number: 102, nameAr: 'التكاثر', nameEn: 'At-Takathur', ayahsCount: 8, revelationType: 'meccan' },
  { number: 103, nameAr: 'العصر', nameEn: "Al-'Asr", ayahsCount: 3, revelationType: 'meccan' },
  { number: 104, nameAr: 'الهمزة', nameEn: 'Al-Humazah', ayahsCount: 9, revelationType: 'meccan' },
  { number: 105, nameAr: 'الفيل', nameEn: 'Al-Fil', ayahsCount: 5, revelationType: 'meccan' },
  { number: 106, nameAr: 'قريش', nameEn: 'Quraysh', ayahsCount: 4, revelationType: 'meccan' },
  { number: 107, nameAr: 'الماعون', nameEn: "Al-Ma'un", ayahsCount: 7, revelationType: 'meccan' },
  { number: 108, nameAr: 'الكوثر', nameEn: 'Al-Kawthar', ayahsCount: 3, revelationType: 'meccan' },
  { number: 109, nameAr: 'الكافرون', nameEn: 'Al-Kafirun', ayahsCount: 6, revelationType: 'meccan' },
  { number: 110, nameAr: 'النصر', nameEn: 'An-Nasr', ayahsCount: 3, revelationType: 'medinan' },
  { number: 111, nameAr: 'المسد', nameEn: 'Al-Masad', ayahsCount: 5, revelationType: 'meccan' },
  { number: 112, nameAr: 'الإخلاص', nameEn: 'Al-Ikhlas', ayahsCount: 4, revelationType: 'meccan' },
  { number: 113, nameAr: 'الفلق', nameEn: 'Al-Falaq', ayahsCount: 5, revelationType: 'meccan' },
  { number: 114, nameAr: 'الناس', nameEn: 'An-Nas', ayahsCount: 6, revelationType: 'meccan' },
];

export const FAMOUS_RECITERS: ReciterItem[] = [
  {
    id: 'abdulbaset',
    nameAr: 'عبد الباسط عبد الصمد',
    nameEn: 'AbdulBaset AbdulSamad',
    originAr: 'مصر',
    originEn: 'Egypt',
    styleAr: 'حفص وورش مرتل • مصر',
    styleEn: 'Hafs & Warsh Murattal • Egypt',
    portraitStyle: 'azhari',
    imageUrl: 'https://static.qurancdn.com/images/reciters/1/abdelbasset-profile.jpeg?v=1',
    mp3ReciterId: 51,
    mp3MoshafId: 53,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 53,
    mp3WarshMoshafId: 52,
    hafsAudioBase: 'https://server7.mp3quran.net/basit',
    warshAudioBase: 'https://server10.mp3quran.net/basit/Rewayat-Warsh-A-n-Nafi',
  },
  {
    id: 'husary',
    nameAr: 'محمود خليل الحصري',
    nameEn: 'Mahmoud Khalil Al-Husary',
    originAr: 'مصر',
    originEn: 'Egypt',
    styleAr: 'حفص وورش مرتل • مصر',
    styleEn: 'Hafs & Warsh Murattal • Egypt',
    portraitStyle: 'azhari',
    imageUrl: 'https://static.qurancdn.com/images/reciters/5/mahmoud-khalil-al-hussary-profile.png?v=1',
    mp3ReciterId: 118,
    mp3MoshafId: 118,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 118,
    mp3WarshMoshafId: 120,
    hafsAudioBase: 'https://server13.mp3quran.net/husr',
    warshAudioBase: 'https://server13.mp3quran.net/husr/Rewayat-Warsh-A-n-Nafi',
  },
  {
    id: 'minshawi',
    nameAr: 'محمد صديق المنشاوي',
    nameEn: 'Muhammad Siddiq Al-Minshawi',
    originAr: 'مصر',
    originEn: 'Egypt',
    styleAr: 'حفص مرتل • مصر',
    styleEn: 'Hafs Murattal • Egypt',
    portraitStyle: 'azhari',
    imageUrl: 'https://static.qurancdn.com/images/reciters/7/mohamed-siddiq-el-minshawi-profile.jpeg?v=1',
    mp3ReciterId: 112,
    mp3MoshafId: 112,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 112,
    hafsAudioBase: 'https://server10.mp3quran.net/minsh',
  },
  {
    id: 'maher',
    nameAr: 'ماهر المعيقلي',
    nameEn: 'Maher Al-Muaiqly',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'إمام الحرم المكي • السعودية',
    styleEn: 'Imam of Makkah • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 102,
    mp3MoshafId: 102,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 102,
    hafsAudioBase: 'https://server12.mp3quran.net/maher',
  },
  {
    id: 'ghamdi',
    nameAr: 'سعد الغامدي',
    nameEn: 'Saad Al-Ghamdi',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'حفص مرتل • السعودية',
    styleEn: 'Hafs Murattal • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 30,
    mp3MoshafId: 30,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 30,
    hafsAudioBase: 'https://server7.mp3quran.net/s_gmd',
  },
  {
    id: 'dosari',
    nameAr: 'ياسر الدوسري',
    nameEn: 'Yasser Al-Dosari',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'إمام الحرم المكي • السعودية',
    styleEn: 'Imam of Makkah • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 92,
    mp3MoshafId: 92,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 92,
    hafsAudioBase: 'https://server11.mp3quran.net/yasser',
  },
  {
    id: 'qatami',
    nameAr: 'ناصر القطامي',
    nameEn: 'Nasser Al-Qatami',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'حفص مرتل • السعودية',
    styleEn: 'Hafs Murattal • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 86,
    mp3MoshafId: 86,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 86,
    hafsAudioBase: 'https://server6.mp3quran.net/qtm',
  },
  {
    id: 'ajmi',
    nameAr: 'أحمد بن علي العجمي',
    nameEn: 'Ahmed Al-Ajmi',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'حفص مرتل • السعودية',
    styleEn: 'Hafs Murattal • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 5,
    mp3MoshafId: 5,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 5,
    hafsAudioBase: 'https://server10.mp3quran.net/ajm',
  },
  {
    id: 'sudais',
    nameAr: 'عبد الرحمن السديس',
    nameEn: 'Abdul Rahman Al-Sudais',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'إمام الحرم المكي • السعودية',
    styleEn: 'Imam of Makkah • KSA',
    portraitStyle: 'gulf',
    imageUrl: 'https://static.qurancdn.com/images/reciters/2/abdul-rahman-al-sudais-profile.jpeg?v=1',
    mp3ReciterId: 54,
    mp3MoshafId: 54,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 54,
    hafsAudioBase: 'https://server11.mp3quran.net/sds',
  },
  {
    id: 'shuraim',
    nameAr: 'سعود الشريم',
    nameEn: 'Saud Al-Shuraim',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'إمام الحرم المكي سابقاً • السعودية',
    styleEn: 'Former Imam • KSA',
    portraitStyle: 'gulf',
    imageUrl: 'https://static.qurancdn.com/images/reciters/8/saoud-shuraim-profile.jpeg?v=1',
    mp3ReciterId: 31,
    mp3MoshafId: 31,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 31,
    hafsAudioBase: 'https://server7.mp3quran.net/shur',
  },
  {
    id: 'hudhaify',
    nameAr: 'علي بن عبد الرحمن الحذيفي',
    nameEn: 'Ali Al-Hudhaify',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'إمام الحرم النبوي • السعودية',
    styleEn: 'Imam of Madinah • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 74,
    mp3MoshafId: 74,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 74,
    hafsAudioBase: 'https://server9.mp3quran.net/hthfi',
  },
  {
    id: 'abkar',
    nameAr: 'إدريس أبكر',
    nameEn: 'Idrees Abkar',
    originAr: 'اليمن',
    originEn: 'Yemen',
    styleAr: 'حفص مرتل • اليمن',
    styleEn: 'Hafs Murattal • Yemen',
    portraitStyle: 'gulf',
    mp3ReciterId: 12,
    mp3MoshafId: 12,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 12,
    hafsAudioBase: 'https://server6.mp3quran.net/abkr',
  },
  {
    id: 'jalil',
    nameAr: 'خالد الجليل',
    nameEn: 'Khalid Al-Jalil',
    originAr: 'السعودية',
    originEn: 'Saudi Arabia',
    styleAr: 'حفص مرتل • السعودية',
    styleEn: 'Hafs Murattal • KSA',
    portraitStyle: 'gulf',
    mp3ReciterId: 20,
    mp3MoshafId: 20,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 20,
    hafsAudioBase: 'https://server10.mp3quran.net/jleel',
  },
  {
    id: 'qazabri',
    nameAr: 'عمر القزابري',
    nameEn: 'Omar Al-Qazabri',
    originAr: 'المغرب',
    originEn: 'Morocco',
    styleAr: 'ورش عن نافع • المغرب',
    styleEn: 'Warsh • Morocco',
    portraitStyle: 'maghrebi',
    mp3ReciterId: 80,
    mp3MoshafId: 80,
    defaultRiwayah: 'warsh',
    mp3WarshMoshafId: 80,
    warshAudioBase: 'https://server9.mp3quran.net/omar_warsh',
  },
  {
    id: 'kouchi',
    nameAr: 'العيون الكوشي',
    nameEn: 'Laayoune El Kouchi',
    originAr: 'المغرب',
    originEn: 'Morocco',
    styleAr: 'ورش عن نافع • المغرب',
    styleEn: 'Warsh • Morocco',
    portraitStyle: 'maghrebi',
    mp3ReciterId: 16,
    mp3MoshafId: 16,
    defaultRiwayah: 'warsh',
    mp3WarshMoshafId: 16,
    warshAudioBase: 'https://server11.mp3quran.net/koshi',
  },
  {
    id: 'yassin',
    nameAr: 'ياسين الجزائري',
    nameEn: 'Yassin Al-Jazaery',
    originAr: 'الجزائر',
    originEn: 'Algeria',
    styleAr: 'ورش عن نافع • الجزائر',
    styleEn: 'Warsh • Algeria',
    portraitStyle: 'maghrebi',
    mp3ReciterId: 14,
    mp3MoshafId: 14,
    defaultRiwayah: 'warsh',
    mp3WarshMoshafId: 14,
    warshAudioBase: 'https://server11.mp3quran.net/qari',
  },
  {
    id: 'mishary',
    nameAr: 'مشاري راشد العفاسي',
    nameEn: 'Mishary Rashid Alafasy',
    originAr: 'الكويت',
    originEn: 'Kuwait',
    styleAr: 'حفص مرتل • الكويت',
    styleEn: 'Hafs Murattal • Kuwait',
    portraitStyle: 'gulf',
    imageUrl: 'https://static.qurancdn.com/images/reciters/6/mishary-rashid-alafasy-profile.jpeg?v=1',
    mp3ReciterId: 123,
    mp3MoshafId: 123,
    defaultRiwayah: 'hafs',
    mp3HafsMoshafId: 123,
    hafsAudioBase: 'https://server8.mp3quran.net/afs',
  },
];

export function findReciterById(reciterId: string): ReciterItem | undefined {
  return FAMOUS_RECITERS.find((r) => r.id === reciterId);
}

export function buildMobileSurahAudioUrl(
  reciter: ReciterItem,
  riwayah: MobileRiwayah,
  surahNumber: number
): string | null {
  const padded = String(surahNumber).padStart(3, '0');
  const base =
    riwayah === 'warsh' ? reciter.warshAudioBase : reciter.hafsAudioBase;
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/${padded}.mp3`;
}

export function normalizeQuranSearchText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findSurahByNumber(surahNumber: number): SurahItem | undefined {
  return ALL_QURAN_SURAHS.find((s) => s.number === surahNumber);
}

export function findReciterByMp3Id(reciterId: number): ReciterItem | undefined {
  return FAMOUS_RECITERS.find((r) => r.mp3ReciterId === reciterId);
}

export function reciterSupportsRiwayah(
  reciter: ReciterItem,
  riwayah: MobileRiwayah
): boolean {
  return riwayah === 'warsh'
    ? Boolean(reciter.mp3WarshMoshafId)
    : Boolean(reciter.mp3HafsMoshafId);
}

export function resolveMobileReciterMoshaf(
  reciter: ReciterItem,
  preferredRiwayah: MobileRiwayah
): { reciterId: number; moshafId: number; riwayah: MobileRiwayah } {
  if (preferredRiwayah === 'warsh' && reciter.mp3WarshMoshafId) {
    return {
      reciterId: reciter.mp3ReciterId,
      moshafId: reciter.mp3WarshMoshafId,
      riwayah: 'warsh',
    };
  }
  if (preferredRiwayah === 'hafs' && reciter.mp3HafsMoshafId) {
    return {
      reciterId: reciter.mp3ReciterId,
      moshafId: reciter.mp3HafsMoshafId,
      riwayah: 'hafs',
    };
  }
  if (reciter.mp3HafsMoshafId) {
    return {
      reciterId: reciter.mp3ReciterId,
      moshafId: reciter.mp3HafsMoshafId,
      riwayah: 'hafs',
    };
  }
  return {
    reciterId: reciter.mp3ReciterId,
    moshafId: reciter.mp3WarshMoshafId || reciter.mp3MoshafId,
    riwayah: 'warsh',
  };
}

const KNOWN_WARSH_MOSHAF_IDS = new Set<number>([52, 120, 80, 16, 14]);

export function detectMobileTrackRiwayah(
  reciterId: number,
  moshafId: number
): MobileRiwayah {
  if (KNOWN_WARSH_MOSHAF_IDS.has(moshafId)) return 'warsh';
  const rec = findReciterByMp3Id(reciterId);
  if (rec && rec.mp3WarshMoshafId === moshafId) return 'warsh';
  return 'hafs';
}

export interface ResolvedMobileTrackRef {
  surah: SurahItem | undefined;
  reciter: ReciterItem | undefined;
  riwayah: MobileRiwayah;
  surahLabelAr: string;
  surahLabelEn: string;
  reciterLabelAr: string;
  reciterLabelEn: string;
  audioUrl: string | null;
}

export function resolveMobileTrackRef(
  reciterId: number,
  moshafId: number,
  surahNumber: number
): ResolvedMobileTrackRef {
  const surah = findSurahByNumber(surahNumber);
  const reciter = findReciterByMp3Id(reciterId);
  const riwayah = detectMobileTrackRiwayah(reciterId, moshafId);
  const fallbackReciter = reciter || FAMOUS_RECITERS[0];
  const audioUrl = reciter
    ? buildMobileSurahAudioUrl(reciter, riwayah, surahNumber)
    : buildMobileSurahAudioUrl(fallbackReciter, fallbackReciter.defaultRiwayah, surahNumber);

  return {
    surah,
    reciter,
    riwayah,
    surahLabelAr: surah ? `سورة ${surah.nameAr}` : `سورة #${surahNumber}`,
    surahLabelEn: surah ? `Surah ${surah.nameEn}` : `Surah #${surahNumber}`,
    reciterLabelAr: reciter ? reciter.nameAr : `القارئ #${reciterId}`,
    reciterLabelEn: reciter ? reciter.nameEn : `Reciter #${reciterId}`,
    audioUrl,
  };
}

