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
  { id: 'war_stories', name: 'War Stories', language: 'en' },
  { id: 'history', name: 'Uncover History', language: 'en' },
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

const rawIdeas = [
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
    competition: 'Low' as const,
    difficulty: 'Medium' as const,
    estimatedDuration: '12-14 daqiqa',
    thumbnailConcept: 'Yoritilmagan podval zinapoyasi, eshikdan tushayotgan yorug\'lik chizig\'i',
    thumbnailText: 'ESHIK ORQASIDA NIMA BOR?',
    searchKeywords: ['hidden door', 'basement mystery', 'house secrets'],
    targetAudience: 'Qo\'rqinchli hikoya va sirlarga qiziqan 16–34 yoshlar',
    seriesPotential: 8,
    contentGapUsed: 'abandoned house',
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
    competition: 'Low' as const,
    difficulty: 'Easy' as const,
    estimatedDuration: '10-12 daqiqa',
    thumbnailConcept: 'Tungi xonada yorqin ekran yuzni yoritadi, soat 3:07 ko\'rinadi',
    thumbnailText: 'SOAT 3:07 DA QO\'NG\'IROQ',
    searchKeywords: ['3am call', 'phone call horror', 'dead friend call'],
    targetAudience: 'Paranormal hodisalarga ishonuvchi yosh auditoriya',
    seriesPotential: 9,
    contentGapUsed: 'midnight knock',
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
    competition: 'Medium' as const,
    difficulty: 'Hard' as const,
    estimatedDuration: '14-16 daqiqa',
    thumbnailConcept: 'Bir xil xona — ikki xil ko\'rinish, oynada aks boshqa',
    thumbnailText: 'BU MENING UYIM EMAS',
    searchKeywords: ['wrong apartment', 'memory horror', 'parallel reality'],
    targetAudience: 'Ilmiy fantastika va psixologik triller muxlislari',
    seriesPotential: 7,
    contentGapUsed: 'unexplained sounds',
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
    viralScore: 84,
    estimatedCTR: '7.6%',
    estimatedRetention: '63%',
    competition: 'Low' as const,
    difficulty: 'Easy' as const,
    estimatedDuration: '11-13 daqiqa',
    thumbnailConcept: 'Tungi qishloq ko\'chasi, barcha oynalar yopiq, oydin tunda bitta ochiq oyna',
    thumbnailText: 'TUN YARIMIDA OYNALAR',
    searchKeywords: ['village folklore', 'window at night', 'turkic legends'],
    targetAudience: 'Folklor va madaniyatga qiziqadigan keng auditoriya',
    seriesPotential: 8,
    contentGapUsed: 'what happened next',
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
    viralScore: 86,
    estimatedCTR: '8.1%',
    estimatedRetention: '66%',
    competition: 'Medium' as const,
    difficulty: 'Medium' as const,
    estimatedDuration: '12-15 daqiqa',
    thumbnailConcept: 'Kechki yo\'l, chetda yorug\' derazali uy, oldinda mashina faralari',
    thumbnailText: 'YO\'L CHETIDAGI UY',
    searchKeywords: ['roadside house', 'never seen owner', 'driving horror'],
    targetAudience: 'Uzun yo\'l va sayohat mavzulariga qiziqadiganlar',
    seriesPotential: 6,
    contentGapUsed: 'silent forest',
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
    viralScore: 90,
    estimatedCTR: '10.1%',
    estimatedRetention: '72%',
    competition: 'Low' as const,
    difficulty: 'Hard' as const,
    estimatedDuration: '13-16 daqiqa',
    thumbnailConcept: 'Eski kasseta va magnitofon, qorong\'u chodir ichida chiroq yorug\'ida',
    thumbnailText: 'SEN ALLAQACHON KECHIKKAN',
    searchKeywords: ['old tape found', 'cassette message', 'time warning horror'],
    targetAudience: 'Retro va paranormal muxlislari',
    seriesPotential: 8,
    contentGapUsed: 'what happened next',
    risks: ['Texnik jihatlar (kasseta ovozi) sifatli bo\'lishi shart'],
    nextPossibleVideos: ['Kasseta davomi — 3 kundan keyin yana'],
  },
];

const scored = (raw: (typeof rawIdeas)[number], score: number): ScoredIdea => ({
  ...raw,
  score,
  scoreBreakdown: {
    viralPotential: score >= 92 ? 96 : score >= 88 ? 90 : 84,
    competitionGap: score >= 92 ? 94 : score >= 88 ? 88 : 80,
    audienceFit: 92,
    originality: score >= 90 ? 95 : 86,
    executionFeasibility: score >= 88 ? 90 : 84,
  },
});

