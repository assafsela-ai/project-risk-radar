import { scenario, samples } from './data/scenario.js';
import { analyzeMessage, createWorkCalendar, dayNumber, isoDate, mondayToFriday, schedule, sundayToThursday } from './engine.js';
import { maxFileBytes, parseProjectCsv } from './project-csv.js';

const get = (id) => document.getElementById(id);
const message = get('message');
const timeline = get('timeline');
const scrollRegion = get('timeline-scroll');
const fileInput = get('project-file');
const csvError = get('csv-error');
const workweek = get('workweek');
const workweekForm = get('workweek-form');
const workweekError = get('workweek-error');
const workdayInputs = [...workweekForm.querySelectorAll('input[name="workday"]')];
const workweekPresets = { 'mon-fri': mondayToFriday, 'sun-thu': sundayToThursday };
const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let project = scenario;
let calendar = createWorkCalendar();
let baseline = schedule(project, {}, calendar);
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const labels = { waiting: 'On track', 'on-track': 'On track', risk: 'At risk', review: 'Needs review' };

function dateLabel(day) {
  return (project === scenario ? shortDate : fullDate).format(new Date(isoDate(day)));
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

function renderTimeline(forecast, planned) {
  const timings = [...baseline.values(), ...forecast.values()];
  const start = Math.min(...timings.map((timing) => timing.start));
  const end = Math.max(...timings.map((timing) => timing.end), project === scenario ? dayNumber('2026-03-16') : start);
  const total = calendar.count(start, end);
  const groupSize = Math.ceil(total / 18);
  const days = Array.from({ length: Math.ceil(total / groupSize) }, (_, index) => calendar.add(start, index * groupSize));
  const column = (day) => Math.floor((calendar.count(start, day) - 1) / groupSize) + 1;
  const firstMonth = month.format(new Date(isoDate(start)));
  const lastDate = isoDate(end);
  const lastMonth = month.format(new Date(lastDate));
  const year = lastDate.slice(0, 4);
  const firstYear = isoDate(start).slice(0, 4);
  let period = `${firstMonth} ${year}`;
  if (firstYear !== year) period = `${firstMonth} ${firstYear} to ${lastMonth} ${year}`;
  else if (firstMonth !== lastMonth) period = `${firstMonth}–${lastMonth} ${year}`;
  get('schedule-period').textContent = groupSize === 1
    ? `${period} · Workdays only`
    : `${period} · ${groupSize} workdays per column`;
  timeline.style.setProperty('--columns', days.length);

  const renderTrack = (showDates) => {
    const track = create('div', 'track');
    for (const [index, day] of days.entries()) {
      const cell = create('div', column(planned) === index + 1 ? 'day-cell target' : 'day-cell');
      cell.style.gridColumn = index + 1;
      if (showDates) {
        const [monthLabel, date] = shortDate.format(new Date(isoDate(day))).split(' ');
        const monthChanged = index > 0 && isoDate(day).slice(0, 7) !== isoDate(days[index - 1]).slice(0, 7);
        cell.append(create('small', '', groupSize === 1 ? weekdayLabel(day) : monthLabel),
          create('strong', '', groupSize === 1 && monthChanged ? `${monthLabel} ${date}` : date));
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

  for (const task of project.tasks) {
    const original = baseline.get(task.id);
    const projected = forecast.get(task.id);
    const changed = original.start !== projected.start || original.end !== projected.end;
    hasChanges ||= changed;

    const row = create('div', 'timeline-row');
    const name = create('div', 'task-name', task.name);
    name.dir = 'auto';
    if (task.owner) name.append(create('small', '', task.owner));
    const track = renderTrack(false);
    const bar = ({ start, end }, style) => {
      const node = create('span', ['bar', task.duration === 0 ? 'milestone' : '', style].join(' '));
      node.style.gridColumn = `${column(start)} / ${column(end) + 1}`;
      track.append(node);
    };
    bar(original, changed ? 'changed' : '');
    if (changed) bar(projected, 'forecast');
    row.append(name, track);
    rows.push(row);

    const tableRow = create('tr');
    const rowHead = create('th', '', task.name);
    rowHead.scope = 'row';
    rowHead.dir = 'auto';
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
  const planned = baseline.get(project.launchId).end;
  const forecastLaunch = forecast.get(project.launchId).end;
  const risk = status === 'risk';
  const review = status === 'review';
  get('launch-forecast').dataset.state = status;
  timeline.closest('.schedule').dataset.state = status;
  get('status-pill').textContent = labels[status];
  get('forecast-date').textContent = dateLabel(forecastLaunch);
  get('forecast-delta').textContent = delay
    ? `${delay > 0 ? '+' : '−'}${Math.abs(delay)} workday${Math.abs(delay) === 1 ? '' : 's'} · Planned ${dateLabel(planned)}`
    : `${weekdayLabel(planned)} · Planned ${dateLabel(planned)}`;

  renderTimeline(forecast, planned);
  get('impact').dataset.state = status;
  get('findings').hidden = !evidence;
  get('review-hint').hidden = !review;

  let summary = 'Analyze the message to see which tasks move and why.';
  if (review) summary = 'A firm supplier delivery date could not be identified. The timeline shows the original plan.';
  if (evidence) {
    const delivery = dateLabel(evidence.day);
    const launch = dateLabel(forecastLaunch);
    summary = `The supplier ETA is ${delivery}. The launch remains on ${launch}.`;
    if (risk) summary = `The supplier update puts the ${dateLabel(planned)} launch at risk. The forecast moves to ${launch}.`;
    else if (delay < 0) summary = `The supplier ETA is ${delivery}. The launch can move earlier to ${launch}.`;
    get('evidence').textContent = `“${evidence.quote}”`;
    const shifted = project.tasks.filter(({ id }) => id !== project.supplierTaskId && id !== project.launchId
      && baseline.get(id).start !== forecast.get(id).start);
    const supplier = project.tasks.find(({ id }) => id === project.supplierTaskId);
    const launchTask = project.tasks.find(({ id }) => id === project.launchId);
    const tasks = shifted.slice(0, 3).map(({ id, name }) => `${name} ${dateRange(forecast.get(id))}`);
    if (shifted.length > tasks.length) tasks.push(`${shifted.length - tasks.length} more task(s) in the timeline`);
    const scheduled = forecast.get(supplier.id).start;
    const deliveryStep = `${supplier.name} ETA ${delivery}`
      + (scheduled !== evidence.day ? ` (scheduled ${dateLabel(scheduled)})` : '');
    get('chain').textContent = [deliveryStep, ...tasks, `${launchTask.name} ${launch}`].join(' → ') + '.';
    get('next-action').textContent = risk
      ? 'Ask the supplier if they can deliver earlier. Confirm a revised launch date with the release team if the ETA holds.'
      : 'Confirm the handoff with the supplier before updating the launch plan.';
  }
  get('impact-summary').textContent = summary;
  if (status !== 'waiting') get('announcement').textContent = `${labels[status]}. ${summary}`;
}

function renderPlan() {
  render({ status: 'waiting', forecast: baseline, delay: 0 });
}

function loadProject(plan, filename) {
  baseline = schedule(plan, {}, calendar);
  project = plan;
  const imported = plan !== scenario;
  const supplier = plan.tasks.find(({ id }) => id === plan.supplierTaskId);
  const launch = plan.tasks.find(({ id }) => id === plan.launchId);
  get('project-name').textContent = imported ? filename : 'Project Orbit';
  get('project-type').textContent = imported ? 'Imported project' : 'Demo project';
  get('inbox-heading').textContent = imported ? 'Analyze a supplier update' : 'Supplier inbox';
  get('inbox-subtitle').textContent = imported ? `Delivery milestone: ${supplier.name}` : 'One new message';
  get('inbox-heading').closest('.inbox').dataset.mode = imported ? 'imported' : 'demo';
  get('message-label').classList.toggle('visually-hidden', !imported);
  get('demo-sender').hidden = imported;
  get('demo-hint').hidden = imported;
  get('imported-hint').hidden = !imported;
  get('schedule-note').textContent = imported
    ? `Delivery milestone: ${supplier.name} · Launch milestone: ${launch.name}`
    : 'Acceptance testing starts the workday after data delivery.';
  get('review-hint').textContent = imported
    ? 'Use one firm delivery date in the message, such as YYYY-MM-DD.'
    : 'Use one firm delivery date in March 2026, such as March 12 or 2026-03-12.';
  get('reset').textContent = imported ? 'Return to demo project' : 'Reset demo';
  message.value = imported ? '' : samples.delay;
  scrollRegion.scrollLeft = 0;
  renderPlan();
}

function clearFileError() {
  fileInput.removeAttribute('aria-invalid');
  csvError.textContent = '';
}

function fillWorkdays(days) {
  for (const input of workdayInputs) input.checked = days.includes(Number(input.value));
  workweekError.textContent = '';
}

function describeWorkdays(days) {
  if (days.length === 7) return 'Every day';
  if (days.join() === mondayToFriday.join()) return 'Mon–Fri';
  if (days.join() === sundayToThursday.join()) return 'Sun–Thu';
  return days.map((day) => dayNames[day]).join(', ');
}

for (const button of workweekForm.querySelectorAll('[data-workweek]')) {
  button.addEventListener('click', () => fillWorkdays(workweekPresets[button.dataset.workweek]));
}
workweekForm.addEventListener('change', () => { workweekError.textContent = ''; });
workweekForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const selected = new FormData(workweekForm).getAll('workday').map(Number);
  let nextCalendar;
  let nextBaseline;
  try {
    nextCalendar = createWorkCalendar(selected);
    nextBaseline = schedule(project, {}, nextCalendar);
  } catch (error) {
    workweekError.textContent = error.message;
    workdayInputs[0].focus();
    return;
  }

  const hadAnalysis = get('impact').dataset.state !== 'waiting';
  calendar = nextCalendar;
  baseline = nextBaseline;
  const label = describeWorkdays(calendar.days);
  get('active-workdays').textContent = label;
  scrollRegion.scrollLeft = 0;
  if (hadAnalysis) render(analyzeMessage(message.value, project, calendar));
  else renderPlan();
  workweek.open = false;
  get('workweek-heading').focus();
  get('announcement').textContent = `Workdays updated to ${label}. ${get('status-pill').textContent}. Launch forecast ${get('forecast-date').textContent}.`;
});

fileInput.addEventListener('change', clearFileError);
get('project-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFileError();
  const file = fileInput.files[0];
  if (!file || event.submitter.disabled) return;
  const button = event.submitter;
  button.disabled = true;
  try {
    if (file.size > maxFileBytes) throw new Error('Choose a CSV smaller than 256 KB.');
    const bytes = await file.arrayBuffer();
    if (file !== fileInput.files[0]) return;
    let csv;
    try {
      csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('Save your file as a UTF-8 encoded CSV and try again.');
    }
    const plan = parseProjectCsv(csv, calendar);
    loadProject(plan, file.name);
    fileInput.value = '';
    get('project-import').open = false;
    message.focus();
    get('announcement').textContent = `Project loaded with ${plan.tasks.length} tasks. Paste a supplier message to update the forecast.`;
  } catch (error) {
    if (file !== fileInput.files[0]) return;
    fileInput.setAttribute('aria-invalid', 'true');
    csvError.textContent = error.message || 'The file could not be read. Try another CSV.';
    fileInput.focus();
  } finally {
    button.disabled = false;
  }
});

get('message-form').addEventListener('submit', (event) => {
  event.preventDefault();
  render(analyzeMessage(message.value, project, calendar));
});

get('load-buffer').addEventListener('click', () => {
  message.value = samples.buffer;
  renderPlan();
  get('announcement').textContent = 'Shorter delay sample loaded. Analyze the supplier message to see its impact.';
});

get('reset').addEventListener('click', () => {
  get('project-form').reset();
  clearFileError();
  calendar = createWorkCalendar();
  fillWorkdays(calendar.days);
  get('active-workdays').textContent = describeWorkdays(calendar.days);
  workweek.open = false;
  loadProject(scenario);
  get('announcement').textContent = 'Demo reset. The planned March 12 launch is on track.';
});

message.addEventListener('input', () => {
  if (get('impact').dataset.state === 'waiting') return;
  renderPlan();
  get('announcement').textContent = 'Message changed. Analyze it to update the forecast.';
});

renderPlan();
window.addEventListener('resize', updateScrollAccess);
