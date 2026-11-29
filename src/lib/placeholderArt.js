// with { type: 'json' } lets Node.js import it too: the Playwright tests use this file.
import rules from '../data/placeholderArt.json' with { type: 'json' }
import { normalizeText } from './productSearch.js'

// The drawing for a product without a photo (ProductDrawing.jsx). A drawing must never mislead,
// so it comes from what the name says the product is, not from its category: rice in the
// "tea, coffee and grains" category gets a sack, never a tea cup. Product names start with what
// the product is ("رز ابو كاس", "حليب المراعي"), so only the first word, or the first two words
// ("حليب اطفال"), are compared with placeholderArt.json. The first rule that matches wins; a
// name that matches none gets a plain box.
const RULES = rules.map(({ art, words }) => ({
  art,
  words: new Set(words.map((word) => normalizeText(word))),
}))

export const DEFAULT_ART = 'box'

export function getPlaceholderArt(name) {
  const words = normalizeText(name).split(' ')
  const starts = [words.slice(0, 2).join(' '), words[0]]
  for (const rule of RULES) {
    if (starts.some((start) => rule.words.has(start))) return rule.art
  }
  return DEFAULT_ART
}
