# BoomBastic · Software architecture

**v0.1 · 2026-12-26 · Proposed implementation**

One browser tab owns one local match. A pure TypeScript simulation decides movement, ownership, scoring and time. Three.js draws the last two snapshots. Keyboard, touch and three local bots submit the same commands. A match can therefore be played back in a test process without a canvas.

[Product rules and tests](prd.md) · [Presentation and input](design.md) · [Engineering workflow](skill.md)

## 1. Scope and decisions

| Choice | Reason | Revisit when |
| --- | --- | --- |
| TypeScript in strict mode, Vite, npm | Small browser build with a separate type check | A measured limitation blocks a required platform |
| Three.js and WebGL 2, HTML/CSS overlay | Custom island camera, GLB animation and accessible controls | A target device cannot support the minimum scene |
| Fixed-step movement and swept ball collisions | Four moving bodies, one projectile, predictable outcomes | New mechanics require general rigid-body interactions |
| Local simulation and static hosting | One human, three bots, no account or network authority | Real online opponents become a requirement |
| Blender to GLB, shared humanoid rig | The four designs can reuse locomotion and throw clips | A new body type breaks the shared skeleton |
| Vitest for rules, Playwright for browser flows | Fast deterministic tests plus real input and lifecycle coverage | Existing project tooling provides equivalent coverage |

These are proposed dependencies. The workspace currently contains concept references and a defense illustration. New code should start with a playable slice. Consider a C++/WASM module only after profiling identifies a costly, isolated computation worth moving across the boundary.

## 2. Boundaries and ownership

```text
keyboard / pointer / touch ──► input ───┐
                                         ├──► match runner ──► simulation
previous public observation ─► bots ────┘          │              │
                                                    │       state + events
                                                    ◄──────────────┘
                                                    │
                              ┌─────────────────────┼─────────────────┐
                              ▼                     ▼                 ▼
                        scene / camera          HTML HUD          audio / FX
```

Proposed source tree, to grow with the features that need it.

| Path | Owns | Allowed dependencies |
| --- | --- | --- |
| `src/domain/` | Plain values, identifiers, rule types, input and event unions | TypeScript and pure math |
| `src/sim/` | State transitions, motion, collisions, possessions, items, clock and ranking | Domain and private simulation helpers |
| `src/bots/` | Perception delay, navigation, target preferences | Public observation and command types |
| `src/app/` | Fixed-step runner, command queue, pause, snapshots, match reset | Domain, simulation and controller contracts |
| `src/input/` | Pointer capture, keyboard state, touch gestures, action mapping | Command types and browser APIs |
| `src/view/` | Three.js scene, asset loading, rig animation, camera, HUD and sound | Read-only snapshots, event types, platform APIs |
| `src/main.ts` | Composition root, configuration, capabilities, startup and disposal | Concrete implementations |
| `tests/` | Replay fixtures, rules, integration and end-to-end tests | Public contracts and test helpers |

Enforce the direction with restricted-import lint rules. No DOM, Three.js object, audio handle, wall clock, file IO or global random source belongs in `domain` or `sim`. Keep art sources under `art/`. The build loads only optimized runtime assets through a manifest.

## 3. Small contracts

Illustrative TypeScript uses metres, seconds at the configuration boundary and integer ticks inside the match.

```ts
type PlayerId = 0 | 1 | 2 | 3
type Boost = 2 | 3 | 5 | 10
type Power = 1 | Boost
type Shot = 'low' | 'high'
type Vec2 = Readonly<{ x: number, z: number }>

type Action =
  | { kind: 'target', id: PlayerId }
  | { kind: 'select', power: Power }
  | { kind: 'throw', shot: Shot }
  | { kind: 'defend', move: 'jump' | 'prone' | 'radish' }

type PlayerInput = Readonly<{
  move: Vec2
  collectHeld: boolean
  actions: readonly Action[]
}>

type Ball =
  | { kind: 'loose', at: Vec2, blocked?: { id: PlayerId, untilTick: number } }
  | { kind: 'held', owner: PlayerId, acquiredTick: number }
  | { kind: 'windup', owner: PlayerId, target: PlayerId, shot: Shot,
      power: Power, releaseTick: number }
  | { kind: 'flying', shotId: number, thrower: PlayerId, target: PlayerId,
      power: Power, shot: Shot, at: Vec2, velocity: Vec2 }
```

