// Deterministic property-based fuzz tests covering core RPG security,
// validation, parser, migration, state-machine, and accounting invariants.

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { resolve, sep } from 'node:path';
import type { ResolvedEvent } from '@ai-rpg-engine/core';
import type { PlayerRumor } from '@ai-rpg-engine/modules';

import { isPathInside } from '../../src/cli/path-guard.js';
import { validateEngineState } from '../../src/cli/engine-state-validator.js';
import { slashCompleter, SLASH_COMMANDS } from '../../src/cli/slash-completer.js';
import { parseWorldFlag } from '../../src/cli/world-flag.js';
import { WORLD_FLAG_MAP } from '../../src/character/packs.js';
import {
  computeUnknownCommandInfo,
  PLAY_COMMAND_NAMES,
  DIRECTOR_COMMAND_NAMES,
} from '../../src/game/unknown-command.js';
import {
  CURRENT_SCHEMA_VERSION,
  detectSchemaVersion,
  validateVersion,
  migrateSave,
  isValidPlayerRumor,
  isValidWorldPressure,
} from '../../src/session/migrate.js';
import {
  SaveValidationError,
  validateSaveShape,
  loadRumorsFromSession,
  loadPressuresFromSession,
  loadResolvedPressuresFromSession,
  loadNpcAgencyFromSession,
  loadObligationsFromSession,
  type SavedSession,
} from '../../src/session/session.js';
import { capPlayerRumors, MAX_PLAYER_RUMORS } from '../../src/game/game-state.js';
import {
  PresentationStateMachine,
  type PresentationState,
} from '../../src/runtime/presentation-state.js';
import { SessionTokenTracker, type CallType } from '../../src/game/token-tracker.js';
import {
  DEFAULT_LIVING_WORLD_TUNING,
  resolveTuning,
  type LivingWorldTuning,
} from '../../src/game/tuning.js';

const safeSegment = fc.stringMatching(/^[a-zA-Z0-9_]{1,16}$/);

const VALID_PRESENTATION_STATES = new Set<PresentationState>([
  'exploration',
  'dialogue',
  'combat',
  'aftermath',
  'menu',
  'director',
  'tension',
  'dream',
]);

