"use strict";
const byId = id => document.getElementById(id);
const put = (id, text) => byId(id).textContent = text;
const iso = time => new Date(time).toISOString().slice(0, 19).replace("T", " ");
const part = (tag, text, style = "") => {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = style;
  return el;
};

let data, selected, cases, threshold, minutes, revision = 0;
const reviewed = new Set();

function overview(events) {
  const start = events[0].time;
  const end = events.at(-1).time;
  put("start", iso(start));
  put("end", iso(end));
  const bins = Array.from({length: 60}, () => [0, 0, 0]);
  for (const e of events) {
    const index = Math.min(59, Math.floor((e.time - start) * 60 / Math.max(1, end - start)));
    bins[index][e.outcome === "denied" ? 0 : e.outcome === "accepted" ? 1 : 2]++;
  }
  const ctx = document.querySelector("canvas").getContext("2d");
  ctx.clearRect(0, 0, 1500, 132);
  const scale = 128 / Math.max(...bins.map(([a, b, c]) => a + b + c));
  bins.forEach((bin, i) => {
    let y = 132;
    ctx.fillStyle = "#193532";
    ctx.fillRect(i * 25, 0, 19, 132);
    bin.forEach((n, j) => {
      ctx.fillStyle = ["#ffbd70", "#63efbf", "#d8e3eb"][j];
      ctx.fillRect(i * 25, y - n * scale, 19, n * scale);
      y -= n * scale;
    });
  });
}

function detail(item) {
  const panel = byId("evidence");
  panel.replaceChildren();
  if (!item) {
    panel.append(part("h2", "No matching cases"), part("p", "Adjust the rule or clear your filters."));
    return;
  }
  const {success, prior, after} = item;
  const head = part("div", "", "row");
  const action = part("button", reviewed.has(success.id) ? "Reopen" : "Mark reviewed", "primary");
  action.onclick = () => {
    if (reviewed.has(success.id)) reviewed.delete(success.id);
    else reviewed.add(success.id);
    render();
  };
  head.append(part("h2", success.account), action);
  panel.append(part("small", iso(success.time) + " UTC · " + success.device), head,
    part("p", prior.length + " denials in the preceding " + minutes + " min. " +
      (after.length ? "Check whether the follow-up activity was expected." :
      "No linked follow-up activity in the available events.")));
  const list = part("ol", "");
  for (const event of [...prior, success, ...after]) {
    const row = part("li", "", event === success ? "focus" : "");
    const dt = (event.time - success.time) / 1000;
    const time = part("time", (dt > 0 ? "+" : "") + dt + " s");
    time.dateTime = time.title = new Date(event.time).toISOString();
    row.append(time, part("b", event.outcome.replace("_", " "),
      event.outcome === "denied" ? "amber" : "tag"), part("span", event.device + " · " + event.id));
    list.append(row);
  }
  panel.append(list, part("p", "Offsets are relative to the accepted sign-in. A match alone cannot establish intent."));
}

function render() {
  put("done", reviewed.size);
  put("total", cases.length);
  const text = byId("find").value.trim().toLowerCase();
  const visible = cases.filter(({success: e}) =>
    (!byId("pending").checked || !reviewed.has(e.id)) &&
    (e.account + " " + e.device).toLowerCase().includes(text));
  const current = visible.find(c => c.success.id === selected) ?? visible[0];
  selected = current?.success.id;
  const list = byId("cases");
  list.replaceChildren(...visible.map(item => {
    const {success, prior, after} = item;
    const button = part("button", "");
    button.setAttribute("aria-pressed", String(item === current));
    const top = part("div", "", "row");
    const flag = reviewed.has(success.id) ? "✓ Reviewed" : after.length ? "Follow-up" : "Sign-in";
    top.append(part("strong", success.account), part("span", flag, after.length ? "amber" : "tag"));
    button.append(top, part("small", iso(success.time).slice(11) + " · " + prior.length + " denied · " + success.device));
    button.onclick = () => {
      selected = success.id;
      render();
      if (matchMedia("(max-width:800px)").matches) byId("evidence").scrollIntoView();
    };
    return button;
  }));
  detail(current);
}

function run() {
  threshold = Number(byId("threshold").value);
  minutes = Number(byId("window").value);
  put("minCount", threshold);
  put("minutes", minutes + " min");
  if (reviewed.size) put("notice", "Review marks cleared for the new rule or dataset.");
  reviewed.clear();
  cases = detect(data.events, threshold, minutes);
  render();
}

function load(text, name) {
  data = parse(text);
  selected = undefined;
  byId("find").value = "";
  byId("pending").checked = false;
  put("notice", "");
  put("dataset", name);
  put("stats", data.events.length + " events · " + data.duplicates + " duplicate(s) ignored · UTC");
  overview(data.events);
  run();
}

byId("reset").onclick = () => {
  revision++;
  byId("threshold").value = 3;
  byId("window").value = 5;
  load(sample(), "● Synthetic casebook");
};
byId("open").onclick = () => byId("file").click();
byId("file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const id = ++revision;
  event.target.value = "";
  try {
    if (file.size > 2 * 1024 ** 2) throw Error("File exceeds 2 MiB.");
    const text = await file.text();
    if (revision === id) load(text, "● Local file");
  } catch (e) { put("notice", e.message + " Previous data retained."); }
};
byId("threshold").oninput = byId("window").oninput = run;
byId("pending").onchange = byId("find").oninput = render;
byId("export").onclick = () => {
  const body = JSON.stringify(report(cases, reviewed, threshold, minutes), null, 2);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], {type: "application/json"}));
  link.download = "traceglass-review.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
byId("reset").click();
