'use client';

import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { imageStorageKey, loadImages, saveImages, loadVoiceover, saveVoiceover } from '@/lib/image-storage';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { ApiError, isYouTubeConnected } from '@/lib/api';
import { getConnectedYouTubeChannel } from '@/lib/youtube/connection';
import { loadToken } from '@/lib/youtube/oauth';
import type {
  YouTubeChannel,
  YouTubeVideo,
  ResearchResult,
  AIAnalysisResponse,
  VideoIdeasResponse,
  VideoIdea,
  Script,
  Thumbnail,
  VoiceoverResponse,
  ImageGenerationResponse,
  VideoGenerationResponse,
  VideoUploadResponse,
} from '@/types';

interface PipelineContextType {
  // State
  currentStep: number;
  youtubeChannel: YouTubeChannel | null;
  youtubeVideos: YouTubeVideo[];
  research: ResearchResult | null;
  analysis: AIAnalysisResponse | null;
  ideas: VideoIdeasResponse | null;
  selectedIdea: VideoIdea | null;
  script: Script | null;
  thumbnail: Thumbnail | null;
  voiceover: VoiceoverResponse | null;
  image: ImageGenerationResponse | null;
  video: VideoGenerationResponse | null;
  upload: VideoUploadResponse | null;

  // Setters
  setStep: (step: number) => void;
  setYoutubeChannel: (ch: YouTubeChannel | null) => void;
  setYoutubeVideos: (vids: YouTubeVideo[]) => void;
  setResearch: (data: ResearchResult | null) => void;
  setAnalysis: (data: AIAnalysisResponse | null) => void;
  setIdeas: (data: VideoIdeasResponse | null) => void;
  selectIdea: (idea: VideoIdea | null) => void;
  setScript: (data: Script | null) => void;
  setThumbnail: (data: Thumbnail | null) => void;
  setVoiceover: (data: VoiceoverResponse | null) => void;
  setImage: (data: ImageGenerationResponse | null) => void;
  setVideo: (data: VideoGenerationResponse | null) => void;
  setUpload: (data: VideoUploadResponse | null) => void;

  // Helpers
  reset: () => void;
  isStepComplete: (step: number) => boolean;
}

const PipelineContext = createContext<PipelineContextType | undefined>(undefined);

const STORAGE_KEY = 'nurauto_pipeline';

function loadFromStorage<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY}_${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadArrayFromStorage<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY}_${key}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveToStorage(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(`${STORAGE_KEY}_${key}`);
    } else {
      sessionStorage.setItem(`${STORAGE_KEY}_${key}`, JSON.stringify(value));
    }
  } catch {}
}

const ALL_KEYS = ['youtubeChannel', 'youtubeVideos', 'research', 'analysis', 'ideas', 'selectedIdea', 'script', 'thumbnail', 'voiceover', 'image', 'video', 'upload'];

