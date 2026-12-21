"use strict";

const allowed = ["accepted", "denied", "export", "role_change"];
const token = /^[a-zA-Z0-9_.@-]{1,64}$/;

function parse(text) {
  const seen = new Map();
  let duplicates = 0;
  const lines = text.split(/\r?\n/);
  if (lines.length > 10001) throw Error("Limit input to 10,000 records.");
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const fail = reason => { throw Error("Line " + (i + 1) + " · " + reason); };
    let obj;
    try { obj = JSON.parse(line); } catch { fail("Invalid JSON"); }
    if (!obj || typeof obj !== "object") fail("Expected an object");
    const {at, id, account, device = "unknown", outcome} = obj;
    if (![id, account, device].every(x => typeof x === "string" && token.test(x)))
      fail("Invalid id, account or device");
    if (!allowed.includes(outcome)) fail("Unknown outcome");
    const time = Date.parse(at);
    if (typeof at !== "string" || !Number.isFinite(time) ||
        new Date(time).toISOString() !== at.replace(/(\d\d:\d\d:\d\d)Z$/, "$1.000Z"))
      fail("Use a valid UTC timestamp with seconds and optional three-digit milliseconds");
    const event = {time, id, account, device, outcome};
    if (seen.has(id)) {
      if (JSON.stringify(seen.get(id)) !== JSON.stringify(event)) fail("Conflicting event ID");
      duplicates++;
    } else seen.set(id, event);
    if (seen.size > 10000) fail("Too many events");
  });
  if (!seen.size) throw Error("No events found.");
  const events = [...seen.values()].sort((a, b) => a.time - b.time);
  return {events, duplicates};
}

// One acceptance closes the pending denial window for that account.
// Follow-up activity belongs to the most recent acceptance on the same device.
function detect(events, threshold, minutes) {
  if (!Number.isInteger(threshold) || threshold < 1 || !Number.isInteger(minutes) || minutes < 1)
    throw Error("Use positive whole numbers");
  const result = [], pending = new Map(), sessions = new Map();
  for (const event of events) {
    const {account, device, outcome, time} = event;
    const key = account + "/" + device;
    if (outcome === "denied") {
      if (!pending.has(account)) pending.set(account, []);
      pending.get(account).push(event);
    } else if (outcome === "accepted") {
      sessions.delete(key);
      const prior = (pending.get(account) || []).filter(e => time - e.time <= minutes * 60000);
      pending.delete(account);
      if (prior.length < threshold) continue;
      const item = {success: event, prior, after: []};
      if (device !== "unknown") sessions.set(key, item);
      result.push(item);
    } else {
      const item = sessions.get(key);
      if (item && time - item.success.time <= 600000) item.after.push(event);
    }
  }
  return result.sort((a, b) => Number(!!b.after.length) - Number(!!a.after.length)
    || b.success.time - a.success.time);
}

function report(cases, reviewed, threshold, minutes) {
  // Omit all source identifiers, absolute timestamps and arbitrary fields.
  return {
    rule: {threshold, minutes, followUpMinutes: 10},
    cases: cases.map(({success, prior, after}, index) => ({
      number: index + 1, reviewed: reviewed.has(success.id),
      timeline: [...prior, success, ...after].map(e => ({
        offsetMs: e.time - success.time,
        outcome: e.outcome,
        sameDevice: e.device === "unknown" || success.device === "unknown"
          ? null : e.device === success.device
      }))
    }))
  };
}

function sample() {
  const rows = [];
  const log = (account, device, seconds, outcome) => rows.push({
    id: "e" + (rows.length + 1), account, device, outcome,
    at: new Date(Date.UTC(2026, 0, 14, 9, 0, seconds)).toISOString()
  });
  for (let i = 0; i < 18; i++) log("guest-" + (1 + i % 5), "lab-03", 65 * i, i % 5 === 1 ? "denied" : "accepted");
  for (const sec of [10, 145, 210, 278, 299]) log("orion", "desk-07", sec, "denied");
  log("orion", "desk-07", 310, "accepted");
  log("orion", "desk-07", 357, "role_change");
  log("orion", "desk-07", 480, "export");
  for (const sec of [360, 490, 630]) log("vela", "desk-04", sec, "denied");
  log("vela", "desk-04", 660, "accepted");
  log("vela", "desk-09", 690, "export");
  for (const sec of [740, 790, 827, 861]) log("lyra", "desk-02", sec, "denied");
  log("lyra", "desk-02", 875, "accepted");
  for (const sec of [900, 980]) log("atlas", "desk-01", sec, "denied");
  log("atlas", "desk-01", 999, "accepted");
  rows.push(rows[3]);
  return rows.map(r => JSON.stringify(r)).join("\n");
}

if (typeof module !== "undefined") module.exports = {parse, detect, report, sample};
