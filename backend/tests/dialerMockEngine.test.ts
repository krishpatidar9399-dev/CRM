import test from 'node:test';
import assert from 'node:assert/strict';
import { MockCampaignEngine, type MockContact, type MockExpert } from '../src/services/dialer/mockEngine.js';

const config = { departmentId: 'liver', concurrency: 1, callDurationMs: 100, ringTimeoutMs: 20 };
const contact = (id: string, digit: MockContact['digit'] = '1'): MockContact => ({ id, digit, outcome: 'answered' });
const expert = (id: string, outcome: MockExpert['outcome']): MockExpert => ({
  id, outcome, available: true, departmentIds: ['liver'],
});

test('tries subsequent experts and records a connection', () => {
  const engine = new MockCampaignEngine([contact('a')], [
    expert('busy', 'busy'), expert('timeout', 'timeout'), expert('answer', 'answered'),
    expert('unused', 'answered'),
  ], config);
  engine.start();
  engine.advance(100);
  const snapshot = engine.snapshot();
  assert.equal(snapshot.state, 'completed');
  assert.deepEqual(snapshot.events.filter((event) => event.kind === 'expert_attempt').map((event) => event.expertId), ['busy', 'timeout', 'answer']);
  assert.equal(snapshot.events.find((event) => event.kind === 'connected')?.expertId, 'answer');
});

test('pause drains active calls and resume dispatches remaining contacts', () => {
  const engine = new MockCampaignEngine([contact('a'), contact('b')], [], config);
  engine.start();
  engine.pause();
  engine.advance(100);
  assert.equal(engine.snapshot().active, 0);
  assert.equal(engine.snapshot().pending, 1);
  engine.resume();
  engine.advance(100);
  assert.equal(engine.snapshot().state, 'completed');
  assert.equal(engine.snapshot().events.filter((event) => event.kind === 'no_expert').length, 2);
});

test('stop prevents new dispatch and suppressed contacts are skipped', () => {
  const engine = new MockCampaignEngine([{ ...contact('skip'), suppressed: true }, contact('a'), contact('b')], [], config);
  engine.start();
  engine.stop();
  engine.advance(500);
  assert.equal(engine.snapshot().state, 'stopped');
  assert.deepEqual(engine.snapshot().events.filter((event) => event.kind === 'dialing').map((event) => event.contactId), ['a']);
  assert.equal(engine.snapshot().events[0].kind, 'skipped');
});

test('records outcomes, callback and opt out', () => {
  const engine = new MockCampaignEngine([
    contact('callback', '2'), contact('optout', '9'),
    { ...contact('busy'), outcome: 'busy' }, { ...contact('miss'), outcome: 'no_answer' },
    { ...contact('fail'), outcome: 'failed' },
  ], [], config);
  engine.start();
  engine.advance(500);
  const kinds = engine.snapshot().events.map((event) => event.kind);
  for (const kind of ['callback', 'opted_out', 'busy', 'no_answer', 'failed'] as const) assert.ok(kinds.includes(kind));
});

test('accepts more than eight experts and rejects duplicate IDs', () => {
  const experts = Array.from({ length: 20 }, (_, index) => expert(String(index), 'answered'));
  assert.doesNotThrow(() => new MockCampaignEngine([contact('a')], experts, config));
  assert.throws(() => new MockCampaignEngine([contact('a'), contact('a')], experts, config));
});
