// What the map's key has switched off (the panel's lists: click an item to hide or show it): 'f<n>' a fuel of
// econ.js FUEL, 'v<n>' a voltage class of grid.js KV_CLASS. `ver` changes with every change, for the layers' caches.
export const hidden = new Set();
export const flt = { ver: 0 };
export const isHidden = k => hidden.has(k);
export function setHidden(keys, on) { for (const k of keys) on ? hidden.add(k) : hidden.delete(k); flt.ver++; }
