import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { analyzeMessage, createWorkCalendar, isoDate, schedule, sundayToThursday } from '../docs/engine.js';
import { parseProjectCsv } from '../docs/project-csv.js';

const template = readFileSync(new URL('../docs/data/project-template.csv', import.meta.url), 'utf8');

test('an uploaded project uses its own milestones, dependency lags and task dates', () => {
  const plan = parseProjectCsv(template);
  assert.equal(isoDate(schedule(plan).get('launch').end), '2027-04-21');
  for (const message of [
    'The hardware will arrive on April 22, 2027.',
    'הציוד יגיע ב-22 באפריל 2027.',
    'הציוד יגיע ב-2027-04-22.',
  ]) {
    const result = analyzeMessage(message, plan);
    assert.equal(result.status, 'risk', message);
    assert.equal(result.delay, 3);
    assert.equal(isoDate(result.forecast.get('launch').end), '2027-04-26');
  }
});

test('an imported project can move earlier when the supplier was on the critical path', () => {
  const plan = parseProjectCsv(template.replace('2027-04-19,0,,supplier', '2027-04-22,0,,supplier'));
  const result = analyzeMessage('The hardware will arrive on April 19, 2027.', plan);
  assert.equal(result.status, 'on-track');
  assert.equal(result.delay, -3);
});

test('the selected calendar also governs a project loaded from CSV', () => {
  const calendar = createWorkCalendar(sundayToThursday);
  const plan = parseProjectCsv(template, calendar);
  const result = analyzeMessage('The hardware will arrive on April 21, 2027.', plan, calendar);
  assert.equal(isoDate(result.forecast.get('launch').end), '2027-04-25');
  assert.equal(result.delay, 2);
});

test('quoted cells, escaped quotes, BOM, CRLF, and semicolon separators are accepted', () => {
  const source = template.replaceAll(',', ';').replaceAll('\n', '\r\n')
    .replace('Hardware delivery', '"Hardware; ""priority"""');
  assert.equal(parseProjectCsv('\uFEFF' + source).tasks[0].name, 'Hardware; "priority"');
});

test('an invalid CSV reports the field or dependency that needs correction', () => {
  assert.throws(() => parseProjectCsv(template.replace('delivery:1', 'unknown:1')), /Unknown dependency: unknown/);
  assert.throws(() => parseProjectCsv(template.replace('delivery:1', 'launch:1')), /Circular dependency/);
  assert.throws(() => parseProjectCsv(template.replace('2027-04-19,0', '2027-02-30,0')), /Line 2: enter a valid earliest date/);
  assert.throws(() => parseProjectCsv(template.replace(',launch,Project manager', ',,Project manager')), /Mark one row as supplier and one row as launch/);
});

test('messages about invoices and tentative Hebrew delivery dates need review', () => {
  const plan = parseProjectCsv(template);
  assert.equal(analyzeMessage('נשלח חשבונית ב-22 באפריל 2027.', plan).status, 'review');
  assert.equal(analyzeMessage('אולי הציוד יגיע ב-22 באפריל 2027.', plan).status, 'review');
});