export function PipelineProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const [currentStep, setStep] = useState(0);
  const [youtubeChannel, setYoutubeChannelState] = useState<YouTubeChannel | null>(() => loadFromStorage('youtubeChannel'));
  const [youtubeVideos, setYoutubeVideosState] = useState<YouTubeVideo[]>(() => loadArrayFromStorage('youtubeVideos'));
  const [research, setResearchState] = useState<ResearchResult | null>(() => loadFromStorage('research'));
  const [analysis, setAnalysisState] = useState<AIAnalysisResponse | null>(() => loadFromStorage('analysis'));
  const [ideas, setIdeasState] = useState<VideoIdeasResponse | null>(() => loadFromStorage('ideas'));
  const [selectedIdea, setSelectedIdeaState] = useState<VideoIdea | null>(() => loadFromStorage('selectedIdea'));
  const [script, setScriptState] = useState<Script | null>(() => loadFromStorage('script'));
  const [thumbnail, setThumbnailState] = useState<Thumbnail | null>(() => loadFromStorage('thumbnail'));
  const [voiceover, setVoiceoverState] = useState<VoiceoverResponse | null>(() => loadFromStorage('voiceover'));
  const [image, setImageState] = useState<ImageGenerationResponse | null>(() => loadFromStorage('image'));
  const [video, setVideoState] = useState<VideoGenerationResponse | null>(() => loadFromStorage('video'));
  const [upload, setUploadState] = useState<VideoUploadResponse | null>(() => loadFromStorage('upload'));

  const setYoutubeChannel = useCallback((ch: YouTubeChannel | null) => {
    setYoutubeChannelState(ch);
    saveToStorage('youtubeChannel', ch);
  }, []);

  // Brauzer qayta ochilganda ham barcha bo'limlar bitta kanal holatini ko'radi.
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const syncChannel = async () => {
      if (timer) clearTimeout(timer);
      if (!isYouTubeConnected()) {
        setYoutubeChannel(null);
        return;
      }
      // Google callbackini YouTube sahifasi o'qib bo'lguncha kutamiz.
      if (window.location.hash.includes('access_token=') || window.location.hash.includes('error=')) return;
      const token = loadToken();
      if (token) {
        timer = setTimeout(() => void syncChannel(), Math.max(0, token.expiresAt - Date.now()) + 100);
      }
      try {
        const channel = await getConnectedYouTubeChannel();
        if (!cancelled && isYouTubeConnected() && loadToken()?.accessToken === token?.accessToken) setYoutubeChannel(channel);
      } catch (error) {
        // Do not erase a newly connected browser token because an earlier server lookup failed.
        if (!cancelled && error instanceof ApiError && error.status === 404 && !loadToken()) setYoutubeChannel(null);
      }
    };
    void syncChannel();
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'nurauto_youtube_connected' || event.key === 'nurauto_yt_token') void syncChannel();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('nurauto-youtube-change', syncChannel);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('nurauto-youtube-change', syncChannel);
    };
  }, [isAuthenticated, isLoading, setYoutubeChannel]);

  const setYoutubeVideos = useCallback((vids: YouTubeVideo[]) => {
    setYoutubeVideosState(vids);
    saveToStorage('youtubeVideos', vids);
  }, []);

  const setResearch = useCallback((data: ResearchResult | null) => {
    setResearchState(data);
    saveToStorage('research', data);
    // A new research result invalidates analysis/ideas based on the previous one.
    setAnalysisState(null);
    saveToStorage('analysis', null);
    setIdeasState(null);
    saveToStorage('ideas', null);
  }, []);

  const setAnalysis = useCallback((data: AIAnalysisResponse | null) => {
    setAnalysisState(data);
    saveToStorage('analysis', data);
  }, []);

  const setIdeas = useCallback((data: VideoIdeasResponse | null) => {
    setIdeasState(data);
    saveToStorage('ideas', data);
  }, []);

  const selectIdea = useCallback((idea: VideoIdea | null) => {
    setSelectedIdeaState(idea);
    saveToStorage('selectedIdea', idea);
  }, []);

  const setScript = useCallback((data: Script | null) => {
    setScriptState(data);
    saveToStorage('script', data);
  }, []);

  const setThumbnail = useCallback((data: Thumbnail | null) => {
    setThumbnailState(data);
    saveToStorage('thumbnail', data);
  }, []);

  const voiceRevision = useRef(0);
  const voiceWrites = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const key = imageStorageKey();
    if (!key) return;
    const revision = voiceRevision.current;
    void loadVoiceover(key).then((stored) => {
      if (stored && voiceRevision.current === revision) setVoiceoverState(stored);
    }).catch(() => {});
  }, []);
  const setVoiceover = useCallback((data: VoiceoverResponse | null) => {
    voiceRevision.current++;
    setVoiceoverState(data);
    saveToStorage('voiceover', data && !data.parts.some((p) => p.audioUrl?.startsWith('data:')) ? data : null);
    const key = imageStorageKey();
    if (!key) {
      if (data) toast.error('Ovozni brauzerga saqlab bo‘lmadi. Hozir yuklab oling.', { id: 'voice-storage', duration: 12000 });
      return;
    }
    voiceWrites.current = voiceWrites.current.catch(() => {}).then(() => saveVoiceover(key, data)).catch(() => {
      if (data) toast.error('Ovoz saqlanmadi: brauzer xotirasini tekshiring va ovozni yuklab oling.', { id: 'voice-storage', duration: 12000 });
    });
  }, []);

  const imageRevision = useRef(0);
  const imageWrites = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const key = imageStorageKey();
    if (!key) return;
    const revision = imageRevision.current;
    void loadImages(key).then((stored) => {
      if (stored && imageRevision.current === revision) setImageState(stored);
    }).catch(() => {});
  }, []);

  const setImage = useCallback((data: ImageGenerationResponse | null) => {
    imageRevision.current++;
    setImageState(data);
    // Do not attempt to serialize large data URIs into sessionStorage.
    saveToStorage('image', data && !data.images.some((part) =>
      (part.shots ?? [part.imageUrl ?? '']).some((url) => url.startsWith('data:'))
    ) ? data : null);
    const key = imageStorageKey();
    if (!key) {
      if (data) toast.error('Brauzer xotirasiga saqlab bo‘lmadi. Rasmlarni yuklab oling.', { id: 'image-storage', duration: 10000 });
      return;
    }
    imageWrites.current = imageWrites.current.catch(() => {}).then(() => saveImages(key, data)).catch(() => {
      if (data) toast.error('Brauzer xotirasi to‘la yoki yopiq. Rasmlarni hozir yuklab oling.', { id: 'image-storage', duration: 12000 });
    });
  }, []);

  const setVideo = useCallback((data: VideoGenerationResponse | null) => {
    setVideoState(data);
    // Object URLs only live in this browser window, not across reloads.
    saveToStorage('video', data?.videoUrl.startsWith('blob:') ? null : data);
  }, []);

  const setUpload = useCallback((data: VideoUploadResponse | null) => {
    setUploadState(data);
    saveToStorage('upload', data);
  }, []);

  const reset = useCallback(() => {
    setStep(0);
    setYoutubeChannelState(null);
    setYoutubeVideosState([]);
    setResearchState(null);
    setAnalysisState(null);
    setIdeasState(null);
    setSelectedIdeaState(null);
    setScriptState(null);
    setThumbnailState(null);
    setVoiceover(null);
    setImage(null);
    setVideoState(null);
    setUploadState(null);
    if (typeof window !== 'undefined') {
      ALL_KEYS.forEach((key) => sessionStorage.removeItem(`${STORAGE_KEY}_${key}`));
    }
  }, [setImage, setVoiceover]);

  const isStepComplete = useCallback(
    (step: number) => {
      switch (step) {
        case 0: return !!youtubeChannel;
        case 1: return !!research;
        case 2: return !!analysis;
        case 3: return !!ideas;
        case 4: return !!selectedIdea;
        case 5: return !!script;
        case 6: return !!thumbnail;
        case 7: return !!voiceover;
        case 8: return !!image;
        case 9: return !!video;
        case 10: return !!upload;
        default: return false;
      }
    },
    [youtubeChannel, research, analysis, ideas, selectedIdea, script, thumbnail, voiceover, image, video, upload]
  );

  return (
    <PipelineContext.Provider
      value={{
        currentStep,
        youtubeChannel,
        youtubeVideos,
        research,
        analysis,
        ideas,
        selectedIdea,
        script,
        thumbnail,
        voiceover,
        image,
        video,
        upload,
        setStep,
        setYoutubeChannel,
        setYoutubeVideos,
        setResearch,
        setAnalysis,
        setIdeas,
        selectIdea,
        setScript,
        setThumbnail,
        setVoiceover,
        setImage,
        setVideo,
        setUpload,
        reset,
        isStepComplete,
      }}
    >
      {children}
    </PipelineContext.Provider>
  );
}

export function usePipeline() {
  const ctx = useContext(PipelineContext);
  if (!ctx) throw new Error('usePipeline must be used within PipelineProvider');
  return ctx;
}