- Keep exactly one `Ball` value per match. Derive possession from its variant. Keep no second `hasBall` flag or independent ball stored on a character.
- A player owns position, velocity, movement facing, aiming direction, defensive pose and expiry, cooldown, optional collection, power counts, one radish flag, selected power, points and hits received. Use a discriminated union for mutually exclusive actions. Allow locomotion during target selection, windup and jumping.
- Match state owns elapsed ticks, phase, four players, loose items, the ball, seeded random state, the next shot ID and the rotating tie cursor. Store a seed and rule-set version with replay data.
- One `step(state, inputs, rules)` computes the next state and ordered domain events. Only the simulation writes authoritative match data. Each client of the runner receives a read-only projection suited to its task.
- The input adapter sends held movement and collection every step. Queue action edges once, in input order. Stop accepting additional conflicting actions after a windup or defensive move begins. Reject self-targets, invalid IDs, unavailable boosts, invalid numeric input and actions that are illegal in the current phase.
- An input controller's only responsibility is to supply `PlayerInput`. Bots see public positions, action cues and item availability, plus their own stock. A bot cannot access another controller's pending actions or private inventory.

### Match setup and feedback

- [Setup](src/view/setup.ts) validates optional local preferences under `boombastic.match.v1`. Player zero remains human. Swap roster entries for portraits, markers, rigs and scores. Keep simulation IDs and body dimensions stable.
- A fresh [session](src/app/session.ts) binds all three controllers to one [difficulty profile](src/bots/difficulty.ts) for the round. [Tactics](src/bots/tactics.ts) scores open lanes, projected positions and available pickups from delayed public observations. One deterministic roll per incoming shot controls whether a bot tries to defend. Only Easy limits its choices to 1× or 2×. All controllers use the same simulation.
- [RoundStats](src/app/stats.ts) receives the previous and current snapshots, events, human input and active frame intervals. Count manual target changes separately from auto-selection. [The local report](src/view/report.ts) generates a JSON download on pause or finish. The app does not upload observations or store a history of matches.
- [Pickup geometry](src/view/pickups.ts) shares vertex buffers across food slots. A draw range selects each model. [Shot effects](src/view/powers.ts) reuse one trail pool and one instanced spark mesh. The release event carries the spent multiplier even if a collision occurs on the release tick.

### Events and transactional effects

The collision step records the ball position at contact and the shot height on each `hit` before transferring possession. The [flash](src/view/impact.ts) and [sound](src/view/audio.ts) consume the same event, including zero-point interceptions. The renderer prepares the effect shaders during loading. Sound reuses one [synthesized impact buffer](src/view/boom.ts) per audio context.

| Event | Minimum payload | Consumer |
| --- | --- | --- |
| `WindupStarted` | owner, target, shot, release tick | Pose and incoming-height warning |
| `ShotReleased` | shot ID, owner, target, power, shot, origin | Ball visual, trail, audio |
| `BodyHit` | shot ID, thrower, victim, target, awarded points | Reaction, score feedback, commentary |
| `ShotBlocked` or `ShotMissed` | shot ID, position, reason | Gas, sand, sound |
| `CollectionEnded` | player, item, outcome, optional reward | Progress ring, stock feedback |
| `PossessionChanged` | previous owner, next owner or loose, tick | Ownership marker and controls |
| `MatchFinished` | ordered standings, winning player IDs, tie reason | Result screen and replay log |

Events carry `matchId`, tick and sequence for one-time presentation. Scoring, charge consumption and transfers are committed inside the transition. Delayed effects or duplicate delivery to the HUD can never award points. A stopped or skipped animation has no effect on physics.

## 4. Fixed-step simulation

Run at 60 ticks per active second. Regulation contains exactly 18,000 steps, indexed 0 through 17,999. Quantize duration settings once at match creation. Use half-open tick intervals for actions and cooldowns. For example, a 0.30 s windup started on tick 100 releases on tick 118.

