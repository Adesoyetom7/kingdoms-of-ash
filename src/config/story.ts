/** All words the player reads. Keys are referenced from level data. A recording of line n of a key is public/audio/voice/<key><n>.mp3. */
export type Speaker = 'NARRATOR' | 'ADE' | 'THE ASH' | 'THE ANCESTORS' | 'THE COMMANDER' | 'THE HOLLOW GENERAL' | 'THE GUARDIAN';
export interface Line { who?: Speaker; text: string; time: number; /** The recording of it, if there is one. */ voice?: string }
/** What a speaker is called under the line. The narrator has no name. */
export const SPEAKERS: Record<Speaker, string> = { NARRATOR: '', ADE: 'Ade', 'THE ASH': 'The Ash', 'THE ANCESTORS': '', 'THE COMMANDER': 'Ashbound Commander', 'THE HOLLOW GENERAL': 'Hollow General', 'THE GUARDIAN': 'The Exiled Guardian' };

export const STORY = { title: 'Kingdoms of Ash', chapter: 'Chapter I: The Fallen Homeland', completeTitle: 'Chapter I complete', complete: 'The Fallen Homeland', nextTitle: 'Chapter II', next: 'The Whispering Forest' };

/** Story told as words on a dark page, between the acts. `art` picks the quiet picture behind them. */
export interface StoryText { art: 'crown' | 'wood' | 'road' | 'iron' | 'shrine' | 'forest'; lines: string[]; title?: { over: string; main: string } }
export const STORY_TEXTS: Record<string, StoryText> = {
  opening: {
    art: 'crown', title: { over: 'Kingdoms of Ash', main: 'Chapter I: The Fallen Homeland' },
    lines: [
      'Before the ashes, there was a kingdom.',
      'Its people prospered beneath a golden crown, bound by an oath that had endured for generations.',
      'Then came betrayal.',
      'The throne was stolen, the royal bloodline hunted, and the kingdom consumed by a mysterious corruption.',
      'One heir survived.',
      'His name was Ade.',
      'For years, he carried the memory of everything that had been taken from him.',
      'Now, he returns to a homeland that no longer remembers its rightful heir.',
      'His journey begins without a weapon, without an army and without a crown.',
      'But the oath remains.',
    ],
  },
  hunter: { art: 'wood', title: { over: 'Act II', main: 'The Forgotten Hunter' }, lines: ['The dead of the market would not stay down for a man with empty hands.', 'But beyond the last houses lay the old wood, where the king\'s hunters once kept their fires.', 'One of them had never left.'] },
  silent: { art: 'road', title: { over: 'Act III', main: 'The Silent Approach' }, lines: ['The king\'s road had been watched for a thousand years.', 'The men who watched it now no longer remembered why.', 'An heir without an army must learn to walk where he is not seen.'] },
  commander: { art: 'iron', title: { over: 'Act IV', main: 'The Ashbound Commander' }, lines: ['The Ash moves most men like driftwood.', 'A few it lets remember their rank.', 'Behind the War Gate, one of them was still giving orders.'] },
  sanctuary: { art: 'shrine', title: { over: 'Act V', main: 'The Ancestral Sanctuary' }, lines: ['Before there was a palace, there was a shrine.', 'Here the first king laid down his sword and swore that no crown would stand above its people.', 'The sword was still waiting.'] },
  whispering: { art: 'forest', lines: ['The Throne Court was silent again.', 'Obarun had opened the gates. Of that, Ade was certain.', 'But he had come home with one name to curse, and he left with a question.', 'To the north, past the last of the ash, the trees had begun to whisper.'] },
};

