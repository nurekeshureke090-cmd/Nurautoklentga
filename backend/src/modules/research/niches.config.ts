import { type NicheConfigs } from './research.types.js';

export const NICHE_CONFIGS: NicheConfigs = {
  vault_verse: {
    id: 'vault_verse', name: '2D Animation', language: 'en',
    // Titles/descriptions are only a relevance heuristic, not proof of animation.
    searchKeywords: ['animated history of countries', 'history of civilizations animated', 'the entire history of animated', 'the entire history of in minutes'],
    requiredInTitle: true,
    requiredTerms: [
      'history', 'historical', 'documentary', 'empire', 'empires', 'war', 'ancient', 'civilization', 'civilizations',
      'dynasty', 'dynasties', 'kingdom', 'kingdoms', 'revolution', 'medieval', 'century', 'battle', 'rome', 'roman',
      'japan', 'japanese', 'china', 'chinese', 'korea', 'korean', 'ottoman', 'byzantine', 'persia', 'persian',
      'religion', 'christianity', 'judaism', 'hinduism', 'islam', 'buddhism', 'crusades', 'colonial', 'vikings',
      'egypt', 'greece', 'india', 'russia', 'germany', 'france', 'spain', 'canada', 'africa', 'america', 'europe',
      'ww1', 'ww2', 'wwii', 'cold war',
    ],
    excludedTerms: [
      'finance', 'financial', 'money', 'dollar', 'wealth', 'luxury', 'bank', 'banking', 'diamond', 'diamonds', 'investing', 'stock market',
      'cbse', 'ncert', 'upsc', 'ssc', 'ias', 'ips', 'neet', 'jee', 'pre-board', 'pre board', 'board exam', 'exam',
      'syllabus', 'class 6', 'class 7', 'class 8', 'class 9', 'class 10', 'class 11', 'class 12',
      'grade 10', 'grade 11', 'grade 12', 'chapter 1', 'chapter 2', 'chapter 3', 'chapter 4', 'chapter 5',
      'chapter 6', 'chapter 7', 'chapter 8', 'chapter 9', 'chapter 10', 'lecture', 'mcq', 'mcqs', 'revision',
      'one shot', 'question paper', 'mock test', 'pen animation',
      'telugu', 'in telugu', 'tamil', 'in tamil', 'kannada', 'malayalam', 'bengali', 'marathi', 'gujarati',
      'punjabi', 'odia', 'bhojpuri', 'haryanvi', 'hindi', 'in hindi', 'urdu', 'in urdu',
      'battle royale', 'who wins', 'love and hate', 'countryball', 'countryballs', 'polandball', 'geo map', 'mapping', 'meme', 'memes',
      'travel', 'village', 'tour', 'vlog', 'car', 'cars', 'since 19', 'since 20', 'traditions', 'aliens', 'alien', 'ufo', 'ufos', 'paranormal', 'conspiracy',
    ],
    competitorChannels: [
      'UCYjRQ6T2BxBnJtPytI9OnNg', // History in Minutes (@HistoryInMinsYT)
      'UC-q0RDBWjYlYA2KkPzq0WSQ', // Genius History
      'UCLuIudjbquBATgqkIJxQi6A', // Animated History
      'UCzGOgrMVgeDJdQgjhijmSnQ', // Fun History
      'UCFp0Rk-ad8JD78Qw9nEJ29w', // Archive in Minutes
      'UCFn4wt14ytUbngBJp8SsWKQ', // Made In History
      'UCXI2sj5kaCfMCkYcGk1m44A', // Serious History
      'UCKLr6NHQfx4KeBauxE21kUg', // Faultline History
    ],
    minViews: 50000, maxResults: 50,
  },
  horror: {
    id: 'horror',
    name: 'Horror Stories',
    language: 'en',
    searchKeywords: [
      'horror stories',
      'scary stories',
      'creepypasta',
      'true horror',
      'haunted',
      'paranormal'
    ],
    requiredInTitle: true,
    requiredTerms: ['horror', 'horrors', 'horrifying', 'scary', 'scariest', 'creepy', 'creepiest', 'creepypasta', 'creepypastas', 'haunted', 'haunting', 'hauntings', 'ghost', 'ghosts', 'paranormal', 'terrifying', 'terror', 'nightmare', 'nightmares', 'demon', 'demons', 'demonic', 'possessed', 'possession', 'exorcism', 'cursed', 'curse', 'spooky', 'eerie', 'disturbing', 'sinister', 'monster', 'monsters', 'skinwalker', 'skinwalkers', 'wendigo', 'cryptid', 'cryptids', 'chilling', 'unexplained', 'supernatural', 'poltergeist', 'spirit', 'spirits', 'witch', 'witches', 'stalker', 'stalked', 'urban legend', 'urban legends', 'backrooms', 'analog horror', 'dark web', '3am', '3 am', 'graveyard', 'cemetery', 'evil', 'killer', 'scared', 'fear', 'bhoot', 'chudail', 'hunted', 'entity', 'entities'],
    excludedTerms: ['village girls', 'village girl', 'diy', 'recipe', 'cooking'],
    competitorChannels: [
      'UCnM02drQP-dF7WMgtJHR4Xw', // Mr. Nightmare (hozirgi videodan)
      'UCCe6naZ5Gen2aWmS2-4V00w', // Maroon Files (hozirgi videodan)
    ],
    minViews: 100000,
    maxResults: 50,
  },
  horror_espanol: {
    id: 'horror_espanol',
    name: 'Horror Español',
    language: 'es',
    searchKeywords: [
      'historias de terror',
      'historias de miedo',
      'creepypasta español',
      'terror real',
      'paranormal',
      'leyendas'
    ],
    requiredInTitle: true,
    requiredTerms: ['terror', 'terrorífico', 'terrorifica', 'terrorífica', 'terrorifico', 'miedo', 'horror', 'paranormal', 'fantasma', 'fantasmas', 'demonio', 'demonios', 'embrujada', 'embrujado', 'embrujo', 'leyenda', 'leyendas', 'aterrador', 'aterradora', 'escalofriante', 'escalofriantes', 'maldito', 'maldita', 'malditos', 'creepypasta', 'creepypastas', 'susto', 'sustos', 'espeluznante', 'espeluznantes', 'bruja', 'brujas', 'brujería', 'brujeria', 'espíritu', 'espiritu', 'espíritus', 'poseído', 'poseida', 'poseída', 'exorcismo', 'aparición', 'aparicion', 'apariciones', 'siniestro', 'siniestra', 'pesadilla', 'pesadillas', 'diablo', 'duende', 'duendes', 'nahual', 'llorona', 'sobrenatural', 'perturbador', 'perturbadora', 'tenebroso', 'tenebrosa', 'ouija', 'cementerio', 'panteón', 'panteon', 'criatura', 'criaturas', 'skinwalker'],
    excludedTerms: ['receta', 'cocina', 'diy'],
    competitorChannels: [
      'UC0gIhFvTxAv6Fj5X7B4cB0A', // Dross
      'UC9W_RLFfLpFvF7N_7ZfzL5Q', // El Rincon de los Sueños
    ],
    minViews: 50000,
    maxResults: 50,
  },
  alien_dance: {
    id: 'alien_dance', name: 'Alien Dance (Kids)', language: 'en',
    // Kids' dancing-alien videos; the site animates Flow pose stills on the beat (no video model).
    searchKeywords: ['alien dance', 'dancing aliens', 'alien dance song for kids', 'green alien dance'],
    requiredTerms: ['alien', 'aliens', 'dame tu cosita'],
    excludedTerms: ['ufo sighting', 'abduction', 'conspiracy', 'area 51', 'documentary', 'horror', 'scary', 'real footage', 'tutorial', 'how to make'],
    competitorChannels: [],
    minViews: 50000,
    maxResults: 50,
  },
  war_stories: {
    id: 'war_stories',
    name: 'War Stories',
    language: 'en',
    searchKeywords: [
      'war stories',
      'veteran stories',
      'battlefield stories',
      'war hero stories',
      'military stories',
      'WW2 stories'
    ],
    competitorChannels: [
      'UCc3DvMhM0cWvH4cPjWQhUjA', // War Stories
      'UCv2Jk5_3yQnH4kW8sPlVZkw', // Simple History
    ],
    minViews: 50000,
    maxResults: 50,
  },
  entire_history: {
    id: 'entire_history', name: 'Full History Documentaries', language: 'en',
    searchKeywords: ['entire history of documentary', 'complete history of the empire documentary', 'history of world war documentary', 'ancient civilization history documentary'],
    requiredTerms: ['history', 'historical', 'documentary', 'empire', 'war', 'ancient', 'civilization', 'dynasty', 'kingdom', 'revolution', 'medieval', 'century', 'battle', 'rome', 'roman', 'ww1', 'ww2', 'wwii'],
    excludedTerms: ['travel', 'tour', 'car', 'cars', 'since 19', 'since 20', 'village', 'traditions', 'vlog', 'aliens', 'alien', 'ufo', 'ufos', 'paranormal', 'conspiracy'],
    videoDuration: 'long',
    competitorChannels: [
      'UCkjZpN55Sy9Z25y_aNhjjFA', // The Entire History (namuna videodan)
    ],
    minViews: 50000,
    maxResults: 50,
  },
  roblox: {
    id: 'roblox', name: 'Roblox Gaming', language: 'en',
    // Gameplay channels: the user plays and records the suggested game himself.
    searchKeywords: ['roblox', 'roblox funny moments', 'roblox but', 'roblox new game'],
    requiredTerms: ['roblox', 'obby', 'brainrot', 'bloxburg', 'brookhaven', 'blox fruits', 'adopt me', 'doors', 'bedwars', 'pls donate', 'grow a garden', '99 nights', 'dress to impress', 'murder mystery', 'tower of hell', 'arsenal', 'jailbreak'],
    excludedTerms: ['robux generator', 'free robux', 'hack', 'exploit', 'script executor', 'condo'],
    competitorChannels: [],
    minViews: 50000,
    maxResults: 50,
  },
  history: {
    // Hidden from pickers (user asked to keep only entire_history); kept for old saved projects.
    hidden: true,
    id: 'history',
    name: 'Uncover History',
    language: 'en',
    searchKeywords: [
      'hidden history',
      'uncovered history',
      'historical mysteries',
      'forgotten history',
      'ancient history',
      'history documentary'
    ],
    requiredTerms: ['history', 'historical', 'documentary', 'empire', 'war', 'ancient', 'civilization', 'dynasty', 'kingdom', 'revolution', 'medieval', 'century', 'battle', 'rome', 'roman', 'ww1', 'ww2', 'wwii'],
    excludedTerms: ['travel', 'tour', 'village'],
    competitorChannels: [
      'UC0CUuZ9kI4Fp_6uQKjHZ3Lg', // Timeline
      'UC6Xx3eDkJWqj8zK8yf_6vFw', // History Uncovered
    ],
    minViews: 50000,
    maxResults: 50,
  },
};