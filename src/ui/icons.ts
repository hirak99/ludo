const paths: Record<string, string> = {
  new: 'M12 4v16M4 12h16',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  load: 'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4v6h4V4zM13 14v6h4v-6z',
  undo: 'M9 4 3 10l6 6M3 10h11q7 0 7 9',
  redo: 'M15 4l6 6-6 6m6-6H10q-7 0-7 9',
  hint: 'M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8zM10 21h4',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.1',
  share: 'M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8.6 10.5l6.8-4M8.6 13.5l6.8 4',
  pause: 'M8 5v14M16 5v14',
  resume: 'M6 4v16l13-8z',
}
export const icon = (key: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
