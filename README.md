# BoomBastic

[বাংলা](README.bn.md)

BoomBastic is a 3D dodgeball game that runs in your browser. You play against three bots on a beach called Coconut Cove. There's only one ball, and whoever gets hit gets the next throw.

![Rafi scores a hit on Bruno at Coconut Cove](art/playtests/body-hit/contact.png)

[Watch a short gameplay clip](art/playtests/body-hit/body-hit.webm)

## Running the game

You'll need Node.js 24, npm and a browser with WebGL 2. Open a terminal in the project folder and run these commands.

```sh
npm ci
npm run dev
```

Open the local address Vite prints in the terminal. The bots run in the same tab as the game, so there's no backend to set up.

## Playing a match

Pick [Rafi, Bruno, Zara or Maya](art/playtests/cove-03/home-1366.png), choose a difficulty and click Play match. All four characters move at the same speed and have the same hitbox.

Hold `W` or push the stick forward as the countdown ends. You'll run straight toward the ball and pick it up automatically if you get there first. The game selects the nearest opponent. You have four seconds to start your throw before you drop the ball.

Say you're aiming at Bruno with a 5x throw. Hit him and you score 50 points. If Zara runs in front of him and takes the hit, you get no points and Zara gets the ball.

A regular hit is worth 10 points. [Food on the court](art/playtests/cove-03/powers.png) gives you a 2x, 3x, 5x or 10x multiplier. Each powered throw uses one charge, even on a miss.

When you don't have the ball, stop next to a pickup and hold `E` or Collect for one second. If someone hits you before you finish, you lose that pickup. Anything you collected earlier is safe.

The radish works differently. It gives you one gas blast that blocks either a high or a low shot and knocks the ball loose.

After five minutes, the [highest score wins](art/playtests/cove-03/regulation.png). If the scores are tied, the player who took fewer hits wins. If that's tied too, the players share the win.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | `WASD` or arrow keys | Left stick |
| Change target | `Q` or click an opponent | Target or tap an opponent |
| Throw low | `Space`, `J` or double-click | Low |
| Throw high | `K` | High |
| Choose power | `1` to `5` for 1x, 2x, 3x, 5x and 10x | Tap a multiplier |
| Jump over a low shot | `Space` without the ball | Jump |
| Dive under a high shot | `C` | Dive |
| Collect food | Hold `E` | Hold Collect |
| Block with a radish | `F` | Block |
| Pause or resume | `Esc` | Pause or Resume |

Double-click an opponent with the left mouse button to [select them](art/playtests/cove-03/target.png) and throw in one move. Double-click open sand to throw at your current target.

On a phone, you can keep one thumb on the stick and use the other to aim and throw. The buttons sit beside the court in [landscape](art/playtests/cove-03/phone-844.png) and below it in [portrait](art/playtests/cove-03/phone-360.png).

## Difficulty and settings

Medium is the default. On Easy, bots move more slowly and use up to 2x power. On Hard, they react faster and dodge more often. You can use 10x on any difficulty.

Open Settings from the main menu or pause a match to mute the sound or lower the graphics quality. Reduced motion skips the opening camera move and turns off hit flashes, trails and particles.

To see how many throws landed, open Match stats during a pause or after the match. Click Save local report to download a JSON file with the match seed, scores, throws, hits, pickups, frame times and browser details. The report stays on your device.

## Development

The game is written in TypeScript and uses Three.js for rendering and Web Audio for sound. The [match simulation](src/sim/) runs at 60 ticks per second. [Player input](src/input/controls.ts) and [bots](src/bots/) send the same commands to the [match session](src/app/session.ts).

To change the scoring or timing, start with [rules.ts](src/domain/rules.ts). Bot reaction times live in [difficulty.ts](src/bots/difficulty.ts), and [tactics.ts](src/bots/tactics.ts) handles decisions such as which opponent to target. The [view code](src/view/) handles the camera, animation and effects.

### Tests and build

The [unit tests](tests/unit/) run in Vitest. The [browser tests](tests/browser/) use Playwright and need port `4173` free. On Windows, Playwright uses Chrome if it finds it at the [configured path](playwright.config.ts). Otherwise, run `npx playwright install chromium` once.

```sh
npm run lint
npm run format:check
npm test
npm run build
npm run test:e2e
```

The build checks TypeScript and writes the game to `dist/`. Playwright starts its own preview, so build before running the browser tests. To try the build yourself, run `npm run preview` after the tests finish.

For a five-minute [performance test](tools/regulation.mjs), run `npm run test:match` with Chrome installed and port `4189` free. This starts a rematch when the match ends and overwrites the previous [measurements](art/playtests/cove-03/regulation.json) and [results screenshot](art/playtests/cove-03/regulation.png).

### Character models

The [four GLB models](public/models/) are included. You only need Blender if you're editing the [characters](tools/athletes.py) or [animation clips](tools/poses.py).

To rebuild the models with Blender 5.3 on your PATH, run the following from the project root.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/athletes.py
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Leave that server running and run `npm run inspect:rig` in another terminal. It uses Chrome to regenerate the [portraits](public/portraits/), [lineup](art/playtests/cove-03/lineup.png) and [pose sheet](art/playtests/cove-03/poses.png).

## Project notes

The [playtest report](art/playtests/cove-03/report.md) covers desktop Chrome and simulated touch input. [Testing on physical phones and with first-time players](art/playtests/cove-03/field-test.md) is still pending.

The [game rules](prd.md), [design notes](design.md) and [architecture](arc.md) explain how the game works. The [task list](task.md) tracks outstanding work. See [credits](public/credits.txt) for artwork and third-party notices.