function makeMinimalSession(overrides: Partial<SavedSession> = {}): SavedSession {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    version: '1.4.0',
    engineState: '{}',
    turnHistory: { turns: [] },
    tone: 'dark',
    savedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('property-based fuzz invariants', () => {
  describe('path-guard (isPathInside)', () => {
    const rootDir = resolve(sep, 'claude-rpg-fuzz-root');

    it('accepts nested paths within the target directory and is reflexive', () => {
      fc.assert(
        fc.property(
          safeSegment,
          fc.array(safeSegment, { minLength: 0, maxLength: 5 }),
          (base, subSegments) => {
            const dir = resolve(rootDir, base);
            const candidate = resolve(dir, ...subSegments);
            expect(isPathInside(dir, dir)).toBe(true);
            expect(isPathInside(candidate, dir)).toBe(true);
          },
        ),
        { seed: 2026120701, numRuns: 150 },
      );
    });

    it('rejects sibling prefix-collision paths and parent traversals', () => {
      fc.assert(
        fc.property(
          safeSegment,
          safeSegment,
          fc.integer({ min: 1, max: 4 }),
          (base, suffix, upLevels) => {
            const dir = resolve(rootDir, base);
            const siblingCollision = resolve(rootDir, `${base}-${suffix}`);
            expect(isPathInside(siblingCollision, dir)).toBe(false);

            const traversal = resolve(
              dir,
              ...Array.from({ length: upLevels }, () => '..'),
              `${base}_escaped_${suffix}`,
            );
            expect(isPathInside(traversal, dir)).toBe(false);
          },
        ),
        { seed: 2026120702, numRuns: 150 },
      );
    });
  });

  describe('engine-state-validator (validateEngineState)', () => {
    it('never throws on arbitrary strings and rejects malformed JSON or missing world.state.meta', () => {
      fc.assert(
        fc.property(fc.string({ maxLength: 200 }), (raw) => {
          const result = validateEngineState(raw);
          expect(typeof result.valid).toBe('boolean');
          if (!result.valid) {
            expect(result.error.length).toBeGreaterThan(0);
          } else {
            expect(result.state).toBeTypeOf('object');
            expect(result.state).not.toBeNull();
            expect(Array.isArray(result.state)).toBe(false);
            expect(result.state.meta).toBeTypeOf('object');
            expect(result.state.meta).not.toBeNull();
            expect(Array.isArray(result.state.meta)).toBe(false);
          }
        }),
        { seed: 2026120703, numRuns: 200 },
      );
    });

    it('rejects null, array, or primitive world/state/meta payloads', () => {
      const invalidField = fc.oneof(
        fc.constant(null),
        fc.boolean(),
        fc.integer(),
        fc.string(),
        fc.array(fc.jsonValue(), { maxLength: 4 }),
      );

      fc.assert(
        fc.property(invalidField, (bad) => {
          expect(validateEngineState(JSON.stringify({ world: bad })).valid).toBe(false);
          expect(validateEngineState(JSON.stringify({ world: { state: bad } })).valid).toBe(false);
          expect(
            validateEngineState(JSON.stringify({ world: { state: { meta: bad } } })).valid,
          ).toBe(false);
        }),
        { seed: 2026120704, numRuns: 120 },
      );
    });

    it('accepts well-formed world.state objects containing a plain object meta', () => {
      const plainMeta = fc.dictionary(safeSegment, fc.oneof(fc.string(), fc.integer(), fc.boolean()));
      fc.assert(
        fc.property(plainMeta, (meta) => {
          const payload = JSON.stringify({ world: { state: { meta, tick: 1 } } });
          const result = validateEngineState(payload);
          expect(result.valid).toBe(true);
          if (result.valid) {
            expect(result.state.meta).toEqual(meta);
          }
        }),
        { seed: 2026120705, numRuns: 100 },
      );
    });
  });

  describe('save migration and session loader resilience', () => {
    it('rejects unsupported schema versions below 1 or above CURRENT_SCHEMA_VERSION', () => {
      const badVersion = fc.oneof(
        fc.integer({ max: 0 }),
        fc.integer({ min: CURRENT_SCHEMA_VERSION + 1, max: 10000 }),
      );
      fc.assert(
        fc.property(badVersion, (version) => {
          expect(() => validateVersion(version)).toThrow(SaveValidationError);
        }),
        { seed: 2026120706, numRuns: 120 },
      );
    });

    it('migrates v1 saves to current schema idempotently and normalizes legacy rumors/pressures', () => {
      const semverArb = fc
        .tuple(fc.nat(9), fc.nat(20), fc.nat(20))
        .map(([maj, min, patch]) => `${maj}.${min}.${patch}`);

      const legacyEntry = fc.oneof(
        fc.record({
          id: safeSegment,
          text: fc.string({ maxLength: 60 }),
          source: fc.string({ maxLength: 30 }),
          tick: fc.nat(1000),
          severity: fc.integer({ min: -10, max: 20 }),
        }),
        fc.record({ noId: fc.string({ maxLength: 20 }) }),
        fc.constant(null),
        fc.integer(),
      );

      fc.assert(
        fc.property(
          semverArb,
          fc.array(legacyEntry, { maxLength: 8 }),
          fc.array(legacyEntry, { maxLength: 8 }),
          (version, rawRumors, rawPressures) => {
            const rawSave: Record<string, unknown> = {
              version,
              engineState: '{}',
              turnHistory: { turns: [] },
              tone: 'noir',
              savedAt: '2026-01-01T00:00:00.000Z',
              playerRumors: JSON.stringify(rawRumors),
              activePressures: JSON.stringify(rawPressures),
            };

            expect(detectSchemaVersion(rawSave)).toBe(1);
            const migrated = migrateSave(rawSave);
            expect(migrated.sourceVersion).toBe(1);
            expect(migrated.targetVersion).toBe(CURRENT_SCHEMA_VERSION);
            expect(migrated.stepsApplied).toBe(CURRENT_SCHEMA_VERSION - 1);
            expect(migrated.data.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
            expect(migrated.data.createdWithVersion).toBe(version);

            const validated = validateSaveShape(migrated.data);
            const rumors = loadRumorsFromSession(validated);
            const pressures = loadPressuresFromSession(validated);
            for (const r of rumors) {
              expect(isValidPlayerRumor(r as unknown as Record<string, unknown>)).toBe(true);
            }
            for (const p of pressures) {
              expect(isValidWorldPressure(p as unknown as Record<string, unknown>)).toBe(true);
              expect(p.urgency).toBeGreaterThanOrEqual(0);
              expect(p.urgency).toBeLessThanOrEqual(1);
            }

            // Idempotence: migrating an already-current save applies 0 steps
            const second = migrateSave(migrated.data);
            expect(second.stepsApplied).toBe(0);
            expect(second.sourceVersion).toBe(CURRENT_SCHEMA_VERSION);
            expect(second.data).toEqual(migrated.data);
          },
        ),
        { seed: 2026120707, numRuns: 100 },
      );
    });

    it('session field loaders never throw on arbitrary untrusted JSON strings', () => {
      const untrustedField = fc.oneof(
        fc.string({ maxLength: 120 }),
        fc.jsonValue().map((v) => JSON.stringify(v)),
      );

      fc.assert(
        fc.property(untrustedField, (payload) => {
          const session = makeMinimalSession({
            playerRumors: payload,
            activePressures: payload,
            resolvedPressures: payload,
            npcAgencySnapshot: payload,
            npcObligations: payload,
          });

          const rumors = loadRumorsFromSession(session);
          expect(Array.isArray(rumors)).toBe(true);
          expect(rumors.length).toBeLessThanOrEqual(MAX_PLAYER_RUMORS);

          const pressures = loadPressuresFromSession(session);
          expect(Array.isArray(pressures)).toBe(true);

          const resolved = loadResolvedPressuresFromSession(session);
          expect(Array.isArray(resolved)).toBe(true);

          const agency = loadNpcAgencyFromSession(session);
          expect(Array.isArray(agency.profiles)).toBe(true);
          expect(Array.isArray(agency.actions)).toBe(true);

          const obligations = loadObligationsFromSession(session);
          expect(obligations).toBeInstanceOf(Map);
        }),
        { seed: 2026120708, numRuns: 150 },
      );
    });

    it('capPlayerRumors enforces MAX_PLAYER_RUMORS without mutating input and evicts inert rumors first', () => {
      const rumorArb = fc.record({
        id: safeSegment,
        claim: fc.constant('claim'),
        subjectDescriptor: fc.constant('subject'),
        sourceEvent: fc.constant('event'),
        confidence: fc.double({ min: 0, max: 1, noNaN: true }),
        distortion: fc.constant(0),
        mutationCount: fc.constant(0),
        valence: fc.constant('mysterious' as const),
        spreadTo: fc.constant([] as string[]),
        originTick: fc.nat(500),
      });

      fc.assert(
        fc.property(
          fc.array(rumorArb, { minLength: 0, maxLength: MAX_PLAYER_RUMORS + 40 }),
          (rumors) => {
            const snapshotLen = rumors.length;
            const capped = capPlayerRumors(rumors as PlayerRumor[]);
            expect(rumors.length).toBe(snapshotLen);
            expect(capped.length).toBe(Math.min(snapshotLen, MAX_PLAYER_RUMORS));

            const activeInputCount = rumors.filter((r) => r.confidence > 0.3).length;
            const activeCappedCount = capped.filter((r) => r.confidence > 0.3).length;
            if (activeInputCount <= MAX_PLAYER_RUMORS) {
              expect(activeCappedCount).toBe(activeInputCount);
            }
          },
        ),
        { seed: 2026120709, numRuns: 40 },
      );
    });
  });

  describe('command parsers (slashCompleter, computeUnknownCommandInfo, parseWorldFlag)', () => {
    it('slashCompleter preserves input line and returns only canonical slash commands', () => {
      fc.assert(
        fc.property(fc.string({ maxLength: 60 }), (line) => {
          const [hits, returnedLine] = slashCompleter(line);
          expect(returnedLine).toBe(line);

          if (!line.startsWith('/')) {
            expect(hits).toEqual([]);
          } else {
            expect(hits.length).toBeGreaterThan(0);
            for (const cmd of hits) {
              expect(cmd.startsWith('/')).toBe(true);
              expect(SLASH_COMMANDS).toContain(cmd);
            }
            const directMatches = SLASH_COMMANDS.filter((c) => c.startsWith(line.toLowerCase()));
            if (directMatches.length > 0) {
              expect(hits).toEqual(directMatches);
            } else {
              expect(hits).toEqual(SLASH_COMMANDS);
            }
          }
        }),
        { seed: 2026120710, numRuns: 200 },
      );
    });

    it('computeUnknownCommandInfo always yields consistent family/nearest and non-empty validNow', () => {
      const modeArb = fc.constantFrom<'play' | 'director'>('play', 'director');
      const stripArb = fc.option(
        fc.array(fc.string({ minLength: 1, maxLength: 30 }), { maxLength: 5 }),
        { nil: undefined },
      );

      fc.assert(
        fc.property(fc.string({ maxLength: 80 }), modeArb, stripArb, (input, mode, stateStrip) => {
          const info = computeUnknownCommandInfo(input, mode, stateStrip);
          expect(info.input).toBe(input);
          expect(info.validNow.length).toBeGreaterThan(0);

          if (info.nearest !== undefined) {
            expect(info.nearest.startsWith('/')).toBe(true);
            const bare = info.nearest.slice(1);
            if (info.family === 'play') {
              expect(PLAY_COMMAND_NAMES).toContain(bare);
            } else if (info.family === 'director') {
              expect(DIRECTOR_COMMAND_NAMES).toContain(bare);
            } else {
              expect.unreachable('nearest command must carry a non-null family');
            }
          } else {
            expect(info.family).toBeNull();
          }

          if (mode === 'play' && stateStrip && stateStrip.length > 0) {
            expect(info.validNow).toEqual(stateStrip);
          }
        }),
        { seed: 2026120711, numRuns: 200 },
      );
    });

    it('parseWorldFlag is total over arbitrary argv and round-trips every valid world key', () => {
      const validKeys = Object.keys(WORLD_FLAG_MAP);
      const nonWorldArg = fc.string({ maxLength: 24 }).filter((s) => s !== '--world');

      fc.assert(
        fc.property(fc.array(fc.string({ maxLength: 32 }), { maxLength: 10 }), (argv) => {
          const res = parseWorldFlag(argv);
          // Mutually exclusive: never both a resolved pack and an error
          expect(Boolean(res.packInfo && res.errorMessage)).toBe(false);
        }),
        { seed: 2026120712, numRuns: 200 },
      );

      fc.assert(
        fc.property(
          fc.array(nonWorldArg, { maxLength: 4 }),
          fc.constantFrom(...validKeys),
          fc.array(nonWorldArg, { maxLength: 4 }),
          (prefix, worldKey, suffix) => {
            const res = parseWorldFlag([...prefix, '--world', worldKey, ...suffix]);
            expect(res.errorMessage).toBeUndefined();
            expect(res.packInfo).toBeDefined();
            expect(res.packInfo?.meta.id).toBe(WORLD_FLAG_MAP[worldKey]);
          },
        ),
        { seed: 2026120713, numRuns: 150 },
      );

      fc.assert(
        fc.property(
          fc.array(nonWorldArg, { maxLength: 4 }),
          safeSegment.filter((s) => !(s in WORLD_FLAG_MAP)),
          (prefix, unknownWorld) => {
            const res = parseWorldFlag([...prefix, '--world', unknownWorld]);
            expect(res.packInfo).toBeUndefined();
            expect(res.errorMessage).toContain(`Unknown world "${unknownWorld}"`);
          },
        ),
        { seed: 2026120718, numRuns: 100 },
      );

      fc.assert(
        fc.property(
          fc.array(nonWorldArg, { maxLength: 4 }),
          safeSegment,
          (prefix, flagName) => {
            expect(parseWorldFlag([...prefix, '--world']).errorMessage).toContain(
              '--world requires a value',
            );
            expect(parseWorldFlag([...prefix, '--world', `--${flagName}`]).errorMessage).toContain(
              '--world requires a value',
            );
          },
        ),
        { seed: 2026120714, numRuns: 100 },
      );
    });
  });

  describe('presentation state machine, token tracker, and tuning invariants', () => {
    it('PresentationStateMachine stays in valid states and handles death & tick guards deterministically', () => {
      const eventTypeArb = fc.constantFrom(
        'combat.attack',
        'combat.entity.defeated',
        'combat.encounter.cleared',
        'world.zone.entered',
        'encounter.spawned',
        'dialogue.spoken',
        'custom.event',
      );
      const stepArb = fc.record({
        events: fc.array(
          fc.record({
            type: eventTypeArb,
            entityId: fc.constantFrom('player', 'npc-1', 'hostile-1'),
          }),
          { maxLength: 4 },
        ),
        verb: fc.option(fc.constantFrom('look', 'speak', 'move', 'attack', 'flee'), {
          nil: undefined,
        }),
        tickDelta: fc.integer({ min: 0, max: 3 }),
      });

      fc.assert(
        fc.property(fc.array(stepArb, { minLength: 1, maxLength: 20 }), (steps) => {
          const sm = new PresentationStateMachine();
          let tick = 1;
          for (const step of steps) {
            tick += step.tickDelta;
            const resolved: ResolvedEvent[] = step.events.map((e, idx) => ({
              id: `evt-${tick}-${idx}`,
              tick,
              type: e.type,
              payload: { entityId: e.entityId },
            }));
            const next = sm.inferFromEvents(resolved, step.verb, tick, 'player');
            expect(VALID_PRESENTATION_STATES.has(next)).toBe(true);

            const playerDied = resolved.some(
              (e) => e.type === 'combat.entity.defeated' && e.payload.entityId === 'player',
            );
            if (playerDied) {
              expect(next).toBe('menu');
            }
            sm.transition(next, 'fuzz-step');
            expect(sm.current).toBe(next);
          }

          // Same-tick aftermath guard: double-calling at the same tick never double-decrements
          const guardSm = new PresentationStateMachine();
          const clearEvt: ResolvedEvent[] = [
            { id: 'c1', tick: 10, type: 'combat.encounter.cleared', payload: {} },
          ];
          expect(guardSm.inferFromEvents(clearEvt, 'attack', 10, 'player')).toBe('aftermath');
          const first = guardSm.inferFromEvents([], 'look', 11, 'player');
          const repeatedSameTick = guardSm.inferFromEvents([], 'look', 11, 'player');
          expect(first).toBe('aftermath');
          expect(repeatedSameTick).toBe('aftermath');
        }),
        { seed: 2026120715, numRuns: 100 },
      );
    });

    it('SessionTokenTracker totals are additive and costs are monotonic and reset cleanly', () => {
      const callTypes: CallType[] = ['interpretation', 'narration', 'dialogue', 'other'];
      const recordArb = fc.record({
        callType: fc.constantFrom<CallType>(...callTypes),
        inputTokens: fc.nat(100_000),
        outputTokens: fc.nat(50_000),
      });

      fc.assert(
        fc.property(fc.array(recordArb, { maxLength: 40 }), (entries) => {
          const tracker = new SessionTokenTracker();
          let expectedIn = 0;
          let expectedOut = 0;
          let prevCost = 0;

          for (const e of entries) {
            tracker.record(e.callType, e.inputTokens, e.outputTokens);
            expectedIn += e.inputTokens;
            expectedOut += e.outputTokens;
            const cost = tracker.estimateCost();
            expect(cost.totalCostUsd).toBeGreaterThanOrEqual(prevCost);
            expect(cost.totalCostUsd).toBeCloseTo(cost.inputCostUsd + cost.outputCostUsd, 12);
            prevCost = cost.totalCostUsd;
          }

          const totals = tracker.getTotals();
          expect(totals.callCount).toBe(entries.length);
          expect(totals.inputTokens).toBe(expectedIn);
          expect(totals.outputTokens).toBe(expectedOut);

          const sumByType = callTypes.reduce(
            (acc, ct) => {
              const r = tracker.getRecord(ct);
              return {
                inputTokens: acc.inputTokens + r.inputTokens,
                outputTokens: acc.outputTokens + r.outputTokens,
                callCount: acc.callCount + r.callCount,
              };
            },
            { inputTokens: 0, outputTokens: 0, callCount: 0 },
          );
          expect(sumByType).toEqual(totals);

          tracker.reset();
          expect(tracker.getTotals()).toEqual({ inputTokens: 0, outputTokens: 0, callCount: 0 });
          expect(tracker.estimateCost().totalCostUsd).toBe(0);
        }),
        { seed: 2026120716, numRuns: 100 },
      );
    });

    it('resolveTuning overrides specified keys while preserving all unspecified defaults', () => {
      const partialArb: fc.Arbitrary<Partial<LivingWorldTuning>> = fc.record(
        {
          rumorStanceFadeTicks: fc.integer({ min: 1, max: 200 }),
          rumorBelieveSuspicionBelow: fc.integer({ min: 0, max: 100 }),
          rumorSpreadScope: fc.constantFrom<'district' | 'zone' | 'adjacent-districts'>(
            'district',
            'zone',
            'adjacent-districts',
          ),
          worldMovedCap: fc.integer({ min: 1, max: 500 }),
          ambushHeadline: fc.constantFrom<'always' | 'never'>('always', 'never'),
          enemyAggression: fc.constantFrom<'off' | 'telegraphed' | 'immediate'>(
            'off',
            'telegraphed',
            'immediate',
          ),
          enemyDamageScale: fc.double({ min: 0, max: 5, noNaN: true }),
          askPredatorRatio: fc.double({ min: 0, max: 1, noNaN: true }),
          askRevealRounds: fc.integer({ min: 1, max: 30 }),
          honorificAt: fc.integer({ min: 1, max: 100 }),
          maxHostileAttackersPerRound: fc.integer({ min: 1, max: 10 }),
        },
        { requiredKeys: [] },
      );

      fc.assert(
        fc.property(partialArb, (partial) => {
          const resolved = resolveTuning(partial);
          for (const key of Object.keys(DEFAULT_LIVING_WORLD_TUNING) as Array<
            keyof LivingWorldTuning
          >) {
            if (key in partial && partial[key] !== undefined) {
              expect(resolved[key]).toBe(partial[key]);
            } else {
              expect(resolved[key]).toBe(DEFAULT_LIVING_WORLD_TUNING[key]);
            }
          }
        }),
        { seed: 2026120717, numRuns: 100 },
      );
    });
  });
});
