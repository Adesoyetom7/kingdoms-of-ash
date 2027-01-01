/** All words the player reads. Keys are referenced from level data. */
export interface Line { who?: 'NARRATOR' | 'ADE' | 'THE GUARDIAN' | 'THE ASH'; text: string; time: number; /** The recording of it, if there is one. */ voice?: string }

export const STORY = {
  title: 'Kingdoms of Ash',
  chapter: 'Chapter I: The Fallen Homeland',
  ending: [
    'The Guardian kept his oath to a throne with no king.',
    'Beyond the falls, in a hall of ash, Obarun has heard the Oathkeeper wake.',
  ],
  endingTitle: 'Chapter I continues',
};

export const LINES: Record<string, Line[]> = {
  opening1: [{ who: 'NARRATOR', text: 'Before the ashes, there was a kingdom.', time: 4 }],
  opening2: [{ who: 'NARRATOR', text: 'A kingdom built not upon fear, but upon an oath.', time: 4.6 }],
  opening3: [{ who: 'NARRATOR', text: 'An oath that no crown was greater than its people.', time: 4.4 }],
  opening4: [{ who: 'NARRATOR', text: 'But even the strongest kingdoms can fall from within.', time: 4 }],
  opening5: [{ who: 'NARRATOR', text: 'The throne was taken.', time: 3.2 }],
  opening6: [{ who: 'NARRATOR', text: 'The royal bloodline was hunted.', time: 3.4 }],
  opening7: [{ who: 'NARRATOR', text: 'And its rightful heir was erased from history.', time: 4 }],
  opening8: [{ who: 'ADE', text: 'They took my home. My family. My name.', time: 4.8 }],
  opening9: [{ who: 'ADE', text: 'They should have taken my life when they had the chance.', time: 5.2 }],
  opening10: [{ who: 'NARRATOR', text: 'Some kingdoms are remembered for their glory.', time: 4.2 }],
  opening11: [{ who: 'NARRATOR', text: 'Others, for their destruction.', time: 3.4 }],
  opening12: [{ who: 'NARRATOR', text: 'His would be remembered for what rose from the ashes.', time: 4.6 }],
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
  bow: [{ who: 'ADE', text: 'Forgive me, hunter. I need it more than you do now.', time: 3.8 }],
  alone: [{ who: 'ADE', text: 'One man, looking the wrong way.', time: 3.2 }],
  blade: [{ who: 'ADE', text: 'Royal steel, and they have let it rust. It will do.', time: 3.8 }],
  shrineNear: [{ who: 'ADE', text: 'The fires are lit. Someone still keeps faith with this place.', time: 4 }],
  oathkeeper: [
    { who: 'ADE', text: 'Grandfather swore on this blade that no crown stands above its people.', time: 4.6 },
    { who: 'ADE', text: 'The oath was never broken. Only the men who made it.', time: 4.4 },
  ],
  causeway: [{ who: 'ADE', text: 'The king\'s aqueduct. It took forty years to raise.', time: 3.8 }],
  yard: [
    { who: 'ADE', text: 'They shut the gate and held it. It was not enough.', time: 4 },
  ],
  gateOpen: [{ who: 'THE ASH', text: 'Obarun came this way too, little heir.', time: 3.8 }],
  procession: [{ who: 'ADE', text: 'My father walked me up these steps. They were taller then.', time: 3.8 }],
  guardianIntro: [
    { who: 'THE GUARDIAN', text: 'The General ordered me to hold this court. No one is left to relieve me.', time: 4.2 },
    { who: 'THE GUARDIAN', text: 'You carry the Oathkeeper. Then show me you can keep an oath, prince of Aderin.', time: 4.6 },
  ],
  guardianPhase: [
    { who: 'THE GUARDIAN', text: 'The Ash will not let me fall. Strike harder!', time: 4.2 },
  ],
  guardianDeath: [
    { who: 'THE GUARDIAN', text: 'I held this court for your father. Then Obarun\'s ash held it through me.', time: 4.6 },
    { who: 'ADE', text: 'Rest. I will carry the rest of it to Obarun.', time: 4.2 },
  ],
};

/** Who somebody is, shown once as they enter, `at` seconds into the scene of that name. */
export const NAME_CARDS: Record<string, { at: number; name: string; line: string }> = {
  'first-soldier': { at: 2.2, name: 'Ashbound Soldier', line: 'Once your father\'s guard. Now the Ash moves him.' },
  'guardian-intro': { at: 5.4, name: 'The Exiled Guardian', line: 'Elite of the Fallen Palace' },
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
  move: { title: 'Movement', body: '[WASD] walk\n[Shift] hold to run\n[C] crouch\n[Space] dodge' },
  fists: { title: 'Bare hands', body: '[Left mouse] punches\n[R] Spartan kick\n[Right mouse] guard. Tap it as a blow lands to parry' },
  bow: { title: 'Hunter\'s bow', body: '[Right mouse] aim, [Left mouse] hold to draw, let go to loose\nArrows are few. Those that miss can be picked up\n[1] to [4] change weapon' },
  stealth: { title: 'Unseen', body: '[C] crouch. Walk softly, and keep to the thickets\nThe eye fills as a guard notices you\nFrom behind, [E] brings him down' },
  fight: { title: 'Blade', body: '[Left mouse] light chain\n[R] heavy, hold to charge\nBlows turn to the nearest threat. [Wheel] switches, [Q] holds one' },
  parry: { title: 'Parry', body: 'Tap [Right mouse] as a blow lands, then strike at once to answer. Break their posture, then [E] to execute.' },
  awakening: { title: 'Ancestral Awakening', body: 'Blows and parries wake the gold in the blade.\nWhen it is full, [G] lets the ancestors through.' },
  group: { title: 'More than one', body: 'Keep them all in front of you. The raised walk on the right goes round.\nA red glint cannot be blocked: [Space] through it.' },
  training: { title: 'Training ground', body: '[T] drills, speed and sword fitting\n[F3] read-out\n[G] Ancestral Awakening\n[Esc] pause or leave' },
};
