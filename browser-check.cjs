const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

async function check() {
  const browser = await chromium.launch({channel:"chrome", headless:true});
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({viewport:{width, height:900}});
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("request", req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
      await page.goto(pathToFileURL(path.join(__dirname, "index.html")).href);
      const text = selector => page.locator(selector).textContent();
      assert.equal(await text("#total"), "3");
      assert.equal(await page.locator("#evidence li").count(), 8);
      await page.locator("#window").press("ArrowLeft");
      assert.equal(await text("#total"), "2");
      await page.click("#evidence button");
      assert.equal(await text("#done"), "1");
      await page.check("#pending");
      assert.equal(await text("#evidence h2"), "lyra");
      const saved = page.waitForEvent("download");
      await page.click("#export");
      const report = require("node:fs").readFileSync(await (await saved).path(), "utf8");
      assert.equal(JSON.parse(report).cases.length, 2);
      await page.setInputFiles("#file", {name:"bad.jsonl", mimeType:"text/plain", buffer:Buffer.from("bad")});
      await page.getByText(/Previous data retained/).waitFor();
      assert.equal(await text("#total"), "2");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      console.log("Local interaction and layout passed at " + width + "px");
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
