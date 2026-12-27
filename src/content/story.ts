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
      waiting:
        'Your gold is with me now. Come back without beating a shadow, and it stays with me.',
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

    /**
     * The others only tell. `says` is what one of them says by himself when the hero comes near, and
     * `tells` is what F brings out, page by page. Both are shown over his head: keep `says` under 80
     * characters and a page under 120. With `ghat`, `grove`, `thicket` and `keep` there is a text for
     * each stage that lies ahead: `ghat` until the first son is beaten, and so on.
     *
     * These five are always there. The guide, by the clothesline: how to move.
     */
    guide: {
      name: 'Lata the Washerwoman',
      says: {
        ghat: 'New here? Let me show you how to get around.',
        grove: 'Bhola is back! I could hear him running from here.',
        thicket: 'Kamini is back at her forge. I have missed the noise.',
        keep: 'Dadu is home. Only one mirror left, then.',
      },
      tells: [
        '← and → to walk. W, ↑ or Z to jump. Hold it, and you jump higher.',
        'Thin planks let you through from below. A paddle takes you along if you stand still on it.',
        'Water, spikes and thorns cost you a heart, and you are back on safe ground.',
        'Bhola teaches the dash: ↓, SHIFT or K. It takes you over a gap, but not through an enemy.',
      ],
    },
    /** By the chopping block: how to fight. */
    fencer: {
      name: 'Rupa the Guard',
      says: {
        ghat: 'Is that how you hold a sword? Come here, I’ll show you.',
        grove: 'You beat one of them? Not bad. Your elbow is still too low.',
        thicket: 'Two of them! Soon I will be asking you for lessons.',
        keep: 'When you stand before Haradhon, remember to breathe.',
      },
      tells: [
        'SPACE is a quick cut. Then A, S and D, one after the other: each one hits harder.',
        'Don’t hammer the keys. A comes soon after SPACE, S a little later, and D takes the most patience.',
        'Red on the ground is where a boss will strike. Step out of it, or hit him first.',
        'SPACE and A while it is red break his swing. S then holds him still, and D throws him back.',
        'A leap or a charge can’t be broken. Step aside, or jump over it.',
      ],
    },
    /** By the fire: who the next boss was, and how he fights. */
    storyteller: {
      name: 'Nokul the Storyteller',
      says: {
        ghat: 'I knew all ten of them. Sit down, the river can wait.',
        grove: 'So the youngest has gone quiet. The middle one is next.',
        thicket: 'The eldest was always the last to fall asleep. He still is.',
        keep: 'Three sons. Now only their father is left.',
      },
      tells: {
        ghat: [
          'Of the three who still walk, he is the youngest. He made fun of everyone, and we loved him for it.',
          'Keep away from him, and he leaps at you. When the red shows, don’t stand in it.',
          'After every attack he has to stand and breathe. That moment is yours.',
          'Once he is badly hurt, his cut sends a ghost along the ground. Jump over it.',
        ],
        grove: [
          'The middle one was always wandering. We never knew in which wood he slept.',
          'Up close he swings twice. From further away he charges, faster than any man should.',
          'Jump over him. If he runs into a wall, he stands there dazed, and he is yours.',
          'Once he is badly hurt, he charges twice. Don’t run after him too soon.',
        ],
        thicket: [
          'The eldest looked after all his brothers. He never once raised his voice.',
          'Now he floats, too high for most of your blows. Let him dive, and step aside.',
          'After a dive he has to stand. Hit him then, and get away before he swings his staff.',
          'Once he is badly hurt, he slams the staff, and a ghost runs to each side. Jump.',
        ],
        keep: [
          'Haradhon was a good man. Remember that when you see what wears his crown.',
          'Three blows in a row, the leap of his youngest, the charge of his middle one: he has it all.',
          'Three times he rises out of reach and calls the shadow of a son. Beat it, and he comes down.',
          'When the light goes out, wait for the mark over his head, and get away from it at once.',
          'At the very end he strikes from the dark three times in a row. Don’t be greedy.',
        ],
      },
    },
    /** Beside the newest open portal: what waits behind it, and why the sons are where they are. */
    watcher: {
      name: 'Tara the Watcher',
      says: {
        ghat: 'Wait! Nobody goes down to the river without hearing me out.',
        grove: 'The grove looks peaceful. It isn’t.',
        thicket: 'There is fog over the forest. It isn’t the weather.',
        keep: 'Behind this mirror it only gets colder.',
      },
      tells: {
        ghat: [
          'The paths down there are broken. Ride the paddles, and stay out of the water: it burns.',
          'The rats charge as soon as they see you. Be quicker, or be higher.',
          'Three of the brothers died close to home: one by the river, one in the grove, one in the forest.',
          'The three who are left went to those very places. They try to take the dead ones’ souls into themselves.',
          'I think it is how they mourn. I doubt that they know it.',
        ],
        grove: [
          'Springs throw you up into the branches. Hold jump, and they throw you higher.',
          'The bats swoop at you, and then hang still for a moment. Hit them then.',
          'The youngest of all ten died in that grove. The middle one won’t leave the spot.',
          'He wants the boy’s soul inside his own. You may call it hunger. I call it grief.',
        ],
        thicket: [
          'You will see a few steps ahead, and no more. Not every road leads on, but a wrong one only costs time.',
          'Where the road forks, look for coins: there are more of them on the right one.',
          'And not every slime in there is a slime.',
          'The third youngest died in that forest. The eldest won’t let go of what is left of him.',
          'He looked after them when they were small. Some part of him thinks he still does.',
        ],
        keep: [
          'Slimes in hordes, on every step. Then a long drop, and then silence. Don’t trust the silence.',
          'Each of his sons held on to one brother. Haradhon holds on to all of them.',
          'If that is how he mourns, his mind has long forgotten what for.',
        ],
      },
    },
    /** By the rocks where the hero wakes after a death: he counts them. */
    gravedigger: {
      name: 'Gopal the Gravedigger',
      /** By how often the hero has died, like what the bosses say (`opens`, below). */
      says: [
        { from: 0, lines: ['No grave for you yet? Then my spade can rest.'] },
        { from: 1, lines: ['That’s one. And I had just finished digging.'] },
        {
          from: 2,
          lines: ['{N} graves, and you never stay in any of them.', 'Back again? That makes {n}.'],
        },
        {
          from: 5,
          lines: [
            '{N}. I have stopped filling them in.',
            '{N} now. I could dig yours in my sleep.',
          ],
        },
        {
          from: 10,
          lines: ['{N}! Do you do it on purpose?', '{N}. You keep me in work, I’ll give you that.'],
        },
      ],
      /** First he counts. {tally} becomes "twice to the youngest and once to Haradhon". */
      noDeaths: 'I count the dead who come back. So far I have nothing to count.',
      count: 'Let me see my notes. You fell {tally}.',
      killers: {
        son1: 'the youngest',
        son2: 'the middle one',
        son3: 'the eldest',
        haradhon: 'Haradhon',
        others: 'everything else out there',
      },
      tells: [
        'When you fall, the curse drags you back to these rocks. It keeps your gems, and nine of ten coins.',
        'What you have learned stays yours, and so does every portal you have opened.',
      ],
      /** And this once the gem keeper is there. */
      keeper: 'Leave your gems with their keeper, before the shops. Death can’t reach them there.',
    },

    /** The others come and go, up to three at a time. Who comes when: systems/Villagers.ts. */
    elder: {
      name: 'Nani the Elder',
      says: 'You want to know what happened to Haradhon? It began long before him.',
      tells: [
        'This family has been cursed for generations. Haradhon only carries what his fathers carried.',
        'He and all ten of his sons were born to ill fate, and it doesn’t end at the grave.',
        'They find no rest in death: what they were stays here as a shadow. Knowing that drove them all mad.',
        'Only when all ten are dead, and then Haradhon himself, will they truly be free.',
      ],
    },
    dancer: {
      name: 'Shefali the Dancer',
      says: 'Nobody dances here any more. I remember the last one who did.',
      tells: [
        'The fourth eldest was a man of the arts. People came from far away to see him dance.',
        'After the curse his dance called up shadows, and he set them on us. He was the strongest of the brothers.',
        'That is why it is so empty here, even though nobody has seen him since Haradhon came back, years ago.',
        'What became of him? Nobody knows. But I ask myself where Haradhon got all that strength.',
      ],
    },
    woodcutter: {
      name: 'Kanu the Woodcutter',
      says: 'Careful what you buy here. I know of an axe that killed its owner.',
      tells: [
        'The second youngest bought it, right at this forge. He wanted more power than anyone ever had.',
        'He took it to the river to cut wood. But the curse had got into the axe, and it turned on him.',
        'His shadow became a mask. You have seen it: the one by the river wore it.',
      ],
    },
    bookkeeper: {
      name: 'Mukta the Bookkeeper',
      says: 'Too expensive? There is a reason for that.',
      tells: [
        'What these shops do for you, they can’t do for everyone. On most of us their magic is wasted.',
        'It worked on Haradhon’s children. They always wanted more, and you know how they ended.',
        'Since then the shopkeepers help you so far and no further. And they ask a lot more for it.',
      ],
    },
    stableboy: {
      name: 'Rakhal the Stableboy',
      says: 'You are fast. I knew someone who was faster.',
      tells: [
        'The youngest of the ten. He wanted to be faster than any human can be.',
        'So he raced against the horses, out in the grove. He was really fast. Then they trampled him.',
        'The middle one took in his shadow, and tried to run like him. You have seen him charge.',
      ],
    },
    cook: {
      name: 'Phuli the Cook',
      says: 'Eat slowly, please. We had one here who didn’t.',
      tells: [
        'The third youngest was never full. He ate at Dadu’s stall by the forest, from morning till night.',
        'One day he ate so much that his stomach burst. Not even Dadu could mend that.',
        'The eldest took control of his shadow, and turned all that strength into magic.',
      ],
    },
    idler: {
      name: 'Poltu the Idler',
      says: 'Does any of this make sense to you?',
      tells: [
        'Slimes carry coins. What for? There isn’t a single shop out there.',
        'Someone sits in a cage, and it opens when you hit someone else. Who builds a cage like that?',
        'And I stand here all day, and say the same few sentences to whoever presses F.',
        'It’s dumb, all of it. Whoever made this world should have slept more.',
      ],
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
        {
          from: 0,
          lines: ['Father… the water is so cold. STAY BACK. The river keeps what it takes.'],
        },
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
  revisit:
    'The curse left a shadow behind. Beat it for a gem, or take the portal home at the far end.',
  ending: [
    'The curse is broken.',
    'Haradhon follows his ten sons into death, and at last they all rest in peace.',
  ],
} as const;
