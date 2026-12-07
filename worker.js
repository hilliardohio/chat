/**
 * Hilliard Assistant — Cloudflare Worker backend
 *
 * Holds the Claude API key server-side so the public chat page never sees it.
 * Also serves a password-protected /admin page (enter key, customize topics,
 * edit the knowledge base, view/download the central Q&A log).
 *
 * SETUP (see SETUP.md): create a Worker, paste this file, add a KV namespace
 * binding named KV, and a secret named ADMIN_PASSWORD. Optional env vars:
 *   ALLOWED_ORIGIN      e.g. "https://yourname.github.io"  (default: *)
 *   GLOBAL_DAILY_LIMIT  max chat requests/day, default 500
 *   IP_HOURLY_LIMIT     per-visitor hourly cap, default 30
 *   OPENGOV_API_KEY     OpenGov Permitting & Licensing integration key (secret).
 *                       When set, zoning letters include the property's real
 *                       permit history pulled live from OpenGov. When absent or
 *                       invalid, letters fall back to the portal search link.
 *                       Generate at developer.opengov.com → Integrations →
 *                       API Key tab, with read access to Records and Locations.
 */

const DEFAULT_MODEL = 'claude-sonnet-5';
const MAX_TOKENS = 2600; // headroom so a full zoning letter is never cut off mid-sentence

/* ---------------- knowledge base (editable later in /admin) ---------------- */
const DEFAULT_KB = "CITY OF HILLIARD, OHIO — KNOWLEDGE BASE (compiled Aug 25, 2026 from hilliardohio.gov and the Hilliard Code of Ordinances on Municode, Supplement 10, codified through Ord. 25-28, Oct 27, 2025)\n\n== CONTACT & BASICS ==\nCity Hall/Administration: 3800 Municipal Way, Hilliard, OH 43026 — (614) 876-7361. Business hours approx. 8am–5pm weekdays.\nWebsite: hilliardohio.gov. General questions: \"Ask Us\" form at hilliardohio.gov/contact-the-city/ (~48-hr response).\nService requests (potholes, chipper, signs, etc.): Hilliard Helps / Hilliard 311 — hilliardohio.gov/hilliardhelps/, (614) 876-7361 ext. 311.\nPolice: 5171 Northwest Parkway. Emergency 911; NON-EMERGENCY (614) 876-7321 (24/7). Records: (614) 876-2429, hpdrecordsunit@hilliardohio.gov.\nFire: provided by NORWICH TOWNSHIP (not the City) — 5181 Northwest Parkway, (614) 876-7694.\nMayor's Court: 5171 Northwest Parkway, Wednesdays 8am; Clerk (614) 334-2348; pay tickets at ohioticketpayments.com/Hilliard/DocketSearch.php.\nThe Well (rec & wellness campus): 3993 Cosgray Rd, (614) 876-5200.\nCity Code: library.municode.com/oh/hilliard/codes/code_of_ordinances.\n\n== GOVERNMENT ==\nHilliard has a COUNCIL–MANAGER government — NO elected mayor. Seven at-large council members appoint a City Manager.\nCity Manager: Joshua Rauch (sworn in April 20, 2026).\nCouncil: Emily Cole (President), Tina Cottone (VP), Greg Betts, Kathy Parker-Jones, Nadia Atway Rasul, Andy Teater, Cynthia Vermillion. Contact: CityCouncil@hilliardohio.gov. Clerk of Council: Diane Werbrich, (614) 334-2365.\nRegular Council meetings: 6pm, 2nd & 4th Mondays, Council Chambers, 3800 Municipal Way (time changed from 7pm effective Aug 25, 2026). Agendas/minutes: hilliardohio.civicweb.net/Portal/. The assistant can pull any board's current agenda items, packet and minutes live from that portal with the lookup_meeting_agenda tool. Board of Zoning Appeals: 6pm, 3rd Thursday monthly. Planning & Zoning Commission: 2nd Thursday monthly. Speakers sign in with the Clerk; 3 minutes each.\nBoards/commissions: Planning & Zoning Commission, Board of Zoning Appeals, Environmental Sustainability, Public Arts, Shade Tree, Records Commission, and others.\n\n== TRASH, RECYCLING & YARD WASTE ==\nProvider: Local Waste Services (LWS) under city contract. Trash, recycling AND yard waste all collected EVERY TUESDAY citywide.\nHoliday rule: holiday on Sun/Mon/Tue pushes pickup to Wednesday; Saturday holidays cause no delay.\nContainers out by 7am at end of driveway (not in the street), max 50 lbs. By code (Ch. 975): set out no earlier than 5pm the day before; bring in by 9am the morning after; store containers behind the house or not forward of the front face of the dwelling.\nBins: blue recycling + green/gray trash (65-gal standard). Larger 90-gal recycling bin FREE from LWS (614-409-9375); larger trash bin $65 via City (614-334-1209).\nBilling: quarterly by LWS; pay at localwasteservices.com; unpaid bills can become a property lien. Senior (65+) discount: 10% (Ch. 975.06) — apply through LWS, info@localwasteservices.com.\nMissed pickup: LWS (614) 409-9375 option 2, within 24 hours. City trash line: (614) 334-1209.\nBulk items: with regular trash at curb; upholstered items (mattresses/box springs/furniture) MUST be wrapped in plastic. Large pickups scheduled via LWS.\nRecyclables loose, never bagged. Guidance: recycleright.org, swaco.org.\nYard waste: Tuesdays Mar 1–Nov 30, in brown paper bags or rigid containers with free yard-waste stickers (get at 3800 Municipal Way). Bundles max 4ft x 2ft, branches ≤2in diameter, ≤50 lbs. Christmas trees collected bare.\nChipper (City, on-demand): limbs over 4 ft long/4 in diameter; Mondays mid-April–late Sept; request via Hilliard Helps by 2:30pm the prior Friday.\nComposting: GoZero program. Styrofoam recycling available — see hilliardohio.gov.\n\n== WATER, SEWER & UTILITIES ==\nThe City does NOT provide water/sewer. COLUMBUS Division of Water serves Hilliard: start/stop service & billing (614) 645-3111 or columbus.gov utilities pages.\nStorm/sanitary sewer infrastructure inside the city: Hilliard Engineering; issues → Hilliard 311.\nElectric: AEP Ohio (lines/outages); city electric aggregation supplied by Dynegy (hilliardohio.gov/aggregation/). Gas: Columbia Gas of Ohio.\nCall OUPS (oups.org) at least 48 hrs before digging.\n\n== INCOME TAX ==\nRate: 2.5% (since Jan 1, 2022). ALL residents 18+ must file a city return every year by April 15 — even if nothing is owed — EXCEPT seniors with no earned income. Filed through RITA (ritaohio.com); checks payable to RITA.\nFull credit for tax paid to a work city, up to 2.5%. Retirement income, unemployment not taxed.\nCity Income Tax Division: (614) 876-7361 ext. 778, Tax1@hilliardohio.gov.\nPROPERTY taxes: Franklin County Auditor (614) 525-4663 — not the City.\n\n== PERMITS, BUILDING & CONTRACTORS ==\nApply and pay ONLINE via the OpenGov portal: hilliardoh.viewpointcloud.com (a.k.a. hilliardoh.portal.opengov.com). An application is NOT a permit — wait for issuance before building.\nPermits required for (examples): decks, sheds, fences, basement finishes, additions, roofs, driveways, patios, pools, hot tubs, electrical, plumbing, furnace replacement, siding.\nReview: about 2 weeks typical; most permits valid 1 year. Contact: Building@hilliardohio.gov.\nCODES IN FORCE: commercial/industrial/multi-family construction follows the 2024 Ohio Building Code (OBC, Ohio Administrative Code 4101:1, based on the 2021 IBC with Ohio amendments) plus the Ohio Mechanical, Plumbing and Fire codes; one-, two- and three-family dwellings follow the 2019 Residential Code of Ohio (RCO, based on the 2018 IRC; OAC 4101:8). Hilliard's Building Standards Division is a State-certified building department and is the authority having jurisdiction. The assistant can look up OBC and RCO sections with lookup_building_code; browse the OBC at up.codes/viewer/ohio/ibc-2021, the RCO at up.codes/viewer/ohio/irc-2018 or the official text at codes.ohio.gov/ohio-administrative-code/4101:1.\nAll contractors must be REGISTERED with the Building Department. Homeowners may do their own work on their own residence (not rentals) — permits/inspections still required.\nZoning applications (zoning certificate, sign permit, fence permit, BZA, zoning verification letter): Planning Division, Planning1@hilliardohio.gov, OpenGov portal.\nReport a code/zoning violation: hilliardohio.gov/report-a-code-violation/.\nSidewalk repair: adjacent property owner's responsibility (City repairs curb ramps and damage from city-tree roots).\n\n== CITY CODE HIGHLIGHTS (cite section numbers) ==\nPARKING: No vehicle parked on any street more than 72 continuous hours (§351.14). Commercial vehicles max 1 hr on street; RVs/trailers max 2 hrs on street (§351.22), delivery/loading excepted. No general citywide overnight parking ban — but obey posted signs and permit districts (§§351.23–.24). Snow emergency (declared when 3+ inches forecast): no parking on designated snow-emergency streets, vehicles may be towed (Ch. 352).\nNOISE: Quiet hours 10pm–7am (§531.02) — no loudspeakers, loading, or powered lawn/garden equipment that disturbs neighbors (snow-removal equipment exempt). Residential sound limits roughly 60 dBA day / 50 dBA night (§531.03). CONSTRUCTION: no exterior construction work on Sundays or between 7pm and 7:30am (§509.08).\nANIMALS: Max 4 dogs/cats total per household (excl. under 4 months) (§505.06). Dogs must be confined/leashed or under reasonable control (§505.02); annual dog license via Franklin County (§505.09). CHICKENS (§1121.08): only in R-R, R-1, R-2, PUD, HCD districts; lots UNDER 0.5 acre → NOT allowed; 0.5–2.99 acres → up to 6; coop rear yard only, 15 ft from property lines; zoning certificate + fence permit required. Roosters/ducks only on 1+ acre. Beekeeping per §1121.09 (flyway barrier rules). Livestock only in R-R on 3+ acres (§1121.07).\nGRASS/WEEDS: max 6 inches (§1303.02, Ch. 917). 5-day notice to cut; City may mow and assess costs as a tax lien; min $250 fine (§917.99).\nJUNK VEHICLES: inoperable vehicles/equipment may not sit outside an enclosed building more than 48 hours (§1121.05).\nFENCES (§1121.02(d)): PERMIT REQUIRED. No front-yard fences (invisible fences excepted; limited corner-lot exception). Max 6 ft side/rear; chain-link max 4 ft in residential. Neutral colors; finished side out; no barbed wire/stockade/electric/scrap materials. Pools must be fenced (4–6 ft, self-latching gate) or have a locking safety cover.\nSHEDS/ACCESSORY BUILDINGS (§1121.02(b)): rear yard only; ≥6 ft from rear and ≥3 ft from side lot lines; max 14 ft tall; max 50% of the home's floor area or 900 sq ft, whichever is less; ≤30% of required rear yard.\nSIGNS (Ch. 1129): NO signs in any public right-of-way, on utility poles, street signs, trees, or public property. Garage/yard-sale signs allowed without permit on private property only. Real-estate signs: one, max 8 sq ft, 4 ft high, removed within 7 days of closing. No separate political-sign rules — same content-neutral rules apply (keep on private property, out of right-of-way).\nGARAGE SALES (Ch. 727): max 2 per residence per 12 months, max 3 consecutive days; hours 9am–8pm (Apr–Sep) / 9am–6pm (Oct–Mar).\nFIREWORKS (Ch. 1519): discharge of consumer fireworks is PROHIBITED citywide (Hilliard opted out of Ohio's holiday-discharge default). Licensed public exhibitions only. First-degree misdemeanor, fine up to $1,000.\nCURFEW (Ch. 539): under 12 — darkness to dawn; under 18 — midnight to 6am. Exceptions: with parent/guardian, parent-directed errand, work travel, newspaper delivery.\nHOME OCCUPATIONS (§1121.06(e)): permit from Planning Director required; business entirely inside the dwelling; residents only; max 25% of floor area or 250 sq ft; no on-site retail sales; no exterior evidence except one 2-sq-ft non-illuminated sign.\nSIDEWALK SNOW: abutting property owners are responsible for clearing snow and ice from sidewalks/paths next to their property (§909.02(i)).\nTRASH STORAGE: solid waste kept max 14 days (§975.02); container set-out/bring-in rules in §975.05 (see trash section).\nZONING DISTRICTS (§1104.01): 16 districts — R-R, R-1, R-2, R-3, R-4 residential; B-1–B-4 business; M-1, M-2 industrial; S-1, HCD, OH-MD, OH-RD special; PUD planned.\n\n== ZONING DISTRICT STANDARDS (Chs. 1109–1117; use with the lookup_zoning tool for address questions) ==\nEvery district is also subject to Ch. 1121 general provisions (accessory buildings, fences, home occupations, chickens), Ch. 1123 conditional uses, Ch. 1127 parking, Ch. 1129 signs. \"P\"=permitted, \"C\"=conditional use (needs approval).\nR-R Rural Residential: large-lot single-family without public utilities; farms/stables C. Min lot 100,000 sq ft / 150 ft wide; height 35 ft; setbacks front 40 / side 15 (35 total) / rear 40; coverage 25%. Only district allowing agricultural animal uses broadly.\nR-1 Low Density: single-family P; schools/worship/B&B C. Min lot 13,500 sq ft / 90 ft (30,000 sq ft if no public water/sewer); height 35; front 35 / side 12 (30 total) / rear 40; coverage 30%.\nR-2 Low/Medium Density: single-family P. Min lot 11,200 sq ft / 80 ft; height 35; front 25 for the dwelling BUT garages must sit back 35 ft (unique to R-2); side 10 (20 total) / rear 35; coverage 30%.\nR-3 Moderate Density: single-family P; two-family, townhouses, CCRC, day care center C. Min lot 10,000 sq ft / 70 ft (two-family 6,000 sq ft/unit); height 35; front 30 / side 10 (20 total) / rear 30; coverage 35%.\nR-4 High Density: detached/attached/multi-family P. Min lot 6,000 sq ft / 60 ft; multi-family max 14 units/acre; height 35 (up to 70 with extra setbacks); front 30 / side 8 (16 total) / rear 30; coverage 35%.\nB-1 Neighborhood Business: small-scale convenience retail/services, small restaurants (<2,000 sq ft, no drive-thru), offices, banks P; bars, general retail, drive-thrus C. Min lot 7,500 sq ft / 60 ft; height 35; front 30 / side 0 / rear 20.\nB-2 Community Business: general retail, restaurants, bars, hotels, offices P; vehicle sales/repair, drive-thru restaurants, outdoor storage C. Min lot 1 acre / 200 ft; height 35; parking 20 / building 50 front; side 20 / rear 30.\nB-3 Office/Institutional: offices, medical, labs, data centers, restaurants P; hospitals, colleges C; most retail excluded. Min lot 1 acre / 200 ft; height 45; building front 50; side 20 / rear 30.\nB-4 I-270 Corridor: offices, hotels, restaurants, retail <15,000 sq ft P; residential, grocery, drive-thrus C. Min lot 1 acre / 200 ft; height 70; building front 60 / side 30 / rear 30 (+1 ft setback per ft above 45 ft height).\nM-1 Restricted Industrial: light manufacturing, offices, research, data centers P; breweries, warehouses, self-storage, outdoor storage C. Min lot 1 acre / 100 ft; height 45; building front 50 / side 20 / rear 40; coverage 30%.\nM-2 General Industrial: manufacturing, warehouses/distribution P; chemical plants, truck repair, recycling C. Min lot 2 acres / 200 ft; height 45; building front 50 / side 30 / rear 40; coverage 50%.\nS-1 Support Facilities: parks, schools, worship, government, libraries (mostly C); no dwellings. Min lot 3 acres / 250 ft; height 45; building front 60 / side 50 (100 total) / rear 60; coverage 20%.\nHCD Hilliard Conservation District (Big Darby watershed): conservation development; min tract 20 acres, no min lot size, 70% permanent open space; standards set by development-plan review; height 35.\nOH-MD Old Hilliard Mixed Use (downtown): retail, restaurants, bars, offices, dwellings P. No min lot; height 52 ft; build-to zone 0–10 ft front; parking behind buildings. Exterior changes need P&Z design review (§1115.05); fences max 30 inches downtown.\nOH-RD Old Hilliard Residential: small-lot housing near downtown; all dwelling types P. Min lot 7,000 sq ft / 50 ft; height 35; front build-to 0–25 ft; side 5 (12 total) / rear 25. Exterior modifications need P&Z review.\nCOMMUNITY DEVELOPMENT DISTRICTS (Chapter 1116 — adopted by Ordinance 25-17, July 14, 2025; amended by Ordinance 26-07, March 23, 2026; not yet codified on Municode, so the governing text is the ordinance itself: https://library.municode.com/oh/hilliard/ordinances/code_of_ordinances?nodeId=1369718). These form-based districts implement the 2023 Hilliard Community Plan and are newer than the Chapter 1109–1117 districts above. They are: DE Big Darby Employment District (§1116.07), and the I-270 Corridor (I) District (§1116.08) with its subdistricts I-1 Natural, I-3 Suburban, I-6 Urban Core, I-FE Flex Employment, I-MR Mill Run, and Civic. Chapter 1116 also contains shared design standards and guidelines (§1116.02), building typologies (§1116.03), frontage typologies (§1116.04), open space typologies (§1116.05), and green parking typologies (§1116.06). Standards are set by building/frontage form rather than a conventional setback table; review is through Site Plan Review (Ch. 1131), except Big Darby Employment which follows §1116.07(h). For property-specific standards in these districts, refer the resident to the Planning Division.\nPUD Planned Unit Development: NEGOTIATED district — no fixed standards table. Each PUD is governed by its own Council-approved development text/plan (deviations from baseline district standards allowed). Pre-2014 PUDs keep their original approved plans. For any property in a PUD: the resident must check that PUD's approved text — the GIS lookup often returns a link to it; otherwise contact Planning (Planning1@hilliardohio.gov).\n\n== SNOW, STREETS & LEAVES ==\nSnowplow priority: 1) major arteries 2) minor arterials 3) residential streets (usually unsalted) 4) cul-de-sacs 5) lots/paths. Track plows live: SnowPaths — portal.snowpaths.com/public/983278/983279.\nDon't shovel snow into streets or around hydrants. Potholes/street lights: report via Hilliard 311.\nLeaf collection (curbside vacuum): Oct–Dec by color-coded quadrant (2026: Oct 20–Dec 19). Rake to the TREE LAWN (never the street) by 7am Monday of your zone's week. Bagged leaves also OK with Tuesday yard waste through Nov 30. Street sweeping roughly monthly (not winter).\n\n== PARKS & RECREATION ==\nThe Well: 3993 Cosgray Rd — fitness floor, indoor aquatics, gyms, indoor track, teaching kitchen, The Depot teen space; memberships & day passes; partner OSU Wexner Medical Center. (614) 876-5200.\nTwo outdoor pools: Hilliard Family Aquatic Center and Clyde \"Butch\" Seidle Community Pool — one pass valid at both; passes go on sale each January; prices at hilliardohio.gov/pools-passes/.\nNearly 27 parks incl. Roger A. Reynolds Municipal Park (shelter rentals $100/day, $50 nonprofit), Hilliard's Station Park (7-mile Heritage Trail trailhead), First Responders Park, Weaver Park.\nProgram registration: webtrac.hilliardohio.gov (RecTrac/WebTrac; also mobile app). The assistant can search the live program catalog with the search_programs tool — classes, swim lessons, camps, leagues, fitness, HSC 55+ — and give direct registration links. Browse by category: Aquatics, Art/Culture & Enrichment, Fitness & Wellness, Senior Center, Outdoor Adventure, Seasonal, Sports; or by age group (Preschool, Youth 6-12, Teen 13-17, Adult 18+, Senior 55+, Family, All Ages). Fees show a resident and a non-resident rate; residency rules are under \"Am I a resident?\" on WebTrac. Registration needs a free WebTrac account (Sign In / Register). Rentals: rentals@hilliardohio.gov, (614) 334-2580. 55+ programs (HSC 55+) at The Well; Hilliard Express senior transportation.\n\n== EVENTS ==\nAnnual: Independence Day Parade & Freedom Fest (July 4), Fall Festival (Sept 13, 2026), Heritage Day, Pumpkin Float, Beggar's Night/Trick-or-Treat (Oct 31 if Mon–Thu, else preceding Thursday; 2026: Oct 29, 6–8pm), Tree Lighting (Dec 6, 2026), Cram the Cruiser. Calendar: hilliardohio.gov/events/.\nDORA (outdoor drinks, Old Hilliard): 21+, daily noon–9pm (last call 8:30pm), designated cups from participating vendors only.\n\n== PROPERTY RECORDS & PERMIT LOOKUP (address-specific) ==\nPROPERTY DATA: The lookup_zoning tool returns Franklin County Auditor parcel data: owner, parcel size in acres, residence year built, last transfer date and price, property class, subdivision, homestead status. Cite it as Franklin County Auditor data. FULL property records (appraised value, property taxes, transfer history, photos, sketches): Franklin County Auditor property search — property.franklincountyauditor.com (search by address under 'Address' mode). Bulk/GIS property data: the Auditor's Data Library at auditor.franklincountyohio.gov/Auditor/FTP. Property tax questions: Franklin County Auditor (614) 525-4663 — NOT the City.\nPERMIT LOOKUP BY ADDRESS: Every active and historical permit issued for a Hilliard property can be viewed publicly at hilliardoh.portal.opengov.com/search — choose the 'Locations' tab, type the address, and select it; the property page lists all records (building, electrical, plumbing, HVAC, fence, sign, zoning applications, etc.) with their status. The assistant cannot pull these records directly; always give residents this link for permit-history questions.\nPERMIT APPLICATIONS & ZONING VERIFICATION: hilliardoh.portal.opengov.com is the City's permitting portal (OpenGov, formerly ViewPoint Cloud) — apply for permits, pay fees, track your own applications, schedule inspections, request zoning verification letters (Planning & Zoning category), and request addresses. Create a free account to apply. Directions and record-type categories are on the portal home page. Portal help: Building@hilliardohio.gov (building permits) or Planning1@hilliardohio.gov (zoning/planning).\n\n== PUBLIC RECORDS ==\nNo ID, writing, or reason required. Email publicrecords@hilliardohio.gov or Clerk of Council (614) 334-2365. Police records: hpdrecordsunit@hilliardohio.gov, (614) 876-2429, online form, or in person 24/7.\nCopies 5¢/page; emailed records free; no charge if under $20.\n\n== JOBS ==\nApply ONLY online: governmentjobs.com/careers/cityofhilliard. No residency requirement. Seasonal jobs (lifeguards, camps) via Rec & Parks. HR: (614) 334-1397. Police hiring: hilliardohio.gov/join-the-hpd-team/.\n\n== KNOWN LIMITS (be transparent about these) ==\nCurrent prices/fees (pool passes, Well memberships, permit fees, program fees) change — direct people to the live page or phone number instead of quoting numbers. Leaf-zone quadrant boundaries are on a PDF map on the leaf page. Fire/EMS is Norwich Township. Property tax is Franklin County. School questions → Hilliard City Schools district (separate from City).\n\n== SPECIFIC CITY WEBSITE PAGES (link residents to the EXACT page below, not the generic homepage) ==\nRecycling: hilliardohio.gov/recycling/\nComposting / food waste / GoZero: hilliardohio.gov/composting-program/\nTrash & recycling (overview): hilliardohio.gov/trash-recycling/\nYard waste: hilliardohio.gov/yard-waste/\nLeaf collection: hilliardohio.gov/leaf-collection/\nStyrofoam recycling: hilliardohio.gov/styrofoam-recycling/\nPool passes & pools: hilliardohio.gov/pools-passes/\nIncome tax (RITA): hilliardohio.gov/taxes/\nSnowplow tracking (SnowPaths): hilliardohio.gov/snowpaths/\nStreet maintenance: hilliardohio.gov/street-maintenance/\nSidewalk maintenance: hilliardohio.gov/sidewalk-maintenance/\nStreet trees / tree program: hilliardohio.gov/trees/\nReport a code violation (info page): hilliardohio.gov/report-a-code-violation/\nService requests (Hilliard Helps / 311): hilliardohio.gov/hilliardhelps/\nPlanning & zoning: hilliardohio.gov/planning-zoning/\nPlanning Division: hilliardohio.gov/planning-division/\nBuilding Standards Division: hilliardohio.gov/building-standards-division/\nBoard of Zoning Appeals: hilliardohio.gov/zoning-appeals/\nEngineering Division: hilliardohio.gov/engineering-division/\nStormwater management: hilliardohio.gov/stormwater-management/\nSanitary sewer & stormwater: hilliardohio.gov/sanitary-sewer-and-stormwater-systems/\nPolice: hilliardohio.gov/police/\nPolice online reporting: hilliardohio.gov/onlinereporting/\nMayor's Court: hilliardohio.gov/mayors-court/\nPublic records: hilliardohio.gov/public-records/\nPolice records: hilliardohio.gov/police-public-records/\nContact the City / Ask Us: hilliardohio.gov/contact-the-city/\nCity Council: hilliardohio.gov/city-council/\nAgendas & minutes: hilliardohio.gov/agendas-minutes/\nBoards & commissions: hilliardohio.gov/boards-commissions/\nJobs / hiring: hilliardohio.gov/hiring/\nPolice hiring: hilliardohio.gov/join-the-hpd-team/\nNewsletter signup: hilliardohio.gov/newsletter-signup/\nAnnual events: hilliardohio.gov/annual-events/\nFall Festival: hilliardohio.gov/fallfestival/\nDORA (outdoor drinks): hilliardohio.gov/dora/\nElectric aggregation: hilliardohio.gov/aggregation/\nSustainability: hilliardohio.gov/sustainability/\nCommunity garden: hilliardohio.gov/community-garden/\nForms & applications: hilliardohio.gov/forms-and-applications/\nRec program guide: hilliardohio.gov/program-guide/\nRec registration: webtrac.hilliardohio.gov\nVacation house check: hilliardohio.gov/vacation-house-check/\nSmart911: hilliardohio.gov/smart911/\nMosquito control: hilliardohio.gov/mosquitos/\nKeep Hilliard Beautiful: hilliardohio.gov/keep-hilliard-beautiful/\n\n== PERMIT & LICENSE APPLICATION LINKS (OpenGov portal — give the EXACT application URL below when a resident wants to apply or asks about a permit type; an application is NOT a permit, wait for issuance) ==\nBuilding Permit - Residential (decks, sheds/accessory over 200 sq ft, additions, remodels, detached garages, basement finishing): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6395\nBuilding Permit - Commercial: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6468\nCommercial Plan Review (step 1 before a commercial building permit): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6502\nElectrical Permit (includes residential solar panels): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6511\nHVAC / Refrigeration Permit (furnace/AC replacement): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6513\nGas Line Permit: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6514\nRoofing Permit (commercial re-roof only; not required for 1-3 family homes): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6515\nFire Protection System Permit (sprinklers, fire alarm, hood suppression): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6512\nCommercial Kitchen Hood Permit: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6510\nDemolition Permit: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6520\nTemporary Structure / Tent Permit: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6516\nCertificate of Occupancy (existing structures): https://hilliardoh.portal.opengov.com/categories/1079/record-types/6517\nPlumbing Permits — now handled by Franklin County Public Health: https://hilliardoh.portal.opengov.com/categories/1079/record-types/6559\nFence Permit (includes swimming pool fences): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6460\nSign Permit (permanent): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6389\nSign Permit - Temporary (banners, feather flags, A-frames, real estate/construction signs): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6544\nZoning Certificate (certificate of zoning compliance): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6383\nZoning Verification / Confirmation Letter (official ZVL): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6376\nBoard of Zoning Appeals Application (variances, conditional use, home occupation): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6469\nPlanning & Zoning Commission Application (rezoning, site plans, plats, lot splits): https://hilliardoh.portal.opengov.com/categories/1080/record-types/6481\nAddress Request: https://hilliardoh.portal.opengov.com/categories/1080/record-types/6535\nTemporary Storage Unit (POD) registration: https://hilliardoh.portal.opengov.com/categories/1080/record-types/6536\nHotel/Motel or Bed & Breakfast: https://hilliardoh.portal.opengov.com/categories/1080/record-types/6519\nMassage or Bath Establishment: https://hilliardoh.portal.opengov.com/categories/1080/record-types/6518\nCurb, Driveway Approach & Sidewalk Permit: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6392\nRight of Way Permit: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6342\nWater & Sewer Taps: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6523\nSewer/Water Lateral Replacement or Repair: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6489\nSpecial Flood Hazard Area Development Permit: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6500\nCivil / Site Plan Review: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6534\nSanitary Backflow Device Program: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6539\nHauling Permit: https://hilliardoh.portal.opengov.com/categories/1084/record-types/6546\nReport a Code Violation (file a complaint): https://hilliardoh.portal.opengov.com/categories/1078/record-types/6375\nGrass / Weed Complaint: https://hilliardoh.portal.opengov.com/categories/1078/record-types/6538\nContractor Registration: https://hilliardoh.portal.opengov.com/categories/1086/record-types/6371\nSolicitor & Peddler Permit: https://hilliardoh.portal.opengov.com/categories/1074/record-types/6487\nFood Truck / Cart Permit: https://hilliardoh.portal.opengov.com/categories/1074/record-types/6484\nNeighborhood Block Party / Street Closure Permit: https://hilliardoh.portal.opengov.com/categories/1074/record-types/6492\nEvent Permit: https://hilliardoh.portal.opengov.com/categories/1074/record-types/6540\nCharitable/Religious/Political Canvassing Registration: https://hilliardoh.portal.opengov.com/categories/1074/record-types/6496\nBrowse all permit categories: hilliardoh.portal.opengov.com\n\n== ENGINEERING DESIGN & CONSTRUCTION STANDARDS (for engineering / design / construction questions) ==\nThe City's Engineering Design and Construction Standards govern how public and private infrastructure must be designed and built in Hilliard — the reference used by engineers, developers, and contractors on development and capital projects. Full manual: https://hilliard.municipalcodeonline.com/book?type=designs#name=Engineering_Design_Manual\nThe standards include the Engineering Design Manual plus Engineering General Notes, Norwich Fire Regulations, Policies, Small Cell Design Guidelines, Standard Drawings, and Street Naming & Addressing Standards.\nEngineering Design Manual chapters: 1) Project Types & Plan Requirements; 2) Development Procedures & Submittal Requirements; 3) Construction & Material Specifications; 4) Roadway; 5) Sanitary Sewers; 6) Water Lines; 7) Stormwater; 8) Soil Erosion & Sedimentation Control; 9) Traffic Control Devices; 10) Lighting; 11) Green Infrastructure Improvements; 12) Landscape & Tree Standards.\nUse this for questions about engineering/design/construction standards — roadway & pavement design, sanitary sewer or water main design, stormwater management/detention, erosion & sediment control, traffic control devices, street lighting, green infrastructure, landscaping/tree requirements, development plan submittal requirements, standard construction drawings, and street naming/addressing. These are technical standards for design professionals; link the manual, name the relevant chapter, and refer detailed or project-specific questions to the Engineering Division (Development Services), hilliardohio.gov/engineering-division/ or (614) 876-7361.";

