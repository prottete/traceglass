![Traceglass · an illuminated network through green glass](cover.jpg)

# Traceglass

**[Investigate the sample ↗](https://prottete.github.io/traceglass/)** · [Rule engine](engine.js) · [Tests](engine.test.js)

A local workbench for reviewing sign-in events. Change the time window, follow one account through a timeline and export a compact report without original identifiers.

![Traceglass showing the synthetic case queue and the orion timeline](preview.jpg)

## A five-minute investigation

The synthetic casebook has 39 distinct events and one repeated record. Start with three denials in five minutes.

| Account | What to look for |
| --- | --- |
| **orion** | Five denials precede a successful sign-in. A role change and an export follow on the same device. Check whether that activity was expected. |
| **vela** | One denial sits exactly on the five-minute boundary. Reduce the window to four minutes and the case drops out. The later export came from a different device. |
| **lyra** | Four denials fit into the shorter window. No linked follow-up appears in the data. |

Mark a case reviewed, hide reviewed cases and download a report. The export includes every match, including hidden cases. Changing the rule or dataset clears review marks. The app stores no history after reload.

## Bring a local file

Use one JSON object per line with UTC timestamps. Paste this example into a file named `case.jsonl` and open it with the default rule.

```jsonl
{"id":"a","at":"2026-01-14T09:00:00Z","account":"lab","device":"desk","outcome":"denied"}
{"id":"b","at":"2026-01-14T09:02:00Z","account":"lab","device":"desk","outcome":"denied"}
{"id":"c","at":"2026-01-14T09:03:00Z","account":"lab","device":"desk","outcome":"denied"}
{"id":"d","at":"2026-01-14T09:05:00Z","account":"lab","device":"desk","outcome":"accepted"}
{"id":"e","at":"2026-01-14T09:06:00Z","account":"lab","device":"desk","outcome":"export"}
```

- Limit files to 2 MiB and 10,000 records. Identifiers allow 1–64 ASCII letters, numbers, dots, underscores, hyphens and @ signs.
- Use UTC seconds or three fractional digits followed by Z. Outcomes are `denied`, `accepted`, `export` or `role_change`. The optional device defaults to `unknown`.
- Identical normalized records with one ID count once. Conflicting IDs reject the input. Unrecognized fields are dropped. Events with equal timestamps keep file order.

## What the rule can establish

Each acceptance consumes preceding denials for its account across devices. The lookback includes the boundary. A follow-up needs a matching account and known device within ten minutes, with no intervening acceptance on that pair. The queue prioritizes follow-ups, then recent sign-ins.

A shared device, missing records or clock errors can change the interpretation. A match is a reason to review the surrounding evidence. The app makes no determination of compromise.

Input stays in the page. Reports contain relative timing, outcomes, device-match flags, rule settings and review state. Distinctive event patterns can still identify an incident. Review reports before sharing.

## Run locally

Open `index.html` directly. Run `node --test` with Node 22 for the parser, correlation rules and report tests. The [browser check](browser-check.cjs) exercises the queue, filters, export and invalid-file handling in Chrome at two widths.

The cover is an AI-generated illustration. The activity chart is computed from the loaded events.
