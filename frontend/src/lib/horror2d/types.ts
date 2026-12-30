// Shared types for the 2D horror studio (/dashboard/horror).
// Workflow idea adapted from the "Editing with Piyush" 2D horror skill: code-drawn
// full-body cutout puppets in Indian rooms, no AI-image slideshows, no watermarks.

export type HorrorLanguage = 'hi' | 'en' | 'uz';
export type HorrorFormat = 'film' | 'series';
export type HorrorStyle = 'cutout_ink' | 'lineless';

export const HORROR_SUBGENRES = [
  'urban_mystery', 'night_travel', 'regional_folklore', 'tech_glitch', 'night_shift',
  'school_hostel', 'family_secret', 'time_loop', 'old_era', 'emotional_supernatural',
] as const;
export type HorrorSubgenre = typeof HORROR_SUBGENRES[number];

export interface HorrorIdea {
  subgenre: HorrorSubgenre;
  format: HorrorFormat;
  title: string;      // 2-4 words, in the chosen language
  hook: string;       // 0-5 s hook sentence
  twistHint: string;  // why viewers stay, no spoiler
}

export interface HorrorBeat { label: string; text: string }

export type RoomKind = 'kitchen' | 'courtyard' | 'dining' | 'bedroom';
export type Posture = 'standing' | 'sitting' | 'walking' | 'leaning';
export type Pose = 'idle' | 'cooking' | 'arms_folded' | 'pointing' | 'blessing' | 'holding_phone' | 'holding_diya' | 'talking' | 'scared_hands';
export type Prop = 'none' | 'ladle' | 'phone' | 'diya' | 'plate' | 'lantern';
export type Emotion = 'neutral' | 'worried' | 'scared' | 'angry' | 'sad' | 'smile' | 'human_villain' | 'sinister' | 'possessed';

/** Procedural "Character DNA": every story gets a fresh, non-cloned cast. */
export interface CharacterDNA {
  id: string;           // stable key, e.g. "rakesh"
  name: string;
  role: 'hero' | 'side' | 'elder' | 'child' | 'ghost' | 'villain';
  gender: 'male' | 'female';
  faceShape: 'oval' | 'round' | 'square' | 'long' | 'sharp';
  bodyBuild: 'slim' | 'average' | 'broad' | 'stout';
  hairStyle: 'short_male' | 'parted_male' | 'curly_male' | 'balding_elder' | 'turban' | 'cap_worker' | 'long_loose' | 'bun' | 'braid' | 'bob_cut' | 'hooded_saree';
  beard: 'none' | 'stubble' | 'short' | 'full';
  mustache: 'none' | 'thin' | 'thick';
  glasses: 'none' | 'round' | 'square';
  outfit: 'kurta' | 'shirt_pants' | 'saree' | 'salwar' | 'uniform' | 'tshirt' | 'shawl';
  skin: string;         // hex
  hair: string;         // hex
  outfitColor: string;  // hex
  accentColor: string;  // hex
  heightScale: number;  // 0.8 .. 1.1 (child smaller)
}

export interface ShotActor {
  castId: string;
  x: number;            // stage x (0..stageW)
  facing: 'left' | 'right';
  posture: Posture;
  pose: Pose;
  prop: Prop;
  emotion: Emotion;
  speaking: boolean;    // mouth follows voice amplitude
  walkToX?: number;     // walking actors move from x to walkToX over the shot
}

export type ShotKind = 'room' | 'closeup' | 'insert' | 'chapter_card' | 'black';
export type InsertKind = 'phone' | 'clock' | 'window' | 'diya' | 'lantern' | 'hand' | 'door';
export type Vfx = 'particles' | 'flicker' | 'sepia' | 'shake' | 'red_eyes' | 'shockwave' | 'fog';

export interface Shot {
  directed?: DirectedScene;
  start: number;        // seconds
  end: number;          // seconds
  kind: ShotKind;
  room?: RoomKind;
  night?: boolean;
  actors?: ShotActor[];
  closeup?: { castId: string; emotion: Emotion; speaking: boolean; redEyes?: boolean };
  insert?: { kind: InsertKind; clockHour?: number; clockMinute?: number };
  camera?: { x0: number; x1: number; z0: number; z1: number }; // stage-space centre x and zoom, eased over the shot
  vfx?: Vfx[];
  chapter?: { prevLabel: string; teaser: string; nextTitle: string };
}

export interface CaptionWord { text: string; start: number; end: number; tone: 'narrator' | 'dialogue' | 'danger' }

export interface HorrorProject {
  id: string;
  createdAt: number;
  language: HorrorLanguage;
  style: HorrorStyle;
  format: HorrorFormat;
  minutes: number;
  ideas: HorrorIdea[];
  idea?: HorrorIdea;
  outline: HorrorBeat[];
  script: string;           // single-narrator voiceover, no bracket tags
  captionScript?: string;   // Roman Hinglish for Hindi, else same as script
  cast: CharacterDNA[];
  shots: Shot[];
  audioDuration?: number;
  narration?: {script:string; timings:{text:string;start:number;end:number}[]};
  /** Previous shots are retained but must be rebuilt after audio changes. */
  shotsAudioStale?: boolean;
}

export const STAGE_W = 2800;
export const STAGE_H = 1080;
export const OUT_W = 1920;
export const OUT_H = 1080;
export const FPS = 30;


// A directed scene remembers the physical location and the action instead of rotating generic rooms.
export type HorrorLocation = 'living_room'|'bedroom'|'kitchen'|'hallway'|'stairs'|'basement'|'attic'|'office'|'hospital'|'school'|'shop'|'cabin'|'forest'|'road'|'street'|'vehicle'|'station'|'train'|'courtyard'|'cemetery'|'lake';
export type HorrorAction = 'observe'|'walk'|'run'|'door_open'|'door_close'|'knock'|'phone'|'radio'|'light'|'window'|'clock'|'read'|'blackout'|'drive'|'sit'|'sleep'|'speak'|'hide'|'reveal';
export interface DirectedScene {
  location: HorrorLocation;
  sceneId: number;
  action: HorrorAction;
  weather: 'clear'|'rain'|'snow'|'fog';
  view: 'establishing'|'wide'|'medium'|'close'|'detail'|'over_shoulder'|'pov';
  subject?: string;
  /** Progress within the action across all shots of the sentence, not reset at each cut. */
  actionStart: number;
  actionEnd: number;
  facing: 'left'|'right';
  beat: string;
}
