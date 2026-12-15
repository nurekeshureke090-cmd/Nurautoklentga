/**
 * Demo-mode mock data — used ONLY when NEXT_PUBLIC_DEMO === '1' (local visual QA).
 * Never enabled in production builds. Backend is untouched.
 */
import type {
  User,
  YouTubeChannel,
  YouTubeStats,
  YouTubeVideo,
  Niche,
  ResearchResult,
  AIAnalysisResponse,
  VideoIdea,
  VideoIdeasResponse,
  ScoredIdea,
  Script,
  Thumbnail,
  AudioLanguages,
  EdgeVoice,
  DemoAudio,
  VoiceoverResponse,
  ImageGenerationResponse,
  VideoGenerationResponse,
  VideoUploadResponse,
} from '@/types';

export const DEMO = process.env.NEXT_PUBLIC_DEMO === '1';

export const demoUser: User = {
  id: 999,
  email: 'shuhratmadaminov509@gmail.com',
  name: 'Shuhrat Madaminov',
  avatar: null,
  googleId: 'demo',
};

export const demoChannel: YouTubeChannel = {
  channelId: 'UCnurauto_demo',
  channelName: 'Qorong\'u Hikoyalar',
  channelHandle: 'qoronguhikoyalar',
  thumbnail: null,
  subscriberCount: 128400,
  connectedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
  tokenExpiry: new Date(Date.now() + 29 * 86400_000).toISOString(),
};

export const demoStats: YouTubeStats = {
  subscriberCount: 128400,
  viewCount: 9432100,
  videoCount: 87,
};

export const demoVideos: YouTubeVideo[] = [
  { id: 'v1', title: 'Qorong\'u podvaldan kelgan ovoz — hech kim u yerga tushmagan', description: '', thumbnail: '', publishedAt: new Date().toISOString(), viewCount: 482000, likeCount: 31000, commentCount: 4200, duration: '14:32' },
  { id: 'v2', title: 'Kechasi soat 3 da eshik taqilladi — kamera hammasini yozib oldi', description: '', thumbnail: '', publishedAt: new Date(Date.now() - 4 * 86400_000).toISOString(), viewCount: 391000, likeCount: 27000, commentCount: 3100, duration: '11:08' },
  { id: 'v3', title: 'Bu qishloqda 40 yil hech kim yashamagan — sababi topildi', description: '', thumbnail: '', publishedAt: new Date(Date.now() - 8 * 86400_000).toISOString(), viewCount: 224000, likeCount: 15400, commentCount: 1900, duration: '16:45' },
  { id: 'v4', title: 'O\'qituvchimning uyidagi sir — 20 yildan keyin ochildi', description: '', thumbnail: '', publishedAt: new Date(Date.now() - 12 * 86400_000).toISOString(), viewCount: 187000, likeCount: 12800, commentCount: 1400, duration: '12:10' },
  { id: 'v5', title: 'Mehmonxonaning 13-xonasi — tunovchi birorta ham qaytmagan', description: '', thumbnail: '', publishedAt: new Date(Date.now() - 16 * 86400_000).toISOString(), viewCount: 156000, likeCount: 9900, commentCount: 1100, duration: '10:55' },
  { id: 'v6', title: 'Eski radio birdan ishga tushdi — 1987 yilgi xabarni uzatdi', description: '', thumbnail: '', publishedAt: new Date(Date.now() - 20 * 86400_000).toISOString(), viewCount: 128000, likeCount: 8700, commentCount: 960, duration: '13:21' },
];

export const demoNiches: Niche[] = [
  { id: 'horror', name: 'Horror Stories', language: 'en' },
  { id: 'horror_espanol', name: 'Horror Español', language: 'es' },
  { id: 'alien_dance', name: 'Alien Dance (Kids)', language: 'en' },
  { id: 'war_stories', name: 'War Stories', language: 'en' },
  { id: 'history', name: 'Uncover History', language: 'en' },
  { id: 'vault_verse', name: '2D Animation', language: 'en' },
  { id: 'entire_history', name: 'Full History Documentaries', language: 'en' },
  { id: 'roblox', name: 'Roblox Gaming', language: 'en' },
];

export function demoResearch(niche: string): ResearchResult {
  return {
    niche,
    language: niche === 'horror_espanol' ? 'es' : 'en',
    videoCount: 326,
    averageViews: 48200,
    averageLikes: 2650,
    averageComments: 310,
    keywords: [
      { keyword: 'abandoned house', count: 42, percentage: 13 },
      { keyword: 'midnight knock', count: 31, percentage: 9.5 },
      { keyword: 'true story horror', count: 28, percentage: 8.6 },
      { keyword: 'unexplained sounds', count: 24, percentage: 7.4 },
      { keyword: 'what happened next', count: 19, percentage: 5.8 },
      { keyword: 'silent forest', count: 15, percentage: 4.6 },
    ],
    titlePatterns: [
      { pattern: 'U [joy] dan kelgan ovoz — hech kim [natija]', count: 14, examples: ['Qorong\'u podvaldan kelgan ovoz'] },
      { pattern: 'Kechasi soat 3 da [voqea] bo\'ldi', count: 11, examples: ['Kechasi soat 3 da eshik taqilladi'] },
      { pattern: 'Bu [joy]da N yil hech kim yashamagan', count: 8, examples: ['Bu qishloqda 40 yil hech kim yashamagan'] },
    ],
    competitors: [
      { channelId: 'c1', channelName: 'Mr. Nightmare', averageViews: 540000, totalVideos: 480, uploadFrequency: 'Haftada 2' },
      { channelId: 'c2', channelName: 'Dark Stories', averageViews: 390000, totalVideos: 320, uploadFrequency: 'Haftada 3' },
      { channelId: 'c3', channelName: 'Haunted Files', averageViews: 210000, totalVideos: 190, uploadFrequency: 'Haftada 1' },
      { channelId: 'c4', channelName: 'Night Shift Tales', averageViews: 140000, totalVideos: 260, uploadFrequency: 'Haftada 2' },
    ],
    generatedAt: new Date().toISOString(),
  };
}

export const demoAnalysis: AIAnalysisResponse = {
  analysis: {
    marketSummary: 'Qo\'rqinchli hikoyalar nishasi YouTube\'da barqaror o\'sishda: "true story" (haqiqiy hikoya) formati eng yuqori ushlab turish koeffitsiyentiga ega. Yetakchi kanallar 10–16 daqiqalik videolarda shaxsiy hikoya qahramoni nuqtai nazaridan foydalanadi. Auditoriya kuchli hissiy javob va "bu haqiqatan sodir bo\'lganmi?" savolini qidiradi.',
    successfulPatterns: [
      'Birinchi 15 soniyada "men buni hech kimga aytmaganman" tipidagi ildim (hook) ishlatish',
      'Hikoyani birinchi shaxs tilidan, vaqt va joy aniqligi bilan aytib berish',
      'Ovoz effektlari (eshik g\'ichirlashi, shovqin) bilan sukunatni keskinlashtirish',
      'Video oxirida "izohlarda yozing: sizning hududingizda shunday voqea bo\'lganmi?" chaqiruvi',
    ],
    avoidPatterns: [
      'Ortiqcha qo\'rqinchli "jump scare" bilan boshlash — tomoshabinlar yopib qo\'yadi',
      'Hikoyani cho\'zish — 16 daqiqadan oshsa ushlab turish tushadi',
      'Yolg\'ondan ogohlantiruvchi sarlavhalar (clickbait) — obro\'ga putur yetkazadi',
      'Sifatsiz AI ovoz yoki sun\'iy kulgi fonlari',
    ],
    contentGaps: [
      'Shaharlarda (urban legends) sodir bo\'lgan hikoyalar kam yoritilgan',
      '"Tasdiqlanmagan hujjatli" format — arxiv suratlari bilan',
      'O\'zbek va Markaziy Osiyo qo\'rqinchli afsonalari bozorida deyarli raqobatchi yo\'q',
    ],
    recommendedDirection: 'Eng kuchli imkoniyat: "haqiqiy hikoya + mahalliy joylashuv" — O\'zbekiston va Markaziy Osiyodagi real joylar asosidagi hikoyalar bilan boshlang, keyin global auditoriyaga kengaytiring.',
    audienceProfile: '16–34 yosh, mobil qurilmada asosan kechki vaqt (21:00–00:00) tomosha qiladi; qisqa ijtimoiy tarmoq reelaridan kelgan, to\'liq hikoyaga chanqoq auditoriya.',
    confidence: 0.87,
  },
  metrics: { responseTime: 4300, totalTokens: 8700, model: 'gemini-3.6-flash' },
};

