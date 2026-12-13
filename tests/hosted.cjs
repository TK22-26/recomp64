const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const site = "https://example.test/catalog/";
    const local = path.resolve("site");
    const raw = fs.readFileSync("site/catalog.js","utf8").trim();
    const snapshot = JSON.parse(raw.slice(15,-1));
    const previous = {...snapshot,checked:new Date(Date.now()-40*3600000).toISOString(),firstSeen:{}};
    const expected=snapshot.games.flatMap(g=>g.projects.filter(p=>!p.unavailable)
      .map(p=>({id:g.id,when:snapshot.firstSeen[g.id+":"+p.repoId]})))
      .filter(row=>row.when>snapshot.launched).sort((a,b)=>b.when.localeCompare(a.when)||a.id-b.id)[0];
    const errors=[];
    let requests=0;
    page.on("pageerror", e=>errors.push(e.message));
    await page.route("**/*", async route => {
      const url=route.request().url();
      assert(url.startsWith(site));
      const file=path.resolve(local,url.slice(site.length)||"index.html");
      assert(file.startsWith(local+path.sep));
      if(file.endsWith("catalog.js")) {
        requests++;
        if(requests===1) return route.fulfill({contentType:"text/javascript",body:"window.CATALOG="+JSON.stringify(previous)+";"});
        await new Promise(r=>setTimeout(r,350));
      }
      await route.fulfill({path:file});
    });
    await page.goto(site);
    await page.fill("#search","yoshi");
    await page.waitForFunction(()=>document.querySelector("#cadence").textContent==="12-hour updates",null,{timeout:3500});
    assert.equal(await page.inputValue("#search"),"yoshi");
    assert.equal(requests,2);
    assert.equal(await page.evaluate(()=>window.CATALOG.checked),snapshot.checked);
    if(expected) assert.equal(await page.getAttribute("#recentGame","data-new-id"),String(expected.id));
    await page.click('[data-game="387"]');
    await page.waitForSelector("#panelTitle");
    assert.equal(page.url(),site+"#game/yoshis-story");
    assert.equal(await page.textContent("[data-copy]"),"Copy link");
    assert.deepEqual(errors,[]);
    console.log("Passed simulated Pages subpath, stale tab refresh, search retention and game URL.");
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1});
