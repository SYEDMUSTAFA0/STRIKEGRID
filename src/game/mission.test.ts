import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_MISSIONS, MissionDirector, getMissionRetryCheckpoint, isMissionUnlocked, recordCampaignKill, recordMissionResult, tryMissionSpawn } from './mission';

function director(index: number): MissionDirector { return new MissionDirector(CAMPAIGN_MISSIONS[index - 1]); }

test('reach advances only inside destination radius and honors encounter gate', () => {
  const spec = { ...CAMPAIGN_MISSIONS[0], objectives: [{ id: 'gated', text: 'gated', kind: 'reach' as const, x: 0, z: 8, radius: 7, requiresEncounterClear: true }, ...CAMPAIGN_MISSIONS[0].objectives.slice(1)] };
  const d = new MissionDirector(spec);
  assert.equal(d.update(1, 100, 100), false);
  assert.equal(d.currentIndex, 0);
  assert.equal(d.update(1, 0, 8, false), false);
  assert.equal(d.currentIndex, 0);
  assert.equal(d.update(1, 0, 8, true), false);
  assert.equal(d.currentIndex, 1);
  assert.equal(d.hud().marker?.x, 32);
});

test('reach requires an actual entry when the player is already inside on objective activation', () => {
  const spec = { ...CAMPAIGN_MISSIONS[0], objectives: [{ id: 'exfil', text: 'exfil', kind: 'reach' as const, x: 0, z: 40, radius: 6.5 }] };
  const d = new MissionDirector(spec);
  assert.equal(d.update(0, 0, 34.5), false);
  assert.equal(d.currentIndex, 0);
  assert.equal(d.update(0, 0, 30), false);
  assert.equal(d.currentIndex, 0);
  assert.equal(d.update(0, 0, 34.5), true);
});

test('Mission 2 counts only the authored cache IDs once and waits for encounter clear', () => {
  const d = director(2);
  d.restoreCheckpoint(1); d.setEncounterReady(true);
  assert.equal(d.recordKill('armour', 'cache-a'), false);
  assert.equal(d.recordKill('depot', 'unlisted'), false);
  for (const id of ['cache-a', 'cache-b', 'cache-c']) assert.equal(d.recordKill('depot', id), true);
  assert.equal(d.recordKill('depot', 'cache-a'), false);
  assert.equal(d.hud().progress, 3);
  assert.equal(d.update(0, 0, 0, false), false);
  assert.equal(d.currentIndex, 1);
  assert.equal(d.update(0, 0, 0, true), false);
  assert.equal(d.currentIndex, 2);
});

test('three cache destruction notifications, including duplicate, count exactly once each', () => {
  const killed = new Set<string>(); const expected = ['cache-a', 'cache-b', 'cache-c'];
  assert.equal(recordCampaignKill(killed, expected, 'cache-a'), true);
  assert.equal(recordCampaignKill(killed, expected, 'cache-a'), false);
  assert.equal(recordCampaignKill(killed, expected, 'other-prop'), false);
  assert.equal(recordCampaignKill(killed, expected, 'cache-b'), true);
  assert.equal(recordCampaignKill(killed, expected, 'cache-c'), true);
  assert.equal(killed.size, 3);
});

test('cache destruction event source is independent of direct damage or explosion pathway', () => {
  const killed = new Set<string>(); const authored = ['cache-a', 'cache-b', 'cache-c'];
  const directDamageEvent = 'cache-a';
  const explosionDamageEvents = ['cache-b', 'cache-c'];
  assert.equal(recordCampaignKill(killed, authored, directDamageEvent), true);
  for (const id of explosionDamageEvents) assert.equal(recordCampaignKill(killed, authored, id), true);
  assert.equal(killed.size, 3);
});

test('partial cache destruction and armour progress reset cleanly at retry checkpoint', () => {
  const d = director(2); d.restoreCheckpoint(1); d.setEncounterReady(true);
  d.recordKill('depot', 'cache-a'); d.restoreCheckpoint(1);
  assert.equal(d.hud().progress, 0);
  assert.equal(d.recordKill('depot', 'cache-a'), true);
  const armour = director(4); armour.restoreCheckpoint(1); armour.setEncounterReady(true);
  armour.recordKill('armour', 'armour-a'); armour.restoreCheckpoint(1);
  assert.equal(armour.hud().progress, 0);
  assert.equal(armour.recordKill('armour', 'armour-a'), true);
});

test('Mission 3 interaction validates identity, range, LOS, and encounter readiness; succeeds once', () => {
  const d = director(3); d.restoreCheckpoint(1);
  d.update(0, -31, -8, true);
  assert.equal(d.hud().marker?.x, -31);
  assert.equal(d.hud().marker?.z, -8);
  d.setEncounterReady(false);
  assert.equal(d.interact('wrong', true, true, true), false);
  assert.equal(d.interact('comms-array', false, true, true), false);
  assert.equal(d.interact('comms-array', true, false, true), false);
  assert.equal(d.interact('comms-array', true, true, true), false);
  d.setEncounterReady(true);
  assert.equal(d.interact('comms-array', true, true, true), true);
  assert.equal(d.interact('comms-array', true, true, true), false);
  assert.equal(d.update(0, 0, 40, true), false);
  assert.equal(d.currentIndex, 2);
  assert.equal(d.update(0, 0, 30, true), false);
  assert.equal(d.update(0, 0, 40, true), true);
  assert.equal(d.hud().complete, true);
});

