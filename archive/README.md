# Archive

`Darrow Yannett fluid-balance-dashboard- cc commons.tsx` is the original 2024 version, kept for reference.

It was replaced in October 2026 because two cases moved water the wrong way:
- Loss of hypotonic fluid (e.g., sweating) lowered osmolarity and swelled cells; it should raise osmolarity and shrink cells.
- Loss of hypertonic fluid (e.g., adrenal insufficiency) raised osmolarity and shrank cells; it should lower osmolarity and swell cells.

It also used fixed 75/25 volume splits rather than mass balance.

`explorer/` is the corrected replacement for that dashboard (mass balance, before/after water shift). It is kept here, unpublished, now that `bedside/` is the public page.

`bedside-2026-11-06/` is the bedside activity as it was before the staged water-shift changes of 6 Nov 2026 (ECF changes first, then water moves; two-stage treatment; phone layout). Open its `index.html` locally to run it.

`bedside-2026-11-06-treatment/` is the version with treatment, the mechanism question and the reason question, replaced the same evening by the version without treatment.

`bedside-2026-11-23/` is the version reviewed by a clinician in November 2026 (danger step, tonicity, "read backward" card), replaced by the revision that opens with the purpose, gives each diagnosis, uses serum osmolality and groups simultaneous causal-chain links. The revision also removed the one-page card and the four optional cases (marathon, Addison's, elderly dehydration, lithium DI); both remain in `bedside-2026-11-23/`.

`bedside-2026-11-30-before-four-case-review/` is the version reviewed in the four-case review of 30 Nov 2026 (one osmolality value, binary kidney response, liter values shown, diagram tap-zone defect), replaced by the revision logged in `CHANGELOG.md` under 2026-11-30.

Nothing in `archive/` is published to GitHub Pages (see `_config.yml`).
