const HOUR = 3600;
const DAY = 86400;

export function createLimiter({ perAddressPerHour, perDay, clock, load, save }) {
  let state = load() ?? { grants: [], seq: 0, total: 0 };

  function take(address) {
    const now = clock();
    const grants = state.grants.filter((g) => g.at > now - DAY);
    if (grants.length >= perDay) {
      return { ok: false, status: 429, error: "The demo has handed out all of today's test funds. The recorded runs are on the Agreements page." };
    }
    if (grants.filter((g) => g.address === address && g.at > now - HOUR).length >= perAddressPerHour) {
      return { ok: false, status: 429, error: "This address has started several runs in the last hour. Try again later, or open a recorded run on the Agreements page." };
    }
    const ticket = state.seq + 1;
    state = { grants: [...grants, { ticket, at: now, address }], seq: ticket, total: state.total + 1 };
    save(state);
    return { ok: true, ticket };
  }

  function giveBack(ticket) {
    state = { ...state, grants: state.grants.filter((g) => g.ticket !== ticket), total: state.total - 1 };
    save(state);
  }

  return { take, giveBack, count: () => state.total };
}
