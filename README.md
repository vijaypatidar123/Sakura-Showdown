# Sakura Showdown

[**Play online**](https://vijaypatidar123.github.io/Sakura-Showdown/) · [Fighter guide](docs/Sakura-Showdown-Fighter-Guide.pdf) · [Play offline](release/Sakura-Showdown.html) · [Watch three CPU duels](release/Gameplay.mp4) · [YouTube Playables ZIP](release/Sakura-Showdown-Playables.zip) · [QA results](docs/Review.md)

Pick one of six fighters and take on a computer rival in the 3D Sakura Shrine arena. Play a 60-second duel, face five opponents in Arcade Run, or learn the controls in Practice. Each browser saves its own progress.

![Sakura Showdown main menu](docs/review/home.jpg)

Open the HTML in a browser with WebGL 2 and hardware acceleration. All artwork, software and sound travel with the file. For a first fight, start with **Practice**. Choose any fighter, select **Start lesson**, and follow the gold outline. The ten steps cover movement, quick and heavy attacks, kicks, automatic defense, throws, dodging, ninja stars, skills and supers. Your partner attacks and blocks on cue. This untimed lesson enables each move in turn and lets you retry a missed super. It never posts a score.

For a quick reference, **How to play** has three sections. **Basics** covers movement and defense, **Powers** explains energy and cooldowns, and **Keys** shows your keyboard controls. Choose **Moves** on the selection screen to see your fighter’s techniques. The pause button below the timer opens both fighters’ lists during a duel.

![Kaien lands Roof Splitter on Sumi](docs/review/heavy.jpg)

**Reading a fight.** Watch the weapon or leading foot. A colored trail follows the swing. A burst and a brief pause mark contact, and the red part of the health bar shows the damage just taken. The blue shield next to a name shows that guard is ready. A shield at the fighter’s arms shows a block, and a gold flash marks a perfect block. Push toward a nearby guarding rival and tap **Attack** to throw them. For a quieter view, enable reduced motion in settings.

[See a combo](docs/review/combo.jpg) · [See a kick connect](docs/review/kick.jpg) · [See a throw](docs/review/training.jpg)

## Pick a mode

**VS Computer** lets you choose a fighter and CPU rival for a single 60-second fight. Select Easy, Normal or Hard. Use the sun or moon button on the rival screen to switch between Sunset and Moonrise. Red marks your fighter and cyan marks the CPU, even if you choose the same character.

**Arcade Run** puts you up against the other five fighters in a shuffled order. Tap a rival to study their moves before starting. Each fight restores both health bars and alternates the lighting. Win all five in a row to earn a trophy on your fighter’s card. A draw or defeat ends the run. **New run** starts again with a fresh lineup.

**Practice** lets you learn at your own pace against a computer-controlled training partner. Your results in practice don't affect your streak.

[Preview a run](docs/review/route.jpg) · [Fight at Moonrise](docs/review/duel.jpg) · [Read a fight recap](docs/review/recap.jpg)

## Beat the computer

- **Read the ring.** A gold pulse at the rival’s feet signals a heavy attack. Release the controls to block or interrupt the windup. A red pulse signals a throw. Dodge or back away. Turn on **Settings → Combat tips** for text reminders.
- **Mix up your timing.** Repeating a strike at the same rhythm gives the CPU a chance to anticipate it. Pause, change your attack or step in and throw through guard.
- **Play to your reach.** Watch for Sumi circling you, Daigo closing the gap and Nagi holding you at spear range. Higher difficulties shorten reaction times and give you less time between attacks. Damage follows the same rules at every difficulty.
- **Review your fight.** The result shows landed hits, longest combo, ordinary blocks and perfect defenses. Winning a duel adds to your streak. Losing, drawing, abandoning a scored fight or reopening the game resets it. The best streak, total wins, trophies, difficulty, lighting and preferences persist when storage is available.

## Touch controls

Drag the stick to move in 3D. Your fighter always faces your rival. There are four action buttons. Start with **Attack** and **Kick**.

| Control | What to do |
| --- | --- |
| Attack | Tap for a quick strike. Hold for 0.22 seconds for a heavy strike. |
| Throw | Stay close and push the stick toward the rival. When Attack turns green and reads **Throw**, tap it. |
| Kick | Tap to push a close rival back. |
| Star | Tap for your fighter’s ranged attack. The ring refills in 8 seconds. |
| Power | Tap with 50 energy for your skill. When the button turns gold after 20 seconds, hold for 0.36 seconds for your super. A quick tap still uses the skill. |
| Guard | Release the controls while free to act. A regular block lets a little damage through. Let go of the stick just before a hit for a perfect block and 25 energy. |
| Dodge | Double-tap the center of the stick to retreat or double-tap an edge to dash in that direction. The blue ring shows recovery. |

For more room to tap, open **Settings → Extra large controls** from home or the pause menu. The game remembers this choice when saves are available. Turn the device sideways for more space between the controls. Very small windows limit how large the buttons can get.

[Portrait](docs/review/portrait.jpg) · [Landscape](docs/review/landscape.jpg) · [Extra large](docs/review/extra-large.jpg) · [Move and attack](docs/review/movement.jpg)

## Keyboard controls

| Action | Keys |
| --- | --- |
| Move around the locked-on rival | W A S D |
| Light / Heavy / Kick | F / G / R |
| Dodge / Guard / Grab | Q / Space / C |
| Ninja star / Skill / Super | E / T / V |
| Pause | Esc |

**To grab with a keyboard**, move toward a nearby rival and press **F** or use **C** at close range. Your fighter will step in, hold the opponent for a moment, then throw for 44 HP. A guarding opponent can be thrown. A dodge can escape the catch. If you miss, a message explains when to move closer or let the opponent finish recovering. You cannot chain throws during the brief protection after landing.

Neutral guard works on the keyboard, too. Hold the guard key for a manual block while moving slowly. Press dodge with a direction to dash, or without one to retreat. A 60-second duel ends by knockout or remaining health. At equal health, time runs out in a draw.

- **Star** recharges every 8 seconds. Each fighter has a different trajectory or effect.
- **Skill** spends 50 Resonance. Land melee hits or time a defense well to fill the blue bar. It holds two charges.
- **Super** becomes available once after 20 seconds. A clean hit takes 300 of 1,000 HP. Watch for the chime and glowing floor. You have 0.7 seconds to get clear. A miss spends the charge. Throws and supers bypass guard.

| Fighter | How to use their skill | How to escape their super |
| --- | --- | --- |
| Kaien | Dash through an opponent and let the flame trail erupt. | Step off the bright line. |
| Sumi | Send the folded fox past a rival. Tap again to swap before it disappears. | Move into the gaps between the crossing trails. |
| Daigo | Grab a guarding rival and throw them behind you. | Leave the circle around his fists. |
| Nagi | Skate into range or tap again to stop early. | Stay in the clear center or outside the ice ring. |
| Raito | Tap to hook an opponent. Hold to reel toward your star before the super charges or after spending it. The keyboard skill key can always reel. | Cross the nearest side of the triangle. |
| Ayame | Open your fans just before a melee strike to counter it. | Dodge outside the wind cone. |

## Hosting

The [online game](https://vijaypatidar123.github.io/Sakura-Showdown/) runs as a self-contained page on GitHub Pages. The `main` branch holds the project. The `gh-pages` branch contains `index.html` from the standalone build and an empty `.nojekyll` file. Download the HTML from the release folder to play offline.

## YouTube build

Upload the ZIP as built. It contains the root index and loads the YouTube SDK first. The host owns pause, resume, audio permission and cloud data. The score is the best consecutive CPU win count. No external game server or custom analytics are used. The offline build keeps its saves separate. A public SDK test pass still requires portal preview testing and certification before publication.

## Development

From this directory, use Node 24, npm, zip and unzip. Playwright's browsers are needed only for tests.

```sh
npm ci
npx playwright install chromium webkit
npm run build
npm test
npm run test:webkit
npm run test:touch
npm run test:youtube
```

The YouTube test opens the public SDK suite using a locally intercepted game URL in a temporary Playwright profile. It requires an internet connection and a successful CPU win to check score submission. It does not upload the archive. Use `node test/lineup.mjs` to render the six actual idle models side by side. Use `node test/frames.mjs webkit` to sample frame times. The optional 60 fps gameplay clip can be rebuilt with WebKit and FFmpeg by running `node test/capture.mjs 0`, then repeating with 1 and 2, followed by `sh test/encode.sh`.

[solo.js](src/solo.js) handles Arcade draws, fight statistics and trophy progression. Combat and AI live in [combat.js](src/combat.js). [fighters.js](src/fighters.js) constructs the meshes and poses the joints. [action.js](src/action.js) draws the trails and impact effects. [view.js](src/view.js) controls the camera, [arena.js](src/arena.js) builds the shrine and [supers.js](src/supers.js) draws the warning zones and releases. [main.js](src/main.js) manages screens and simulation timing. The engine, fonts and licenses are bundled at build time. See [art notes](docs/Art.md) for the original title illustration and roster credits.
