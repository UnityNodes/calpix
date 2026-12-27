export function createGate({ perMinute, answersKept, clock }) {
  const windowMs = 60_000;
  const attempts = new Map();
  const answers = new Map();

  function tooMany(address) {
    const since = clock() - windowMs;
    for (const [key, times] of attempts) {
      const recent = times.filter((at) => at > since);
      if (recent.length) attempts.set(key, recent);
      else attempts.delete(key);
    }
    const mine = attempts.get(address) ?? [];
    if (mine.length >= perMinute) return true;
    attempts.set(address, [...mine, clock()]);
    return false;
  }

  async function once(key, work) {
    if (!answers.has(key)) {
      answers.set(key, work());
      while (answers.size > answersKept) answers.delete(answers.keys().next().value);
    }
    const mine = answers.get(key);
    try {
      const answer = await mine;
      if (answer.status !== 200 && answers.get(key) === mine) answers.delete(key);
      return answer;
    } catch (e) {
      if (answers.get(key) === mine) answers.delete(key);
      throw e;
    }
  }

  return { tooMany, once };
}
