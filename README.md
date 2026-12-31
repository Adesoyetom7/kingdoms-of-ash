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
| Pause | Esc or P |

Gamepads work with the standard layout.

## Read next

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the structure, the main systems, the known limits and what to build next.

[docs/CHARACTERS.md](docs/CHARACTERS.md) covers character models, animations, and how to bring in outside files.
