import { training } from './data/training.js';

const dayMs = 86_400_000;
const months = 'January February March April May June July August September October November December'.split(' ');
const hebrewMonths = 'ינואר פברואר מרץ אפריל מאי יוני יולי אוגוסט ספטמבר אוקטובר נובמבר דצמבר'.split(' ');
const datePattern = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|(?:${months.join('|')})\\s+\\d{1,2}(?:,?\\s+\\d{4})?)\\b|(?<![\\p{L}\\d])\\d{1,2}\\s+ב?(?:${hebrewMonths.join('|')})(?:\\s+\\d{4})?(?![\\p{L}\\d])`, 'giu',
);

export function dayNumber(iso) {
  const day = Date.parse(`${iso}T00:00:00Z`) / dayMs;
  if (!Number.isFinite(day) || isoDate(day) !== iso) throw new Error(`Invalid date: ${iso}`);
  return day;
}

export function isoDate(day) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

export const mondayToFriday = Object.freeze([1, 2, 3, 4, 5]);
export const sundayToThursday = Object.freeze([0, 1, 2, 3, 4]);

export function createWorkCalendar(days = mondayToFriday) {
  const selected = new Set(days);
  if (!selected.size) throw new Error('Choose at least one workday.');
  if ([...selected].some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error('Choose workdays from Sunday through Saturday.');
  }

  const isWorkday = (day) => selected.has(new Date(day * dayMs).getUTCDay());

  function next(day) {
    while (!isWorkday(day)) day++;
    return day;
  }

  function add(day, workdays) {
    let result = next(day) + Math.floor(workdays / selected.size) * 7;
    for (let remaining = workdays % selected.size; remaining > 0; remaining--) result = next(result + 1);
    return result;
  }

  function count(start, end) {
    if (end < start) return 0;
    const length = end - start + 1;
    const weeks = Math.floor(length / 7);
    let result = weeks * selected.size;
    for (let day = start + weeks * 7; day <= end; day++) {
      if (isWorkday(day)) result++;
    }
    return result;
  }

  return { days: Object.freeze([...selected].sort((a, b) => a - b)), next, add, count };
}

const defaultCalendar = createWorkCalendar();

// A zero-day task is a milestone. A zero-day dependency allows a same-day handoff.
export function schedule(plan, overrides = {}, calendar = defaultCalendar) {
  const byId = new Map(plan.tasks.map((task) => [task.id, task]));
  const dates = new Map();
  const visiting = new Set();

  function resolve(id) {
    if (dates.has(id)) return dates.get(id);
    if (visiting.has(id)) throw new Error(`Circular dependency at ${id}`);
    const task = byId.get(id);
    if (!task) throw new Error(`Unknown dependency: ${id}`);
    visiting.add(id);
    const constraints = task.after.map(({ id: predecessor, lag }) => calendar.add(resolve(predecessor).end, lag));
    const earliest = Object.hasOwn(overrides, id) ? overrides[id] : task.earliest;
    const start = calendar.next(Math.max(dayNumber(earliest), ...constraints));
    const end = calendar.add(start, Math.max(0, task.duration - 1));
    if (end > dayNumber('9999-12-31')) throw new Error(`Task ${id} falls outside the supported calendar.`);
    visiting.delete(id);
    const timing = { start, end };
    dates.set(id, timing);
    return timing;
  }

  for (const task of plan.tasks) resolve(task.id);
  return dates;
}

function features(text) {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const phrases = words.slice(1).map((word, index) => `${words[index]} ${word}`);
  return new Set([...words, ...phrases]);
}

function train(examples) {
  return Object.fromEntries(Object.entries(examples).map(([label, messages]) => {
    const counts = new Map();
    let total = 0;
    for (const message of messages) {
      for (const feature of features(message)) {
        counts.set(feature, (counts.get(feature) ?? 0) + 1);
        total++;
      }
    }
    return [label, { counts, total }];
  }));
}

const model = train(training);
const vocabulary = new Set([...model.delivery.counts.keys(), ...model.other.counts.keys()]);

export function deliveryScore(sentence) {
  const known = [...features(sentence.replace(datePattern, 'date'))].filter((word) => vocabulary.has(word));
  const score = ({ counts, total }) => known.reduce((sum, word) =>
    sum + Math.log(((counts.get(word) ?? 0) + 1) / (total + vocabulary.size)), 0);
  return 1 / (1 + Math.exp(score(model.other) - score(model.delivery)));
}

function readDate(text, year) {
  if (/^\d{4}-/.test(text)) return dayNumber(text);
  const tokens = text.toLowerCase().split(/[\s,]+/);
  const hebrew = /^\d/.test(text);
  const [month, date, explicitYear] = hebrew ? [tokens[1].replace(/^ב/, ''), tokens[0], tokens[2]] : tokens;
  const names = hebrew ? hebrewMonths : months;
  const monthNumber = names.findIndex((name) => name.toLowerCase() === month) + 1;
  return dayNumber(`${explicitYear ?? year}-${String(monthNumber).padStart(2, '0')}-${date.padStart(2, '0')}`);
}

const deliverySubject = /\b(?:data(?:set)?|export|files?|deliver(?:y|ed)?|arrive|ship(?:ment)?|send|handoff|eta)\b/i;
const hebrewDelivery = /(?:^|[^\p{L}])(?:ה?(?:משלוח|אספקה)|יסופקו?|תסופק|יגיעו?|תגיע|נשלח|נמסור|נספק)(?!\p{L})/u;
const hebrewNonDelivery = /חשבונית|הצעת מחיר|פגישה|דוח סטטוס/u;
const uncertain = /\b(?:if|might|may|could|tentative|unconfirmed|unchanged|not|previously|arrived|received)\b|\?|(?:^|[^\p{L}])(?:אולי|ייתכן|יתכן|משוער|אם|לא|טרם)(?!\p{L})/iu;

export function extractDelivery(message, plan) {
  const sentences = message.match(/[^.!?\n]+[.!?]?/g) ?? [];
  const candidates = sentences.map((line) => line.trim()).filter((line) =>
    (hebrewDelivery.test(line) && !hebrewNonDelivery.test(line))
    || (deliverySubject.test(line) && deliveryScore(line) >= 0.75));
  const dated = candidates.flatMap((quote) =>
    [...quote.matchAll(datePattern)].map(([text]) => ({ quote, text })));
  if (dated.length !== 1 || uncertain.test(dated[0].quote.replace(datePattern, ''))) return null;

  const { quote, text } = dated[0];
  try {
    const supplier = plan.tasks.find(({ id }) => id === plan.supplierTaskId);
    const day = readDate(text, supplier.earliest.slice(0, 4));
    if (!plan.calendarStart || (day >= dayNumber(plan.calendarStart) && day <= dayNumber(plan.calendarEnd))) {
      return { quote, day };
    }
  } catch {
    // An invalid calendar date needs a human check.
  }
  return null;
}

export function analyzeMessage(message, plan, calendar = defaultCalendar) {
  const baseline = schedule(plan, {}, calendar);
  const evidence = extractDelivery(message, plan);
  if (!evidence) return { status: 'review', forecast: baseline, evidence };

  let forecast;
  try {
    forecast = schedule(plan, { [plan.supplierTaskId]: isoDate(evidence.day) }, calendar);
  } catch {
    return { status: 'review', forecast: baseline, evidence: null };
  }
  const planned = baseline.get(plan.launchId).end;
  const projected = forecast.get(plan.launchId).end;
  const delay = projected < planned ? -calendar.count(projected + 1, planned) : calendar.count(planned + 1, projected);
  return { status: delay > 0 ? 'risk' : 'on-track', forecast, evidence, delay };
}
