/*
  Screenshot size estimates are looked up by size and JPEG quality, and
  the slider label shows the quality together with that estimate.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  estimateJpegBytes,
  formatJpegShotSize,
  JPEG_QUALITIES,
  qualityKey,
} from "../src/jpeg-estimate.js";

describe("jpeg estimates", () => {
  it("lists every slider quality from 0.10 to 1.00", () => {
    assert.equal(JPEG_QUALITIES[0], "0.10");
    assert.equal(JPEG_QUALITIES.at(-1), "1.00");
    assert.equal(JPEG_QUALITIES.length, 19);
    assert.equal(qualityKey(0.85), "0.85");
  });

  it("formats the slider estimate the way the quality label shows it", () => {
    assert.equal(formatJpegShotSize(53970), "~54 KB/shot");
  });

  it("estimates a smaller file for a smaller screenshot size", () => {
    const small = estimateJpegBytes("small", 0.85);
    const regular = estimateJpegBytes("regular", 0.85);
    const big = estimateJpegBytes("big", 0.85);
    assert.equal(small < regular, true);
    assert.equal(regular < big, true);
  });

  it("scales the estimate down when the movie is narrower than the size limit", () => {
    const capped = estimateJpegBytes("big", 0.85);
    const native = estimateJpegBytes("big", 0.85, 960, 540);
    assert.equal(native < capped, true);
  });
});
