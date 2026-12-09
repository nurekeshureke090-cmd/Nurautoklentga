import type { Script } from '@/types';
import {
  DEFAULT_FLOW_HEADER,
  DEFAULT_FLOW_STYLE,
  DEFAULT_FLOW_BATCH_RULE,
  cleanSceneDescription,
} from './flow-extension';
import { fallbackBeatPrompt, splitNarrationIntoBeats } from './shot-beats';

export const HISTORY_EXPLAINER_SCENES_TEXT = `#01 A steaming cup of coffee on an old wooden desk next to an antique pocket watch, warm lamp light

#02 Close-up of a pocket watch, the second hand moving, coffee steam in the background

#03 Zanzibar harbor at dawn in 1896, white Arabic buildings, dhow sailing boats, turquoise sea

#04 Old parchment map of East Africa, a red pin on the small island of Zanzibar

#05 Clove plant branch with red buds next to heavy iron chains on a wooden crate

#06 A dignified Arab sultan in ornate robes and turban standing on a palace balcony, small British Union Jack flag on a pole behind him

#07 The old sultan slumped peacefully in a velvet armchair, a gilded frame around him

#08 Young Khalid bin Barghash with an angry face kicking open the palace doors, armed guards following him

#09 A stern British diplomat in a white pith helmet holding a formal letter with a red wax seal

#10 Five dark grey British Royal Navy warships anchored in a row facing a white stone palace on the shore

#11 A crowd of barefoot guards with old muskets and spears around one rusty antique cannon in front of the palace

#12 A tall clock tower at 8:30, dark clouds gathering over the harbor

#13 Khalid sitting on the throne with his arms crossed and chin up, refusing to leave

#14 Close-up of a pocket watch showing 9:00, a naval officer's hand raised in the background

#15 A British warship firing its main cannon, bright orange flash and white smoke over the water

#16 The wooden palace balcony splintering as cannonballs hit, guards running in panic with comical wide eyes

#17 The harem annex roof catching fire, black smoke rising into the sky, no people hurt

#18 A tiny wooden royal yacht in the harbor firing a small puff of smoke at a huge iron warship

#19 The small royal yacht tilting and sinking into shallow water, sailors swimming safely to shore

#20 The flagpole on the palace roof breaking in half, the red flag falling down

#21 Khalid running out the back door of the palace, his slippers flying off, heading toward a building with a German flag

#22 A pocket watch showing 9:38, smoke clearing over the calm harbor behind it

#24 A smiling British sailor holding up a rusty cannon like a trophy on the deck of a ship

#25 Khalid sitting comfortably in a tropical villa in Dar es Salaam, sipping tea under a palm tree

#26 A British clerk at a desk stamping a long scroll labeled "INVOICE - SHELLS FIRED" with a giant red stamp

#27 A large digital-style countdown timer showing "38:00" above a burning palace silhouette

#28 A red wax seal stamped with the number "1" on a dark background

#31 Two simple wooden houses side by side on a green hill, one with an American flag and one with a British Union Jack, no fence between them

#32 An old map of the Pacific Northwest coast, a magnifying glass over San Juan Island between Vancouver Island and the mainland

#33 A dotted red line drawn across water on a map, splitting into two question marks around the middle island

#34 Two bearded settlers arguing and pointing at different maps while standing in a muddy field

#35 A neat rectangular vegetable garden full of green cabbages surrounded by a low wooden fence

#36 A large fat black pig happily munching on cabbages inside the garden, dirt flying

#37 Farmer Lyman Cutlar, red-faced in overalls, aiming an old musket at the black pig running out of the fence

#38 A British Hudson's Bay Company gentleman in a top hat and vest holding up ten gold coins with a smug expression, Cutlar shaking his head angrily

#39 An American army captain in a blue uniform landing on a beach with a small tent and a few puzzled soldiers

#41 Three large British Royal Navy warships facing a small earthen fort on a grassy cliff

#42 Governor James Douglas in a dark coat pounding his fist on a desk, shouting orders to a nervous admiral

#43 Admiral Robert Baynes in a decorated naval uniform calmly raising his hand and shaking his head "no"

#44 American and British soldiers sitting on opposite hills, playing cards, waving at each other, and sharing a bottle

#45 General Winfield Scott, an old general with grey sideburns in a fancy uniform, stepping off a steamship with a white peace briefcase

#46 Two small camps on opposite ends of a green island, both flags flying peacefully in the breeze

#47 German Kaiser Wilhelm I in a spiked Pickelhaube helmet studying a map of San Juan Island with a monocle

#49 A bronze statue of the black pig on a pedestal, a small plaque reading "Casualty: 1"

#50 A rustic wooden tavern at night in the 18th century, warm light glowing from the windows

#51 Map of the Balkans in 1788, Austrian white eagle on one side and Ottoman red crescent on the other

#52 A long column of 100,000 soldiers in white Austrian coats marching along a dark road at dusk

#53 A sleepy riverside camp at night by the Timis River, tents pitched, mist rising from the water

#54 Hussar cavalrymen in bright jackets and tall hats riding across a wooden bridge into the dark mist

#55 Romani merchants sitting by colourful wagons with wooden barrels, handing tin cups of schnapps to smiling cavalrymen

#56 Cavalrymen laughing around a campfire, raising cups, wooden barrels stacked beside them

#57 Infantrymen in white coats walking up to the campfire with empty hands, looking annoyed and thirsty

#58 A cavalryman hugging a barrel and refusing to share, an infantryman grabbing his collar

#59 A fistfight breaking out around the barrels, hats flying, spilled schnapps on the ground

#60 A panicked soldier in the dark cupping his hands around his mouth, speech bubble with a crescent moon icon

#62 Soldiers emerging from tents in the fog, shooting muskets at dark shadows that are actually other Austrian soldiers

#63 German-speaking officers shouting "Halt! Halt!" while non-German soldiers run away with terrified eyes thinking it's a war cry

#64 A herd of panicked cavalry horses stampeding through tents, pots and pans flying into the air

#65 An artillery officer looking through a spyglass in the pitch dark, ordering cannons to fire at a shadowy bridge

#66 Austrian soldiers running in all directions along a muddy road, dropping rifles, backpacks, and boots

#67 Emperor Joseph II in a white royal uniform falling off his horse into a shallow stream, his crown-hat floating away

#68 A muddy battlefield at sunrise littered with lost hats, boots, overturned barrels, and broken wagons, no enemy in sight

#69 Ottoman scouts in turbans arriving two days later, scratching their heads in confusion at the abandoned messy camp

#73 An old yellowed newspaper on a wooden table, a steaming kettle in the background

#74 Sunny Australian wheat fields in 1932, a small wooden farmhouse and a windmill against a big orange sky

#75 A weathered Australian farmer in a wide-brimmed hat holding a small sack of wheat and a stack of unpaid bills

#76 A huge flock of 20,000 tall brown emus marching across the horizon like an invading army

#77 Emus breaking through a wire fence and eating golden wheat crops while a farmer waves his hat helplessly

#78 Three Australian veterans in slouch hats sitting across a desk from the Minister of Defence in a suit, a map of Western Australia between them

#79 Major Meredith in uniform standing beside two soldiers holding shiny Lewis machine guns on tripods

#80 A group of emus standing in a field, then scattering in twenty different directions like tiny brown tornadoes as dust puffs hit the ground

#81 A soldier crouching behind a jammed Lewis gun with a wrench, while emus casually walk past in the background

#82 An open-top 1930s truck bouncing wildly over bushes, a gunner in the back spinning around unable to aim, chasing a fast running emu

#83 The truck crashed into a wooden fence, a single emu looking back over its shoulder with a smug expression

#85 A tall emu wearing an imaginary general's hat, standing proudly on a hill while tiny trucks retreat in the distance

#87 A newspaper headline style illustration: a giant emu silhouette towering over a tiny machine gun, a medal pinned to the emu's chest

#88 A simple farmer putting up a strong tall wire fence, an emu stopped harmlessly on the other side

#89 Four small framed scenes side by side: a pocket watch in Zanzibar, a black pig on an island, a barrel of schnapps by a river, and a proud emu in a wheat field

#90 A cartoon king, a general, a farmer, and an emu all looking at a giant question mark together, warm sunset background`;