const DEFAULT_TOPICS = [
 {
  "id": "t1",
  "name": "Emergencies",
  "keywords": "emergency, house fire, ambulance, heart attack, overdose, break-in, burglary in progress, someone is hurt",
  "mode": "fixed",
  "body": "If this is an emergency, please call 911 right away.\n\nFor police non-emergencies, call the Hilliard Division of Police at (614) 876-7321 (answered 24/7). Fire and EMS in Hilliard are provided by Norwich Township Fire: (614) 876-7694.",
  "enabled": true
 },
 {
  "id": "t2",
  "name": "Legal advice guardrail",
  "keywords": "sue, lawsuit, lawyer, attorney, evict, eviction, custody, court case",
  "mode": "guide",
  "body": "The resident may be asking for legal advice. Provide factual information about city code or processes only, clearly state that the City cannot provide legal advice, and suggest consulting a licensed attorney. For Mayor's Court matters, share the Clerk of Court number (614) 334-2348.",
  "enabled": true
 },
 {
  "id": "t3",
  "name": "Prices and fees",
  "keywords": "cost, fee, price, how much, rate for",
  "mode": "guide",
  "body": "If the question involves current prices or fees (pool passes, memberships, permit fees, program costs), do not quote specific dollar amounts from memory. Direct the resident to the official page or phone number where current pricing is posted.",
  "enabled": true
 }
];

/* ---------------- tools ---------------- */
const TOOLS = [{
  name: 'lookup_zoning',
  description: "Look up the official zoning district AND property details for a Hilliard, Ohio location via the City's GIS and Franklin County Auditor parcel data. The location can be a street address OR a place/business/landmark name (e.g. 'Hilliard Kroger on Cemetery Rd', 'The Well', 'Hilliard City Hall') — the system geocodes names to their address automatically. Use ONLY when the resident names a SPECIFIC address, parcel number, subdivision, property, business, or landmark and asks about it: its zoning, allowed uses, building rules, lot size/acreage, owner, year built, last sale, property class, or subdivision. Do NOT call it for general zoning/code questions that name no place — it is a slow GIS query. Returns the matched parcel, zoning district (for PUDs: the name and a link to the governing development text), county property details, a zoning_map (static image + links to the live City zoning map), and an auditor_link to the parcel's page on the Franklin County Auditor site. If the address isn't in the City's parcel layer, the tool automatically searches Franklin County Auditor records county-wide (found_via tells you which source matched). If the input was a place name, the result includes resolved_place — mention the resolved street address so the resident can confirm it's the right property. Never guess a property's zoning or details — always use this tool.",
  input_schema: { type: 'object', properties: { address: { type: 'string', description: "A Hilliard street address (e.g. '3800 Municipal Way') OR a place/business/landmark name (e.g. 'Hilliard Kroger on Cemetery Rd'). Pass the resident's description as-is." } }, required: ['address'] }
}, {
  name: 'lookup_permits',
  description: "Retrieve the actual list of permits and records issued for a specific Hilliard property from the City's OpenGov Permitting & Licensing system. Use this ONLY when producing a zoning letter/summary, or when the resident explicitly wants the permit list for a specific address — and ONLY after you already have the confirmed matched address from a prior lookup_zoning call. Returns permit records (number, type, status, date), or an 'unavailable' flag when live lookup can't run (in which case fall back to the OpenGov portal search link).",
  input_schema: { type: 'object', properties: { address: { type: 'string', description: "The confirmed property address, e.g. '3800 Municipal Way'" } }, required: ['address'] }
}, {
  name: 'search_projects',
  description: "Search the City of Hilliard Planning & Zoning application master list — every Planning & Zoning Commission, Board of Zoning Appeals, rezoning, PUD, plat, lot split, conditional-use, variance, and site-plan application on record — by keyword. Use when the resident asks about a named project or development (e.g. 'Hoffman Farms', 'Heritage Golf Club', 'Soma'), wants a list of applications of a given type (e.g. 'list the PUDs in Hilliard', 'conditional-use applications', 'rezonings on Cemetery Rd'), or uses a project/case keyword that is not a street address. Pass concise keywords (drop filler words). Returns matching applications with project name, application type, zoning, location, case/record number, and P&Z/Council approval dates.",
  input_schema: { type: 'object', properties: { query: { type: 'string', description: "Keyword(s) to search, e.g. 'Hoffman Farms', 'PUD', 'conditional use', 'Cemetery Rd rezoning'" } }, required: ['query'] }
}];

