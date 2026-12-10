import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  getNextTargetUtcMs,
  getTodayTargetUtcMs,
  isInCatchupWindow,
} from "../lib/missingAttendanceScheduleTime.js";

test("getNextTargetUtcMs schedules 17:00 IST (11:30 UTC) accurately across day boundaries", () => {
  const morningIST = Date.parse("2026-12-10T09:37:25+05:30");
  assert.equal(
    new Date(getNextTargetUtcMs(morningIST)).toISOString(),
    "2026-12-10T11:30:00.000Z"
  );

  const exactFivePmIST = Date.parse("2026-12-10T17:00:00+05:30");
  assert.equal(
    new Date(getNextTargetUtcMs(exactFivePmIST)).toISOString(),
    "2026-12-11T11:30:00.000Z"
  );

  const lateNightIST = Date.parse("2026-12-10T23:55:00+05:30");
  assert.equal(
    new Date(getNextTargetUtcMs(lateNightIST)).toISOString(),
    "2026-12-11T11:30:00.000Z"
  );

  const afterMidnightIST = Date.parse("2026-12-11T00:15:00+05:30");
  assert.equal(
    new Date(getNextTargetUtcMs(afterMidnightIST)).toISOString(),
    "2026-12-11T11:30:00.000Z"
  );

  assert.equal(
    new Date(getTodayTargetUtcMs(afterMidnightIST)).toISOString(),
    "2026-12-11T11:30:00.000Z"
  );
});

test("isInCatchupWindow matches only within 1 hour after 17:00 IST", () => {
  assert.equal(
    isInCatchupWindow(Date.parse("2026-12-10T16:59:59+05:30")),
    false
  );
  assert.equal(
    isInCatchupWindow(Date.parse("2026-12-10T17:00:00+05:30")),
    true
  );
  assert.equal(
    isInCatchupWindow(Date.parse("2026-12-10T17:45:00+05:30")),
    true
  );
  assert.equal(
    isInCatchupWindow(Date.parse("2026-12-10T18:00:01+05:30")),
    false
  );
});

test("public/sw.js registers push and notificationclick synchronously on initial evaluation", async () => {
  const swSource = readFileSync(
    new URL("../public/sw.js", import.meta.url),
    "utf8"
  );

  const listeners = new Map();
  const notificationsShown = [];

  const mockSelf = {
    location: { origin: "https://scofist.com" },
    skipWaiting: () => {},
    addEventListener: (eventName, handler) => {
      listeners.set(eventName, handler);
    },
    registration: {
      showNotification: async (title, options) => {
        notificationsShown.push({ title, options });
      },
    },
    clients: {
      claim: async () => {},
      matchAll: async () => [],
      openWindow: async () => null,
    },
  };

  vm.runInNewContext(swSource, {
    self: mockSelf,
    URL,
    Promise,
    Date,
    console,
  });

  // Must be registered synchronously before any Promise microtask resolves
  assert.equal(listeners.has("install"), true);
  assert.equal(listeners.has("activate"), true);
  assert.equal(listeners.has("push"), true);
  assert.equal(listeners.has("notificationclick"), true);

  let waitPromise = null;
  const pushHandler = listeners.get("push");
  pushHandler({
    data: {
      json: () => ({
        title: "Missing Attendance Alert 🚨",
        body: "1. Period: 2 - CLASS A (Fiqh)",
        url: "/dashboard/my-periods",
        tag: "missing-attendance-2026-12-10",
      }),
    },
    waitUntil: (p) => {
      waitPromise = p;
    },
  });

  assert.ok(waitPromise, "push handler must pass a promise to waitUntil");
  await waitPromise;

  assert.equal(notificationsShown.length, 1);
  assert.equal(notificationsShown[0].title, "Missing Attendance Alert 🚨");
  assert.equal(
    notificationsShown[0].options.body,
    "1. Period: 2 - CLASS A (Fiqh)"
  );
  assert.equal(
    notificationsShown[0].options.data.url,
    "/dashboard/my-periods"
  );
});