export const LINES: Record<string, Line[]> = {
  // Act I
  ashfolk: [{ who: 'ADE', text: 'Not statues. They were running.', time: 3.4 }],
  firstEnemy: [{ who: 'ADE', text: 'That is our armour. Brother, can you hear me?', time: 3.6 }, { who: 'THE ASH', text: 'He hears only us, little heir.', time: 3.2 }],
  village: [{ who: 'ADE', text: 'They gathered at the council tree. They thought we would come for them.', time: 4.6 }],
  alone: [{ who: 'ADE', text: 'One man, looking the wrong way.', time: 3 }],
  ambush: [{ who: 'THE ASH', text: 'Kneel with them, little heir.', time: 3 }],
  afterAmbush: [{ who: 'ADE', text: 'I cannot fight a whole army with my hands.', time: 3.4 }],
  // Act II
  camp: [{ who: 'ADE', text: 'A hunter\'s camp. Father used to bring me here.', time: 3.6 }],
  bow: [{ who: 'ADE', text: 'Forgive me, hunter. I need it more than you do now.', time: 3.8 }],
  heard: [{ who: 'ADE', text: 'They heard the bow. Let them come.', time: 3 }],
  firstSoldier: [{ who: 'ADE', text: 'That one still carries his shield. The king\'s own guard.', time: 3.8 }],
  gully: [{ who: 'ADE', text: 'They raised the bridge behind them. One rope holds it.', time: 3.8 }],
  // Act III
  road: [{ who: 'ADE', text: 'Too many to fight at once. I will choose where they see me.', time: 4 }],
  lone: [{ who: 'ADE', text: 'He stands apart from the others. And his sword is still sharp.', time: 4 }],
  blade: [{ who: 'ADE', text: 'Royal steel, and they have let it rust. It will do.', time: 3.8 }],
  // Act IV
  commanderIntro: [{ who: 'THE COMMANDER', text: 'Who walks the king\'s road without the king\'s leave?', time: 3.9 }, { who: 'ADE', text: 'His son.', time: 2 }, { who: 'THE COMMANDER', text: 'The king has no son. We were told to burn the name.', time: 3.8 }],
  commanderCalls: [{ who: 'THE COMMANDER', text: 'Guard! To me!', time: 2.4 }],
  commanderFalls: [{ who: 'ADE', text: 'Told by whom?', time: 2.2 }],
  // The Royal Passage
  causeway: [{ who: 'ADE', text: 'The king\'s bridge. It took forty years to raise.', time: 3.6 }],
  bruteNear: [{ who: 'ADE', text: 'Something big has been through here.', time: 3 }],
  // Act V
  shrineNear: [{ who: 'ADE', text: 'The fires are lit. Someone still keeps faith with this place.', time: 4 }],
  secured: [{ who: 'ADE', text: 'It is quiet now. Grandfather, I have come back for it.', time: 3.8 }],
  blessing: [{ who: 'THE ANCESTORS', text: 'The blood of the forgotten kings flows within you.', time: 4.2 }, { who: 'THE ANCESTORS', text: 'Their strength is not lost. Their oath is not broken.', time: 4.2 }, { who: 'THE ANCESTORS', text: 'Rise, Ade. Let the Ash remember your name.', time: 4.6 }],
  oathkeeper: [{ who: 'ADE', text: 'Grandfather swore on this blade that no crown stands above its people.', time: 4.6 }, { who: 'ADE', text: 'The oath was never broken. Only the men who made it.', time: 4.4 }],
  freed: [{ who: 'ADE', text: 'Rest, brothers. Your watch is over.', time: 3.2 }],
  // Act VI
  yard: [{ who: 'ADE', text: 'They shut the gate and held it. It was not enough.', time: 4 }],
  gateOpen: [{ who: 'THE ASH', text: 'Obarun came this way too, little heir.', time: 3.8 }],
  procession: [{ who: 'ADE', text: 'My father walked me up these steps. They were taller then.', time: 3.8 }],
  generalIntro: [{ who: 'ADE', text: 'General. You taught me to hold a sword.', time: 3.6 }, { who: 'THE HOLLOW GENERAL', text: 'Then hold it, little prince.', time: 3.2 }],
  generalChange: [{ who: 'THE HOLLOW GENERAL', text: 'It will not let me fall.', time: 2.8 }],
  generalRises: [{ who: 'THE HOLLOW GENERAL', text: 'You cannot extinguish what is already dead.', time: 4 }],
  generalLast: [{ who: 'THE HOLLOW GENERAL', text: 'Finish it, Ade. While I still know your name.', time: 3.6 }],
  generalFalls: [
    { who: 'ADE', text: 'You swore to protect my father\'s crown. Why did you betray him?', time: 4.4 },
    { who: 'THE HOLLOW GENERAL', text: 'You still believe this was about a crown?', time: 3.6 },
    { who: 'ADE', text: 'Tell me who was responsible.', time: 2.8 },
    { who: 'THE HOLLOW GENERAL', text: 'Obarun opened the gates. But something else walked through them.', time: 4.8 },
    { who: 'ADE', text: 'What are you talking about?', time: 2.6 },
    { who: 'THE HOLLOW GENERAL', text: 'Find the woman beyond the Whispering Forest. She knows what your father tried to bury.', time: 6 },
  ],
  guardianPhase: [{ who: 'THE GUARDIAN', text: 'The Ash will not let me fall. Strike harder!', time: 4.2 }],
};

/** Who somebody is, shown once as they enter, `at` seconds into the scene of that name. */
export const NAME_CARDS: Record<string, { at: number; name: string; line: string }> = {
  'commander-intro': { at: 5.2, name: 'The Ashbound Commander', line: 'He kept his rank. The Ash kept the rest.' },
  'general-intro': { at: 5.4, name: 'The Hollow General', line: 'Once protector of the crown. Now servant of the Ash.' },
};

