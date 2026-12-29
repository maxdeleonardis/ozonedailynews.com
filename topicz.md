# OzoneNews | Exclusive Article Roadmap (`topicz.md`)

**Last updated:** December 28, 2026 (2027 New Year Slate)  
**Registry:** 215+ published entries (`master` live)  
**Author:** Max DeLeonardis (Founder & Publisher)  
**Editorial Lens:** Data centers, chip fabs, and TeraFab are always written from an **Earth, Watershed, Energy/Climate, and `Ozone Health` perspective** (pure business/capex goes on `obsidianpaper.com`).  
**Title Rule:** Bold, high-CTR H1 hook (`<= 70` chars) paired with a strictly accurate, keyword-rich `metadata.title` (`<= 60` chars), while the body delivers the balanced primary-source truth.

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

## 5. AI Data Centers, Chip Fabs & TeraFab — Earth & Ozone Health Lens (2027)

- [ ] **TeraFab's Water, Power & PFAS Footprint: How Texas's $16.8B Chip Fab Strains the Grid** `[Earth / Ozone Health]` — Target Publish: 2026-12-30 *(Meta: `TeraFab Texas Chip Fab: Water, Power & PFAS Impact`)*
- [ ] **Grimes County and Austin Aquifers Under the Microscope: The Hydrological Math Behind Next-Gen Texas Wafer Fabs** `[Earth / Water]` — Target Publish: 2027-01-01
- [ ] **Behind-the-Meter Gas vs. Battery Storage: How 1-Gigawatt Texas AI Data Centers Affect Air Quality and ERCOT Emissions** `[Climate / Ozone Health]` — Target Publish: 2027-01-03
- [ ] **Reclaimed Water and Closed-Loop Liquid Cooling: How Taylor and Sherman Fabs Are Redesigning Industrial Heat Rejection** `[Earth / Engineering]` — Target Publish: 2027-01-05
- [ ] **Inside Cleanroom Chemistry: PFAS Phase-Outs, Fluorinated Gases, and Watershed Safeguards in 2027 Chip Manufacturing** `[Ozone Health / Chemistry]` — Target Publish: 2027-01-07

---

## 6. Ozone Health (New Science & Public Health Desk)

- [x] **Holiday Tripledemic: Flu, COVID-19, and RSV Surge Across U.S.** `[Ozone Health]` — Target Publish: 2026-12-28 *(Written: Dec. 28)*
- [ ] **Inside Winter 2027 Wastewater Surveillance: How Early RNA Tracking Spots Respiratory Surges Before Hospitals Fill** `[Ozone Health]` — Target Publish: 2027-01-02
- [ ] **Indoor Air Science: How MERV 13 Filtration, CO2 Monitors, and Portable HEPA Units Cut Viral Aerosol Risk** `[Ozone Health]` — Target Publish: 2027-01-06
- [ ] **Circadian Immunity and Sleep Architecture: What Clinical Trials Show About 7–9 Hours and Viral Defense** `[Ozone Health]` — Target Publish: 2027-01-11

---

## 7. Animal Kingdom & Living Earth (Opportunistic Desk)

- [ ] **Cover breaking wildlife, marine biology, paleontology, and evolutionary genetics studies as they publish** `[Animal Kingdom]` — Target Publish: Ongoing

---

## 8. Publishing & Thumbnail Workflow (Every Article)

1. Write & validate via `npm run writer -- --input <payload.json>` (OStandard + GEO Gate >= 90, zero em/en dashes, 4+ internal links, primary sources).
2. Generate 16:9 text-free editorial artwork via `image-generator` (Nano Banana) and upload to Supabase Storage `media/thumbnails/<slug>/hero.jpg`.
3. Wire `hero_image.src` + `thumbnail_src: "/api/og?slug=<slug>"` so `/api/og` composites Satori `layout=cinematic`.
4. Sync registry (`npm run wiki:sync -- --write`), verify `npm run build`, and push to `master`.