1. Freeze gameplay outside `playing`. Sample held input, consume queued edges and obtain bot decisions from delayed observations of completed ticks.
2. Expire finished actions, process valid movement, aim, inventory selection and defenses. Handle the ownership deadline before starting a new windup. An accepted windup keeps its release time.
3. Advance all players on the court. Record start and end transforms, including jump height. A player leaving collection range cancels the claim. For simultaneous claims use distance and the rotating tie cursor.
4. If release is due, debit exactly one selected boost, assign a new shot ID and compute the flight direction. Advance a flying ball against all eligible defenses, bodies and the boundary. Resolve the earliest event exactly once.
5. Apply body hit, interrupted collection, ownership transfer and score atomically. Only a ball already loose at the start of this tick is eligible for pickup. Standing on a loose ball takes priority over completing food collection.
6. Complete any surviving collections and refill due item slots. Emit events in the committed order. Increment the active tick. When it reaches 18,000, freeze the result, discard pending actions and publish `MatchFinished` once.

Use `requestAnimationFrame` to accumulate elapsed time and interpolate two snapshots. Restrict catch-up work per callback and retain remaining active time. If the page goes into the background, clear held controls and pause explicitly. Discard hidden time and reset the frame timestamp on resume. Count active time in the simulation, never by decrementing a second timer in the HUD.

## 5. Movement and collision model

### Court and steering

The world uses +Y up, +X screen-right, −Z toward the far beach. The camera has a fixed yaw. Map analog input into XZ, apply a radial dead zone, then clamp length to one. Zero input brakes to rest. Move velocity toward the desired velocity with the acceleration cap in [the tuning table](prd.md). Preserve the analog magnitude for walking.

Use the proposed **40 × 26 m** oval. Its legal centre region is `(x / 20)² + (z / 13)² ≤ 1`. Derive both radii from configuration. For an attempted exit, project back onto the ellipse along the centre ray, compute the outward unit normal from `(x / a², z / b²)` and remove only the outward velocity component. Preserve tangent motion. Allow a cosmetic sand apron outside the chalk for feet. Do a bounded separation pass for overlapping runners in stable player-ID order, then reapply bounds.

- Start at `(0, 9)`, `(−9, 0)`, `(0, −9)` and `(9, 0)`. Spawn the ball at the centre. Aim direction is independent of steering. Keep windup movement enabled.
- Distribute food across left, central and right regions using the match seed. Reject points close to the boundary, spawns, players, loose ball and existing food. Bound retries and use the next valid predefined point or defer one tick. Draw items and check collection against the same positions.
- The bot planner scores reachable destinations for possession, open space, items, escape paths and prior targets. Re-evaluate periodically or on visible changes. Use lateral offsets to evade a projected path. Limit rapid oscillation with a short commitment window. Apply the same reaction delay, movement, inventory and cooldown checks specified for its role in the PRD.

### Ball flight

Treat the ball as a sphere of initial radius 0.14 m. Low and high shots use respective centre heights of 0.34 m and 1.25 m above the sand. Blend the throwing hand into the correct release pose before release. The world-space origin, height, direction and shadow are simulation-derived.

1. Capture target ID at windup. At release, estimate one constant-velocity intercept using the observed position and velocity. Freeze the direction for the entire flight. A later change of direction can evade the shot.
2. Sweep the sphere across each tick against moving body capsules using relative displacement. Ignore the thrower. Use an upright capsule for running, a raised capsule for jumping and a horizontal low capsule for prone. Fit these to a common gameplay body independently of cosmetics.
3. As a first proxy use a standing vertical extent of 0–1.8 m, prone extent of 0–0.5 m and jump lift `4 × 0.9 × t × (1 − t)` with normalized jump time `t`. At the apex the low ball clears the feet while the high ball can still connect. Verify the visible pose at contact.
4. Include the active radish shield and the ellipse exit in the same time-of-impact search. A shield extends beyond the player's body at either shot height. For equal times resolve shield, body, then boundary. Break remaining ties by stable player ID. A shield protects its user only.
5. The earliest body contact gets a hit received, including an interception. Award `basePoints × power` only when victim equals target. Misses and blocks create a loose ball at the in-bounds contact projection with a short thrower lockout. Ball ownership that changes by a hit clears incompatible actions and resets selection to 1×.

Rank by points descending and then hits received ascending. Equal values share rank. Stable presentation order within a tie must never select a sole winner.

### Long-range targeting test

Let `r` be target position minus release position in XZ, `v` the current target velocity and `s` the ball speed. The time to meet an unchanged runner satisfies `length(r + v × t) = s × t`. For `k = s² − dot(v, v) > 0` and `d = dot(r, v)`, use the positive root `t = (d + sqrt(d² + k × dot(r, r))) / k`. Aim at `target + v × t`. If the estimate crosses the boundary, use the first boundary point on the runner's ray. If no positive solution exists, aim directly. Use last valid facing when positions coincide.

