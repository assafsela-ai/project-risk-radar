import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samples, scenario } from '../docs/data/scenario.js';
import { analyzeMessage, isoDate, schedule } from '../docs/engine.js';

test('the saved plan has a March 12 launch', () => {
  const plan = schedule(scenario);
  assert.equal(isoDate(plan.get('delivery').end), '2026-03-09');
  assert.equal(isoDate(plan.get('launch').end), '2026-03-12');
});

test('supplier delay moves two workdays of acceptance testing across a weekend', () => {
  const result = analyzeMessage(samples.delay, scenario);
  assert.equal(result.status, 'risk');
  assert.equal(result.delay, 2);
  assert.equal(result.evidence.quote, 'Quick update: the migration data will now arrive on Thursday, March 12.');
  assert.equal(isoDate(result.forecast.get('testing').start), '2026-03-13');
  assert.equal(isoDate(result.forecast.get('launch').end), '2026-03-16');
  assert.deepEqual(result.forecast.get('checklist'), schedule(scenario).get('checklist'));
});

test('a one-workday supplier delay fits the available buffer', () => {
  const result = analyzeMessage(samples.buffer, scenario);
  assert.equal(result.status, 'on-track');
  assert.equal(isoDate(result.forecast.get('delivery').end), '2026-03-10');
  assert.equal(isoDate(result.forecast.get('launch').end), '2026-03-12');
});

test('a different firm update with an ISO date changes the forecast', () => {
  const result = analyzeMessage('We will deliver the migration export on 2026-03-17.', scenario);
  assert.equal(result.status, 'risk');
  assert.equal(isoDate(result.forecast.get('launch').end), '2026-03-19');
});

test('unrelated, tentative, conflicting, and invalid dates require review', () => {
  for (const message of [
    'The supplier invoice is due March 12.',
    'We might deliver the migration data on March 12.',
    'The migration data will arrive on March 12 or March 13.',
    'The migration data will arrive on February 30.',
  ]) {
    const result = analyzeMessage(message, scenario);
    assert.equal(result.status, 'review', message);
    assert.equal(isoDate(result.forecast.get('launch').end), '2026-03-12');
  }
});
