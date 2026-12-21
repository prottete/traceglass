const test = require("node:test");
const assert = require("node:assert/strict");
const {parse, detect, report, sample} = require("./engine");
const demo = parse(sample());
const row = {id:"a", account:"one", at:"2026-01-01T00:00:00Z", outcome:"denied"};
const read = (...changes) => parse(changes.map(r => JSON.stringify({...row, ...r})).join("\n")).events;

test("sort by UTC, preserve ties, ignore retries", () => {
  assert.equal(demo.duplicates, 1);
  assert.equal(demo.events.length, 39);
  assert.deepEqual(read({at:"2026-01-01T00:01:00Z"},{id:"b"},{id:"c"}).map(e => e.id), ["b","c","a"]);
  assert.equal(read({}, {at:"2026-01-01T00:00:00.000Z"}).length, 1);
});
test("reject malformed data and conflicting IDs", () => {
  for (const at of ["2026-02-30T00:00:00Z", "2026-01-01", "2026-01-01T00:00:00"])
    assert.throws(() => read({at}));
  assert.throws(() => read({}, {account:"two"}), /Conflicting/);
  assert.throws(() => read({device:"<div>"}));
  assert.throws(() => parse("{"), /Line 1/);
  assert.throws(() => parse(""));
});
test("exact boundary included, one millisecond older excluded", () => {
  const success = {id:"b", outcome:"accepted", at:"2026-01-01T00:05:00Z"};
  assert.equal(detect(read({}, success), 1, 5).length, 1);
  assert.equal(detect(read({}, {...success, at:"2026-01-01T00:05:00.001Z"}), 1, 5).length, 0);
});
test("acceptance consumes preceding denials for that account only", () => {
  const events = read({}, {id:"b", outcome:"accepted", account:"two"},
    {id:"c", outcome:"accepted"}, {id:"d", outcome:"accepted"});
  assert.deepEqual(detect(events, 1, 1).map(c => c.success.id), ["c"]);
});
test("missing devices cannot establish a follow-up link", () => {
  const events = read({}, {id:"b", outcome:"accepted"}, {id:"c", outcome:"export"});
  assert.equal(detect(events, 1, 1)[0].after.length, 0);
});
test("link through ten minutes, stop on a newer sign-in", () => {
  const log = [{}, {id:"b", outcome:"accepted", device:"pc"},
    {id:"c", outcome:"export", device:"pc", at:"2026-01-01T00:10:00Z"},
    {id:"d", outcome:"export", device:"pc", at:"2026-01-01T00:10:00.001Z"}];
  assert.equal(detect(read(...log), 1, 1)[0].after.length, 1);
  log.splice(2, 0, {...log[1], id:"new"});
  assert.equal(detect(read(...log), 1, 1)[0].after.length, 0);
});
test("synthetic cases react to threshold and exclude wrong device", () => {
  assert.deepEqual(detect(demo.events, 3, 5).map(c => [c.success.account,c.after.length]),
    [["orion",2],["lyra",0],["vela",0]]);
  assert.equal(detect(demo.events, 3, 4).length, 2);
  assert.equal(detect(demo.events, 5, 4).length, 0);
});
test("export uses offsets, no original identifiers", () => {
  const cases = detect(demo.events, 3, 5);
  const output = report(cases, new Set([cases[0].success.id]), 3, 5);
  assert.equal(output.cases[0].reviewed, true);
  assert.equal(output.cases[0].timeline[0].offsetMs, -300000);
  assert.doesNotMatch(JSON.stringify(output), /orion|desk-|2026-|e24/);
});