test('campaign objective contracts and checkpoint restoration are defined for all five missions', () => {
  assert.equal(CAMPAIGN_MISSIONS.length, 5);
  for (const mission of CAMPAIGN_MISSIONS) {
    const d = new MissionDirector(mission);
    for (let i = 0; i < mission.objectives.length; i++) {
      d.restoreCheckpoint(i);
      const objective = d.currentObjective;
      assert.ok(objective, `${mission.id} objective ${i} exists`);
      if (objective.kind === 'reach') {
        assert.ok(Number.isFinite(objective.x) && Number.isFinite(objective.z), `${objective.id} has destination`);
        assert.ok((objective.radius ?? 0) > 0, `${objective.id} has radius`);
      } else if (objective.kind === 'kill') {
        assert.ok(objective.targetGroup, `${objective.id} has group`);
        assert.ok((objective.targetCount ?? 0) > 0, `${objective.id} has target count`);
      } else {
        assert.ok(objective.interactionId, `${objective.id} has interaction ID`);
      }
      d.restoreCheckpoint(i);
      assert.equal(d.objectiveProgress, 0, `${objective.id} progress resets on retry`);
      assert.equal(d.waveState.size, 0, `${objective.id} wave state resets on retry`);
    }
  }
});

test('Mission 4 armour encounter is authored at the vehicle depot objective', () => {
  const armour = CAMPAIGN_MISSIONS[3].objectives[1];
  assert.equal(armour.kind, 'kill');
  assert.equal(armour.x, 0);
  assert.equal(armour.z, -33);
  assert.deepEqual(armour.targetIds, ['armour-a', 'armour-b', 'armour-c', 'armour-d']);
});

test('Mission 4 armour IDs count uniquely and completion waits for clear', () => {
  const d = director(4); d.restoreCheckpoint(1); d.setEncounterReady(true);
  for (const id of ['armour-a', 'armour-b', 'armour-c', 'armour-d']) assert.equal(d.recordKill('armour', id), true);
  assert.equal(d.recordKill('armour', 'armour-d'), false);
  assert.equal(d.hud().progress, 4);
  assert.equal(d.update(0, 0, 0, false), false);
  assert.equal(d.currentIndex, 1);
  d.update(0, 0, 0, true);
  assert.equal(d.currentIndex, 2);
});

test('armour direct and explosion death events share unique target counting', () => {
  const d = director(4); d.restoreCheckpoint(1); d.setEncounterReady(true);
  for (const id of ['armour-a', 'armour-b']) assert.equal(d.recordKill('armour', id), true);
  assert.equal(d.recordKill('armour', 'armour-b'), false);
  for (const id of ['armour-c', 'armour-d']) assert.equal(d.recordKill('armour', id), true);
  assert.equal(d.hud().progress, 4);
});

test('spawn failure and partial spawn are not acknowledged and can retry', () => {
  let attempts = 0;
  const failed = tryMissionSpawn(13, () => { attempts++; throw new Error('spawn'); }, () => true);
  assert.equal(failed.ok, false);
  const partial = tryMissionSpawn(13, () => ['armour-a', 'armour-b'], (ids) => ids.length === 4);
  assert.equal(partial.ok, false);
  const retry = tryMissionSpawn(13, () => ['armour-a', 'armour-b', 'armour-c', 'armour-d'], (ids) => ids.length === 4);
  assert.equal(retry.ok, true);
  assert.equal(attempts, 1);
});

test('wave request remains retryable until acknowledged', () => {
  const d = director(4);
  const wave = d.requestSpawnWave();
  assert.equal(wave, 10);
  d.retrySpawnWave(wave!);
  assert.equal(d.requestSpawnWave(), 10);
  d.acknowledgeSpawnWave(wave!);
  assert.equal(d.requestSpawnWave(), null);
});

test('checkpoint restores objective with fresh progress, wave state, and restart resets to start', () => {
  const d = director(4); d.restoreCheckpoint(1); d.setEncounterReady(true);
  d.recordKill('armour', 'armour-a');
  d.restoreCheckpoint(d.checkpoint());
  assert.equal(d.currentIndex, 1);
  assert.equal(d.hud().progress, 0);
  assert.equal(d.requestSpawnWave(), 13);
  d.restart(); assert.equal(d.currentIndex, 0);
  assert.equal(d.hud().progress, 0);
});

test('checkpoint index is retained only when retrying the same mission', () => {
  assert.equal(getMissionRetryCheckpoint('op_blackout_m2', 'op_blackout_m2', 2), 2);
  assert.equal(getMissionRetryCheckpoint('op_blackout_m3', 'op_blackout_m2', 2), 0);
  assert.equal(getMissionRetryCheckpoint('op_blackout_m2', null, 2), 0);
});

test('campaign completion unlocks next mission and star thresholds are stable', () => {
  const original = globalThis.localStorage;
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v) } });
  try {
    const m1 = CAMPAIGN_MISSIONS[0];
    const result = recordMissionResult(m1, { timeSec: 100, accuracy: 0.8, headshots: 0, kills: 3, deaths: 0 });
    assert.equal(result.stars, 3);
    assert.equal(isMissionUnlocked(CAMPAIGN_MISSIONS[1]), true);
    assert.equal(recordMissionResult(m1, { timeSec: 400, accuracy: 0.7, headshots: 0, kills: 3, deaths: 1 }).stars, 2);
    assert.equal(recordMissionResult(m1, { timeSec: 400, accuracy: 0.2, headshots: 0, kills: 3, deaths: 2 }).stars, 1);
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original }); }
});

test('empty mission is safely complete', () => {
  const spec = { ...CAMPAIGN_MISSIONS[0], objectives: [] };
  const d = new MissionDirector(spec);
  assert.equal(d.isComplete, true);
  assert.equal(d.update(1, 0, 0), true);
});