export const LORE: Record<string, { title: string; body: string[] }> = {
  plaque: { title: 'Plaque of the Last Census', body: ['Nine hundred and four hearths. Two hundred looms. One council tree.', 'Beneath, scratched in haste with the point of a spear: "The General says the gate will hold. He would not look at us when he said it."'] },
  tree: { title: 'The Council Tree', body: ['Every name in the village is cut into the bark, the newest at the height of a child\'s hand.', 'Yours is there too. Someone carved around it so that the fire would pass it by.'] },
  hunter: { title: 'The Hunter\'s Tally', body: ['Notches for antelope, for guinea fowl, for one old leopard. Then, in a different hand, notches for days.', '"The king\'s boy came through with his father before the rains. He missed three gourds and hit the fourth. I have left them hanging for him."'] },
  kings: { title: 'The First King', body: ['"I was the first to wear it, and I wore it badly. Let whoever comes after remember that it was lent."', 'The statue holds no crown. Its hands are open.'] },
  order: { title: 'The General\'s Order', body: ['"Hold the Bronze Gate until the king\'s family is clear. If I return and give you any other order, do not obey it."', 'The seal is unbroken. No one had time to read it.'] },
};

/** The same advice where it must be worded for thumbs. The rest only swaps the names of the keys. */
export const TOUCH_HINTS: Record<string, string> = {
  Movement: 'Left thumb walks. Push past the ring to run\nSlide your right thumb to look around\nFollow the gold mark along the top of the screen',
  Unseen: '[Crouch], then walk softly and keep to the thickets\nThe eye fills as a guard notices you\nFrom behind, [Act] brings him down',
  'Hunter\'s Bow': 'Tap the bow at the top right to take it in hand\nHold [Shoot] and slide that thumb to aim. Let go to loose\nRest the cross on a gourd until its centre turns red. The hunter\'s store has more arrows',
  'Choosing a weapon': 'Tap a weapon at the top right to change\nAn arrow to the head does the most. Most arrows can be picked up again',
  'A thrown stone': 'While crouched, [Stone] throws one where you look. Guards go to see what fell\nWhile they look, walk past, or take them from behind',
  'Ashbound Blade': '[Strike] light chain. [Heavy], hold to charge\nYour weapons are at the top right\n[Hold] keeps one enemy in view',
  'Training ground': 'Nothing here counts. Try every button\nThe pause button leads back',
};
export const HINTS: Record<string, { title: string; body: string }> = {
  move: { title: 'Movement', body: '[WASD] walk\n[Shift] hold to run\nFollow the gold mark along the top of the screen' },
  fists: { title: 'Bare hands', body: '[Left mouse] punches. Keep striking for a combination\n[R] heavy kick, which throws a man back\n[Right mouse] guard' },
  dodge: { title: 'Dodge', body: '[Space] with a direction. Go around a blow, then answer it\nA red glint cannot be blocked' },
  stealth: { title: 'Unseen', body: '[C] crouch. Walk softly, and keep to the thickets\nThe eye fills as a guard notices you\nFrom behind, [E] brings him down' },
  parry: { title: 'Parry', body: 'Tap [Right mouse] as a blow lands, then strike at once. Break a man\'s posture, then [E] to finish him' },
  bow: { title: 'Hunter\'s Bow', body: '[2] takes the bow in hand\nHold [Right mouse] or [L] to aim, then click [Left mouse] to shoot\nRest the cross on a gourd until its centre turns red. The hunter\'s store has more arrows' },
  bowFight: { title: 'Choosing a weapon', body: '[1] hands, [2] bow, or roll the [Wheel]\nAn arrow to the head does the most. Most arrows can be picked up again' },
  shield: { title: 'Shield bearer', body: 'His shield stops arrows and light blows from the front\nA heavy kick [R] opens it. So does a shot while he swings' },
  rope: { title: 'The raised bridge', body: 'Aim the bow at the knot of rope above the far post' },
  high: { title: 'The lookout', body: 'The man on the walk sees further than you\nDraw fully before you loose: a full draw flies flat' },
  stone: { title: 'A thrown stone', body: '[X] throws a stone where you look. Guards go to see what fell\nWhile they look, walk past, or take them from behind' },
  ways: { title: 'Three ways', body: 'The raised walk on the left, the thickets on the right, or the road itself\nNobody must be killed to pass' },
  fight: { title: 'Ashbound Blade', body: '[Left mouse] light chain, [R] heavy, hold to charge\nYour bow stays with you: [2] bow, [3] blade\n[Q] holds one enemy in view' },
  commander: { title: 'The Commander', body: 'Strike as he winds up to stop a blow. A heavy one [R] does it best\nRed blows cannot be stopped or blocked: dodge, then strike while he recovers' },
  brute: { title: 'Too heavy to block', body: 'The hammer goes through a guard. [Space] to the side of it\nAfter a slam he needs a moment to lift it again' },
  wrath: { title: 'Ancestral Wrath', body: '[G] sends the ancestors\' fire out of the blade, through everyone in front of you\nIt goes through any guard and stops a great foe in the middle of a blow. It returns in 25 seconds' },
  general: { title: 'The Hollow General', body: 'After a heavy blow he is slow to recover. Strike then\nA parry costs him his balance. When it breaks, [E]\nRed blows must be dodged. [G] stops any of them' },
  training: { title: 'Training ground', body: '[T] drills, speed and sword fitting\n[F3] read-out\n[G] Ancestral Wrath\n[Esc] pause or leave' },
};
