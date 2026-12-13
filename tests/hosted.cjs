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
    // A newly listed project must leave a filtered finder after a live refresh.
    const fixture=structuredClone(previous);
    fixture.games.find(g=>g.id===7).projects=[];
    const finder=await browser.newPage();
    let publish;
    const ready=new Promise(resolve=>{publish=resolve});
    await finder.route("**/*",async route=>{
      const url=route.request().url();
      assert(url.startsWith(site));
      const file=path.resolve(local,url.slice(site.length)||"index.html");
      assert(file.startsWith(local+path.sep));
      if(file.endsWith("catalog.js")){
        if(route.request().resourceType()==="script")
          return route.fulfill({contentType:"text/javascript",body:"window.CATALOG="+JSON.stringify(fixture)+";"});
        await ready;
      }
      await route.fulfill({path:file});
    });
    await finder.goto(site+"#find?region=NA&q=bugs+life");
    await finder.waitForSelector('#games [data-game="7"]',{timeout:3000});
    publish();
    await finder.waitForSelector("#games [data-game]",{state:"detached",timeout:3500});
    assert.equal(await finder.inputValue("#search"),"bugs life");
    assert(await finder.isDisabled("#randomGame"));
    const openNA=snapshot.games.filter(g=>g.region==="NA" && !g.projects.length).length;
    assert.equal(parseInt(await finder.innerText('#finderRegions [data-region="NA"] .regionNumbers span:last-child')),openNA);
    console.log("Passed Pages subpath, stale tab refresh, preserved search, game URL and finder refresh.");
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1});
