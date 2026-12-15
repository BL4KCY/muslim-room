export type RiwayahType = 'hafs' | 'warsh';

export interface WebSurahItem {
  number: number;
  nameAr: string;
  nameEn: string;
  meaningEn: string;
  ayahsCount: number;
  revelationType: 'meccan' | 'medinan';
}

export interface PopularReciter {
  id: string;
  nameEn: string;
  nameAr: string;
  nationalityEn: string;
  nationalityAr: string;
  imageUrl?: string;
  portraitStyle: 'gulf' | 'azhari' | 'maghrebi';
  accentColor: string;
  defaultRiwayah: RiwayahType;
  hafsAudioBase: string;
  warshAudioBase: string;
  hafsSurahs?: number[]; // undefined = all 114 surahs
  warshSurahs?: number[]; // undefined = all 114 surahs
  mp3ReciterId: number;
  mp3HafsMoshafId?: number;
  mp3WarshMoshafId?: number;
}

export const WEB_QURAN_SURAHS: WebSurahItem[] = [
  { number: 1, nameAr: 'سُورَةُ الفَاتِحَةِ', nameEn: 'Al-Fatihah', meaningEn: 'The Opening', ayahsCount: 7, revelationType: 'meccan' },
  { number: 2, nameAr: 'سُورَةُ البَقَرَةِ', nameEn: 'Al-Baqarah', meaningEn: 'The Cow', ayahsCount: 286, revelationType: 'medinan' },
  { number: 3, nameAr: 'سُورَةُ آلِ عِمْرَانَ', nameEn: "Ali 'Imran", meaningEn: 'Family of Imran', ayahsCount: 200, revelationType: 'medinan' },
  { number: 4, nameAr: 'سُورَةُ النِّسَاءِ', nameEn: "An-Nisa'", meaningEn: 'The Women', ayahsCount: 176, revelationType: 'medinan' },
  { number: 5, nameAr: 'سُورَةُ المَائِدَةِ', nameEn: "Al-Ma'idah", meaningEn: 'The Table Spread', ayahsCount: 120, revelationType: 'medinan' },
  { number: 6, nameAr: 'سُورَةُ الأَنْعَامِ', nameEn: "Al-An'am", meaningEn: 'The Cattle', ayahsCount: 165, revelationType: 'meccan' },
  { number: 7, nameAr: 'سُورَةُ الأَعْرَافِ', nameEn: "Al-A'raf", meaningEn: 'The Heights', ayahsCount: 206, revelationType: 'meccan' },
  { number: 8, nameAr: 'سُورَةُ الأَنْفَالِ', nameEn: 'Al-Anfal', meaningEn: 'The Spoils of War', ayahsCount: 75, revelationType: 'medinan' },
  { number: 9, nameAr: 'سُورَةُ التَّوْبَةِ', nameEn: 'At-Tawbah', meaningEn: 'The Repentance', ayahsCount: 129, revelationType: 'medinan' },
  { number: 10, nameAr: 'سُورَةُ يُونُسَ', nameEn: 'Yunus', meaningEn: 'Jonah', ayahsCount: 109, revelationType: 'meccan' },
  { number: 11, nameAr: 'سُورَةُ هُودٍ', nameEn: 'Hud', meaningEn: 'Hud', ayahsCount: 123, revelationType: 'meccan' },
  { number: 12, nameAr: 'سُورَةُ يُوسُفَ', nameEn: 'Yusuf', meaningEn: 'Joseph', ayahsCount: 111, revelationType: 'meccan' },
  { number: 13, nameAr: 'سُورَةُ الرَّعْدِ', nameEn: "Ar-Ra'd", meaningEn: 'The Thunder', ayahsCount: 43, revelationType: 'medinan' },
  { number: 14, nameAr: 'سُورَةُ إِبْرَاهِيمَ', nameEn: 'Ibrahim', meaningEn: 'Abraham', ayahsCount: 52, revelationType: 'meccan' },
  { number: 15, nameAr: 'سُورَةُ الحِجْرِ', nameEn: 'Al-Hijr', meaningEn: 'The Rocky Tract', ayahsCount: 99, revelationType: 'meccan' },
  { number: 16, nameAr: 'سُورَةُ النَّحْلِ', nameEn: 'An-Nahl', meaningEn: 'The Bee', ayahsCount: 128, revelationType: 'meccan' },
  { number: 17, nameAr: 'سُورَةُ الإِسْرَاءِ', nameEn: "Al-Isra'", meaningEn: 'The Night Journey', ayahsCount: 111, revelationType: 'meccan' },
  { number: 18, nameAr: 'سُورَةُ الكَهْفِ', nameEn: 'Al-Kahf', meaningEn: 'The Cave', ayahsCount: 110, revelationType: 'meccan' },
  { number: 19, nameAr: 'سُورَةُ مَرْيَمَ', nameEn: 'Maryam', meaningEn: 'Mary', ayahsCount: 98, revelationType: 'meccan' },
  { number: 20, nameAr: 'سُورَةُ طه', nameEn: 'Ta-Ha', meaningEn: 'Ta-Ha', ayahsCount: 135, revelationType: 'meccan' },
  { number: 21, nameAr: 'سُورَةُ الأَنْبِيَاءِ', nameEn: 'Al-Anbiya', meaningEn: 'The Prophets', ayahsCount: 112, revelationType: 'meccan' },
  { number: 22, nameAr: 'سُورَةُ الحَجِّ', nameEn: 'Al-Hajj', meaningEn: 'The Pilgrimage', ayahsCount: 78, revelationType: 'medinan' },
  { number: 23, nameAr: 'سُورَةُ المُؤْمِنُونَ', nameEn: "Al-Mu'minun", meaningEn: 'The Believers', ayahsCount: 118, revelationType: 'meccan' },
  { number: 24, nameAr: 'سُورَةُ النُّورِ', nameEn: 'An-Nur', meaningEn: 'The Light', ayahsCount: 64, revelationType: 'medinan' },
  { number: 25, nameAr: 'سُورَةُ الفُرْقَانِ', nameEn: 'Al-Furqan', meaningEn: 'The Criterion', ayahsCount: 77, revelationType: 'meccan' },
  { number: 26, nameAr: 'سُورَةُ الشُّعَرَاءِ', nameEn: "Ash-Shu'ara'", meaningEn: 'The Poets', ayahsCount: 227, revelationType: 'meccan' },
  { number: 27, nameAr: 'سُورَةُ النَّمْلِ', nameEn: 'An-Naml', meaningEn: 'The Ant', ayahsCount: 93, revelationType: 'meccan' },
  { number: 28, nameAr: 'سُورَةُ القَصَصِ', nameEn: 'Al-Qasas', meaningEn: 'The Stories', ayahsCount: 88, revelationType: 'meccan' },
  { number: 29, nameAr: 'سُورَةُ العَنْكَبُوتِ', nameEn: "Al-'Ankabut", meaningEn: 'The Spider', ayahsCount: 69, revelationType: 'meccan' },
  { number: 30, nameAr: 'سُورَةُ الرُّومِ', nameEn: 'Ar-Rum', meaningEn: 'The Romans', ayahsCount: 60, revelationType: 'meccan' },
  { number: 31, nameAr: 'سُورَةُ لُقْمَانَ', nameEn: 'Luqman', meaningEn: 'Luqman', ayahsCount: 34, revelationType: 'meccan' },
  { number: 32, nameAr: 'سُورَةُ السَّجْدَةِ', nameEn: 'As-Sajdah', meaningEn: 'The Prostration', ayahsCount: 30, revelationType: 'meccan' },
  { number: 33, nameAr: 'سُورَةُ الأَحْزَابِ', nameEn: 'Al-Ahzab', meaningEn: 'The Combined Forces', ayahsCount: 73, revelationType: 'medinan' },
  { number: 34, nameAr: 'سُورَةُ سَبَإٍ', nameEn: "Saba'", meaningEn: 'Sheba', ayahsCount: 54, revelationType: 'meccan' },
  { number: 35, nameAr: 'سُورَةُ فَاطِرٍ', nameEn: 'Fatir', meaningEn: 'Originator', ayahsCount: 45, revelationType: 'meccan' },
  { number: 36, nameAr: 'سُورَةُ يسٓ', nameEn: 'Ya-Sin', meaningEn: 'Ya Sin', ayahsCount: 83, revelationType: 'meccan' },
  { number: 37, nameAr: 'سُورَةُ الصَّافَّاتِ', nameEn: 'As-Saffat', meaningEn: 'Those Ranged in Ranks', ayahsCount: 182, revelationType: 'meccan' },
  { number: 38, nameAr: 'سُورَةُ صٓ', nameEn: 'Sad', meaningEn: 'The Letter Sad', ayahsCount: 88, revelationType: 'meccan' },
  { number: 39, nameAr: 'سُورَةُ الزُّمَرِ', nameEn: 'Az-Zumar', meaningEn: 'The Troops', ayahsCount: 75, revelationType: 'meccan' },
  { number: 40, nameAr: 'سُورَةُ غَافِرٍ', nameEn: 'Ghafir', meaningEn: 'The Forgiver', ayahsCount: 85, revelationType: 'meccan' },
  { number: 41, nameAr: 'سُورَةُ فُصِّلَتْ', nameEn: 'Fussilat', meaningEn: 'Explained in Detail', ayahsCount: 54, revelationType: 'meccan' },
  { number: 42, nameAr: 'سُورَةُ الشُّورَىٰ', nameEn: 'Ash-Shura', meaningEn: 'The Consultation', ayahsCount: 53, revelationType: 'meccan' },
  { number: 43, nameAr: 'سُورَةُ الزُّخْرُفِ', nameEn: 'Az-Zukhruf', meaningEn: 'The Ornaments of Gold', ayahsCount: 89, revelationType: 'meccan' },
  { number: 44, nameAr: 'سُورَةُ الدُّخَانِ', nameEn: 'Ad-Dukhan', meaningEn: 'The Smoke', ayahsCount: 59, revelationType: 'meccan' },
  { number: 45, nameAr: 'سُورَةُ الجَاثِيَةِ', nameEn: 'Al-Jathiyah', meaningEn: 'The Crouching', ayahsCount: 37, revelationType: 'meccan' },
  { number: 46, nameAr: 'سُورَةُ الأَحْقَافِ', nameEn: 'Al-Ahqaf', meaningEn: 'The Wind-Curved Sandhills', ayahsCount: 35, revelationType: 'meccan' },
  { number: 47, nameAr: 'سُورَةُ مُحَمَّدٍ', nameEn: 'Muhammad', meaningEn: 'Muhammad', ayahsCount: 38, revelationType: 'medinan' },
  { number: 48, nameAr: 'سُورَةُ الفَتْحِ', nameEn: 'Al-Fath', meaningEn: 'The Victory', ayahsCount: 29, revelationType: 'medinan' },
  { number: 49, nameAr: 'سُورَةُ الحُجُرَاتِ', nameEn: 'Al-Hujurat', meaningEn: 'The Rooms', ayahsCount: 18, revelationType: 'medinan' },
  { number: 50, nameAr: 'سُورَةُ قٓ', nameEn: 'Qaf', meaningEn: 'The Letter Qaf', ayahsCount: 45, revelationType: 'meccan' },
  { number: 51, nameAr: 'سُورَةُ الذَّارِيَاتِ', nameEn: 'Adh-Dhariyat', meaningEn: 'The Winnowing Winds', ayahsCount: 60, revelationType: 'meccan' },
  { number: 52, nameAr: 'سُورَةُ الطُّورِ', nameEn: 'At-Tur', meaningEn: 'The Mount', ayahsCount: 49, revelationType: 'meccan' },
  { number: 53, nameAr: 'سُورَةُ النَّجْمِ', nameEn: 'An-Najm', meaningEn: 'The Star', ayahsCount: 62, revelationType: 'meccan' },
  { number: 54, nameAr: 'سُورَةُ القَمَرِ', nameEn: 'Al-Qamar', meaningEn: 'The Moon', ayahsCount: 55, revelationType: 'meccan' },
  { number: 55, nameAr: 'سُورَةُ الرَّحْمَٰنِ', nameEn: 'Ar-Rahman', meaningEn: 'The Most Merciful', ayahsCount: 78, revelationType: 'medinan' },
  { number: 56, nameAr: 'سُورَةُ الوَاقِعَةِ', nameEn: "Al-Waqi'ah", meaningEn: 'The Inevitable', ayahsCount: 96, revelationType: 'meccan' },
  { number: 57, nameAr: 'سُورَةُ الحَدِيدِ', nameEn: 'Al-Hadid', meaningEn: 'The Iron', ayahsCount: 29, revelationType: 'medinan' },
  { number: 58, nameAr: 'سُورَةُ المُجَادَلَةِ', nameEn: 'Al-Mujadilah', meaningEn: 'The Pleading Woman', ayahsCount: 22, revelationType: 'medinan' },
  { number: 59, nameAr: 'سُورَةُ الحَشْرِ', nameEn: 'Al-Hashr', meaningEn: 'The Exile', ayahsCount: 24, revelationType: 'medinan' },
  { number: 60, nameAr: 'سُورَةُ المُمْتَحَنَةِ', nameEn: 'Al-Mumtahanah', meaningEn: 'She That Is To Be Examined', ayahsCount: 13, revelationType: 'medinan' },
  { number: 61, nameAr: 'سُورَةُ الصَّفِّ', nameEn: 'As-Saff', meaningEn: 'The Ranks', ayahsCount: 14, revelationType: 'medinan' },
  { number: 62, nameAr: 'سُورَةُ الجُمُعَةِ', nameEn: "Al-Jumu'ah", meaningEn: 'The Congregation', ayahsCount: 11, revelationType: 'medinan' },
  { number: 63, nameAr: 'سُورَةُ المُنَافِقُونَ', nameEn: 'Al-Munafiqun', meaningEn: 'The Hypocrites', ayahsCount: 11, revelationType: 'medinan' },
  { number: 64, nameAr: 'سُورَةُ التَّغَابُنِ', nameEn: 'At-Taghabun', meaningEn: 'The Mutual Disillusion', ayahsCount: 18, revelationType: 'medinan' },
  { number: 65, nameAr: 'سُورَةُ الطَّلَاقِ', nameEn: 'At-Talaq', meaningEn: 'The Divorce', ayahsCount: 12, revelationType: 'medinan' },
  { number: 66, nameAr: 'سُورَةُ التَّحْرِيمِ', nameEn: 'At-Tahrim', meaningEn: 'The Prohibition', ayahsCount: 12, revelationType: 'medinan' },
  { number: 67, nameAr: 'سُورَةُ المُلْكِ', nameEn: 'Al-Mulk', meaningEn: 'The Sovereignty', ayahsCount: 30, revelationType: 'meccan' },
  { number: 68, nameAr: 'سُورَةُ القَلَمِ', nameEn: 'Al-Qalam', meaningEn: 'The Pen', ayahsCount: 52, revelationType: 'meccan' },
  { number: 69, nameAr: 'سُورَةُ الحَاقَّةِ', nameEn: 'Al-Haqqah', meaningEn: 'The Reality', ayahsCount: 52, revelationType: 'meccan' },
  { number: 70, nameAr: 'سُورَةُ المَعَارِجِ', nameEn: "Al-Ma'arij", meaningEn: 'The Ascending Stairways', ayahsCount: 44, revelationType: 'meccan' },
  { number: 71, nameAr: 'سُورَةُ نُوحٍ', nameEn: 'Nuh', meaningEn: 'Noah', ayahsCount: 28, revelationType: 'meccan' },
  { number: 72, nameAr: 'سُورَةُ الجِنِّ', nameEn: 'Al-Jinn', meaningEn: 'The Jinn', ayahsCount: 28, revelationType: 'meccan' },
  { number: 73, nameAr: 'سُورَةُ المُزَّمِّلِ', nameEn: 'Al-Muzzammil', meaningEn: 'The Enshrouded One', ayahsCount: 20, revelationType: 'meccan' },
  { number: 74, nameAr: 'سُورَةُ المُدَّثِّرِ', nameEn: 'Al-Muddaththir', meaningEn: 'The Cloaked One', ayahsCount: 56, revelationType: 'meccan' },
  { number: 75, nameAr: 'سُورَةُ القِيَامَةِ', nameEn: 'Al-Qiyamah', meaningEn: 'The Resurrection', ayahsCount: 40, revelationType: 'meccan' },
  { number: 76, nameAr: 'سُورَةُ الإِنْسَانِ', nameEn: 'Al-Insan', meaningEn: 'The Human', ayahsCount: 31, revelationType: 'medinan' },
  { number: 77, nameAr: 'سُورَةُ المُرْسَلَاتِ', nameEn: 'Al-Mursalat', meaningEn: 'The Emissaries', ayahsCount: 50, revelationType: 'meccan' },
  { number: 78, nameAr: 'سُورَةُ النَّبَإِ', nameEn: "An-Naba'", meaningEn: 'The Tidings', ayahsCount: 40, revelationType: 'meccan' },
  { number: 79, nameAr: 'سُورَةُ النَّازِعَاتِ', nameEn: "An-Nazi'at", meaningEn: 'Those Who Drag Forth', ayahsCount: 46, revelationType: 'meccan' },
  { number: 80, nameAr: 'سُورَةُ عَبَسَ', nameEn: "'Abasa", meaningEn: 'He Frowned', ayahsCount: 42, revelationType: 'meccan' },
  { number: 81, nameAr: 'سُورَةُ التَّكْوِيرِ', nameEn: 'At-Takwir', meaningEn: 'The Overthrowing', ayahsCount: 29, revelationType: 'meccan' },
  { number: 82, nameAr: 'سُورَةُ الانْفِطَارِ', nameEn: 'Al-Infitar', meaningEn: 'The Cleaving', ayahsCount: 19, revelationType: 'meccan' },
  { number: 83, nameAr: 'سُورَةُ المُطَفِّفِينَ', nameEn: 'Al-Mutaffifin', meaningEn: 'The Defrauding', ayahsCount: 36, revelationType: 'meccan' },
  { number: 84, nameAr: 'سُورَةُ الانْشِقَاقِ', nameEn: 'Al-Inshiqaq', meaningEn: 'The Sundering', ayahsCount: 25, revelationType: 'meccan' },
  { number: 85, nameAr: 'سُورَةُ البُرُوجِ', nameEn: 'Al-Buruj', meaningEn: 'The Mansions of the Stars', ayahsCount: 22, revelationType: 'meccan' },
  { number: 86, nameAr: 'سُورَةُ الطَّارِقِ', nameEn: 'At-Tariq', meaningEn: 'The Nightcomer', ayahsCount: 17, revelationType: 'meccan' },
  { number: 87, nameAr: 'سُورَةُ الأَعْلَىٰ', nameEn: "Al-A'la", meaningEn: 'The Most High', ayahsCount: 19, revelationType: 'meccan' },
  { number: 88, nameAr: 'سُورَةُ الغَاشِيَةِ', nameEn: 'Al-Ghashiyah', meaningEn: 'The Overwhelming', ayahsCount: 26, revelationType: 'meccan' },
  { number: 89, nameAr: 'سُورَةُ الفَجْرِ', nameEn: 'Al-Fajr', meaningEn: 'The Dawn', ayahsCount: 30, revelationType: 'meccan' },
  { number: 90, nameAr: 'سُورَةُ البَلَدِ', nameEn: 'Al-Balad', meaningEn: 'The City', ayahsCount: 20, revelationType: 'meccan' },
  { number: 91, nameAr: 'سُورَةُ الشَّمْسِ', nameEn: 'Ash-Shams', meaningEn: 'The Sun', ayahsCount: 15, revelationType: 'meccan' },
  { number: 92, nameAr: 'سُورَةُ اللَّيْلِ', nameEn: 'Al-Layl', meaningEn: 'The Night', ayahsCount: 21, revelationType: 'meccan' },
  { number: 93, nameAr: 'سُورَةُ الضُّحَىٰ', nameEn: 'Ad-Duha', meaningEn: 'The Morning Hours', ayahsCount: 11, revelationType: 'meccan' },
  { number: 94, nameAr: 'سُورَةُ الشَّرْحِ', nameEn: 'Ash-Sharh', meaningEn: 'The Relief', ayahsCount: 8, revelationType: 'meccan' },
  { number: 95, nameAr: 'سُورَةُ التِّينِ', nameEn: 'At-Tin', meaningEn: 'The Fig', ayahsCount: 8, revelationType: 'meccan' },
  { number: 96, nameAr: 'سُورَةُ العَلَقِ', nameEn: "Al-'Alaq", meaningEn: 'The Clot', ayahsCount: 19, revelationType: 'meccan' },
  { number: 97, nameAr: 'سُورَةُ القَدْرِ', nameEn: 'Al-Qadr', meaningEn: 'The Power', ayahsCount: 5, revelationType: 'meccan' },
  { number: 98, nameAr: 'سُورَةُ البَيِّنَةِ', nameEn: 'Al-Bayyinah', meaningEn: 'The Clear Proof', ayahsCount: 8, revelationType: 'medinan' },
  { number: 99, nameAr: 'سُورَةُ الزَّلْزَلَةِ', nameEn: 'Az-Zalzalah', meaningEn: 'The Earthquake', ayahsCount: 8, revelationType: 'medinan' },
  { number: 100, nameAr: 'سُورَةُ العَادِيَاتِ', nameEn: "Al-'Adiyat", meaningEn: 'The Courser', ayahsCount: 11, revelationType: 'meccan' },
  { number: 101, nameAr: 'سُورَةُ القَارِعَةِ', nameEn: "Al-Qari'ah", meaningEn: 'The Calamity', ayahsCount: 11, revelationType: 'meccan' },
  { number: 102, nameAr: 'سُورَةُ التَّكَاثُرِ', nameEn: 'At-Takathur', meaningEn: 'The Rivalry in World Increase', ayahsCount: 8, revelationType: 'meccan' },
  { number: 103, nameAr: 'سُورَةُ العَصْرِ', nameEn: "Al-'Asr", meaningEn: 'The Declining Day', ayahsCount: 3, revelationType: 'meccan' },
  { number: 104, nameAr: 'سُورَةُ الهُمَزَةِ', nameEn: 'Al-Humazah', meaningEn: 'The Traducer', ayahsCount: 9, revelationType: 'meccan' },
  { number: 105, nameAr: 'سُورَةُ الفِيلِ', nameEn: 'Al-Fil', meaningEn: 'The Elephant', ayahsCount: 5, revelationType: 'meccan' },
  { number: 106, nameAr: 'سُورَةُ قُرَيْشٍ', nameEn: 'Quraysh', meaningEn: 'Quraysh', ayahsCount: 4, revelationType: 'meccan' },
  { number: 107, nameAr: 'سُورَةُ المَاعُونِ', nameEn: "Al-Ma'un", meaningEn: 'The Small Kindnesses', ayahsCount: 7, revelationType: 'meccan' },
  { number: 108, nameAr: 'سُورَةُ الكَوْثَرِ', nameEn: 'Al-Kawthar', meaningEn: 'The Abundance', ayahsCount: 3, revelationType: 'meccan' },
  { number: 109, nameAr: 'سُورَةُ الكَافِرُونَ', nameEn: 'Al-Kafirun', meaningEn: 'The Disbelievers', ayahsCount: 6, revelationType: 'meccan' },
  { number: 110, nameAr: 'سُورَةُ النَّصْرِ', nameEn: 'An-Nasr', meaningEn: 'The Divine Support', ayahsCount: 3, revelationType: 'medinan' },
  { number: 111, nameAr: 'سُورَةُ المَسَدِ', nameEn: 'Al-Masad', meaningEn: 'The Palm Fiber', ayahsCount: 5, revelationType: 'meccan' },
  { number: 112, nameAr: 'سُورَةُ الإِخْلَاصِ', nameEn: 'Al-Ikhlas', meaningEn: 'The Sincerity', ayahsCount: 4, revelationType: 'meccan' },
  { number: 113, nameAr: 'سُورَةُ الفَلَقِ', nameEn: 'Al-Falaq', meaningEn: 'The Daybreak', ayahsCount: 5, revelationType: 'meccan' },
  { number: 114, nameAr: 'سُورَةُ النَّاسِ', nameEn: 'An-Nas', meaningEn: 'Mankind', ayahsCount: 6, revelationType: 'meccan' },
];

