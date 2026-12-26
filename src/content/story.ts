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
    water: { name: 'The Drowned Ghat', boss: 'Eldest Son, the Drowned' },
    grove: { name: 'The Pale Grove', boss: 'Middle Son, the Hollow' },
    thicket: { name: 'The Black Thicket', boss: 'Youngest Son, the Thorned' },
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
    speed: { title: 'Bhola’s Swift Stall', blurb: 'Speed, dodge and daggers.' },
    damage: { title: 'Kamini’s Forge', blurb: 'Damage, swords and spears.' },
    health: { title: 'Dadu’s Hut', blurb: 'Health, healing and the bow.' },
  },

  bosses: {
    son1: {
      intro: ['Father… the water is so cold.', 'STAY BACK. The river keeps what it takes.'],
      freed: 'The demon leaves the eldest son. He breathes again.',
    },
    son2: {
      intro: ['Brother? No…', 'The grove is hollow, and so am I.'],
      freed: 'The middle son wakes beneath the pale trees.',
    },
    son3: {
      intro: ['I was the youngest.', 'The thorns grew where my heart was.'],
      freed: 'The thorns wither. The youngest son is free.',
    },
    haradhon: {
      intro: ['Ten sons. Ten graves.', 'You cannot break what I have become.'],
      /** He calls the shadow of a son. */
      calls: {
        son1: 'Eldest. Stand between us once more.',
        son2: 'My second. The grove has no peace for you either.',
        son3: 'Little one… forgive me.',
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
