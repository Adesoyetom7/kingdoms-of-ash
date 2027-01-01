# Kingdoms of Ash

A third-person action RPG in an original African-inspired dark fantasy world. This repository holds Phase 1: a playable vertical slice set in **The Fallen Homeland**.

You are Ade, an exiled heir. You come home up the ash road, through the Ashen Village and the Royal Market, over the Broken Aqueduct and across the Warfield, and meet the Exiled Guardian at the Fallen Palace.

## Run it

```sh
npm install
npm run dev            # http://localhost:5173
npm test               # combat rules, plus two automated playthroughs
npm run build          # production build in dist/
npm run build:single   # one HTML file in dist-single/, with models/ and textures/ beside it
npm run optimize:ade        # official Ade: master file to runtime copy (needs the master, see docs/ADE.md)
npm run optimize:ashbound   # the same for the soldier, his blade and his shield (docs/ASHBOUND.md)
npm run optimize:oathkeeper # official Oathkeeper, and its engraving mask
npm run bake:blade          # records where the blade travels in every attack
```

## Controls

| Action | Keyboard and mouse |
| --- | --- |
| Move, look | WASD, mouse or arrow keys |
| Sprint, walk | Shift, C |
| Dodge | Space |
| Light attack | Left mouse or J |
| Heavy attack, hold to charge | R or K |
| Block, tap to parry | Right mouse or L |
| Lock on, switch target | Q, mouse wheel |
| Execute, interact, climb, leap | E |
| Drink | F |
| Jump | V |
| Ancestral Wrath (after the shrine) | G |
| Read-out | F3 or ` |
| Drills and sword fitting (training ground) | T |
| Pause | Esc or P |

Gamepads work with the standard layout.

## Models that are not here

The official models of Ade, Oathkeeper and the Ashbound Soldier are not in this repository. Without them the game runs with older stand-in bodies. [docs/ADE.md](docs/ADE.md) says where they go.

## Credits

Ade: Model created with [Meshy](https://www.meshy.ai/) – [CC BY 4.0 License](https://creativecommons.org/licenses/by/4.0/). Changed for the game: textures compressed, animations trimmed, blended and retimed.

## Read next

[docs/ADE.md](docs/ADE.md) covers the official Ade and Oathkeeper: import, animation mapping, combat timing, impact, the training ground and known limits.

[docs/ASHBOUND.md](docs/ASHBOUND.md) covers the Ashbound Soldier: files, clips, blade and shield, the enemy mind, groups, balance and known limits.

[docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) covers the official gate, wall and pillar: optimising, placing, collision, detail levels and measurements.


[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the structure, the main systems, the known limits and what to build next.

[docs/CHARACTERS.md](docs/CHARACTERS.md) covers character models, animations, and how to bring in outside files.

## Phones

Touch controls, the lighter files and how to upload the site: `docs/PHONE.md`.
