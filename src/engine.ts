/**
 * Pure TypeScript 1:1 Physical-Millimeter 4-Cut Photo Booth Strip (50 x 150 mm / 2 x 6 in) &
 * Instax Mini Instant Photo Card (54 x 86 mm) Printable Sheet PDF Engine
 * (100% browser-side, zero uploads, zero external PDF dependencies).
 *
 * Exact physical formats:
 *  - strip4   50.0 x 150.0 mm (2 x 6 in) : Life4Cuts / 인생네컷 / 4カット / 人生四格 4-Cut Photo Booth Strip
 *                                          (4-up on A4/US Letter, or exact 2-up on 4x6" 101.6x152.4 mm photo paper!)
 *  - instax   54.0 x 86.0 mm             : Instax Mini / チェキ風 / 拍立得 Instant Photo Card
 *                                          (9-up on A4/US Letter, or 2-up on 4x6" photo paper!)
 *
 * Outputs:
 *  - Exact 1:1 physical-millimeter A4, US Letter, or 4x6" (101.6x152.4 mm) Photo Paper PDF with hairline crop marks
 *    and a 50 mm physical scale calibration bar
 *  - Full ZIP: 1:1 printable PDF + 300 DPI individual 4-cut strip PNGs (3 unique 4-expression strips from a 12-expression cast!)
 *    and/or 300 DPI Instax Mini card PNGs
 */

import { strToU8, zipSync } from "fflate";

export type StripFormatId = "strip4" | "instax";
export type StripThemeId = "midnight" | "cream" | "sakura" | "sky" | "retro" | "white";
export type StripPaperSize = "a4" | "letter" | "4x6";
export type StripFraming = "closeup" | "upper" | "full";

export interface StripFormatSpec {
  id: StripFormatId;
  wMm: number;
  hMm: number;
  label: string;
}

export const STRIP_FORMATS: Record<StripFormatId, StripFormatSpec> = {
  strip4: { id: "strip4", wMm: 50, hMm: 150, label: '50 x 150 mm (2x6" 4-Cut Strip)' },
  instax: { id: "instax", wMm: 54, hMm: 86, label: "54 x 86 mm (Instax Mini)" },
};

export interface StripConfig {
  format: StripFormatId;
  theme: StripThemeId;
  paper: StripPaperSize;
  framing: StripFraming;
  title: string;
  dateStamp: string;
  copies: number; // 1..12 for single-image mode
  showCropMarks: boolean;
  removeBg: boolean;
}

export const DEFAULT_STRIP_CONFIG: StripConfig = {
  format: "strip4",
  theme: "midnight",
  paper: "a4",
  framing: "closeup",
  title: "LANTERN MAGE",
  dateStamp: "2026.12.27",
  copies: 4,
  showCropMarks: true,
  removeBg: false,
};

interface StripPalette {
  bg: string;
  slotBg: string;
  ink: string;
  muted: string;
  border: string;
  accent?: string;
}

export const STRIP_THEMES: Record<StripThemeId, StripPalette> = {
  midnight: { bg: "#181822", slotBg: "#ecf1f9", ink: "#fafafa", muted: "#a1a1aa", border: "#2e2e3e" },
  cream: { bg: "#f9f3e6", slotBg: "#ffffff", ink: "#292524", muted: "#78716c", border: "#e7dec8" },
  sakura: { bg: "#fdf2f6", slotBg: "#ffffff", ink: "#3f2e36", muted: "#9d6b80", border: "#f5d0de" },
  sky: { bg: "#eef6ff", slotBg: "#ffffff", ink: "#1e3a5f", muted: "#64748b", border: "#bfdbfe" },
  retro: { bg: "#f4f4f5", slotBg: "#ffffff", ink: "#18181b", muted: "#52525b", border: "#18181b", accent: "#18181b" },
  white: { bg: "#ffffff", slotBg: "#f8fafc", ink: "#18181b", muted: "#71717a", border: "#e4e4e7" },
};

const PT_PER_MM = 72 / 25.4;

