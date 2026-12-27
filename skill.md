---
name: boombastic-development
description: Implement, review or test BoomBastic gameplay, bot decisions, touch controls, Three.js rendering and Blender asset integration. Use for changes to this browser dodgeball game and its design documents.
---

# Working on BoomBastic

Start with the requested outcome. Inspect the working tree, applicable instructions, package scripts and existing implementation. The initial project has concept images and a defense illustration. Verify the current state before assuming a tool, build or test suite exists.

## Route the task

| If the change affects | Read first | Evidence to produce |
| --- | --- | --- |
| Player behavior, score, timing, balance | [PRD](prd.md), especially R01–R07 and the proposed tuning table | A reproducible example and relevant A01–A10 outcomes |
| Ownership, state transitions, performance | [Architecture](arc.md) | A focused test, trace or measured profile |
| Camera, control layout, visual feedback | [Design](design.md) | Screens or observations at the affected viewport and input type |
| Character art or animation | [Design](design.md) and [concept references](art/concepts/island-01/prompts.md) | Correct scale, pose, clip timing and silhouette in the game camera |

Use the user's current direction to resolve conflicts. Preserve the distinction between the PRD's fixed requirements, trial settings and unmeasured targets. When the requested behavior changes, update its owner document and affected tests together.

## Implement a small playable change

1. Pick the relevant acceptance case. Describe what a player sees and which simulation transition should cause it. For a defect, reproduce it with a seed and a short input sequence when possible.
2. Put the decision in the narrowest responsible module. Keep rule calculations pure. Pass small typed values across boundaries. Construct platform adapters at the composition root.
3. Submit movement and actions independently. Allow strafing during aim and windup. Keep a single ball state and a single owner for hit resolution. Commit score and inventory changes on simulation ticks.
4. Connect visuals through read-only state and events. A clip, particle, pointer handler or bot cannot directly award points, grant items or move the physical ball.
5. Exercise the changed rule and one adjacent failure case. Check the full flow when ownership, controls or restart behavior changes.

## Keep the design clean

- **Single responsibility.** Keep target selection, contact detection, score calculation and presentation individually testable. Move logic out of a growing scene or match class as responsibilities diverge.
- **Open/closed.** Add another food through the catalog. Add a new behavior only when its rules differ. Reuse the existing rules for all jersey variants.
- **Liskov substitution.** Run human, bot and replay commands through identical validation and physics. Keep their shared behavior covered by contract tests.
- **Interface segregation.** Prefer a controller that returns input or an effect sink that reads events over a shared mutable game object.
- **Dependency inversion.** Give the runner its adapters and configuration from outside. A simulation test must work without a renderer, audio context or live browser.
- Name rules after gameplay concepts, include units on physical quantities, handle variants exhaustively and avoid duplicated tuning values. Keep changes scoped and avoid speculative infrastructure.

## Verify the risky edges

- **Movement.** Hold right, switch left, aim across the body, move diagonally and run into the oval at an angle. Try keyboard and simultaneous touch. Check loss of focus, pointer cancellation and role changes under a held finger.
- **Shots.** Exercise a valid target hit, an interception, a moving target crossing between frames, a block and a miss. Check exactly one outcome and debit only at release.
- **Collection.** Hit one tick before, on and after completion. Check the existing inventory, item availability and hit counter. Use the match score table in the PRD when the illustrative HTML differs.
- **Clock.** Replay a seeded match at different render rates. Pause with a shot in flight. Check final-tick scoring, both tie criteria, the results screen and a clean restart.
- **Assets.** Preserve the original concept PNGs. Keep source and optimized runtime assets separate. Inspect the running rig at contact poses, check screen-edge visibility and compare before/after frame times on the same hardware.

Run the relevant scripts declared by the project. If scaffolding is part of the task, establish type checking, lint, rule tests and a production build before relying on those commands. For documentation changes, check local links, filenames, shared values and cross-document examples.

Report implemented behavior, evidence, assumptions and anything still unverified. Distinguish a design reference, a runnable prototype and a device-tested build.
