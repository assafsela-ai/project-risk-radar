export const scenario = {
  calendarStart: '2026-03-09',
  calendarEnd: '2026-03-31',
  launchId: 'launch',
  supplierTaskId: 'delivery',
  tasks: [
    {
      id: 'checklist', name: 'Launch checklist', owner: 'Release team',
      earliest: '2026-03-09', duration: 3, after: [],
    },
    {
      id: 'delivery', name: 'Migration data', owner: 'Supplier',
      earliest: '2026-03-09', duration: 0, after: [],
    },
    {
      id: 'testing', name: 'Acceptance testing', owner: 'QA team · 2 workdays',
      earliest: '2026-03-11', duration: 2, after: [{ id: 'delivery', lag: 1 }],
    },
    {
      id: 'launch', name: 'Launch', owner: 'Project milestone',
      earliest: '2026-03-12', duration: 0,
      after: [{ id: 'testing', lag: 0 }, { id: 'checklist', lag: 0 }],
    },
  ],
};

export const samples = {
  delay: 'Quick update: the migration data will now arrive on Thursday, March 12. We had to rerun the export.',
  buffer: 'The migration data will now arrive on Tuesday, March 10. The export took an extra day.',
};