function stripSolidBg(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
  let r0 = 0, g0 = 0, b0 = 0, count = 0;
  for (const idx of corners) {
    if (d[idx + 3] > 200) {
      r0 += d[idx];
      g0 += d[idx + 1];
      b0 += d[idx + 2];
      count++;
    }
  }
  if (count === 0) return out;
  r0 /= count;
  g0 /= count;
  b0 /= count;
  const visited = new Uint8Array(w * h);
  const stack: number[] = [0, w - 1, (h - 1) * w, h * w - 1];
  const tolSq = 36 * 36 * 3;
  while (stack.length > 0) {
    const pos = stack.pop()!;
    if (visited[pos]) continue;
    visited[pos] = 1;
    const o = pos * 4;
    if (d[o + 3] < 20) continue;
    const dr = d[o] - r0;
    const dg = d[o + 1] - g0;
    const db = d[o + 2] - b0;
    if (dr * dr + dg * dg + db * db > tolSq) continue;
    d[o + 3] = 0;
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0 && !visited[pos - 1]) stack.push(pos - 1);
    if (x + 1 < w && !visited[pos + 1]) stack.push(pos + 1);
    if (y > 0 && !visited[pos - w]) stack.push(pos - w);
    if (y + 1 < h && !visited[pos + w]) stack.push(pos + w);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function findAlphaBounds(canvas: HTMLCanvasElement): { x: number; y: number; w: number; h: number } {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { x: 0, y: 0, w, h };
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[row + x * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCroppedIntoSlot(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  framing: StripFraming,
  slotBg: string,
  radius: number,
) {
  const bounds = findAlphaBounds(source);
  const frac = framing === "closeup" ? 0.46 : framing === "upper" ? 0.72 : 1.0;
  const cropH = bounds.h * frac;
  const targetRatio = w / h;
  const cropW = Math.min(bounds.w, Math.max(bounds.w * 0.5, cropH * targetRatio));
  const sx = bounds.x + (bounds.w - cropW) / 2;
  const sy = Math.max(0, bounds.y - bounds.h * 0.02);

  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = slotBg;
  ctx.fill();
  ctx.clip();

  const scale = Math.min((w * 0.96) / cropW, (h * 0.98) / cropH);
  const dw = cropW * scale;
  const dh = cropH * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, cropW, cropH, x + (w - dw) / 2, y + h - dh, dw, dh);
  ctx.restore();
}

/**
 * Render one 4-Cut Photo Booth Strip (50x150 mm) from up to 4 frames (repeats gracefully if fewer than 4),
 * OR one Instax Mini Instant Photo Card (54x86 mm) from frames[0].
 */
export function renderStripCanvas(
  frames: HTMLCanvasElement[],
  config: StripConfig,
  dpi = 150,
  serialLabel?: string,
): HTMLCanvasElement {
  if (frames.length === 0) throw new Error("At least one image is required");
  const spec = STRIP_FORMATS[config.format];
  const pal = STRIP_THEMES[config.theme];
  const pxPerMm = dpi / 25.4;
  const W = Math.round(spec.wMm * pxPerMm);
  const H = Math.round(spec.hMm * pxPerMm);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const prepared = frames.map((f) => (config.removeBg ? stripSolidBg(f) : f));
  const fontStack = "system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Malgun Gothic', 'Noto Sans TC', sans-serif";

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle retro film sprocket accents on "retro" theme
  if (config.theme === "retro") {
    ctx.strokeStyle = "#d4d4d8";
    ctx.lineWidth = Math.max(1, W * 0.006);
    ctx.strokeRect(W * 0.02, W * 0.02, W * 0.96, H - W * 0.04);
  }

  if (config.format === "strip4") {
    const padX = W * 0.065;
    const padTop = H * 0.022;
    const footerH = H * 0.135;
    const gap = H * 0.014;
    const slotW = W - padX * 2;
    const slotH = (H - padTop - footerH - gap * 3) / 4;
    const r = Math.max(3, W * 0.022);

    for (let i = 0; i < 4; i++) {
      const src = prepared[i % prepared.length];
      const y = padTop + i * (slotH + gap);
      drawCroppedIntoSlot(ctx, src, padX, y, slotW, slotH, config.framing, pal.slotBg, r);
    }

    // Footer title & date stamp
    const titleSize = Math.round(W * 0.068);
    const dateSize = Math.round(W * 0.046);
    ctx.textAlign = "center";
    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${titleSize}px ${fontStack}`;
    ctx.fillText((config.title.trim() || "4-CUT STRIP").slice(0, 22), W / 2, H - footerH * 0.52, W - padX * 2);

    const sub = [config.dateStamp.trim(), serialLabel].filter(Boolean).join(" · ");
    if (sub) {
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${dateSize}px ${fontStack}`;
      ctx.fillText(sub.slice(0, 28), W / 2, H - footerH * 0.22, W - padX * 2);
    }
  } else {
    // Instax Mini 54 x 86 mm instant card (authentic wide bottom chin!)
    const padX = W * 0.068;
    const padTop = H * 0.065;
    const footerH = H * 0.21;
    const slotW = W - padX * 2;
    const slotH = H - padTop - footerH;
    drawCroppedIntoSlot(ctx, prepared[0], padX, padTop, slotW, slotH, config.framing, pal.slotBg, Math.max(2, W * 0.012));

    ctx.strokeStyle = pal.border;
    ctx.lineWidth = Math.max(1, W * 0.004);
    ctx.strokeRect(padX, padTop, slotW, slotH);

    const titleSize = Math.round(W * 0.066);
    const dateSize = Math.round(W * 0.042);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${titleSize}px ${fontStack}`;
    const label = [config.title.trim() || "Instant Photo", serialLabel].filter(Boolean).join(" ");
    ctx.fillText(label.slice(0, 26), padX, H - footerH * 0.52, slotW);

    if (config.dateStamp.trim()) {
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${dateSize}px ${fontStack}`;
      ctx.fillText(config.dateStamp.trim().slice(0, 28), padX, H - footerH * 0.22, slotW);
    }
  }

  // Crisp subtle edge border
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = Math.max(1, W * 0.005);
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  return canvas;
}

