let tail = Promise.resolve();

export function oneAtATime(work) {
  const run = tail.then(work, work);
  tail = run.catch(() => {});
  return run;
}
