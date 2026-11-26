import { dayNumber, schedule } from './engine.js';

const idPattern = /^[A-Za-z0-9_-]{1,60}$/;
const maxTasks = 200;
export const maxFileBytes = 256 * 1024;

function readRows(source, separator) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let rowLine = 1;

  function endField() {
    row.push(field.trim());
    field = '';
    closed = false;
  }

  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        field += char;
        if (char === '\n') line++;
      }
    } else if (char === separator) {
      endField();
    } else if (char === '\n') {
      endField();
      if (row.some(Boolean)) rows.push({ line: rowLine, cells: row });
      row = [];
      rowLine = ++line;
    } else if (char === '"' && !closed && field === '') {
      quoted = true;
    } else if (closed || char === '"') {
      throw new Error(`Line ${line}: check the quotation marks around this field.`);
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error(`Line ${rowLine}: a quoted field is missing its closing quote.`);
  return rows;
}

function workdays(value, label) {
  if (!/^\d+$/.test(value) || Number(value) > 10_000) {
    throw new Error(`${label} must be a whole number from 0 to 10,000.`);
  }
  return Number(value);
}

export function parseProjectCsv(csv, calendar) {
  const source = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  const headerLine = source.split('\n').find((line) => line.trim()) ?? '';
  const separator = headerLine.includes(',') ? ',' : ';';
  const [header, ...rows] = readRows(source, separator);
  if (!header || !rows.length) throw new Error('Add a header and at least one task to the CSV.');
  if (rows.length > maxTasks) throw new Error(`Use at most ${maxTasks} tasks in one CSV.`);

  const columns = header.cells.map((name) => name.toLowerCase());
  if (new Set(columns).size !== columns.length) throw new Error('Give each CSV column a unique name.');
  const missing = ['id', 'name', 'earliest', 'duration', 'role'].filter((name) => !columns.includes(name));
  if (missing.length) throw new Error(`Add the missing column(s): ${missing.join(', ')}.`);

  const ids = new Set();
  const roles = {};
  const tasks = rows.map(({ line, cells }) => {
    const cell = (name) => cells[columns.indexOf(name)] ?? '';
    const id = cell('id');
    const name = cell('name');
    const earliest = cell('earliest');
    const role = cell('role').toLowerCase();
    if (cells.length !== columns.length) throw new Error(`Line ${line}: expected ${columns.length} columns, found ${cells.length}.`);
    if (!idPattern.test(id)) throw new Error(`Line ${line}: use letters, numbers, hyphens, or underscores in id.`);
    if (ids.has(id)) throw new Error(`Line ${line}: task id "${id}" is already in use.`);
    ids.add(id);
    if (!name) throw new Error(`Line ${line}: enter a task name.`);
    try {
      dayNumber(earliest);
    } catch {
      throw new Error(`Line ${line}: enter a valid earliest date in YYYY-MM-DD format.`);
    }

    const duration = workdays(cell('duration'), `Line ${line}: duration`);
    if (role) {
      if (role !== 'supplier' && role !== 'launch') throw new Error(`Line ${line}: role must be supplier, launch, or blank.`);
      if (roles[role]) throw new Error(`Line ${line}: mark exactly one task as ${role}.`);
      if (duration !== 0) throw new Error(`Line ${line}: set the ${role} milestone's duration to 0.`);
      roles[role] = id;
    }

    const after = cell('depends_on') ? cell('depends_on').split('|').map((dependency) => {
      const [predecessor, lag = '0', extra] = dependency.trim().split(':');
      if (extra !== undefined || !idPattern.test(predecessor)) {
        throw new Error(`Line ${line}: use task-id or task-id:lag for each dependency.`);
      }
      return { id: predecessor, lag: workdays(lag, `Line ${line}: dependency lag`) };
    }) : [];

    return { id, name, earliest, duration, after, owner: cell('owner') };
  });

  if (!roles.supplier || !roles.launch) throw new Error('Mark one row as supplier and one row as launch in the role column.');
  const plan = { tasks, launchId: roles.launch, supplierTaskId: roles.supplier };
  schedule(plan, {}, calendar);
  return plan;
}
