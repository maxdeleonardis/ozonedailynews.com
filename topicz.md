# OzoneNews | Exclusive Article Roadmap (`topicz.md`)

**Last updated:** December 20, 2026  
**Registry:** 212+ published entries (`master` live)  
**Author:** Max DeLeonardis (Founder & Publisher)

> Format: `- [ ] **Exclusive Article Title** \`[Topic]\` — Target Publish: YYYY-MM-DD`

---

## 1. Starbase, Texas & Starship Operations

- [ ] **Starship Flight 16 Scrubbed at T-20 Minutes: Ground Propellant Leak Resets Double-Catch Window to Dec. 21** `[Starbase Texas]` — Target Publish: 2026-12-21
- [ ] **Inside Starbase's Second Orbital Launch Pad: How Pad B Changes SpaceX's Texas Flight Cadence in 2027** `[Starbase Texas]` — Target Publish: 2026-12-22
- [ ] **How Starbase Became Texas's Newest Space City: Governance, Infrastructure, and FAA Flight Cap Expansion** `[Starbase Texas]` — Target Publish: 2026-12-23
- [ ] **From Boca Chica to LC-39A: Comparing SpaceX's Texas Starbase Operations With Florida's Starship Pad** `[SpaceX Starship]` — Target Publish: 2026-12-24

---

## 2. The Space Program Coming to Texas

- [ ] **Texas Space Commission's $150M+ Exploration Push: How Texas Is Competing With Florida and California for Orbital Dominance** `[Texas Space Program]` — Target Publish: 2026-12-22
- [ ] **Houston Spaceport and Ellington Field: Inside Axiom Space, Intuitive Machines, and Lunar Infrastructure Built in Texas** `[Texas Space Program]` — Target Publish: 2026-12-23
- [ ] **McGregor, Van Horn, and Cedar Park: The Quiet Texas Triangle Powering SpaceX, Blue Origin, and Firefly Aerospace** `[Texas Space Program]` — Target Publish: 2026-12-25
- [ ] **Why NASA's Commercial Moon Base and Artemis Hardware Supply Chain Increasingly Runs Through Texas** `[Texas Space Program]` — Target Publish: 2026-12-26

---

## 3. The Terafactory & Starfactory (Industrial Space & AI Scale)

- [ ] **Inside SpaceX's Starfactory and the Terafactory Vision: Building Rockets and Orbital Compute at Automotive Scale** `[Terafactory]` — Target Publish: 2026-12-24
- [ ] **The Terafactory Blueprint: How Gigawatt-Scale Texas Manufacturing Aims to Feed Starlink V3 and Orbital AI Constellations** `[Terafactory]` — Target Publish: 2026-12-26
- [ ] **Starfactory vs. Legacy Aerospace Assembly: Why Vertical Steel Integration Cuts Starship Production Time by Orders of Magnitude** `[Starfactory]` — Target Publish: 2026-12-27
- [ ] **Powering the Terafactory Era: Grid, Cryogenic Propellant, and Methane Supply Chains Across South Texas** `[Terafactory]` — Target Publish: 2026-12-28

---

## 4. Living Space & Astrobiology Frontiers

- [ ] **JWST Spots Promising Exomoon Candidates in the Orion Nebula, Expanding the Hunt for Habitable Worlds** `[Exomoons / JWST]` — Target Publish: 2026-12-21
- [ ] **Perseverance Confirms Complex Organic Carbon in Mars' Bright Angel Formation: What It Proves and What Remains Open** `[Mars Organics]` — Target Publish: 2026-12-22
- [ ] **K2-18b and the DMS Biosignature Debate: Inside the 3-Sigma Fight Over Signs of Life 124 Light-Years Away** `[Exoplanet Biosignatures]` — Target Publish: 2026-12-25
- [ ] **Webb Probes Population III First Stars: Tracing the Pristine Hydrogen-Helium Forges That Made Rocky Planets Possible** `[Population III Stars]` — Target Publish: 2026-12-27

---

## 5. Publishing & Thumbnail Workflow (Every Article)

1. Write & validate via `npm run writer -- --input <payload.json>` (OStandard + GEO Gate >= 90, zero em/en dashes, 4+ internal links, primary sources).
2. Generate 16:9 text-free editorial artwork via `image-generator` (Nano Banana) and upload to Supabase Storage `media/thumbnails/<slug>/hero.jpg`.
3. Wire `hero_image.src` + `thumbnail_src: "/api/og?slug=<slug>"` so `/api/og` composites Satori `layout=cinematic`.
4. Sync registry (`npm run wiki:sync -- --write`), verify `npm run build`, and push to `master`.
