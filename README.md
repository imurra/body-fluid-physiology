# Body Fluid Physiology: Volume and Osmolality

Interactive case activity for teaching ECF volume, serum osmolality and water shifts, on a fluid compartment (Darrow–Yannet) diagram.

**Live page:** https://imurra.github.io/body-fluid-physiology/ (opens the activity)

## The activity — `index.html` (source in `src/`)
Opening screen with the purpose, then six steps per case (diagnosis given):
1. What is affected (circulation, brain, both, neither) from vital signs and mental status
2. ECF volume (exam)
3. Osmolality and tonicity: total (2 × Na⁺ + glucose/18 + BUN/2.8) and effective (2 × Na⁺ + glucose/18), entered as numbers, then classified
4. Cells: net water shift, judged on tonicity (acute shift before osmotic equilibration, then the new equilibrium); brain, including 24–48 h adaptation
5. Kidney (conserving or losing water; sodium avid or not; net effect: compensatory, maladaptive or primary driver)
6. Case summary

4 cases: diarrhea, SIADH, heart failure, HHS.
`index.html` is self-contained and works offline. Rebuild it from `src/` with `node tools/build.mjs` (needs esbuild).

## Hosting
GitHub Pages (Settings → Pages → Deploy from branch `main`, `/ (root)`).
`bedside/` holds a redirect so older links still open the activity. `_config.yml` keeps `archive/` and `src/` off the published site.

## Model
- Baseline 42 L total body water: ICF 28 L, ECF 14 L, 290 mOsm/kg
- Effective osmoles (Na⁺ salts, glucose) stay in the ECF; ICF solute is fixed; urea crosses membranes freely
- Directions of change have been checked for every case and treatment

## Archive (not published)
- `archive/explorer/` — the corrected fluid-type Explorer (gain or lose isotonic, hypotonic or hypertonic fluid; before/after water shift; three-question walkthrough)
- `archive/Darrow Yannet fluid-balance-dashboard- cc commons.tsx` — the original 2024 dashboard; see `archive/README.md`

## License
Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License
- Attribution required to Ian Murray
- Non-commercial use only
- Educational use permitted
- Share-alike requirement for derivative works

## Contact
Author: Ian Victor Joseph Murray
Email: imurra@yahoo.com
