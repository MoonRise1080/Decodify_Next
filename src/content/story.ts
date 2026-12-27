/**
 * All story text in one place (placeholder writing — replace freely).
 * Names, lines and shop descriptions are read from here by the game.
 */
export const STORY = {
  subtitle: 'The Curse of Haradhon',
  tagline:
    'A black curse took seven of Haradhon’s ten sons. Demons now wear the last three — and the curse has crowned Haradhon himself. Break it.',

  hub: {
    name: "Haradhon's Village",
    hint: 'Step into a portal (UP). Rescue villagers to reopen their shops.',
  },

  levels: {
    water: { name: 'The Drowned Ghat', boss: 'Youngest Son, the Drowned' },
    grove: { name: 'The Pale Grove', boss: 'Middle Son, the Hollow' },
    thicket: { name: 'The Black Thicket', boss: 'Eldest Son, the Thorned' },
    castle: { name: "Haradhon's Keep", boss: 'Haradhon, Vessel of the Curse' },
  },

  captives: {
    speed: {
      name: 'Bhola the Runner',
      lines: ['You came for me?', 'My stall in the village sold swift boots.', 'Find me there.'],
    },
    damage: {
      name: 'Kamini the Smith',
      lines: ['The demon broke my forge…', 'Free me and I will sharpen your steel.'],
    },
    health: {
      name: 'Dadu the Healer',
      lines: ['Sit… breathe.', 'Come to my hut. I will mend what the curse tears.'],
    },
  },

  shops: {
    speed: { title: 'Bhola’s Swift Stall', blurb: 'Speed, dash and daggers.' },
    damage: { title: 'Kamini’s Forge', blurb: 'Damage, swords and spears.' },
    health: { title: 'Dadu’s Hut', blurb: 'Health, healing and the bow.' },
  },

  /** What the three teach the hero, and improve for gems. `learned` is told after the rescue. */
  skills: {
    dash: {
      name: 'Dash',
      learned: 'Bhola taught you to dash: ↓ or SHIFT.',
    },
    attackSpeed: {
      name: 'Attack speed',
      learned: 'Kamini taught you to swing faster.',
    },
    invulnerability: {
      name: 'Invulnerability',
      learned: 'Dadu taught you to endure: enemies cannot hurt you for longer after a hit.',
    },
  },

  /** Who lives in the village. Who says what, and when: systems/Villagers.ts. */
  people: {
    /**
     * In his lines {n} becomes "two" or "three", and {N} the same with a capital letter. {rates}
     * becomes "two times for the youngest and three times for the middle one", as far as the sons
     * are beaten. {stage} becomes one of his `stages`.
     */
    gambler: {
      name: 'The Gambler',
      /** He says this by himself, until the hero has faced a boss. */
      newcomer: 'A new hero? I bet you won’t even last against the first son.',
      /** And this until the first son is beaten, and once after a lost bet. */
      doubt: 'I had a feeling you wouldn’t last.',
      /** His first offer. */
      offer:
        'You finally did it, huh? Are you really that good? Say, let’s make a wager. The curse doesn’t let the children actually die until… Well, we don’t know until when. There is a shadow where the youngest one was… of the alive ones, anyways. If you can go beat the shadow, I will give you {n} times the amount you have now. If you lose… I keep all the gold you have right now. Sounds good?',
      /** He pays the first bet the hero wins. */
      paid: 'You actually did it, huh? As promised. Here you go. There’s plenty more where that came from, and the shadows don’t disappear either. So, if you want, you can go on another shadow hunting spree. How about you and I make another wager? {N} times for getting the shadow.',
      /** Every time after that. */
      again:
        'Yo warrior. You know the drill. Give me all your money, go fight shadows, you get {rates}, all or nothing. You up for it?',
      /** Added to each of these offers, as long as the hero has not been in the next stage. */
      dare: 'Or, if you feel lucky: clear {stage} on your very first try, and you get your gold back and a gem.',
      /** He pays for a stage. */
      paidGem:
        'On your very first try? Huh. Fine, a deal is a deal. Here is your gold, and here is your gem. The shadows are still out there, if you want to go again.',
      /** While a bet is on, on a shadow or on a stage. */
      waiting: 'Your gold is with me now. Come back without beating a shadow, and it stays with me.',
      waitingForStage:
        'Your gold is with me now. You get one try at {stage}. Die, leave or start over there, and it stays with me.',
      /** Written under his offers. */
      rule: 'Come back empty-handed, and the bet is lost.',
      sons: { ghat: 'the youngest', grove: 'the middle one', thicket: 'the eldest' },
      stages: { grove: 'the Pale Grove', thicket: 'the Black Thicket' },
      owes: (coins: number) => `The gambler owes you ${coins} coins.`,
      owesGem: 'The gambler owes you a gem.',
      keeps: (coins: number) => `Your bet is lost. The gambler keeps your ${coins} coins.`,
    },
    /** He is there once the first son is beaten. */
    gemKeeper: {
      name: 'The Gem Keeper',
      talk: 'Leave your gems with me, I’ll hold on to them. It’s the least I can do, since I’m not good at anything else.',
    },
  },

  /**
   * `opens` is what a boss says when his fight begins. Each one counts something else: the
   * Youngest every death of the hero, the Middle Son the deaths to the Youngest, the Eldest the
   * deaths to both his brothers, and Haradhon the deaths to all his sons, because the hero could
   * have spared them each time and came back. (Who counts what: systems/BossLines.ts.)
   *
   * He uses the last group whose `from` that number has reached. Each time the hero comes back to
   * him he says the next line of the group, and after the last one he starts over. In a line {n}
   * becomes "three" and {times} "once", "twice" or "three times"; {N} and {Times} do the same
   * with a capital letter. Keep a line under 100 characters, or it is gone before it is read.
   */
  bosses: {
    son1: {
      opens: [
        { from: 0, lines: ['Father… the water is so cold. STAY BACK. The river keeps what it takes.'] },
        {
          from: 1,
          lines: ['You died once already, little hero? The river has not even started with you.'],
        },
        {
          from: 2,
          lines: [
            '{Times} the grave spat you out. Do you taste that bad?',
            'You died {times} to get here. I would have stayed in bed.',
          ],
        },
        {
          from: 4,
          lines: [
            'I died once, and they call me cursed. You died {times}. What do they call you?',
            '{Times}, hero. I am the youngest, and even I would have stopped by now.',
          ],
        },
        {
          from: 8,
          lines: ['{N} deaths! The river is full of you. Where do I even put the next one?'],
        },
      ],
      freed: 'The demon leaves the youngest son. He breathes again.',
    },
    son2: {
      opens: [
        {
          from: 0,
          lines: [
            'Brother? No… The grove is hollow, and so am I.',
            'The little one never touched you? He was always too gentle. I am not.',
          ],
        },
        {
          from: 1,
          lines: [
            'My little brother cannot even swim, and he still killed you once.',
            'Once to the little one, and now to me. Our eldest is waiting for his turn.',
          ],
        },
        {
          from: 2,
          lines: [
            '{Times} you fell to the little one. He used to cry over a scratched knee.',
            'The little one killed you {times}. Shall I close my eyes, to make it fair?',
          ],
        },
        {
          from: 4,
          lines: [
            '{Times} you lost to a child. I am almost ashamed to draw my sword.',
            'My little brother killed you {times}, and he is the weak one. Do you need a map home?',
          ],
        },
      ],
      freed: 'The middle son wakes beneath the pale trees.',
    },
    son3: {
      opens: [
        {
          from: 0,
          lines: [
            'I was the eldest. The thorns grew where my heart was.',
            'My brothers could not kill you. I had to do it myself. As always.',
          ],
        },
        {
          from: 1,
          lines: ['One of my brothers killed you once. He will never stop talking about it.'],
        },
        {
          from: 2,
          lines: [
            'My little brothers killed you {times}. I had to tie their boots for them.',
            '{Times} you fell to my brothers. And they were the easy ones.',
          ],
        },
        {
          from: 5,
          lines: [
            '{Times} you died to my brothers. I taught them all they know. Not all I know.',
            '{Times}! My brothers must be tired of killing you. Let me take over.',
          ],
        },
      ],
      freed: 'The thorns wither. The eldest son is free.',
    },
    haradhon: {
      opens: [
        { from: 0, lines: ['Ten sons. Ten graves. You cannot break what I have become.'] },
        {
          from: 1,
          lines: ['Once, you could have stayed home and spared my son. Why did you come back?'],
        },
        {
          from: 2,
          lines: [
            '{Times} you could have spared my children. {Times} you chose to come back.',
            'I counted the times you could have turned around. {N}. You never did.',
          ],
        },
        {
          from: 5,
          lines: [
            '{Times} they laid you to rest, {times} you rose to hurt them. Which of us is cursed?',
            '{Times} you could have left my sons in peace. Would I have done it, in your place?',
          ],
        },
      ],
      /** He calls the shadow of a son. */
      calls: {
        son1: 'Little one… forgive me.',
        son2: 'My second. The grove has no peace for you either.',
        son3: 'Eldest. Stand between us once more.',
      },
      bats: 'Rise, my lost sons!',
      /** The first time he puts out the light. */
      dark: 'You should not have to see this.',
      freed: 'The curse shatters. Haradhon weeps, and the village wakes.',
    },
  },

  /** The shadow a son leaves in his cleared level. */
  shadow: {
    name: (boss: string) => `Shadow of the ${boss.split(',')[0]}`, // without his epithet
    wakes: 'What the curse left behind opens its eyes.',
    beaten: 'The shadow fades, and leaves a gem.',
  },

  death: 'The curse drags you home. Only a tithe of gold survives.',
  /** Hint when entering a level that is already cleared. */
  revisit: 'The curse left a shadow behind. Beat it for a gem, or take the portal home at the far end.',
  ending: ['The curse is broken.', 'Haradhon and his three sons walk home together.'],
} as const;