const rawIdeas: VideoIdea[] = [
  {
    id: 1,
    title: 'Uyning tagida 20 yil yopiq qolgan eshik — bir kechada ochildi',
    hook: 'Men bu uyda 10 yil yashadim va podvaldagi eshik umuman borligini bilmasdim...',
    summary: 'Yangi ko\'chib kelgan oila eski uydagi devor ortidan yopiq eshik topadi. Har kecha orqasidan tirnalish ovozi keladi.',
    whyItWillWork: '"yopiq eshik" siri har bir tomoshabinni qiziqtiradi — ochiq savol tug\'diradi',
    targetEmotion: 'Qiziqish + qo\'rquv',
    viralScore: 92,
    estimatedCTR: '9.4%',
    estimatedRetention: '68%',
    competition: 'Low',
    difficulty: 'Medium',
    estimatedDuration: '12-14 daqiqa',
    thumbnailConcept: 'Yoritilmagan podval zinapoyasi, og\'ir temir eshik tirqishidan tushayotgan sovuq ko\'k yorug\'lik va soya',
    thumbnailText: 'ESHIK ORQASIDA NIMA BOR?',
    searchKeywords: ['hidden door', 'basement mystery', 'house secrets'],
    targetAudience: 'Qo\'rqinchli hikoya va sirlarga qiziqan 16–34 yoshlar',
    seriesPotential: 8,
    contentGapUsed: 'horror',
    risks: ['Hikoya oxiri zaif bo\'lsa, tomoshabinlar norozi bo\'lishi mumkin'],
    nextPossibleVideos: ['Eshik ochilgach nima topildi?', 'Uyning avvalgi egalari qayerda?'],
  },
  {
    id: 2,
    title: 'Kechasi soat 3:07 da telefonimga noma\'lum raqamdan qo\'ng\'iroq keldi',
    hook: 'Raqam mening o\'lik do\'stimnikiga tegishli edi. U 2 yil oldin vafot etgan edi...',
    summary: 'Hikoyachi kechasi noma\'lum qo\'ng\'iroqni qabul qiladi va karnaydan o\'z ovozi eshitiladi — ertasi kuni sodir bo\'ladigan voqeani ogohlantiradi.',
    whyItWillWork: 'Telefon qo\'ng\'irog\'i universal va hammaga tanish — darhol identifikatsiya qilish oson',
    targetEmotion: 'Sovuq ter + hayrat',
    viralScore: 95,
    estimatedCTR: '11.2%',
    estimatedRetention: '74%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '10-12 daqiqa',
    thumbnailConcept: 'Tungi xonada yorqin ekran yuzni yoritadi, soat 3:07 ko\'rinadi',
    thumbnailText: 'SOAT 3:07 DA QO\'NG\'IROQ',
    searchKeywords: ['3am call', 'phone call horror', 'dead friend call'],
    targetAudience: 'Paranormal hodisalarga ishonuvchi yosh auditoriya',
    seriesPotential: 9,
    contentGapUsed: 'horror',
    risks: ['Shunga o\'xshash hikoyalar ko\'p — ildimni kuchli qilish kerak'],
    nextPossibleVideos: ['Qo\'ng\'iroq yana keldi — bu safar taslim bo\'ldim'],
  },
  {
    id: 3,
    title: 'Ishdan kech qaytganimda kvartiramdagi hamma narsa almashtirilgan edi',
    hook: 'Kalitim eshikga mos keldi, lekin ichkarida meniki bo\'lmagan mebellar turardi...',
    summary: 'Oddiy ish kunidan keyin uyga qaytgan hikoyachi o\'z kvartirasi o\'rnida butunlay boshqa interyerni ko\'radi — biroq hamma uning xotirasida yashayotganini da\'vo qiladi.',
    whyItWillWork: 'Paralel olam / xotira mavzusi hozir eng trend mavzulardan',
    targetEmotion: 'Sarguzasht + chalkashlik',
    viralScore: 88,
    estimatedCTR: '8.9%',
    estimatedRetention: '71%',
    competition: 'Medium',
    difficulty: 'Hard',
    estimatedDuration: '14-16 daqiqa',
    thumbnailConcept: 'Bir xil xona — ikki xil ko\'rinish, oynada aks boshqa odam',
    thumbnailText: 'BU MENING UYIM EMAS',
    searchKeywords: ['wrong apartment', 'memory horror', 'parallel reality'],
    targetAudience: 'Ilmiy fantastika va psixologik triller muxlislari',
    seriesPotential: 7,
    contentGapUsed: 'horror',
    risks: ['Murakkab syujet — ssenariy juda puxta bo\'lishi kerak'],
    nextPossibleVideos: ['Oynadagi aks mening qo\'limni ko\'tarmadi'],
  },
  {
    id: 4,
    title: 'Qishloqdagi buvilar nima uchun tun yarmida oynalarni yopishadi?',
    hook: 'Mahalliy buvim: "Oyna ochiq qolsa — kimdir ichkariga qaraydi. Va sen unga qarama", dedi.',
    summary: 'Kuzatuvchi qishloq an\'analarini o\'rganib, har bir xonadonda takrorlanadigan marosimning ildizini topadi.',
    whyItWillWork: 'Mahalliy folklor + tadqiqot formati — hozir kuchli o\'sishda',
    targetEmotion: 'G\'alati tuyg\'u + qiziqish',
    viralScore: 91,
    estimatedCTR: '9.6%',
    estimatedRetention: '69%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '11-13 daqiqa',
    thumbnailConcept: 'Tungi qishloq ko\'chasi, barcha oynalar yopiq, oydin tunda bitta ochiq oynadan qarayotgan siluet',
    thumbnailText: 'OYNAGA QARAMA!',
    searchKeywords: ['village folklore', 'window at night', 'turkic legends'],
    targetAudience: 'Folklor va madaniyatga qiziqadigan keng auditoriya',
    seriesPotential: 8,
    contentGapUsed: 'horror',
    risks: ['Folklor materiallari tekshirilmasa ishonchsiz ko\'rinishi mumkin'],
    nextPossibleVideos: ['Buvilarning taqiqlagan ikkinchi narsasi'],
  },
  {
    id: 5,
    title: 'Yo\'l chetidagi uy — har kuni o\'taman, lekin hech qachon egasini ko\'rmaganman',
    hook: 'Uy har doim yorug\' edi. Lekin hech kim undan chiqmadi ham, kirmadi ham...',
    summary: 'Haydovchi har kuni o\'tadigan yo\'lidagi sirli uyni kuzatadi va bir kuni to\'xtashga qaror qiladi.',
    whyItWillWork: '"Har kuni ko\'radigan joy" siri — tomoshabin ham o\'z hayotidan misol keltiradi',
    targetEmotion: 'Qo\'rquv + qiziqish',
    viralScore: 89,
    estimatedCTR: '9.1%',
    estimatedRetention: '67%',
    competition: 'Medium',
    difficulty: 'Medium',
    estimatedDuration: '12-15 daqiqa',
    thumbnailConcept: 'Kechki tumanli yo\'l, chetda yolg\'iz yorug\' derazali eski uy, oldinda mashina faralari',
    thumbnailText: 'YO\'L CHETIDAGI UY SIRI',
    searchKeywords: ['roadside house', 'never seen owner', 'driving horror'],
    targetAudience: 'Uzun yo\'l va sayohat mavzulariga qiziqadiganlar',
    seriesPotential: 6,
    contentGapUsed: 'horror',
    risks: ['Sekin rivojlanish — ildimga alohida e\'tibor'],
    nextPossibleVideos: ['Ichkarida meni kimdir kutib turardi'],
  },
  {
    id: 6,
    title: 'Kasseta yozuvida: "Agar buni eshitsang, sen allaqachon kechikkan"',
    hook: 'Chodirdan eski kasseta topdim. Orqa tomonida qo\'l yozuvi bilan bitta jumla bor edi.',
    summary: 'Kemping paytida topilgan kassetadagi ovoz 3 kundan keyin sodir bo\'ladigan voqeani aytadi — va o\'sha kun keladi.',
    whyItWillWork: 'VHS/nostalgiya + vaqt paradoksi — hozirgi retro trend bilan mos',
    targetEmotion: 'Sovuq ter + hayrat',
    viralScore: 94,
    estimatedCTR: '10.8%',
    estimatedRetention: '73%',
    competition: 'Low',
    difficulty: 'Hard',
    estimatedDuration: '13-16 daqiqa',
    thumbnailConcept: 'Eski kasseta va magnitofon, qorong\'u o\'rmon chodiri ichida fonar yorug\'ida',
    thumbnailText: 'SEN ALLAQACHON KECHIKKAN',
    searchKeywords: ['old tape found', 'cassette message', 'time warning horror'],
    targetAudience: 'Retro va paranormal muxlislari',
    seriesPotential: 8,
    contentGapUsed: 'horror',
    risks: ['Texnik jihatlar (kasseta ovozi) sifatli bo\'lishi shart'],
    nextPossibleVideos: ['Kasseta davomi — 3 kundan keyin yana'],
  },
  {
    id: 7,
    title: 'Tungi smenadagi qorovul: "7-qavatda lift o\'zi to\'xtaydi — lekin bino 6 qavatli"',
    hook: 'Men yangi ishga kirganimda menga bitta qoidani aytishdi: lift 7-raqamni ko\'rsatsa, eshikdan chiqma.',
    summary: 'Kasalxona eski binosida tungi navbatchi bo\'lib ishlagan yigit liftning mavjud bo\'lmagan 7-qavatga ko\'tarilganini kameraga muhrlaydi.',
    whyItWillWork: 'Tungi smena qoidalari ("Rules horror") YouTube\'da eng yuqori CTR beradigan format',
    targetEmotion: 'Klaustrofobiya + hayajon',
    viralScore: 96,
    estimatedCTR: '11.8%',
    estimatedRetention: '76%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '12-14 daqiqa',
    thumbnailConcept: 'Eski lift ichidan ko\'rinish, qizil yonib turgan "7" raqami, yarim ochiq eshik ortida qorong\'u yo\'lak',
    thumbnailText: '7-QAVATGA CHIQMA!',
    searchKeywords: ['elevator horror', 'night shift rules', '7th floor mystery'],
    targetAudience: 'Tungi smena va shahar afsonalari muxlislari',
    seriesPotential: 9,
    contentGapUsed: 'horror',
    risks: ['Qoidalar ro\'yxati mantiqiy bog\'lanishi zarur'],
    nextPossibleVideos: ['Qorovul daftaridagi 4-qoida nima edi?'],
  },
  {
    id: 8,
    title: 'O\'rmon markazidagi zina — u hech qayerga olib bormaydi, lekin tepada ovoz bor',
    hook: 'Qidiruv-qutqaruv guruhida 8 yil ishladim. O\'rmonda yolg\'iz turgan zinani ko\'rsangiz, yaqinlashmang.',
    summary: 'Tog\'li o\'rmonda yo\'qolgan sayyohni qidirayotgan qutqaruvchilar daraxtlar orasida beton zinapoyaga duch kelishadi.',
    whyItWillWork: 'Qutqaruvchilar hikoyalari va o\'rmon sirlari doimiy ravishda millionlab ko\'rish yig\'adi',
    targetEmotion: 'Sirli qo\'rquv + qiziqish',
    viralScore: 93,
    estimatedCTR: '10.4%',
    estimatedRetention: '72%',
    competition: 'Low',
    difficulty: 'Medium',
    estimatedDuration: '13-15 daqiqa',
    thumbnailConcept: 'Qalin tumanli o\'rmon o\'rtasida hech qayerga ulanmagan eski tosh zina, tepasida qizil chiroq',
    thumbnailText: 'ZINAGA QADAM BOSMA',
    searchKeywords: ['stairs in the woods', 'search and rescue horror', 'forest mystery'],
    targetAudience: 'Tabiat va mistik voqealar muxlislari',
    seriesPotential: 9,
    contentGapUsed: 'horror',
    risks: ['Atmosferani ovoz dizayni bilan ushlab turish kerak'],
    nextPossibleVideos: ['Ikkinchi qutqaruvchi nima uchun o\'rmondan qaytmadi?'],
  },
  {
    id: 9,
    title: '1943-yilgi okop kundaligi: "Tunda ikkala tomon ham o\'q uzishni to\'xtatdi"',
    hook: 'Buvam urushdan qaytganida bitta medal va qora charm daftar olib kelgan. Uni o\'limidan oldin ochishga ruxsat bermadi.',
    summary: 'Ikkinchi jahon urushida qamalda qolgan bo\'linma tuman ichida dushman emas, balki uchinchi noma\'lum kuchga duch kelgani haqida tarixiy-hujjatli hikoya.',
    whyItWillWork: 'Urush tarixi + ochilmagan arxiv kundaligi katta yoshdagi va yosh auditoriyani birdek tortadi',
    targetEmotion: 'Hayrat + tarixiy zo\'riqish',
    viralScore: 94,
    estimatedCTR: '10.6%',
    estimatedRetention: '75%',
    competition: 'Low',
    difficulty: 'Medium',
    estimatedDuration: '14-17 daqiqa',
    thumbnailConcept: '1943-yilgi tungi okop, tuman ichida askar silueti va eski sariq chiroq yorug\'idagi kundalik',
    thumbnailText: '1943: MAXFIY KUNDALIK',
    searchKeywords: ['war stories', 'trench diary 1943', 'unexplained war history'],
    targetAudience: 'Harbiy tarix va hujjatli hikoyalar muxlislari',
    seriesPotential: 8,
    contentGapUsed: 'war_stories',
    risks: ['Tarixiy detallar aniq bo\'lishi kerak'],
    nextPossibleVideos: ['Arxivdan topilgan 2-xat: Komandir buyrug\'i'],
  },
  {
    id: 10,
    title: 'Qadimgi Samarqand ostidagi yopiq tunnel — arxeologlar nima uchun qazishni to\'xtatdi?',
    hook: '1978-yilgi ekspeditsiya hisobotining oxirgi 4 sahifasi haligacha maxfiy saqlanadi...',
    summary: 'Qadimiy shahar ostidagi yerosti suv yo\'llarini o\'rgangan arxeologlar guruhi muhrlangan xonaga duch keladi va ekspeditsiya bir kechada yopiladi.',
    whyItWillWork: 'Markaziy Osiyo tarixi va arxeologik sirlar — raqobatsiz va juda qiziqarli mavzu',
    targetEmotion: 'Kashfiyot + sir',
    viralScore: 95,
    estimatedCTR: '11.4%',
    estimatedRetention: '74%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '12-15 daqiqa',
    thumbnailConcept: 'Qadimgi g\'ishtli yerosti tonneli, mash\'ala yorug\'ida ko\'ringan bronza muhrli darvoza',
    thumbnailText: '1978: YOPILGAN QAZILMA',
    searchKeywords: ['ancient samarkand', 'underground tunnel history', 'forbidden archaeology'],
    targetAudience: 'Tarix, sivilizatsiyalar va arxeologiya muxlislari',
    seriesPotential: 9,
    contentGapUsed: 'history',
    risks: ['Afsona va tarixiy faktni muvozanatda berish lozim'],
    nextPossibleVideos: ['Buxoro arkining yerosti yo\'li qayerga olib boradi?'],
  },
  {
    id: 11,
    title: 'Kuzatuv kamerasi soat 02:14 da o\'z-o\'zidan burildi — uyda yolg\'iz edim',
    hook: 'Yangi xavfsizlik kamerasini o\'rnatganimda telefonga bildirishnoma keldi: "Mehmonxonada harakat aniqlandi".',
    summary: 'Aqlli uy tizimi tunda egasi uxlab yotganida uy ichida kimdir yurganini qayd etadi, ammo eshiklar ichkaridan qulflangan edi.',
    whyItWillWork: 'Smart-home va kuzatuv kamerasi kadrlari zamonaviy tomoshabinda eng kuchli qo\'rquv uyg\'otadi',
    targetEmotion: 'Xavotir + shok',
    viralScore: 93,
    estimatedCTR: '10.9%',
    estimatedRetention: '71%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '10-13 daqiqa',
    thumbnailConcept: 'Tungi yashil infraqizil kamera kadri (CCTV), koridorda turgan soya va "02:14 REC" yozuvi',
    thumbnailText: 'KAMERA BUNI YOZIB OLDI',
    searchKeywords: ['security camera horror', 'home alone at night', 'cctv caught'],
    targetAudience: 'Zamonaviy triller va real voqealar auditoriyasi',
    seriesPotential: 8,
    contentGapUsed: 'horror',
    risks: ['Kulminatsiyani 8-daqiqagacha ushlab turish kerak'],
    nextPossibleVideos: ['Ikkinchi kamera chordoqda nimani ko\'rsatdi?'],
  },
  {
    id: 12,
    title: 'El Susurro del Sótano: La puerta que nadie abrió en 30 años',
    hook: 'Mudarse a una casa antigua en las afueras parecía un sueño, hasta que escuchamos tres golpes desde abajo...',
    summary: 'Una familia descubre una trampilla sellada con cadenas bajo la alfombra del comedor y grabaciones antiguas del propietario anterior.',
    whyItWillWork: 'El formato de misterio doméstico tiene altísima retención en el mercado hispanohablante',
    targetEmotion: 'Suspenso + escalofrío',
    viralScore: 94,
    estimatedCTR: '10.7%',
    estimatedRetention: '73%',
    competition: 'Low',
    difficulty: 'Easy',
    estimatedDuration: '12-14 daqiqa',
    thumbnailConcept: 'Trampilla antigua con cadenas rotas en un sótano oscuro iluminada por una linterna roja',
    thumbnailText: 'NO ABRAS EL SÓTANO',
    searchKeywords: ['horror espanol', 'puerta secreta', 'historia real terror'],
    targetAudience: 'Audiencia hispanohablante de historias de terror y misterio',
    seriesPotential: 9,
    contentGapUsed: 'horror_espanol',
    risks: ['Mantener ritmo tenso desde el primer minuto'],
    nextPossibleVideos: ['Las cintas encontradas en el sótano'],
  },
];

