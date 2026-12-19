import { HAU_COLLEGES } from "@/lib/constants";
import { SEED_TAP_STUDENTS } from "@/lib/db";
import type { HauCollege } from "@/types";

export interface HauScanVerificationSuccess {
  accepted: true;
  studentName: string;
  studentNumber: string | null;
  collegeCode: HauCollege | null;
  collegeName: string | null;
  portraitDataUrl: string;
  cardPreviewDataUrl: string;
  rawOcrText: string;
  matchedSeedId: string | null;
}

export interface HauScanVerificationFailure {
  accepted: false;
  title: string;
  reason: string;
  failedChecks: string[];
}

export type HauCameraScanResult =
  | HauScanVerificationSuccess
  | HauScanVerificationFailure;

const CARD_WIDTH = 540;
const CARD_HEIGHT = 860;
const CARD_ASPECT = 54 / 86;
const ANALYSIS_WIDTH = 270;
const ANALYSIS_HEIGHT = 430;
const OCR_TIMEOUT_MS = 20000;

interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0.0001) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

function getLuma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isGoldPixel(r: number, g: number, b: number, hsv: HsvColor): boolean {
  return (
    hsv.h >= 15 &&
    hsv.h <= 58 &&
    hsv.s >= 0.14 &&
    hsv.v >= 0.18 &&
    hsv.v <= 0.94 &&
    r > g &&
    g > b &&
    r - b >= 14
  );
}

function isMaroonPixel(
  r: number,
  g: number,
  b: number,
  hsv: HsvColor
): boolean {
  return (
    (hsv.h <= 28 || hsv.h >= 320) &&
    hsv.s >= 0.15 &&
    hsv.v >= 0.07 &&
    hsv.v <= 0.68 &&
    r > g * 1.14 &&
    r > b * 1.08
  );
}

interface VisualCheckResult {
  passed: boolean;
  failedChecks: string[];
}

