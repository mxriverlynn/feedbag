// An in-memory stand-in for chrome.storage.local with the same get/set/remove shape.
export function memoryStorage({ failSetWhen = () => false } = {}) {
  const data = new Map();
  return {
    data,
    async get(keys) {
      const list = keys === null ? [...data.keys()] : [].concat(keys);
      return Object.fromEntries(list.filter((k) => data.has(k)).map((k) => [k, structuredClone(data.get(k))]));
    },
    async set(items) {
      if (failSetWhen(items)) throw new Error("QUOTA_BYTES quota exceeded");
      for (const [k, v] of Object.entries(items)) data.set(k, structuredClone(v));
    },
    async remove(keys) {
      for (const k of [].concat(keys)) data.delete(k);
    },
  };
}