export function computeStripSheetLayout(format: StripFormatId, paper: StripPaperSize) {
  const spec = STRIP_FORMATS[format];
  const pageWmm = paper === "a4" ? 210 : paper === "letter" ? 215.9 : 101.6;
  const pageHmm = paper === "a4" ? 297 : paper === "letter" ? 279.4 : 152.4;
  const is4x6 = paper === "4x6";
  const marginMm = is4x6 ? 0.5 : 8;
  const headerMm = is4x6 ? 0 : 11;
  const gapMm = is4x6 ? 0.5 : 3;
  const usableW = pageWmm - marginMm * 2;
  const usableH = pageHmm - marginMm * 2 - headerMm;
  const cols = Math.max(1, Math.floor((usableW + gapMm) / (spec.wMm + gapMm)));
  const rows = Math.max(1, Math.floor((usableH + gapMm) / (spec.hMm + gapMm)));
  return { pageWmm, pageHmm, marginMm, headerMm, gapMm, cols, rows, perPage: cols * rows, spec, is4x6 };
}

async function canvasToBytes(canvas: HTMLCanvasElement, mime: "image/png" | "image/jpeg", quality = 0.94): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas encode failed"))), mime, quality);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export interface StripItem {
  name: string;
  canvas: HTMLCanvasElement;
}

/** Group a 12-expression cast into 3 unique 4-cut strips (4 different expressions per strip!), or 12 Instax Mini cards. */
export function buildUnits(items: StripItem[], format: StripFormatId): { name: string; frames: HTMLCanvasElement[]; serial?: string }[] {
  if (items.length === 0) return [];
  if (format === "strip4" && items.length >= 4) {
    const groups: { name: string; frames: HTMLCanvasElement[]; serial?: string }[] = [];
    const totalStrips = Math.ceil(items.length / 4);
    for (let s = 0; s < totalStrips; s++) {
      const slice = items.slice(s * 4, s * 4 + 4).map((i) => i.canvas);
      groups.push({
        name: `strip-${String(s + 1).padStart(2, "0")}`,
        frames: slice,
        serial: `STRIP ${s + 1}/${totalStrips}`,
      });
    }
    return groups;
  }
  if (format === "strip4") {
    return [{ name: items[0].name, frames: items.map((i) => i.canvas) }];
  }
  return items.map((it, i) => ({
    name: it.name,
    frames: [it.canvas],
    serial: items.length > 1 ? `#${String(i + 1).padStart(2, "0")}` : undefined,
  }));
}

