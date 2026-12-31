/*
  Start times are shared as an absolute instant plus a time zone, so two
  browsers in different zones still agree on when the movie starts.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultTimeZone,
  formatClockTime,
  formatZonedStart,
  localTimeZone,
  parseClockTime,
  parseSharedStart,
  parseStrictIsoInstant,
  zonedWallTimeToUtcMs,
} from "../src/time.js";

describe("defaultTimeZone", () => {
  it("uses the local zone when no zone has been saved", () => {
    assert.equal(defaultTimeZone(""), localTimeZone());
    assert.equal(defaultTimeZone("America/New_York"), "America/New_York");
  });
});

describe("zonedWallTimeToUtcMs", () => {
  it("converts a New York evening into the matching UTC instant", () => {
    const ms = zonedWallTimeToUtcMs({
      year: 2026,
      month: 12,
      day: 30,
      hour: 20,
      minute: 0,
      second: 0,
    }, "America/New_York");

    assert.equal(new Date(ms).toISOString(), "2026-12-31T01:00:00.000Z");
  });

  it("shows that same instant as an earlier clock time in Los Angeles", () => {
    const ms = Date.parse("2026-12-31T01:00:00.000Z");
    assert.deepEqual(formatZonedStart(ms, "America/Los_Angeles"), {
      date: "2026-12-30",
      time: "17:00",
      hour: "17",
      minute: "00",
      second: "00",
    });
  });

  it("rejects a local time that does not exist in a DST spring-forward gap", () => {
    const ms = zonedWallTimeToUtcMs({
      year: 2026,
      month: 3,
      day: 8,
      hour: 2,
      minute: 30,
      second: 0,
    }, "America/New_York");

    assert.equal(ms, null);
  });
});

describe("parseClockTime", () => {
  it("reads am/pm times with or without minutes", () => {
    assert.deepEqual(parseClockTime("9:00pm"), { hour: 21, minute: 0 });
    assert.deepEqual(parseClockTime("9pm"), { hour: 21, minute: 0 });
    assert.deepEqual(parseClockTime("9:00 pm"), { hour: 21, minute: 0 });
    assert.deepEqual(parseClockTime("12:00am"), { hour: 0, minute: 0 });
    assert.deepEqual(parseClockTime("12:30pm"), { hour: 12, minute: 30 });
  });

  it("reads 24-hour times with or without a colon", () => {
    assert.deepEqual(parseClockTime("2100"), { hour: 21, minute: 0 });
    assert.deepEqual(parseClockTime("21:00"), { hour: 21, minute: 0 });
    assert.deepEqual(parseClockTime("0900"), { hour: 9, minute: 0 });
    assert.deepEqual(parseClockTime("9:00"), { hour: 9, minute: 0 });
  });

  it("rejects times that are not a real hour and minute", () => {
    assert.equal(parseClockTime(""), null);
    assert.equal(parseClockTime("13pm"), null);
    assert.equal(parseClockTime("24:00"), null);
    assert.equal(parseClockTime("21:60"), null);
    assert.equal(parseClockTime("2460"), null);
  });

  it("formats a saved start time with am or pm", () => {
    assert.equal(formatClockTime(21, 0), "9:00 pm");
    assert.equal(formatClockTime(0, 5), "12:05 am");
    assert.equal(formatClockTime(12, 0), "12:00 pm");
    assert.equal(formatClockTime(11, 0), "11:00 am");
  });

  it("turns each accepted entry into the same canonical clock time", () => {
    for (const typed of ["9:00pm", "9pm", "2100", "21:00"]) {
      const clock = parseClockTime(typed);
      assert.equal(formatClockTime(clock.hour, clock.minute), "9:00 pm");
    }
    const morning = parseClockTime("11:00");
    assert.equal(formatClockTime(morning.hour, morning.minute), "11:00 am");
  });
});

describe("parseSharedStart", () => {
  it("reads a shared wall time and zone as one instant", () => {
    assert.deepEqual(parseSharedStart({
      startTime: "2026-12-30 20:00:00",
      timeZone: "America/New_York",
    }), {
      startAt: "2026-12-31T01:00:00.000Z",
      timeZone: "America/New_York",
    });
  });

  it("prefers the absolute startAt value when a share includes it", () => {
    assert.deepEqual(parseSharedStart({
      startTime: "2026-12-30 20:00:00",
      timeZone: "America/New_York",
      startAt: "2026-12-31T01:00:00.000Z",
    }), {
      startAt: "2026-12-31T01:00:00.000Z",
      timeZone: "America/New_York",
    });
  });

  it("rejects a startAt that is not a strict UTC instant", () => {
    assert.equal(parseStrictIsoInstant("December 31, 2026"), null);
    assert.equal(parseStrictIsoInstant("2026-02-31T00:00:00.000Z"), null);
    assert.deepEqual(parseSharedStart({
      startAt: "December 31, 2026",
      timeZone: "America/New_York",
      startTime: "2026-12-30 20:00:00",
    }), {
      startAt: "",
      timeZone: "",
    });
  });

  it("drops a start time that has no usable zone", () => {
    assert.deepEqual(parseSharedStart({
      startTime: "2026-12-30 20:00:00",
    }), {
      startAt: "",
      timeZone: "",
    });
  });
});
