import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samples, scenario } from '../docs/data/scenario.js';
import { analyzeMessage, createWorkCalendar, isoDate, schedule, sundayToThursday } from '../docs/engine.js';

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

test('Sunday–Thursday can move a forecast beyond a Friday that is off', () => {
  const message = 'The migration data will now arrive on March 11.';
  const mondayWeek = analyzeMessage(message, scenario);
  const sundayWeek = analyzeMessage(message, scenario, createWorkCalendar(sundayToThursday));
  assert.equal(isoDate(mondayWeek.forecast.get('launch').end), '2026-03-13');
  assert.equal(isoDate(sundayWeek.forecast.get('launch').end), '2026-03-15');
  assert.equal(sundayWeek.delay, 1);
});

test('custom workdays apply to a projected delivery, task durations, and the launch delay', () => {
  const calendar = createWorkCalendar([2, 4, 6]);
  const baseline = schedule(scenario, {}, calendar);
  const result = analyzeMessage('The migration data will now arrive on March 13.', scenario, calendar);
  assert.equal(isoDate(baseline.get('launch').end), '2026-03-14');
  assert.equal(isoDate(result.evidence.day), '2026-03-13');
  assert.equal(isoDate(result.forecast.get('delivery').end), '2026-03-14');
  assert.equal(isoDate(result.forecast.get('testing').start), '2026-03-17');
  assert.equal(isoDate(result.forecast.get('launch').end), '2026-03-19');
  assert.equal(result.delay, 2);
});

test('a workweek may have one day or all seven, and cannot be empty', () => {
  const onceAWeek = createWorkCalendar([0]);
  const daily = createWorkCalendar([0, 1, 2, 3, 4, 5, 6]);
  const start = schedule(scenario, {}, onceAWeek).get('delivery').start;
  assert.equal(isoDate(onceAWeek.add(start, 2)), '2026-03-29');
  assert.equal(onceAWeek.count(start, start + 14), 3);
  assert.equal(daily.count(start, start + 14), 15);
  assert.throws(() => createWorkCalendar([]), /Choose at least one workday/);
});
