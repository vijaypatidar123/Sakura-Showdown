# Sakura Showdown shared interface

## Ownership and coordinates

The player controls side `0` (**YOU**). The computer controls side `1` (**CPU**). The interface has one set of controls and two fighter status bars. Roster IDs are independent of sides.

Modules live in `src/`. Three.js r180 uses Y up, X to the right and Z toward the camera at its initial angle. The ground is at Y = 0. The arena radius is 5.6 world units. Fighters start at X = −1.95 and +1.95. Their local forward axis is +Z, with yaw `atan2(fx, fz)`. Times are in seconds.

| ID | Fighter | Rig height | CPU behavior | Super warning |
| --- | --- | --- | --- | --- |
| 0 | Kaien | 2.65 | Chains quick hits and spends a charged cut | `line` along the facing vector, half-width `r` |
| 1 | Sumi | 2.37 | Flanks and swaps with her paper fox | `cross` of two perpendicular lines, each with half-width `r` |
| 2 | Daigo | 2.91 | Closes in for heavy strikes and throws | `circle` of radius `r` |
| 3 | Nagi | 2.69 | Keeps the opponent near the tip of her weapon | `ring` between radii `inner` and `r` |
| 4 | Raito | 2.55 | Uses chain reach, hooks and planted stars | `triangle` with vertices in `points` |
| 5 | Ayame | 2.56 | Parries melee attacks and redirects a returning fan | `cone` with length `r` and half-angle `angle` in radians |

The [original guide](docs/Sakura-Showdown-Fighter-Guide.pdf) defines the roster. `data.js` supplies move names, descriptions and shortcuts.

## Modes, results and saves

`main.js` starts VS Computer and Arcade Run matches at the selected difficulty. `solo.js` owns route generation, statistics and results.

- `arcadeRoute(hero, random)` shuffles the other five IDs once. The preview retains that order when changing difficulty. A run holds `ids` and a zero-based `index`. Each fight starts a fresh match. Odd indices invert the selected arena lighting.
- `newStats()` initializes a recap. Call `track(stats, event, time)` for each combat event. The recap counts landed hits, the longest combo, ordinary blocks and perfect defenses. A combo requires less than 1.28 seconds between hits. Taking a hit, having a strike defended or clashing breaks the chain.
- `finishDuel(match, save, streak, run)` returns `{ streak, cleared, advance }`. A victory increments wins and streak. The fifth straight Arcade win adds the fighter’s bit to `save.champions`. A defeat or draw resets the streak. Leaving an active scored match also resets it.
- `platform.js` persists settings, difficulty, total wins, best streak and the six-bit trophy mask. It uses host saves and audio/lifecycle signals on Playables and browser storage for the standalone file. The submitted score is `save.best`.
- Practice calls `lesson(ui, match)`, which sets `match.practice` and provides scripted partner commands. Lesson progression controls available moves and supplies the skill and super charges. Practice bypasses the round timer, automatic super unlock, scored results and streak updates.

## Simulation

`combat.js` exports `createMatch(id0, id1, cpu, seed = 1)` and `step(match, inputs, dt = 1 / 60)`. Run the simulation at 60 ticks per second. The seed makes computer choices reproducible.

| Difficulty | `cpu` | Minimum reaction to a visible melee windup | Advance notice before a heavy or throw starts |
| --- | --- | --- | --- |
| Easy | 1 | 0.31 s | 0.32–0.38 s |
| Normal | 2 | 0.23 s | 0.22–0.28 s |
| Hard | 3 | 0.16 s | 0.13–0.19 s |

Normal is the default. Pass the one-element array returned by `view.toWorld(inputs())`. The CPU generates its own command and ignores any additional input. It can anticipate repeated visible attack rhythms, answer a block with a quick strike, or throw through sustained guard. A committed step toward a heavy or throw leaves room to retreat or interrupt. An interrupted step clears `match.brain.intent`. The optional combat tips use this field and the `intent` event.

The internal value `cpu = 0` is reserved for scripted lessons and simulation fixtures. In that case `match.brain` is null and the script supplies the partner’s command alongside the player’s. Only practice sets `match.practice`.

`step` updates the match in place. `fighters` holds the player and rival. `time` tracks elapsed combat time. `winner` starts as null and becomes `0` for victory, `1` for defeat or `2` for a draw. Both fighters remain standing on a draw.

