# Rank-sheet prototype

A look-and-feel prototype for Josh to try before the real build, with sample numbers. Nothing is saved.
Open `/prototype/` on the Pages site. It's separate from the app and shares no code or storage.

- Ranks follow the ranked-ladder pattern: tiers Iron, Bronze, Silver, Gold, Platinum (percentile bands),
  each with divisions IV (low) to I (high).
- Styling follows Impeccable's published anti-patterns (no Inter or system font, no purple-blue gradients, no
  nested cards, tinted neutrals in OKLCH, no bounce easing, reduced motion respected). Impeccable's detector
  wasn't run.
- three.js r170 (`vendor/three.module.min.js`, MIT, see `vendor/three-LICENSE.txt`).
- Barlow and Barlow Condensed fonts (`fonts/`, SIL Open Font License, see `fonts/OFL.txt`).
- The body (`models/body.glb`) was generated with Tripo AI (tripo3d.ai, text to model, task bc938acc, model
  v3.1) from the round-2 prompt in `docs/tripo-prompts.md`, then oriented, scaled to 1.8 m and given a muscle
  group per vertex by `models/tools/` (numpy). Rebuild: put Tripo's `body-7.glb` next to the tools and run
  `python3 write.py ../body.glb`. Groups come from height bands, distance from the arm axis and front/back of
  each slice, smoothed over mesh neighbours. Boundaries are approximate.
