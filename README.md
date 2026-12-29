# Harbor Night Prowl

![Concept art: A woman in a dark coat hides behind cargo crates as armed guards sweep a night harbour with torchlight.](docs/concept-art.svg)

Top-down stealth action: slip past twelve harbor guards, use the shadows and reach the pier exit.

> Inspired by an older game. It is not affiliated with or endorsed by that game's creators or rights holders.

**Play it:** https://harbor-night-prowl.vercel.app

![harbor-night-prowl Architecture](docs/architecture.svg)

<details>
<summary>Technical Architecture &amp; Audit Flowchart (Mermaid)</summary>

```mermaid
flowchart TB
    subgraph Entry["1. Entry & Interface (JavaScript/HTML)"]
        UI["render.js, sim.js"]
    end
    subgraph Core["2. Audited Code Modules"]
        Logic["begin, layer, paintWater, concrete"]
    end
    subgraph Data["3. State, Assets & Integrations"]
        Store["Local Runtime"]
        Audit["[AUDIT] No CI/CD workflow (.github/workflows)"]
    end
    UI -->|"Invokes / Events"| Logic
    Logic -->|"Reads / Writes"| Store
    Logic -.->|"Audit Finding"| Audit
```

</details>

## Features

- **Stealth systems** — light-level vision (darker = harder to spot),
  distance-attentuated vision cones (inner 40° sure-thing, outer 90°
  partial), material-scaled footstep noise (sand quiet, metal loud),
  crouch-walk and sneak modes, and noise-based alert propagation
- **12 unique enemies** — the actual harbor roster: Exit Guard (M16),
  Backup (M16), Jack (M16), George/Tim/Sam/Shooter/Joe (shotguns),
  Bert/Hart/Bill/Ronald (Berettas), each with its source AI knobs
- **Real weapon stats** — M16 25-rd auto, Beretta 12-rd semi, shotgun
  15-pellet spread; linear damage falloff, per-shot recoil error,
  reload, unlimited reserve
- **Melee depth** — strike and kick with front-arc checks; attacks from
  behind deal 115 damage (the source's backstab sector bonus) — the
  fastest way to thin a patrol
- **Sandbox tools** — throwable shell distractors (Z), roll dodges,
  peek sidesteps, explosive barrels/crates/welding gas with 10 m AoE,
  destructible electric boxes
- **Enemy tactics** — patrol waypoint loops with scan pauses, alert
  investigation of last-known position, fight strafing/shot-bursts,
  close-quarters melee, random evades, and low-health retreats
- **Night harbor rendering** — lamp-lit darkness with personal glow,
  translucent enemy vision cones (amber = suspicious, red = engaged),
  detection meters, tracers, particles, and a full HUD

## How to play / controls

Open `game/index.html` in any modern browser — no build step, no server.

| Input | Action |
|---|---|
| WASD / arrows | Move (screen-relative) |
| Mouse | Aim |
| Left click | Fire |
| Right click | Melee strike |
| F | Kick |
| X | Roll (brief dodge) |
| C | Crouch (toggle) |
| SHIFT (hold) | Sneak |
| CTRL or ALT (hold) | Walk |
| Z | Throw shell distraction |
| R | Reload |
| TAB | Cycle weapon (M16 → Beretta → Shotgun) |
| Q / E | Peek left / right |
| ENTER | Deploy / return to title |

Objective: cross the yard — past the container stacks, through or around
the storage building, beyond the forklift park — and step into the green
pier-exit zone at the far east edge. Getting shot drains HP; at 0 you go
K.I.A. and return to the title. Score = kills × 100 + time bonus.

Tactical notes: sand is the quietest surface; the metal dock strip is
loud. Crouch-moving halves enemy detection rate. Shooting alerts every
enemy in earshot — suppress wisely or use silenced positioning. Backstab
unaware patrols from behind their vision cone. Red barrels and green gas
cylinders are your friends: 60 HP to detonate, ~150 damage in 10 m.

## Getting started / how to run

1. Download or clone this repository.
2. Open `game/index.html` directly in a browser (file:// works — everything
   is local files, no network needed).
3. Press ENTER on the title screen to deploy.
4. Developers: `node game/tests/smoke.js` runs the headless sim test suite
   (21 assertions covering movement, ballistics, stealth, AI, and win/lose).
   Lint all JS with `for f in game/js/*.js game/tests/*.js; do node --check
   "$f"; done` — see `BUILD_COMMANDS.txt`.

## Game content / modes

One mode: the Harbor Area infiltration. Thirteen enemies are defined in the source; twelve are fielded (one is reserved for a cut scene). There are no pickups or upgrades — stealth and tactics are the progression.

## Project structure

```
README.md            this file
TITLE.txt            canonical title
DESCRIPTION.txt      one-paragraph summary
TOPICS.txt           repository topics
TODO.md              roadmap
BUILD_COMMANDS.txt   lint + smoke commands
docs/                build plan, known issues, playtest notes
wiki/                markdown wiki + generated index.html
game/
  index.html         entry point
  css/style.css      page styling
  js/data.js         world, materials, weapons, enemy roster (from source)
  js/sim.js          stealth/action simulation core
  js/render.js       canvas renderer, lighting, vision cones, HUD
  js/game.js         input + main loop
  tests/smoke.js     Node test suite (21 assertions)
```

## Roadmap / known issues

See `docs/KNOWN_ISSUES.md` for the full list. Headline gaps vs. the
original: top-down camera instead of third person; no cut scenes; no
audio; simplified enemy fight "sequences"; unlimited ammo reserve; peek is
a sidestep rather than a true corner-lean. `TODO.md` tracks candidates:
2.5D camera, scripted intro, positional audio, and more levels if the
cm-gfx art packs surface.

## Credits

- Code, art and text in this repository: the project author, with AI assistance.
- Enemy roster, weapon and tuning values derive from GPL-licensed scripts by Olli and Sami Sorjonen, Jani Kajala and Toni Aittoniemi (2002-2003). Those scripts stay under their original licence; this project does not relicense them.

## License

MIT, see [LICENSE](LICENSE). It covers this project's own code, art and text.