export const demoIdeas: VideoIdeasResponse = {
  ideas: rawIdeas.map((r) => ({ ...r })),
  topIdeas: [scored(rawIdeas[0]!, 92), scored(rawIdeas[1]!, 95), scored(rawIdeas[2]!, 88)],
};

export const demoScript: Script = {
  title: 'Kechasi soat 3:07 da telefonimga qo\'ng\'iroq keldi',
  hook: 'Raqam mening 2 yil avval vafot etgan do\'stimnikiga tegishli edi...',
  structure: [
    {
      part: 1,
      timecode: '00:00',
      type: 'intro',
      content: 'Men bu hikoyani hech kimga aytmaganman. Sababi — menga hech kim ishonmaydi. Lekin kamera oldida gapirishga tayyorman.\n\nHammasi o\'sha payshanba kechasida boshlandi. Soat 23:47 edi, men ishdan qaytgan edim...',
      visual: 'Tungi xona, yuz yoritilmagan, ekran aksi',
      audio: 'Past qo\'ng\'iroq ohangi, yomg\'ir ovozi',
      tone: 'Jim, sirli',
    },
    {
      part: 2,
      timecode: '03:12',
      type: 'story_1',
      content: 'Telefon 3:07 da jiringladi. Ekranda do\'stim Azizning raqami ko\'rindi — u 2 yil oldin avtohalokatda vafot etgan edi.\n\nQo\'ng\'iroqni qabul qilganimda karnaydan avval sukunat, keyin... mening o\'z ovozim eshitildi: "Ertaga ertalab mashinaga o\'tirma."',
      visual: 'Telefon ekrani yaqin plan, soat 3:07',
      audio: 'Telefon jiringlashi, sukunat, nafas ovozi',
      tone: 'Zo\'riqish, qo\'rquv',
    },
    {
      part: 3,
      timecode: '06:48',
      type: 'story_2',
      content: 'Ertalab men qo\'ng\'iroqni tushimga yozdim. Ammo qo\'lim tebranib qoldi — mashinaga o\'tirmadim, piyoda ketdim.\n\nO\'sha kuni meni kutib turgan mashinaga boshqa birov o\'tirdi... va halokat aynan o\'sha mashinada sodir bo\'ldi.',
      visual: 'Ertalabki ko\'cha, mashina ketayotgani, orqaga qaragan odam',
      audio: 'Shahar shovqini, keskin tormoz ovozi',
      tone: 'Hayajon, tushunmovchilik',
    },
    {
      part: 4,
      timecode: '09:35',
      type: 'story_3',
      content: 'Men do\'stimning qabriga bordim. Qabr ustida — yangi gullar. Kimdir o\'sha kuni ertalab tashrif buyurgan edi.\n\nQorovul: "Kecha ham kelishgandi... o\'zingizga o\'xshagan yigit. Xuddi sizning ko\'rinishingizda edi", dedi.',
      visual: 'Qabriston, tong yorug\'ida gullar, qorovul silueti',
      audio: 'Shamol, qushlar ovozi',
      tone: 'Jim, sovuq',
    },
    {
      part: 5,
      timecode: '12:20',
      type: 'conclusion',
      content: 'O\'shandan beri har payshanba soat 3:07 da telefonim jiringlaydi. Qo\'ng\'iroq qabul qilsam — mening ovozim keyingi haftadagi voqeani ogohlantiradi.\n\nMen endi bilaman: qo\'ng\'iroqni qabul qilmaslik — o\'sha kuni sodir bo\'ladigan halokatning sababi.',
      visual: 'Tungi xona, jiringlayotgan telefon, qo\'l uzatilmaydi',
      audio: 'Telefon jiringlashi — jim qoladi',
      tone: 'Motamsaro, yakuniy',
    },
    {
      part: 6,
      timecode: '14:58',
      type: 'outro',
      content: 'Agar sizning telefoningizga ham noma\'lum raqamdan 3:07 da qo\'ng\'iroq kelgan bo\'lsa — izohda yozing. Faqat... qo\'ng\'iroqni qabul qilmang.\n\nObuna bo\'ling, keyingi hikoya sizniki bo\'lishi mumkin.',
      visual: 'Qorong\'i kadr, kanal logotipi, obuna tugmasi',
      audio: 'Sukunat, nafas, musiqa asta oshadi',
      tone: 'Sirli, chaqiruv',
    },
  ],
  metadata: {
    totalDuration: '16:10',
    wordCount: 2350,
    estimatedWordsPerMinute: 145,
    tone: 'Qorong\'u, jiddiy',
    difficulty: 'Medium',
    productionTips: [
      'Birinchi 15 soniyada ildimni to\'liq aytib bering — shovqinli joyda ham kuzatiladi',
      'Har bir sahna uchun alohida fon ovozi yozib oling — bir xil fon zeriktiradi',
      'Hikoya qahramoni nomini o\'zgartirish imkoniyatini qoldiring',
      'Video oxirida "keyingi hikoya" haqida 5 soniyalik tizer qo\'shing',
    ],
  },
};

