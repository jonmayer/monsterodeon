/*
  JPEG size estimates for the screenshot size and quality controls.

  The reference table was measured in Chrome from the sample flower movie,
  scaled to each size's 16:9 maximum. A loaded movie is measured directly,
  because JPEG size depends on the frame as well as the settings.
*/

import { SCREENSHOT_SIZES, screenshotOutputSize } from "./config.js";

export const JPEG_QUALITIES = [];
for (let step = 10; step <= 100; step += 5) JPEG_QUALITIES.push((step / 100).toFixed(2));

const REFERENCE_PIXELS = {
  big: 1080 * 608,
  regular: 640 * 360,
  small: 566 * 318,
};

/** Byte counts measured at each quality, keyed by screenshot size. */
export const REFERENCE_JPEG_BYTES = {
  small: {
    "0.10": 4619, "0.15": 5961, "0.20": 7116, "0.25": 8201, "0.30": 9221,
    "0.35": 10157, "0.40": 10967, "0.45": 11853, "0.50": 12592, "0.55": 13349,
    "0.60": 14342, "0.65": 15604, "0.70": 17010, "0.75": 18607, "0.80": 21218,
    "0.85": 24844, "0.90": 31162, "0.95": 45206, "1.00": 173271,
  },
  regular: {
    "0.10": 5342, "0.15": 6911, "0.20": 8305, "0.25": 9538, "0.30": 10694,
    "0.35": 11789, "0.40": 12715, "0.45": 13823, "0.50": 14719, "0.55": 15643,
    "0.60": 16817, "0.65": 18262, "0.70": 19981, "0.75": 21905, "0.80": 24932,
    "0.85": 29205, "0.90": 36856, "0.95": 53799, "1.00": 203824,
  },
  big: {
    "0.10": 10120, "0.15": 13232, "0.20": 15978, "0.25": 18604, "0.30": 20972,
    "0.35": 23191, "0.40": 24972, "0.45": 27019, "0.50": 28749, "0.55": 30726,
    "0.60": 33002, "0.65": 36199, "0.70": 39908, "0.75": 44201, "0.80": 51281,
    "0.85": 60853, "0.90": 78366, "0.95": 119498, "1.00": 471867,
  },
};

export function qualityKey(quality) {
  const number = Math.min(1, Math.max(0.1, Number(quality) || 0.85));
  return (Math.round(number * 20) / 20).toFixed(2);
}

export function formatJpegShotSize(bytes) {
  const kb = Math.max(1, Math.round(Number(bytes) / 1000));
  return `~${kb} KB/shot`;
}

/**
 * Estimate bytes for one size and quality. When the movie's native size is
 * known, the reference measurement is scaled to the capture's pixel count.
 */
export function estimateJpegBytes(size, quality, nativeWidth, nativeHeight) {
  const key = qualityKey(quality);
  const normalized = Object.hasOwn(SCREENSHOT_SIZES, size) ? size : "regular";
  const reference = REFERENCE_JPEG_BYTES[normalized][key];
  const width = Number(nativeWidth);
  const height = Number(nativeHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return reference;
  }
  const output = screenshotOutputSize(width, height, normalized);
  return Math.max(1, Math.round(reference * ((output.width * output.height) / REFERENCE_PIXELS[normalized])));
}

function canvasBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the estimate."))),
      "image/jpeg",
      Number(quality),
    );
  });
}

/**
 * Measure every size and quality from the current video frame.
 * Returns null when no frame can be read.
 */
export async function measureJpegTable(video) {
  if (!video?.videoWidth || !video?.videoHeight) return null;

  const source = document.createElement("canvas");
  source.width = video.videoWidth;
  source.height = video.videoHeight;
  const sourceCtx = source.getContext("2d");
  try {
    sourceCtx.drawImage(video, 0, 0, source.width, source.height);
    sourceCtx.getImageData(0, 0, 1, 1);
  } catch {
    return null;
  }

  const table = {};
  for (const size of Object.keys(SCREENSHOT_SIZES)) {
    const output = screenshotOutputSize(source.width, source.height, size);
    const canvas = document.createElement("canvas");
    canvas.width = output.width;
    canvas.height = output.height;
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    table[size] = {};
    for (const quality of JPEG_QUALITIES) {
      const blob = await canvasBlob(canvas, quality);
      table[size][quality] = blob.size;
    }
  }
  return table;
}