A fighter carries `id`, `side`, position `x,z`, normalized facing `fx,fz`, `hp` from 0 to 1,000, `energy` from 0 to 100, cooldowns `starCD` and `dodgeCD`, flags `superReady`, `superUsed`, `moving` and normalized action `progress`. The `action` field includes attack and dodge commands plus `idle`, `guard`, `held`, `thrown`, `hit`, `ko` and `win`.

## Four-button input

Each command contains `x,z` movement axes, `guard`, `autoGuard`, `hold`, `context` and a one-shot `action` string. An empty string means no new action. Standard commands buffer for 0.18 seconds, grabs for 0.25 and supers for 0.31.

| Control | Command | Shortcut |
| --- | --- | --- |
| Move | Drag the stick | WASD |
| Attack | Tap for `light`, hold 0.22 s for `heavy` | F, G |
| Throw | Push toward a close rival and tap Attack for `grab` | C |
| Kick | Tap for `kick` | R |
| Star | Tap for `star`, available every 8 s | E |
| Power | Tap for `skill`, hold 0.36 s when gold for `super` | T, V |
| Dodge | Double-tap the stick for `dodge` | Q |
| Guard | Release controls for automatic defense or hold manual guard | Space |
| Pause | Tap the pause control | Esc |

`context` captures direction at the tap. The camera rotates movement and context into world space. A buffered dodge retains its direction after the stick returns to center. The HUD and simulation use `canThrow(f, rival, direction)` for contextual throws. A successful grab steps up to 2.4 units including reach, restrains the rival, and deals 44 HP once on release. Daigo’s skill uses a reverse pivot. Landing grants brief throw protection.

With `autoGuard` enabled, a stationary fighter guards after 0.10 seconds. Releasing a step of at least 0.10 seconds opens a 0.13-second perfect block window. Explicit `guard` allows slow movement. `autoReady` controls the HUD shield and `blockTime` drives contact recoil. Perfect blocks and dodges earn 25 energy. Throws and supers bypass guard.

Power checks super readiness on pointer down. Canceling a pending touch discards it. A skill costs 50 energy. Raito’s reel uses `hold` on the skill tick or a continued hold past 0.16 seconds. Sumi’s free swap and Nagi’s early stop use `recast`. Kaien and Raito use `charged` for their passives.

## Combat events and effects

Transient records carry a match-scoped `uid`, `type`, source `side`, fighter `id`, position `x,z` and facing `fx,fz`. Read `match.events` before the next tick clears it.

| Event | Meaning |
| --- | --- |
| `intent` | CPU commits to `heavy` or `grab`. `lead` is time until animation startup. Daigo’s reverse throw gives the grab cue. |
| `attack` | A melee attack, skill, star or dodge starts. |
| `hit`, `block`, `perfect` | `side` identifies the attacker. `action` and `damage` describe contact. `defense` distinguishes guard, dodge and a weapon clash. `automatic` identifies neutral guard. |
| `catch`, `miss` | A catch starts the linked hold. A missed throw gives a `range`, `dodge` or `protected` reason. The release hit carries `throw: true`. |
| `swap`, `counter`, `charge`, `burst` | Relocation, counterattack, passive activation or area effect with radius `r`. |
| `ready`, `warn`, `release`, `clash` | Supers unlock once at 20 seconds. A warning starts the windup. Release includes the warning geometry, `shape` and `hit`. Simultaneous successful supers cancel each other in a clash. |
| `end` | Knockout or 60-second timeout with the final `winner`. |

`match.objects` tracks `age`, remaining `life` and height `y`. Objects include flying `star` projectiles, delayed `flare` explosions, `frost` slow zones and `pin` anchors. The area objects use radius `r`. Sumi’s `fox` sets `folding` before a swap. Her `copy` records the echoed `action`. The `ice` and `fire` trails run from `x,z` to `x2,z2` with half-width `r`.

`match.warnings` retains each super’s fixed geometry for 0.70 seconds. Test the target’s center against the shape at release and respect dodge invulnerability. A successful super deals 300 HP. A miss or clash consumes the attempt.

## Rendering

- `fighters.js` exports `makeFighter(id, side)`. The view positions and rotates its Three.js group, calls `pose(f, time, dt)`, samples weapon trails and disposes of the rig when leaving a fight.
- `arena.js` exports `makeArena(scene)`. Call `setTheme('sunset')` or `setTheme('moon')` for Sunset or Moonrise. `update(time)` animates the environment. The view owns the camera, renderer and contact shadows.
- `view.capture(match)` runs before each simulation tick. `view.draw(match, dt, reduced, alpha)` interpolates using the remaining fraction of a tick. The camera tracks the midpoint, adjusts elevation and respects the HUD, controls and screen cutouts.
