# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.0.2] - 2026-12-08

### Security

- **OpenSSF Scorecard & Best Practices hardening:** Added OpenSSF Scorecard workflow, Dependabot configuration, SLSA build provenance (`actions/attest-build-provenance`), Sigstore bundle staging, and SHA-pinned GitHub Actions across CI, Pages, and Release workflows.
- **Supply-chain & dependency fixes:** Upgraded `vitest` and `@vitest/coverage-v8` to `^4.1.12` to clear `tinypool` critical advisories, cleared `HIGH` npm advisories in `site/` (`devalue`, `brace-expansion`, `cross-spawn`, `source-map-js`, `vite`), and added `fast-check` property-based fuzzing (`test/fuzz/invariants.fuzz.test.ts`).
- **Release & CI hardening:** Updated `release.yml` for Node 26 OIDC Trusted Publishing with draft immutable release staging, safe `workflow_dispatch` tag env handling, and Atlas 1.28.0 pin.

## [2.0.1] - 2026-11-19

### Fixed

- **Ctrl+C during the opening narration is handled (`src/bin.ts`).** `runLoad`, `runPlay` and `runNew` dispose their early SIGINT guard right before `runGameLoop`, whose own handler was registered only after the opening narration, an LLM call that can take seconds. A Ctrl+C in that window met no handler and Node killed the process: exit by signal, no farewell. The handler now registers first thing in `runGameLoop`, and stops any live spinner before it prints.
- **CLI tests wait for the real prompt.** `CliHandle.waitForPrompt` resolves only when stdout ends with the prompt itself, which ends two intermittent CI failures in the bin-CLI tests. A new test sends Ctrl+C during the opening narration; it fails on 2.0.0's `bin.ts` and passes here.

### Changed

- **Site moved to Astro 7**, with dependency updates for the site's audit (devalue, brace-expansion). No change to the game.

## [2.0.0] - 2026-09-02

The living-world release: the world runs on the engine's own tick, the
street reacts to what you do, and every save you ever wrote still loads.
Eleven feature waves and three tuning waves on engine 3.11, each landed
through the swarm's family-diverse jury and a deterministic floor; four
AI family playtests (five model families playing forty turns each)
replaced the human Phase-9 gate and shaped the last two waves.

### Added
- **The world ticks on its own** (slices A1–A2): generated worlds get the
  full module family at parity with the starter packs (districts,
  encounter spawns, quests with real offer triggers, faction agency); the
  engine's `runWorldTick` replaces the app's hand-rolled tickers, and every
  session store (pressures, opportunities, rumors, leverage) is a view of
  world truth rather than a copy of it.
- **Save schema v3** (slice A3): the rumor engine is an instance that rides
  the save, every 1.x save migrates with full-fidelity proofs, and a
  generated world resumes exactly where it stopped (slice A4).
- **The world reaches the player** (slice A5): pressures, opportunities,
  district moods, faction moves, and rumors surface in narration, dialogue,
  the status line, and the session recap; NPCs hear rumors as hearers with
  a stance (believe or doubt) instead of one shared board; leverage income
  and the `/leverage` help rewrite.