const scored = (raw: VideoIdea, score: number): ScoredIdea => ({
  ...raw,
  score,
  scoreBreakdown: {
    viralPotential: Math.min(99, score + 3),
    competitionGap: Math.min(98, score + 1),
    audienceFit: 93,
    originality: Math.max(85, score - 1),
    executionFeasibility: Math.max(86, score - 2),
  },
});

let ideaCallCounter = 0;

export function generateDemoIdeas(niche?: string): VideoIdeasResponse {
  ideaCallCounter += 1;
  // Filter or prioritize by niche, then rotate by ideaCallCounter so every click gives fresh ideas
  const preferred = niche
    ? rawIdeas.filter((i) => i.contentGapUsed === niche)
    : [];
  const others = rawIdeas.filter((i) => !preferred.includes(i));
  const combined = [...preferred, ...others];

  const offset = ((ideaCallCounter - 1) * 3) % combined.length;
  const rotated = [
    ...combined.slice(offset),
    ...combined.slice(0, offset),
  ].slice(0, 6);

  const ideas = rotated.map((item, idx) => ({
    ...item,
    id: idx + 1,
  }));

  const sortedForTop = [...ideas]
    .sort((a, b) => b.viralScore - a.viralScore)
    .slice(0, 3)
    .map((idea) => scored(idea, idea.viralScore));

  return {
    ideas,
    topIdeas: sortedForTop,
  };
}