export const demoThumbnail: Thumbnail = {
  concept: 'Tungi xonada yuzi telefon ekrani bilan yoritilgan hikoyachi — soat 3:07 katta qilib yozilgan. Qorong\'u fon, izolyatsiya tuyg\'usi.',
  prompt: "Cinematic dark thumbnail, young man's face lit only by phone screen glow at night, big digital clock reading 3:07, deep shadows, teal and magenta rim light, hyper-detailed, dramatic contrast, 16:9",
  visualElements: {
    background: 'To\'liq qora xona, derazadan tushayotgan ko\'k tun yorug\'i',
    foreground: 'Yigitning yelkalari va qo\'lidagi telefon',
    focus: 'Telefon ekranidagi "3:07" va yuzning aksi',
    hiddenDetails: ['Ekran aksida derazada turgan siluet', 'Soatning sekundlari muzlab qolgan'],
  },
  colors: { primary: '#0b1020', secondary: '#1b2440', accent: '#22d3ee', highlight: '#f0abfc' },
  textOverlay: { primary: 'SOAT 3:07', secondary: 'QO\'NG\'IROQNI QABUL QILMA' },
  composition: { rule: 'Third', subjectPosition: 'Right third', textPosition: 'Bottom left', depthLayers: 3 },
  mood: 'Qorong\'u, jiddiy',
  style: 'Realistik, kinematografik',
};

// ── Audio (voiceover studio) ──
export const demoAudioLanguages: AudioLanguages = {
  en: {
    name: 'English',
    voices: [
      { id: 'en-US-EmmaMultilingualNeural', name: 'Emma', gender: 'Female', description: 'US, ayol, multilingual' },
      { id: 'en-US-GuyNeural', name: 'Guy', gender: 'Male', description: 'US, erkak, iliq' },
      { id: 'en-US-AriaNeural', name: 'Aria', gender: 'Female', description: 'US, ayol, professional' },
    ],
  },
  ru: {
    name: 'Русский',
    voices: [
      { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana', gender: 'Female', description: 'RU, ayol' },
      { id: 'ru-RU-DmitryNeural', name: 'Dmitry', gender: 'Male', description: 'RU, erkak' },
      { id: 'ru-RU-DariyaNeural', name: 'Dariya', gender: 'Female', description: 'RU, ayol, yosh' },
    ],
  },
  es: {
    name: 'Español',
    voices: [
      { id: 'es-ES-ElviraNeural', name: 'Elvira', gender: 'Female', description: 'ES, ayol' },
      { id: 'es-ES-AlvaroNeural', name: 'Alvaro', gender: 'Male', description: 'ES, erkak' },
      { id: 'es-MX-DaliaNeural', name: 'Dalia', gender: 'Female', description: 'MX, ayol' },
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

/** Same prompt template the backend's ImageService.enhancePrompt() builds */
function demoImagePrompt(visual: string): string {
  return `Cinematic 4K, YouTube thumbnail quality, ${visual}, horror atmosphere, dramatic lighting, high contrast, photorealistic, movie poster style, 16:9 aspect ratio`;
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

  // Research
  if (key === 'GET /research/niches') return wait(600).then(() => demoNiches);
  if (key === 'POST /research/analyze') {
    const niche = ((body as { niche?: string } | undefined)?.niche) ?? 'horror';
    return wait(1200).then(() => demoResearch(niche));
  }

  // AI
  if (key === 'POST /ai/analyze') return wait(1400).then(() => demoAnalysis);

  // Ideas
  if (key === 'POST /video-ideas/generate') return wait(1500).then(() => demoIdeas);

  // Script / Thumbnail
  if (key === 'POST /script/generate') return wait(1600).then(() => ({ script: demoScript }));
  if (key === 'POST /thumbnail/generate') return wait(1600).then(() => ({ thumbnail: demoThumbnail }));

  // Audio (voiceover studio)
  if (key === 'GET /audio/languages') return wait(500).then(() => demoAudioLanguages);
  if (key.startsWith('GET /audio/voices')) return wait(600).then(() => demoEdgeVoices);
  if (key === 'POST /audio/demo') return wait(1600).then(() => demoAudio);
  if (key === 'POST /audio/generate') return wait(3000).then(() => demoVoiceover);

  // Image (visual studio)
  if (key === 'POST /image/generate') return wait(2600).then(() => demoImages);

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