- **The reactive street** (slice B1): condition rungs (`unhurt · hurt ·
  bloodied · reeling · down`) on every surface; a deterministic combat
  channel above the narration (your outcome, kills, landed hits, next
  round's telegraph); enemies act — an aware hostile telegraphs, then
  lands; unknown slash commands answered at the parser layer without
  spending a turn; a state-derived command strip; hints capped at two
  firings with a cooldown; **asks** — petitioners who need help and cons
  who look exactly like them, with planted cues and a delayed reveal at a
  named cost; **recognition** — helping a genuine ask earns a same-round
  acknowledgment, faction standing, a rumor about the deed, gratitude that
  repays later, and an honorific.
- **A reeling warning**: the round your condition drops into `reeling`, the
  combat channel says so and names the exits (`You are reeling — flee
  (Chapel Nave · Vestry Passage) before you fall.`) — the fifth family
  playtest showed seats fighting to the death at 4 HP with `flee` on screen.
- **A debug-only start lever** (`CLAUDE_RPG_DEBUG_SEED_PRESSURE`) that seeds a
  faction's standing and alert so a pressure exists from the first rounds,
  for playtests.
- **Follow-ups from the playtests**: a sentence typed at the NPC who just
  spoke is speech, not a clarification; `/go`, `/move`, `/zone <exit>` and
  `/rumors` in play mode; a bare NPC name talks, a bare exit moves; one
  quoted market price in the location block; a line the round a pressure
  moves; ask offers, reveals, and ignored asks announced when they happen.
- **A tuning surface** (slice A6): one resolved `tuning` object with every
  living-world lever at a measured default, `/tuning` to read it, per-round
  metrics, and a deterministic 30-round matrix over all thirteen worlds
  that writes a tuning sheet. Three levers moved on measurement: rumors are
  believed only below suspicion 0 (T1), rumors spread to adjacent districts
  (T2), enemy damage scales to 0.5 (T3 — at 1.0 the walker was downed on
  twelve of thirteen worlds by round twelve).

### Changed
- Engine family `^3.11.0`: retreat is not victory (`combat.encounter.cleared`
  carries `outcome`), companions carry their origin faction, the bounty
  on-ramp is engine-tuned.
- Save paths print home-relative (`~/.claude-rpg/saves/…`).
- The test floor: 1,870 → 2,495 tests across 121 files.

### Fixed
- Enemies never acted in play (the hostile turn did not exist).
- Unknown slash commands fell through to the narrator as prose.
- `help <petitioner>` missed a petitioner named with an article.
- A readline listener leaked per prompt (Node's MaxListeners warning on long sessions).

## [1.7.0] - 2026-08-31

The engine-alignment release: @ai-rpg-engine 2.9 → 3.9 in one
behavior-preserving migration slice, a full four-stage health pass on the
migrated tree, and a Director-ruled feature pass — 13 waves, 149 findings
filed, 136 fixed, and the test suite grown from 1,542 to 1,870.

### Added
- **Two new worlds**: Salt Road Ledger (`--world merchant`) and Hue and
  Cry (`--world bounty-hunter`) — the roster grows to twelve, grouped by
  difficulty in the chooser.
- **Living dialogue hints**: NPC dialogue is fed live party presence, open
  opportunities, world pressures, and zone texture; scene narration
  carries the engine's strategic situation read when the world turns
  hostile. All threaded from live game state.
- **`quit` auto-saves** before exiting, matching the Ctrl+C path, with an
  honest death-screen line to match. Post-death quits preserve the downed
  presentation state so a reload resumes where you fell.
- Real-process retry coverage for the world-gen and dialogue latency
  paths; a composed Phase-9 proof that boots every registered pack and
  plays a full turn.

### Changed
- **Engine 3.9.0** across all 23 `@ai-rpg-engine` packages. Saves written
  before the upgrade load with every new module namespace defaulted via
  the engine's own backfill — never dropped, never reset.
- Companions are real to the engine: recruit/dismiss perform the full
  three-part contract (party state in the world module, namespaced role
  tags, shared faction) — fighters intercept, and party members are never
  targeted as enemies.
- The interpreter's verb surface is a curated allowlist with a loud drift
  gate: new engine verbs become conscious decisions, never silent
  pass-throughs.
- Save loading validates structure the way the engine's own loader does,
  backfills missing module namespaces, and refuses non-finite RNG state.
- Transient API errors (5xx including 529, 409, 408) retry instead of
  failing narration; the death screen, error presentations, and empty
  states across the CLI carry what-happened / what-survived / next-step
  copy.

### Fixed
- The false "quit will save" death-screen promise (it now actually does).
- Loading a corrupt or empty save no longer silently resets the world.
- A stdout flush race that could eat the empty-save-dir guidance line.
- Dozens of hardening, humanization, and terminal-polish findings from
  the four-stage health pass — per-entry save-loader guards, stdin-EOF
  hang prevention, per-hook error isolation, NO_COLOR/ASCII parity, and
  width-safe rendering at 40–120 columns.

## [1.6.2] - 2026-08-27

### Changed
- README header: the Ten Gates banner replaces the logo across all eight
  language editions.

## [1.6.1] - 2026-08-26

### Changed
- **Package renamed to `@mcptoolshop/claude-rpg`.** The unscoped npm name
  `claude-rpg` belongs to an unrelated third-party project and was never
  this repo — earlier READMEs pointed install commands at it in error. The
  CLI command is unchanged (`claude-rpg`) once installed; one-shot usage is
  `npx @mcptoolshop/claude-rpg play`. First npm publish of this project
  lands at this version, with provenance via trusted publishing.
- README, handbook, and release notes corrected to the scoped name.

## [1.6.0] - 2026-08-26

A dogfood-swarm release: four health passes (correctness, proactive hardening,
behavioral humanization, terminal-visual polish) followed by a Director-ruled
feature pass — 18 waves, 263 findings filed, 252 fixed, and the test suite
grown from 625 to 1,542.

### Added
- **Three new starter worlds reachable**: Iron Colosseum (gladiator), Jade
  Veil (ronin), and Crimson Court (vampire) are now registered and selectable
  — ten worlds total. The engine dependency family moved from 2.1.x to 2.9.x
  to unblock them.
- **`--world <name>` flag**: `claude-rpg play --world gladiator` skips the
  menu straight into a named world (ten aliases, listed in `--help`); an
  unknown name exits with a structured error before anything interactive.
- **Grouped world menu**: the ten-world chooser is grouped by difficulty
  (beginner-friendly / standard / advanced) with continuous numbering.
- **Death is a setback**: player defeat now fades to a distinct death screen,
  gates ordinary actions while you are down, and resumes on `continue` —
  campaigns end deliberately through `/conclude`, never by an accidental
  combat loss. The death presentation fires exactly once per fall.
- **Streaming narration**: narration renders as it generates.
- **`/cost` command**: session token usage and estimated spend on demand,
  without burning a billed call.
- **Retry-visible spinner**: during API retries the thinking spinner reports
  the attempt count and cause ("still thinking (retry 1/2 — rate limit
  reached)") instead of spinning silently for up to a minute and a half.
- **Outage-aware fallback prose**: consecutive narration failures switch to
  an honest "this is still happening" message instead of repeating the same
  first-hiccup line verbatim.
- **Display names everywhere**: status bar, recaps, save listings, and
  session summaries resolve archetype/discipline/pack/faction ids to their
  real display names ("Penitent Knight", never "penitent-knight").
- **Humanized presentation cues**: sound and ambient cue lines render as
  natural language ("a warning tone sounds", "ambient: white noise") with a
  vocabulary-drift tripwire so new cue ids can never print raw.
- **`--debug` interpretation trace**: successful interpretations log the
  interpreter's reasoning through the debug channel.

### Fixed
- **Ambient NPC dialogue is now actually wired.** v1.5.0 advertised it, but
  the generator had zero production call sites — no player ever saw a line.
  It now fires on zone entry and quiet turns during exploration, with
  pack-flavored line pools for the worlds that need them, at zero API cost.
- **NPC conversation memory is now actually wired — and persisted.** v1.5.0
  advertised it, but no caller ever passed conversation history into
  dialogue generation. NPCs now remember recent exchanges within a session
  AND across save/load, behind a shape-guarded loader.
- **The death hook no longer re-fires every turn** the player's HP stays at
  zero — death presentation is edge-triggered per fall.
- **Narration receives the current turn's presentation state** (it lagged
  one turn behind, so death-turn prose could describe the previous state).
- 252 findings fixed across the run in total: save/load integrity (turn
  history, campaign status, and RNG stream all restore on resume), the
  immersion pipeline activated end-to-end, fatal-error turn bookkeeping,
  autosave path guards, loader shape guards, and four stages of behavioral
  and visual polish.

### Changed
- Engine family upgraded 2.1.0 → 2.9.x (five API shifts absorbed).
- Test suite: 625 → 1,542 tests across 95 files, with ratcheted per-path
  coverage floors enforced in CI.
- Campaign conclusion, finale rules, HP severity colors, dividers, and the
  first-run welcome all follow a unified width-adaptive, NO_COLOR-safe
  terminal visual language.

## [1.5.1] - 2026-03-31

### Changed
- Updated logo

## [1.5.0] - 2026-03-31

### Added
- **API retry with exponential backoff**: transient Claude API failures retry automatically with jitter
- **Periodic autosave**: game state saves automatically at configurable intervals — no more lost progress
- **Fast-path inventory verbs**: common inventory commands (use, equip, drop, examine) resolve instantly without LLM round-trip
- **Terminal colors**: ANSI color support for richer CLI output (damage in red, healing in green, NPC names highlighted)
- **Animated spinner**: visual feedback during LLM calls so players know the narrator is thinking
- **Token/cost tracking**: per-turn and cumulative token usage and estimated cost displayed on demand
- **MaxHP status bar**: visual health bar in the HUD showing current vs maximum HP
- **Turn history compaction**: older turns are summarized to keep context windows efficient
- **Opportunity disambiguation**: when multiple opportunities match, the player is prompted to choose
- **Conditional dialogue prompts**: NPC dialogue adapts based on quest state, reputation, and prior conversations
- **NPC conversation memory**: NPCs remember what you told them and reference past exchanges
- **NPC voice archetypes**: distinct speech patterns per NPC type (scholarly, gruff, merchant, noble, etc.)
- **Tab completion**: readline tab completion for commands, NPC names, item names, and locations
- **Turn separators**: visual dividers between turns for readability
- **Structured announcements**: system messages (level up, quest complete, faction change) rendered as distinct UI blocks
- **Quest wiring**: quest objectives tracked and surfaced in narration context
- **Ambient NPC dialogue**: background NPCs chatter contextually based on district mood and events
- **Save listing enrichment**: save browser shows world name, playtime, and last location

### Changed
- Test suite expanded from 209 to 625 tests across 53 files
- Removed unused dependency

### Fixed
- 67 bug/security/quality findings from dogfood swarm Stage A
- 22 proactive findings hardened: error containment, graceful degradation, observability improvements

## [1.4.1] - 2026-03-25

### Added

- `--version` / `-v` flag for CLI

## [1.4.0] - 2026-03-19

### Added
- **Streaming narration**: optional `onChunk` / `onNarrationChunk` callbacks for incremental CLI rendering; engine resolves first, streaming is presentation only
- **Stream presenter**: `createStreamPresenter()` for terminal streaming with interruption display
- **Save migration pipeline**: versioned schema with ordered migration steps (`migrateSave`, `detectSchemaVersion`), historical fixtures, chronicle continuity through upgrades
- **Central error presenter**: `--debug` flag, structured CLI error rendering with distinct messages for future-version saves, missing-version saves, and generic corruption
- **Typed runtime contracts**: `ExecuteTurnOpts` and `NarrateSceneOpts` replace 21-param and 16-param positional signatures — field miswires are now compile-time errors
- **Claude adapter**: `createAdaptedClient()` with typed `NarrationError` (rate-limit, timeout, overloaded, auth, unknown) and streaming support
- **Coverage floors**: CI enforces per-module coverage on runtime-critical paths (session, narrator, turn-loop)
- Turn-loop integration harness with fake Claude client for deterministic testing
- Save validation guards and round-trip persistence tests
- Chronicle append-order, integrity, and persistence stability tests
- Archive/export and finale continuity proofs
- Canonical delta computation and no-drift recap tests

### Changed
- `executeTurn()` and `narrateScene()` now accept a single typed options object instead of positional parameters
- `game.ts` reduced to thin runtime coordinator; narration pipeline, presentation, and game-state helpers extracted to dedicated modules
- `loadSession()` returns `LoadResult` with migration metadata (`migrated`, `sourceVersion`, `stepsApplied`)
- `SaveValidationError` distinguishes future versions and missing version metadata

### Fixed
- Streaming callback miswire through `executeTurn` → `narrateScene` (positional arg drift; eliminated by typed opts)

## [1.3.0] - 2026-03-08

### Added
- Campaign archive browser: `/archive` command and `claude-rpg archive` CLI to browse completed campaigns
- Chronicle export: `/export md`, `/export json`, `/export finale` for campaign data export
- Pack-aware finale voices: genre-specific narration styles for epilogues (chronicle, noir, case-file, ship's log, journal, tall-tale, mission report)
- Compact "world after" summary block in campaign conclusions
- Fast campaign mode: `--fast` flag accelerates arc/endgame detection for shorter sessions
- First-turn onboarding: pack-specific orientation with suggested actions on new games
- `/help arcs` and `/help conclude` help topics
- Escalating endgame approach signals with trigger count
- "Approaching conclusion" banner in play mode when endgame triggers are active
- Endgame indicator in `/status` output
- Handbook pages: Full Campaign Loop, Archive & Export
- Campaign archives feature card on landing page

### Changed
- Finale conclusion screen now shows CAMPAIGN CONCLUSION header, world-after block, and `/export` hint
- Updated product sentence across README and landing page
- Landing page previews updated (Archive replaces Load)

## [1.2.0] - 2026-03-08

### Added
- Campaign arc detection: 10 arc kinds (rising-power, hunted, kingmaker, resistance, merchant-prince, shadow-broker, last-stand, community-builder, descent, reckoning) derived from accumulated state
- Endgame trigger detection: 8 resolution classes (victory, tragic-stabilization, exile, overthrow, martyrdom, quiet-retirement, puppet-master, collapse) fire when threshold conditions are met
- Deterministic finale rendering with structured epilogues (NPC fates, faction outcomes, district fates, legacy entries)
- LLM-narrated epilogue via `/conclude` command
- Arc context and endgame atmosphere woven into scene narration
- `/arcs` command to view current campaign trajectory
- `/conclude` command to trigger finale rendering and epilogue
- Arc indicator in `/status` display
- Campaign arc section in session recap
- Contextual suggestion for `/conclude` when endgame triggers fire
- Full save/load persistence for arc snapshots, endgame triggers, finale outlines, and campaign status
- Director mode commands: `/arcs`, `/endgame`, `/finale`
- Shipcheck audit compliance (SECURITY.md, threat model, CHANGELOG)
- Landing page via @mcptoolshop/site-theme
- README translations (8 languages)

## [1.1.0] - 2026-02-28

### Added
- Emergent opportunities: contracts, bounties, favors, supply runs, investigations, escorts, recovery missions, faction jobs spawn from world conditions
- Opportunity lifecycle: available → accepted → completed/failed/abandoned/betrayed
- `/jobs` and `/contracts` commands to view available opportunities
- Opportunity context woven into narration and NPC dialogue
- Crafting, salvage, and item transformation system with materials, recipes, repair, and modification
- District economy simulation: supply categories, scarcity, black markets, contextual value
- Economy context in narration showing market conditions through sensory detail
- Companion reactions to district conditions and combat outcomes

## [1.0.0] - 2026-02-15

### Added
- 7 starter worlds: fantasy, cyberpunk, detective, pirate, zombie, weird west, sci-fi colony
- Freeform text input interpreted by Claude into engine actions
- Deterministic simulation via AI RPG Engine with 29 modules
- Perception-filtered narration (Claude sees only what the character perceived)
- NPC dialogue grounded in beliefs, memories, faction loyalty, and rumors
- Multi-modal immersion runtime: voice synthesis, sound effects, ambient audio
- Director mode for inspecting hidden simulation truth
- Character creation with archetypes, disciplines, and starter gear
- Save/load with full state persistence
- NPC agency with loyalty breakpoints and consequence chains
- Companion system with morale, departure risk, and party abilities
- Player leverage: influence, favors, intel for social/rumor/diplomacy/sabotage actions
- Equipment provenance: items carry history, relics earn epithets
- Strategic map analysis and move advisor
- World pressure system with resolution and fallout
- Rumor ecology with propagation, mutation, and faction-specific knowledge
- District life: commerce, morale, safety metrics with mood derivation
