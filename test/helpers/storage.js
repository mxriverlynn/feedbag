// An in-memory stand-in for chrome.storage.local with the same get/set/remove shape. Like the real API, every call
// yields before it completes, so read-then-write races show up in tests the way they do in Chrome.
const yieldTurn = () => new Promise((resolve) => setImmediate(resolve));

export function memoryStorage({ failSetWhen = () => false } = {}) {
  const data = new Map();
  return {
    data,
    async get(keys) {
      await yieldTurn();
      const list = keys === null ? [...data.keys()] : [].concat(keys);
      return Object.fromEntries(list.filter((k) => data.has(k)).map((k) => [k, structuredClone(data.get(k))]));
    },
    async set(items) {
      await yieldTurn();
      if (failSetWhen(items)) throw new Error("QUOTA_BYTES quota exceeded");
      for (const [k, v] of Object.entries(items)) data.set(k, structuredClone(v));
    },
    async remove(keys) {
      await yieldTurn();
      for (const k of [].concat(keys)) data.delete(k);
    },
  };
}
