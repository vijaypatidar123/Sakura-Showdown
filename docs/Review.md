# Sakura Showdown playtest report

[Play online](https://vijaypatidar123.github.io/Sakura-Showdown/) · [Play the tested build](../release/Sakura-Showdown.html) · [Gameplay video](../release/Gameplay.mp4) · [Controls](../README.md) · [YouTube ZIP](../release/Sakura-Showdown-Playables.zip)

## Solo play

The [home screen](review/home.jpg) offers a single CPU duel, an Arcade Run and guided practice. Each fight accepts one set of human inputs. Checks covered the home screen, keyboard shortcuts, HUD, result actions, guide and packaged code. The CPU ignores extra input commands. Each device opening the Wi-Fi link runs an independent game.

[Five rivals](review/route.jpg) · [Moonrise](review/duel.jpg) · [Champion recap](review/recap.jpg) · [Saved trophy](review/medal.jpg) · [Arcade results](review/arcade.json)

The [Arcade test](../test/arcade.mjs) played Nagi on Easy against Sumi, Kaien, Ayame, Raito and Daigo. All five fights started with fresh health and alternated lighting. The game kept the five-win streak record and Nagi’s trophy across a reload. A separate [defeat test](../test/telegraph.mjs) checked that a loss on Hard gave no trophy and that restarting began at fight one. [Progression tests](../test/solo.mjs) cover the six possible champions, wins, draws, defeats and fight statistics.

## CPU behavior

The six rivals prefer different attack ranges, moves and approaches. Repeating attacks on a regular beat gives them a chance to predict the next one. The CPU commits before heavy strikes and throws, giving the player time to move or interrupt. The warning appears at the rival’s feet. Optional text explains how to defend. The [warning test](../test/telegraph.mjs) verified both cues and checked that disabling the tips persisted after reloading.

[Heavy warning](review/warn-heavy.jpg) · [Throw warning](review/warn-throw.jpg) · [Four-hit combo](review/combo.jpg)

Nekki’s [advice on countering repeated attacks](https://nekki.helpshift.com/hc/en/15-shadow-fight-4-arena/faq/341-how-to-counter-spam-attacks/) informed the CPU’s use of defensive timing and quick replies. Repeated pressure and stationary guard tests found a mean first attack time of 1.50 seconds on Easy, 1.07 on Normal and 0.78 on Hard. These scripted results describe the test conditions.

## Touch controls

[Portrait](review/portrait.jpg) · [Landscape](review/landscape.jpg) · [Extra large](review/extra-large.jpg) · [Settings](review/touch-settings.jpg) · [Steer and throw](review/movement.jpg)

At 844×390 with simulated safe areas, the four buttons measure about 61–86 CSS pixels. The stick measures 140 pixels. In the Wi-Fi test, Extra large increased the attack button from about 87 to 95 pixels. The [target tests](../test/touch.mjs) check the center and outer points of each control at six phone and tablet sizes in VS Computer and Practice. The [settings tests](../test/touch-options.mjs) used the Wi-Fi address on the host Mac to check edge taps, cooldowns and saved size after a reload.

I used the [four-button layout](https://www.levelwinner.com/shadow-fight-arena-guide-tips-tricks-strategies-to-win-more-fights-and-earn-more-rewards/) and Nekki’s explanations of [automatic blocking](https://nekki.helpshift.com/hc/en/15-shadow-fight-4-arena/faq/345-how-to-block-attacks/) and [directional throws](https://nekki.helpshift.com/hc/en/15-shadow-fight-4-arena/faq/356-how-to-throw-an-opponent/) as references. Sakura Showdown checks the stick against the opponent’s direction in the 3D arena. Holding Attack delivers a heavy strike. Power handles both the energy skill and the timed super.

[Chromium target sizes](review/touch-chromium.json) · [WebKit target sizes](review/touch-webkit.json) · [Chromium XL layout](review/layout-chromium-xl.json) · [WebKit XL layout](review/layout-webkit-xl.json)

## Reading attacks

The camera keeps both fighters in frame as they separate and leaves room for a super during the windup. A short follow-through on the finishing hit leads into the result. Portrait framing leaves room for recoiling heads and feet.

Each fighter now winds up, extends into contact and follows through. Trails use the rendered weapon, glove, knee or foot. A hit holds the contact pose for 43 ms on a light strike, 62 ms on a kick, 94 ms on a heavy strike and 148 ms on a super. The round clock and both fighters pause together. A regular block absorbs most of a strike. Releasing the stick just before impact gives a perfect block, stops all damage and adds 25 energy. A gold flash and sharper sound distinguish it from a regular block. Damage numbers, recent health loss, move names and consecutive hits help explain the exchange. Compact layouts shorten or hide the move names to keep the stage clear.

[Kaien’s sword](review/heavy.jpg) · [Nagi’s kick](review/kick.jpg) · [Ayame’s fans](review/fans.jpg) · [Daigo blocks](review/block.jpg) · [Portrait](review/portrait.jpg) · [Landscape](review/landscape.jpg)

The [action test](../test/action.mjs) uses the practice lesson for all six fighters. It checks damage and move labels for light, heavy and kick attacks, reduced damage through guard, block feedback and dodge feedback. The [geometry test](../test/effects.mjs) verified the start, contact and fade of 72 attacks across both sides with full and reduced effects. The rig tests covered 60 weapon and limb timings. Each browser rendered 32 [audio cues](../test/audio.mjs) offline, including attack timing and mute checks.

## Practice, grabs and movement

**Learn in the arena.** Both engines completed the ten-step practice sequence with touch and keyboard input. WebKit repeated the entire lesson with each fighter. Each final hit removed 300 HP. Practice exits without changing the saved best streak. The help panel now separates the basics, powers and keyboard controls.

[Practice on a phone](review/phone.jpg) · [Basics](review/basics.jpg) · [Illustrated moves](review/moves.jpg) · [Grab lesson](review/training.jpg)

**Grab through guard.** Within 2.4 units, moving toward a rival turns Attack into Throw. It holds briefly, applies 44 damage once on release, then separates the fighters. A retreating target can leave reach during startup. The highlight accounts for direction, range and temporary immunity. Tests covered both fighter positions, dodges, misses, recovery, knockouts, throw protection and 32 wall throws.

[Catch](review/catch.jpg) · [Throw](review/training.jpg) · [Browser test](../test/lesson.mjs)

**Proportions and motion.** The [model lineup](review/lineup.jpg) renders all six in-game meshes at the same scale. The figures retain the colors, signature weapons, distinct silhouettes and costume motifs of the concept art. The geometry and shading are simplified for real-time play. Pose blending, turn smoothing, interpolation between simulation ticks and a damped camera reduce abrupt changes. The tests checked 15,216 poses, 36 normal grab pairings, six reverse throws and 12,392 camera samples. A short real-time WebKit run at 1280×720 averaged 60 FPS over 215 frames. The 95th percentile frame interval was 19 ms. This is a local measurement. The separate gameplay video uses scripted inputs and a controlled 60 FPS capture clock.

[Pose checks](../test/rig.mjs) · [Camera checks](../test/view.mjs) · [Frame timing](../test/frames.mjs)

## Six supers

The ground marks each attack for 0.70 seconds. Players can leave the marked area or time a dodge. A successful super bypasses guard and removes 300 of 1,000 HP. Each fighter can spend one super per round, starting at 20 seconds.

| Fighter | Super | Visual cue |
| --- | --- | --- |
| Kaien | Sunbreak | A curved wall of flame sweeps down a straight path. |
| Sumi | Thousand Folds | A folded fox mask opens over crossing paper trails. |
| Daigo | Mountain Bell | A giant bell strikes the ground and sends out a shockwave. |
| Nagi | Winter Crown | A snowflake pattern erupts into a ring of ice spears. |
| Raito | Sky Circuit | Lightning arcs between chains forming a triangle. |
| Ayame | Heavenly Gale | Spectral fans open into a cone of wind. |

## Six fighters, twelve fights

Playwright selected each fighter in order and played a complete Easy CPU match in Chromium and WebKit. The script advanced the frame clock and used the game's touch and keyboard controls. All twelve runs dealt damage, used a ninja star, triggered the fighter's skill and spent the super. Each reached the result screen without a browser error. The outcomes below describe the recorded matches. They do not establish the relative strength of the fighters.

| Fighter and super screenshot | CPU | Chromium | WebKit |
| --- | --- | --- | --- |
| [Kaien](review/Kaien.jpg) | Sumi | Win | Win |
| [Sumi](review/Sumi.jpg) | Daigo | Win | Win |
| [Daigo](review/Daigo.jpg) | Nagi | Win | Win |
| [Nagi](review/Nagi.jpg) | Raito | Win | Win |
| [Raito](review/Raito.jpg) | Ayame | Win | Win |
| [Ayame](review/Ayame.jpg) | Kaien | Win | Win |

[Match results](review/matches.json) · [Playthrough script](../test/play.mjs) · [Combat checks](../test/combat.mjs)

The combat tests covered all 36 ordered pairings in scripted drills and at three CPU difficulties, plus 366 seeded stress runs. Separate checks verified that a clean super removes 300 of 1,000 HP, and exercised evasion, clashes, round timing and arena boundaries.

## Screens and controls

Both browser engines passed 72 viewport configurations across 15 interface states, at two control sizes for 4,320 layout checks. Coverage included portrait and landscape, square screens, narrow and ultrawide windows, and simulated display cutouts. The final runs reported zero layout failures. The tests check for clipped fighter labels, overlapping controls and obsolete menu options.

The package checks exercised one set of controls, host events, saving and rotation. The [touch-only test](../test/gestures.mjs) covered a two-finger throw, canceled holds, a heavy attack, a double-tap dodge and a 300 HP super through guard. The test timestamps contacts with the same clock as the duel so a slow run cannot stretch a tap into a hold.

[Fighter selection](review/select.jpg) · [Phone](review/phone.jpg) · [Tablet](review/tablet.jpg) · [Wide screen](review/wide.jpg) · [Duel](review/duel.jpg) · [Chromium report](review/layout-chromium.json) · [WebKit report](review/layout-webkit.json)

## YouTube Playables

The [public SDK test suite](https://developers.google.com/youtube/gaming/playables/test_suite) ran the local ZIP through a temporary browser profile. All six mandatory and both recommended checks passed. The suite accepted a score of 1 after a CPU win. It also recorded settings saves and host audio, pause and resume events. The 0.336-second ready time reflects a locally served copy.

[Suite screenshot](review/sdk-score.png) · [Event log](review/sdk-score.txt) · [Test harness](../test/youtube.mjs)

The tested archive contains 14 files and is 1,312,025 bytes. Its SHA-256 is `76c90d98349974c4a4dcae1ad0e548c02b56f3ff5c77a96054a4de4a06dcc716`.

## Remaining checks

Physical iOS and Android devices, Firefox and Edge remain untested. Browser simulations cannot establish touch comfort, battery use or sustained frame rate on every device. Fights require WebGL 2. No developer portal upload, preview, certification or publication has taken place.
