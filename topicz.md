# OzoneNews | Exclusive Article Roadmap (`topicz.md`)

**Last updated:** December 28, 2026 (2027 New Year Slate)  
**Registry:** 214+ published entries (`master` live)  
**Author:** Max DeLeonardis (Founder & Publisher)

> Format: `- [ ] **Exclusive Article Title** \`[Topic]\` — Target Publish: YYYY-MM-DD`

---

## 1. Starbase, Texas & 2027 Starship Operations

- [x] **Inside Texas's Space Boom: Starbase, Starfactory, and $450M in Grants** `[Texas Space Program]` — Target Publish: 2026-12-29 *(Written: Dec. 28)*
- [ ] **Inside Starbase's Second Orbital Launch Pad: How Pad B Changes SpaceX's Texas Flight Cadence in 2027** `[Starbase Texas]` — Target Publish: 2026-12-30
- [ ] **How Starbase Became Texas's Newest Space City: Governance, Infrastructure, and 2027 Flight Expansion** `[Starbase Texas]` — Target Publish: 2027-01-02
- [ ] **From Boca Chica to LC-39A: Comparing SpaceX's Texas Starbase Operations With Florida's 2027 Starship Pad** `[SpaceX Starship]` — Target Publish: 2027-01-04
- [ ] **Artemis III Tanking Test Countdown: What NASA's Jan. 6 Pad 39B Cryogenic Test Means for 2027** `[Artemis 2027]` — Target Publish: 2027-01-05

---

## 2. The Space Program Coming to Texas

- [ ] **Houston Spaceport and Ellington Field: Inside Axiom Space, Intuitive Machines, and Lunar Infrastructure Built in Texas** `[Texas Space Program]` — Target Publish: 2026-12-31
- [ ] **McGregor, Van Horn, and Cedar Park: The Quiet Texas Triangle Powering SpaceX, Blue Origin, and Firefly Aerospace** `[Texas Space Program]` — Target Publish: 2027-01-03
- [ ] **Why NASA's Commercial Moon Base and Artemis Hardware Supply Chain Increasingly Runs Through Texas** `[Texas Space Program]` — Target Publish: 2027-01-06

---

## 3. The Terafactory & Starfactory (Industrial Space & AI Scale)

- [ ] **Inside SpaceX's Starfactory and the Terafactory Vision: Building Rockets and Orbital Compute at Automotive Scale** `[Terafactory]` — Target Publish: 2027-01-01
- [ ] **The Terafactory Blueprint: How Gigawatt-Scale Texas Manufacturing Aims to Feed Starlink V3 and Orbital AI Constellations** `[Terafactory]` — Target Publish: 2027-01-07
- [ ] **Starfactory vs. Legacy Aerospace Assembly: Why Vertical Steel Integration Cuts Starship Production Time by Orders of Magnitude** `[Starfactory]` — Target Publish: 2027-01-08
- [ ] **Powering the Terafactory Era: Grid, Cryogenic Propellant, and Methane Supply Chains Across South Texas** `[Terafactory]` — Target Publish: 2027-01-10

---

## 4. Living Space & 2027 Astrobiology Frontiers

- [ ] **JWST Spots Promising Exomoon Candidates in the Orion Nebula, Expanding the 2027 Hunt for Habitable Worlds** `[Exomoons / JWST]` — Target Publish: 2026-12-30
- [ ] **Perseverance Confirms Complex Organic Carbon in Mars' Bright Angel Formation: What It Proves and What Remains Open** `[Mars Organics]` — Target Publish: 2027-01-02
- [ ] **K2-18b and the DMS Biosignature Debate: Inside the 3-Sigma Fight Over Signs of Life 124 Light-Years Away** `[Exoplanet Biosignatures]` — Target Publish: 2027-01-05
- [ ] **Webb Probes Population III First Stars: Tracing the Pristine Hydrogen-Helium Forges That Made Rocky Planets Possible** `[Population III Stars]` — Target Publish: 2027-01-09

---

## 5. AI Data Centers, Chip Manufacturing & TeraFab (2027)

- [ ] **Inside TeraFab: How Tesla, SpaceX, and Intel Are Building a $16.8B Texas Chipmaking Ecosystem** `[TeraFab / Chip Fabs]` — Target Publish: 2026-12-30 *(Next to write)*
- [ ] **Austin to Grimes County: Inside TeraFab's May 2027 SRAM Test-Chip Milestone and Q3 2028 Ramp** `[TeraFab / Chip Fabs]` — Target Publish: 2027-01-01
- [ ] **Texas's 1-Gigawatt AI Data Center Crunch: ERCOT Power-First Campuses, Gas Co-Location, and Curtailment Rules** `[AI Data Centers]` — Target Publish: 2027-01-03
- [ ] **From Taylor to Sherman: How Samsung and Texas Instruments Turned Texas Into a Semiconductor & Liquid-Cooling Hub** `[Chip Manufacturing]` — Target Publish: 2027-01-05
- [ ] **120 kW+ Per Rack: Why Direct-to-Chip Liquid Cooling and Reclaimed Water Define 2027 AI Data Centers** `[AI Data Centers]` — Target Publish: 2027-01-07

---

## 6. Publishing & Thumbnail Workflow (Every Article)

1. Write & validate via `npm run writer -- --input <payload.json>` (OStandard + GEO Gate >= 90, zero em/en dashes, 4+ internal links, primary sources).
2. Generate 16:9 text-free editorial artwork via `image-generator` (Nano Banana) and upload to Supabase Storage `media/thumbnails/<slug>/hero.jpg`.
3. Wire `hero_image.src` + `thumbnail_src: "/api/og?slug=<slug>"` so `/api/og` composites Satori `layout=cinematic`.
4. Sync registry (`npm run wiki:sync -- --write`), verify `npm run build`, and push to `master`.
