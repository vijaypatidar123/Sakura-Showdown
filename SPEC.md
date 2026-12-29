# Sakura Showdown

Sakura Showdown is a single-player, 3D anime fighting game for short YouTube Playables sessions and standalone offline play. The player controls one fighter. The computer controls the opponent in every mode. Use the original [fighter guide](docs/Sakura-Showdown-Fighter-Guide.pdf) and the six approved profiles in roster order.

## Modes

- **VS Computer** lets the player choose a fighter, a CPU rival, difficulty and arena lighting. Allow mirror matches, rematches and new selections.
- **Arcade Run** pits one fighter against each of the other five in a shuffled order. Preview the rivals and their techniques before starting. Keep the chosen difficulty and alternate Sunset and Moonrise between fights. Win all five in succession to earn that fighter’s permanent trophy. A draw or loss ends the run.
- **Practice** uses a scripted computer partner in ten guided steps. Teach movement, quick and heavy strikes, kicking, blocking, throwing, dodging, stars, skills and supers. Allow retries. Practice is untimed and never awards wins or submits a score.

## Combat and progression

Each fighter starts a duel with 1,000 HP. Win by knockout or by leading on health at the 60-second limit. Equal health at timeout is a draw. Show the outcome, remaining health on a win, hits, best combo, blocks and perfect defenses. Save total wins, best streak and trophies. The best streak is the Playables score. A loss, draw or abandoned scored fight breaks the streak.

Allow free movement around the circular arena with automatic opponent lock-on. Give every fighter a distinct weapon, melee attacks, passive ability, ninja star with an eight-second cooldown and skill costing 50 of up to 100 Resonance. Each fighter can attempt one super after 20 seconds. Mark its danger zone for 0.70 seconds. A hit bypasses guard and takes 300 HP, exactly 30% of maximum health. A miss spends the attempt.

Easy, Normal and Hard opponents use the same movement, damage, resource and cooldown rules as the player. Make each opponent’s tactics recognizable from their weapon and abilities. Allow the player time to react to throws and heavy strikes. Difficulty changes reaction time, defense frequency and recovery between decisions. The CPU can learn from repeated visible attacks.

## Controls and presentation

Use one movement stick and four action buttons. Tap Attack for a quick strike, hold for a heavy or move toward a nearby rival and tap to throw. Kick creates space. Star attacks at range. Tap Power for a skill or hold it when gold for a super. Release the controls to block, release movement just before a strike for a perfect block, or double-tap the stick to dodge. Support keyboard shortcuts and simultaneous movement and action touches.

Keep faces, weapons, contact and danger zones visible on desktop and mobile. Respect safe areas, orientation changes and live resizing. Match the six silhouettes, adult proportions, relative heights and signature gear. Animate articulated 3D fighters with visible weight transfer, distinct guard reactions and smooth camera movement. Show a throw’s catch and release, with separate feedback for a dodge and an out-of-range attempt.

Provide move lists, instructions, pause, combat tips, reduced motion, music and effects controls. Offer extra-large controls on touch devices.

## Implementation and verification

Use Node 24 ES modules and locally bundled Three.js. Keep simulation times in seconds and positions in world units. See [the shared interface](CONTRACT.md) for combat and rendering details. Build the self-contained HTML and the portal ZIP with `npm run build`. Keep test hooks out of both releases.

Run the rule checks and browser playthroughs. Exercise all six fighters, each difficulty, Arcade Run progression, practice, touch and keyboard input, pause, saves and host lifecycle. Check Chromium and WebKit from compact portrait to wide landscape. Inspect consecutive frames for readable action and update the gameplay recording.

Keep Sakura Academy and other projects intact. Do not publish, add trackers or fetch external game assets at runtime. Confirm before changing hosted services.
