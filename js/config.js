(function () {
  'use strict';
  const G = (window.G = window.G || {});

  G.CONFIG = {
    arenaRadius: 14,

    blockSpeed: 2.4,
    turnSpeed: 13,

    dash: { duration: 0.16, speed: 19, cooldown: 0.85, invuln: 0.21 },
    parry: { window: 0.2, recover: 0.26, cooldown: 0.55, stun: 1.05 },

    stamina: {
      max: 100,
      drain: 15,
      hitCost: 23,
      regen: 25,
      delay: 0.65,
      guardBreakStun: 1.3
    },

    meter: {
      max: 100,
      gainDealt: 1.12,
      gainTaken: 0.8,
      parryGain: 14,
      aiScale: 0.55
    },

    blockMultiplier: 0.4,
    counterMultiplier: 1.6,
    counterWindow: 1.6
  };

  const baseLights = [
    {
      n: 1, name: 'Jab', pose: 'punch', windup: 0.12, active: 0.08, recovery: 0.17,
      damage: 6, range: 2.45, arc: 1.05, knockback: 1.6, lift: 0,
      hitstun: 0.22, hitstop: 0.045, shake: 0.05
    },
    {
      n: 2, name: 'Cross', pose: 'punch', windup: 0.13, active: 0.08, recovery: 0.19,
      damage: 7, range: 2.5, arc: 1.0, knockback: 2.0, lift: 0,
      hitstun: 0.24, hitstop: 0.05, shake: 0.07
    },
    {
      n: 3, name: 'Hook', pose: 'kick', windup: 0.17, active: 0.11, recovery: 0.33,
      damage: 11, range: 2.75, arc: 0.95, knockback: 3.6, lift: 0,
      hitstun: 0.34, hitstop: 0.085, shake: 0.2
    }
  ];

  function makeLights(fighter) {
    const t = fighter.lightTiming || {};
    return baseLights.map((b) => {
      const id = fighter.id + '_light' + b.n;
      return {
        id,
        name: b.name,
        kind: 'light',
        pose: b.pose,
        windup: b.windup * (t.windup || 1),
        active: b.active,
        recovery: b.recovery * (t.recovery || 1),
        damage: Math.max(3, Math.round(b.damage * fighter.power * (t.damage || 1))),
        range: b.range * fighter.reach,
        arc: b.arc,
        knockback: b.knockback,
        lift: 0,
        hitstun: b.hitstun,
        hitstop: b.hitstop,
        shake: b.shake,
        fxColor: fighter.colors.accent
      };
    });
  }

  function makeAIMoves(fighter) {
    return {
      light: {
        id: fighter.id + '_ai_light',
        name: 'Quick Swing',
        kind: 'dummy',
        pose: 'punch',
        windup: 0.44,
        active: 0.1,
        recovery: 0.56,
        damage: Math.round(8 * fighter.power),
        range: 2.5 * fighter.reach,
        arc: 0.8,
        knockback: 2.2,
        lift: 0,
        hitstun: 0.3,
        hitstop: 0.05,
        shake: 0.1,
        fxColor: fighter.colors.accent
      },
      heavy: {
        id: fighter.id + '_ai_heavy',
        name: 'Heavy Swing',
        kind: 'dummy',
        pose: 'heavy',
        windup: 0.64,
        active: 0.12,
        recovery: 0.64,
        damage: Math.round(14 * fighter.power),
        range: 2.75 * fighter.reach,
        arc: 0.75,
        knockback: 4.6,
        lift: 1.1,
        hitstun: 0.45,
        hitstop: 0.1,
        shake: 0.3,
        fxColor: fighter.colors.accent
      }
    };
  }

  const raw = [
    {
      id: 'juno',
      name: 'Juno Pike',
      archetype: 'FLASH BRAWLER',
      desc: 'Fast hands, faster feet. Rushes in with four-hit flurries and blinks behind you.',
      colors: {
        shirt: 0xffd23f, pants: 0x2f6bff, skin: 0xe8b98a, shoes: 0xffffff,
        accent: 0xff4f6d, hair: 0x2a1a12
      },
      accessory: 'headband',
      face: 'grin',
      scale: 1.0,
      hp: 110,
      speed: 6.7,
      power: 0.85,
      reach: 0.92,
      lightTiming: { windup: 0.82, recovery: 0.84 },
      bars: { speed: 5, health: 2, power: 3, reach: 2 },
      specialShort: { q: 'FLURRY', e: 'SPIN', r: 'BLINK' },
      specialNames: { q: 'Flurry Rush', e: 'Rising Spin', r: 'Blink Strike' },
      ultName: 'Hundred Fists',
      special: {
        q: {
          id: 'juno_flurry', name: 'Flurry Rush', kind: 'special', pose: 'flurry',
          windup: 0.14, active: 0.46, recovery: 0.26,
          damage: 4, range: 2.45, arc: 0.95, knockback: 0.7, lift: 0,
          hitstun: 0.16, hitstop: 0.02, shake: 0.04, cooldown: 6, lunge: 10,
          multi: 4, interval: 0.1, fxColor: 0xffd23f
        },
        e: {
          id: 'juno_spin', name: 'Rising Spin', kind: 'special', pose: 'launcher',
          windup: 0.18, active: 0.24, recovery: 0.34,
          damage: 8, range: 2.4, arc: 1.2, knockback: 1.2, lift: 7.6,
          hitstun: 0.35, hitstop: 0.06, shake: 0.2, cooldown: 7,
          multi: 2, interval: 0.12, fxColor: 0xffd23f
        },
        r: {
          id: 'juno_blink', name: 'Blink Strike', kind: 'special', pose: 'blink',
          windup: 0.22, active: 0.1, recovery: 0.3,
          damage: 16, range: 2.6, arc: 1.1, knockback: 4, lift: 0,
          hitstun: 0.35, hitstop: 0.1, shake: 0.2, cooldown: 8.5,
          teleport: true, fxColor: 0xff4f6d
        }
      },
      ult: {
        id: 'juno_ult', name: 'Hundred Fists', kind: 'ultimate', pose: 'flurry',
        windup: 0.5, active: 0.92, recovery: 0.45,
        damage: 5, range: 3.2, arc: 1.6, knockback: 0.4, lift: 0,
        hitstun: 0.18, hitstop: 0.02, shake: 0.06,
        multi: 8, interval: 0.11, fxStyle: 'flurry', fxColor: 0xffd84d
      }
    },
    {
      id: 'milo',
      name: 'Milo Krall',
      archetype: 'HEAVY HITTER',
      desc: 'Slow steps, huge swings. Ground slams and freight charges shake the whole arena.',
      colors: {
        shirt: 0x3ecf72, pants: 0x6b4a33, skin: 0xd9a877, shoes: 0x2e2a2f,
        accent: 0xffb02e, hair: 0x3b2416
      },
      accessory: 'hardhat',
      face: 'stern',
      scale: 1.12,
      hp: 165,
      speed: 4.4,
      power: 1.35,
      reach: 1.12,
      lightTiming: { windup: 1.35, recovery: 1.25, damage: 1.08 },
      bars: { speed: 2, health: 5, power: 5, reach: 4 },
      specialShort: { q: 'QUAKE', e: 'CHARGE', r: 'BOULDER' },
      specialNames: { q: 'Quake Punch', e: 'Freight Charge', r: 'Boulder Toss' },
      ultName: 'Titan Slam',
      special: {
        q: {
          id: 'milo_quake', name: 'Quake Punch', kind: 'special', pose: 'slam',
          windup: 0.42, active: 0.14, recovery: 0.38,
          damage: 18, range: 4.4, arc: 3.2, knockback: 6.5, lift: 0.6,
          hitstun: 0.4, hitstop: 0.12, shake: 0.45, cooldown: 7,
          aoe: true, fxColor: 0x9fe06a
        },
        e: {
          id: 'milo_charge', name: 'Freight Charge', kind: 'special', pose: 'lunge',
          windup: 0.32, active: 0.18, recovery: 0.4,
          damage: 21, range: 2.8, arc: 0.8, knockback: 9, lift: 0,
          hitstun: 0.45, hitstop: 0.12, shake: 0.4, cooldown: 8,
          lunge: 22, fxColor: 0x3ecf72
        },
        r: {
          id: 'milo_rock', name: 'Boulder Toss', kind: 'special', pose: 'cast',
          windup: 0.38, active: 0.05, recovery: 0.3,
          damage: 15, range: 0, arc: 0, knockback: 5, lift: 0,
          hitstun: 0.4, hitstop: 0.1, shake: 0.3, cooldown: 8,
          projectile: {
            style: 'rock', speed: 13, life: 1.6, damage: 15,
            knockback: 5.5, radius: 1.1, color: 0xb9855b
          },
          fxColor: 0xb9855b
        }
      },
      ult: {
        id: 'milo_ult', name: 'Titan Slam', kind: 'ultimate', pose: 'slam',
        windup: 0.62, active: 0.22, recovery: 0.55,
        damage: 44, range: 6.2, arc: 3.2, knockback: 11, lift: 4,
        hitstun: 0.9, hitstop: 0.22, shake: 0.9,
        aoe: true, fxStyle: 'quake', fxColor: 0xffb02e
      }
    },
    {
      id: 'nia',
      name: 'Nia Vex',
      archetype: 'BLADE THROWER',
      desc: 'Keeps her distance, fans out throwing blades, and cuts her way back out.',
      colors: {
        shirt: 0x2ee6c8, pants: 0x6b4bd8, skin: 0xefc9a8, shoes: 0xf6f7ff,
        accent: 0xff6fd8, hair: 0x1f2b3a
      },
      accessory: 'hood',
      face: 'smirk',
      scale: 1.0,
      hp: 120,
      speed: 5.9,
      power: 0.95,
      reach: 1.0,
      lightTiming: { windup: 0.95, recovery: 0.95 },
      bars: { speed: 4, health: 2, power: 3, reach: 3 },
      specialShort: { q: 'FAN', e: 'BACKSTEP', r: 'CHAKRAM' },
      specialNames: { q: 'Blade Fan', e: 'Backstep Cut', r: 'Chakram' },
      ultName: 'Prism Beam',
      special: {
        q: {
          id: 'nia_fan', name: 'Blade Fan', kind: 'special', pose: 'slash',
          windup: 0.22, active: 0.05, recovery: 0.34,
          damage: 7, range: 0, arc: 0, knockback: 2, lift: 0,
          hitstun: 0.25, hitstop: 0.04, shake: 0.08, cooldown: 6,
          projectile: {
            style: 'blade', count: 3, spread: 0.2, speed: 17, life: 1.1,
            damage: 7, knockback: 2, radius: 1.0, color: 0x8ffbe8
          },
          fxColor: 0x8ffbe8
        },
        e: {
          id: 'nia_back', name: 'Backstep Cut', kind: 'special', pose: 'slash',
          windup: 0.14, active: 0.1, recovery: 0.28,
          damage: 13, range: 3.4, arc: 1.1, knockback: 3, lift: 0,
          hitstun: 0.3, hitstop: 0.07, shake: 0.12, cooldown: 6.5,
          retreat: 1.7, fxColor: 0xff6fd8
        },
        r: {
          id: 'nia_chakram', name: 'Chakram', kind: 'special', pose: 'slash',
          windup: 0.2, active: 0.05, recovery: 0.32,
          damage: 10, range: 0, arc: 0, knockback: 3, lift: 0,
          hitstun: 0.3, hitstop: 0.06, shake: 0.12, cooldown: 8.5,
          projectile: {
            style: 'chakram', speed: 15, life: 1.5, returnAfter: 0.4,
            boomerang: true, damage: 10, knockback: 3, radius: 1.0,
            color: 0xff6fd8
          },
          fxColor: 0xff6fd8
        }
      },
      ult: {
        id: 'nia_ult', name: 'Prism Beam', kind: 'ultimate', pose: 'beam',
        windup: 0.55, active: 0.15, recovery: 0.5,
        damage: 36, range: 22, arc: 0.14, knockback: 8, lift: 0,
        hitstun: 0.6, hitstop: 0.18, shake: 0.55,
        beam: true, fxStyle: 'beam', fxColor: 0x7ff7ff
      }
    },
    {
      id: 'dax',
      name: 'Dax Oru',
      archetype: 'GUARD TANK',
      desc: 'Walks through hits, punishes wild swings, and ends fights behind a blue dome.',
      colors: {
        shirt: 0x4d8dff, pants: 0x2f3a57, skin: 0xc98f65, shoes: 0x1f2738,
        accent: 0x9fe8ff, hair: 0x1b1f2c
      },
      accessory: 'crest',
      face: 'calm',
      scale: 1.07,
      hp: 175,
      speed: 4.9,
      power: 1.1,
      reach: 1.0,
      lightTiming: { windup: 1.1, recovery: 1.05 },
      bars: { speed: 3, health: 5, power: 3, reach: 3 },
      specialShort: { q: 'BASH', e: 'COUNTER', r: 'REPULSE' },
      specialNames: { q: 'Shield Bash', e: 'Counter Stance', r: 'Repulsor' },
      ultName: 'Fortress',
      special: {
        q: {
          id: 'dax_bash', name: 'Shield Bash', kind: 'special', pose: 'bash',
          windup: 0.2, active: 0.14, recovery: 0.3,
          damage: 14, range: 2.7, arc: 1.0, knockback: 8, lift: 0,
          hitstun: 0.35, hitstop: 0.1, shake: 0.25, cooldown: 5,
          lunge: 12, fxColor: 0x6fd8ff
        },
        e: {
          id: 'dax_counter', name: 'Counter Stance', kind: 'special', pose: 'guard',
          windup: 0.1, active: 0.05, recovery: 0.1,
          damage: 0, range: 0, arc: 0, knockback: 0, lift: 0,
          hitstun: 0, hitstop: 0, shake: 0, cooldown: 8,
          counter: 0.9, counterDamage: 24, fxColor: 0x9fe8ff
        },
        r: {
          id: 'dax_repulse', name: 'Repulsor', kind: 'special', pose: 'cast',
          windup: 0.3, active: 0.1, recovery: 0.32,
          damage: 12, range: 3.4, arc: 1.6, knockback: 10, lift: 0,
          hitstun: 0.35, hitstop: 0.1, shake: 0.3, cooldown: 7,
          aoe: true, fxColor: 0x4d9dff
        }
      },
      ult: {
        id: 'dax_ult', name: 'Fortress', kind: 'ultimate', pose: 'slam',
        windup: 0.5, active: 0.25, recovery: 0.55,
        damage: 32, range: 4.6, arc: 3.2, knockback: 9, lift: 2.5,
        hitstun: 0.9, hitstop: 0.2, shake: 0.8,
        aoe: true, fxStyle: 'fortress', fxColor: 0x8fd8ff
      }
    }
  ];

  G.FIGHTERS = raw.map((f) => {
    const lights = makeLights(f);
    const aiMoves = makeAIMoves(f);
    const specials = f.special;
    const attacks = {};
    lights.forEach((a) => { attacks[a.id] = a; });
    Object.keys(specials).forEach((k) => { attacks[specials[k].id] = specials[k]; });
    attacks[f.ult.id] = f.ult;
    attacks[aiMoves.light.id] = aiMoves.light;
    attacks[aiMoves.heavy.id] = aiMoves.heavy;

    return {
      ...f,
      lights,
      lightChain: lights.map((a) => a.id),
      specials: {
        q: specials.q.id,
        e: specials.e.id,
        r: specials.r.id
      },
      specialShort: f.specialShort,
      specialNames: f.specialNames,
      ult: f.ult.id,
      ultDef: f.ult,
      ultName: f.ult.name,
      aiMoves,
      attacks
    };
  });

  G.FIGHTER_BY_ID = {};
  G.FIGHTERS.forEach((f) => { G.FIGHTER_BY_ID[f.id] = f; });
})();