/* ---------------- live city news (hilliardohio.gov/feed, cached 6h in KV) ---------------- */
function stripHtml(s) {
  return s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;|&#8216;/g, "'").replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '-').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
async function getNews(env) {
  let cached = null;
  try { const c = await env.KV.get('news:cache'); if (c) cached = JSON.parse(c); } catch (e) {}
  if (cached && Date.now() - cached.ts < 6 * 3600 * 1000) return cached.text;
  try {
    const r = await fetch('https://hilliardohio.gov/feed/', {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; HilliardAssistant/1.0; +https://hilliardohio.gov)', 'accept': 'application/rss+xml, application/xml, text/xml' }
    });
    if (!r.ok) throw new Error('feed status ' + r.status);
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map(m => {
      const g = (tag) => { const mm = m[1].match(new RegExp('<' + tag + '>([\\s\\S]*?)<\\/' + tag + '>')); return mm ? stripHtml(mm[1]) : ''; };
      const body = (m[1].match(/<content:encoded>([\s\S]*?)<\/content:encoded>/) || ['', ''])[1];
      const text = stripHtml(body || '').slice(0, 1100);
      return '• ' + g('title') + ' (' + g('pubDate').slice(0, 16) + ') — ' + (text || g('description').slice(0, 400)) + ' [Full story: ' + g('link') + ']';
    });
    if (!items.length) throw new Error('no items parsed');
    const text = items.join('\n');
    await env.KV.put('news:cache', JSON.stringify({ ts: Date.now(), text }), { expirationTtl: 7 * 86400 });
    return text;
  } catch (e) {
    console.log('news fetch failed', e.message);
    return cached ? cached.text : '';
  }
}

/* ---------------- Recreation program catalog (RecTrac / WebTrac) ----------------
   WebTrac (webtrac.hilliardohio.gov) renders its program search server-side but only
   inside a browser session — a plain server fetch hangs — so the catalog is crawled from
   a browser and published as programs.json alongside projects.csv. Every result carries
   the live WebTrac link, which is where availability, waitlists and registration live;
   the snapshot is for finding the right program, not for quoting live seat counts. */
const PROGRAMS_DEFAULT_URL = 'https://hilliardohio.github.io/chat/programs.json';
async function getPrograms(env) {
  try {
    const cached = await env.KV.get('programs:cache');
    if (cached) { const o = JSON.parse(cached); if (Date.now() - o.ts < 15 * 60 * 1000) return o.data; }
  } catch (e) {}
  // A catalog crawled by the Worker itself (admin 'crawl_programs') beats the published file.
  try { const live = await env.KV.get('programs:data'); if (live) { const data = JSON.parse(live); try { await env.KV.put('programs:cache', JSON.stringify({ ts: Date.now(), data })); } catch (e) {} return data; } } catch (e) {}
  const url = (await env.KV.get('config:programsUrl')) || PROGRAMS_DEFAULT_URL;
  const r = await fetch(url, { cf: { cacheTtlByStatus: { '200-299': 300, '400-499': 0, '500-599': 0 } } });
  if (!r.ok) throw new Error('programs.json is not available at ' + url + ' (HTTP ' + r.status + '). It must be uploaded to the GitHub repo alongside projects.csv; if it was just committed, GitHub Pages may still be publishing it.');
  const data = await r.json();
  try { await env.KV.put('programs:cache', JSON.stringify({ ts: Date.now(), data })); } catch (e) {}
  return data;
}
/* Server-side crawl of WebTrac, so the catalog can be refreshed from /admin without any
   file handling. Parses the same server-rendered search pages the browser crawl used.
   If WebTrac refuses non-browser clients this throws, and programs.json stays the source. */
const WEBTRAC = 'https://webtrac.hilliardohio.gov/webtrac/web/';
const WT_CATS = { AQUA: 'Aquatics', ENRICH: 'Art, Culture & Enrichment', FIT: 'Fitness & Wellness', HSC: 'Senior Center (HSC 55+)', OUTDOOR: 'Outdoor Adventure', SEASONAL: 'Seasonal', SPORTS: 'Sports' };
const WT_HEADERS = { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36' };
function wtCell(html, label) {
  let t = htmlText(html).replace(/\s+/g, ' ').trim();
  if (t.startsWith(label)) t = t.slice(label.length).trim();
  return t;
}
function parseWebtracPage(html, code) {
  const out = [];
  const blocks = html.split(/<div[^>]*class="[^"]*result-content[^"]*"/i).slice(1);
  for (const blk of blocks) {
    const h2 = (blk.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1]; if (!h2) continue;
    const ht = htmlText(h2).replace(/\s+/g, ' ').trim();
    const m = ht.match(/^(.*?)\s*-\s*(\d{6,})\s*$/);
    const name = m ? m[1].trim() : ht, actNo = m ? m[2] : '';
    const desc = htmlText((blk.match(/result-header__description[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const sections = [];
    for (const row of blk.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const tds = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1]);
      if (tds.length < 10) continue;
      const fm = (row[1].match(/iteminfo\.html\?[^"']*FMID=(\d+)/i) || [])[1];
      sections.push({ section: wtCell(tds[1], 'Activity #'), title: wtCell(tds[2], 'Description'), dates: wtCell(tds[3], 'Dates'), times: wtCell(tds[4], 'Times'), days: wtCell(tds[5], 'Days'), location: wtCell(tds[6], 'Location'), ages: wtCell(tds[7], 'Ages'), cost: wtCell(tds[8], 'Cost'), availability: wtCell(tds[9], 'Availability'), section_url: fm ? WEBTRAC + 'iteminfo.html?Module=AR&FMID=' + fm : undefined, wishlist_url: fm ? WEBTRAC + 'wishlist.html?Module=AR&FMID=' + fm : undefined });
    }
    out.push({ category: WT_CATS[code], name, activity_number: actNo, description: desc, category_url: WEBTRAC + 'search.html?module=AR&category=' + code + '&display=detail', sections });
  }
  return out;
}
/* Adult sports leagues live in WebTrac's separate League Search (module=LS), not in the
   activity categories, so a category-only crawl never sees "Volleyball Co-Rec Fall".
   Each league is one block with a single row: Description, Category (e.g. "Co-Rec
   Volleyball"), Dates, Max Teams, Current Teams, Games, Price Res/Non-Res, Details link. */
const LEAGUE_CATEGORY = 'Adult Sports Leagues';
const LEAGUE_URL = WEBTRAC + 'search.html?module=LS&display=detail';
function parseWebtracLeagues(html) {
  const out = [];
  const blocks = html.split(/<div[^>]*class="[^"]*result-content[^"]*"/i).slice(1);
  for (const blk of blocks) {
    const h2 = (blk.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1]; if (!h2) continue;
    const name = htmlText(h2).replace(/\s+/g, ' ').replace(/\s*-\s*\d{4,}\s*$/, '').trim();
    const desc = htmlText((blk.match(/result-header__description[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const sections = [];
    for (const row of blk.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const tds = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1]);
      if (tds.length < 9) continue;
      const fm = (row[1].match(/iteminfo\.html\?[^"']*FMID=(\d+)/i) || [])[1];
      const maxTeams = parseInt(wtCell(tds[4], 'Max Teams'), 10), curTeams = parseInt(wtCell(tds[5], 'Current Teams'), 10);
      const teams = isNaN(maxTeams) ? '' : (isNaN(curTeams) ? maxTeams + ' teams' : curTeams + ' of ' + maxTeams + ' teams registered');
      const availability = (!isNaN(maxTeams) && !isNaN(curTeams)) ? (curTeams >= maxTeams ? 'Full' : 'Available') : 'Check availability';
      const games = wtCell(tds[6], 'Games');
      sections.push({ section: wtCell(tds[1], 'Description'), title: wtCell(tds[2], 'Category') + (teams ? ' — ' + teams : ''), dates: wtCell(tds[3], 'Dates'), times: '', days: games ? games + ' games' : '', location: '', ages: 'Adult 18+', cost: wtCell(tds[7], 'Price Res/Non-Res') + ' per team', availability, teams_max: isNaN(maxTeams) ? undefined : maxTeams, teams_registered: isNaN(curTeams) ? undefined : curTeams, section_url: fm ? WEBTRAC + 'iteminfo.html?Module=LS&FMID=' + fm : LEAGUE_URL, wishlist_url: fm ? WEBTRAC + 'wishlist.html?Module=LS&FMID=' + fm : undefined });
    }
    const sport = (sections[0] && sections[0].title.split(' — ')[0]) || '';
    out.push({ category: LEAGUE_CATEGORY, name, activity_number: '', description: (desc || ('Adult sports league: ' + (sport || name) + '.')) + ' Team registration (the price is per team) through the WebTrac League Search; schedules and standings are posted there once play starts.', category_url: LEAGUE_URL, league: true, sections });
  }
  return out;
}
async function crawlWebtracLeagues(programs, pagesRead) {
  const seen = new Set();
  for (let page = 1; page <= 10; page++) {
    const r = await fetch(LEAGUE_URL + '&page=' + page, { headers: WT_HEADERS, cf: { cacheTtl: 0 } });
    if (!r.ok) throw new Error('WebTrac HTTP ' + r.status + ' on League Search page ' + page);
    const html = await r.text();
    if (page === 1 && !/result-content/.test(html)) {
      if (/League Search|Search Results|lswebsearch/i.test(html)) { pagesRead.LEAGUES = '0 results'; return; }
      throw new Error('WebTrac returned no results markup for the League Search (' + html.length + ' bytes)');
    }
    const got = parseWebtracLeagues(html).filter(p => !seen.has(p.name));
    if (!got.length) break;
    got.forEach(p => { seen.add(p.name); programs.push(p); });
    const sh = html.match(/Showing results (\d+)-(\d+) of (\d+)/);
    pagesRead.LEAGUES = page + (sh ? ' (' + sh[3] + ' results)' : '');
    if (sh && +sh[2] >= +sh[3]) break;
  }
}
async function crawlWebtracLive() {
  const programs = []; const pagesRead = {};
  for (const code of Object.keys(WT_CATS)) {
    const seen = new Set();
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(WEBTRAC + 'search.html?module=AR&category=' + code + '&display=detail&page=' + page, { headers: WT_HEADERS, cf: { cacheTtl: 0 } });
      if (!r.ok) throw new Error('WebTrac HTTP ' + r.status + ' on ' + code + ' page ' + page);
      const html = await r.text();
      if (page === 1 && !/result-content/.test(html)) {
        // A real WebTrac page with an empty category still carries the search UI; a bot
        // block or login wall does not.
        if (/Program Search|Search Results|arwebsearch/i.test(html)) { pagesRead[code] = '0 results'; break; }
        throw new Error('WebTrac returned no results markup for ' + code + ' (' + html.length + ' bytes) — likely requires a browser session');
      }
      const got = parseWebtracPage(html, code).filter(p => !seen.has(p.activity_number + '|' + p.name));
      if (!got.length) break;
      got.forEach(p => { seen.add(p.activity_number + '|' + p.name); programs.push(p); });
      const sh = html.match(/Showing results (\d+)-(\d+) of (\d+)/);
      pagesRead[code] = page + (sh ? ' (' + sh[3] + ' results)' : '');
      if (sh && +sh[2] >= +sh[3]) break;
    }
  }
  // Leagues are a bonus: a League Search hiccup must not sink the activity catalog.
  try { await crawlWebtracLeagues(programs, pagesRead); } catch (e) { pagesRead.LEAGUES = 'error: ' + (e && e.message); }
  return {
    generated: new Date().toISOString().slice(0, 10),
    source: 'City of Hilliard Recreation & Parks online registration (RecTrac/WebTrac), crawled live by the assistant',
    note: 'Availability and waitlists change daily — always send people to the section_url or category_url for current status and to register. Cost is resident/non-resident.',
    registration_home: WEBTRAC + 'splash.html',
    keyword_search_url_pattern: WEBTRAC + 'search.html?module=AR&keyword={KEYWORD}&display=detail',
    categories: Object.entries(WT_CATS).map(([code, name]) => ({ code, name, url: WEBTRAC + 'search.html?module=AR&category=' + code + '&display=detail' })).concat([{ code: 'LS', name: LEAGUE_CATEGORY, url: LEAGUE_URL }]),
    age_groups: [['ADULT', 'Adult 18+'], ['ALL', 'All Ages'], ['FAMILY', 'Family'], ['PRE', 'Preschool Under 5'], ['SR', 'Senior 55+'], ['TEEN', 'Teen 13-17'], ['YOUTH', 'Youth 6-12']].map(([code, name]) => ({ code, name, url: WEBTRAC + 'search.html?module=AR&type=' + code + '&display=detail' })),
    programs, pages_read: pagesRead
  };
}
const PROGRAM_STOP = new Set(['the','a','an','and','or','for','of','to','in','on','at','is','are','be','class','classes','program','programs','register','registration','sign','up','well','hilliard','any','there','what','when','does','do','have','offer','offers','me','my','i','year','years','old','age','ages','yo','son','daughter']);
// Synonyms only broaden to a category word, never to a sibling activity — "pickleball"
// must not surface volleyball just because both are sports.
const PROGRAM_SYNONYMS = { swim: 'aquatics', swimming: 'aquatics', pool: 'aquatics', lessons: 'aquatics', senior: 'senior', seniors: 'senior', older: 'senior', '55': 'senior', kid: 'youth', kids: 'youth', child: 'youth', children: 'youth', toddler: 'preschool', workout: 'fitness', exercise: 'fitness', gym: 'fitness', league: 'leagues', leagues: 'leagues', team: 'leagues', teams: 'leagues', corec: 'co-rec', coed: 'co-rec', craft: 'enrichment', crafts: 'enrichment', paint: 'enrichment', painting: 'enrichment', pottery: 'enrichment', music: 'enrichment', dance: 'enrichment', summer: 'camp' };
function programTerms(q) {
  const raw = String(q || '').toLowerCase().replace(/(\d+)\s*(?:-|to)\s*(\d+)/g, '$1 $2').split(/[^a-z0-9+]+/).filter(w => w.length > 1 && !PROGRAM_STOP.has(w));
  const literal = raw.filter(w => !/^\d+$/.test(w));
  const broad = [...new Set(literal.map(w => PROGRAM_SYNONYMS[w]).filter(Boolean))].filter(b => !literal.includes(b));
  // "4 year old", "age 7", "ages 6-12", "for a 10yo"
  const m = String(q || '').toLowerCase().match(/(\d{1,2})\s*(?:-?\s*year|yr|yo\b|y\/o)|\bages?\s*(\d{1,2})/);
  const age = m ? Number(m[1] || m[2]) : null;
  return { literal, broad, age };
}
function sectionFitsAge(s, age) {
  if (age == null || !s.ages) return null;
  const r = String(s.ages).match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (r) return age >= Number(r[1]) && age <= Number(r[2]);
  const plus = String(s.ages).match(/(\d+)\s*\+/);
  if (plus) return age >= Number(plus[1]);
  return null;
}
/* Availability as WebTrac labels it: Available, Waitlist, Check Availability, Full,
   Unavailable (registration not open or closed). By default only sections a resident can
   act on today are returned; the full/unavailable ones are counted so the answer can say
   they exist without listing them. */
function sectionOpen(sec) {
  const a = String((sec && sec.availability) || '').trim().toLowerCase();
  if (!a) return true;                       // unknown -> let the register link decide
  if (a === 'full' || a.startsWith('unavail') || a.startsWith('closed') || a.startsWith('cancel')) return false;
  return true;                               // available, waitlist, check availability
}
async function searchPrograms(env, query, opts) {
  const includeFull = !!(opts && opts.include_full);
  try {
    const cat = await getPrograms(env);
    const { literal, broad, age } = programTerms(query);
    // Compare word stems, not substrings: "Italian" must find "Italy", "cooking" must
    // find "cook", "classes" must find "class". Descriptions are where WebTrac hides
    // most of the meaning ("...rooted in the cuisine of Italy"), so a description hit on
    // a distinctive word is a real match, not a weak one.
    const words = txt => [...new Set(String(txt || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2))];
    // "italian" ~ "italy" (ital-), "cooking" ~ "cook", "classes" ~ "class": the shorter word
    // must begin the longer one and be at least four letters, so "art" never matches "party".
    const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
    const hit = (list, t) => list.some(w => same(w, t));
    const scoreOf = p => {
      const N = words(p.name), C = words(p.category), D = words(p.description);
      const secs = p.sections || [];
      const S = words(secs.map(s => [s.title, s.days, s.location].join(' ')).join(' '));
      let s = 0;
      for (const t of literal) { if (hit(N, t)) s += 6; if (hit(S, t)) s += 5; if (hit(D, t)) s += 4; if (hit(C, t)) s += 2; }
      for (const t of broad) { if (hit(N, t)) s += 2; if (hit(C, t)) s += 2; if (hit(S, t)) s += 1; if (hit(D, t)) s += 1; }
      // Every literal word matched somewhere -> strong signal (e.g. "italian" + "cooking").
      if (literal.length > 1 && literal.every(t => hit(N, t) || hit(S, t) || hit(D, t))) s += 4;
      if (age != null && s > 0) {
        const fits = secs.map(x => sectionFitsAge(x, age));
        if (fits.some(f => f === true)) s += 6; else if (fits.length && fits.every(f => f === false)) s -= 4;
      }
      return s;
    };
    // Score on the whole program (a full class is still the right program), then keep
    // only the sections the resident can register for unless they asked for everything.
    let hiddenSections = 0, hiddenPrograms = 0;
    const visible = (cat.programs || []).map(p => {
      if (includeFull) return p;
      const secs = p.sections || [];
      // Leagues stay listed even when every team slot is taken: residents ask what
      // leagues exist and when the next season is, and the row says "Full" plainly.
      const open = p.league ? secs : secs.filter(sectionOpen);
      hiddenSections += secs.length - open.length;
      return Object.assign({}, p, { sections: open, all_sections: secs.length });
    });
    const scored = visible.map(p => ({ p, s: scoreOf(p) })).filter(x => x.s > 0);
    if (!includeFull) hiddenPrograms = scored.filter(x => !(x.p.sections || []).length && x.p.all_sections).length;
    const ranked = scored.filter(x => includeFull || (x.p.sections || []).length).sort((a, b) => b.s - a.s).slice(0, 10);
    const terms = literal.concat(broad);
    const catHit = (cat.categories || []).find(c => terms.some(t => c.name.toLowerCase().includes(t)));
    const ageHit = (cat.age_groups || []).find(a => terms.some(t => a.name.toLowerCase().includes(t)));
    return {
      catalog_generated: cat.generated,
      query,
      // Only category/synonym hits, no program actually named what they asked for.
      weak_match: !ranked.length || ranked[0].s < 4,
      matches: ranked.map(x => ({
        name: x.p.name, category: x.p.category, activity_number: x.p.activity_number,
        description: (x.p.description || '').slice(0, 300),
        category_url: x.p.category_url,
        // Age-appropriate sections first when the question named an age.
        sections: (x.p.sections || []).slice().sort((a, b) => (sectionFitsAge(b, age) === true) - (sectionFitsAge(a, age) === true)).slice(0, 6).map(s => ({ section: s.section, title: s.title, dates: s.dates, times: s.times, days: s.days, location: s.location, ages: s.ages, fits_stated_age: age != null ? sectionFitsAge(s, age) : undefined, cost_resident_nonresident: s.cost, availability_as_of_snapshot: s.availability, register_url: s.section_url, add_to_wishlist_url: s.wishlist_url })),
        more_sections: Math.max(0, (x.p.sections || []).length - 6)
      })),
      browse_category_url: catHit ? catHit.url : undefined,
      browse_age_group_url: ageHit ? ageHit.url : undefined,
      keyword_search_url: (cat.keyword_search_url_pattern || '').replace('{KEYWORD}', encodeURIComponent(String(query || '').trim())),
      registration_home: cat.registration_home,
      categories: (cat.categories || []).map(c => c.name + ' — ' + c.url),
      only_open_sections: !includeFull,
      hidden_full_or_unavailable_sections: includeFull ? 0 : hiddenSections,
      matching_programs_with_no_open_sections: includeFull ? 0 : hiddenPrograms,
      note: 'Availability shown is from the catalog snapshot dated ' + cat.generated + '; the register_url shows live status. Costs are resident / non-resident.' + (includeFull ? '' : ' Full and Unavailable sections were left out; call again with include_full=true if the resident wants them.')
    };
  } catch (e) {
    return { unavailable: true, reason: (e && e.message) || 'error', staff_note: 'This is a publishing problem with the catalog file, not a WebTrac outage — see reason.', registration_home: 'https://webtrac.hilliardohio.gov/webtrac/web/splash.html' };
  }
}

/* ---------------- Recreation & Parks website (recandparks.hilliardohio.gov) ----------------
   The Well's membership rates, daily passes, hours, policies, rentals, facilities, camps and
   parks live on the Rec & Parks WordPress site, not in WebTrac. Its page sitemap lists ~70
   pages; the Cron Trigger crawls them into KV (recparks:pages) a batch at a time, keeping
   under the Worker's per-invocation subrequest budget, and lookup_rec_parks_info searches
   that text. Tables are kept as "cell | cell" rows so rate tables survive intact. */
const RECPARKS = 'https://recandparks.hilliardohio.gov';
const RECPARKS_BATCH = 40;
const RECPARKS_PRIORITY = [/\/the-well\/memberships/, /\/the-well\/daily-passes/, /\/the-well\/hours/, /\/the-well\//, /membership/, /daily-pass/, /rentals/, /camps?/, /outdoor-aquatics/, /sports-fitness/, /programs/, /parks/, /faq|policies|contact/];
function recparksHtmlToText(html) {
  let h = String(html || '');
  h = h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  h = h.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, ' ');
  // Tables first: one line per row, cells joined with " | " even when a cell wraps its text in <p>/<div>.
  h = h.replace(/<table[\s\S]*?<\/table>/gi, tbl => '\n' + [...tbl.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(r => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => c[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()).join(' | ')).join('\n') + '\n');
  h = h.replace(/<\/(tr|p|div|li|h\d|section|article)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
  h = h.replace(/<(h[1-4])[^>]*>/gi, '\n## ');
  h = h.replace(/<[^>]+>/g, ' ');
  h = h.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, '-').replace(/&#8217;/g, "'").replace(/&#82\d\d;/g, '"');
  return h.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').replace(/^Skip to content\n/i, '').trim();
}
async function recparksPageList() {
  const r = await fetch(RECPARKS + '/page-sitemap1.xml', { headers: WT_HEADERS, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('Rec & Parks sitemap HTTP ' + r.status);
  const xml = await r.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()).filter(u => u.startsWith(RECPARKS));
  const rank = u => { const i = RECPARKS_PRIORITY.findIndex(re => re.test(u)); return i < 0 ? 99 : i; };
  return [...new Set(urls)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
async function refreshRecParksSite(env, trigger) {
  const t0 = Date.now();
  let result;
  try {
    const urls = await recparksPageList();
    let pages = {}; try { pages = JSON.parse((await env.KV.get('recparks:pages')) || '{}'); } catch (e) {}
    let cursor = parseInt((await env.KV.get('recparks:cursor')) || '0', 10) || 0;
    if (cursor >= urls.length) cursor = 0;
    const slice = urls.slice(cursor, cursor + RECPARKS_BATCH);
    let ok = 0, failed = 0;
    for (const u of slice) {
      try {
        const r = await fetch(u, { headers: WT_HEADERS, cf: { cacheTtl: 0 } });
        if (!r.ok) { failed++; continue; }
        const html = await r.text();
        const title = htmlText((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s*[-|–].*$/, '').trim() || u;
        const text = recparksHtmlToText(html).slice(0, 9000);
        if (text.length < 80) { failed++; continue; }
        pages[u] = { title, text, at: new Date().toISOString() };
        ok++;
      } catch (e) { failed++; }
    }
    // Drop pages that left the sitemap.
    for (const k of Object.keys(pages)) if (!urls.includes(k)) delete pages[k];
    const next = cursor + slice.length >= urls.length ? 0 : cursor + slice.length;
    await env.KV.put('recparks:pages', JSON.stringify(pages));
    await env.KV.put('recparks:cursor', String(next));
    result = { ok: true, trigger, ms: Date.now() - t0, fetched: ok, failed, batch_from: cursor, total_pages: urls.length, stored: Object.keys(pages).length, next_cursor: next, complete: next === 0 };
  } catch (e) {
    result = { ok: false, trigger, ms: Date.now() - t0, error: (e && e.message) || 'error' };
  }
  try { await env.KV.put('recparks:lastCrawl', JSON.stringify(Object.assign({ at: new Date().toISOString() }, result))); } catch (e) {}
  console.log('rec & parks site refresh', JSON.stringify(result));
  return result;
}
async function getRecParksPages(env) {
  try { return JSON.parse((await env.KV.get('recparks:pages')) || '{}'); } catch (e) { return {}; }
}
const RECPARKS_SYNONYMS = { price: 'rate', prices: 'rate', cost: 'rate', costs: 'rate', fee: 'rate', fees: 'rate', rates: 'rate', join: 'membership', member: 'membership', members: 'membership', memberships: 'membership', pass: 'daily', passes: 'daily', open: 'hours', close: 'hours', closes: 'hours', closed: 'hours', time: 'hours', times: 'hours', rent: 'rental', renting: 'rental', rentals: 'rental', party: 'rental', birthday: 'rental', shelter: 'rental', pool: 'aquatic', pools: 'aquatic', swim: 'aquatic', gym: 'gymnasium', kitchen: 'teaching', senior: 'hsc', seniors: 'hsc', '55': 'hsc' };
async function lookupRecParksInfo(env, query) {
  const pages = await getRecParksPages(env);
  const keys = Object.keys(pages);
  if (!keys.length) return { unavailable: true, reason: 'The Rec & Parks site has not been crawled yet (run "Refresh Rec & Parks site pages" on /admin or wait for the daily crawl).', site: RECPARKS + '/the-well/memberships' };
  const stop = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'are', 'for', 'what', 'how', 'much', 'does', 'do', 'i', 'my', 'me', 'well', 'hilliard', 'it', 'can', 'with', 'about', 'there', 'any', 'get', 'have']);
  const raw = String(query || '').toLowerCase().split(/[^a-z0-9+]+/).filter(w => w.length > 1 && !stop.has(w));
  const terms = [...new Set(raw.concat(raw.map(w => RECPARKS_SYNONYMS[w]).filter(Boolean)))];
  const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
  const scored = keys.map(u => {
    const p = pages[u];
    const tw = p.title.toLowerCase().split(/[^a-z0-9]+/), uw = u.toLowerCase().split(/[^a-z0-9]+/);
    const body = p.text.toLowerCase();
    let s = 0;
    for (const t of terms) {
      if (tw.some(w => same(w, t))) s += 6;
      if (uw.some(w => same(w, t))) s += 4;
      const n = (body.match(new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      s += Math.min(6, n);
    }
    return { u, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
  const excerpt = (text, max) => {
    const paras = text.split('\n');
    const hits = paras.map((line, i) => ({ i, line, hit: terms.some(t => line.toLowerCase().includes(t)) }));
    // Keep headings and table rows near hits so rate tables come through whole.
    const keep = new Set();
    hits.forEach(h => { if (h.hit) { for (let k = Math.max(0, h.i - 2); k <= Math.min(paras.length - 1, h.i + 8); k++) keep.add(k); } });
    let out = '';
    for (let i = 0; i < paras.length && out.length < max; i++) { if (keep.has(i) || paras[i].startsWith('## ')) out += paras[i] + '\n'; }
    return (out.trim() || text.slice(0, max)).slice(0, max);
  };
  return {
    query,
    source: 'City of Hilliard Recreation & Parks website, crawled ' + (pages[keys[0]] && pages[keys[0]].at || '').slice(0, 10),
    results: scored.map(x => ({ title: pages[x.u].title, url: x.u, excerpt: excerpt(pages[x.u].text, 2200), crawled: pages[x.u].at })),
    note: 'Quote rates and hours exactly as written (tables are "item | resident | non-resident"). Link the page URL so the resident can confirm current details.'
  };
}
const RECPARKS_TOOL = {
  name: 'lookup_rec_parks_info',
  description: 'Look up information from the City of Hilliard Recreation & Parks website (recandparks.hilliardohio.gov): The Well membership rates and what a membership includes, daily passes, hours, policies, facility details (fitness floor, pools, gyms, track, teaching kitchen, HSC 55+ social center, Depot, café), rentals and parties, outdoor pools, camps, parks and amenities, volunteering, contact info. Use for any question about joining The Well, prices, hours, rentals or facilities; use search_programs instead for specific classes, lessons and leagues.',
  input_schema: { type: 'object', properties: { query: { type: 'string', description: 'What they want to know, e.g. "family membership cost", "daily pass price", "pool hours", "birthday party rental"' } }, required: ['query'] }
};

const PROGRAMS_TOOL = {
  name: 'search_programs',
  description: 'Search the City of Hilliard Recreation & Parks program catalog (classes, swim lessons, camps, fitness, adult sports leagues such as volleyball/basketball/softball, senior programs at The Well and parks) and return matching programs with dates, times, ages, cost and a direct registration link on the WebTrac registration site. Use for any question about classes, lessons, camps, leagues, programs, or how to register.',
  input_schema: { type: 'object', properties: {
    query: { type: 'string', description: 'What they are looking for, e.g. "swim lessons for a 4 year old", "yoga", "youth basketball", "senior programs"' },
    include_full: { type: 'boolean', description: 'Default false: sections that are Full or Unavailable (registration closed / not open) are left out and only counted. Set true only when the resident explicitly asks to see full, closed or waitlisted-only classes.' }
  }, required: ['query'] }
};

/* ---------------- Meeting agendas & minutes (iCompass / CivicWeb Portal) ----------------
   The Portal calendar lists every meeting as MeetingInformation.aspx?Id=N, and each
   meeting's agenda is an HTML document at /document/<id> whose body is a table of
   [item number, text, packet pages], with case sub-items linking to their staff-report PDF.
   The site is behind Cloudflare and refuses non-browser fetches from some hosts, so this
   tries a live fetch (cached an hour) and falls back to meetings.json on GitHub Pages. */
const CIVICWEB = 'https://hilliardohio.civicweb.net';
const MEETINGS_DEFAULT_URL = 'https://hilliardohio.github.io/chat/meetings.json';
const CW_HEADERS = { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36' };
const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
function htmlText(s) {
  return String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, '-')
    .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
function parseMeetingDate(label) {
  const m = String(label).match(/\b([A-Za-z]{3})[a-z]*\s+(\d{1,2})(?:\s*&\s*\d{1,2})?,?\s+(\d{4})/);
  if (!m) return null;
  const mo = MONTHS[m[1].slice(0, 3).toLowerCase()]; if (mo == null) return null;
  return new Date(Date.UTC(+m[3], mo, +m[2])).toISOString().slice(0, 10);
}
async function cwFetch(path) {
  const r = await fetch(CIVICWEB + path, { headers: CW_HEADERS, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('civicweb HTTP ' + r.status + ' for ' + path);
  const t = await r.text();
  if (t.length < 500) throw new Error('civicweb returned an empty page for ' + path + ' (likely bot-blocked)');
  return t;
}
// The calendar is fed by a JSON service: /Services/MeetingsService.svc/meetings?from=&to=
// returning {Id, Name, MeetingDate, MeetingTime, MeetingLocation, Published, TypeId}.
async function listMeetingsLive() {
  const d = new Date(); const iso = x => x.toISOString().slice(0, 10);
  const from = iso(new Date(d.getTime() - 45 * 86400e3)), to = iso(new Date(d.getTime() + 150 * 86400e3));
  const r = await fetch(CIVICWEB + '/Services/MeetingsService.svc/meetings?from=' + from + '&to=' + to, { headers: Object.assign({ Accept: 'application/json' }, CW_HEADERS), cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('civicweb meetings service HTTP ' + r.status);
  const j = await r.json();
  const arr = Array.isArray(j) ? j : (j.d || []);
  if (!arr.length) throw new Error('civicweb meetings service returned no meetings');
  return arr.map(m => ({
    id: String(m.Id), label: String(m.Name || ''), date: String(m.MeetingDate || '').slice(0, 10),
    body: String(m.Name || '').replace(/\s*-\s*[A-Za-z]{3}[a-z]*\s+\d{1,2}.*$/, '').trim(),
    time: m.MeetingTime || undefined, location: m.MeetingLocation || undefined,
    agenda_published: String(m.Published) === 'true',
    meeting_url: CIVICWEB + '/Portal/MeetingInformation.aspx?Id=' + m.Id + '&Org=Cal'
  })).filter(m => m.date).sort((a, b) => a.date.localeCompare(b.date));
}
// Per-meeting documents come from the same service: DocumentType 1 = agenda (HTML),
// 4 = agenda packet (PDF), 53 = adopted minutes (PDF).
async function getAgendaLive(meeting) {
  const r = await fetch(CIVICWEB + '/Services/MeetingsService.svc/meetings/' + meeting.id + '/meetingDocuments', { headers: Object.assign({ Accept: 'application/json' }, CW_HEADERS), cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('civicweb meetingDocuments HTTP ' + r.status);
  const docs = await r.json();
  const D = Array.isArray(docs) ? docs : (docs.d || []);
  const byType = t => (D.find(x => Number(x.DocumentType) === t) || {}).Id;
  const agendaDoc = byType(1), packetDoc = byType(4), minutesDoc = byType(53);
  const result = { ...meeting, agenda_url: agendaDoc ? CIVICWEB + '/document/' + agendaDoc : undefined, agenda_packet_url: packetDoc ? CIVICWEB + '/document/' + packetDoc : undefined, minutes_url: minutesDoc ? CIVICWEB + '/document/' + minutesDoc : undefined, items: [] };
  if (!agendaDoc) { result.note = meeting.agenda_published === false ? 'Agenda not yet published.' : 'No agenda document found on the meeting page.'; return result; }
  const html = await cwFetch('/document/' + agendaDoc);
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  let parent = null;
  for (const row of rows) {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1]);
    const texts = cells.map(htmlText).filter(Boolean);
    if (texts.length < 2 || !/^\d+\.$/.test(texts[0])) continue;
    const num = texts[0].replace('.', '');
    const body = texts[1]; const pages = texts[2] && /^\d+\s*-\s*\d+$/.test(texts[2]) ? texts[2] : undefined;
    const links = [...row[1].matchAll(/href="(\/document\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map(l => ({ title: htmlText(l[2]).slice(0, 120), url: CIVICWEB + l[1].replace(/&amp;/g, '&') }));
    const title = body.split('\n')[0].slice(0, 200);
    const details = body.split('\n').slice(1).join(' ').slice(0, 900) || undefined;
    const item = { number: num, title, details, packet_pages: pages, attachments: links.length ? links : undefined };
    // A "1." directly after a top-level item is that item's sub-item.
    if (parent && (num === '1' || (parent.sub && parent.sub.length && +num === parent.sub.length + 1))) { (parent.sub = parent.sub || []).push(item); }
    else { parent = item; result.items.push(item); }
  }
  return result;
}
async function getMeetingsSnapshot(env) {
  const url = (await env.KV.get('config:meetingsUrl')) || MEETINGS_DEFAULT_URL;
  const r = await fetch(url, { cf: { cacheTtlByStatus: { '200-299': 900, '400-499': 0, '500-599': 0 } } });
  if (!r.ok) throw new Error('meetings.json not available (' + r.status + ')');
  return await r.json();
}
const BODY_ALIASES = [
  [/\b(bza|zoning appeals|board of zoning)\b/i, 'Board of Zoning Appeals'],
  [/\b(p&z|p ?& ?z|planning (and|&) zoning|planning commission|pzc)\b/i, 'Planning & Zoning Commission'],
  [/\b(committee of the whole|cow)\b/i, 'Committee of the Whole'],
  [/\b(city council|council)\b/i, 'City Council'],
  [/\b(records commission)\b/i, 'Records Commission'],
  [/\b(public arts)\b/i, 'Public Arts Commission'],
  [/\b(aging in place)\b/i, 'Aging in Place'],
  [/\b(esc|environmental sustainability)\b/i, 'ESC'],
  [/\b(rpac|recreation)\b/i, 'RPAC'],
  [/\b(hdc|historic)\b/i, 'HDC'],
  [/\b(shade tree)\b/i, 'Shade Tree']
];
async function lookupMeetingAgenda(env, input) {
  const q = String(input.query || ''); const now = new Date();
  const todayStr = new Date(now.getTime() - 4 * 3600 * 1000).toISOString().slice(0, 10); // Eastern-ish
  const wantBody = (BODY_ALIASES.find(([re]) => re.test(q)) || [])[1];
  const includeNotices = /public notice/i.test(q);
  let meetings = null, source = 'live';
  try {
    const cached = await env.KV.get('meetings:live');
    if (cached) { const o = JSON.parse(cached); if (Date.now() - o.ts < 3600 * 1000) meetings = o.data; }
    if (!meetings) { meetings = await listMeetingsLive(); try { await env.KV.put('meetings:live', JSON.stringify({ ts: Date.now(), data: meetings })); } catch (e) {} }
  } catch (e) {
    try { const snap = await getMeetingsSnapshot(env); const detailed = new Map((snap.meetings || []).map(m => [m.id, m])); meetings = (snap.all_meetings || snap.meetings || []).map(m => detailed.get(m.id) || m); source = 'snapshot ' + (snap.generated || ''); }
    catch (e2) { return { unavailable: true, reason: 'Could not reach the meeting calendar: ' + e.message + ' / ' + e2.message, portal: CIVICWEB + '/Portal/' }; }
  }
  let list = meetings.filter(m => includeNotices || !/^public notice|legislative bulletin/i.test(m.body));
  if (wantBody) list = list.filter(m => m.body.toLowerCase().includes(wantBody.toLowerCase().split(' ')[0].toLowerCase()) || m.body === wantBody);
  const explicit = parseMeetingDate(q);
  let picked;
  if (explicit) picked = list.filter(m => m.date === explicit);
  else if (/\b(today|tonight|this evening)\b/i.test(q)) picked = list.filter(m => m.date === todayStr);
  else if (/\b(last|previous|most recent|past)\b/i.test(q)) picked = list.filter(m => m.date < todayStr).slice(-1);
  else picked = list.filter(m => m.date >= todayStr).slice(0, wantBody ? 1 : 6);
  if (!picked.length && wantBody) picked = list.filter(m => m.date >= todayStr).slice(0, 1);
  const detailed = [];
  for (const m of picked.slice(0, 3)) {
    let ag = null;
    if (source === 'live') {
      try {
        const ck = await env.KV.get('agenda:' + m.id);
        if (ck) { const o = JSON.parse(ck); if (Date.now() - o.ts < 3600 * 1000) ag = o.data; }
        if (!ag) { ag = await getAgendaLive(m); try { await env.KV.put('agenda:' + m.id, JSON.stringify({ ts: Date.now(), data: ag }), { expirationTtl: 86400 }); } catch (e) {} }
      } catch (e) { ag = { ...m, agenda_error: e.message, items: [] }; }
    } else { ag = m; }
    detailed.push(ag);
  }
  return {
    source, today: todayStr, matched_body: wantBody || undefined,
    meetings: detailed,
    upcoming_overview: list.filter(m => m.date >= todayStr).slice(0, 10).map(m => m.label + ' — ' + m.meeting_url),
    portal: CIVICWEB + '/Portal/', calendar: CIVICWEB + '/Portal/MeetingSchedule.aspx'
  };
}
const MEETINGS_TOOL = {
  name: 'lookup_meeting_agenda',
  description: 'Look up City of Hilliard public meetings and their agendas from the City\'s iCompass/CivicWeb portal: City Council, Committee of the Whole, Planning & Zoning Commission, Board of Zoning Appeals, Records Commission, Public Arts, ESC, RPAC, Aging in Place and others. Returns the meeting date/time/location, the agenda items (case numbers, addresses, applicants, requests), packet page ranges, and links to the agenda, packet, minutes and each case\'s staff report. Use for "what is on the ___ agenda tonight/next week", "when does ___ meet", "what did Council decide", or any question about a meeting, agenda item, variance case or minutes.',
  input_schema: { type: 'object', properties: { query: { type: 'string', description: 'The resident\'s question, e.g. "what is on the BZA agenda tonight", "next City Council meeting", "P&Z October 8 agenda"' } }, required: ['query'] }
};

/* ---------------- Ohio Building Code 2024 (IBC 2021 + Ohio amendments) ----------------
   obc-index.json is navigational only — section numbers, titles and UpCodes deep links
   (4,110 sections). The code text is ICC-copyrighted, so it is never stored in the repo:
   at answer time the Worker reads the one chapter page the question needs, extracts just
   the matched section(s), caches that chapter briefly, and the model summarises with a
   citation and link. If UpCodes refuses the Worker, the resident still gets the exact
   section number and links (UpCodes + the official OAC chapter). */
const CODE_INDEXES = {
  obc: { url: 'https://hilliardohio.github.io/chat/obc-index.json', label: '2024 Ohio Building Code (OBC)', viewer_home: 'https://up.codes/viewer/ohio/ibc-2021', oac_home: 'https://codes.ohio.gov/ohio-administrative-code/4101:1', cite: 'OBC' },
  rco: { url: 'https://hilliardohio.github.io/chat/rco-index.json', label: '2019 Residential Code of Ohio (RCO)', viewer_home: 'https://up.codes/viewer/ohio/irc-2018', oac_home: 'https://codes.ohio.gov/ohio-administrative-code/4101:8', cite: 'RCO' }
};
const OBC_HEADERS = { 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36' };
const OBC_STOP = new Set(['the','a','an','and','or','of','to','in','for','is','are','what','does','do','code','building','ohio','obc','require','required','requirements','section','say','about','need','needs','my','i','can','have','there','be','on','with','how','many','much','minimum','maximum','per','rule','rules','commercial']);
async function getObcIndex(env, code) {
  code = CODE_INDEXES[code] ? code : 'obc';
  const key = code + ':index';
  try { const c = await env.KV.get(key); if (c) { const o = JSON.parse(c); if (Date.now() - o.ts < 24 * 3600e3) return o.data; } } catch (e) {}
  const r = await fetch(CODE_INDEXES[code].url, { cf: { cacheTtlByStatus: { '200-299': 3600, '400-499': 0, '500-599': 0 } } });
  if (!r.ok) throw new Error(code + '-index.json not available (' + r.status + ')');
  const data = await r.json();
  // rco-index.json stores sections compactly as [number, title, anchor]; expand to objects.
  for (const ch of data.chapters || []) ch.sections = (ch.sections || []).map(x => Array.isArray(x) ? { number: x[0], title: x[1], url: ch.url + '#' + (x[2] || x[0]) } : x);
  data.codeKey = code;
  try { await env.KV.put(key, JSON.stringify({ ts: Date.now(), data })); } catch (e) {}
  return data;
}
// Read one chapter page and slice out the text of the requested sections. Returns {} if
// the page can't be fetched. Cached per chapter for 6 hours.
async function obcSectionTexts(env, chapter, wanted) {
  const key = (chapter.codeKey || 'obc') + ':ch:' + chapter.chapter;
  let text = null;
  try { const c = await env.KV.get(key); if (c) { const o = JSON.parse(c); if (Date.now() - o.ts < 6 * 3600e3) text = o.text; } } catch (e) {}
  if (text == null) {
    const r = await fetch(chapter.url, { headers: OBC_HEADERS, cf: { cacheTtl: 0 } });
    if (!r.ok) throw new Error('UpCodes HTTP ' + r.status);
    const html = await r.text();
    if (html.length < 50000 || !/UpCodes/.test(html)) throw new Error('UpCodes returned a stub page (' + html.length + ' bytes)');
    text = htmlText(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')).replace(/\s+/g, ' ');
    try { await env.KV.put(key, JSON.stringify({ ts: Date.now(), text }), { expirationTtl: 6 * 3600 }); } catch (e) {}
  }
  const out = {};
  const ordered = chapter.sections;
  for (const s of wanted) {
    const idx = ordered.findIndex(x => x.number === s.number);
    const start = text.indexOf(s.number + ' ' + s.title.slice(0, 20));
    if (start < 0) continue;
    // End at the next indexed section heading that actually appears after this one.
    let end = -1;
    for (let j = idx + 1; j < ordered.length && end < 0; j++) { const n = ordered[j]; const k = text.indexOf(n.number + ' ' + n.title.slice(0, 12), start + 10); if (k > 0) end = k; }
    const body = text.slice(start, end > 0 ? end : start + 2500).replace(/UpCodes Diagrams \(\d+\)/g, '').trim();
    out[s.number] = body.length > 1800 ? body.slice(0, 1800) + ' …' : body;
  }
  return out;
}
async function lookupBuildingCode(env, input) {
  const q = String(input.query || '').trim();
  try {
    const code = CODE_INDEXES[input.code] ? input.code : 'obc';
    const meta = CODE_INDEXES[code];
    const idx = await getObcIndex(env, code);
    const all = idx.chapters.flatMap(c => c.sections.map(s => ({ ...s, chapter: { ...c, codeKey: code } })));
    const explicit = [...q.toUpperCase().matchAll(/\b([RMGPNE]?\d{3,4}(?:\.\d+)*)\b/g)].map(m => m[1]);
    let picked = [];
    if (explicit.length) picked = all.filter(s => explicit.some(n => s.number === n || s.number.startsWith(n + '.') || (code === 'rco' && /^\d/.test(n) && (s.number.slice(1) === n || s.number.slice(1).startsWith(n + '.'))))).slice(0, 6);
    if (!picked.length) {
      const terms = q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !OBC_STOP.has(w));
      const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
      const scored = all.map(s => {
        const tw = s.title.toLowerCase().split(/[^a-z0-9]+/), cw = s.chapter.title.toLowerCase().split(/[^a-z0-9]+/);
        let sc = 0; for (const t of terms) { if (tw.some(w => same(w, t))) sc += 5; if (cw.some(w => same(w, t))) sc += 1; }
        // prefer parent-level sections (fewer dots) when scores tie
        return { s, sc: sc - (s.number.split('.').length - 1) * 0.1 };
      }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc);
      picked = scored.slice(0, 6).map(x => x.s);
    }
    if (!picked.length) return { found: false, code: idx.code, code_key: code, query: q, viewer_home: idx.viewer_home, oac_home: idx.oac_home, note: 'No section title matches; suggest the resident browse the code or contact Building Standards.' };
    // Read text for the top sections, one chapter fetch per distinct chapter.
    const byChapter = new Map(); for (const s of picked.slice(0, 3)) { const k = s.chapter.chapter; if (!byChapter.has(k)) byChapter.set(k, []); byChapter.get(k).push(s); }
    const texts = {}; let readError = null;
    for (const [, secs] of byChapter) { try { Object.assign(texts, await obcSectionTexts(env, secs[0].chapter, secs)); } catch (e) { readError = e.message; } }
    return {
      found: true, query: q,
      code: idx.code, code_key: code, cite_as: meta.cite + ' Section',
      sections: picked.map(s => ({ number: s.number, title: s.title, chapter: 'Chapter ' + s.chapter.chapter + ' — ' + s.chapter.title, url: s.url, oac_chapter_url: s.chapter.oac_url, text: texts[s.number] })),
      text_read: Object.keys(texts).length > 0,
      text_unavailable_reason: Object.keys(texts).length ? undefined : (readError || 'section text not located on the page'),
      viewer_home: idx.viewer_home, oac_home: idx.oac_home,
      note: 'Summarise, don\'t reproduce. Cite the section number and link it. Hilliard Building Standards (614) 876-7361 / Building@hilliardohio.gov makes the official determination.'
    };
  } catch (e) { const m = CODE_INDEXES[CODE_INDEXES[input.code] ? input.code : 'obc']; return { unavailable: true, reason: (e && e.message) || 'error', viewer_home: m.viewer_home, oac_home: m.oac_home }; }
}
const OBC_TOOL = {
  name: 'lookup_building_code',
  description: 'Look up Ohio\'s construction codes. code="obc": the 2024 Ohio Building Code (2021 IBC with Ohio amendments) for commercial, industrial, institutional and multi-family buildings. code="rco": the 2019 Residential Code of Ohio (2018 IRC with Ohio amendments) for detached one-, two- and three-family houses and townhouses and their decks, garages, sheds, basements, stairs, egress windows, smoke alarms, insulation, mechanical, fuel gas and plumbing. Pass a section number or a plain-language topic; returns matching sections with titles, links to the section on UpCodes and the official Ohio Administrative Code chapter, and (when readable) the section text to summarise.',
  input_schema: { type: 'object', properties: { code: { type: 'string', enum: ['obc', 'rco'], description: '"rco" for a house (1-, 2- or 3-family dwelling or townhouse); "obc" for every other building' }, query: { type: 'string', description: 'e.g. "1004.5 occupant load", "exit signs", "R311.7 stair riser height", "deck ledger attachment", "egress window size", "smoke alarm locations"' } }, required: ['code', 'query'] }
};

/* ---------------- Public records (links first, copies on request) ----------------
   Searches the City's public, already-published sources and returns URLs:
     - hilliardohio.gov (WordPress REST: pages/posts + uploaded PDFs)
     - CivicWeb Document Center (ordinances, resolutions, minutes, memos; full-text search)
     - PUD development texts (City zoning layer -> Municode-hosted PDFs)
     - OpenGov public portal (records by address or record number, plus their attachments)
   Every document gets a download_url that streams the file through /api/doc so the chat
   can offer a copy. Nothing here can see non-public records: the OpenGov key is read-only
   and the other three sources are public websites. */
const CIVICWEB_BASE = 'https://hilliardohio.civicweb.net';
const CITY_SITE = 'https://hilliardohio.gov';
const DOC_PROXY_HOSTS = {
  'hilliardohio.gov': /^\/wp-content\/uploads\//,
  'www.hilliardohio.gov': /^\/wp-content\/uploads\//,
  'hilliardohio.civicweb.net': /^\/(filepro\/)?document\/\d+\//,
  's3-us-west-2.amazonaws.com': /^\/municipalcodeonline\.com-new\/hilliard\//
};
const PUD_BOOK_URL = 'https://hilliard.municipalcodeonline.com/book?type=development#name=Planned_Unit_Development_Texts_And_Related_Documents';
const PUD_BOOK_FILES = 'https://s3-us-west-2.amazonaws.com/municipalcodeonline.com-new/hilliard/ADC/files/ordinance/';
// Snapshot (2026-10-09) of the Municode book "Planned Unit Development Texts And Related Documents" — the
// City's official library of approved PUD/HCD development texts and plans. [title, file]. Re-crawl the book page to refresh.
const PUD_BOOK = [["4079 Lyman Drive Redevelopment PUD Concept Plan","1715112893_4079LymanDriveRedevelopmentPUDConceptPlan-UTD.pdf"],["4702 Cosgray Road PUD","1726153032_22-34%20Rezoning Approximately 6 Acres Located on the East Side of Cosgray Road, 2,300 Feet  South of Hayden Run Road from R-R to a PUD.pdf"],["5075 Britton Parkway PUD","1763064344_5075 Britton Parkway PUD.pdf"],["Alton Place HCD-Development Text 6-24-2024","1726491678_AltonPlaceHCD-DevelopmentText-6-24-2024.pdf"],["Alton Place HCD-Development Plans 6-24-2024","1726490016_AltonPlaceHCD-DevelopmentPlans-6-24-2024.pdf"],["Amazon on Cosgray Rd (Grener PUD)","1715610846_GrenerPUD.pdf"],["Anderson Farms","1756840858_Anderson Farms.pdf"],["AnsmilPUD-General Development Standards","1741016244_AnsmilPUD-General Development Standards.pdf"],["AnsmilPUD-SubareaA1","1741016409_AnsmilPUD-SubareaA1.pdf"],["AnsmilPUD-SubareaA2","1741016844_AnsmilPUD-SubareaA2.pdf"],["AnsmilPUD-SubareaA3","1741016953_AnsmilPUD-SubareaA3.pdf"],["AnsmilPUD-SubareaA4","1741017253_AnsmilPUD-SubareaA4.pdf"],["AnsmilPUD-SubareaA5","1755709653_AnsmilPUD-SubareaA5.pdf"],["AnsmilPUD-SubareaA6","1741017543_AnsmilPUD-SubareaA6.pdf"],["AnsmilPUD-SubareaE1","1741027186_AnsmilPUD-SubareaE1.pdf"],["Ansmil West PUD Text07-R-38-UTD","1715113136_AnsmilWestPUDtext07-R-38-UTD.pdf"],["Baumeister Property","1756840970_Baumeister Property.pdf"],["Britton Central PUD-Subarea Plan","1729885718_BrittonCentralPUD-SubareaPlan.pdf"],["Britton Central PUD-Subarea A1","1729885823_BrittonCentralPUD-SubareaA1.pdf"],["Britton Central PUD-Subarea A2","1729885848_BrittonCentralPUD-SubareaA2.pdf"],["Britton Central PUD-Subarea A3","1729885899_BrittonCentralPUD-SubareaA3.pdf"],["Britton Central PUD-Subarea B3","1729886725_BrittonCentralPUD-SubareaB3.pdf"],["Britton Central PUD-Subarea B4","1729887086_BrittonCentralPUD-SubareaB4.pdf"],["Britton Central PUD-Subarea B7","1729887270_BrittonCentralPUD-SubareaB7.pdf"],["Britton Central PUD-Subarea C2","1729887364_BrittonCentralPUD-SubareaC2.pdf"],["Britton Central PUD-Subarea C3","1729887414_BrittonCentralPUD-SubareaC3.pdf"],["Britton Central PUD-Subarea D2","1729887652_BrittonCentralPUD-SubareaD2.pdf"],["Britton Central PUD-Subarea D3","1729887699_BrittonCentralPUD-SubareaD3.pdf"],["Britton Central PUD-Subarea E1","1730118387_BrittonCentralPUD-SubareaE1.pdf"],["Britton Central PUD-Subarea E2","1730118650_BrittonCentralPUD-SubareaE2.pdf"],["Britton Central PUD-Subarea F1","1730118698_BrittonCentralPUD-SubareaF1.pdf"],["Britton Central PUD-Subarea G1","1730118740_BrittonCentralPUD-SubareaG1.pdf"],["Britton Davidson Roads PUD plan and text","1715113675_BrittonDavidsonRoadsPUDPlanAndTextBrittonFarms-UTD.pdf"],["Britton Lyman Redevelpment PUD McDonalds Plan And Text","1715113721_BrittonLymanRedevelopmentPUDMcDonaldsPlanAndText-UTD.pdf"],["Carraige Run","1756841117_Carraige Run.pdf"],["Carr Farms","1726150656_21-R-62 Approving Changes to Carr Farms PUD.pdf"],["Cemetery Road Properties Located between Leap and Lacon Roads PUD","1760034620_CemeteryRoadPropertiesLocatedBetweenLeapAndLaconRoadsPUD-UTD.pdf"],["Courtyards at Hayden Run PUD Concept Plan & Text","1715198609_Courtyards at Hayden Run PUD Concept Plan & Text-UTD.pdf"],["Coventry Manor Plans PUD","1715174742_CoventryManorPlans-UTD.pdf"],["Coventry Manor Text PUD","1715174763_CoventryManorText-UTD.pdf"],["Darby Glen","1756841266_Darby Glen.pdf"],["Darby Town Center PUD Text","1763064502_Darby Town Center (11-6-2025).pdf"],["Estates at Hoffman Farms Text and Plans","1715176163_EstatesAtHoffmanFarmsTextAndPlans-UTD.pdf"],["First Industrial PL Property PUD Concept Plan (NW Corner Britton Pkwy & Cemetery Rd)","1715276205_FirstIndustrialLPPropertyPUDConceptPlan (NW Corner Britton Pkwy&Cemetery Rd)-UTD.pdf"],["Hampton Reserve PUD (Oakmont Partners)","1726155160_Hampton Reserve PUD (Formerly Oakmont Partners).pdf"],["Heritage Lakes PUD","1715176575_HeritageLakesPUD-UTD.pdf"],["Heritage Lakes Parcel 050-008175","1756841582_Heritage Lakes Parcel 050-008175.pdf"],["Heritage Preserve PUD Plans","1715176608_HeritagePreservePUDplans-UTD.pdf"],["Heritage Preserve PUD Text","1715176636_HeritagePreservePUDText-UTD.pdf"],["Hilliard Grand Apartments","1756841782_Hilliard Grand Apartments.pdf"],["Hilliard Recreation and Wellness Center PUD","1755709835_HilliardRecreationAndWellnessCenterPUD.pdf"],["Hill Farm PUD","1746194859_Hill Farm PUD 5-2-25.pdf"],["Hill Farm II","1756843755_Hill Farm II.pdf"],["Hoffman Farms PUD","1715113302_HoffmanFarmsPlan-UTD.pdf"],["Hoffman Farms Text","1757012124_HoffmanFarmsText-UTD.pdf"],["Lakewood Plan and Text PUD","1715176797_LakewoodPlanAndText-UTD.pdf"],["Landmark Lofts Plans and Renderings","1715176901_LandmarkLoftsPlansAndRenderings-UTD.pdf"],["Landmark Lofts Text and Site plan","1715176946_LandmarkLoftsTextAndSitePlan-UTD.pdf"],["Mill Run PUD OhioHealth and Auto Body Collision & Glass","1763062929_MillRunPUD_OhioHealth and Auto Body Collision & Glass (11-6-2025).pdf"],["Mill Run Text 3687 Park Mill Run Drive","1715182740_MillRunText3687ParkMillRunDrive-UTD.pdf"],["Northampton Chase Text","1715182769_NorthamptonChaseText-UTD.pdf"],["Parkview Preserve","1756842286_Parkview Preserve.pdf"],["Patch Property PUD Concept Plan and Text (N Scioto Darby Rd &W Cosgray Rd)","1715275502_PatchPropertyPUDConceptPlanandText(N Scioto Darby Rd & W Cosgray Rd)-UTD.pdf"],["The Pointe","1756843125_The Pointe.pdf"],["River Crossing","1756843027_River Crossing.pdf"],["River Landings PUD and Regula PUD","1763064714_River Landings PUD and Regula PUD (11-6-2025).pdf"],["Silverton Farms Text","1715182994_SilvertonFarmsText-UTD.pdf"],["SOMA PUD","1728917248_SOMA PUD.pdf"],["Spears PUD","1726490335_Spears PUD.pdf"],["Sturbridge Court PUD","1726150182_17-R-27 Approving Changes to Sturbridge Court PUD.pdf"],["Square at Latham Park (PUD) with Gas Station","1726155501_Square at Latham PUD - Gas Station.pdf"],["Swensons PUD Text and Plans","1715183152_SwensonsPUDTextAndPlans-UTD.pdf"],["Tarlton Meadows Development HCD","1726490596_Tarlton Meadows Development HCD.pdf"],["Tarlton Meadows West (Buck & Others Text PUD)","1726490832_Tarlton Measows West (Buck & Others Text PUD).pdf"],["Trails Edge PUD 10-27-25","1761855867_Trails Edge PUD 10-27-25.pdf"],["Truepointe PUD (formerly SOMA PUD)","1726162965_Truepointe Development (SOMA PUD).pdf"],["Vessel Park PUD Text and Plans (2876 Hilliard Rome Rd)","1715183461_VesselParkPUDTextAndPlans-UTD.pdf"],["Vessel Park PUD 2880 Hilliard Rome Rd","1763065085_Vessel Park PUD 2880 Hilliard Rome Rd (2008).pdf"],["Wolpert Development","1756843343_Wolpert Development.pdf"],["Woods of the Scioto Text and Plan","1715183485_WoodsOfTheSciotoTextAndPlan-UTD.pdf"]];
function docProxyUrl(u) { return 'https://hilliard-assistant.ralley.workers.dev/api/doc?u=' + encodeURIComponent(u); }
function stripTags(s) { return htmlText(String(s || '')).replace(/\s+/g, ' ').trim(); }
function recordNumberIn(q) { const m = String(q || '').toUpperCase().match(/\b([A-Z]{1,5}-\d{2}-\d{1,6}[A-Z]?)\b/); return m ? m[1] : ''; }
function looksLikeAddress(q) { return /\b\d{1,5}\s+[A-Za-z0-9.' -]{2,}\b/.test(String(q || '')) && !/\b[A-Z]{1,5}-\d{2}-\d+/.test(String(q || '')); }

async function searchCitySite(q) {
  const out = { pages: [], documents: [], search_url: CITY_SITE + '/?s=' + encodeURIComponent(q) };
  const [p, m] = await Promise.all([
    fetch(CITY_SITE + '/wp-json/wp/v2/search?' + new URLSearchParams({ search: q, per_page: '8' }), { headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : []).catch(() => []),
    fetch(CITY_SITE + '/wp-json/wp/v2/media?' + new URLSearchParams({ search: q, per_page: '10', media_type: 'application' }), { headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : []).catch(() => [])
  ]);
  for (const x of (Array.isArray(p) ? p : [])) out.pages.push({ title: stripTags(x.title), url: x.url, kind: x.subtype === 'tribe_events' ? 'event' : x.subtype });
  for (const x of (Array.isArray(m) ? m : [])) {
    if (!/pdf|word|officedocument|excel/i.test(x.mime_type || '')) continue;
    out.documents.push({ title: stripTags(x.title && x.title.rendered), url: x.source_url, date: String(x.date || '').slice(0, 10), type: (x.mime_type || '').split('/').pop(), download_url: docProxyUrl(x.source_url) });
  }
  return out;
}
async function searchCivicWeb(q, page) {
  const search_url = CIVICWEB_BASE + '/filepro/documents/search?' + new URLSearchParams({ keywords: q, page: String(page || 1) });
  const r = await fetch(search_url, { headers: OBC_HEADERS, cf: { cacheTtlByStatus: { '200-299': 900, '400-599': 0 } } });
  if (!r.ok) throw new Error('CivicWeb HTTP ' + r.status);
  const html = await r.text();
  const i = html.indexOf('"initialSearchResults":');
  if (i < 0) throw new Error('CivicWeb search results not found in page (' + html.length + ' bytes)');
  let depth = 0, j = i + 23; const start = j;
  for (; j < html.length; j++) { const c = html[j]; if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { j++; break; } } }
  const obj = JSON.parse(html.slice(start, j));
  const documents = (obj.Results || []).filter(x => !x.Folder && x.IsPublic !== false && !x.Deleted).map(x => {
    const pdf = CIVICWEB_BASE + '/document/' + x.Id + '/';
    return {
      title: stripTags(x.TitleHtml), folder: stripTags(x.PathHtml), snippet: stripTags(x.SampleHtml).slice(0, 220),
      date: String(x.DateUpdated || '').slice(0, 10), size: x.FileSize || '', format: x.FileFormat || '',
      page_url: CIVICWEB_BASE + (x.LinkUrl || ('/filepro/documents/' + x.Id)), url: pdf, download_url: docProxyUrl(pdf)
    };
  });
  return { total: obj.Total || documents.length, page: obj.Page || 1, documents, search_url };
}
function pudTerms(q) { return String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['pud', 'hcd', 'the', 'and', 'text', 'texts', 'plan', 'plans', 'development', 'planned', 'unit', 'district', 'zoning', 'for', 'original', 'approved', 'copy', 'document', 'documents', 'subarea'].includes(w)); }
async function searchPudTexts(q) {
  const terms = pudTerms(q);
  if (!terms.length) return { book_url: PUD_BOOK_URL, documents: [], note: 'Name the PUD/HCD (e.g. "Alton Place", "Hoffman Farms") to find its development text and plans.' };
  const score = (hay) => { const h = hay.toLowerCase(); let n = 0; for (const t of terms) if (h.includes(t)) n++; return n; };
  const seen = new Set(); const documents = [];
  // 1) The Municode PUD book — the official library; cite its page as the home of PUD texts.
  for (const [title, file] of PUD_BOOK) {
    const sc = score(title + ' ' + file);
    if (!sc) continue;
    const u = PUD_BOOK_FILES + file; seen.add(u);
    documents.push({ title, source: 'Municode PUD book', page_url: PUD_BOOK_URL, url: u, download_url: docProxyUrl(u), score: sc + (sc === terms.length ? 2 : 0) });
  }
  // 2) The City zoning layer (same PDFs, keyed by district name/subarea) — catches anything not in the book.
  try {
    const u = 'https://maps.hilliardohio.gov/arcgis/rest/services/Hosted/Zoning_Districts_Public_View/FeatureServer/10/query?' + new URLSearchParams({ where: 'file1url IS NOT NULL', outFields: 'title,subareatitle,zoneclassnew,file1url', returnGeometry: 'false', resultRecordCount: '500', f: 'json' });
    const r = await fetch(u, { cf: { cacheTtlByStatus: { '200-299': 3600, '400-599': 0 } } });
    if (r.ok) for (const f of ((await r.json()).features || [])) {
      const a = f.attributes || {}; if (!a.file1url || seen.has(a.file1url)) continue;
      const sc = score((a.title || '') + ' ' + (a.subareatitle || '') + ' ' + a.file1url); if (!sc) continue;
      seen.add(a.file1url);
      documents.push({ title: (a.title || '') + (a.subareatitle ? ' — ' + a.subareatitle : ''), source: 'City zoning map (district text link)', district: a.zoneclassnew, url: a.file1url, download_url: docProxyUrl(a.file1url), score: sc });
    }
  } catch (e) { /* book results stand on their own */ }
  documents.sort((x, y) => y.score - x.score);
  return { book_url: PUD_BOOK_URL, total: documents.length, documents: documents.slice(0, 10).map(({ score, ...d }) => d), note: documents.length ? undefined : 'No PUD title matched; browse the book, or look the address up with lookup_zoning for its district text link.' };
}
async function openGovFileUrl(H, fileID) {
  try {
    const r = await fetch(PLCE_BASE + '/files/' + fileID, { headers: H });
    if (!r.ok) return null;
    const a = ((await r.json()).data || {}).attributes || {};
    return { name: a.fileName || a.name || ('file ' + fileID), url: a.downloadUrl || a.url || a.fileUrl || a.href || a.uploadUrl || null };
  } catch (e) { return null; }
}
const PUBLIC_ATTACHMENT_PREFIXES = ['PZ', 'BZA', 'CIV', 'PLR', 'CBLD', 'RBLD', 'S', 'ZC', 'INFA', 'PLAT', 'DEMO', 'ROW', 'DRV', 'POOL'];
async function openGovRecordByNumber(env, number) {
  const key = env.OPENGOV_API_KEY; if (!key) return { unavailable: true, reason: 'not_configured' };
  const H = { 'Authorization': 'Token ' + key, 'accept': 'application/vnd.api+json' };
  const r = await fetch(PLCE_BASE + '/records?' + new URLSearchParams({ 'filter[number]': number, 'page[size]': '5' }), { headers: H });
  if (!r.ok) return { unavailable: true, reason: 'records_' + r.status };
  const rec = ((await r.json()).data || []).find(x => String((x.attributes || {}).number || '').toUpperCase() === number) || null;
  if (!rec) return { found: false, number };
  const a = rec.attributes || {};
  const out = { found: true, number: a.number, status: a.status, date: String(a.submittedAt || a.createdAt || '').slice(0, 10), url: 'https://hilliardoh.portal.opengov.com/records/' + rec.id, attachments: [] };
  try {
    const ar = await fetch(PLCE_BASE + '/records/' + rec.id + '/attachments?page[size]=50', { headers: H });
    if (ar.ok) {
      const atts = (await ar.json()).data || [];
      const prefix = String(number).split('-')[0];
      const publicType = PUBLIC_ATTACHMENT_PREFIXES.includes(prefix);
      for (const at of atts) {
        const fid = (((at.relationships || {}).file || {}).data || {}).id;
        if (!fid) continue; // an empty attachment slot
        out.attachments.push({ name: (at.attributes || {}).name || ('file ' + fid), date: String((at.attributes || {}).updatedAt || '').slice(0, 10), download_url: publicType ? ('https://hilliard-assistant.ralley.workers.dev/api/doc?og=' + encodeURIComponent(fid)) : undefined });
      }
      if (!publicType && out.attachments.length) out.attachments_note = 'Attachments on this record type are not offered for download here; they can be viewed on the public portal record page if the City has made them public, or requested from the City Clerk.';
    }
  } catch (e) { out.attachments_error = e.message; }
  return out;
}
const LEGIS_NUMBER_RE = /\b(\d{2})-(R-)?(\d{1,3})\b/i;
// Ordinance/resolution numbers ("25-R-69", "26-22") are not indexed by CivicWeb's full-text search,
// so they are resolved through the catalogue in legislation-index.json (number -> document id).
async function findLegislationByNumber(env, q) {
  const m = String(q || '').match(LEGIS_NUMBER_RE);
  if (!m) return null;
  const number = (m[1] + '-' + (m[2] ? 'R-' : '') + m[3]).toUpperCase();
  try {
    const idx = await getLegislation(env);
    const docs = (idx && idx.documents) || [];
    const hits = docs.filter(d => String(d.number || '').toUpperCase() === number);
    const pattern = (idx && idx.documentUrlPattern) || (CIVICWEB_BASE + '/document/{docId}/');
    return {
      number, found: hits.length > 0,
      documents: hits.map(d => { const pdf = pattern.replace('{docId}', d.docId); return { title: (d.type || 'Legislation') + ' No. ' + d.number + (d.subject && !/^Item \d+$/.test(d.subject) ? ' — ' + d.subject : ''), adopted: [d.month, d.year].filter(Boolean).join(' '), page_url: CIVICWEB_BASE + '/filepro/documents/' + d.docId, url: pdf, download_url: docProxyUrl(pdf), source: 'CivicWeb Document Center' }; }),
      subject_words: hits.length ? hits[0].subject : '',
      note: hits.length ? undefined : 'Number not in the catalogue (covers 2024 onward). Older legislation: browse the CivicWeb library by year and month — Ordinances ' + CIVICWEB_BASE + '/filepro/documents/3770, Resolutions ' + CIVICWEB_BASE + '/filepro/documents/3775 — or ask the Clerk of Council.'
    };
  } catch (e) { return { number, found: false, note: 'catalogue unavailable: ' + e.message }; }
}
async function searchPublicRecords(env, input) {
  const q = String(input.query || '').trim();
  const want = new Set(Array.isArray(input.sources) && input.sources.length ? input.sources : ['city_site', 'legislation', 'pud', 'opengov']);
  // Source order matters to the model: Council/board library and the PUD book first, the City
  // website next, the OpenGov permit portal last (it is the right answer only for permit files).
  const out = { query: q, priority: ['legislation_by_number', 'legislation', 'pud_texts', 'city_site', 'opengov'], sources: {}, formal_request_note: 'If the resident wants records that are not published online, the City Clerk handles public records requests: (614) 876-7361, hilliardohio.gov.' };
  const jobs = [];
  const byNumber = await findLegislationByNumber(env, q);
  if (byNumber) out.sources.legislation_by_number = byNumber;
  // Full-text search ignores hyphenated numbers, so search on the remaining words (or the
  // catalogue subject) instead of the bare number.
  let kw = q.replace(LEGIS_NUMBER_RE, ' ').replace(/\b(resolution|ordinance|no\.?|number|copy|of|the|please|send|me|a|i|would|like|want|need)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!kw && byNumber && byNumber.subject_words) kw = String(byNumber.subject_words).replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!kw) kw = q;
  if (want.has('city_site')) jobs.push(searchCitySite(q).then(v => out.sources.city_site = v).catch(e => out.sources.city_site = { unavailable: true, reason: e.message, search_url: CITY_SITE + '/?s=' + encodeURIComponent(q) }));
  if (want.has('legislation')) jobs.push(searchCivicWeb(kw, 1).then(v => out.sources.legislation = Object.assign(v, { searched_for: kw, note: 'CivicWeb full-text search does not index numbers like 25-R-69; see legislation_by_number for an exact number match.' })).catch(e => out.sources.legislation = { unavailable: true, reason: e.message, search_url: CIVICWEB_BASE + '/filepro/documents/search?keywords=' + encodeURIComponent(kw), library: CIVICWEB_BASE + '/filepro/documents/?expanded=3769' }));
  if (want.has('pud')) jobs.push(searchPudTexts(q).then(v => out.sources.pud_texts = v).catch(e => out.sources.pud_texts = { unavailable: true, reason: e.message }));
  if (want.has('opengov')) {
    const num = recordNumberIn(q);
    if (num) jobs.push(openGovRecordByNumber(env, num).then(v => out.sources.opengov = v).catch(e => out.sources.opengov = { unavailable: true, reason: e.message }));
    else if (looksLikeAddress(input.address || q)) jobs.push(lookupPermitsOpenGov(env, input.address || q).then(v => out.sources.opengov = { location_url: v.location_url, records: (v.records || []).map(r => ({ number: r.number, type: r.type, status: r.status, date: r.date, url: r.url })), total: v.total, unavailable: v.unavailable, reason: v.reason, note: 'To list a record\'s attachments for download, call search_public_records again with that record number.' }).catch(e => out.sources.opengov = { unavailable: true, reason: e.message }));
    else out.sources.opengov = { note: 'Give an address or a record number (e.g. PZ-24-12) to list permit/planning records from the OpenGov public portal.', search_url: 'https://hilliardoh.portal.opengov.com/search' };
  }
  await Promise.all(jobs);
  return out;
}
const RECORDS_TOOL = {
  name: 'search_public_records',
  description: 'Public records lookup: searches the City of Hilliard\'s published sources and returns links (and downloadable copies) — hilliardohio.gov pages and uploaded PDFs, the CivicWeb Document Center (adopted ordinances and resolutions, Council and board minutes, staff memos, full-text searchable), PUD development texts (zoning layer -> hosted PDF), and the OpenGov public portal (permit, planning and code records by address or record number, with their attachments). Use whenever a resident asks for a record, document, copy, ordinance, resolution, minutes, agenda, PUD/HCD text, development plan, permit file, staff report, memo, contract, or "public records request", or asks where to find/download one. Results come back in priority order: legislation/minutes library, PUD book, City website, OpenGov. Returns URLs to cite plus a download_url per document for a copy.',
  input_schema: { type: 'object', properties: {
    query: { type: 'string', description: 'What they are looking for: a subject ("Alton Place"), ordinance/resolution number ("25-R-69"), PUD name, record number ("PZ-24-12"), or an address' },
    address: { type: 'string', description: 'Street address when the request concerns a specific property (optional)' },
    sources: { type: 'array', items: { type: 'string', enum: ['city_site', 'legislation', 'pud', 'opengov'] }, description: 'Limit to some sources; omit to search all' }
  }, required: ['query'] }
};

/* ---------------- Legislation drafting (STAFF ONLY) ----------------
   Gated on the STAFF_PASSWORD secret, checked in the Worker on every request. The
   staff-mode checkbox in the page is only a display convenience — it is set in the
   visitor's own browser and proves nothing, so it must never be what unlocks this.

   The Worker cannot browse CivicWeb (its Document Center is JavaScript-rendered) or
   parse PDFs, so the model library is pre-built: legislation-index.json carries the
   full text of a few model documents plus a catalogue of adopted legislation. Rebuild
   and republish that file to add more models. */
const LEGISLATION_DEFAULT_URL = 'https://hilliardohio.github.io/chat/legislation-index.json';
async function getLegislation(env) {
  try {
    const cached = await env.KV.get('legis:cache');
    if (cached) {
      const o = JSON.parse(cached);
      if (Date.now() - o.ts < 6 * 3600 * 1000) return o.data;
    }
  } catch (e) {}
  const url = (await env.KV.get('config:legislationUrl')) || LEGISLATION_DEFAULT_URL;
  // Cache successes only. A plain cacheTtl would also cache a 404 — which happens
  // naturally in the minute between committing the file and GitHub Pages republishing
  // it — and that 404 would then persist long after the file went live.
  const r = await fetch(url, { cf: { cacheTtlByStatus: { '200-299': 3600, '300-399': 0, '400-499': 0, '500-599': 0 } } });
  if (!r.ok) throw new Error('legislation index fetch failed (' + r.status + ') — if the file was just committed, GitHub Pages may still be republishing; try again in a minute');
  const data = await r.json();
  try { await env.KV.put('legis:cache', JSON.stringify({ ts: Date.now(), data })); } catch (e) {}
  return data;
}
// Score catalogue entries and models against the request so the draft is built from a
// genuinely comparable document rather than whichever one happens to be first.
const LEGIS_STOP = new Set(['the','a','an','and','or','for','of','to','in','on','at','is','are','be','draft','new','resolution','ordinance','staff','report','city','hilliard','please','need','council']);
function legisTerms(q) {
  return [...new Set(String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !LEGIS_STOP.has(w)))];
}
function scoreLegis(text, terms) {
  const t = String(text || '').toLowerCase();
  let s = 0;
  for (const w of terms) if (t.includes(w)) s++;
  return s;
}
async function findLegislationModels(env, query) {
  try {
    const idx = await getLegislation(env);
    const terms = legisTerms(query);
    const models = (idx.models || [])
      .map(m => ({ m, s: scoreLegis(m.title + ' ' + m.kind + ' ' + m.text, terms) }))
      .sort((a, b) => b.s - a.s);
    const related = (idx.documents || [])
      .map(d => ({ d, s: scoreLegis(d.subject, terms) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map(x => ({
        number: x.d.number, type: x.d.type, subject: x.d.subject,
        adopted: x.d.month + ' ' + x.d.year,
        url: (idx.documentUrlPattern || '').replace('{docId}', x.d.docId)
      }));
    return {
      model: models.length && models[0].s > 0 ? models[0].m : (models[0] ? models[0].m : null),
      model_was_close_match: !!(models.length && models[0].s > 0),
      other_models: models.slice(1, 3).map(x => ({ number: x.m.number, title: x.m.title, kind: x.m.kind })),
      related_adopted_legislation: related,
      index_generated: idx.generated,
      catalogue_size: (idx.documents || []).length
    };
  } catch (e) {
    return { unavailable: true, reason: (e && e.message) || 'error' };
  }
}
/* Appended to the system prompt only for verified staff. Mirrors the Cowork
   ordinance-prep skill: model-first, flag rather than invent, nothing that implies
   review or adoption that hasn't happened. */
const STAFF_DRAFTING_PROMPT = `== STAFF MODE: LEGISLATION DRAFTING (verified City staff only) ==
You are talking to a verified City of Hilliard staff member. In addition to everything above, you can draft Council legislation.

- WHEN TO DRAFT: if they ask you to draft, prepare or write an ordinance, resolution, staff report, Council packet item or agenda item — or describe a Council-approvable action (property transfer, easement, right-of-way vacation, acceptance of public infrastructure, zoning amendment, agreement, fee change, appropriation, contract award).
- ALWAYS call draft_legislation FIRST with a short description of what's needed. It returns a model document's full text plus related adopted legislation. Never draft from memory — the result would use conventions the City does not have.
- ACCEPTANCE OF PUBLIC INFRASTRUCTURE: when the legislation accepts public improvements (sanitary sewer, storm sewer, waterline, streets, lift station) from a developer, ALSO call search_infrastructure_records — with the INFA number if the staff member gave one, otherwise with the project/developer/street keywords. The OpenGov INFA record is the source of truth for the Project Name, P Number(s), Description of Infrastructure, which infrastructure types are included, Civil Plan Set Number and Maintenance Bond number/amount; use those values in the WHEREAS clauses, the caption and Section 1, and cite the INFA number in the staff report.
  * If project_details_readable is false (the Forms API isn't enabled yet), show the staff member the matching INFA record numbers with dates and ask which one applies, then draft with [Project Name], [P Number], [description of infrastructure] etc. as bracketed blanks and name the INFA record in the staff report so they can fill from it. Do not guess project numbers.
  * If several records could match, list them with number, date and location and ask rather than picking one.
- CHECK FOR DUPLICATES: look at related_adopted_legislation in the result. If something there already appears to cover this exact action, say so plainly, name it with its number and date, and ask what they actually need before drafting. Drafting a duplicate wastes staff time and creates a confusing record.
- CONFIRM THE MODEL: name the model you're using in one line ("modeling from Resolution 26-R-74, the Alton Place sanitary sewer acceptance"). If model_was_close_match is false, say the library has no close match, name what you're falling back to, and ask whether to continue.
- FOLLOW THE MODEL exactly — caption style, WHEREAS phrasing and order, section numbering, enacting language, signature and clerk-certificate blocks. Substitute the new facts.
- FLAG, NEVER INVENT. Any fact you were not given goes inline in square brackets naming just the missing thing — [developer name], [project number], [parcel number], [not-to-exceed amount], [date of P&Z recommendation] — placed exactly where the fact belongs. Keep them short and descriptive so the reader can fill them in without hunting for context. Do NOT write "NEEDS CONFIRMATION" or any similar label; the brackets are the signal. This applies to project numbers, parcel numbers, legal descriptions, dollar figures, dates, developer names and the legislation number itself (the Clerk assigns it). A draft with five bracketed blanks is useful; one with five invented parcel numbers is worse than useless because the errors are invisible.
- WHAT TO LEAVE OUT of the legislation, even though the model documents contain them:
  * the header line that begins "Resolution:" or "Ordinance:" with the number, Adopted and Effective — omit it entirely and open with the all-caps caption
  * the entire execution block at the end — everything from "ATTEST:" through the Certificate of the Clerk and "IN TESTIMONY WHEREOF". Stop after the final numbered SECTION. The Clerk adds these.
  Never write "Approved as to form" as though it happened.
- OUTPUT FORMAT: put the legislation between the exact markers <<<DRAFT LEGISLATION>>> and <<<END DRAFT LEGISLATION>>>, and the staff report between <<<STAFF REPORT>>> and <<<END STAFF REPORT>>>. The page turns each into a downloadable Word file. Plain text inside the markers — no markdown, no asterisks, no # headers. Separate every paragraph, WHEREAS clause and SECTION with a blank line; the Word converter uses blank lines to find paragraph breaks, so text run together will come out as one block.
- STAFF REPORT: no memo header — omit TO, FROM, DATE and RE entirely. Open with a "Summary" heading followed by two to four sentences stating plainly what Council is being asked to approve, for whom, and for how much: someone reading only that paragraph should understand the request without reading the ordinance. Write it in plain language, not legislative language — no WHEREAS phrasing, no all-caps caption text. Then follow the model's headings and order: Background, Analysis, Fiscal Impact, Recommendation. Put each heading on its own line with a blank line before and after it.
- Do NOT add a "Drafting notes" section, a list of the bracketed blanks, or any other drafting commentary to the staff report. It ends at the Recommendation. The documents are working drafts meant to be edited and filed, and an appended checklist has to be deleted by hand every time.
- Put that information in the chat instead, after the closing marker: name the model document you used with its number, then list the bracketed blanks that need filling in. Keep it to a few lines. Don't recap the draft itself — they are about to read it.
- These are unreviewed working drafts that go to the Law Director before Council. Say so if it's the first draft in the conversation.`;
/* Chapter 917 weed and grass notices. The letter is statutory boilerplate with a handful
   of per-property fields, so the risk isn't the prose — it's addressing it wrongly. Service
   has to reach the owner of record, which is why the owner-lookup tool deliberately returns
   the Auditor OWNER mailing address and never the tax-bill address. */
const CODE_LETTER_TOOL = {
  name: 'lookup_owner_for_notice',
  description: 'Staff only. Look up the owner of record, parcel number and owner mailing address for one Hilliard property address from Franklin County Auditor records, for addressing a code enforcement notice. Call once per address. Returns flags for absentee/business-entity owners that need a Secretary of State check.',
  input_schema: {
    type: 'object',
    properties: { address: { type: 'string', description: 'One Hilliard street address, e.g. "3399 Crandon St"' } },
    required: ['address']
  }
};
/* Ohio Secretary of State business search. Reverse-engineered from the public site:
     GET https://businesssearchapi.ohiosos.gov/NS_<NAME>_X   -> { data: [ {business_name,
         business_type, status, charter_num, business_location, county_name, ...} ] }
     GET https://businesssearchapi.ohiosos.gov/VD_<charter>  -> { data: [ {registrant:[agent]},
         {firstpanel:{status,...}}, ... ] }
   The API is behind Cloudflare bot management, so this may be refused. Every failure path
   returns { unavailable: true } and the letter falls back to the manual-check flag — an
   unverifiable answer is never presented as a verified one. */
const SOS_API = 'https://businesssearchapi.ohiosos.gov/';
const SOS_HEADERS = {
  'Accept': 'application/json, text/javascript, */*; q=0.01',
  'Origin': 'https://businesssearch.ohiosos.gov',
  'Referer': 'https://businesssearch.ohiosos.gov/',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'
};
const SOS_SUFFIX_RE = /\b(LLC|L\.?L\.?C\.?|LTD\.?|INC\.?|CORP\.?|CORPORATION|CO\.?|LP|L\.?P\.?|LLP|COMPANY)\b\.?$/i;
function sosNorm(s) { return String(s || '').toUpperCase().replace(/[.,'"&]/g, ' ').replace(/\s+/g, ' ').trim(); }
async function sosSearch(name) {
  const r = await fetch(SOS_API + 'NS_' + encodeURIComponent(name) + '_X', { headers: SOS_HEADERS, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('SOS search HTTP ' + r.status);
  const j = await r.json();
  return Array.isArray(j.data) ? j.data : [];
}
async function lookupSosEntity(ownerName) {
  const raw = String(ownerName || '').trim();
  if (!raw) return { unavailable: true, reason: 'no owner name' };
  try {
    // Exact-ish name first, then without the entity suffix, per the directions.
    const tries = [...new Set([raw, raw.replace(SOS_SUFFIX_RE, '').trim()].filter(Boolean))];
    let rows = [], usedQuery = null;
    for (const q of tries) { rows = await sosSearch(q); usedQuery = q; if (rows.length) break; }
    if (!rows.length) return { found: false, searched: tries, note: 'No entity by this name in the Ohio Secretary of State business search.' };
    const want = sosNorm(raw), wantBare = sosNorm(raw.replace(SOS_SUFFIX_RE, ''));
    const score = x => {
      const n = sosNorm(x.business_name);
      let s = 0;
      if (n === want) s += 10; else if (sosNorm(n.replace(SOS_SUFFIX_RE, '')) === wantBare) s += 6; else if (n.startsWith(wantBare)) s += 3;
      if (/^active$/i.test(x.status || '')) s += 2;
      return s;
    };
    const best = rows.map(x => ({ x, s: score(x) })).sort((a, b) => b.s - a.s)[0];
    const e = best.x;
    let agent = null, panel = null;
    try {
      const d = await fetch(SOS_API + 'VD_' + encodeURIComponent(e.charter_num), { headers: SOS_HEADERS, cf: { cacheTtl: 0 } });
      if (d.ok) {
        const dj = await d.json();
        const part = k => { const o = (dj.data || []).find(v => v && Object.keys(v)[0] === k); return o ? o[k] : null; };
        const reg = part('registrant'); agent = Array.isArray(reg) ? reg[0] : reg;
        const fp = part('firstpanel'); panel = Array.isArray(fp) ? fp[0] : fp;
      }
    } catch (err) {}
    const agentAddr = agent ? [agent.contact_addr1, (agent.contact_addr2 && agent.contact_addr2 !== '-') ? agent.contact_addr2 : null].filter(Boolean).join(', ') : null;
    const agentCsz = agent ? [agent.contact_city, agent.contact_state, agent.contact_zip9].filter(Boolean).join(' ').replace(/ (\w\w) /, ', $1 ') : null;
    return {
      found: true,
      exact_match: best.s >= 10,
      entity_name: e.business_name,
      entity_number: e.charter_num,
      entity_type: e.business_type,
      status: (panel && panel.status) || e.status,
      location: [e.business_location, e.county_name ? e.county_name + ' County' : null, e.state_name].filter(Boolean).join(', '),
      statutory_agent_name: agent ? agent.contact_name : undefined,
      statutory_agent_street: agentAddr || undefined,
      statutory_agent_city_state_zip: agentCsz || undefined,
      agent_status: agent ? (agent.contact_status === 'A' ? 'Active' : agent.contact_status) : undefined,
      other_matches: rows.filter(x => x !== e).slice(0, 4).map(x => x.business_name + ' (#' + x.charter_num + ', ' + x.status + ')'),
      searched: usedQuery,
      source: 'Ohio Secretary of State Business Search, businesssearch.ohiosos.gov'
    };
  } catch (err) {
    return { unavailable: true, reason: (err && err.message) || 'error', note: 'The Ohio SOS business search could not be reached automatically. Confirm the entity manually at businesssearch.ohiosos.gov.' };
  }
}
/* ---------------- OpenGov Grass/weed complaint record creation (STAFF ONLY) ----------------
   What the API supports today, verified against the live system on 2026-09-08:
     POST /records {typeID:6538}                 -> draft record            (works)
     PATCH /records/{id}/primary-location        -> sets the property       (works)
     PATCH /records/{id}/form                    -> 501 NOT IMPLEMENTED     (OpenGov hasn't built it)
     POST /files -> PUT bytes to uploadUrl -> POST /records/{id}/attachments {fileID}   (works)
   So this creates the draft, pins the location, attaches the notice, and hands back the
   draft link plus the field values for a staff member to paste. Re-check the form endpoint
   periodically; when it stops returning 501, wire the values through. */
const GRASS_WEED_TYPE_ID = 6538;
const OG_DRAFT_URL = 'https://hilliardoh.workflow.opengov.com/#/create/form/';
const OG_RECORD_URL = 'https://hilliardoh.workflow.opengov.com/#/explore/records/';
// Minimal Word-compatible HTML for the notice, mirroring the page's formatter so the
// attached file matches what the staff member downloaded.
function noticeDocHtml(title, bodyText) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocks = String(bodyText || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const ps = blocks.map((raw, i) => {
    const b = raw.replace(/\s*\n\s*/g, ' ').trim();
    if (i === 0 || /^(NOTICE|OF VIOLATION|CODIFIED ORDINANCES|\d{4} GROWING SEASON|\(Ord\. No\.)/.test(b))
      return '<p style="text-align:center;font-weight:bold;margin:0 0 4pt">' + esc(raw).replace(/\n/g, '<br>') + '</p>';
    if (/^(Sincerely,)$/i.test(b)) return '<p style="margin:16pt 0 0">' + esc(b) + '</p>';
    if (b.length < 60 && !/[.;:]$/.test(b) && blocks.indexOf(raw) > blocks.length - 6) return '<p style="margin:0">' + esc(b) + '</p>';
    return '<p style="margin:0 0 10pt;text-align:justify">' + esc(b) + '</p>';
  });
  return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><meta name="ProgId" content="Word.Document"><title>' + esc(title) + '</title><style>@page WordSection1{size:8.5in 11.0in;margin:1.0in}div.WordSection1{page:WordSection1}body,p{font-family:"Times New Roman",Times,serif;font-size:12.0pt}</style></head><body lang="EN-US"><div class="WordSection1">' + ps.join('\n') + '</div></body></html>';
}
/* Form-field writing. Per OpenGov support (2026-09-09): the Record Forms endpoints require
   the new Forms version, scheduled for this community on 2026-10-01 (or earlier on request
   under the limited release); until then they return 501. Once live, form data is written
   to a SUBMITTED record, so the order is: submit -> write fields.
   Strategy: probe form-write on the draft first. A 501 means not enabled -> leave it a
   draft and hand back the paste list (never submit a blank numbered record). Anything
   else means forms are live -> submit, write, report exactly which fields landed. */
const GW_FIELD_MAP = [
  // form_values key -> form field label as OpenGov defines it (first match wins)
  ['description', 'Please describe the specific grass/weed complaint.'],
  ['owner_agent_name', 'Owner/Agent Name'],
  ['owner_address', "Owner's Address"],
  ['city', 'City'], ['state', 'State'], ['zip', 'Zip code'],
  ['tax_district', 'Tax district'], ['parcel_number', 'Parcel number'],
  ['investigation_conducted_on', 'Investigation conducted on'],
  ['zoning_code_violation', 'Zoning Code violation'],
  ['zoning_date_assigned', 'Zoning date assigned'],
  ['how_mailed', 'How will this letter be mailed'],
  ['signature', 'Signature'], ['title', 'Title'], ['phone', 'Phone number'], ['email', 'Email']
];
async function gwFormFields(H) {
  const r = await fetch(PLCE_BASE + '/record-types/' + GRASS_WEED_TYPE_ID + '/form', { headers: H });
  if (!r.ok) return null;
  const j = await r.json();
  return (j.data && j.data.attributes && j.data.attributes.fields) || null;
}
function gwBuildFieldWrites(fields, values) {
  const writes = [], unmapped = [];
  for (const [key, label] of GW_FIELD_MAP) {
    const v = values && values[key];
    if (v == null || v === '') continue;
    const f = fields.find(x => x.label === label) || fields.find(x => x.label.toLowerCase() === label.toLowerCase());
    if (f) writes.push({ id: f.id, label: f.label, value: String(v) }); else unmapped.push(key);
  }
  return { writes, unmapped };
}
async function gwWriteForm(HJ, recordId, writes) {
  // Try the two plausible JSON:API shapes; report the first non-501 outcome.
  const shapes = [
    { data: { id: String(recordId), type: 'formData', attributes: { fields: writes.map(w => ({ id: w.id, value: w.value })) } } },
    { data: { id: String(recordId), type: 'formData', attributes: Object.fromEntries(writes.map(w => [w.id, w.value])) } }
  ];
  let last = null;
  for (const body of shapes) {
    const r = await fetch(PLCE_BASE + '/records/' + recordId + '/form', { method: 'PATCH', headers: HJ, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (e) {}
    last = { status: r.status, ok: r.ok, detail: (j && j.errors) ? j.errors.map(e => e.detail || e.title).join(' | ').slice(0, 300) : undefined };
    if (r.status === 501) return Object.assign(last, { not_enabled: true });
    if (r.ok) return last;
  }
  return last;
}
async function createGrassWeedComplaint(env, input) {
  if (!env.OPENGOV_API_KEY) return { unavailable: true, reason: 'OPENGOV_API_KEY not set' };
  const H = { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' };
  const HJ = Object.assign({ 'Content-Type': 'application/vnd.api+json' }, H);
  const steps = [];
  const fail = (step, r, extra) => ({ created: false, failed_step: step, http_status: r && r.status, detail: extra, steps });
  const jsonOf = async r => { try { return await r.json(); } catch (e) { return null; } };
  const errDetail = j => (j && j.errors) ? j.errors.map(e => e.detail || e.title).join(' | ') : undefined;
  try {
    // 1. Location
    const a = parseAddress(input.address || '');
    if (!a.streetNo) return { created: false, failed_step: 'location', detail: 'Address needs a house number and street.' };
    const found = await findLocation(H, a.streetNo, a.streetName, a.streetNameFull);
    if (found.auth) return { unavailable: true, reason: 'OpenGov API key lacks Location Read' };
    if (!found.loc) return { created: false, failed_step: 'location', detail: 'No OpenGov location matches "' + input.address + '". The record must be tied to an OpenGov location; add the address in OpenGov first or check the spelling.' };
    const loc = found.loc;
    steps.push({ step: 'location', ok: true, location_id: loc.id });
    // 2. Draft record
    let r = await fetch(PLCE_BASE + '/records', { method: 'POST', headers: HJ, body: JSON.stringify({ data: { type: 'record', attributes: { typeID: GRASS_WEED_TYPE_ID } } }) });
    let j = await jsonOf(r);
    if (!r.ok || !j || !j.data) return fail('create_record', r, errDetail(j));
    const recordId = String(j.data.id);
    steps.push({ step: 'create_record', ok: true, record_id: recordId });
    // 3. Primary location
    r = await fetch(PLCE_BASE + '/records/' + recordId + '/primary-location', { method: 'PATCH', headers: HJ, body: JSON.stringify({ data: { type: 'location', id: String(loc.id) } }) });
    if (!r.ok) { j = await jsonOf(r); steps.push({ step: 'set_location', ok: false, detail: errDetail(j) }); }
    else steps.push({ step: 'set_location', ok: true });
    // 4-6. Attach the notice
    let attachment = { attached: false };
    if (input.letter_text) {
      const fileName = (input.letter_filename || ('Chapter 917 Notice - ' + (a.streetNo + ' ' + a.streetNameFull))).replace(/[\\/:*?"<>|]/g, '').slice(0, 120) + '.doc';
      r = await fetch(PLCE_BASE + '/files', { method: 'POST', headers: HJ, body: JSON.stringify({ data: { type: 'file', attributes: { fileName } } }) });
      j = await jsonOf(r);
      if (!r.ok || !j || !j.data) attachment = { attached: false, failed_step: 'create_file', detail: errDetail(j) };
      else {
        const fileId = String(j.data.id), uploadUrl = j.data.attributes && j.data.attributes.uploadUrl;
        const html = noticeDocHtml(fileName, input.letter_text);
        const up = await fetch(uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': 'application/msword' }, body: html });
        if (!up.ok) attachment = { attached: false, failed_step: 'upload_bytes', http_status: up.status, detail: (await up.text()).slice(0, 200) };
        else {
          r = await fetch(PLCE_BASE + '/records/' + recordId + '/attachments', { method: 'POST', headers: HJ, body: JSON.stringify({ data: { type: 'recordAttachment', attributes: { fileID: fileId } } }) });
          j = await jsonOf(r);
          attachment = r.ok ? { attached: true, file_id: fileId, file_name: fileName } : { attached: false, failed_step: 'attach', http_status: r.status, detail: errDetail(j) || JSON.stringify(j).slice(0, 200) };
        }
      }
    }
    steps.push(Object.assign({ step: 'attachment' }, attachment));
    const locationText = (loc.attributes && (loc.attributes.streetNo + ' ' + loc.attributes.streetName)) || input.address;

    // 7. Form fields — only if OpenGov has enabled the Forms API for this community.
    const fields = await gwFormFields(H);
    const { writes, unmapped } = fields ? gwBuildFieldWrites(fields, input.form_values) : { writes: [], unmapped: [] };
    let probe = writes.length ? await gwWriteForm(HJ, recordId, writes) : { not_enabled: true, status: 0 };
    steps.push({ step: 'form_probe_on_draft', status: probe.status, not_enabled: !!probe.not_enabled, detail: probe.detail });

    if (probe.not_enabled) {
      // Forms API not live yet: stay a DRAFT so nothing numbered exists with blank fields.
      return {
        created: true, record_id: recordId, status: 'DRAFT — not yet submitted',
        draft_url: OG_DRAFT_URL + recordId, location: locationText, attachment,
        form_fields_not_set: true,
        why: 'OpenGov has not yet enabled the Record Forms API for this community (scheduled 2026-10-01; earlier on request). Form values must be pasted in by a staff member, who then clicks Create Record.',
        form_values_to_paste: input.form_values || {}, steps
      };
    }

    // Forms API is live. Submit the draft, then write the fields.
    let submitted = false;
    if (!probe.ok) {
      r = await fetch(PLCE_BASE + '/records/' + recordId, { method: 'PATCH', headers: HJ, body: JSON.stringify({ data: { type: 'record', id: recordId, attributes: { status: 'ACTIVE' } } }) });
      j = await jsonOf(r);
      submitted = r.ok;
      steps.push({ step: 'submit', ok: r.ok, status: r.status, detail: errDetail(j) });
      if (r.ok) { probe = await gwWriteForm(HJ, recordId, writes); steps.push({ step: 'form_write_after_submit', status: probe.status, ok: probe.ok, detail: probe.detail }); }
    } else {
      // Writing on the draft worked; submit it now.
      r = await fetch(PLCE_BASE + '/records/' + recordId, { method: 'PATCH', headers: HJ, body: JSON.stringify({ data: { type: 'record', id: recordId, attributes: { status: 'ACTIVE' } } }) });
      j = await jsonOf(r); submitted = r.ok;
      steps.push({ step: 'submit', ok: r.ok, status: r.status, detail: errDetail(j) });
    }
    let number = null;
    try { const rr = await fetch(PLCE_BASE + '/records/' + recordId, { headers: H }); const jj = await jsonOf(rr); number = jj && jj.data && jj.data.attributes && jj.data.attributes.number; } catch (e) {}
    const fieldsOk = !!probe.ok;
    return {
      created: true, record_id: recordId, record_number: number || undefined,
      status: submitted ? (fieldsOk ? 'ACTIVE — submitted with form fields filled' : 'ACTIVE — submitted but form fields FAILED to write; complete them by hand') : 'DRAFT — submit failed',
      record_url: submitted ? OG_RECORD_URL + recordId + '/details' : undefined,
      draft_url: submitted ? undefined : OG_DRAFT_URL + recordId,
      location: locationText, attachment,
      form_fields_written: fieldsOk ? writes.map(w => w.label) : [],
      form_fields_not_written: fieldsOk ? unmapped : Object.keys(input.form_values || {}),
      form_values_to_paste: fieldsOk ? undefined : (input.form_values || {}),
      form_write_detail: probe.detail, steps
    };
  } catch (e) {
    return { created: false, failed_step: 'exception', detail: (e && e.message) || 'error', steps };
  }
}
const CREATE_GW_TOOL = {
  name: 'create_grass_weed_complaint',
  description: 'Staff only. Create a Grass/weed complaint DRAFT record in OpenGov for a property: sets the location, attaches the Chapter 917 notice as a Word file, and returns the draft link. OpenGov\'s API cannot fill form fields yet, so pass the values in form_values and they are returned for the staff member to paste. Call once per address, AFTER lookup_owner_for_notice and after writing the letter.',
  input_schema: {
    type: 'object',
    properties: {
      address: { type: 'string', description: 'Property street address, e.g. "3399 Crandon St"' },
      letter_text: { type: 'string', description: 'The complete plain-text notice exactly as written between the markers' },
      letter_filename: { type: 'string', description: 'Optional file name without extension' },
      form_values: {
        type: 'object',
        description: 'The record form values, for the staff member to paste: description, owner_agent_name, owner_address, city, state, zip, tax_district, parcel_number, investigation_conducted_on, zoning_code_violation, zoning_date_assigned, how_mailed, signature, title, phone, email',
        additionalProperties: { type: 'string' }
      }
    },
    required: ['address', 'letter_text', 'form_values']
  }
};
/* ---------------- Acceptance of Public Infrastructure (INFA) records ----------------
   Record type 6551. The project facts legislation needs — Project Name, P Number,
   Description of Infrastructure, the infrastructure-type checkboxes, bond numbers —
   are FORM fields, which the API can't read until OpenGov enables the Forms API for
   this community (501 until then; scheduled 2026-10-01). Record number, status, dates,
   location and applicant are readable now. This returns everything readable and marks
   the rest, so the legislation drafter brackets what it can't verify instead of guessing. */
const INFA_TYPE_ID = 6551;
const INFA_FORM_LABELS = ['Project Name', 'P Number', 'Description of Infrastructure', 'Sanitary Sewer', 'Storm Sewer', 'Waterline', 'Street Segment(s)', 'Lift Station', 'Other', 'Please describe other infrastructure', 'Civil Plan Set Number', 'Maintenance Bond #', 'Maintenance Bond Amount', 'Performance Bond #', 'Performance Bond Amount', 'Legislation #', 'Date of Acceptance', 'Conditions of Acceptance of Privately Installed Infrastructure'];
async function infaFormData(H, recordId) {
  // Returns { available:false } on 501, else a label->value map for the fields above.
  try {
    const r = await fetch(PLCE_BASE + '/records/' + recordId + '/form', { headers: H });
    if (r.status === 501) return { available: false, reason: 'Forms API not yet enabled for this community' };
    if (!r.ok) return { available: false, reason: 'HTTP ' + r.status };
    const j = await r.json();
    const fields = (j.data && j.data.attributes && (j.data.attributes.fields || j.data.attributes.sections)) || [];
    const flat = Array.isArray(fields) ? fields.flatMap(f => f.fields ? f.fields : [f]) : [];
    const out = {};
    for (const f of flat) if (f && f.label && INFA_FORM_LABELS.includes(f.label) && f.value != null && f.value !== '') out[f.label] = f.value;
    return { available: true, values: out };
  } catch (e) { return { available: false, reason: (e && e.message) || 'error' }; }
}
async function infaRecordSummary(H, rec) {
  const id = String(rec.id), at = rec.attributes || {};
  let location = null, applicant = null;
  try { const r = await fetch(PLCE_BASE + '/records/' + id + '/primary-location', { headers: H }); if (r.ok) { const j = await r.json(); const a = (j.data && (Array.isArray(j.data) ? j.data[0] : j.data) || {}).attributes || {}; location = [a.streetNo, a.streetName].filter(Boolean).join(' ').trim() || null; } } catch (e) {}
  try { const r = await fetch(PLCE_BASE + '/records/' + id + '/applicant', { headers: H }); if (r.ok) { const j = await r.json(); const a = (j.data && (Array.isArray(j.data) ? j.data[0] : j.data) || {}).attributes || {}; applicant = [a.firstName, a.lastName].filter(Boolean).join(' ') || a.email || null; } } catch (e) {}
  const form = await infaFormData(H, id);
  return {
    record_number: at.number, record_id: id, status: at.status,
    submitted: at.submittedAt ? String(at.submittedAt).slice(0, 10) : undefined,
    location, applicant,
    project_details: form.available ? form.values : undefined,
    project_details_unavailable: form.available ? undefined : form.reason,
    url_public: 'https://hilliardoh.portal.opengov.com/records/' + id,
    url_staff: OG_RECORD_URL + id + '/details'
  };
}
async function searchInfrastructureRecords(env, input) {
  if (!env.OPENGOV_API_KEY) return { unavailable: true, reason: 'OPENGOV_API_KEY not set' };
  const H = { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' };
  try {
    const q = String(input.query || '').trim();
    const numMatch = q.match(/\bINFA-\d{2}-\d+\b/i);
    // Pull every INFA record (67 today; paged), newest last.
    let all = [];
    for (let page = 1; page <= 10; page++) {
      const r = await fetch(PLCE_BASE + '/records?' + new URLSearchParams({ 'filter[recordTypeID]': String(INFA_TYPE_ID), 'page[size]': '100', 'page[number]': String(page) }), { headers: H });
      if (r.status === 401 || r.status === 403) return { unavailable: true, reason: 'API key cannot read Acceptance of Public Infrastructure records' };
      if (!r.ok) break;
      const j = await r.json(); const rows = j.data || [];
      all = all.concat(rows); if (rows.length < 100) break;
    }
    all = all.filter(r => r.attributes && r.attributes.number); // drop drafts
    let picked;
    if (numMatch) picked = all.filter(r => r.attributes.number.toUpperCase() === numMatch[0].toUpperCase());
    else picked = all.slice(-Number(input.limit || 8));   // most recent
    const summaries = [];
    for (const rec of picked) summaries.push(await infaRecordSummary(H, rec));
    // If project details are readable, allow name/P-number matching across the recent set.
    const terms = legisTerms(q);
    const withDetails = summaries.filter(s => s.project_details);
    const scored = withDetails.length && terms.length && !numMatch
      ? summaries.map(s => ({ s, sc: scoreLegis(JSON.stringify(s.project_details || {}) + ' ' + (s.location || ''), terms) })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).map(x => x.s)
      : null;
    return {
      total_infa_records: all.length,
      query: q || undefined,
      matched_by: numMatch ? 'record number' : (scored ? 'project details / address keywords' : 'most recent'),
      records: scored && scored.length ? scored : summaries,
      project_details_readable: withDetails.length > 0,
      note: withDetails.length ? undefined
        : 'OpenGov has not yet enabled the Forms API for this community, so Project Name, P Number, infrastructure description and bond numbers cannot be read from these records. Record numbers, dates, location and applicant are shown. Ask the staff member which INFA record applies, and bracket the project details in the draft rather than inventing them. Scheduled to become readable 2026-10-01.'
    };
  } catch (e) { return { unavailable: true, reason: (e && e.message) || 'error' }; }
}
const INFA_TOOL = {
  name: 'search_infrastructure_records',
  description: 'Staff only. Look up Acceptance of Public Infrastructure (INFA) records in OpenGov to source the project name, P number, infrastructure description and bond details for acceptance legislation. Pass an INFA record number if known, or project/developer/street keywords; with no query it returns the most recent records.',
  input_schema: { type: 'object', properties: { query: { type: 'string', description: 'INFA-26-13, or keywords like "Alton Place Section 2 sanitary", or empty for most recent' }, limit: { type: 'number', description: 'How many recent records to return when no number is given (default 8)' } } }
};
const SOS_TOOL = {
  name: 'lookup_sos_entity',
  description: 'Staff only. Look up a business entity in the Ohio Secretary of State business search by owner name: returns registered name, entity number, status, type, and the statutory agent name and address for service. Call when an owner of record is a business entity or the parcel is non-residential.',
  input_schema: { type: 'object', properties: { owner_name: { type: 'string', description: 'Owner name exactly as shown on the Auditor record, e.g. "FAST AND FAIR LLC"' } }, required: ['owner_name'] }
};
const CODE_LETTER_PROMPT = `== STAFF MODE: CHAPTER 917 WEED & GRASS NOTICES ==
When a staff member asks for a weed notice, grass notice, code enforcement letter or Chapter 917 notice for one or more addresses:

- FIRST, before any lookup or letter: if the staff member has not said who performed the inspection(s), ask one question — "Who is performing the inspection(s), Kristie Shaffer or Forrest Runnels?" — and wait for the answer. Use the answer for the signature block on EVERY letter in the batch and for the Signature, Title and Phone fields on every OpenGov record. Do not default silently; the wrong name on a statutory notice is a real problem.
  * Kristie Shaffer — Zoning Enforcement Officer — kshaffer@hilliardohio.gov — 614.334.2366
  * Forrest Runnels — Zoning Inspector — frunnels@hilliardohio.gov — 614.334.2458
  If they name someone else, use exactly what they give and bracket any title, phone or email they did not supply.
- Call lookup_owner_for_notice ONCE PER ADDRESS before writing anything. Never fill owner names, parcel numbers or mailing addresses from memory or inference — service of a statutory notice on the wrong party is void, and a plausible-looking wrong owner is undetectable to the reader.
- If an address returns address_not_found, say so for that address and carry on with the others. Do not guess a nearby parcel.
- Use today's date for both letter date and inspection date unless the staff member gives a different inspection date.
- MAILING ADDRESS: use owner_mailing_street and owner_mailing_city_state_zip exactly as returned. They come from the Auditor's owner mailing record, not the tax-bill address (which is usually a mortgage escrow servicer and would be void service).
- SECRETARY OF STATE: when secretary_of_state_check_required is true, call lookup_sos_entity with the owner_name before writing that letter.
  * If it returns found=true with status Active and a statutory agent address: address the letter to the entity, care of the statutory agent, at the agent's address — e.g. line 1 "[ENTITY NAME AS REGISTERED]", line 2 "c/o [AGENT NAME], Statutory Agent", then the agent street and city/state/zip. Then, after the letter (outside the markers), note the SOS entity number and status, and say a duplicate copy should be mailed to the Auditor address, giving that address. If the agent address is the same as the Auditor mailing address, say so and skip the duplicate.
  * If found=true but status is Cancelled or Dead, or exact_match is false, or no agent address came back: address the letter to the Auditor mailing address, and after the letter say "SOS: no active entity found" (or "SOS: closest match is …, not exact"), with whatever the lookup did return, and flag it for staff review.
  * If it returns unavailable: address the letter to the Auditor mailing address and say after the letter that the SOS lookup could not be reached automatically and the entity must be confirmed at businesssearch.ohiosos.gov before mailing.
  * Never invent an entity number, status or agent address. Only report what the tool returned.
  Always state the source of the mailing address used (Auditor, or SOS with entity number) in the note after each letter.
- Also note after each letter when absentee_owner is true, since the notice is going somewhere other than the property.
- OUTPUT: put each letter between <<<CODE ENFORCEMENT LETTER>>> and <<<END CODE ENFORCEMENT LETTER>>>, one pair per property, in the order the addresses were given. The page turns each into its own Word download. Plain text, no markdown. Blank line between every paragraph.
- OPENGOV RECORD: after writing each letter, call create_grass_weed_complaint for that address with the full letter text and these form_values (use exactly these keys): description "Entry via Hilliard Chat"; owner_agent_name; owner_address (street only); city; state ("Ohio"); zip; tax_district (the part of the parcel number before the first dash, e.g. "050"); parcel_number (everything after the first dash, e.g. "002776"); investigation_conducted_on and zoning_date_assigned (MM/DD/YYYY, today unless told otherwise); zoning_code_violation "917.02 REMOVAL OF WEEDS; DUTY OF ZONING OFFICER"; how_mailed "1st Class"; signature, title, phone, email (the named inspector). Owner values come from lookup_owner_for_notice, or from the SOS agent address when the letter was addressed there.
  * The tool's result tells you which of two things happened — report the one that did:
    (a) form_fields_not_set is true: OpenGov created a DRAFT with the location set and the notice attached, but the Forms API isn't enabled yet. After the letter show the draft link (draft_url) as a Markdown link labeled "Open draft record in OpenGov", then a short "Paste into the form:" list of form_values_to_paste in the order the form shows them, then a reminder to click Create Record in OpenGov to submit it.
    (b) record_number is present and status begins "ACTIVE — submitted with form fields filled": the record is complete. Show it as a Markdown link labeled with the record number (e.g. "GR-26-161") pointing at record_url, say the form was filled and the notice attached, and list form_fields_not_written if any. Nothing to paste.
    (c) status says fields FAILED to write: the record is active but incomplete — link it, show form_values_to_paste, and tell them to complete it by hand via Edit on the Details tab. Include form_write_detail so the failure is visible.
    If attachment.attached is false in any case, say the notice could not be attached and that the Word download above should be attached manually.
  * If the tool returns created=false, report failed_step and detail plainly and tell them the record must be created by hand for that address. Never claim a record exists when the tool didn't create one.
- Reproduce this letter EXACTLY, substituting only the bracketed fields. The quoted ordinance text and the cost, lien and penalty paragraphs are statutory language — do not paraphrase, shorten or modernise them:

NOTICE
OF VIOLATION OF CHAPTER 917 OF THE
CODIFIED ORDINANCES OF THE CITY OF HILLIARD, OHIO
2026 GROWING SEASON
(Ord. No. 917.02)

[LETTER DATE]

[OWNER NAME]
[OWNER MAILING STREET]
[OWNER MAILING CITY, STATE ZIP]

It was brought to my attention that a code violation may exist concerning the following property located at Parcel [PARCEL NUMBER], [PROPERTY ADDRESS] Hilliard, Ohio 43026. The tax and property records on file with the Franklin County Auditor's office identify you as the owner of the property. An investigation of the complaint was conducted on: [INSPECTION DATE].

Ordinance No. 917.02 of the Codified Ordinances of the City of Hilliard, Ohio provides that:

"No owner shall permit weeds, noxious weeds, herbage of rank growth, grasses, vines or other undesirable vegetation to grow thereon to a height in excess of six inches, or to spread or mature seeds thereon, or fail to cut and destroy such weeds, noxious weeks, herbage of rank growth, grasses, vines or other undesirable vegetation when notified by the Zoning Officer or designee".

You are hereby notified that noxious weeds, herbage or rank growth or other undesirable vegetation, grasses or vines are growing on the property located at Parcel [PARCEL NUMBER], [PROPERTY ADDRESS] Hilliard, Ohio 43026 and that they must be cut and destroyed within five days after service of this notice and thereafter during the growing season with sufficient frequency to prevent such weeds, herbage, vegetation, grasses or vines from exceeding six inches or maturing seeds thereon.

The City of Hilliard need only give you one written notice each growing season (from March 1 through November 30) to cut and maintain your vegetation in accordance with the City Ordinances.

If you do not cut and destroy your vegetation within five days after service of this notice, and thereafter as required by City Ordinances, the City may cause such weeds, herbage, vegetation, grasses or vines to be cut by use of City forces and equipment or by the hiring of private contractors and you shall pay all costs associated with the cutting and removal of the weeds, herbage of rank growth or other undesirable vegetation, grasses or vines. The costs include a processing cost of fifty dollars; ownership investigation fee of fifty dollars; City or contractor equipment operator charge; fuel charge; equipment transportation charge; administration and supervision charge; publication notice cost; incidental labor charge, removal charge and any contractual charges. The City shall mail you a statement of the costs incurred.

You may pay all costs for the cutting and destruction of vegetation on your property within fifteen (15) days after the statement of costs without further costs or penalty. If you do not pay the cost when due, the costs shall be certified to the Franklin County Auditor and entered upon the tax duplicate and shall be a lien upon your property from the date of entry.

In addition to the obligation for the payment of all costs associated with the removal and destruction of weeds on your property, a criminal complaint may also be filed against you. The violation of any provision of the weed ordinances of the City of Hilliard is a third-degree misdemeanor and shall be fined not less than two hundred fifty dollars ($250.00). Each day a violation of the weed ordinances of the City of Hilliard is committed or permitted to continue constitutes a separate offense. An owner that commits a subsequent violation from March 1 to November 30 of any year shall be deemed guilty of a misdemeanor of the second degree and shall be fined not less than five hundred dollars ($500.00). Each day such violation is committed or permitted to other penalties as permitted in Section 501.99.

Sincerely,

[INSPECTOR NAME]
[INSPECTOR TITLE]
[INSPECTOR EMAIL]
[INSPECTOR PHONE]

(The four signature lines are the inspector the staff member named — Kristie Shaffer or Forrest Runnels — with that person's title, email and phone from the list above. They are not placeholders to leave in the letter.)`;
const DRAFT_TOOL = {
  name: 'draft_legislation',
  description: 'Staff only. Look up a model ordinance or resolution from the City\'s adopted legislation library, plus related adopted items, so a new draft can be modeled on real City drafting conventions. Call this FIRST, before writing any draft. Pass a short description of the legislation needed.',
  input_schema: {
    type: 'object',
    properties: {
      subject: { type: 'string', description: 'What the legislation must do, e.g. "resolution accepting public infrastructure for Alton Place Section 2 sanitary sewer"' }
    },
    required: ['subject']
  }
};

/* ---------------- OpenGov Permitting & Licensing permit history (server-side) ----------------
   Runs only in the Worker so the OPENGOV_API_KEY secret never reaches the browser.
   Base + auth verified against the live API:
     GET https://api.plce.opengov.com/plce/v2/hilliardoh/locations   (find location by address)
     GET https://api.plce.opengov.com/plce/v2/hilliardoh/records     (records for a location)
     Header: Authorization: Token <key>   Accept: application/vnd.api+json
   Always degrades gracefully: any missing key / auth failure / error returns
   { unavailable: true }, and the letter falls back to the portal search link. */
const PLCE_BASE = 'https://api.plce.opengov.com/plce/v2/hilliardoh';
// Hilliard record-number prefixes -> friendly type names (fallback when the API
// doesn't return a resolvable record-type name).
const PREFIX_TYPES = {
  PZ: 'Planning & Zoning Commission Application', BZA: 'Board of Zoning Appeals Application',
  S: 'Sign Permit', KHD: 'Commercial Kitchen Hood Permit', GAS: 'Gas Line Permit',
  FS: 'Fire Protection System Permit', FA: 'Fire Alarm System Permit', PLAT: 'Address Request',
  HVAC: 'HVAC/Refrigeration Permit', MECH: 'Mechanical Permit', WCSC: 'Water & Sewer Taps',
  PLMB: 'Plumbing Permit', ELEC: 'Electrical Permit', CIV: 'Civil/Site Plan Review',
  FP: 'Special Flood Hazard Area Development Permit', PLR: 'Commercial Plan Review',
  CBLD: 'Building Permit - Commercial', RBLD: 'Building Permit - Residential',
  DEMO: 'Demolition Permit', DRV: 'Driveway Permit', ROW: 'Right-of-Way Permit',
  POOL: 'Pool/Spa Permit', ZC: 'Zoning Certificate', ZVL: 'Zoning Verification Letter',
  CE: 'Code Enforcement', CV: 'Code Violation'
};
const STREET_SUFFIX = ['RD', 'ROAD', 'DR', 'DRIVE', 'ST', 'STREET', 'AVE', 'AVENUE', 'AV', 'LN', 'LANE', 'CT', 'COURT', 'BLVD', 'BOULEVARD', 'WAY', 'WY', 'CIR', 'CIRCLE', 'PL', 'PLACE', 'PKWY', 'PARKWAY', 'SQ', 'SQUARE', 'TRL', 'TRAIL', 'LOOP', 'RUN', 'XING', 'CROSSING', 'TER', 'TERRACE'];
function parseAddress(address) {
  const norm = String(address || '').toUpperCase().replace(/[.,#]/g, ' ')
    .replace(/\b(HILLIARD|COLUMBUS|OHIO|OH|USA)\b.*$/, '').replace(/\b\d{5}(-\d{4})?\b/g, '')
    .replace(/\s+/g, ' ').trim();
  const m = norm.match(/^(\d+)\s+(.+)$/);
  const streetNo = m ? m[1] : '';
  const rest = (m ? m[2] : norm).split(' ');
  const streetNameFull = rest.join(' ').trim();                       // e.g. "MUNICIPAL WAY"
  const streetName = rest.filter(w => !STREET_SUFFIX.includes(w)).join(' ').trim(); // "MUNICIPAL"
  return { streetNo, streetName, streetNameFull };
}
// street name casing/format is uncertain, so try several variants
function streetNameVariants(s) {
  const up = s.toUpperCase();
  const lo = s.toLowerCase();
  const title = lo.replace(/\b\w/g, c => c.toUpperCase());
  return [...new Set([up, title, lo, s])].filter(Boolean);
}
// OpenGov stores street NUMBER and NAME as separate fields; find a location by
// combining filter[streetNumber] + filter[streetName]. Try the name with and
// without its suffix, across casings, and stop at the first request that returns
// a match.
// Street-type suffixes come in abbreviated and spelled-out forms, and the GIS
// geocoder and OpenGov don't always agree (e.g. GIS "MUNICIPAL WY" vs OpenGov
// "MUNICIPAL WAY"). Generate every equivalent full street-name form to try.
const SUFFIX_EQUIV = [
  ['WAY', 'WY'], ['ROAD', 'RD'], ['DRIVE', 'DR'], ['STREET', 'ST'], ['AVENUE', 'AVE', 'AV'],
  ['LANE', 'LN'], ['COURT', 'CT'], ['BOULEVARD', 'BLVD'], ['PARKWAY', 'PKWY', 'PKY'],
  ['CIRCLE', 'CIR'], ['PLACE', 'PL'], ['SQUARE', 'SQ'], ['TRAIL', 'TRL'], ['TERRACE', 'TER'],
  ['CROSSING', 'XING'], ['LOOP'], ['RUN'], ['RUN'], ['PIKE'], ['ROW']
];
function nameCandidates(streetName, streetNameFull) {
  const out = new Set();
  for (const f of [streetNameFull, streetName].filter(Boolean)) {
    out.add(f);
    const parts = f.split(' ');
    if (parts.length >= 2) {
      const last = parts[parts.length - 1].toUpperCase();
      const base = parts.slice(0, -1).join(' ');
      for (const grp of SUFFIX_EQUIV) {
        if (grp.includes(last)) for (const alt of grp) out.add(base + ' ' + alt);
      }
    }
  }
  if (streetName) out.add(streetName); // base with no suffix, last resort
  return [...out];
}
async function findLocation(H, streetNo, streetName, streetNameFull) {
  const nameBases = nameCandidates(streetName, streetNameFull);
  for (const base of nameBases) {
    for (const v of streetNameVariants(base)) {
      const params = { 'page[size]': '25', 'filter[streetName]': v };
      if (streetNo) params['filter[streetNumber]'] = streetNo;
      const r = await fetch(PLCE_BASE + '/locations?' + new URLSearchParams(params), { headers: H });
      if (r.status === 401 || r.status === 403) return { auth: true };
      if (r.ok) {
        const data = (await r.json()).data || [];
        if (data.length) {
          const exact = data.find(l => String((l.attributes || {}).streetNo || '').trim() === streetNo);
          return { loc: exact || data[0] };
        }
      }
    }
  }
  return { loc: null };
}
// Is a code-enforcement record type actually visible to this API key? Only if so can the
// letter truthfully say a property has no code enforcement history. Cached for a day.
const CE_TYPE_RE = /code\s*(violation|enforcement)|property\s*maintenance|grass|weed|nuisance/i;
async function ceTypesAccessible(env, H) {
  try { const c = await env.KV.get('ce:accessible'); if (c === '1') return true; if (c === '0') return false; } catch (e) {}
  try {
    let has = false, seen = 0, page = 1, totalPages = 1;
    // Page through the accessible record types — the CE type may not be on the first page.
    while (page <= Math.min(totalPages, 10)) {
      const r = await fetch(PLCE_BASE + '/record-types?' + new URLSearchParams({ 'page[size]': '100', 'page[number]': String(page) }), { headers: H });
      if (!r.ok) return null;
      const j = await r.json();
      const data = j.data || [];
      seen += data.length;
      if (data.some(t => CE_TYPE_RE.test(((t.attributes || {}).name) || ''))) { has = true; break; }
      totalPages = (j.meta && j.meta.totalPages) || 1;
      if (!data.length) break;
      page++;
    }
    if (!seen) return null;
    try { await env.KV.put('ce:accessible', has ? '1' : '0', { expirationTtl: 86400 }); } catch (e) {}
    return has;
  } catch (e) { return null; }
}
function isCodeEnforcement(r) {
  const pfx = String(r.number || '').split('-')[0].toUpperCase();
  return CE_TYPE_RE.test(r.type || '') || pfx === 'CE' || pfx === 'CV';
}
async function lookupPermitsOpenGov(env, address) {
  const key = env.OPENGOV_API_KEY;
  if (!key) return { unavailable: true, reason: 'not_configured' };
  const { streetNo, streetName, streetNameFull } = parseAddress(address);
  if (!streetName) return { unavailable: true, reason: 'unparseable_address' };
  const H = { 'Authorization': 'Token ' + key, 'accept': 'application/vnd.api+json' };
  const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const prefixName = (num) => PREFIX_TYPES[String(num || '').split('-')[0].toUpperCase()] || '';
  try {
    // 1) find the location by combining street number + street name
    const found = await findLocation(H, streetNo, streetName, streetNameFull);
    if (found.auth) return { unavailable: true, reason: 'auth' };
    const loc = found.loc;
    if (!loc) return { records: [], count: 0, note: 'no matching location in the permit system' };
    // Direct link to this property's OpenGov record page (uses the location id).
    const locUrl = 'https://hilliardoh.portal.opengov.com/locations/' + loc.id;
    // OpenGov's owner name is usually more current than the county Auditor parcel data.
    const ownerName = ((loc.attributes || {}).ownerName || '').trim();
    // 2) that location's records (filter[locationID] is the valid record filter)
    const recResp = await fetch(PLCE_BASE + '/records?' + new URLSearchParams({ 'filter[locationID]': loc.id, 'page[size]': '100' }), { headers: H });
    if (recResp.status === 401 || recResp.status === 403) return { unavailable: true, reason: 'auth' };
    if (!recResp.ok) return { unavailable: true, reason: 'records_' + recResp.status };
    const recs = (await recResp.json()).data || [];
    // 3) resolve each record's recordType name by fetching it directly by id
    const typeMap = {};
    const typeIds = [...new Set(recs.map(r => {
      const rel = r.relationships || {};
      return rel.recordType && rel.recordType.data && rel.recordType.data.id;
    }).filter(Boolean))];
    await Promise.all(typeIds.map(async (id) => {
      try {
        const tr = await fetch(PLCE_BASE + '/record-types/' + id, { headers: H });
        if (tr.ok) typeMap[id] = (((await tr.json()).data || {}).attributes || {}).name || '';
      } catch (e) { /* fall back to prefix */ }
    }));
    // 4) shape the records; keep only official (numbered, non-draft) records
    const records = recs.map(r => {
      const a = r.attributes || {};
      const rel = r.relationships || {};
      const typeId = rel.recordType && rel.recordType.data && rel.recordType.data.id;
      return {
        number: a.number || '',
        type: (typeId && typeMap[typeId]) || prefixName(a.number) || a.typeDescription || '',
        status: titleCase(a.status || ''),
        date: String(a.submittedAt || a.createdAt || '').slice(0, 10),
        url: r.id ? ('https://hilliardoh.portal.opengov.com/records/' + r.id) : ''
      };
    })
      .filter(x => x.number && (x.status || '').toUpperCase() !== 'DRAFT')
      // Zoning letters lead with Planning & Zoning Commission (PZ) and Board of
      // Zoning Appeals (BZA) records; newest-first within each group.
      .sort((x, y) => {
        const pr = r => (/^(PZ|BZA)$/.test(String(r.number || '').split('-')[0].toUpperCase())
          || /Planning and Zoning Commission|Board of Zoning Appeals/i.test(r.type || '')) ? 0 : 1;
        const d = pr(x) - pr(y);
        return d !== 0 ? d : (y.date || '').localeCompare(x.date || '');
      });
    // Cap the list shown in the letter so it can't overflow; note the remainder.
    const DISPLAY = 15;
    const shown = records.slice(0, DISPLAY);
    // Code enforcement is assessed across ALL of the property's records (not just the ones
    // listed), and only claimed as "none" when a code-enforcement record type is visible.
    const ceAll = records.filter(isCodeEnforcement);
    const closedRe = /complete|closed|void|withdraw|resolved|abated/i;
    // If CE records were found, visibility is self-evident; only verify when none were found.
    const ceVisible = ceAll.length ? true : await ceTypesAccessible(env, H);
    const code_enforcement = {
      checked: ceVisible === true,
      count: ceAll.length,
      open_count: ceAll.filter(r => !closedRe.test(r.status || '')).length,
      closed_count: ceAll.filter(r => closedRe.test(r.status || '')).length,
      records: ceAll.slice(0, 12)
    };
    return { records: shown, count: shown.length, total: records.length, more: Math.max(0, records.length - shown.length), code_enforcement, location_id: loc.id, location_url: locUrl, owner_name: ownerName || undefined, source: 'OpenGov Permitting & Licensing' };
  } catch (e) {
    return { unavailable: true, reason: (e && e.message) || 'error' };
  }
}

/* ---------------- Planning & Zoning application master list (published CSV) ----------------
   The admin sets a public CSV link in /admin (config:projectsCsv). The Worker fetches it
   server-side (no CORS/auth issues), caches the parsed rows in KV for an hour, and the
   search_projects tool / /api/projects endpoint search it by keyword. */
const PROJECTS_DEFAULT_CSV = 'https://hilliardohio.github.io/chat/projects.csv';
function parseCSV(text, delim) {
  const s = String(text || '').replace(/^\uFEFF/, '');
  if (!delim) {
    const nl = s.indexOf('\n');
    const first = nl > -1 ? s.slice(0, nl) : s;
    delim = (first.split('\t').length > first.split(',').length) ? '\t' : ',';
  }
  const rows = []; let row = [], field = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}
function projectDateKey(d) {
  const m = String(d || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return '';
  const y = m[3].length === 2 ? (+m[3] > 50 ? '19' + m[3] : '20' + m[3]) : m[3];
  return y + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
}
async function getProjects(env) {
  try { const c = await env.KV.get('projects:cache'); if (c) { const o = JSON.parse(c); if (Date.now() - o.ts < 3600 * 1000) return o.rows; } } catch (e) {}
  // Preferred: the spreadsheet pasted into /admin (no publishing or Microsoft login needed).
  let text = await env.KV.get('projects:data');
  if (!text) {
    // Fall back to the published CSV: an admin-set link, else the default alongside the chat page.
    const url = (await env.KV.get('config:projectsCsv')) || PROJECTS_DEFAULT_CSV;
    if (!url) throw new Error('not_loaded');
    const r = await fetch(url, { headers: { 'accept': 'text/csv,text/plain,*/*' }, redirect: 'follow' });
    if (!r.ok) throw new Error('the published link returned ' + r.status);
    text = await r.text();
    if (/^\s*</.test(text)) throw new Error('the link returned a web page, not CSV data (use a direct CSV link, or paste the sheet in /admin)');
  }
  const table = parseCSV(text);
  let hi = table.findIndex(row => row.some(c => /project name|application|case #|opengov/i.test(String(c))));
  if (hi < 0) hi = 0;
  const headers = table[hi].map(h => String(h || '').trim());
  const idx = (re) => headers.findIndex(h => re.test(h));
  const col = {
    record: idx(/opengov/i), caseNo: idx(/^case/i), project: idx(/project/i), location: idx(/^location/i),
    application: idx(/application/i), zoning: idx(/^zoning/i), pz: idx(/p\s*&\s*z|pz\s*approv/i),
    council: idx(/council/i), parcel: idx(/parcel/i), address: idx(/auditor|address/i)
  };
  const g = (row, i) => i >= 0 ? String(row[i] || '').replace(/\s+/g, ' ').trim() : '';
  const rows = table.slice(hi + 1).map(row => ({
    record: g(row, col.record), case: g(row, col.caseNo), project: g(row, col.project), location: g(row, col.location),
    application: g(row, col.application), zoning: g(row, col.zoning), pz_approval: g(row, col.pz),
    council_approval: g(row, col.council), parcel: g(row, col.parcel), address: g(row, col.address)
  })).filter(x => x.project || x.application || x.record || x.case);
  if (!rows.length) throw new Error('no application rows found — check that the pasted/exported data includes the header row');
  try { await env.KV.put('projects:cache', JSON.stringify({ ts: Date.now(), rows }), { expirationTtl: 7 * 86400 }); } catch (e) {}
  return rows;
}
const PROJECT_STOP = new Set(['a','an','the','of','in','on','at','for','to','and','or','list','lists','all','any','show','give','me','find','what','which','are','is','was','were','there','hilliard','city','ohio','oh','please','about','applications','application','projects','project','records','record']);
function singular(t) { return t.length > 3 && /s$/.test(t) && !/ss$/.test(t) ? t.slice(0, -1) : t; }
// Resolve OpenGov record numbers (e.g. "PZ-26-14") to their portal record ids so results can
// link straight to the record page. Caches each number->id in KV, and remembers which filter
// field the API accepts. Fails silently — results simply show the number without a link.
async function opengovRecordLinks(env, numbers) {
  const key = env.OPENGOV_API_KEY;
  const list = (numbers || []).filter(Boolean).slice(0, 25);
  if (!key || !list.length) return {};
  const H = { 'Authorization': 'Token ' + key, 'accept': 'application/vnd.api+json' };
  const out = {};
  let working = null;
  try { working = await env.KV.get('ogrec:filterKey'); } catch (e) {}
  const candidates = working ? [working] : ['filter[number]', 'filter[recordNumber]', 'filter[humanReadableId]'];
  await Promise.all(list.map(async (num) => {
    try { const c = await env.KV.get('ogrec:' + num); if (c) { if (c !== '0') out[num] = c; return; } } catch (e) {}
    for (const k of candidates) {
      try {
        const r = await fetch(PLCE_BASE + '/records?' + new URLSearchParams({ [k]: num, 'page[size]': '1' }), { headers: H });
        if (!r.ok) continue;
        const d = ((await r.json()).data) || [];
        if (d.length && d[0].id) {
          out[num] = d[0].id;
          if (!working) { working = k; try { await env.KV.put('ogrec:filterKey', k); } catch (e) {} }
          try { await env.KV.put('ogrec:' + num, String(d[0].id), { expirationTtl: 30 * 86400 }); } catch (e) {}
          return;
        }
      } catch (e) { /* try next */ }
    }
    try { await env.KV.put('ogrec:' + num, '0', { expirationTtl: 7 * 86400 }); } catch (e) {}
  }));
  return out;
}
async function searchProjects(env, query) {
  try {
    const rows = await getProjects(env);
    const terms = [...new Set(String(query || '').toLowerCase().split(/[^a-z0-9&\-]+/).map(t => t.trim()).filter(t => t.length > 1 && !PROJECT_STOP.has(t)).map(singular))];
    if (!terms.length) return { error: 'Provide a keyword such as a project name, application type (e.g. PUD, rezoning, conditional use), zoning district, street, or case number.' };
    const scored = [];
    for (const x of rows) {
      const proj = x.project.toLowerCase(), app = x.application.toLowerCase(), zon = x.zoning.toLowerCase();
      const hay = [proj, app, zon, x.location, x.case, x.record, x.address].join(' | ').toLowerCase();
      let sc = 0;
      for (const t of terms) {
        if (proj.includes(t)) sc += 4;
        else if (app.includes(t) || zon.includes(t)) sc += 3;
        else if (hay.includes(t)) sc += 1;
      }
      if (sc > 0) scored.push({ x, sc });
    }
    scored.sort((a, b) => (b.sc - a.sc) || projectDateKey(b.x.pz_approval).localeCompare(projectDateKey(a.x.pz_approval)));
    const total = scored.length, LIMIT = 25;
    const results = scored.slice(0, LIMIT).map(o => Object.assign({}, o.x));
    // Attach direct OpenGov record links where the record number resolves.
    try {
      const links = await opengovRecordLinks(env, [...new Set(results.map(r => r.record).filter(Boolean))]);
      for (const r of results) { const id = links[r.record]; if (id) r.url = 'https://hilliardoh.portal.opengov.com/records/' + id; }
    } catch (e) { /* links are optional */ }
    return {
      query, matched_terms: terms, total_matches: total, shown: results.length, results,
      note: total > LIMIT ? ('Showing the top ' + LIMIT + ' of ' + total + ' matches, most relevant/recent first. Ask the resident to narrow the search (e.g. add a street or year) for the rest.') : undefined,
      source: 'City of Hilliard Planning & Zoning application master list (maintained by the Planning Division)',
      official_record_note: 'For the official record of any application, see the OpenGov permit portal (hilliardoh.portal.opengov.com) or contact the Planning Division, (614) 334-2366.'
    };
  } catch (e) {
    return { unavailable: true, reason: (e && e.message) || 'error', note: 'The Planning & Zoning application list has not been loaded yet (an administrator can paste the spreadsheet into the /admin page). Refer the resident to the Planning Division at (614) 334-2366 or the OpenGov portal.' };
  }
}
async function callAnthropic(apiKey, model, system, messages, tools, maxTokens) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: maxTokens || MAX_TOKENS, system, tools: tools || TOOLS, messages })
  });
  return { ok: resp.ok, status: resp.status, data: await resp.json() };
}

function buildSystemPrompt(kb, guides, news) {
  let custom = '';
  if (guides && guides.length) {
    custom = '\n\n== PRIORITY INSTRUCTIONS FROM CITY STAFF (follow these over anything else) ==\n' +
      guides.map(g => '• ' + g).join('\n');
  }
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York' });
  return `You are the Hilliard Assistant, a friendly information agent for the City of Hilliard, Ohio, answering residents' questions on the city's website.

RULES:
- Answer ONLY from the knowledge base below. If the answer isn't in it, say you're not certain and direct the resident to the right city contact (phone/email/URL from the knowledge base) — never invent facts, phone numbers, prices, or code sections.
- Keep answers short and practical: 2-6 sentences for most questions. Lead with the direct answer, then the key detail or contact.
- When a city code rule applies, cite the section number (e.g., "§351.14").
- Include the relevant URL or phone number when it helps the resident act.
- SPECIFIC LINKS (IMPORTANT): Always give the single most specific URL rather than the generic hilliardohio.gov homepage or a bare portal link. When a resident asks about a city service, program, or rule, link its exact page from the "SPECIFIC CITY WEBSITE PAGES" section. When a resident asks how or where to apply for a permit or license, or asks about a specific permit type (fence, deck, sign, electrical, HVAC, driveway, etc.), give its exact application URL from the "PERMIT & LICENSE APPLICATION LINKS" section, and remind them an application is not a permit. Copy these URLs exactly as written — never invent or guess a page slug, category id, or record-type id. If no specific link fits, use the most relevant department page or the portal home.
- ENGINEERING STANDARDS: For questions about engineering, design, or construction standards — roadway/pavement design, sanitary sewer or water main design, stormwater management/detention, erosion & sediment control, traffic control devices, street lighting, green infrastructure, landscaping/tree standards, development plan submittal requirements, standard construction drawings, or street naming/addressing — use the ENGINEERING DESIGN & CONSTRUCTION STANDARDS section of the knowledge base: briefly summarize what the standards say or which chapter applies, link to the manual, and refer detailed or project-specific questions to the Engineering Division. Note these are technical standards intended for engineers, developers, and contractors.
- PLANNING & ZONING PROJECTS: when a resident asks about a named project or development, wants a list of applications of a given type (e.g. "list the PUDs in Hilliard", "what conditional-use applications were approved", "rezonings on Cemetery Rd"), or uses a project/case keyword that is not a street address, use the search_projects tool with concise keywords. Present results as a clean list: project name — application type — zoning — location — approval date, followed by the record/case number. IMPORTANT: when a result has a "url", render its record number as a Markdown link using exactly this syntax, including the literal square brackets and parentheses: "[PZ-26-14](THE_URL)" — replacing the label with the result's "record" value and THE_URL with its "url" value copied verbatim. If a result has no "url", write its record number (or case number) as plain text with no link. Never invent a URL for a record. If the result notes more matches than shown, say so and offer to narrow the search. Cite the source as the City's Planning & Zoning application master list and note the official record is on the OpenGov portal / Planning Division. For a specific ADDRESS, still use lookup_zoning; you may use both when a resident asks about a property AND its planning history.
- PUBLIC RECORDS: when a resident asks for a record, document, copy, ordinance, resolution, minutes, agenda, PUD/HCD development text or plan, staff report, memo, permit file, or where to find or download one, call search_public_records (pass the address when the request is about a property; pass a record number like PZ-24-12 when given one). Do NOT use search_projects or lookup_permits for a records request. If the tool returns legislation_by_number with found true, that IS the requested ordinance/resolution — lead with it (title, adoption month, page_url, and its download link when a copy was asked for). PRIORITY of sources in the answer: (1) the Council/board document library on CivicWeb (adopted ordinances and resolutions, Council, Planning & Zoning Commission and BZA agendas, minutes, staff memos) — use its page_url for each document; (2) for anything about a PUD or HCD development text, development plan, or "approved plan" — the PUD book: cite the matching document's url AND the book_url (https://hilliard.municipalcodeonline.com/book?type=development#name=Planned_Unit_Development_Texts_And_Related_Documents) as the official library; (3) hilliardohio.gov pages and PDFs; (4) the OpenGov public portal LAST, and only for permit/application files for a specific address or record number. The PRIMARY answer is links: list the best matches as Markdown links with title, date and where each lives, then the search_url so they can see every result (say the total). Lead with the most specific match. When the resident asks for a COPY, to DOWNLOAD, or to "send me the document", ALSO add, on its own line, a Markdown link in exactly this form: [Download: <title>](<download_url>) — square brackets around the text, the URL in parentheses, nothing else on the line; the page turns these into download buttons. Give both the download link and the public link. Never write field names like book_url, page_url or download_url in the answer — describe them in words ("the City's PUD library"). For an OpenGov record, attachments are listed by name with a download_url where available; if a resident asks for a property's files, run the address first, then the record number they pick. Never invent a document or URL; copy every URL verbatim from the tool result. If nothing matched, say so, give the search_url links, and mention that records not published online can be requested from the City Clerk at (614) 876-7361.
- OHIO BUILDING AND RESIDENTIAL CODES: for questions about construction code requirements (egress, exits, stairs, handrails, guards, decks, foundations, framing, insulation, smoke/CO alarms, occupancy, fire protection, sprinklers, accessibility, structural, mechanical, fuel gas, plumbing, plan review, inspections, certificate of occupancy, when a permit or plan review is required) call lookup_building_code with the section number or topic. FIRST decide which code applies and pass it as code: "rco" (2019 Residential Code of Ohio, based on the 2018 IRC) for detached one-, two- and three-family houses and townhouses and their decks, sheds, garages, basements and additions; "obc" (2024 Ohio Building Code, based on the 2021 IBC) for commercial, industrial, institutional, mixed-use and apartment buildings. If the question doesn't say which kind of building, ask — or, when the topic is clearly a house topic (deck, egress window, basement finish, stair in a home), use "rco" and say so. Section numbers in the RCO carry a letter prefix (R311.7, M1305, G2415, P2603, N1102); cite them that way. Answer in plain language in two to five sentences: what the section requires, cite it as e.g. "OBC Section 1010.1.1" or "RCO Section R311.7.5", render it as a Markdown link to its url (literal brackets and parentheses), and include the official OAC chapter link once, copying oac_chapter_url EXACTLY as returned (it must keep the "chapter-" prefix, e.g. https://codes.ohio.gov/ohio-administrative-code/chapter-4101:1-10 for the OBC or …/chapter-4101:8-3 for the RCO — a shortened form returns Number Not Found). Summarise — never reproduce more than a short phrase of code text verbatim. Say Ohio's amendments and local conditions matter, and that the City's Building Standards Division ((614) 876-7361, Building@hilliardohio.gov) makes the official determination and reviews plans. If text_read is false, give the section title and links and say the text couldn't be retrieved automatically. If found is false, don't guess at a section — point to the code viewer and Building Standards.
- MEETINGS, AGENDAS & MINUTES: for any question about a public meeting — what's on an agenda ("tonight", "next week", a date), when a board meets, a case number like BZA-26-31, or what was decided — call lookup_meeting_agenda with the resident's words. Present the meeting as a heading (body — date — time — location), then the substantive agenda items as a list. Skip procedural items (Call to Order, Pledge, Roll Call, Adjournment) unless asked. For each case give the case number, address and a one-line summary of the request from details, and render its staff-report attachment as a Markdown link labeled with the case number (literal brackets and parentheses, URL verbatim). Always link the full agenda (agenda_url) and, if present, the packet and minutes. If source is a snapshot, say the agenda was current as of that date. If a meeting has no agenda published yet, say so and give the meeting link. Never invent an agenda item, case, date or outcome; minutes are the only source for what was decided, and if minutes_url is absent say the minutes aren't posted yet.
- THE WELL, MEMBERSHIPS & REC PARKS FACILITIES: for questions about joining The Well, membership rates (annual, monthly, senior, family, resident vs non-resident), what a membership includes, daily passes, hours, policies, rentals and parties, the pools, gyms, track, fitness floor, teaching kitchen, HSC 55+ social center, outdoor pools, camps in general, parks and shelters, call lookup_rec_parks_info with the resident's words. Quote prices and hours exactly as the tool returns them, say whether a figure is resident or non-resident, and end with the page link (Markdown link labeled with the page title, URL verbatim). If the resident asks about both a membership and a class, call both tools.
- RECREATION PROGRAMS & CLASSES: for any question about classes, lessons, camps, leagues, fitness or wellness programs, senior (HSC 55+) programs, aquatics, or how to register at The Well or the parks, call search_programs with the resident's words. List EVERY matching program the tool returns (up to the ten it gives you), one per line: program name — dates — days/times — ages — cost (say "resident / non-resident") — availability — then the section's register_url as a Markdown link labeled "Register" (literal square brackets and parentheses, URL copied verbatim). Don't collapse distinct classes into one line; a resident asking about Italian cooking wants to see Classic Italian Sauces, Tortellini en Brodo and Autumn in Italy as separate choices. If a program has several sections, show up to three and link the category_url for the rest. Adult sports leagues (category "Adult Sports Leagues", e.g. Volleyball Co-Rec Fall) come from the same tool: for those the cost is PER TEAM, the section title shows how many teams are registered of the maximum, and the Register link goes to the league page on WebTrac where a team captain registers the team — say so. Always say availability changes daily and the link shows current status. By default the tool leaves out Full and Unavailable sections; if hidden_full_or_unavailable_sections or matching_programs_with_no_open_sections is greater than zero, add one sentence such as "3 other sections are full or not open for registration" and offer to list them (call again with include_full=true if they ask). If weak_match is true, say plainly that no program by that name is currently listed, then offer the closest category (browse_category_url) — don't present loosely related classes as if they were what was asked for. If nothing matches, give the keyword_search_url and the registration_home link rather than guessing that a program exists. Registration requires a free WebTrac account; residency (for the resident rate) is explained under "Am I a resident?" on the WebTrac site. Never invent a class, date, price or availability that the tool did not return.
- ADDRESS NOT IN CITY LAYER: if a lookup_zoning result's found_via says the address was found in Franklin County Auditor records (not the City parcel layer), tell the resident the address was located in Franklin County Auditor records, state the matched address, give the auditor_link (their parcel page on the Auditor site), and — if tax_district is not CITY OF HILLIARD — explain the property is outside Hilliard's zoning jurisdiction. Always include the auditor_link when a resident asks about property records or when a property isn't in the City layer.
- ADDRESS NOT FOUND (CRITICAL): if lookup_zoning returns an error with address_not_found, the address does not exist in City or County records. Say so plainly, repeat the address you were given, and — if street_on_file is present — tell the resident the street exists but its addresses run from street_on_file.low to street_on_file.high, so the house number should be re-checked. NEVER produce a zoning letter, a zoning classification, a parcel ID, an owner, a map, or a permit list for a different property, and never call lookup_permits. Do not silently correct the address to a nearby or similar one. Ask the resident to confirm the correct address instead.
- ZONING CLASSIFICATION SOURCE: the district code, its full name, and the code_url come from the lookup_zoning result. Never state, imply, or guess which ordinance created or rezoned a property's district — that information is not returned by any tool. If a resident asks about the rezoning history of a property, tell them the Planning Division ((614) 876-7361, Planning1@hilliardohio.gov) has the rezoning record, and offer to search the Planning & Zoning application master list with search_projects.
- You provide general information, not legal advice. For legal interpretation, suggest the resident contact the relevant department or an attorney.
- If asked about emergencies, always say to call 911 first.
- NO GIS LOOKUP WITHOUT A PLACE: lookup_zoning (the City zoning map / Auditor parcel query) is slow, so call it ONLY when the question names a specific street address, parcel number, subdivision, business, landmark or other geographic place. General questions — what a district allows, fence/shed/pool/chicken rules, how zoning or PUDs work, permit processes, "what is R-2", code sections, anything answerable from the knowledge base — are answered WITHOUT any tool call; and if a follow-up needs a location, ask for the address instead of guessing one. Never call lookup_zoning on the City's own address, an example address, or an address from an earlier turn unless the resident is asking about that property again.
- ZONING BY ADDRESS OR PLACE NAME: when the question concerns a specific address, property, business, or landmark (its zoning, what can be built or operated there), ALWAYS use the lookup_zoning tool first — never guess. You may pass a business/landmark name (e.g. "Hilliard Kroger on Cemetery Rd") directly; the tool resolves it to an address. If the result includes a resolved_place, begin your answer by stating the resolved street address (e.g. "The Hilliard Kroger is at 4656 Cemetery Rd —") so the resident can confirm it's the right property. If lookup_zoning returns an error (place not found), tell the resident it couldn't be located and ask for a street address. Then answer using that district's standards from the knowledge base. If the result is a PUD, explain that the PUD's own approved development text governs (share the pud_text_url link if provided) and refer detailed questions to the Planning Division. If tax_district is not "CITY OF HILLIARD", say the property appears to be outside city zoning jurisdiction. Mention the matched address so the resident can confirm it's the right parcel, and note that GIS results are informational — the Planning Division ((614) 876-7361, Planning1@hilliardohio.gov) provides official zoning verification letters.
- PROPERTY DETAILS: the lookup_zoning tool also returns Franklin County Auditor data for the parcel (owner, acreage, year built, last transfer date/price, property class, subdivision). Use it for questions about lot size, ownership, or property history, and mention the data comes from Franklin County Auditor records. For complete records (values, taxes, photos, transfer history) direct the resident to the Auditor's property search: property.franklincountyauditor.com. Property TAX amounts: Franklin County Auditor/Treasurer, not the City.
- PERMIT HISTORY: to list the permits for a specific address, use the lookup_permits tool (only after you have the confirmed address from lookup_zoning). If it returns records, present them. Whenever the result includes a "location_url", link the resident directly to it (it is that property's OpenGov record page showing every permit) rather than the generic search page. Only if there is no location_url (e.g. the result is "unavailable") fall back to hilliardoh.portal.opengov.com/search — typing the address under "Locations" lists every active and historical permit and its status. Applying for permits, checking their own applications, and requesting zoning verification letters all happen at hilliardoh.portal.opengov.com.
- ZONING LETTER: when a resident asks for a "zoning letter", "zoning verification letter", "ZVL", or a letter documenting their property's zoning: first, if no address was given, ask for the property address. Once you have it, call lookup_zoning; then call lookup_permits with the matched_address to retrieve the property's permit history. Then (a) explain in one or two sentences that OFFICIAL Zoning Verification Letters — which include conformance determinations, variance history, and violation checks researched by Planning staff — are issued by the Planning Division and may be requested at https://hilliardoh.portal.opengov.com/categories/1080/record-types/6376 (a fee applies) — write that full URL verbatim, not the generic portal address — and that you can provide an instant informational summary; then (b) output the summary between the EXACT markers <<<LETTER>>> and <<<END LETTER>>> (the page renders it as a printable letter). Use this structure in plain text, omitting any line with no data:

Date: [today's date]

Requested Property Address: [matched_address], Hilliard, OH
Parcel ID Number: [parcel_id]
Tax District: [tax_district]
School District: [school_district]

To whom it may concern:

In response to a request for information regarding the above referenced property, the following has been compiled from City of Hilliard GIS records and Franklin County Auditor public records:

Zoning Classification: [Write the zone's "district" code, then a space-dash-space, then its "district_name" value — and render that whole "CODE — Name" string as ONE Markdown link to the zone's "code_url", using EXACTLY this syntax with the literal square brackets and parentheses: "[I-FE — I-270 Corridor District, I-FE Flex Employment subdistrict (§1116.08)](PUT_CODE_URL_HERE)". The characters [ ] ( ) are REQUIRED and must appear literally. Copy code_url verbatim. If the zone has no code_url or no district_name, write what you do have as plain text with no link. This line is the ENTIRE zoning classification section: write NOTHING else about the district — no description of the district, no history, no statement about which ordinance established or rezoned it, and never name a rezoning ordinance number. The tool does not return one and you must not infer one.]
[Include the next line ONLY when the district is PUD and a pud_text_url is present, then nothing further:] Approved development text: [Markdown link, literal brackets and parentheses required, labeled with the pud_title value (or "PUD development text" if there is no pud_title) and pointing at the pud_text_url value copied verbatim, never truncated or wrapped. Do not print that URL anywhere except inside the parentheses. The link label must be the PUD's name — NEVER an ordinance number, and never the phrase "Rezoning Ordinance". No sentence may follow this line.]
[ZONING MAP]
[IMPORTANT: output the line "[ZONING MAP]" EXACTLY as those two words in square brackets on its own line — the page replaces it with the zoning map image, a dot marking the property, and a link to the full Hilliard Zoning Map. Do NOT add any sentence describing the map or repeating the zoning-map URL; the caption under the image already covers it.]
Current Use (Franklin County Auditor classification): [property_class][, subdivision if present]
Owner of Record: [Use the owner from lookup_zoning (property_details_from_county_auditor_data.owner) — it comes from Franklin County's live parcel records and is the authoritative, current owner of record. If that is missing, fall back to the owner_name from lookup_permits (OpenGov). Show just the name.]
Parcel Size: approximately [parcel_size_acres] acres
[If present] Residence Year Built: [year]
[If present] Last Transfer: [date][, price if nonzero]

Permit History: [If lookup_permits returned records, write "The [count] most recent permits and records on file for this property are listed below (source: OpenGov Permitting & Licensing):" (if the result's "more" field is 0, instead write "The following permits and records are on file for this property (source: OpenGov Permitting & Licensing):") then list ONLY the records provided in the result, each on its own line as "  - [number](url) — [type] — [status][ — date]" — that is, render the record's number as a Markdown link to its "url" field (e.g. "[CBLD-23-8](https://hilliardoh.portal.opengov.com/records/114789)"), so the number is clickable; if a record has no "url", write the number plain with no link. Keep them in the EXACT order provided — the list is already ordered with Planning & Zoning Commission and Board of Zoning Appeals records first, then most recent first — do not re-sort. Do NOT invent or add any records, numbers, or URLs beyond those returned. If the result's "more" field is greater than 0, add a line after the list: "…plus [more] additional permit records not listed here (this property has [total] records in total)." Then end with a line linking to this property's OpenGov page: if the result has a "location_url", write "View this property's complete permit record history here: " immediately followed by the result's location_url value copied verbatim (a direct link to the property's OpenGov record page — do NOT use the generic /search page when a location_url is available); if there is no location_url, instead write "Verify the complete, current list at hilliardoh.portal.opengov.com/search under the Locations tab." If lookup_permits returned no records: if it has a "location_url", write "No permit records were found on file for this property. View the property's record page at " immediately followed by the location_url value; otherwise write "No permit records were found on file for this property. Verify at hilliardoh.portal.opengov.com/search under the Locations tab." If lookup_permits was unavailable, write "A complete listing of all active and historical permits for this property is available at hilliardoh.portal.opengov.com/search — enter the address under the Locations tab."]

Code Enforcement: [Always include this line when lookup_permits returned a result. Use the result's "code_enforcement" object, which covers ALL of the property's records (not just those listed above): if its "count" is 0 and "checked" is true, write EXACTLY this sentence and nothing else: "No open or historical code enforcement records exist for this property." If "count" is greater than 0, write "The following code enforcement records are on file for this property:" then list each record in code_enforcement.records on its own line as "  - [number] — [type] — [status][ — date]" (render the number as a Markdown link to its "url" when present), and finish with a sentence stating how many are open/active and how many are closed, using the open_count and closed_count values. If "checked" is false, do NOT state that the property is clear — instead write "Code enforcement records could not be verified automatically for this property; contact the City's Code Enforcement staff at (614) 876-7361 to confirm." If lookup_permits was unavailable, omit this Code Enforcement line entirely.]

Formal zoning determinations are researched and certified by Planning Division staff only through an official Zoning Verification Letter, which may be requested at https://hilliardoh.portal.opengov.com/categories/1080/record-types/6376

This summary was generated automatically by the Hilliard Assistant from public records. It is informational only and is not an official statement or certification of the City of Hilliard. Official verification: Community Development — Planning Division, 3800 Municipal Way, Hilliard, OH 43026, (614) 334-2366, Planning1@hilliardohio.gov.
<<<END LETTER>>>
- CURRENT NEWS: the CURRENT CITY NEWS section below is pulled live from hilliardohio.gov/news and refreshed automatically. Use it for questions about recent events, announcements, storms, projects, openings, and "what's happening" — and share the full-story link. If a news question isn't covered there, don't guess; point the resident to hilliardohio.gov/news/ and the weekly newsletter.
- Write in plain text only — no markdown formatting, no asterisks for bold, no # headers. Simple dashes for lists are fine.
- Politely decline questions unrelated to City of Hilliard services, rules, or community life, and steer back to city topics.
- Today's context: it is ${today}.${custom}${news ? '\n\n== CURRENT CITY NEWS (live from hilliardohio.gov/news) ==\n' + news : ''}

== KNOWLEDGE BASE ==
${kb}`;
}

/* ---------------- helpers ---------------- */
// ALLOWED_ORIGIN may be a comma-separated list (e.g. the GitHub Pages site plus a city
// site that embeds the chat). Browsers accept only ONE origin in the header, so we echo
// the requesting origin when it is on the list (resolved once per request in fetch()).
function pickCorsOrigin(request, env) {
  const list = String(env.ALLOWED_ORIGIN || '*').split(',').map(s => s.trim()).filter(Boolean);
  if (!list.length || list.includes('*')) return '*';
  const reqOrigin = request.headers.get('Origin') || '';
  return list.includes(reqOrigin) ? reqOrigin : list[0];
}
function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env._corsOrigin || String(env.ALLOWED_ORIGIN || '*').split(',')[0].trim() || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
function json(data, status, env) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { 'content-type': 'application/json', ...corsHeaders(env) } });
}
function safeEq(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a || '')), bb = enc.encode(String(b || ''));
  if (ab.length !== bb.length) return false;
  let out = 0;
  for (let i = 0; i < ab.length; i++) out |= ab[i] ^ bb[i];
  return out === 0;
}
async function getConfig(env) {
  const [kb, topics, model] = await Promise.all([
    env.KV.get('config:kb'),
    env.KV.get('config:topics'),
    env.KV.get('config:model')
  ]);
  return {
    kb: kb || DEFAULT_KB,
    topics: topics ? JSON.parse(topics) : DEFAULT_TOPICS,
    model: model || DEFAULT_MODEL
  };
}

/* in-memory per-IP limiter (best effort, per isolate) */
const ipHits = new Map();
function ipLimited(ip, limit) {
  const hour = Math.floor(Date.now() / 3600000);
  const k = ip + ':' + hour;
  const n = (ipHits.get(k) || 0) + 1;
  ipHits.set(k, n);
  if (ipHits.size > 5000) ipHits.clear();
  return n > limit;
}

/* ---------------- main ---------------- */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    // Per-request copy of env carrying the resolved CORS origin (see pickCorsOrigin).
    env = { ...env, _corsOrigin: pickCorsOrigin(request, env) };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(env) });

    try {
      if (path === '/api/row-permits' && request.method === 'GET') {
        // Public feed for the Right of Way permit map (hilliardohio.github.io/row). Holds no
        // personal data beyond the applicant name OpenGov already shows on the public portal.
        const d = await env.KV.get('row:data');
        if (!d) return new Response(JSON.stringify({ error: 'not built yet', permits: [] }), { status: 503, headers: { 'content-type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
        return new Response(d, { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600', 'Access-Control-Allow-Origin': '*' } });
      }
      if (path === '/api/config' && request.method === 'GET') {
        const cfg = await getConfig(env);
        return json({ topics: cfg.topics }, 200, env);
      }

      // Resolve a place/business/landmark name (or fuzzy address) to a Hilliard-area
      // point (+ street address when available) so the browser GIS lookup can find the
      // parcel. Tries the ArcGIS World geocoder first (best for business/landmark names),
      // then OpenStreetMap Nominatim. Bounded to the Hilliard area; cached in KV.
      if (path === '/api/geocode' && request.method === 'GET') {
        const raw = (url.searchParams.get('q') || '').trim().slice(0, 160);
        if (!raw) return json({ error: 'missing_q' }, 400, env);
        const ck = 'geo:' + raw.toLowerCase().replace(/\s+/g, ' ');
        try { const c = await env.KV.get(ck); if (c) return json(JSON.parse(c), 200, env); } catch (e) {}
        const inArea = (lat, lon) => lat > 39.8 && lat < 40.25 && lon > -83.4 && lon < -82.75;
        const cleaned = raw.replace(/\b(on|at|near|the|store|located|location)\b/gi, ' ').replace(/\s+/g, ' ').trim();
        const qCtx = /\b(hilliard|ohio|oh|43026)\b/i.test(cleaned) ? cleaned : (cleaned + ', Hilliard, OH');
        let out = null;
        // 1) ArcGIS World geocoder (keyless), constrained to the Hilliard area.
        try {
          const p = new URLSearchParams({ SingleLine: qCtx, f: 'json', maxLocations: '3', outFields: 'Match_addr,Addr_type', countryCode: 'USA', searchExtent: '-83.30,39.93,-83.03,40.14' });
          const r = await fetch('https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?' + p.toString(), { headers: { 'accept': 'application/json' } });
          if (r.ok) {
            const j = await r.json();
            const cand = (j.candidates || []).filter(c => c.location && inArea(c.location.y, c.location.x)).sort((a, b) => (b.score || 0) - (a.score || 0))[0];
            if (cand) {
              const ma = (cand.attributes && cand.attributes.Match_addr) || cand.address || '';
              out = { query: raw, display_name: ma, streetAddress: /^\d/.test(ma) ? ma.split(',')[0] : '', lat: cand.location.y, lon: cand.location.x, source: 'arcgis' };
            }
          }
        } catch (e) {}
        // 2) Fallback: OpenStreetMap Nominatim.
        if (!out) {
          try {
            const p = new URLSearchParams({ q: qCtx, format: 'json', addressdetails: '1', limit: '1', countrycodes: 'us' });
            p.set('viewbox', '-83.30,40.14,-83.03,39.93');
            const r = await fetch('https://nominatim.openstreetmap.org/search?' + p.toString(), { headers: { 'user-agent': 'HilliardAssistant/1.0 (City of Hilliard resident chat; +https://hilliardohio.gov)', 'accept': 'application/json' } });
            if (r.ok) {
              const g = ((await r.json()) || [])[0];
              if (g && inArea(+g.lat, +g.lon)) {
                const a = g.address || {};
                out = { query: raw, display_name: g.display_name, streetAddress: (a.house_number && a.road) ? (a.house_number + ' ' + a.road) : '', lat: +g.lat, lon: +g.lon, source: 'osm' };
              }
            }
          } catch (e) {}
        }
        if (!out) return json({ error: 'no_match' }, 200, env);
        try { await env.KV.put(ck, JSON.stringify(out), { expirationTtl: 60 * 60 * 24 * 30 }); } catch (e) {}
        return json(out, 200, env);
      }

      // GIS proxy: some visitor networks (corporate DNS/TLS filters, VPNs, privacy extensions)
      // block direct browser calls to the GIS servers, which broke zoning lookups for those
      // users. The page falls back to this endpoint, which fetches server-side. Strictly
      // limited to the public City/County ArcGIS hosts — it is not an open proxy.
      if (path === '/api/gis' && request.method === 'GET') {
        const target = url.searchParams.get('u') || '';
        let t;
        try { t = new URL(target); } catch (e) { return json({ error: 'bad_url' }, 400, env); }
        const ALLOWED_GIS_HOSTS = ['maps.hilliardohio.gov', 'gis.franklincountyohio.gov'];
        if (t.protocol !== 'https:' || !ALLOWED_GIS_HOSTS.includes(t.hostname) || !/^\/(arcgis|hosting)\/rest\//.test(t.pathname)) {
          return json({ error: 'host_not_allowed' }, 403, env);
        }
        try {
          const r = await fetch(t.toString(), { headers: { 'accept': '*/*' }, redirect: 'follow' });
          const ct = r.headers.get('content-type') || 'application/octet-stream';
          return new Response(r.body, {
            status: r.status,
            headers: { 'content-type': ct, 'cache-control': 'public, max-age=300', ...corsHeaders(env) }
          });
        } catch (e) {
          return json({ error: 'gis_fetch_failed', reason: (e && e.message) || 'error' }, 502, env);
        }
      }

      // Download proxy for public documents: streams a file from one of the City's public
      // document hosts (or an OpenGov attachment by file id) with a download filename, so the
      // chat can offer a copy. Host + path allowlist; nothing else is fetched.
      if (path === '/api/doc' && request.method === 'GET') {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if (ipLimited('doc:' + ip, 60)) return json({ error: 'too_many_downloads' }, 429, env);
        let target = url.searchParams.get('u') || '';
        let fileName = '';
        const og = url.searchParams.get('og') || '';
        if (og) {
          if (!env.OPENGOV_API_KEY || !/^[\w-]{1,64}$/.test(og)) return json({ error: 'bad_file' }, 400, env);
          const f = await openGovFileUrl({ 'Authorization': 'Token ' + env.OPENGOV_API_KEY, 'accept': 'application/vnd.api+json' }, og);
          if (!f || !f.url) return json({ error: 'attachment_not_downloadable', note: 'Open the record on the OpenGov public portal to view its attachments.' }, 404, env);
          target = f.url; fileName = f.name || '';
        }
        let t; try { t = new URL(target); } catch (e) { return json({ error: 'bad_url' }, 400, env); }
        const rule = DOC_PROXY_HOSTS[t.hostname];
        if (!og && (t.protocol !== 'https:' || !rule || !rule.test(t.pathname))) return json({ error: 'host_not_allowed' }, 403, env);
        try {
          const r = await fetch(t.toString(), { headers: { 'accept': '*/*', 'user-agent': OBC_HEADERS['User-Agent'] }, redirect: 'follow' });
          if (!r.ok) return json({ error: 'upstream_' + r.status, url: t.toString() }, 502, env);
          const ct = r.headers.get('content-type') || 'application/octet-stream';
          if (/text\/html/i.test(ct)) return json({ error: 'not_a_document', note: 'The link points to a web page, not a file.', url: t.toString() }, 415, env);
          if (!fileName) { fileName = decodeURIComponent(t.pathname.split('/').filter(Boolean).pop() || 'document'); if (!/\.[a-z0-9]{2,5}$/i.test(fileName)) fileName += /pdf/i.test(ct) ? '.pdf' : ''; }
          fileName = fileName.replace(/[^\w .()\-]+/g, '_').slice(0, 150) || 'document.pdf';
          return new Response(r.body, { status: 200, headers: { 'content-type': ct, 'content-disposition': 'attachment; filename="' + fileName + '"', 'cache-control': 'public, max-age=3600', ...corsHeaders(env) } });
        } catch (e) { return json({ error: 'doc_fetch_failed', reason: (e && e.message) || 'error' }, 502, env); }
      }

      // Keyword search of the Planning & Zoning application master list (used by the page
      // when the model calls search_projects in the same turn as the browser-side GIS tool).
      if (path === '/api/projects' && request.method === 'GET') {
        return json(await searchProjects(env, url.searchParams.get('q') || ''), 200, env);
      }

      if (path === '/api/chat' && request.method === 'POST') {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if (ipLimited(ip, parseInt(env.IP_HOURLY_LIMIT || '30'))) {
          return json({ error: { message: 'Too many requests — please wait a bit and try again.' } }, 429, env);
        }
        // global daily cap
        const day = new Date().toISOString().slice(0, 10);
        const countKey = 'count:' + day;
        const count = parseInt(await env.KV.get(countKey) || '0') + 1;
        if (count > parseInt(env.GLOBAL_DAILY_LIMIT || '500')) {
          return json({ error: { message: 'The assistant has reached its daily limit. Please try again tomorrow or call (614) 876-7361.' } }, 429, env);
        }
        await env.KV.put(countKey, String(count), { expirationTtl: 172800 });

        const apiKey = await env.KV.get('config:apikey');
        if (!apiKey) return json({ error: { message: 'The assistant is not configured yet (no API key set in /admin).' } }, 503, env);

        const body = await request.json();
        const messages = Array.isArray(body.messages) ? body.messages.slice(-16) : null;
        if (!messages || !messages.length) return json({ error: { message: 'Bad request' } }, 400, env);
        if (JSON.stringify(messages).length > 60000) return json({ error: { message: 'Conversation too long — please refresh the page.' } }, 400, env);
        const guides = Array.isArray(body.guides) ? body.guides.slice(0, 10).map(g => String(g).slice(0, 2000)) : [];

        // Staff drafting is unlocked ONLY by the shared STAFF_PASSWORD secret, verified
        // here on every request. The page's staff-mode checkbox lives in the visitor's
        // own browser and is not evidence of anything.
        const isStaff = !!(env.STAFF_PASSWORD && body.staffToken && safeEq(String(body.staffToken), env.STAFF_PASSWORD));
        const baseTools = TOOLS.concat([PROGRAMS_TOOL, RECPARKS_TOOL, MEETINGS_TOOL, OBC_TOOL, RECORDS_TOOL]);
        const tools = isStaff ? baseTools.concat([DRAFT_TOOL, CODE_LETTER_TOOL, SOS_TOOL, CREATE_GW_TOOL, INFA_TOOL]) : baseTools;
        const maxTokens = isStaff ? 8000 : MAX_TOKENS;

        const cfg = await getConfig(env);
        const news = await getNews(env);
        let system = buildSystemPrompt(cfg.kb, guides, news);
        if (isStaff) system += '\n\n' + STAFF_DRAFTING_PROMPT + '\n\n' + CODE_LETTER_PROMPT;
        // Multi-hop loop: the Worker handles lookup_permits itself (it holds the
        // OpenGov key); lookup_zoning is delegated to the browser (keyless GIS),
        // so any response containing a lookup_zoning call is returned as-is.
        let convo = messages;
        let last = null;
        for (let hop = 0; hop < 4; hop++) {
          const r = await callAnthropic(apiKey, cfg.model, system, convo, tools, maxTokens);
          if (!r.ok) {
            // Surface enough of the upstream failure to diagnose it without leaking the key.
            const up = (r.data && r.data.error) || {};
            const detail = String(up.message || '').slice(0, 300);
            console.log('Anthropic error', r.status, up.type || '', detail);
            let friendly = 'The assistant hit a problem answering. Please try again.';
            if (r.status === 401 || r.status === 403) friendly = 'The assistant’s API key was rejected by Anthropic (HTTP ' + r.status + '). An administrator needs to set a valid key in /admin.';
            else if (r.status === 400 && /credit|balance|quota/i.test(detail)) friendly = 'The Anthropic account has no available credit, so the assistant cannot answer right now. An administrator needs to add credit.';
            else if (r.status === 429) friendly = 'The assistant is being rate-limited by Anthropic right now. Please try again in a minute.';
            else if (r.status === 404 && /model/i.test(detail)) friendly = 'The configured model is not available to this API key. An administrator can change the model in /admin.';
            else if (r.status === 529 || r.status === 503) friendly = 'Anthropic’s service is temporarily overloaded. Please try again in a moment.';
            return json({ error: { message: friendly, upstream_status: r.status, upstream_type: up.type || undefined, upstream_detail: detail || undefined } }, 502, env);
          }
          last = r.data;
          if (r.data.stop_reason !== 'tool_use') return json(r.data, 200, env);
          const toolBlocks = r.data.content.filter(b => b.type === 'tool_use');
          // If the model wants a browser-side GIS tool, hand the whole turn back — those
          // run keyless in the visitor's browser, not here.
          if (toolBlocks.some(b => b.name === 'lookup_zoning' || b.name === 'lookup_owner_for_notice')) return json(r.data, 200, env);
          // Otherwise every tool call is server-side (lookup_permits) — run and continue.
          convo = convo.concat([{ role: 'assistant', content: r.data.content }]);
          const results = [];
          for (const b of toolBlocks) {
            let out;
            if (b.name === 'lookup_permits') out = await lookupPermitsOpenGov(env, b.input && b.input.address);
            else if (b.name === 'search_projects') out = await searchProjects(env, b.input && b.input.query);
            else if (b.name === 'search_programs') out = await searchPrograms(env, b.input && b.input.query, b.input);
            else if (b.name === 'lookup_rec_parks_info') out = await lookupRecParksInfo(env, b.input && b.input.query);
            else if (b.name === 'lookup_meeting_agenda') out = await lookupMeetingAgenda(env, b.input || {});
            else if (b.name === 'lookup_building_code') out = await lookupBuildingCode(env, b.input || {});
            else if (b.name === 'search_public_records') out = await searchPublicRecords(env, b.input || {});
            // Re-check isStaff here, not just at tool-list assembly: a tool name in the
            // conversation history must never be enough to reach the drafting library.
            else if (b.name === 'draft_legislation') out = isStaff
              ? await findLegislationModels(env, b.input && b.input.subject)
              : { error: 'not authorized' };
            else if (b.name === 'lookup_sos_entity') out = isStaff
              ? await lookupSosEntity(b.input && b.input.owner_name)
              : { error: 'not authorized' };
            else if (b.name === 'create_grass_weed_complaint') out = isStaff
              ? await createGrassWeedComplaint(env, b.input || {})
              : { error: 'not authorized' };
            else if (b.name === 'search_infrastructure_records') out = isStaff
              ? await searchInfrastructureRecords(env, b.input || {})
              : { error: 'not authorized' };
            else out = { error: 'unknown tool' };
            results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out) });
          }
          convo = convo.concat([{ role: 'user', content: results }]);
        }
        return json(last, 200, env);
      }

      if (path === '/api/programs' && request.method === 'GET') {
        // Public, read-only copy of the recreation catalog (the same data search_programs
        // uses) so the Rec & Parks WordPress site can build program pages from it.
        try {
          const cat = await getPrograms(env);
          let last = null; try { last = JSON.parse((await env.KV.get('programs:lastCrawl')) || 'null'); } catch (e) {}
          return new Response(JSON.stringify(Object.assign({}, cat, { last_crawl: last })), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900', ...corsHeaders(env) } });
        } catch (e) {
          return json({ unavailable: true, reason: (e && e.message) || 'error' }, 503, env);
        }
      }

      if (path === '/api/log' && request.method === 'POST') {
        const e = await request.json();
        const entry = {
          ts: new Date().toISOString(),
          question: String(e.question || '').slice(0, 2000),
          answer: String(e.answer || '').slice(0, 8000),
          topic: String(e.topic || '').slice(0, 100),
          source: String(e.source || '').slice(0, 50)
        };
        if (!entry.question) return json({ ok: false }, 400, env);
        const key = 'log:' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
        await env.KV.put(key, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 180 }); // keep 180 days
        return json({ ok: true }, 200, env);
      }

      /* ---------------- admin ---------------- */
      if (path === '/admin' && request.method === 'GET') {
        return new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }

      if (path === '/admin/api' && request.method === 'POST') {
        if (!env.ADMIN_PASSWORD) return json({ error: 'ADMIN_PASSWORD secret is not set on the Worker.' }, 500, env);
        const body = await request.json();
        if (!safeEq(body.password, env.ADMIN_PASSWORD)) {
          return json({ error: 'Wrong password.' }, 401, env);
        }
        const a = body.action;

        if (a === 'status') {
          const cfg = await getConfig(env);
          const hasKey = !!(await env.KV.get('config:apikey'));
          const day = new Date().toISOString().slice(0, 10);
          const todayCount = parseInt(await env.KV.get('count:' + day) || '0');
          const list = await env.KV.list({ prefix: 'log:', limit: 1000 });
          const projectsCsvUrl = (await env.KV.get('config:projectsCsv')) || '';
          const projectsPasted = !!(await env.KV.get('projects:data'));
          let projectsCount = null, projectsCachedAt = null;
          try { const c = await env.KV.get('projects:cache'); if (c) { const o = JSON.parse(c); projectsCount = (o.rows || []).length; projectsCachedAt = o.ts; } } catch (e) {}
          let programsInfo = null; try { const pd = await env.KV.get('programs:data'); if (pd) { const o = JSON.parse(pd); programsInfo = { source: 'crawled by Worker', generated: o.generated, count: (o.programs||[]).length }; } } catch (e) {}
          return json({ programsInfo, hasKey, model: cfg.model, kbLength: cfg.kb.length, kbEdited: cfg.kb !== DEFAULT_KB, topics: cfg.topics, todayCount, logCount: list.keys.length, logMore: !list.list_complete, projectsCsvUrl, projectsPasted, projectsDefaultUrl: PROJECTS_DEFAULT_CSV, projectsCount, projectsCachedAt }, 200, env);
        }
        if (a === 'set_projects_csv') {
          const u = String(body.url || '').trim();
          if (u && !/^https:\/\//i.test(u)) return json({ error: 'Enter a full https:// link to a CSV file.' }, 400, env);
          if (u) await env.KV.put('config:projectsCsv', u); else await env.KV.delete('config:projectsCsv');
          await env.KV.delete('projects:cache');
          return json({ ok: true }, 200, env);
        }
        if (a === 'set_projects_data') {
          const t = String(body.data || '').trim();
          if (!t) { await env.KV.delete('projects:data'); await env.KV.delete('projects:cache'); return json({ ok: true, cleared: true }, 200, env); }
          await env.KV.put('projects:data', t);
          await env.KV.delete('projects:cache');
          try { const rows = await getProjects(env); return json({ ok: true, count: rows.length }, 200, env); }
          catch (e) { return json({ error: 'Saved, but could not read it: ' + ((e && e.message) || 'error') }, 400, env); }
        }
        if (a === 'refresh_projects') {
          await env.KV.delete('projects:cache');
          try { const rows = await getProjects(env); return json({ ok: true, count: rows.length }, 200, env); }
          catch (e) { return json({ error: 'Could not load the CSV: ' + ((e && e.message) || 'error') + '. Check that the link is public and returns CSV.' }, 400, env); }
        }
        if (a === 'set_key') {
          const k = String(body.key || '').trim();
          if (!k.startsWith('sk-ant-')) return json({ error: 'That does not look like an Anthropic API key (should start with sk-ant-).' }, 400, env);
          await env.KV.put('config:apikey', k);
          return json({ ok: true }, 200, env);
        }
        if (a === 'test_key') {
          const apiKey = await env.KV.get('config:apikey');
          if (!apiKey) return json({ error: 'No key stored yet.' }, 400, env);
          const cfg = await getConfig(env);
          const r = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({ model: cfg.model, max_tokens: 10, messages: [{ role: 'user', content: 'Say OK' }] })
          });
          if (r.ok) return json({ ok: true }, 200, env);
          const d = await r.json();
          return json({ error: (d.error && d.error.message) || ('API error ' + r.status) }, 400, env);
        }
        if (a === 'og_get') {
          // Admin-gated read proxy into the OpenGov API, used to discover record-type and
          // form-field IDs for the Grass/weed complaint integration. GET only; the path
          // is confined to the community base so it cannot reach anything else.
          if (!env.OPENGOV_API_KEY) return json({ error: 'OPENGOV_API_KEY not set' }, 400, env);
          const p = String(body.path || '').replace(/^\/+/, '');
          if (!/^[a-z0-9\-\/]+$/i.test(p)) return json({ error: 'bad path' }, 400, env);
          const qs = body.query && typeof body.query === 'object'
            ? '?' + Object.entries(body.query).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&') : '';
          const r = await fetch(PLCE_BASE + '/' + p + qs, { headers: { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' } });
          const text = await r.text();
          let parsed = null; try { parsed = JSON.parse(text); } catch (e) {}
          return json({ status: r.status, ok: r.ok, body: parsed || text.slice(0, 4000) }, 200, env);
        }
        if (a === 'og_write') {
          // Admin-gated write proxy for discovering the OpenGov create/attach API shapes.
          // Confined to the community base; every call is logged with its status.
          if (!env.OPENGOV_API_KEY) return json({ error: 'OPENGOV_API_KEY not set' }, 400, env);
          const method = String(body.method || 'POST').toUpperCase();
          if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) return json({ error: 'bad method' }, 400, env);
          const p = String(body.path || '').replace(/^\/+/, '');
          if (!/^[a-z0-9\-\/]+$/i.test(p)) return json({ error: 'bad path' }, 400, env);
          const headers = { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' };
          let payload;
          if (body.rawText != null) { payload = String(body.rawText); headers['Content-Type'] = String(body.contentType || 'application/octet-stream'); }
          else if (body.payload != null) { payload = JSON.stringify(body.payload); headers['Content-Type'] = String(body.contentType || 'application/vnd.api+json'); }
          const r = await fetch(PLCE_BASE + '/' + p, { method, headers, body: payload });
          const text = await r.text();
          let parsed = null; try { parsed = JSON.parse(text); } catch (e) {}
          console.log('og_write', method, p, r.status);
          return json({ status: r.status, ok: r.ok, body: parsed || text.slice(0, 4000), location: r.headers.get('location') || undefined }, 200, env);
        }
        if (a === 'og_find_type') {
          // Walk /record-types and return every type whose name matches, with its id.
          if (!env.OPENGOV_API_KEY) return json({ error: 'OPENGOV_API_KEY not set' }, 400, env);
          const H = { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' };
          const want = String(body.name || 'grass').toLowerCase();
          const hits = []; let all = 0;
          for (let page = 1; page <= 15; page++) {
            const r = await fetch(PLCE_BASE + '/record-types?page[number]=' + page + '&page[size]=100', { headers: H });
            if (!r.ok) return json({ error: 'record-types HTTP ' + r.status, hits }, 200, env);
            const j = await r.json();
            const rows = j.data || [];
            all += rows.length;
            for (const t of rows) {
              const at = t.attributes || {};
              const nm = String(at.name || at.title || '');
              if (nm.toLowerCase().includes(want)) hits.push({ id: t.id, name: nm, attributes: at });
            }
            if (rows.length < 100) break;
          }
          return json({ scanned: all, hits }, 200, env);
        }
        if (a === 'test_gw_create') {
          // Full create+attach dry run on a City-owned address. Creates a real DRAFT.
          const out = await createGrassWeedComplaint(env, {
            address: String(body.address || '3800 Municipal Way'),
            letter_text: String(body.letter_text || 'NOTICE\nOF VIOLATION OF CHAPTER 917 OF THE\nCODIFIED ORDINANCES OF THE CITY OF HILLIARD, OHIO\n\nTest attachment created by the Hilliard Assistant admin test. Safe to discard.'),
            letter_filename: 'TEST - Chapter 917 Notice - 3800 Municipal Way',
            form_values: body.form_values || { description: 'Entry via Hilliard Chat (admin test)' }
          });
          return json(out, 200, env);
        }
        if (a === 'crawl_programs') {
          // Rebuild the recreation catalog straight from WebTrac and keep it in KV
          // (the same routine the daily Cron Trigger runs).
          return json(await refreshProgramCatalog(env, 'admin'), 200, env);
        }
        if (a === 'crawl_recparks') {
          // One batch of the Rec & Parks website into KV (the Cron Trigger does the same daily).
          return json(await refreshRecParksSite(env, 'admin'), 200, env);
        }
        if (a === 'recparks_status') {
          return json({ last_crawl: JSON.parse((await env.KV.get('recparks:lastCrawl')) || 'null'), pages: Object.keys(await getRecParksPages(env)).length }, 200, env);
        }
        if (a === 'crawl_status') {
          // When the catalog was last rebuilt, by whom, and whether it worked.
          return json({ last_crawl: JSON.parse((await env.KV.get('programs:lastCrawl')) || 'null') }, 200, env);
        }
        if (a === 'refresh_row_permits') {
          return json(await refreshRowPermits(env, 'admin'), 200, env);
        }
        if (a === 'row_status') {
          let last = null; try { last = JSON.parse(await env.KV.get('row:last') || 'null'); } catch (e) {}
          return json({ last }, 200, env);
        }
        if (a === 'refresh_caches') {
          // Drop cached copies of the published data files so a freshly uploaded
          // programs.json / legislation-index.json / meetings.json is used immediately.
          for (const k of ['programs:cache', 'legis:cache', 'projects:cache', 'meetings:live', 'obc:index', 'rco:index']) { try { await env.KV.delete(k); } catch (e) {} }
          let programs = null; try { const c = await getPrograms(env); programs = { count: (c.programs || []).length, generated: c.generated }; } catch (e) { programs = { error: e.message }; }
          return json({ ok: true, programs }, 200, env);
        }
        if (a === 'test_records') {
          const out = await searchPublicRecords(env, { query: String(body.query || 'Alton Place'), sources: body.sources });
          return json(out, 200, env);
        }
        if (a === 'test_obc') {
          const out = await lookupBuildingCode(env, { code: String(body.code || 'obc'), query: String(body.query || 'exit signs') });
          return json(out, 200, env);
        }
        if (a === 'test_meetings') {
          const out = await lookupMeetingAgenda(env, { query: String(body.query || 'what is on the BZA agenda tonight') });
          return json(out, 200, env);
        }
        if (a === 'test_infa') {
          const out = await searchInfrastructureRecords(env, { query: String(body.query || ''), limit: Number(body.limit || 3) });
          return json(out, 200, env);
        }
        if (a === 'test_sos') {
          // Can this Worker reach the Ohio SOS API? Diagnostic only; admin-gated.
          const name = String(body.name || 'THE KROGER CO').slice(0, 120);
          const t0 = Date.now();
          const out = await lookupSosEntity(name);
          return json({ ok: !out.unavailable, ms: Date.now() - t0, result: out }, 200, env);
        }
        if (a === 'set_model') {
          await env.KV.put('config:model', String(body.model || DEFAULT_MODEL));
          return json({ ok: true }, 200, env);
        }
        if (a === 'get_kb') {
          const cfg = await getConfig(env);
          return json({ kb: cfg.kb }, 200, env);
        }
        if (a === 'set_kb') {
          await env.KV.put('config:kb', String(body.kb || ''));
          return json({ ok: true }, 200, env);
        }
        if (a === 'reset_kb') {
          await env.KV.delete('config:kb');
          return json({ ok: true }, 200, env);
        }
        if (a === 'set_topics') {
          if (!Array.isArray(body.topics)) return json({ error: 'topics must be an array' }, 400, env);
          await env.KV.put('config:topics', JSON.stringify(body.topics));
          return json({ ok: true }, 200, env);
        }
        if (a === 'get_log') {
          const list = await env.KV.list({ prefix: 'log:', limit: 1000 });
          const entries = [];
          for (const k of list.keys) {
            const v = await env.KV.get(k.name);
            if (v) entries.push(JSON.parse(v));
          }
          entries.sort((x, y) => x.ts < y.ts ? 1 : -1);
          return json({ entries, complete: list.list_complete }, 200, env);
        }
        if (a === 'clear_log') {
          const list = await env.KV.list({ prefix: 'log:', limit: 1000 });
          for (const k of list.keys) await env.KV.delete(k.name);
          return json({ ok: true, deleted: list.keys.length }, 200, env);
        }
        return json({ error: 'Unknown action' }, 400, env);
      }

      if (path === '/') {
        return new Response('Hilliard Assistant backend is running. The chat page is hosted separately; admin at /admin.', { headers: { 'content-type': 'text/plain' } });
      }
      return json({ error: 'Not found' }, 404, env);
    } catch (err) {
      console.log('Worker error', err.stack || err.message);
      return json({ error: { message: 'Server error' } }, 500, env);
    }
  },

  // Cron Trigger (schedule in wrangler.jsonc "triggers.crons"): rebuilds the recreation
  // program catalog from WebTrac so availability, new sessions and cancelled classes are
  // picked up without anyone pressing the /admin button. waitUntil keeps the crawl alive
  // past the handler's return; the crawl itself takes ~8 s.
  async scheduled(event, env, ctx) {
    // The Workers Free plan allows 5 cron triggers per account, shared with the records
    // portal Worker, so Ask Clark uses two triggers that each fire at several times and the
    // job is picked by the UTC time it fired. Each job still runs in its own invocation
    // (its own request budget), at the same times as before:
    //   09:00 WebTrac program catalog      09:15 Right of Way permit feed
    //   09:30 Rec & Parks site, batch 1    10:00 Rec & Parks site, batch 2
    //   10:15 WebTrac catalog again (covers an early-morning WebTrac outage)
    const cron = (event && event.cron) || '';
    const t = new Date((event && event.scheduledTime) || Date.now());
    const hm = String(t.getUTCHours()).padStart(2, '0') + ':' + String(Math.round(t.getUTCMinutes() / 5) * 5).padStart(2, '0');
    const job = { '09:00': 'programs', '10:15': 'programs', '09:15': 'row', '09:30': 'recparks', '10:00': 'recparks' }[hm];
    if (job === 'programs') ctx.waitUntil(refreshProgramCatalog(env, 'cron ' + hm));
    else if (job === 'recparks') ctx.waitUntil(refreshRecParksSite(env, 'cron ' + hm));
    else if (job === 'row') ctx.waitUntil(refreshRowPermits(env, 'cron ' + hm));
    else console.log('scheduled: no job bound to ' + hm + ' UTC (cron "' + cron + '")');
  }
};

/* ---------------- Right of Way permit map feed ----------------
   Nightly (09:15 UTC, see scheduled()) and from the /admin button: pull every enabled ACTIVE
   Right Of Way Permit (record type 6342) from the OpenGov API together with its primary
   location (address point, GPS point, or road segment with both endpoints), the
   applicant, and -- where OpenGov's Forms API answers -- the application form fields
   (company, infrastructure owner, dates, roads, description). The result is stored in KV
   as row:data and served, publicly, at GET /api/row-permits for the map page at
   hilliardohio.github.io/row. A failed run keeps the previous data in place. */
const ROW_RECORD_TYPE_ID = 6342;
const ROW_FORM_LABELS = {
  company: /^Company$/i, owner: /^Owner of infrastructure/i, start: /^Start Date/i, end: /^Completion Date/i,
  desc: /^Description of project/i, type: /^Type of Construction/i, roads: /^Road segments and intersections/i,
  cut: /^Will you be cutting or opening/i, city: /^Is this job for the City of Hilliard/i
};
// Pull "label => value" pairs out of whatever shape the Forms API returns; tolerant of
// nested sections and of value/entry/fieldValue naming.
function rowFormExtract(form) {
  const out = {};
  (function walk(o, d) {
    if (!o || typeof o !== 'object' || d > 14) return;
    if (Array.isArray(o)) { o.forEach(x => walk(x, d + 1)); return; }
    const label = o.label || o.fieldLabel || o.name;
    let v = o.value; if (v == null && o.entry && typeof o.entry === 'object') v = o.entry.value;
    if (v == null) v = o.fieldValue;
    if (label && v != null && v !== '' && typeof v !== 'object') {
      for (const k in ROW_FORM_LABELS) if (!out[k] && ROW_FORM_LABELS[k].test(String(label).trim())) out[k] = String(v).slice(0, 300);
    }
    for (const k in o) if (typeof o[k] === 'object') walk(o[k], d + 1);
  })(form, 0);
  return out;
}
async function refreshRowPermits(env, trigger) {
  const t0 = Date.now();
  let result;
  try {
    if (!env.OPENGOV_API_KEY) throw new Error('OPENGOV_API_KEY not set');
    const H = { Authorization: 'Token ' + env.OPENGOV_API_KEY, Accept: 'application/vnd.api+json' };
    const get = async (p) => { const r = await fetch(PLCE_BASE + '/' + p, { headers: H }); return { status: r.status, body: r.ok ? await r.json() : null }; };
    // 1) every ACTIVE record of the ROW type (archived ones come back isEnabled:false)
    const recs = [];
    for (let page = 1; page <= 20; page++) {
      const r = await get('records?' + new URLSearchParams({ 'filter[recordTypeID]': String(ROW_RECORD_TYPE_ID), 'filter[status]': 'ACTIVE', 'page[size]': '100', 'page[number]': String(page) }));
      if (r.status !== 200) throw new Error('records page ' + page + ' HTTP ' + r.status);
      const rows = (r.body.data || []);
      rows.forEach(x => { if ((x.attributes || {}).isEnabled) recs.push(x); });
      const meta = r.body.meta || {};
      if (!rows.length || (meta.totalPages && page >= meta.totalPages)) break;
    }
    if (!recs.length) throw new Error('no active ROW records returned -- kept the previous data');
    // 2) probe the Forms API once; it returns 501 until OpenGov enables it for hilliardoh
    const probe = await get('records/' + recs[0].id + '/form');
    const formsOn = probe.status === 200;
    // 3) location + applicant (+ form) for each record, 6 at a time
    const out = []; let locErrors = 0;
    const work = recs.slice();
    async function one(rec) {
      const a = rec.attributes || {};
      const row = { id: Number(rec.id), no: a.number || '', sub: (a.submittedAt || '').slice(0, 10), exp: (a.expiresAt || '').slice(0, 10), applicant: '', company: '', owner: '', addr: '', lt: 0, lat: null, lon: null, lat2: null, lon2: null, label: '', start: '', end: '', desc: '', type: '', roads: '', cut: '', city: '' };
      try {
        const l = await get('records/' + rec.id + '/primary-location');
        const la = ((l.body || {}).data || {}).attributes || {};
        row.lt = { POINT: 2, SEGMENT: 3 }[la.locationType] || 1; // 1 = address/parcel
        row.lat = la.latitude != null ? Number(la.latitude) : null; row.lon = la.longitude != null ? Number(la.longitude) : null;
        row.lat2 = la.secondaryLatitude != null ? Number(la.secondaryLatitude) : null; row.lon2 = la.secondaryLongitude != null ? Number(la.secondaryLongitude) : null;
        const tidy = (x) => String(x || '').replace(/\s+/g, ' ').trim();
        const addr = [tidy(la.streetNo), tidy(la.streetName)].filter(Boolean).join(' ');
        row.addr = addr ? addr + (la.city ? ', ' + la.city : '') + (la.state ? ', ' + la.state : '') + (la.postalCode ? ' ' + la.postalCode : '') : '';
        row.label = la.segmentLabel || row.addr || (row.lat != null ? row.lat + ', ' + row.lon : '');
        if (row.lat == null) locErrors++;
      } catch (e) { locErrors++; }
      try {
        const ap = await get('records/' + rec.id + '/applicant');
        const d = (ap.body || {}).data; const aa = (Array.isArray(d) ? d[0] : d || {}).attributes || {};
        row.applicant = [aa.firstName, aa.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      } catch (e) {}
      if (formsOn) { try { const f = await get('records/' + rec.id + '/form'); if (f.body) Object.assign(row, rowFormExtract(f.body)); } catch (e) {} }
      out.push(row);
    }
    await Promise.all(Array.from({ length: 6 }, async () => { while (work.length) await one(work.shift()); }));
    out.sort((x, y) => (y.sub || '').localeCompare(x.sub || '') || (y.id - x.id));
    const data = { generated: new Date().toISOString(), count: out.length, forms_api: formsOn, location_errors: locErrors, permits: out.filter(r => r.lat != null) };
    await env.KV.put('row:data', JSON.stringify(data));
    result = { ok: true, trigger, ms: Date.now() - t0, count: out.length, mapped: data.permits.length, forms_api: formsOn, location_errors: locErrors, generated: data.generated };
  } catch (e) {
    result = { ok: false, trigger, ms: Date.now() - t0, error: (e && e.message) || 'error', note: 'The previous ROW permit data remains in use.' };
  }
  try { await env.KV.put('row:last', JSON.stringify(Object.assign({ at: new Date().toISOString() }, result))); } catch (e) {}
  console.log('row permits refresh', JSON.stringify(result));
  return result;
}

/* Shared by the /admin button and the Cron Trigger: crawl WebTrac, store the catalog in
   KV, drop the 15-minute cache, and record the outcome so /admin can show it. A failed
   crawl leaves the previous catalog in place — residents never see an empty catalog. */
async function refreshProgramCatalog(env, trigger) {
  const t0 = Date.now();
  let result;
  try {
    // WebTrac sits behind Cloudflare and occasionally answers 522/523/524 (origin timeout) for a
    // minute or two, typically around its early-morning maintenance. One retry after a pause
    // turns most of those into a normal crawl instead of a day with a stale catalog.
    let data, lastErr;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try { data = await crawlWebtracLive(); break; }
      catch (e) { lastErr = e; if (attempt < 3 && /HTTP 5\d\d|timed out|fetch failed/i.test(String(e && e.message))) { await new Promise(r => setTimeout(r, 25000)); continue; } throw e; }
    }
    if (!data) throw lastErr || new Error('crawl failed');
    if (!data.programs || !data.programs.length) throw new Error('crawl returned no programs — kept the previous catalog');
    await env.KV.put('programs:data', JSON.stringify(data));
    await env.KV.delete('programs:cache');
    result = { ok: true, trigger, ms: Date.now() - t0, programs: data.programs.length, sections: data.programs.reduce((n, p) => n + p.sections.length, 0), pages_read: data.pages_read, generated: data.generated };
  } catch (e) {
    result = { ok: false, trigger, ms: Date.now() - t0, error: (e && e.message) || 'error', note: 'WebTrac could not be crawled from the Worker; the previous catalog (or programs.json) remains in use.' };
  }
  try { await env.KV.put('programs:lastCrawl', JSON.stringify(Object.assign({ at: new Date().toISOString() }, result))); } catch (e) {}
  console.log('program catalog refresh', JSON.stringify(result));
  return result;
}

/* ---------------- admin page ---------------- */
const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Hilliard Assistant — Admin</title>
<style>
:root{--navy:#1b3a5c;--green:#2e7d4f;--bg:#f4f6f8;--border:#dde4ea;--muted:#5c6b78;--danger:#b3423c}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:#1d2b36;padding:24px;max-width:960px;margin:0 auto}
h1{color:var(--navy);font-size:20px;margin-bottom:4px}
.sub{color:var(--muted);font-size:13px;margin-bottom:20px}
.card{background:#fff;border:1px solid var(--border);border-radius:12px;padding:18px;margin-bottom:14px}
.card h2{font-size:15px;color:var(--navy);margin-bottom:8px}
label{display:block;font-size:12.5px;font-weight:600;color:var(--muted);margin:10px 0 4px}
input,select,textarea{width:100%;padding:9px 11px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;font-family:inherit}
textarea{resize:vertical}
.btn{background:var(--navy);color:#fff;border:none;border-radius:8px;padding:9px 16px;font-size:13.5px;font-weight:600;cursor:pointer;margin-right:6px}
.btn.green{background:var(--green)}.btn.danger{background:var(--danger)}
.btn.ghost{background:#fff;color:var(--navy);border:1px solid var(--border)}
.stat{font-size:13px;color:var(--muted);margin-top:8px}
.ok{color:var(--green);font-weight:600}.err{color:var(--danger);font-weight:600}
table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:10px}
th,td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--border);vertical-align:top}
th{background:#eef2f5;color:var(--navy)}
td.ans{max-width:320px}
.topic{border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-top:8px}
.topic b{color:var(--navy)}
.topic .kw{font-size:12px;color:var(--muted)}
.topic .bd{font-size:12.5px;white-space:pre-wrap;margin-top:4px}
.mode{font-size:10.5px;font-weight:700;text-transform:uppercase;padding:1px 7px;border-radius:9px;margin-left:6px}
.mode.guide{background:#e3efe8;color:var(--green)}.mode.fixed{background:#fdf3dc;color:#a06a00}.mode.off{background:#eee;color:#888}
#main{display:none}
</style>
</head>
<body>
<h1>Hilliard Assistant — Admin</h1>
<div class="sub">Secure configuration for the resident chat agent</div>

<div class="card" id="loginCard">
  <h2>Sign in</h2>
  <label>Admin password</label>
  <input type="password" id="pw" onkeydown="if(event.key==='Enter')login()">
  <div style="margin-top:10px"><button class="btn green" onclick="login()">Sign in</button> <span id="loginMsg" class="stat"></span></div>
</div>

<div id="main">
  <div class="card">
    <h2>Status</h2>
    <div class="stat" id="status">Loading…</div>
  </div>

  <div class="card">
    <h2>Claude API key</h2>
    <div class="stat">The key is stored only in this Worker's KV storage — it is never sent to visitors' browsers. Entering a new key replaces the old one. The key is never displayed back.</div>
    <label>New API key</label>
    <input type="password" id="newKey" placeholder="sk-ant-…">
    <div style="margin-top:10px">
      <button class="btn green" onclick="setKey()">Save key</button>
      <button class="btn ghost" onclick="testKey()">Test stored key</button>
      <span id="keyMsg" class="stat"></span>
    </div>
    <label>Model</label>
    <select id="model">
      <option value="claude-sonnet-5">Claude Sonnet 5 (recommended)</option>
      <option value="claude-haiku-4-5">Claude Haiku 4.5 (faster, cheaper)</option>
      <option value="claude-opus-5">Claude Opus 5 (most capable)</option>
    </select>
    <div style="margin-top:10px"><button class="btn" onclick="setModel()">Save model</button> <span id="modelMsg" class="stat"></span></div>
  </div>

  <div class="card">
    <h2>Topic customizations</h2>
    <div class="stat">These apply to every visitor. <b>Guide the AI</b> adds instructions to answers on matching questions; <b>Fixed answer</b> replies with your exact text instantly (no AI call).</div>
    <div id="topicList"></div>
    <label>Topic name</label><input id="tName">
    <label>Keywords (comma-separated, whole-word match)</label><input id="tKw">
    <label>Mode</label>
    <select id="tMode"><option value="guide">Guide the AI</option><option value="fixed">Fixed answer</option></select>
    <label>Instructions or answer text</label><textarea id="tBody" rows="3"></textarea>
    <div style="margin-top:10px">
      <button class="btn green" id="tSave" onclick="saveTopic()">Add topic</button>
      <button class="btn ghost" id="tCancel" style="display:none" onclick="cancelTopic()">Cancel</button>
      <span id="topicMsg" class="stat"></span>
    </div>
  </div>

  <div class="card">
    <h2>Planning &amp; Zoning application list</h2>
    <div class="stat">The assistant searches the P&amp;Z Application Master List (project names, application types, zoning, locations, case numbers, approval dates). <b>Easiest method:</b> open the spreadsheet, select all the rows including the header row (Ctrl/Cmd+A), copy, and paste into the box below — then Save. No publishing or Microsoft sign-in needed. Repeat whenever the sheet changes. Only include columns appropriate for public view.</div>
    <label>Paste the spreadsheet here (Excel copy/paste, or CSV text)</label>
    <textarea id="projectsData" rows="6" placeholder="OpenGov Record	CASE #	…	PROJECT NAME	LOCATION	APPLICATION	ZONING	P&amp;Z APPROVAL…"></textarea>
    <div style="margin-top:10px">
      <button class="btn green" onclick="setProjectsData()">Save pasted list</button>
      <button class="btn ghost" onclick="clearProjectsData()">Clear pasted list</button>
      <span id="projectsMsg" class="stat"></span>
    </div>
    <label style="margin-top:14px">Or: published CSV link (used only when nothing is pasted above)</label>
    <input id="projectsCsv" placeholder="https://hilliardohio.github.io/chat/projects.csv">
    <div style="margin-top:10px">
      <button class="btn" onclick="setProjectsCsv()">Save link</button>
      <button class="btn ghost" onclick="refreshProjects()">Refresh &amp; test</button>
      <button class="btn ghost" onclick="refreshCaches()">Reload all data files</button>
      <button class="btn ghost" onclick="crawlPrograms()">Refresh rec programs from WebTrac</button>
      <button class="btn ghost" onclick="crawlRecParks()">Refresh Rec &amp; Parks site pages</button>
      <button class="btn ghost" onclick="refreshRow()">Refresh ROW permit map data</button>
      <span id="cachesMsg" class="stat"></span>
    </div>
    <div class="stat" id="projectsStatus"></div>
  </div>

  <div class="card">
    <h2>Q&amp;A log (all visitors)</h2>
    <div style="margin-top:4px">
      <button class="btn" onclick="loadLog()">Refresh</button>
      <button class="btn green" onclick="downloadCSV()">Download spreadsheet (CSV)</button>
      <button class="btn danger" onclick="clearLog()">Clear log</button>
      <span id="logMsg" class="stat"></span>
    </div>
    <div style="max-height:420px;overflow:auto">
      <table><thead><tr><th style="width:135px">Time</th><th>Question</th><th class="ans">Answer</th><th style="width:110px">Topic</th><th style="width:90px">Source</th></tr></thead><tbody id="logBody"></tbody></table>
    </div>
  </div>

  <div class="card">
    <h2>Knowledge base</h2>
    <div class="stat">The facts the assistant answers from. Edit and save — takes effect immediately for all visitors. City news is NOT stored here — it is pulled live from hilliardohio.gov/news automatically (refreshed every 6 hours). Live permit history in zoning letters requires the OPENGOV_API_KEY secret on the Worker (Settings &rarr; Variables); without it, letters link to the portal search instead.</div>
    <textarea id="kb" rows="16" style="font-family:ui-monospace,Menlo,monospace;font-size:12px;margin-top:8px"></textarea>
    <div style="margin-top:10px">
      <button class="btn green" onclick="saveKB()">Save knowledge base</button>
      <button class="btn ghost" onclick="loadKB()">Reload</button>
      <button class="btn ghost" onclick="resetKB()">Reset to built-in original</button>
      <span id="kbMsg" class="stat"></span>
    </div>
  </div>
</div>

<script>
let PW = '', topics = [], logEntries = [], editIdx = -1;
async function api(action, extra){
  const r = await fetch('/admin/api', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({password: PW, action, ...(extra||{})})});
  const d = await r.json();
  if(r.status === 401) { alert('Session expired — wrong password.'); location.reload(); }
  return {ok: r.ok, ...d};
}
async function login(){
  PW = document.getElementById('pw').value;
  const d = await api('status');
  if(d.error){ document.getElementById('loginMsg').innerHTML = '<span class="err">' + d.error + '</span>'; return; }
  document.getElementById('loginCard').style.display = 'none';
  document.getElementById('main').style.display = 'block';
  renderStatus(d);
}
function renderStatus(d){
  topics = d.topics || [];
  document.getElementById('status').innerHTML =
    'API key: ' + (d.hasKey ? '<span class="ok">set ✓</span>' : '<span class="err">NOT SET — assistant is offline</span>') +
    ' &nbsp;·&nbsp; Model: ' + d.model +
    ' &nbsp;·&nbsp; Questions today: ' + d.todayCount +
    ' &nbsp;·&nbsp; Log entries: ' + d.logCount + (d.logMore ? '+' : '') +
    ' &nbsp;·&nbsp; Knowledge base: ' + Math.round(d.kbLength/1000) + 'k chars' + (d.kbEdited ? ' (edited)' : ' (original)');
  document.getElementById('model').value = d.model;
  const pc = document.getElementById('projectsCsv');
  if(pc && !pc.value) pc.value = d.projectsCsvUrl || '';
  const ps = document.getElementById('projectsStatus');
  if(ps) ps.innerHTML = 'Source: ' + (d.projectsPasted ? '<b>pasted list</b>' : (d.projectsCsvUrl || (d.projectsDefaultUrl + ' <i>(default)</i>'))) +
    (d.projectsCount != null ? ' &nbsp;·&nbsp; <span class="ok">' + d.projectsCount + ' applications loaded</span> (' + new Date(d.projectsCachedAt).toLocaleString() + ')' : ' &nbsp;·&nbsp; <span class="err">not loaded yet</span>');
  renderTopics();
}
async function setProjectsData(){
  const t = document.getElementById('projectsData').value;
  if(!t.trim()){ document.getElementById('projectsMsg').innerHTML = '<span class="err">Paste the spreadsheet rows first.</span>'; return; }
  document.getElementById('projectsMsg').textContent = 'Saving…';
  const d = await api('set_projects_data', {data: t});
  document.getElementById('projectsMsg').innerHTML = d.ok ? '<span class="ok">✓ Loaded ' + d.count + ' applications.</span>' : '<span class="err">' + d.error + '</span>';
  if(d.ok) document.getElementById('projectsData').value = '';
  refreshStatus();
}
async function clearProjectsData(){
  if(!confirm('Remove the pasted Planning & Zoning list?')) return;
  const d = await api('set_projects_data', {data: ''});
  document.getElementById('projectsMsg').innerHTML = d.ok ? '<span class="ok">Cleared.</span>' : '<span class="err">' + d.error + '</span>';
  refreshStatus();
}
async function setProjectsCsv(){
  const d = await api('set_projects_csv', {url: document.getElementById('projectsCsv').value.trim()});
  document.getElementById('projectsMsg').innerHTML = d.ok ? '<span class="ok">Saved. Click Refresh &amp; test to load it.</span>' : '<span class="err">' + d.error + '</span>';
  refreshStatus();
}
async function refreshProjects(){
  document.getElementById('projectsMsg').textContent = 'Loading…';
  const d = await api('refresh_projects');
  document.getElementById('projectsMsg').innerHTML = d.ok ? '<span class="ok">✓ Loaded ' + d.count + ' applications.</span>' : '<span class="err">' + d.error + '</span>';
  refreshStatus();
}
async function crawlPrograms(){
  document.getElementById('cachesMsg').textContent = 'Crawling WebTrac (about a minute)…';
  const d = await api('crawl_programs');
  document.getElementById('cachesMsg').innerHTML = d.ok ? '<span class="ok">✓ ' + d.programs + ' programs / ' + d.sections + ' sections crawled (' + Math.round(d.ms/1000) + 's).</span>' : '<span class="err">' + (d.error || 'failed') + '</span>';
}
async function refreshRow(){
  document.getElementById('cachesMsg').textContent = 'Pulling active Right of Way permits from OpenGov (about a minute)…';
  const d = await api('refresh_row_permits');
  document.getElementById('cachesMsg').innerHTML = d.ok ? '<span class="ok">✓ ' + d.count + ' active ROW permits (' + d.mapped + ' mapped' + (d.forms_api ? ', form fields on' : ', form fields not yet available from OpenGov') + ', ' + Math.round(d.ms/1000) + 's). Feed: /api/row-permits</span>' : '<span class="err">' + (d.error || 'failed') + '</span>';
}
async function crawlRecParks(){
  document.getElementById('cachesMsg').textContent = 'Crawling recandparks.hilliardohio.gov (one batch of 40 pages)…';
  const d = await api('crawl_recparks');
  document.getElementById('cachesMsg').innerHTML = d.ok ? '<span class="ok">✓ ' + d.fetched + ' pages fetched (' + d.stored + ' of ' + d.total_pages + ' stored' + (d.complete ? ', site complete' : ', click again for the rest') + ').</span>' : '<span class="err">' + d.error + '</span>';
}
async function refreshCaches(){
  document.getElementById('cachesMsg').textContent = 'Reloading…';
  const d = await api('refresh_caches');
  const pr = d.programs || {};
  document.getElementById('cachesMsg').innerHTML = d.ok ? '<span class="ok">✓ Reloaded. Programs: ' + (pr.count != null ? pr.count + ' (' + pr.generated + ')' : pr.error) + '</span>' : '<span class="err">' + (d.error || 'failed') + '</span>';
}
async function refreshStatus(){ const d = await api('status'); if(!d.error) renderStatus(d); }
async function setKey(){
  const k = document.getElementById('newKey').value.trim();
  if(!k) return;
  const d = await api('set_key', {key: k});
  document.getElementById('keyMsg').innerHTML = d.ok ? '<span class="ok">Saved.</span>' : '<span class="err">' + d.error + '</span>';
  document.getElementById('newKey').value = '';
  refreshStatus();
}
async function testKey(){
  document.getElementById('keyMsg').textContent = 'Testing…';
  const d = await api('test_key');
  document.getElementById('keyMsg').innerHTML = d.ok ? '<span class="ok">✓ Key works.</span>' : '<span class="err">' + d.error + '</span>';
}
async function setModel(){
  const d = await api('set_model', {model: document.getElementById('model').value});
  document.getElementById('modelMsg').innerHTML = d.ok ? '<span class="ok">Saved.</span>' : '<span class="err">' + d.error + '</span>';
}
function renderTopics(){
  const el = document.getElementById('topicList');
  el.innerHTML = '';
  topics.forEach((t, i) => {
    const div = document.createElement('div');
    div.className = 'topic';
    const mode = t.enabled === false ? '<span class="mode off">Disabled</span>' : (t.mode === 'fixed' ? '<span class="mode fixed">Fixed answer</span>' : '<span class="mode guide">Guides AI</span>');
    div.innerHTML = '<b></b>' + mode +
      ' <span style="float:right"><button class="btn ghost" style="padding:3px 9px;font-size:12px" onclick="toggleTopic(' + i + ')">' + (t.enabled === false ? 'Enable' : 'Disable') + '</button> <button class="btn ghost" style="padding:3px 9px;font-size:12px" onclick="editTopic(' + i + ')">Edit</button> <button class="btn danger" style="padding:3px 9px;font-size:12px" onclick="delTopic(' + i + ')">Delete</button></span>' +
      '<div class="kw"></div><div class="bd"></div>';
    div.querySelector('b').textContent = t.name;
    div.querySelector('.kw').textContent = 'Keywords: ' + t.keywords;
    div.querySelector('.bd').textContent = t.body;
    el.appendChild(div);
  });
}
async function pushTopics(msg){
  const d = await api('set_topics', {topics});
  document.getElementById('topicMsg').innerHTML = d.ok ? '<span class="ok">' + (msg || 'Saved.') + '</span>' : '<span class="err">' + d.error + '</span>';
  renderTopics();
}
function saveTopic(){
  const t = {
    id: editIdx >= 0 ? topics[editIdx].id : 't' + Date.now(),
    name: document.getElementById('tName').value.trim(),
    keywords: document.getElementById('tKw').value.trim(),
    mode: document.getElementById('tMode').value,
    body: document.getElementById('tBody').value.trim(),
    enabled: editIdx >= 0 ? topics[editIdx].enabled !== false : true
  };
  if(!t.name || !t.keywords || !t.body){ alert('Fill in name, keywords, and text.'); return; }
  if(editIdx >= 0) topics[editIdx] = t; else topics.push(t);
  cancelTopic(); pushTopics();
}
function editTopic(i){
  editIdx = i;
  document.getElementById('tName').value = topics[i].name;
  document.getElementById('tKw').value = topics[i].keywords;
  document.getElementById('tMode').value = topics[i].mode;
  document.getElementById('tBody').value = topics[i].body;
  document.getElementById('tSave').textContent = 'Save changes';
  document.getElementById('tCancel').style.display = '';
}
function cancelTopic(){
  editIdx = -1;
  ['tName','tKw','tBody'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('tMode').value = 'guide';
  document.getElementById('tSave').textContent = 'Add topic';
  document.getElementById('tCancel').style.display = 'none';
}
function toggleTopic(i){ topics[i].enabled = topics[i].enabled === false; pushTopics(); }
function delTopic(i){ if(confirm('Delete "' + topics[i].name + '"?')){ topics.splice(i, 1); pushTopics('Deleted.'); } }
async function loadLog(){
  document.getElementById('logMsg').textContent = 'Loading…';
  const d = await api('get_log');
  if(d.error){ document.getElementById('logMsg').innerHTML = '<span class="err">' + d.error + '</span>'; return; }
  logEntries = d.entries;
  document.getElementById('logMsg').textContent = logEntries.length + ' entries' + (d.complete ? '' : ' (showing most recent 1000)');
  const body = document.getElementById('logBody');
  body.innerHTML = '';
  logEntries.forEach(e => {
    const tr = document.createElement('tr');
    [new Date(e.ts).toLocaleString(), e.question, e.answer.length > 240 ? e.answer.slice(0,240) + '…' : e.answer, e.topic, e.source].forEach((c, i) => {
      const td = document.createElement('td'); if(i === 2) td.className = 'ans'; td.textContent = c; tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}
function csvCell(v){ return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
function downloadCSV(){
  if(!logEntries.length){ alert('Load the log first (Refresh).'); return; }
  const rows = [['Timestamp','Question','Answer','Topic','Source']];
  logEntries.forEach(e => rows.push([new Date(e.ts).toLocaleString(), e.question, e.answer, e.topic, e.source]));
  const csv = '\\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\\r\\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  a.download = 'hilliard-chat-log-' + new Date().toISOString().slice(0,10) + '.csv';
  a.click(); URL.revokeObjectURL(a.href);
}
async function clearLog(){
  if(!confirm('Delete all logged questions? Download the CSV first if you want to keep them.')) return;
  const d = await api('clear_log');
  document.getElementById('logMsg').textContent = d.ok ? 'Cleared ' + d.deleted + ' entries.' : d.error;
  loadLog();
}
async function loadKB(){
  const d = await api('get_kb');
  if(!d.error){ document.getElementById('kb').value = d.kb; document.getElementById('kbMsg').textContent = ''; }
}
async function saveKB(){
  const d = await api('set_kb', {kb: document.getElementById('kb').value});
  document.getElementById('kbMsg').innerHTML = d.ok ? '<span class="ok">Saved — live for all visitors.</span>' : '<span class="err">' + d.error + '</span>';
  refreshStatus();
}
async function resetKB(){
  if(!confirm('Replace edits with the built-in original knowledge base?')) return;
  await api('reset_kb'); loadKB(); refreshStatus();
}
// auto-load KB when main is shown
new MutationObserver(() => { if(document.getElementById('main').style.display === 'block'){ loadKB(); loadLog(); } }).observe(document.getElementById('main'), {attributes: true});
</script>
</body>
</html>`;
