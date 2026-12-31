/*
  Screenshot size scales a capture down to a maximum width and never
  enlarges a frame that is already narrower than that width.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  migrateScreenshotSize,
  normalizeScreenshotSize,
  screenshotOutputSize,
} from "../src/config.js";

describe("screenshotOutputSize", () => {
  it("scales a wide frame down to the regular width", () => {
    assert.deepEqual(screenshotOutputSize(1920, 1080, "regular"), { width: 640, height: 360 });
  });

  it("scales a wide frame down to the big and small widths", () => {
    assert.deepEqual(screenshotOutputSize(1920, 1080, "big"), { width: 1080, height: 608 });
    assert.deepEqual(screenshotOutputSize(1920, 1080, "small"), { width: 566, height: 318 });
  });

  it("keeps the native size when the frame is already narrower", () => {
    assert.deepEqual(screenshotOutputSize(480, 270, "regular"), { width: 480, height: 270 });
    assert.deepEqual(screenshotOutputSize(640, 360, "regular"), { width: 640, height: 360 });
  });

  it("falls back to regular when the saved size is missing or unknown", () => {
    assert.equal(normalizeScreenshotSize(""), "regular");
    assert.equal(normalizeScreenshotSize("huge"), "regular");
    assert.deepEqual(screenshotOutputSize(1920, 1080, "huge"), { width: 640, height: 360 });
  });

  it("renames the earlier small and very small saves once", () => {
    assert.equal(migrateScreenshotSize({ screenshotSize: "small" }), "regular");
    assert.equal(migrateScreenshotSize({ screenshotSize: "very-small" }), "small");
    assert.equal(migrateScreenshotSize({ screenshotSize: "small", screenshotSizeNames: 2 }), "small");
  });
});