For A03 put the thrower at `(0, 12)` and the runner at `(0, −12)` with velocity `(6, 0)`. A 24 m/s shot aims approximately 6.20 m to the right, giving a centre intercept near 1.033 s. Contact with the capsule occurs slightly earlier. Replay with the runner reversing at 0.25 s. The original shot direction must stay fixed and the runner should escape. Compare this behavior with roles swapped.

## 6. SOLID and clean code in this project

| Principle | Concrete design choice | Review question |
| --- | --- | --- |
| Single responsibility | Separate motion, contact search, shot resolution, collection and ranking. Keep scene drawing out of each. | Can we change the tie-break without touching the HUD renderer? |
| Open/closed | Represent seven foods and four multipliers as typed data. Give a genuinely new behavior such as a shield its own rule. | Can a fruit skin be added through the catalog? |
| Liskov substitution | Human, replay and bot controllers obey the same input contract and legality checks. | Does a replay controller pass the same tests as a human adapter? |
| Interface segregation | A score view gets standings and time. An audio sink gets the events it handles. | Can either run without access to the scene or mutable state? |
| Dependency inversion | The runner accepts controllers and rules. Composition supplies platform clock and output adapters. | Can a seeded match finish in a headless test? |

Use intention-revealing names such as `hitsReceived`, `releaseTick` and `speedMps`. Prefer pure calculations and compact feature modules. Keep balance constants in `src/domain/rules.ts` and visual settings in the view layer. Avoid parallel physics in controllers, implicit singleton state, casts that bypass invalid states and class hierarchies for identical food behavior. Add an abstraction where there is a real boundary or a second implementation.

<a id="performance"></a>
## 7. Performance, failure and lifecycle

- Baseline target for a full match is 30 FPS on a lower-tier phone and 60 FPS on a desktop. Report median and 95th-percentile frame times, device, browser, viewport, scene settings and dropped frames. Initial p95 budgets are 33.3 ms and 16.7 ms respectively. Desktop measurements are in the [local report](art/playtests/cove-03/report.md). The phone budget still requires a physical device.
- Test all four players at the extremes, full item population, particles, water and active touch input. Scale rendering resolution, foliage, shadows and particles first. Never change simulation rate, collision, aim cues or timing by quality tier.
- Load essential court and character assets before the countdown. Use simple fallback meshes for optional asset failures. If WebGL 2 is unavailable, show a clear message. Offer retry on load failures. Pause during context loss and rebuild the view from the last stable snapshot on recovery.
- Scope input listeners, frame callbacks, timers, audio voices and transient effects to a session. On rematch reset simulation and event cursors, release old handles and deliberately reuse shared assets. Dispose textures, geometries, materials and the renderer on final teardown.
- No external backend is required. Treat persistent settings as optional. Losing storage or a sound device must not prevent play. Keep generator credentials and authoring assets outside the client bundle.

## 8. Verification and build order

| Slice | Exit evidence |
| --- | --- |
| 1 · Greybox | Four proxies, full court, camera fit, running and both input modes pass A01–A02 |
| 2 · Combat | Single-ball state transitions, swept contacts and defenses pass A03 and A06, including crossing paths within one tick |
| 3 · Match | Inventory, interruption, bots, regulation and ranking pass A04–A05 and A07–A08 |
| 4 · Presentation | Production assets, sound, reduced effects and HUD pass A09–A10 on real devices |

The [match session](src/app/session.ts) owns a new clock and three independent bot histories per round. The app shell owns the phase, settings, audio and shared scene. [Session tests](tests/unit/session.test.ts) compare seeded input traces at 30, 60 and 120 Hz and after skipped frames. [Browser tests](tests/browser) cover recovery, input, rendering and resource reuse. See the [local verification log](art/playtests/cove-03/report.md).

The event names in the design tables describe intent. The local simulation emits a compact `release` with owner, power and shot height, and `hit`, `miss`, `blocked`, `lost` and `collect` events. A release can resolve on the same tick. The view samples a single effective ball position from the latest snapshot. [Performer](src/view/performer.ts) layers arm tracks over moving legs, while [arena](src/view/arena.ts) controls only the presentation scale, shot trail and camera. The low tier skips sand particles, foliage movement and projected palm shadows. A sustained slow frame rate reduces raster resolution independently of HUD projection and simulation time.