function analyzeHauCardVisuals(cardCanvas: HTMLCanvasElement): VisualCheckResult {
  const analysisCanvas = document.createElement("canvas");
  analysisCanvas.width = ANALYSIS_WIDTH;
  analysisCanvas.height = ANALYSIS_HEIGHT;
  const ctx = analysisCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      passed: false,
      failedChecks: ["Unable to analyze image pixels in this browser."],
    };
  }

  ctx.drawImage(cardCanvas, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const { data } = ctx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);

  const pixelAt = (x: number, y: number): [number, number, number] => {
    const idx = (y * ANALYSIS_WIDTH + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };

  // 1. Top Gold/Ochre Header Banner (y: 0.015..0.14)
  const topY0 = Math.floor(ANALYSIS_HEIGHT * 0.015);
  const topY1 = Math.floor(ANALYSIS_HEIGHT * 0.14);
  let topTotal = 0;
  let topGold = 0;
  let leftTotal = 0;
  let leftGold = 0;
  let rightTotal = 0;
  let rightGold = 0;

  for (let y = topY0; y < topY1; y++) {
    for (let x = 0; x < ANALYSIS_WIDTH; x++) {
      const nx = x / ANALYSIS_WIDTH;
      const [r, g, b] = pixelAt(x, y);
      const gold = isGoldPixel(r, g, b, rgbToHsv(r, g, b));

      if (nx >= 0.03 && nx <= 0.97) {
        topTotal++;
        if (gold) topGold++;
      }
      if (nx >= 0.03 && nx <= 0.24) {
        leftTotal++;
        if (gold) leftGold++;
      }
      if (nx >= 0.68 && nx <= 0.97) {
        rightTotal++;
        if (gold) rightGold++;
      }
    }
  }

  const topGoldRatio = topTotal > 0 ? topGold / topTotal : 0;
  const leftGoldRatio = leftTotal > 0 ? leftGold / leftTotal : 0;
  const rightGoldRatio = rightTotal > 0 ? rightGold / rightTotal : 0;

  // 2. Bottom HAU Maroon College Bar (y: 0.87..0.975)
  const botY0 = Math.floor(ANALYSIS_HEIGHT * 0.87);
  const botY1 = Math.floor(ANALYSIS_HEIGHT * 0.975);
  let botTotal = 0;
  let botMaroon = 0;
  let botLeftTotal = 0;
  let botLeftMaroon = 0;
  let botRightTotal = 0;
  let botRightMaroon = 0;
  let botLumaSum = 0;

  for (let y = botY0; y < botY1; y++) {
    for (let x = 0; x < ANALYSIS_WIDTH; x++) {
      const nx = x / ANALYSIS_WIDTH;
      if (nx < 0.04 || nx > 0.96) continue;
      const [r, g, b] = pixelAt(x, y);
      const maroon = isMaroonPixel(r, g, b, rgbToHsv(r, g, b));
      botLumaSum += getLuma(r, g, b) / 255;
      botTotal++;
      if (maroon) botMaroon++;

      if (nx <= 0.48) {
        botLeftTotal++;
        if (maroon) botLeftMaroon++;
      } else if (nx >= 0.52) {
        botRightTotal++;
        if (maroon) botRightMaroon++;
      }
    }
  }

  const botMaroonRatio = botTotal > 0 ? botMaroon / botTotal : 0;
  const botLeftMaroonRatio = botLeftTotal > 0 ? botLeftMaroon / botLeftTotal : 0;
  const botRightMaroonRatio =
    botRightTotal > 0 ? botRightMaroon / botRightTotal : 0;
  const avgMaroonLuma = botTotal > 0 ? botLumaSum / botTotal : 0;

  // 3. Clean Light/White Card Body (side margins + lower whitespace)
  const bodyY0 = Math.floor(ANALYSIS_HEIGHT * 0.16);
  const bodyY1 = Math.floor(ANALYSIS_HEIGHT * 0.85);
  let bodyTotal = 0;
  let whiteBodyCount = 0;
  let bodySatSum = 0;
  let bodyLumaSum = 0;

  for (let y = bodyY0; y < bodyY1; y++) {
    const ny = y / ANALYSIS_HEIGHT;
    for (let x = 0; x < ANALYSIS_WIDTH; x++) {
      const nx = x / ANALYSIS_WIDTH;
      const inSideMargin =
        (nx >= 0.03 && nx <= 0.15) || (nx >= 0.85 && nx <= 0.97);
      const inLowerWhitespace = ny >= 0.72 && ny <= 0.85;
      if (!inSideMargin && !inLowerWhitespace) continue;

      const [r, g, b] = pixelAt(x, y);
      const hsv = rgbToHsv(r, g, b);
      const luma = getLuma(r, g, b) / 255;
      bodyTotal++;
      bodySatSum += hsv.s;
      bodyLumaSum += luma;
      if (luma >= 0.48 && hsv.s <= 0.24) {
        whiteBodyCount++;
      }
    }
  }

  const whiteBodyRatio = bodyTotal > 0 ? whiteBodyCount / bodyTotal : 0;
  const avgBodySat = bodyTotal > 0 ? bodySatSum / bodyTotal : 1;
  const avgBodyLuma = bodyTotal > 0 ? bodyLumaSum / bodyTotal : 0;

  // 4. Centered ID Portrait Box Texture (x: 0.20..0.80, y: 0.18..0.54)
  const px0 = Math.floor(ANALYSIS_WIDTH * 0.2);
  const px1 = Math.floor(ANALYSIS_WIDTH * 0.8);
  const py0 = Math.floor(ANALYSIS_HEIGHT * 0.18);
  const py1 = Math.floor(ANALYSIS_HEIGHT * 0.54);
  let pCount = 0;
  let pSum = 0;
  let pSqSum = 0;

  for (let y = py0; y < py1; y++) {
    for (let x = px0; x < px1; x++) {
      const [r, g, b] = pixelAt(x, y);
      const luma = getLuma(r, g, b);
      pCount++;
      pSum += luma;
      pSqSum += luma * luma;
    }
  }

  const pMean = pCount > 0 ? pSum / pCount : 0;
  const pVariance = pCount > 0 ? Math.max(0, pSqSum / pCount - pMean * pMean) : 0;
  const photoStdDev = Math.sqrt(pVariance);

  // 5. Name & Student Number Ink Band (x: 0.08..0.92, y: 0.55..0.74)
  const ix0 = Math.floor(ANALYSIS_WIDTH * 0.08);
  const ix1 = Math.floor(ANALYSIS_WIDTH * 0.92);
  const iy0 = Math.floor(ANALYSIS_HEIGHT * 0.55);
  const iy1 = Math.floor(ANALYSIS_HEIGHT * 0.74);
  let inkTotal = 0;
  let inkDark = 0;

  for (let y = iy0; y < iy1; y++) {
    for (let x = ix0; x < ix1; x++) {
      const [r, g, b] = pixelAt(x, y);
      const luma = getLuma(r, g, b);
      inkTotal++;
      if (luma < 105) {
        inkDark++;
      }
    }
  }

  const inkRatio = inkTotal > 0 ? inkDark / inkTotal : 0;

  const failedChecks: string[] = [];

  if (topGoldRatio < 0.28 || leftGoldRatio < 0.22 || rightGoldRatio < 0.22) {
    failedChecks.push("Missing gold Holy Angel University top header banner");
  }
  if (
    botMaroonRatio < 0.3 ||
    botLeftMaroonRatio < 0.22 ||
    botRightMaroonRatio < 0.22
  ) {
    failedChecks.push("Missing deep maroon bottom college banner");
  }
  if (
    whiteBodyRatio < 0.45 ||
    avgBodySat > 0.24 ||
    avgBodyLuma - avgMaroonLuma < 0.12
  ) {
    failedChecks.push("Card background does not match the white HAU ID layout");
  }
  if (photoStdDev < 9) {
    failedChecks.push("Missing centered student portrait photo");
  }
  if (inkRatio < 0.02 || inkRatio > 0.55) {
    failedChecks.push("Missing printed student name and ID number band");
  }

  return {
    passed: failedChecks.length === 0,
    failedChecks,
  };
}