export const demoIdeas: VideoIdeasResponse = generateDemoIdeas('horror');

const COLOR_PALETTES = [
  { primary: '#0b1020', secondary: '#1b2440', accent: '#22d3ee', highlight: '#f0abfc' },
  { primary: '#140b1c', secondary: '#2d1238', accent: '#f43f5e', highlight: '#fbbf24' },
  { primary: '#081814', secondary: '#12352c', accent: '#10b981', highlight: '#a7f3d0' },
  { primary: '#1a1108', secondary: '#362210', accent: '#f59e0b', highlight: '#fde68a' },
];

export function buildDemoThumbnail(idea?: Partial<VideoIdea>): Thumbnail {
  const title = idea?.title?.trim() || 'Uyning tagida 20 yil yopiq qolgan eshik — bir kechada ochildi';
  const conceptText =
    idea?.thumbnailConcept?.trim() ||
    `${title} — yuqori kontrastli kinematografik YouTube miniatyura sahnasi, kuchli soya va dramatik yorug'lik.`;
  const primaryOverlay =
    idea?.thumbnailText?.trim()?.toUpperCase() ||
    title.split('—')[0]!.trim().slice(0, 28).toUpperCase();
  const secondaryOverlay =
    idea?.title?.includes('—')
      ? idea.title.split('—')[1]!.trim().toUpperCase().slice(0, 36)
      : (idea?.targetEmotion?.toUpperCase() || 'HAQIQIY VOQEA');

  const paletteIdx = Math.abs((idea?.id ?? title.length) % COLOR_PALETTES.length);
  const colors = COLOR_PALETTES[paletteIdx]!;

  const prompt = `Cinematic 4K YouTube thumbnail, ${conceptText}. Topic: "${title}". Dramatic rim lighting, deep atmospheric shadows, ultra-detailed photorealistic textures, intense suspenseful mood, movie poster composition, high contrast color grading (${colors.accent} and ${colors.highlight} accents), 16:9 aspect ratio, no watermark`;

  return {
    concept: `${conceptText}. Mavzu: "${title}". Qorong'u fon va markaziy ob'ektda keskin yorug'lik kontrasti.`,
    prompt,
    visualElements: {
      background: `Qorong'u va tumanli muhit — "${title}" atmosferasiga mos chuqur soyalar`,
      foreground: conceptText,
      focus: `Asosiy sirli detal va "${primaryOverlay}" yozuvi uchun bo'sh kontrast zona`,
      hiddenDetails: [
        'Orqa fonda zo\'rg\'a ko\'rinadigan sirli siluet',
        'Yorug\'lik chizig\'ida chang zarralari va keskin soya',
      ],
    },
    colors,
    textOverlay: {
      primary: primaryOverlay,
      secondary: secondaryOverlay,
    },
    composition: {
      rule: 'Rule of Thirds',
      subjectPosition: 'Right third',
      textPosition: 'Top left',
      depthLayers: 3,
    },
    mood: idea?.targetEmotion || 'Qorong\'u, jiddiy, sirli',
    style: 'Realistik, kinematografik 4K, YouTube yuqori CTR uslubi',
  };
}

