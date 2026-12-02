// The short code of a shared job (tideline.fr/?job=CODE), worked out from the ad's address.
// The browser and the server compute the same code, so "Copy link" can copy at once, on the
// click itself, while the server saves the job in the background.
// (cyrb53: a small, fast, well-spread hash; 10 characters are plenty for job links.)
export function shareId(text = '') {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0)
  return n.toString(36).padStart(10, '0').slice(-10)
}
