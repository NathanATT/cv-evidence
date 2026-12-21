/**
 * Approximate substring search for evidence quotes.
 *
 * Both strings are compared in a normalised form (case-folded, whitespace collapsed)
 * while keeping a map back to offsets in the original page text, so a verified quote
 * can be highlighted exactly where it sits.
 */

interface Normalised {
  text: string;
  /** map[i] = offset in the original string of normalised char i */
  map: number[];
}

export function normaliseWithMap(src: string): Normalised {
  let text = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      if (!lastWasSpace) {
        text += " ";
        map.push(i);
        lastWasSpace = true;
      }
      continue;
    }
    const folded = ch
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    for (const f of folded) {
      text += f;
      map.push(i);
    }
    lastWasSpace = false;
  }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1);
    map.pop();
  }
  return { text, map };
}

export interface Match {
  score: number; // 1 - editDistance / quoteLength, in [0, 1]
  start: number; // offset in original text
  end: number; // exclusive offset in original text
}

/**
 * Best approximate occurrence of `quote` inside `text` (semi-global Levenshtein,
 * a.k.a. Sellers' algorithm). O(|quote| * |text|), fine for CV-sized pages.
 */
export function findQuote(quote: string, text: string): Match | null {
  const q = normaliseWithMap(quote).text;
  const t = normaliseWithMap(text);
  if (q.length === 0 || t.text.length === 0) return null;

  const exact = t.text.indexOf(q);
  if (exact >= 0) return { score: 1, start: t.map[exact], end: t.map[exact + q.length - 1] + 1 };

  const m = q.length;
  const n = t.text.length;
  // prev[i] = cost of matching q[0..i) ending at the current text column; startOf tracks where it began
  let prev = new Array<number>(m + 1);
  let prevStart = new Array<number>(m + 1);
  for (let i = 0; i <= m; i++) {
    prev[i] = i;
    prevStart[i] = 0;
  }
  let best = { cost: m, start: 0, end: 0 };
  for (let j = 1; j <= n; j++) {
    const cur = new Array<number>(m + 1);
    const curStart = new Array<number>(m + 1);
    cur[0] = 0;
    curStart[0] = j; // a match may start at any text position
    const tc = t.text[j - 1];
    for (let i = 1; i <= m; i++) {
      const sub = prev[i - 1] + (q[i - 1] === tc ? 0 : 1);
      const del = prev[i] + 1; // skip a text char
      const ins = cur[i - 1] + 1; // skip a quote char
      if (sub <= del && sub <= ins) {
        cur[i] = sub;
        curStart[i] = prevStart[i - 1];
      } else if (del <= ins) {
        cur[i] = del;
        curStart[i] = prevStart[i];
      } else {
        cur[i] = ins;
        curStart[i] = curStart[i - 1];
      }
    }
    if (cur[m] < best.cost) best = { cost: cur[m], start: curStart[m], end: j };
    prev = cur;
    prevStart = curStart;
  }
  if (best.end <= best.start) return null;
  return {
    score: Math.max(0, 1 - best.cost / m),
    start: t.map[best.start],
    end: t.map[best.end - 1] + 1,
  };
}

/** Plain Levenshtein similarity of two short strings, in [0, 1]. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
