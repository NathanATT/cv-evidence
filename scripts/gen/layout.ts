/** A tiny positioned-text layout used by every template; renderers draw the same runs to PDF or image. */
export interface Run {
  page: number;
  x: number;
  y: number; // distance from the top of the page, in points
  size: number;
  bold: boolean;
  text: string;
}

export type Measure = (text: string, size: number, bold: boolean) => number;

export const PAGE_W = 595.28;
export const PAGE_H = 841.89;
const BOTTOM = PAGE_H - 50;

export class Layout {
  runs: Run[] = [];
  pageCount = 1;
  constructor(readonly measure: Measure) {}
  add(run: Run) {
    this.runs.push(run);
    this.pageCount = Math.max(this.pageCount, run.page);
  }
  wrap(text: string, width: number, size: number, bold = false): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && this.measure(next, size, bold) > width) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }
}

export interface LineOpts {
  size?: number;
  bold?: boolean;
  dx?: number;
}

/** A column with a vertical cursor. Breaks to a new page when it runs out of room (unless pinned). */
export class Flow {
  y: number;
  page: number;
  constructor(
    readonly layout: Layout,
    readonly x: number,
    readonly width: number,
    y0 = 60,
    page = 1,
    readonly pinned = false,
  ) {
    this.y = y0;
    this.page = page;
  }
  private room(h: number) {
    if (!this.pinned && this.y + h > BOTTOM) {
      this.page++;
      this.y = 60;
    }
  }
  line(text: string, o: LineOpts = {}) {
    const size = o.size ?? 10;
    this.room(size * 1.5);
    this.layout.add({ page: this.page, x: this.x + (o.dx ?? 0), y: this.y, size, bold: o.bold ?? false, text });
    this.y += size * 1.5;
  }
  para(text: string, o: LineOpts = {}) {
    const size = o.size ?? 10;
    for (const l of this.layout.wrap(text, this.width - (o.dx ?? 0), size, o.bold)) this.line(l, o);
  }
  kv(label: string, value: string, labelWidth = 130, size = 10) {
    this.room(size * 1.5);
    this.layout.add({ page: this.page, x: this.x, y: this.y, size, bold: false, text: label });
    this.layout.add({ page: this.page, x: this.x + labelWidth, y: this.y, size, bold: false, text: `: ${value}` });
    this.y += size * 1.5;
  }
  heading(text: string, size = 11) {
    this.gap(6);
    this.line(text, { size, bold: true });
    this.gap(2);
  }
  gap(h: number) {
    this.y += h;
  }
  newPage() {
    this.page++;
    this.y = 60;
  }
}
