import { type NicheConfigs } from './research.types.js';

export const NICHE_CONFIGS: NicheConfigs = {
  vault_verse: {
    id: 'vault_verse', name: '2D Animation', language: 'en',
    searchKeywords: ['money history documentary', 'historical power and wealth', 'financial history', 'betrayal history documentary'],
    competitorChannels: [], minViews: 50000, maxResults: 50,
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
    competitorChannels: [
      'UC0gIhFvTxAv6Fj5X7B4cB0A', // Dross
      'UC9W_RLFfLpFvF7N_7ZfzL5Q', // El Rincon de los Sueños
    ],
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
    searchKeywords: ['complete history documentary', 'full history documentary', 'world war 1 full documentary', 'world war 2 full documentary', 'ancient empire full documentary', 'entire history'],
    competitorChannels: [
      'UCkjZpN55Sy9Z25y_aNhjjFA', // The Entire History (namuna videodan)
    ],
    minViews: 50000,
    maxResults: 50,
  },
  history: {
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
    competitorChannels: [
      'UC0CUuZ9kI4Fp_6uQKjHZ3Lg', // Timeline
      'UC6Xx3eDkJWqj8zK8yf_6vFw', // History Uncovered
    ],
    minViews: 50000,
    maxResults: 50,
  },
};