export const POPULAR_RECITERS: PopularReciter[] = [
  {
    id: 'saud-al-shuraim',
    nameEn: 'Saud Al-Shuraim',
    nameAr: 'سعود الشريم',
    nationalityEn: 'Saudi Arabia',
    nationalityAr: 'السعودية',
    imageUrl: 'https://static.qurancdn.com/images/reciters/8/saoud-shuraim-profile.jpeg?v=1',
    portraitStyle: 'gulf',
    accentColor: '#1B5241',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server7.mp3quran.net/shur',
    warshAudioBase: 'https://server13.mp3quran.net/husr/Rewayat-Warsh-A-n-Nafi',
    warshSurahs: [1, 2, 18, 19, 36, 55, 56, 67, 78, 87, 93, 112, 113, 114],
    mp3ReciterId: 31,
    mp3HafsMoshafId: 31,
  },
  {
    id: 'abdulbaset-abdulsamad',
    nameEn: 'AbdulBaset AbdulSamad',
    nameAr: 'عبد الباسط عبد الصمد',
    nationalityEn: 'Egypt',
    nationalityAr: 'مصر',
    imageUrl: 'https://static.qurancdn.com/images/reciters/1/abdelbasset-profile.jpeg?v=1',
    portraitStyle: 'azhari',
    accentColor: '#234E40',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server7.mp3quran.net/basit',
    warshAudioBase: 'https://server10.mp3quran.net/basit/Rewayat-Warsh-A-n-Nafi',
    mp3ReciterId: 51,
    mp3HafsMoshafId: 53,
    mp3WarshMoshafId: 52,
  },
  {
    id: 'mahmoud-al-husary',
    nameEn: 'Mahmoud Khalil Al-Husary',
    nameAr: 'محمود خليل الحصري',
    nationalityEn: 'Egypt',
    nationalityAr: 'مصر',
    imageUrl: 'https://static.qurancdn.com/images/reciters/5/mahmoud-khalil-al-hussary-profile.png?v=1',
    portraitStyle: 'azhari',
    accentColor: '#1A4B3C',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server13.mp3quran.net/husr',
    warshAudioBase: 'https://server13.mp3quran.net/husr/Rewayat-Warsh-A-n-Nafi',
    mp3ReciterId: 118,
    mp3HafsMoshafId: 118,
    mp3WarshMoshafId: 120,
  },
  {
    id: 'omar-al-qazabri',
    nameEn: 'Omar Al-Qazabri',
    nameAr: 'عمر القزابري',
    nationalityEn: 'Morocco',
    nationalityAr: 'المغرب',
    portraitStyle: 'maghrebi',
    accentColor: '#1F5442',
    defaultRiwayah: 'warsh',
    hafsAudioBase: 'https://server9.mp3quran.net/omar_warsh',
    warshAudioBase: 'https://server9.mp3quran.net/omar_warsh',
    hafsSurahs: [1, 2, 3, 18, 19, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 80,
    mp3WarshMoshafId: 80,
  },
  {
    id: 'muhammad-al-minshawi',
    nameEn: 'Muhammad Siddiq Al-Minshawi',
    nameAr: 'محمد صديق المنشاوي',
    nationalityEn: 'Egypt',
    nationalityAr: 'مصر',
    imageUrl: 'https://static.qurancdn.com/images/reciters/7/mohamed-siddiq-el-minshawi-profile.jpeg?v=1',
    portraitStyle: 'azhari',
    accentColor: '#184739',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server10.mp3quran.net/minsh',
    warshAudioBase: 'https://server13.mp3quran.net/husr/Rewayat-Warsh-A-n-Nafi',
    warshSurahs: [1, 2, 12, 18, 19, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 112,
    mp3HafsMoshafId: 112,
  },
  {
    id: 'maher-al-muaiqly',
    nameEn: 'Maher Al-Muaiqly',
    nameAr: 'ماهر المعيقلي',
    nationalityEn: 'Saudi Arabia',
    nationalityAr: 'السعودية',
    portraitStyle: 'gulf',
    accentColor: '#1B4F3F',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server12.mp3quran.net/maher',
    warshAudioBase: 'https://server9.mp3quran.net/omar_warsh',
    warshSurahs: [1, 18, 36, 55, 56, 67, 78, 87, 93, 112, 113, 114],
    mp3ReciterId: 102,
    mp3HafsMoshafId: 102,
  },
  {
    id: 'laayoune-el-kouchi',
    nameEn: 'Laayoune El Kouchi',
    nameAr: 'العيون الكوشي',
    nationalityEn: 'Morocco',
    nationalityAr: 'المغرب',
    portraitStyle: 'maghrebi',
    accentColor: '#1D5241',
    defaultRiwayah: 'warsh',
    hafsAudioBase: 'https://server11.mp3quran.net/koshi',
    warshAudioBase: 'https://server11.mp3quran.net/koshi',
    hafsSurahs: [1, 18, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 16,
    mp3WarshMoshafId: 16,
  },
  {
    id: 'yasser-al-dosari',
    nameEn: 'Yasser Al-Dosari',
    nameAr: 'ياسر الدوسري',
    nationalityEn: 'Saudi Arabia',
    nationalityAr: 'السعودية',
    portraitStyle: 'gulf',
    accentColor: '#164537',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server11.mp3quran.net/yasser',
    warshAudioBase: 'https://server11.mp3quran.net/koshi',
    warshSurahs: [1, 18, 19, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 92,
    mp3HafsMoshafId: 92,
  },
  {
    id: 'saad-al-ghamdi',
    nameEn: 'Saad Al-Ghamdi',
    nameAr: 'سعد الغامدي',
    nationalityEn: 'Saudi Arabia',
    nationalityAr: 'السعودية',
    portraitStyle: 'gulf',
    accentColor: '#1E5443',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server7.mp3quran.net/s_gmd',
    warshAudioBase: 'https://server10.mp3quran.net/basit/Rewayat-Warsh-A-n-Nafi',
    warshSurahs: [1, 2, 18, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 30,
    mp3HafsMoshafId: 30,
  },
  {
    id: 'yassin-al-jazaery',
    nameEn: 'Yassin Al-Jazaery',
    nameAr: 'ياسين الجزائري',
    nationalityEn: 'Algeria',
    nationalityAr: 'الجزائر',
    portraitStyle: 'maghrebi',
    accentColor: '#194B3B',
    defaultRiwayah: 'warsh',
    hafsAudioBase: 'https://server11.mp3quran.net/qari',
    warshAudioBase: 'https://server11.mp3quran.net/qari',
    hafsSurahs: [1, 18, 36, 55, 56, 67, 78, 112, 113, 114],
    mp3ReciterId: 14,
    mp3WarshMoshafId: 14,
  },
  {
    id: 'mishary-alafasy',
    nameEn: 'Mishary Rashid Alafasy',
    nameAr: 'مشاري راشد العفاسي',
    nationalityEn: 'Kuwait',
    nationalityAr: 'الكويت',
    portraitStyle: 'gulf',
    accentColor: '#1B5241',
    defaultRiwayah: 'hafs',
    hafsAudioBase: 'https://server8.mp3quran.net/afs',
    warshAudioBase: 'https://server8.mp3quran.net/afs',
    mp3ReciterId: 123,
    mp3HafsMoshafId: 123,
  },
];

export interface MostListenedSurahItem {
  id: string;
  surahNumber: number;
  reciterId: string;
  riwayah: RiwayahType;
  listensLabelEn: string;
  listensLabelAr: string;
}

export const MOST_LISTENED_SURAHS: MostListenedSurahItem[] = [
  {
    id: 'ml-maryam-shuraim',
    surahNumber: 19,
    reciterId: 'saud-al-shuraim',
    riwayah: 'hafs',
    listensLabelEn: '3.6M plays',
    listensLabelAr: '3.6 مليون استماع',
  },
  {
    id: 'ml-kahf-basit',
    surahNumber: 18,
    reciterId: 'abdulbaset-abdulsamad',
    riwayah: 'hafs',
    listensLabelEn: '3.4M plays',
    listensLabelAr: '3.4 مليون استماع',
  },
  {
    id: 'ml-yasin-husary',
    surahNumber: 36,
    reciterId: 'mahmoud-al-husary',
    riwayah: 'hafs',
    listensLabelEn: '2.9M plays',
    listensLabelAr: '2.9 مليون استماع',
  },
  {
    id: 'ml-baqarah-qazabri',
    surahNumber: 2,
    reciterId: 'omar-al-qazabri',
    riwayah: 'warsh',
    listensLabelEn: '2.7M plays',
    listensLabelAr: '2.7 مليون استماع',
  },
  {
    id: 'ml-rahman-minshawi',
    surahNumber: 55,
    reciterId: 'muhammad-al-minshawi',
    riwayah: 'hafs',
    listensLabelEn: '2.5M plays',
    listensLabelAr: '2.5 مليون استماع',
  },
  {
    id: 'ml-mulk-maher',
    surahNumber: 67,
    reciterId: 'maher-al-muaiqly',
    riwayah: 'hafs',
    listensLabelEn: '2.2M plays',
    listensLabelAr: '2.2 مليون استماع',
  },
  {
    id: 'ml-yusuf-kouchi',
    surahNumber: 12,
    reciterId: 'laayoune-el-kouchi',
    riwayah: 'warsh',
    listensLabelEn: '1.9M plays',
    listensLabelAr: '1.9 مليون استماع',
  },
  {
    id: 'ml-waqiah-dosari',
    surahNumber: 56,
    reciterId: 'yasser-al-dosari',
    riwayah: 'hafs',
    listensLabelEn: '1.8M plays',
    listensLabelAr: '1.8 مليون استماع',
  },
  {
    id: 'ml-maryam-ghamdi',
    surahNumber: 19,
    reciterId: 'saad-al-ghamdi',
    riwayah: 'hafs',
    listensLabelEn: '1.6M plays',
    listensLabelAr: '1.6 مليون استماع',
  },
  {
    id: 'ml-taha-jazaery',
    surahNumber: 20,
    reciterId: 'yassin-al-jazaery',
    riwayah: 'warsh',
    listensLabelEn: '1.4M plays',
    listensLabelAr: '1.4 مليون استماع',
  },
];

export function buildSurahAudioUrl(
  reciter: PopularReciter,
  riwayah: RiwayahType,
  surahNumber: number
): string {
  const padded = String(surahNumber).padStart(3, '0');
  const base = riwayah === 'warsh' ? reciter.warshAudioBase : reciter.hafsAudioBase;
  return `${base}/${padded}.mp3`;
}

export function formatSurahDuration(surah: WebSurahItem): string {
  // Approximate recitation duration based on verse count & surah length
  const estimatedSeconds =
    surah.number === 1
      ? 68
      : surah.number === 2
        ? 8070
        : Math.max(42, Math.round(surah.ayahsCount * 16.5));
  const hours = Math.floor(estimatedSeconds / 3600);
  const minutes = Math.floor((estimatedSeconds % 3600) / 60);
  const seconds = estimatedSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}


const MOBILE_EXTRA_RECITERS: Record<
  number,
  { nameEn: string; nameAr: string; audioBase: string }
> = {
  86: {
    nameEn: 'Nasser Al-Qatami',
    nameAr: 'ناصر القطامي',
    audioBase: 'https://server6.mp3quran.net/qtm',
  },
  5: {
    nameEn: 'Ahmed Al-Ajmi',
    nameAr: 'أحمد بن علي العجمي',
    audioBase: 'https://server10.mp3quran.net/ajm',
  },
  54: {
    nameEn: 'Abdul Rahman Al-Sudais',
    nameAr: 'عبد الرحمن السديس',
    audioBase: 'https://server11.mp3quran.net/sds',
  },
  74: {
    nameEn: 'Ali Al-Hudhaify',
    nameAr: 'علي بن عبد الرحمن الحذيفي',
    audioBase: 'https://server9.mp3quran.net/hthfi',
  },
  12: {
    nameEn: 'Idrees Abkar',
    nameAr: 'إدريس أبكر',
    audioBase: 'https://server6.mp3quran.net/abkr',
  },
  20: {
    nameEn: 'Khalid Al-Jalil',
    nameAr: 'خالد الجليل',
    audioBase: 'https://server10.mp3quran.net/jleel',
  },
};

const KNOWN_WEB_WARSH_MOSHAF_IDS = new Set<number>([52, 120, 80, 16, 14]);

export function resolveReciterMp3Target(
  reciter: PopularReciter,
  preferredRiwayah: RiwayahType
): { reciterId: number; moshafId: number; riwayah: RiwayahType } {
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
    moshafId: reciter.mp3WarshMoshafId || reciter.mp3ReciterId,
    riwayah: 'warsh',
  };
}

export function resolveWebTrackDisplay(
  reciterId: number,
  moshafId: number,
  fallbackReciterName: string
): {
  reciter: PopularReciter;
  nameEn: string;
  nameAr: string;
  riwayah: RiwayahType;
} {
  const found = POPULAR_RECITERS.find((r) => r.mp3ReciterId === reciterId);
  if (found) {
    const riwayah: RiwayahType =
      found.mp3WarshMoshafId === moshafId ||
      KNOWN_WEB_WARSH_MOSHAF_IDS.has(moshafId)
        ? 'warsh'
        : 'hafs';
    return {
      reciter: found,
      nameEn: found.nameEn,
      nameAr: found.nameAr,
      riwayah,
    };
  }
  const extra = MOBILE_EXTRA_RECITERS[reciterId];
  return {
    reciter: POPULAR_RECITERS[0],
    nameEn: extra ? extra.nameEn : fallbackReciterName,
    nameAr: extra ? extra.nameAr : fallbackReciterName,
    riwayah: KNOWN_WEB_WARSH_MOSHAF_IDS.has(moshafId) ? 'warsh' : 'hafs',
  };
}

export function resolveWebVoteTrackRef(
  reciterId: number,
  moshafId: number,
  surahNumber: number
): {
  surah: WebSurahItem;
  reciter: PopularReciter;
  reciterNameEn: string;
  reciterNameAr: string;
  riwayah: RiwayahType;
  audioUrl: string;
} {
  const surah =
    WEB_QURAN_SURAHS.find((s) => s.number === surahNumber) ||
    WEB_QURAN_SURAHS[0];
  const padded = String(surah.number).padStart(3, '0');
  const found = POPULAR_RECITERS.find((r) => r.mp3ReciterId === reciterId);
  if (found) {
    const riwayah: RiwayahType =
      found.mp3WarshMoshafId === moshafId ||
      KNOWN_WEB_WARSH_MOSHAF_IDS.has(moshafId)
        ? 'warsh'
        : 'hafs';
    return {
      surah,
      reciter: found,
      reciterNameEn: found.nameEn,
      reciterNameAr: found.nameAr,
      riwayah,
      audioUrl: buildSurahAudioUrl(found, riwayah, surah.number),
    };
  }
  const extra = MOBILE_EXTRA_RECITERS[reciterId];
  if (extra) {
    return {
      surah,
      reciter: POPULAR_RECITERS[0],
      reciterNameEn: extra.nameEn,
      reciterNameAr: extra.nameAr,
      riwayah: 'hafs',
      audioUrl: `${extra.audioBase}/${padded}.mp3`,
    };
  }
  return {
    surah,
    reciter: POPULAR_RECITERS[0],
    reciterNameEn: `Reciter #${reciterId}`,
    reciterNameAr: `القارئ #${reciterId}`,
    riwayah: KNOWN_WEB_WARSH_MOSHAF_IDS.has(moshafId) ? 'warsh' : 'hafs',
    audioUrl: buildSurahAudioUrl(POPULAR_RECITERS[0], 'hafs', surah.number),
  };
}
