import { scenario, samples } from './data/scenario.js';
import { analyzeMessage, dayNumber, isoDate, schedule, workdaysBetween } from './engine.js';

const get = (id) => document.getElementById(id);
const message = get('message');
const timeline = get('timeline');
const scrollRegion = get('timeline-scroll');
const baseline = schedule(scenario);
const planned = baseline.get(scenario.launchId).end;
const initialState = { status: 'waiting', forecast: baseline, delay: 0 };
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const labels = { waiting: 'On track', 'on-track': 'On track', risk: 'At risk', review: 'Needs review' };

function dateLabel(day) {
  return shortDate.format(new Date(isoDate(day)));
}

function weekdayLabel(day) {
  return weekday.format(new Date(isoDate(day)));
}

function create(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function dateRange({ start, end }) {
  return start === end ? dateLabel(start) : `${dateLabel(start)} to ${dateLabel(end)}`;
}

function renderTimeline(forecast) {
  const forecastLaunch = forecast.get(scenario.launchId).end;
  const days = workdaysBetween(dayNumber(scenario.calendarStart), Math.max(dayNumber('2026-03-16'), forecastLaunch));
  const firstMonth = month.format(new Date(isoDate(days[0])));
  const lastDate = isoDate(days.at(-1));
  const lastMonth = month.format(new Date(lastDate));
  const period = firstMonth === lastMonth ? firstMonth : `${firstMonth}–${lastMonth}`;
  get('schedule-period').textContent = `${period} ${lastDate.slice(0, 4)} · Workdays only`;
  timeline.style.setProperty('--columns', days.length);

  const renderTrack = (showDates) => {
    const track = create('div', 'track');
    for (const [index, day] of days.entries()) {
      const cell = create('div', day === planned ? 'day-cell target' : 'day-cell');
      cell.style.gridColumn = index + 1;
      if (showDates) {
        const [monthLabel, date] = dateLabel(day).split(' ');
        const monthChanged = index > 0 && isoDate(day).slice(0, 7) !== isoDate(days[index - 1]).slice(0, 7);
        cell.append(create('small', '', weekdayLabel(day)), create('strong', '', monthChanged ? `${monthLabel} ${date}` : date));
      }
      track.append(cell);
    }
    return track;
  };

  const header = create('div', 'timeline-row');
  header.append(create('div', 'task-name', 'Task'), renderTrack(true));
  const rows = [header];
  const tableRows = [];
  let hasChanges = false;

  for (const task of scenario.tasks) {
    const original = baseline.get(task.id);
    const projected = forecast.get(task.id);
    const changed = original.start !== projected.start || original.end !== projected.end;
    hasChanges ||= changed;

    const row = create('div', 'timeline-row');
    const name = create('div', 'task-name', task.name);
    name.append(create('small', '', task.owner));
    const track = renderTrack(false);
    const bar = ({ start, end }, style) => {
      const node = create('span', ['bar', task.duration === 0 ? 'milestone' : '', style].join(' '));
      node.style.gridColumn = `${days.indexOf(start) + 1} / ${days.indexOf(end) + 2}`;
      track.append(node);
    };
    bar(original, changed ? 'changed' : '');
    if (changed) bar(projected, 'forecast');
    row.append(name, track);
    rows.push(row);

    const tableRow = create('tr');
    const rowHead = create('th', '', task.name);
    rowHead.scope = 'row';
    tableRow.append(rowHead, create('td', '', dateRange(original)), create('td', '', dateRange(projected)));
    tableRows.push(tableRow);
  }

  timeline.replaceChildren(...rows);
  get('date-table').replaceChildren(...tableRows);
  get('forecast-key').hidden = !hasChanges;
  updateScrollAccess();
}

function updateScrollAccess() {
  if (scrollRegion.scrollWidth > scrollRegion.clientWidth) {
    scrollRegion.tabIndex = 0;
  } else {
    scrollRegion.removeAttribute('tabindex');
  }
}

function render({ status, forecast, evidence, delay }) {
  const forecastLaunch = forecast.get(scenario.launchId).end;
  const risk = status === 'risk';
  const review = status === 'review';
  get('launch-forecast').dataset.state = status;
  timeline.closest('.schedule').dataset.state = status;
  get('status-pill').textContent = labels[status];
  get('forecast-date').textContent = dateLabel(forecastLaunch);
  get('forecast-delta').textContent = risk
    ? `+${delay} workday${delay === 1 ? '' : 's'} · Planned ${dateLabel(planned)}`
    : `${weekdayLabel(planned)} · Planned ${dateLabel(planned)}`;

  renderTimeline(forecast);
  get('impact').dataset.state = status;
  get('findings').hidden = !evidence;
  get('review-hint').hidden = !review;

  let summary = 'Analyze the message to see which tasks move and why.';
  if (review) summary = 'A firm supplier delivery date could not be identified. The timeline shows the original plan.';
  if (evidence) {
    const delivery = dateLabel(evidence.day);
    const testing = dateRange(forecast.get('testing'));
    const launch = dateLabel(forecastLaunch);
    summary = risk
      ? `The supplier update puts the ${dateLabel(planned)} launch at risk. The forecast moves to ${launch}.`
      : `The supplier ETA is ${delivery}. The launch remains on ${launch}.`;
    get('evidence').textContent = `“${evidence.quote}”`;
    get('chain').textContent = `Supplier ETA ${delivery} → acceptance testing ${testing} → launch ${launch}.`;
    get('next-action').textContent = risk
      ? 'Ask the supplier if they can deliver earlier. Confirm a revised launch date with the release team if the ETA holds.'
      : 'Keep the planned launch date and confirm the handoff with the supplier.';
  }
  get('impact-summary').textContent = summary;
  if (status !== 'waiting') get('announcement').textContent = `${labels[status]}. ${summary}`;
}

get('message-form').addEventListener('submit', (event) => {
  event.preventDefault();
  render(analyzeMessage(message.value, scenario));
});

get('load-buffer').addEventListener('click', () => {
  message.value = samples.buffer;
  render(initialState);
  get('announcement').textContent = 'Shorter delay sample loaded. Analyze the supplier message to see its impact.';
});

get('reset').addEventListener('click', () => {
  message.value = samples.delay;
  scrollRegion.scrollLeft = 0;
  render(initialState);
  get('announcement').textContent = 'Demo reset. The planned March 12 launch is on track.';
});

message.addEventListener('input', () => {
  if (get('impact').dataset.state === 'waiting') return;
  render(initialState);
  get('announcement').textContent = 'Message changed. Analyze it to update the forecast.';
});

render(initialState);
window.addEventListener('resize', updateScrollAccess);