/**
 * Parse a full Master Template or `#01 ... \n\n #02 ...` scene list into FlowItems.
 */
export function parseScenesFromTemplateText(rawText: string): Array<{
  tag: string;
  scene: string;
  fullLine: string;
}> {
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const numbered: Array<{ tag: string; scene: string; fullLine: string }> = [];
  for (const line of lines) {
    const match = /^(#\d+)\s+(.+)$/.exec(line);
    if (match) {
      numbered.push({
        tag: match[1]!,
        scene: match[2]!.trim(),
        fullLine: `${match[1]!} ${match[2]!.trim()}`,
      });
    }
  }

  return numbered;
}

/**
 * Build `#01 ... #02 ...` lines from the current Script structure.
 */
export function buildScenesTextFromScript(script: Script | null, shotsPerPart = 0): string {
  if (!script || !script.structure?.length) {
    return HISTORY_EXPLAINER_SCENES_TEXT;
  }

  // Har kadr ovozning o'z bo'lagini ko'rsatadi — rasm va ovoz bir xil tartibda
  const items: string[] = [];
  let counter = 1;

  for (const part of script.structure) {
    const count =
      shotsPerPart > 0
        ? shotsPerPart
        : Math.min(Math.max(Math.ceil((part.durationSeconds ?? 30) / 10), 2), 6);

    const narration = (part.audio || '').trim() || (part.content || '').trim();
    const beats = splitNarrationIntoBeats(narration, count);
    const lines = beats.length
      ? beats.map((beat) => fallbackBeatPrompt({ title: script.title, beat, visual: part.visual }))
      : [cleanSceneDescription(part.visual || script.title)];

    for (const line of lines) {
      items.push(`#${String(counter).padStart(2, '0')} ${line}`);
      counter++;
    }
  }

  return items.join('\n\n');
}

/**
 * Assemble the complete Master Prompt string to send to Google Flow.
 */
export function assembleFlowMasterPrompt(params: {
  header?: string;
  style?: string;
  batchRule?: string;
  scenesText: string;
}): string {
  const header = (params.header ?? DEFAULT_FLOW_HEADER).trim();
  const style = (params.style ?? DEFAULT_FLOW_STYLE).trim();
  const batchRule = (params.batchRule ?? DEFAULT_FLOW_BATCH_RULE).trim();

  const parsed = parseScenesFromTemplateText(params.scenesText);
  const formattedScenes =
    parsed.length > 0
      ? parsed.map((p) => p.fullLine).join('\n\n')
      : params.scenesText
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l, idx) => `#${String(idx + 1).padStart(2, '0')} ${cleanSceneDescription(l) || l}`)
          .join('\n\n');

  return [
    header,
    '',
    `STYLE for EVERY image (keep it identical across all images): ${style}`,
    '',
    batchRule,
    '',
    formattedScenes,
  ].join('\n');
}