/** Generate exact 1:1 physical-mm A4, US Letter, or 4x6" Photo Paper PDF with crop marks & 50 mm scale bar. */
export async function generateStripPdf(items: StripItem[], config: StripConfig): Promise<Uint8Array> {
  const units = buildUnits(items, config.format);
  if (units.length === 0) throw new Error("At least one image is required");
  const layout = computeStripSheetLayout(config.format, config.paper);
  const { pageWmm, pageHmm, marginMm, headerMm, gapMm, cols, perPage, spec, is4x6 } = layout;

  const isMulti = units.length > 1;
  const totalSlots = isMulti ? units.length : Math.max(1, Math.min(12, config.copies));
  const pageCount = Math.max(1, Math.ceil(totalSlots / perPage));

  const rendered: { jpg: Uint8Array; w: number; h: number }[] = [];
  for (const unit of units) {
    const c = renderStripCanvas(unit.frames, config, 300, unit.serial);
    const jpg = await canvasToBytes(c, "image/jpeg", 0.94);
    rendered.push({ jpg, w: c.width, h: c.height });
  }

  const chunks: (Uint8Array | string)[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;
  const pushStr = (s: string) => {
    chunks.push(s);
    bytePos += s.length;
  };
  const pushBin = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  const startObj = (id: number) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("endobj\n");

  const firstImgId = 4;
  const firstPageId = firstImgId + rendered.length;
  const pageIds = Array.from({ length: pageCount }, (_, i) => firstPageId + i * 2);

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\n");
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>\n`);
  endObj();

  startObj(3);
  pushStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n");
  endObj();

  for (let i = 0; i < rendered.length; i++) {
    const img = rendered[i];
    startObj(firstImgId + i);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpg.length} >>\nstream\n`,
    );
    pushBin(img.jpg);
    pushStr("\nendstream\n");
    endObj();
  }

  const pageWpt = (pageWmm * PT_PER_MM).toFixed(2);
  const pageHpt = (pageHmm * PT_PER_MM).toFixed(2);
  const safeAscii = (s: string) => s.replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, "");

  for (let p = 0; p < pageCount; p++) {
    const pageId = pageIds[p];
    const contentId = pageId + 1;
    const ops: string[] = [];

    if (!is4x6) {
      const titleStr = safeAscii(
        `Almighty 1:1 Photo Strip Sheet | ${spec.wMm}x${spec.hMm} mm | Print at 100% Actual Size (${p + 1}/${pageCount})`,
      );
      const topYpt = (pageHmm - marginMm - 3.5) * PT_PER_MM;
      ops.push("BT /F1 8.5 Tf 0.15 0.15 0.15 rg");
      ops.push(`${(marginMm * PT_PER_MM).toFixed(2)} ${topYpt.toFixed(2)} Td (${titleStr}) Tj ET`);

      const barWpt = 50 * PT_PER_MM;
      const barXpt = (pageWmm - marginMm - 50) * PT_PER_MM;
      const barYpt = (pageHmm - marginMm - 5) * PT_PER_MM;
      ops.push("0.1 0.1 0.1 RG 0.8 w");
      ops.push(`${barXpt.toFixed(2)} ${barYpt.toFixed(2)} m ${(barXpt + barWpt).toFixed(2)} ${barYpt.toFixed(2)} l S`);
      ops.push(`${barXpt.toFixed(2)} ${(barYpt - 2.2).toFixed(2)} m ${barXpt.toFixed(2)} ${(barYpt + 2.2).toFixed(2)} l S`);
      ops.push(`${(barXpt + barWpt).toFixed(2)} ${(barYpt - 2.2).toFixed(2)} m ${(barXpt + barWpt).toFixed(2)} ${(barYpt + 2.2).toFixed(2)} l S`);
      ops.push(`BT /F1 6.5 Tf 0.25 0.25 0.25 rg ${(barXpt + barWpt / 2 - 26).toFixed(2)} ${(barYpt + 3.2).toFixed(2)} Td (50 mm scale check) Tj ET`);
    }

    const startIdx = p * perPage;
    const endIdx = Math.min(totalSlots, startIdx + perPage);
    const usedImgs = new Set<number>();
    const gridWmm = cols * spec.wMm + (cols - 1) * gapMm;
    const gridHmm = Math.ceil((endIdx - startIdx) / cols) * spec.hMm + Math.max(0, Math.ceil((endIdx - startIdx) / cols) - 1) * gapMm;
    const startXmm = (pageWmm - gridWmm) / 2;
    const startTopMm = is4x6 ? (pageHmm - gridHmm) / 2 : marginMm + headerMm;
    const wPt = spec.wMm * PT_PER_MM;
    const hPt = spec.hMm * PT_PER_MM;

    for (let idx = startIdx; idx < endIdx; idx++) {
      const slot = idx - startIdx;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const xMm = startXmm + col * (spec.wMm + gapMm);
      const topMm = startTopMm + row * (spec.hMm + gapMm);
      const yMm = pageHmm - topMm - spec.hMm;

      const xPt = xMm * PT_PER_MM;
      const yPt = yMm * PT_PER_MM;
      const imgIdx = isMulti ? idx : 0;
      usedImgs.add(imgIdx);
      ops.push(`q ${wPt.toFixed(2)} 0 0 ${hPt.toFixed(2)} ${xPt.toFixed(2)} ${yPt.toFixed(2)} cm /Im${imgIdx} Do Q`);

      if (config.showCropMarks && !is4x6) {
        const m = 4;
        ops.push("0.35 0.35 0.35 RG 0.45 w");
        ops.push(`${xPt.toFixed(2)} ${yPt.toFixed(2)} ${wPt.toFixed(2)} ${hPt.toFixed(2)} re S`);
        for (const [cx, cy, dx, dy] of [
          [xPt, yPt, -1, -1],
          [xPt + wPt, yPt, 1, -1],
          [xPt, yPt + hPt, -1, 1],
          [xPt + wPt, yPt + hPt, 1, 1],
        ]) {
          ops.push(`${cx.toFixed(2)} ${cy.toFixed(2)} m ${(cx + dx * m).toFixed(2)} ${cy.toFixed(2)} l S`);
          ops.push(`${cx.toFixed(2)} ${cy.toFixed(2)} m ${cx.toFixed(2)} ${(cy + dy * m).toFixed(2)} l S`);
        }
      }
    }

    const contentStr = ops.join("\n") + "\n";
    const xobjDict = Array.from(usedImgs).map((i) => `/Im${i} ${firstImgId + i} 0 R`).join(" ");

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWpt} ${pageHpt}] /Resources << /Font << /F1 3 0 R >> /XObject << ${xobjDict} >> >> /Contents ${contentId} 0 R >>\n`,
    );
    endObj();

    startObj(contentId);
    pushStr(`<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream\n`);
    endObj();
  }

  const xrefPos = bytePos;
  const totalObjs = firstPageId + pageCount * 2;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(bytePos);
  let cursor = 0;
  for (const ch of chunks) {
    if (typeof ch === "string") {
      for (let i = 0; i < ch.length; i++) out[cursor++] = ch.charCodeAt(i);
    } else {
      out.set(ch, cursor);
      cursor += ch.length;
    }
  }
  return out;
}

/** Package 1:1 printable PDF + all 300 DPI individual strip & Instax PNGs into one ZIP. */
export async function buildStripZip(
  items: StripItem[],
  config: StripConfig,
  stem = "photo-strips",
): Promise<{ bytes: Uint8Array; fileCount: number }> {
  const safe = (stem.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || "photo-strips").slice(0, 36);
  const spec = STRIP_FORMATS[config.format];
  const units = buildUnits(items, config.format);
  const pdfBytes = await generateStripPdf(items, config);

  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    [`01-${safe}-${spec.id}-${config.paper}-1to1.pdf`]: [pdfBytes, { level: 0 }],
  };

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const num = String(i + 1).padStart(2, "0");
    const slug = (unit.name.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || `item-${num}`).slice(0, 28);
    const c = renderStripCanvas(unit.frames, config, 300, unit.serial);
    const png = await canvasToBytes(c, "image/png");
    files[`prints-300dpi/${num}-${slug}-${spec.id}.png`] = [png, { level: 0 }];
  }

  const readme = [
    `Almighty 1:1 4-Cut Photo Booth Strip & Instax Mini Pack (${safe})`,
    `================================================================`,
    `Format: ${spec.label}`,
    `Paper size: ${config.paper.toUpperCase()}`,
    `Unique pieces: ${units.length}`,
    ``,
    `PRINTING TIPS:`,
    `  - Print 01-${safe}-${spec.id}-${config.paper}-1to1.pdf at 100% Actual Size on 200-260 gsm gloss/satin photo paper.`,
    `  - For drugstore / convenience store photo kiosks (L-size / 4x6"), choose the 4x6" paper option: two exact 2x6" 4-cut strips fit side by side with zero waste!`,
  ].join("\n");

  files["README.txt"] = strToU8(readme);
  return { bytes: zipSync(files), fileCount: Object.keys(files).length };
}
