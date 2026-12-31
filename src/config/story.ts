/** All words the player reads. Keys are referenced from level data. */
export interface Line { who?: 'ADE' | 'THE GUARDIAN' | 'THE ASH'; text: string; time: number }

export const STORY = {
  title: 'Kingdoms of Ash',
  chapter: 'Chapter I: The Exiled Prince',
  opening: [
    'Aderin was the light of the highlands, until the Ash came and the king was betrayed.',
    'His only heir was driven into exile with one thing his ancestors left him: the Oathkeeper.',
    'Tonight Ade walks home.',
  ],
  ending: [
    'The Guardian kept a throne with no king, for a general with no heart.',
    'Somewhere above the falls, Tayo Odafe is waiting for his little prince.',
  ],
  endingTitle: 'End of the first slice',
};

export const LINES: Record<string, Line[]> = {
  arrival: [
    { who: 'ADE', text: 'I used to know this road by the sound of the drums.', time: 4 },
  ],
  ashfolk: [
    { who: 'ADE', text: 'Not statues. They were running.', time: 3.6 },
  ],
  firstEnemy: [
    { who: 'ADE', text: 'That is royal armour. One of ours.', time: 3.2 },
    { who: 'THE ASH', text: 'He kept his post, little heir. Did you?', time: 3.8 },
  ],
  village: [
    { who: 'ADE', text: 'They gathered at the council tree. They thought we would come for them.', time: 4.6 },
  ],
  shrineNear: [{ who: 'ADE', text: 'One flame left. Someone has been tending it.', time: 3.8 }],
  causeway: [{ who: 'ADE', text: 'The king\'s aqueduct. It took forty years to raise.', time: 3.8 }],
  yard: [
    { who: 'ADE', text: 'The wall is whole. No ram ever touched this gate.', time: 4 },
  ],
  gateOpen: [{ who: 'THE ASH', text: 'It opened just as easily for us.', time: 3.8 }],
  procession: [{ who: 'ADE', text: 'My father walked me up these steps. They were taller then.', time: 3.8 }],
  guardianIntro: [
    { who: 'THE GUARDIAN', text: 'The General ordered me to hold this court. No one is left to relieve me.', time: 4.2 },
    { who: 'THE GUARDIAN', text: 'You carry the Oathkeeper. Then show me you can keep an oath, prince of Aderin.', time: 4.6 },
  ],
  guardianPhase: [
    { who: 'THE GUARDIAN', text: 'The Ash will not let me fall. Strike harder!', time: 4.2 },
  ],
  guardianDeath: [
    { who: 'THE GUARDIAN', text: 'I opened the gate... because Tayo Odafe asked me to.', time: 4.6 },
    { who: 'ADE', text: 'Rest. I will ask my master myself.', time: 4.2 },
  ],
};

export const LORE: Record<string, { title: string; body: string[] }> = {
  plaque: {
    title: 'Plaque of the Last Census',
    body: [
      'Nine hundred and four hearths. Two hundred looms. One council tree.',
      'Beneath, scratched in haste with the point of a spear: "The Guardian says the gate will hold. He would not look at us when he said it."',
    ],
  },
  tree: {
    title: 'The Council Tree',
    body: [
      'Every name in the village is cut into the bark, the newest at the height of a child\'s hand.',
      'Yours is there too. Someone carved around it so that the fire would pass it by.',
    ],
  },
};

export const HINTS: Record<string, { title: string; body: string }> = {
  move: { title: 'Movement', body: '[WASD] move\n[Shift] sprint\n[C] walk\n[Mouse] look' },
  fight: { title: 'Blade', body: '[Left mouse] light chain\n[R] heavy, hold to charge\nBlows turn to the nearest threat. [Wheel] switches, [Q] holds one' },
  parry: { title: 'Parry', body: 'Tap [Right mouse] as a blow lands, then strike at once to answer. Break their posture, then [E] to execute.' },
  brute: { title: 'Perilous attacks', body: 'A red glint cannot be blocked. [Space] through it at the last moment and time bends: strike to answer.' },
  training: { title: 'Training ground', body: '[T] drills, speed and sword fitting\n[F3] read-out\n[G] Ancestral Awakening\n[Esc] pause or leave' },
};