export const demoThumbnail: Thumbnail = buildDemoThumbnail(rawIdeas[0]);

export function buildDemoScript(idea?: Partial<VideoIdea>): Script {
  const title = idea?.title?.trim() || rawIdeas[0]!.title;
  const hook = idea?.hook?.trim() || rawIdeas[0]!.hook;
  const summary = idea?.summary?.trim() || rawIdeas[0]!.summary;
  const concept = idea?.thumbnailConcept?.trim() || rawIdeas[0]!.thumbnailConcept;

  return {
    title,
    hook,
    structure: [
      {
        part: 1,
        timecode: '00:00',
        type: 'intro',
        content: `${hook}\n\nMen bu voqeani uzoq vaqt hech kimga aytmadim. Lekin bugun barcha tafsilotlarni ochiq aytib bermoqchiman: ${summary}`,
        visual: `Cinematic opening shot: ${concept}, dark moody lighting, slow camera push-in`,
        audio: 'Past atmosfera shovqini, yurak urishi va sokin kirish ohangi',
        tone: 'Jim, sirli',
        durationSeconds: 30,
      },
      {
        part: 2,
        timecode: '02:45',
        type: 'story_1',
        content: `Hammasi oddiy kechada boshlandi. "${title}" haqida ilk belgilar paydo bo'lganida hech kim bunga jiddiy e'tibor bermagan edi.\n\nAmmo birinchi kechadayoq g'alati tovushlar va tushunarsiz izlar paydo bo'la boshladi.`,
        visual: `First clue scene for "${title}", dim corridor with flickering warm light and deep blue shadows`,
        audio: 'Sekin qadam tovushi, eshik g\'ichirlashi',
        tone: 'Zo\'riqish, qiziqish',
        durationSeconds: 35,
      },
      {
        part: 3,
        timecode: '06:10',
        type: 'story_2',
        content: `Ikkinchi kuni vaziyat butunlay o'zgardi. Biz topgan dalillar bu shunchaki tasodif emasligini ko'rsatdi.\n\nYaqinroq borib tekshirganimizda, u yerda yillar davomida yashirilgan haqiqat yuzaga chiqdi.`,
        visual: `Close-up dramatic reveal of hidden object in shadows, flashlight beam cutting through dust, "${concept}"`,
        audio: 'Keskin sukunat va past bas chastotali taranglik',
        tone: 'Hayajon, qo\'rquv',
        durationSeconds: 35,
      },
      {
        part: 4,
        timecode: '09:30',
        type: 'story_3',
        content: `Eng dahshatli qismi tun yarmidan keyin sodir bo'ldi. Biz kutmagan voqea barcha taxminlarimizni ostin-ustun qildi.\n\nO'sha lahzada orqaga yo'l yo'qligini tushundik.`,
        visual: `Climax scene: high contrast silhouette standing at the threshold, dramatic rim lighting, "${title}"`,
        audio: 'Shamol uvillashi, tez nafas olish ovozi',
        tone: 'Kulminatsiya, sovuq',
        durationSeconds: 40,
      },
      {
        part: 5,
        timecode: '12:15',
        type: 'conclusion',
        content: `Oradan vaqt o'tdi, lekin o'sha kechagi savollar haligacha ochiq qolmoqda.\n\nBa'zi sirlarni hech qachon ochmagan ma'qul ekanini endi aniq bilaman.`,
        visual: `Aftermath wide shot at dawn, cold mist over the location, quiet eerie atmosphere`,
        audio: 'Sekin pasayuvchi fortepiano ohangi',
        tone: 'Motamsaro, yakuniy',
        durationSeconds: 30,
      },
      {
        part: 6,
        timecode: '14:30',
        type: 'outro',
        content: `Agar sizda ham shunga o'xshash voqea sodir bo'lgan bo'lsa — izohlarda yozib qoldiring.\n\nKanalga obuna bo'ling va qo'ng'iroqchani bosing — keyingi hikoya yanada qorong'uroq bo'ladi.`,
        visual: `Dark atmospheric end screen frame, subtle glowing particles, cinematic 16:9`,
        audio: 'Sukunat va yakuniy akkord',
        tone: 'Sirli, chaqiruv',
        durationSeconds: 20,
      },
    ],
    metadata: {
      totalDuration: '15:20',
      wordCount: 2240,
      estimatedWordsPerMinute: 145,
      tone: idea?.targetEmotion || 'Qorong\'u, jiddiy',
      difficulty: idea?.difficulty || 'Medium',
      productionTips: [
        'Birinchi 15 soniyada ildimni (hook) to\'liq va aniq o\'qing',
        'Har bir qism uchun Google Flow orqali 16:9 kinematografik kadrlar yarating',
        'Kulminatsiya qismida ovozdan oldin 1.5 soniyalik sukunat qoldiring',
      ],
    },
  };
}

export const demoScript: Script = buildDemoScript(rawIdeas[0]);

