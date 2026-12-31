/** All words the player reads. Keys are referenced from level data. */
export interface Line { who?: 'ADE' | 'ODURAN' | 'THE ASH'; text: string; time: number }

export const STORY = {
  title: 'Kingdoms of Ash',
  chapter: 'The Fallen Homeland',
  opening: [
    'Seven years ago the king sent his only heir beyond the river, and would not say why.',
    'By the next dry season there was no river, and no king.',
    'Tonight Ade walks home.',
  ],
  ending: [
    'The gate was opened from within, by a hand that loved the throne.',
    'Whoever asked him to open it is still breathing.',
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
  causeway: [{ who: 'ADE', text: 'The king\'s causeway. It took forty years to raise.', time: 3.8 }],
  yard: [
    { who: 'ADE', text: 'The wall is whole. No ram ever touched this gate.', time: 4 },
  ],
  gateOpen: [{ who: 'THE ASH', text: 'It opened just as easily for us.', time: 3.8 }],
  procession: [{ who: 'ADE', text: 'He carried me down this hall on his shoulders.', time: 3.8 }],
  guardianIntro: [
    { who: 'ODURAN', text: 'I asked the ash to let me forget your face.', time: 4.2 },
    { who: 'ODURAN', text: 'Come, then, son of my king. Let us both be punished.', time: 4.6 },
  ],
  guardianPhase: [
    { who: 'ODURAN', text: 'It will not let me fall. Strike harder, Ade!', time: 4.2 },
  ],
  guardianDeath: [
    { who: 'ODURAN', text: 'I opened the gate. She wore your mother\'s voice...', time: 4.6 },
    { who: 'ADE', text: 'Rest, uncle. I will ask her myself.', time: 4.2 },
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
  move: { title: 'Movement', body: '[WASD] move   [Shift] sprint   [C] walk   [Mouse] look' },
  fight: { title: 'Blade', body: '[Left mouse] light chain   [R] heavy, hold to charge   [Q] lock on' },
  parry: { title: 'Parry', body: 'Tap [Right mouse] as a blow lands. Break their posture, then [E] to execute.' },
  brute: { title: 'Perilous attacks', body: 'A red glint cannot be blocked. [Space] through it at the last moment.' },
};