function cropGuideFromVideo(video: HTMLVideoElement): HTMLCanvasElement {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const containerAspect = 3 / 4;
  const videoAspect = vw / Math.max(vh, 1);

  // Map visible object-cover area in source video coordinates
  let visW = vw;
  let visH = vh;
  let visX = 0;
  let visY = 0;

  if (videoAspect > containerAspect) {
    visW = vh * containerAspect;
    visX = (vw - visW) / 2;
  } else {
    visH = vw / containerAspect;
    visY = (vh - visH) / 2;
  }

  // Match the centered w-[72%] aspect-[54/86] guide frame inside the 3:4 viewfinder
  const guideW = visW * 0.72;
  const guideH = guideW / CARD_ASPECT;
  const safeH = Math.min(guideH, visH * 0.92);
  const safeW = safeH * CARD_ASPECT;
  const sx = visX + (visW - safeW) / 2;
  const sy = visY + (visH - safeH) / 2;

  const out = document.createElement("canvas");
  out.width = CARD_WIDTH;
  out.height = CARD_HEIGHT;
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.drawImage(video, sx, sy, safeW, safeH, 0, 0, CARD_WIDTH, CARD_HEIGHT);
  }
  return out;
}

function extractCardFromImage(img: HTMLImageElement): HTMLCanvasElement {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  // Downscale for fast card boundary detection
  const maxDim = 480;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const dw = Math.max(1, Math.round(iw * scale));
  const dh = Math.max(1, Math.round(ih * scale));

  const probe = document.createElement("canvas");
  probe.width = dw;
  probe.height = dh;
  const pCtx = probe.getContext("2d", { willReadFrequently: true });

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  let foundBounds = false;

  if (pCtx) {
    pCtx.drawImage(img, 0, 0, dw, dh);
    const { data } = pCtx.getImageData(0, 0, dw, dh);

    const rowCounts = new Array<number>(dh).fill(0);
    const colCounts = new Array<number>(dw).fill(0);

    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        const idx = (y * dw + x) * 4;
        const luma = getLuma(data[idx], data[idx + 1], data[idx + 2]);
        if (luma > 95) {
          rowCounts[y]++;
          colCounts[x]++;
        }
      }
    }

    const rowThresh = dw * 0.2;
    const colThresh = dh * 0.2;

    let minY = -1;
    let maxY = -1;
    for (let y = 0; y < dh; y++) {
      if (rowCounts[y] >= rowThresh) {
        if (minY === -1) minY = y;
        maxY = y;
      }
    }

    let minX = -1;
    let maxX = -1;
    for (let x = 0; x < dw; x++) {
      if (colCounts[x] >= colThresh) {
        if (minX === -1) minX = x;
        maxX = x;
      }
    }

    if (minX !== -1 && maxX > minX && minY !== -1 && maxY > minY) {
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      const areaRatio = (boxW * boxH) / (dw * dh);
      const boxAspect = boxW / Math.max(boxH, 1);

      if (
        areaRatio >= 0.18 &&
        areaRatio <= 0.92 &&
        boxAspect >= 0.45 &&
        boxAspect <= 0.85
      ) {
        sx = Math.max(0, minX / scale);
        sy = Math.max(0, minY / scale);
        sw = Math.min(iw - sx, boxW / scale);
        sh = Math.min(ih - sy, boxH / scale);
        foundBounds = true;
      }
    }
  }

  if (!foundBounds) {
    const imgAspect = iw / Math.max(ih, 1);
    if (imgAspect > CARD_ASPECT) {
      sh = ih;
      sw = ih * CARD_ASPECT;
      sx = (iw - sw) / 2;
      sy = 0;
    } else {
      sw = iw;
      sh = iw / CARD_ASPECT;
      sx = 0;
      sy = (ih - sh) / 2;
    }
  }

  const out = document.createElement("canvas");
  out.width = CARD_WIDTH;
  out.height = CARD_HEIGHT;
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, CARD_WIDTH, CARD_HEIGHT);
  }
  return out;
}

function buildOcrCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;

  ctx.drawImage(source, 0, 0);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const { data } = imgData;

  let minLuma = 255;
  let maxLuma = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = getLuma(data[i], data[i + 1], data[i + 2]);
    if (l < minLuma) minLuma = l;
    if (l > maxLuma) maxLuma = l;
  }

  const range = Math.max(1, maxLuma - minLuma);
  for (let i = 0; i < data.length; i += 4) {
    const l = getLuma(data[i], data[i + 1], data[i + 2]);
    const stretched = Math.min(255, Math.max(0, ((l - minLuma) / range) * 255));
    // Slight contrast boost for crisp printed OCR glyphs
    const boosted =
      stretched < 128
        ? Math.max(0, stretched * 0.85)
        : Math.min(255, stretched * 1.08);
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

function cropPortraitDataUrl(cardCanvas: HTMLCanvasElement): string {
  const out = document.createElement("canvas");
  out.width = 320;
  out.height = 320;
  const ctx = out.getContext("2d");
  if (!ctx) return cardCanvas.toDataURL("image/jpeg", 0.85);

  const sx = cardCanvas.width * 0.21;
  const sy = cardCanvas.height * 0.19;
  const sw = cardCanvas.width * 0.58;
  const sh = cardCanvas.height * 0.34;
  // Center-crop square from portrait box
  const side = Math.min(sw, sh);
  const cx = sx + (sw - side) / 2;
  const cy = sy + (sh - side) / 2;

  ctx.drawImage(cardCanvas, cx, cy, side, side, 0, 0, 320, 320);
  return out.toDataURL("image/jpeg", 0.9);
}

const HAU_MARKER_PATTERNS = [
  /HOLY\s*ANGEL/i,
  /UNIVERSITY/i,
  /SCHOOL\s*OF/i,
  /COMPUTING/i,
  /ACCOUNTANCY/i,
  /ENGINEERING/i,
  /ARCHITECTURE/i,
  /NURSING/i,
  /ALLIED\s*MEDICAL/i,
  /CRIMINAL\s*JUSTICE/i,
  /HOSPITALITY/i,
  /TOURISM/i,
  /BASIC\s*EDUCATION/i,
  /PRESIDENT/i,
  /VALDES/i,
  /\bHAU\b/i,
];

const COLLEGE_MATCHERS: Array<{ code: HauCollege; pattern: RegExp }> = [
  { code: "SOC", pattern: /SCHOOL\s*OF\s*COMPUTING|\bCOMPUTING\b|\bSOC\b/i },
  {
    code: "SEA",
    pattern: /ENGINEERING|ARCHITECTURE|\bSEA\b/i,
  },
  {
    code: "SNAMS",
    pattern: /NURSING|ALLIED\s*MEDICAL|\bSNAMS\b/i,
  },
  {
    code: "CCJEF",
    pattern: /CRIMINAL\s*JUSTICE|FORENSICS|\bCCJEF\b/i,
  },
  {
    code: "SHTM",
    pattern: /HOSPITALITY|TOURISM|\bSHTM\b/i,
  },
  {
    code: "SBA",
    pattern: /BUSINESS|ACCOUNTANCY|\bSBA\b/i,
  },
  {
    code: "BED",
    pattern: /BASIC\s*EDUCATION|\bBED\b/i,
  },
];

const BOILERPLATE_LINE_PATTERN =
  /HOLY|ANGEL|UNIVERSITY|SCHOOL|COLLEGE|COMPUTING|ACCOUNTANCY|ENGINEERING|ARCHITECTURE|NURSING|ALLIED|MEDICAL|CRIMINAL|JUSTICE|FORENSICS|HOSPITALITY|TOURISM|BUSINESS|BASIC|EDUCATION|PRESIDENT|VALDES|LEOPOLDO|JAIME|DEPARTMENT|STUDENT|REPUBLIC|PHILIPPINES|ANGELES/i;

function extractCollege(text: string): {
  code: HauCollege | null;
  name: string | null;
} {
  for (const matcher of COLLEGE_MATCHERS) {
    if (matcher.pattern.test(text)) {
      const meta = HAU_COLLEGES.find((c) => c.code === matcher.code);
      return {
        code: matcher.code,
        name: meta?.name ?? matcher.code,
      };
    }
  }
  return { code: null, name: null };
}

function toTitleCase(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => {
      if (part.length <= 2 && part.endsWith(".")) {
        return part.toUpperCase();
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function extractStudentName(
  text: string,
  studentNumber: string | null
): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/[^A-Za-z.\-\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((line) => line.length >= 4);

  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Prefer the line directly above the detected student number
  if (studentNumber) {
    const numberIdx = rawLines.findIndex((line) => line.includes(studentNumber));
    if (numberIdx > 0) {
      for (let i = numberIdx - 1; i >= Math.max(0, numberIdx - 3); i--) {
        const cleaned = rawLines[i]
          .replace(/[^A-Za-z.\-\s]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const words = cleaned
          .split(/\s+/)
          .filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 2);
        if (
          words.length >= 2 &&
          !BOILERPLATE_LINE_PATTERN.test(cleaned)
        ) {
          return toTitleCase(cleaned);
        }
      }
    }
  }

  for (const candidate of lines) {
    if (BOILERPLATE_LINE_PATTERN.test(candidate)) continue;
    const words = candidate
      .split(/\s+/)
      .filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 2);
    if (words.length >= 2 && words.length <= 6) {
      return toTitleCase(candidate);
    }
  }

  return null;
}

function matchSeedStudent(
  studentName: string | null,
  rawOcrText: string
): string | null {
  const haystack = `${studentName ?? ""} ${rawOcrText}`.toLowerCase();
  const matched = SEED_TAP_STUDENTS.find((student) => {
    const full = `${student.firstName} ${student.lastName}`.toLowerCase();
    const handleClean = student.handle.replace(/^@/, "").toLowerCase();
    return (
      haystack.includes(full) ||
      (student.firstName.length >= 3 &&
        student.lastName.length >= 3 &&
        haystack.includes(student.firstName.toLowerCase()) &&
        haystack.includes(student.lastName.toLowerCase())) ||
      haystack.includes(handleClean)
    );
  });
  return matched?.id ?? null;
}

async function verifyHauCardText(
  cardCanvas: HTMLCanvasElement,
  onProgress?: (stage: string) => void
): Promise<HauCameraScanResult> {
  onProgress?.("Reading HAU ID details...");
  const ocrCanvas = buildOcrCanvas(cardCanvas);

  let worker: Awaited<
    ReturnType<(typeof import("tesseract.js"))["createWorker"]>
  > | null = null;

  try {
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker("eng");

    const recognizePromise = worker.recognize(ocrCanvas);
    const timeoutPromise = new Promise<never>((_, reject) => {
      window.setTimeout(
        () => reject(new Error("OCR timeout")),
        OCR_TIMEOUT_MS
      );
    });

    const result = await Promise.race([recognizePromise, timeoutPromise]);
    const rawOcrText = result.data.text ?? "";

    const hasHauMarker = HAU_MARKER_PATTERNS.some((pattern) =>
      pattern.test(rawOcrText)
    );
    const numberMatch = rawOcrText.match(/\b\d{7,9}\b/);
    const studentNumber = numberMatch ? numberMatch[0] : null;
    const studentName = extractStudentName(rawOcrText, studentNumber);
    const nameWordCount = studentName
      ? studentName.split(/\s+/).filter((w) => /[A-Za-z]{2,}/.test(w)).length
      : 0;

    if (!hasHauMarker || (!studentNumber && nameWordCount < 2)) {
      const failedChecks: string[] = [];
      if (!hasHauMarker) {
        failedChecks.push(
          "Could not confirm Holy Angel University header or college text"
        );
      }
      if (!studentNumber && nameWordCount < 2) {
        failedChecks.push(
          "Could not read a valid HAU student name or 7-9 digit ID number"
        );
      }

      return {
        accepted: false,
        title: "Unrecognized ID Card",
        reason:
          "Could not verify Holy Angel University details on this card. Only official HAU Student IDs are accepted.",
        failedChecks,
      };
    }

    const college = extractCollege(rawOcrText);
    const portraitDataUrl = cropPortraitDataUrl(cardCanvas);
    const cardPreviewDataUrl = cardCanvas.toDataURL("image/jpeg", 0.88);
    const matchedSeedId = matchSeedStudent(studentName, rawOcrText);

    return {
      accepted: true,
      studentName: studentName ?? "Verified Angelite",
      studentNumber,
      collegeCode: college.code,
      collegeName: college.name,
      portraitDataUrl,
      cardPreviewDataUrl,
      rawOcrText,
      matchedSeedId,
    };
  } catch {
    return {
      accepted: false,
      title: "Verification Unavailable",
      reason:
        "Could not verify ID text. Check your connection and try scanning again.",
      failedChecks: ["Text verification could not complete right now."],
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore terminate errors during cleanup
      }
    }
  }
}

export async function verifyHauIdCanvas(
  cardCanvas: HTMLCanvasElement,
  onProgress?: (stage: string) => void
): Promise<HauCameraScanResult> {
  onProgress?.("Checking HAU ID layout...");
  const visual = analyzeHauCardVisuals(cardCanvas);
  if (!visual.passed) {
    return {
      accepted: false,
      title: "Not a valid HAU Student ID",
      reason:
        "This card does not match the official Holy Angel University Student ID design (gold top header, white body with portrait, and maroon college bar).",
      failedChecks: visual.failedChecks,
    };
  }

  return verifyHauCardText(cardCanvas, onProgress);
}

export async function verifyHauIdFromVideo(
  video: HTMLVideoElement,
  onProgress?: (stage: string) => void
): Promise<HauCameraScanResult> {
  if (!video.videoWidth || !video.videoHeight) {
    return {
      accepted: false,
      title: "Camera Not Ready",
      reason: "Wait for the camera preview to load, then try capturing again.",
      failedChecks: ["No active camera frame available."],
    };
  }

  const cardCanvas = cropGuideFromVideo(video);
  return verifyHauIdCanvas(cardCanvas, onProgress);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read image file"));
    };
    img.src = objectUrl;
  });
}

export async function verifyHauIdFromFile(
  file: File,
  onProgress?: (stage: string) => void
): Promise<HauCameraScanResult> {
  if (!file.type.startsWith("image/")) {
    return {
      accepted: false,
      title: "Invalid File Type",
      reason: "Please select a clear photo of an official HAU Student ID.",
      failedChecks: ["Only image files are supported."],
    };
  }

  try {
    const img = await loadImageFromFile(file);
    const cardCanvas = extractCardFromImage(img);
    return verifyHauIdCanvas(cardCanvas, onProgress);
  } catch {
    return {
      accepted: false,
      title: "Could Not Read Photo",
      reason: "Try selecting a different, well-lit photo of your HAU Student ID.",
      failedChecks: ["The selected image could not be loaded."],
    };
  }
}