// ── Audio (voiceover studio) ──
export const demoAudioLanguages: AudioLanguages = {
  uz: {
    name: "O'zbekcha",
    voices: [
      { id: 'uz-UZ-MadinaNeural', name: 'Madina (Neural)', gender: 'Female', description: "O'zbekcha, tabiiy ayol ovozi" },
      { id: 'uz-UZ-SardorNeural', name: 'Sardor (Neural)', gender: 'Male', description: "O'zbekcha, chuqur erkak ovozi" },
    ],
  },
  en: {
    name: 'English',
    voices: [
      { id: 'en-US-ChristopherNeural', name: 'Christopher (Narrator)', gender: 'Male', description: 'US, erkak, hikoyachi / kino' },
      { id: 'en-US-EmmaMultilingualNeural', name: 'Emma (Multilingual)', gender: 'Female', description: 'US, ayol, tabiiy multilingual' },
      { id: 'en-US-GuyNeural', name: 'Guy (Deep)', gender: 'Male', description: 'US, erkak, iliq va jiddiy' },
      { id: 'en-US-AriaNeural', name: 'Aria (Studio)', gender: 'Female', description: 'US, ayol, professional studiya' },
      { id: 'en-GB-RyanNeural', name: 'Ryan (British)', gender: 'Male', description: 'UK, Britaniya erkak ovozi' },
    ],
  },
  ru: {
    name: 'Русский',
    voices: [
      { id: 'ru-RU-DmitryNeural', name: 'Dmitry (Диктор)', gender: 'Male', description: 'RU, erkak, chuqur hikoyachi' },
      { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana (Естественный)', gender: 'Female', description: 'RU, ayol, tabiiy' },
      { id: 'ru-RU-DariyaNeural', name: 'Dariya (Студия)', gender: 'Female', description: 'RU, ayol, yosh va aniq' },
    ],
  },
  es: {
    name: 'Español',
    voices: [
      { id: 'es-ES-AlvaroNeural', name: 'Alvaro (Narrador)', gender: 'Male', description: 'ES, erkak, chuqur ovoz' },
      { id: 'es-ES-ElviraNeural', name: 'Elvira (Natural)', gender: 'Female', description: 'ES, ayol, tabiiy' },
      { id: 'es-MX-DaliaNeural', name: 'Dalia (México)', gender: 'Female', description: 'MX, ayol, Lotin Amerikasi' },
    ],
  },
};

export const demoEdgeVoices: EdgeVoice[] = [
  { shortName: 'en-US-EmmaMultilingualNeural', name: 'Microsoft EmmaMultilingual Online (Natural)', locale: 'en-US', gender: 'Female', language: 'en' },
  { shortName: 'en-US-GuyNeural', name: 'Microsoft Guy Online (Natural)', locale: 'en-US', gender: 'Male', language: 'en' },
  { shortName: 'ru-RU-SvetlanaNeural', name: 'Microsoft Svetlana Online (Natural)', locale: 'ru-RU', gender: 'Female', language: 'ru' },
  { shortName: 'es-ES-ElviraNeural', name: 'Microsoft Elvira Online (Natural)', locale: 'es-ES', gender: 'Female', language: 'es' },
];

const DEMO_AUDIO_URL = '/storage/audio/demo-en-US-EmmaMultilingualNeural-1790272261066.mp3';

export const demoAudio: DemoAudio = {
  filePath: `/var/www/nurauto/backend${DEMO_AUDIO_URL}`,
  audioUrl: DEMO_AUDIO_URL,
  size: 44064,
  chunks: 1,
};

export const demoVoiceover: VoiceoverResponse = {
  parts: demoScript.structure.map((part, i) => ({
    part: part.part,
    text: part.audio || part.content,
    voice: 'en-US-EmmaMultilingualNeural',
    language: 'en',
    audioPath: `/var/www/nurauto/backend/storage/audio/part-${part.part}-en-demo.mp3`,
    audioUrl: DEMO_AUDIO_URL,
    format: 'mp3',
    size: 148000 + i * 27500,
    chunks: 2,
  })),
  totalParts: demoScript.structure.length,
  totalSize: demoScript.structure.reduce((sum, _part, i) => sum + 148000 + i * 27500, 0),
  language: 'en',
  generatedAt: new Date().toISOString(),
};

// ── Image (visual studio) ──

/** Lightweight inline SVG stand-in so the gallery renders without any network */
function demoStill(label: string, hue: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue},55%,16%)"/>` +
    `<stop offset="1" stop-color="hsl(${hue + 45},70%,7%)"/>` +
    `</linearGradient></defs>` +
    `<rect width="1280" height="720" fill="url(#g)"/>` +
    `<circle cx="1020" cy="170" r="140" fill="hsl(${hue},85%,45%)" opacity="0.32"/>` +
    `<rect x="64" y="470" width="8" height="160" fill="hsl(${hue},85%,60%)" opacity="0.8"/>` +
    `<text x="100" y="560" fill="#ffffff" font-family="sans-serif" font-size="42">${label}</text>` +
    `<text x="100" y="612" fill="#ffffff" opacity="0.5" font-family="sans-serif" font-size="24">NurAuto Vizual studiya / demo kadr</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SHOT_ANGLES = [
  'wide establishing shot, full environment visible',
  'medium shot, subject centered, shallow depth of field',
  'close-up on the most frightening detail',
  'low angle shot looking up, threatening atmosphere',
  'shot from behind the subject, looking into the darkness',
  'extreme close-up, partial shadow across the frame',
  'distant silhouette in a long corridor, heavy fog',
  'high angle shot looking down, subject small in the frame',
];

/** Clean scene description for #01, #02... Flow template (no repetitive style/continuity clutter) */
function demoImagePrompt(visual: string, shotIndex = 0, _totalShots = 1): string {
  const cleaned = visual
    .replace(/^Cinematic opening shot:\s*/i, '')
    .replace(/^First clue scene for\s*/i, 'Scene of ')
    .replace(/^Close-up dramatic reveal of\s*/i, 'Close-up of ')
    .replace(/^Climax scene:\s*/i, '')
    .replace(/^Aftermath wide shot\s*/i, 'Wide shot ')
    .replace(/,?\s*cinematic 16:9/gi, '')
    .trim();
  if (shotIndex === 0) return cleaned;
  const angle = SHOT_ANGLES[shotIndex % SHOT_ANGLES.length];
  return `${cleaned}, ${angle}`;
}

export const demoImages: ImageGenerationResponse = {
  images: demoScript.structure.map((part, i) => ({
    part: part.part,
    timecode: part.timecode,
    type: part.type,
    content: part.content,
    visual: part.visual,
    audio: part.audio,
    tone: part.tone,
    imagePrompt: demoImagePrompt(part.visual),
    imageUrl: demoStill(`Kadr ${String(part.part).padStart(2, '0')}`, 250 + i * 26),
  })),
  totalImages: demoScript.structure.length,
};

// ── Video (final assembly) ──

/** Tiny valid MP4 (black frame) so the <video> element renders offline */
const DEMO_VIDEO_URL =
  'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAs1tZGF0AAACrgYF//+q3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE1NSByMjkwMSA3NDBhZTkxIC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAxOCAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTMgZGVicQ0xOnswOjB9IGFuYWx5c2U9MHgzOjB4MTEzIHplPW5hIGV4dD00bTIgaGVpZ3h0PTEuMToxLjIgcmV0aW5lbD0xNzUgcmVjaGVld2VtPTEgcmVjaGV1bV9iaW5wdXQ9MSBjb2RlZD1hYWFjIGRldG5vaXNlPTEgdGhyZWFkcz02IGxvb2toZWFkPWR5bmFtaWMgc2xpY2VkVGhyZWFkcz0wIG5yPTAgZGVzaW50ZXJsYWNlPTEgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTEgYmZyYW1lcz0zIGI9cHlwcmFtZSBrZXlpbnQ9MjUwIGtleWludD0yNTBcLzI1MCBxa2VpbnQ9MCBxaWludD0wIHFtaW50PTAgcXF1YW50PTAgcXFwZXB0aD0wIGNyZj0yOC44MCAmIzEzO2F1ZGlvIHRyYWNrIQ==';

export const demoVideo: VideoGenerationResponse = {
  videoPath: '/var/www/nurauto/backend/storage/videos/demo-video.mp4',
  videoUrl: DEMO_VIDEO_URL,
  size: 18_400_000,
  duration: 16.2 * 60,
  parts: demoImages.totalImages,
  resolution: '1920x1080',
  generatedAt: new Date().toISOString(),
};

/**
 * Demo API responder — intercepts requests made by the app when DEMO is on.
 * Returns undefined when the route is not mocked (falls through to network).
 */
export function demoRespond(method: string, endpoint: string, body?: unknown): unknown {
  const key = `${method.toUpperCase()} ${endpoint}`;
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  // Auth
  if (key === 'GET /auth/me') return demoUser;

  // YouTube
  if (key === 'GET /youtube/channel') return wait(700).then(() => demoChannel);
  if (key === 'GET /youtube/stats') return wait(600).then(() => demoStats);
  if (key.startsWith('GET /youtube/videos')) return wait(700).then(() => demoVideos);
  if (key === 'GET /youtube/connect') return { authUrl: '/dashboard/youtube?youtube=demo', state: 'demo' };
  if (key === 'GET /youtube/disconnect' || key === 'POST /youtube/disconnect' || key === 'DELETE /youtube/disconnect')
    return wait(300).then(() => ({}));
  if (key === 'POST /youtube/insights') {
    return wait(1400).then(() => {
      const vid = (i: number) => `demo${i}`;
      const views = [482000, 391000, 268000, 94000, 61000, 52000, 41000, 38000, 22000, 18000];
      const videos = views.map((v, i) => ({
        id: vid(i + 1),
        title: demoVideos[i % demoVideos.length]!.title,
        description: '',
        thumbnail: '',
        publishedAt: new Date(Date.now() - i * 7 * 86400_000).toISOString(),
        durationSec: 600 + i * 30,
        durationText: `${10 + Math.round(i / 2)}:${String((i * 7) % 60).padStart(2, '0')}`,
        viewCount: v,
        likeCount: Math.round(v * 0.06),
        commentCount: Math.round(v * 0.006),
        viewsPerDay: Math.round(v / (7 * (i + 1))),
        viewsToSubs: Number(((v / 128400) * 100).toFixed(1)),
        outlier: Number((v / 45000).toFixed(2)),
        tags: ['tarix', 'sirlar', 'markaziy osiyo', 'hujjat'].slice(0, 4 - (i % 3)),
        titleHooks: i % 2 === 0 ? ['savol', 'raqam'] : ['kuchli so\u2019z'],
        flags: v / 45000 >= 3 ? ['outlier', 'yuqori engagement'] : [],
        url: `https://youtube.com/watch?v=${vid(i + 1)}`,
      }));
      return {
        channelId: 'UCnurauto_demo',
        channelName: demoChannel.channelName,
        handle: demoChannel.channelHandle,
        thumbnail: null,
        subscriberCount: demoChannel.subscriberCount,
        videoCount: 87,
        totalViews: 9432100,
        averageViews: 147000,
        medianViews: 56000,
        uploadsPerMonth: 3.2,
        bestWeekday: 'payshanba',
        bestHour: 17,
        topTags: [
          { tag: 'tarix', count: 9 },
          { tag: 'sirlar', count: 7 },
          { tag: 'hujjat', count: 5 },
          { tag: 'markaziy osiyo', count: 4 },
        ],
        keywordIdeas: [
          { keyword: 'ipak yo\u2019li', demand: 82, competition: 41, score: 66 },
          { keyword: 'amur temir', demand: 71, competition: 28, score: 72 },
          { keyword: 'sirli hujjat', demand: 64, competition: 35, score: 60 },
          { keyword: 'qadimiy shahar', demand: 58, competition: 22, score: 68 },
        ],
        health: {
          score: 68,
          notes: [
            'Yuklash ritmi past: ~3.2 video/oy',
            '2 ta outlier video (medianadan 3x+)',
            'Ko\u2019p videolarda tag kam (8 tadan kam)',
            'Sarlavhalarda hook patternlar bor',
          ],
        },
        videos,
        source: 'api-key',
      };
    });
  }

  if (key.startsWith('GET /youtube/transcript/')) {
    return wait(900).then(() => ({
      videoId: key.split('/').pop() ?? 'demo',
      language: 'uz',
      available: true,
      lines: [
        { startSec: 0, text: "Bu video tarixiy voqea haqida. Hammasi o'tgan asrning boshlarida boshlangan." },
        { startSec: 6, text: "Shahar darvozasi oldida bir savdogar turardi va u hech kimga aytmagan siri bor edi." },
        { startSec: 12, text: 'Keyingi kunlarda voqealar tezlasha bordi va hujjatlar yopildi.' },
        { startSec: 18, text: "Yillar o'tib arxivdan bitta varaq topildi — bu butun hikoyani o'zgartirdi." },
      ],
      text:
        "Bu video tarixiy voqea haqida. Hammasi o'tgan asrning boshlarida boshlangan. Shahar darvozasi oldida bir savdogar turardi va u hech kimga aytmagan siri bor edi. Keyingi kunlarda voqealar tezlashdi.",
      srt: '1\n00:00:00,000 --> 00:00:06,000\nBu video tarixiy voqea haqida.\n',
      source: 'captions',
    }));
  }

  if (key === 'POST /youtube/analyze-transcript') {
    return wait(1500).then(() => ({
      summary:
        "Video an'anaviy tarixiy hikoya strukturasida: hook → kontekst → burilish → ochilish → CTA. Birinchi 15 sekund savol bilan boshlanadi, bu retention uchun yaxshi ishlaydi. Kamchilik: o'rtada 2 daqiqa statik tushuntirish bor.",
      hook: {
        quote: "Hammasi o'tgan asrning boshlarida boshlangan — va hech kim bu tafsilotni aytmagan.",
        type: 'sir/va\u2019da',
        verdict: "kuchli — savol va sir birga ishlatilgan, lekin aniq raqam yo'q",
      },
      structure: [
        { atSec: 0, label: 'Hook', note: 'sir + va\u2019da, kadrda shahar darvozasi' },
        { atSec: 15, label: 'Kontekst', note: 'joy, vaqt va qahramon tanishtiriladi' },
        { atSec: 95, label: 'Burilish', note: "hujjat topiladi — eng yuqori retention nuqtasi" },
        { atSec: 190, label: 'Ochilish', note: 'sabab tushuntiriladi' },
        { atSec: 240, label: 'CTA', note: 'obuna + keyingi video ishorasi' },
      ],
      patterns: [
        'Har bob oxirida savol qoldirish',
        'Raqam va sanadan foydalanish (1920, 700 yil)',
        'Kadrda doim bitta detalga yaqinlashish',
      ],
      weakSpots: [
        "1:30–2:30 orasida 60 sekund statik tushuntirish — bu yerda 15-20% tomoshabin ketadi",
        "CTA faqat oxirida — o'rtada ham eslatma kerak",
      ],
      reusablePhrases: [
        'hech kim bu tafsilotni aytmagan',
        'arxivdan bitta varaq topildi',
        'bu butun hikoyani o\u2019zgartirdi',
      ],
      whyItWorked: [
        "Hook aniq sir va\u2019da qiladi",
        'Har 40 sekundda yangi fakt beriladi',
        'Vizual har 6 sekundda almashadi',
      ],
      nextVideoIdea: {
        title: "Shu shaharning ikkinchi siri: 1972-yilgi yo'qolgan ro'yxat",
        outline: [
          'Hook: bitta ism ro\u2019yxatdan o\u2019chirilgan',
          'Kontekst: o\u2019sha yilgi voqealar',
          'Burilish: guvohning xati topiladi',
          'CTA: obuna + keyingi qism',
        ],
      },
      stats: { words: 1240, minutes: 5, wordsPerMinute: 248, questions: 7, numbers: 18 },
    }));
  }

  if (key === 'POST /youtube/analyze-channel') {
    return wait(1800).then(() => ({
      channel: {
        channelName: demoChannel.channelName,
        subscriberCount: demoChannel.subscriberCount,
        videoCount: demoVideos.length,
        averageViews: Math.round(
          demoVideos.reduce((a, v) => a + v.viewCount, 0) / Math.max(demoVideos.length, 1),
        ),
      },
      analysis: {
        summary:
          "Kanalingiz sirli-tarixiy hikoyalar va true crime oralig'ida ishlayapti. Eng ko'p ko'rish olgan videolar aniq bir voqea + kuchli hook bilan boshlanadi, lekin yuklash davriy emas va videolar 8-12 daqiqada tugaydi — bu retention uchun yetarli emas.",
        bestTopics: [
          {
            topic: 'tarixiy hujjatli film',
            reason: "Sizning eng yuqori ko'rishli videolaringiz aynan shu yo'nalishda; auditoriya Markaziy Osiyo tarixiga qiziqadi.",
            confidence: 0.88,
            suggestedTitle: "Amur Temir va Buyuk Ipak yo'lining yo'qolgan shahri",
            keywords: ["ipak yo'li", 'amur temir', 'tarix', 'shahar'],
          },
          {
            topic: 'sirlar va afsonalar',
            reason: "Afsona + tarixiy fakt aralashmasi izohlar sonini ikki barobar oshiradi.",
            confidence: 0.74,
            suggestedTitle: "Seyf ochilyapti: hech kim ko'rmagan 3 hujjat",
            keywords: ['sir', 'afsona', 'hujjat', 'seyf'],
          },
          {
            topic: 'true crime',
            reason: "Janr yuqori retention beradi, lekin raqobat kuchli — hikoyani tarixiy kontekst bilan ajratish kerak.",
            confidence: 0.61,
            suggestedTitle: "Markaziy Osiyodagi eng mashhur tergov: 1972-yil",
            keywords: ['tergov', 'jinoyat', '1972'],
          },
        ],
        workingPatterns: [
          "Birinchi 15 sekundda savol berish",
          "Kadrda yuz va harakat — statik suratlar emas",
          "Ism, sana va joy bilan aniqlik",
        ],
        weakSpots: [
          "Videolar 8-12 daqiqa — 15+ daqiqali hikoyalar ko'proq reklama beradi",
          "Yuklash tartibsiz (oyiga 2-4 video)",
          "Sarlavhalarda raqam kam ishlatilgan",
        ],
        recommendedDuration: '12-16 daqiqa',
        audience: "25-45 yosh, Markaziy Osiyo tarixi va sirlariga qiziquvchi o'zbek tilidagi auditoriya",
        nextActions: [
          "Keyingi 4 hafta uchun 8 ta mavzu rejasini tuzing",
          "Har videoda birinchi 15 sekundga alohida hook yozing",
          "Sarlavhaga raqam yoki savol qo'shing",
          "Subtitr qo'shing — ko'rish vaqti 10-15% oshadi",
        ],
      },
    }));
  }

  // Research
  if (key === 'GET /research/niches') return wait(600).then(() => demoNiches);
  if (key === 'POST /research/analyze') {
    const niche = ((body as { niche?: string } | undefined)?.niche) ?? 'horror';
    return wait(1000).then(() => demoResearch(niche));
  }

  // AI
  if (key === 'POST /ai/analyze') return wait(1000).then(() => demoAnalysis);

  // Ideas — dynamic per call & niche so it never repeats the exact same 3 topics
  if (key === 'POST /video-ideas/generate') {
    const niche = (body as { research?: { niche?: string } } | undefined)?.research?.niche;
    return wait(1100).then(() => generateDemoIdeas(niche));
  }

  // Script / Thumbnail — dynamically tailored to the selected idea
  if (key === 'POST /script/wizard') {
    const params = (body ?? {}) as { topic?: string; durationMinutes?: number; genre?: string; language?: string };
    const minutes = params.durationMinutes ?? 10;
    const topic = params.topic ?? 'Yangi mavzu';
    return wait(1400).then(() => {
      const charTarget = minutes * 840;
      const para = `Bu videoda ${topic} haqida gapiramiz. `;
      const scriptText = para.repeat(Math.max(6, Math.ceil(charTarget / para.length))).slice(0, charTarget);
      return {
        title: `${topic} — hujjatli hikoya`,
        hook: `Agar ${topic} haqida hamma bilgan narsa yolg'on bo'lsa-chi?`,
        scriptText,
        outline: [
          { label: 'Hook', summary: 'Savol bilan ochilish', approxSeconds: 15 },
          { label: 'Akt 1', summary: 'Kontekst va qahramon', approxSeconds: Math.round(minutes * 20) },
          { label: 'Akt 2', summary: 'Ziddiyat kuchayadi', approxSeconds: Math.round(minutes * 30) },
          { label: 'Akt 3', summary: 'Yechim va burilish', approxSeconds: Math.round(minutes * 32) },
          { label: 'Yakun', summary: 'Chaqiriq', approxSeconds: 15 },
        ],
        visuals: Array.from({ length: Math.max(4, Math.round(minutes * 2)) }, (_, i) => `cinematic shot ${i + 1} of ${topic}`),
        language: params.language ?? 'uz',
        wordCount: Math.round(scriptText.split(/\s+/).length),
        estimatedMinutes: minutes,
        channelNotes: ['Hookni birinchi 3 sekundda savol bilan boshlang', 'Har 40 sekundda vizual almashinuv'],
      };
    });
  }
  if (key === 'POST /script/generate') {
    const idea = (body as { idea?: Partial<VideoIdea> } | undefined)?.idea;
    return wait(1100).then(() => ({ script: buildDemoScript(idea) }));
  }
  if (key === 'POST /thumbnail/generate') {
    const idea = (body as { idea?: Partial<VideoIdea> } | undefined)?.idea;
    return wait(1000).then(() => ({ thumbnail: buildDemoThumbnail(idea) }));
  }

  // Audio (voiceover studio)
  if (key === 'GET /audio/languages') return wait(500).then(() => demoAudioLanguages);
  if (key.startsWith('GET /audio/voices')) return wait(600).then(() => demoEdgeVoices);
  if (key === 'POST /audio/demo') return wait(1600).then(() => demoAudio);
  if (key === 'POST /audio/generate') return wait(2500).then(() => demoVoiceover);

  // Image (visual studio — including Google Flow prompt planner & base64 media receiver)
  if (key === 'POST /image/prompts') {
    const req = (body as { script?: Script; shotsPerPart?: number } | undefined) ?? {};
    const structure = req.script?.structure ?? demoScript.structure;
    const prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string }> = [];
    const plan: Array<{ partNumber: number; shotCount: number }> = [];

    for (const part of structure) {
      const shotCount = req.shotsPerPart && req.shotsPerPart > 0
        ? Math.min(Math.max(Math.round(req.shotsPerPart), 1), 12)
        : 2;
      plan.push({ partNumber: part.part, shotCount });
      for (let s = 0; s < shotCount; s++) {
        prompts.push({
          partNumber: part.part,
          shotIndex: s,
          prompt: demoImagePrompt(part.visual, s, shotCount),
          visual: part.visual,
        });
      }
    }
    return wait(300).then(() => ({ prompts, plan }));
  }

  if (key === 'POST /image/upload') {
    const req = (body as { images?: Array<{ partNumber: number; shotIndex: number; mimeType: string; data: string }> } | undefined) ?? {};
    const uploaded = (req.images ?? []).map((img) => ({
      partNumber: img.partNumber,
      shotIndex: img.shotIndex,
      url: img.data.startsWith('data:') ? img.data : `data:${img.mimeType || 'image/png'};base64,${img.data}`,
    }));
    return wait(150).then(() => ({ uploaded }));
  }

  if (key === 'POST /image/upload-video') {
    const req = (body as { videos?: Array<{ partNumber: number; shotIndex: number; data: string }> } | undefined) ?? {};
    const uploaded = (req.videos ?? []).map((vid) => ({
      partNumber: vid.partNumber,
      shotIndex: vid.shotIndex,
      url: vid.data.startsWith('data:') ? vid.data : `data:video/mp4;base64,${vid.data}`,
    }));
    return wait(150).then(() => ({ uploaded }));
  }

  if (key === 'POST /image/generate') return wait(2200).then(() => demoImages);

  // Video (final assembly)
  if (key === 'POST /video/generate') return wait(3200).then(() => demoVideo);

  // Upload (publish to YouTube)
  if (key === 'POST /youtube/upload') {
    const meta = (body as { title?: string; privacyStatus?: string } | undefined) ?? {};
    return wait(3600).then<VideoUploadResponse>(() => ({
      id: 'demo_upload_1',
      title: meta.title ?? 'NurAuto demo video',
      description: '',
      url: 'https://youtube.com/watch?v=demo_upload_1',
      thumbnail: '',
      uploadDate: new Date().toISOString(),
      privacyStatus: meta.privacyStatus ?? 'private',
    }));
  }

  return undefined;
}
