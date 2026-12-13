const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const root=process.env.CATALOG_URL||pathToFileURL(path.resolve("site/index.html")).href;

(async()=>{
  const browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  try{
    await page.goto(root,{timeout:45000});
    const open=await page.evaluate(()=>window.CATALOG.games
      .filter(g=>g.projects.length===0).map(({id,title,region,year,priority})=>({id,title,region,year,priority})));
    const ids=()=>page.locator("#games [data-game]").evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.game)));
    const check=async expected=>{
      assert.deepEqual((await ids()).sort((a,b)=>a-b),expected.map(g=>g.id).sort((a,b)=>a-b));
      assert(await page.locator("[data-more]").isHidden());
    };
    const region=code=>page.locator('#finderRegions [data-region="'+code+'"]');
    const enter=async selector=>{
      assert.equal(await page.getAttribute(selector,"href"),"#find");
      await page.click(selector);
      await page.waitForURL(/#find/);
      await page.locator("h1",{hasText:"Find a game"}).waitFor();
      assert.equal(await page.innerText("h1"),"Find a game");
      for(const hidden of ["#tabs","#filter","#dashboard"])assert(await page.locator(hidden).isHidden(),hidden);
      await check(open);
    };
    await enter("#pickTitle a");
    await page.click("#home");
    await page.locator("#tabs").waitFor();
    await enter("#findNav");
    for(const width of [1366,768,390,320]){
      await page.setViewportSize({width,height:860});
      for(const view of ["list","grid"]){
        await page.click("#"+view);
        await page.locator("#games."+view).waitFor();
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),
          width+"px overflow in "+view);
      }
    }
    await page.fill("#search","A Bug's Life");
    await check([]);
    assert(await page.locator("#randomGame").isDisabled());
    await page.click("#clearFind");
    await check(open);
    await page.selectOption("#sort","za");
    assert.deepEqual(await ids(),open.map(g=>g.id).sort((a,b)=>b-a));
    for(const code of ["JP","PAL","NA",""]){
      await region(code).click();
      const matches=open.filter(g=>!code||g.region===code);
      await check(matches);
      assert.equal(await region(code).getAttribute("aria-pressed"),"true");
      assert.equal(parseInt(await region(code).locator(".regionNumbers span:last-child").textContent()),matches.length);
      assert.equal(parseInt(await page.innerText("#findCount")),matches.length);
    }
    await page.click("#findPriority");
    const priority=open.filter(g=>g.priority);
    await check(priority);
    const chosen=priority[0]||open[0];
    if(!priority.length)await page.click("#findPriority");
    await region(chosen.region).click();
    await page.selectOption("#findYear",String(chosen.year));
    await check((priority.length?priority:open).filter(g=>g.region===chosen.region&&g.year===chosen.year));
    await page.fill("#search",chosen.title);
    await check([chosen]);
    const url=page.url();
    await page.click("#randomGame");
    await page.locator("dialog[open]").waitFor();
    assert.equal(await page.textContent("#panelTitle"),chosen.title);
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({state:"hidden"});
    await page.waitForURL(url);
    const verifyFilters=async()=>{
      assert.equal(await page.inputValue("#search"),chosen.title);
      assert.equal(await page.inputValue("#findYear"),String(chosen.year));
      assert.equal(await region(chosen.region).getAttribute("aria-pressed"),"true");
      assert.equal(await page.getAttribute("#findPriority","aria-pressed"),String(!!priority.length));
      assert.equal(await page.inputValue("#sort"),"za");
      await check([chosen]);
    };
    await verifyFilters();
    await page.reload({timeout:45000});
    await verifyFilters();
    await page.click("#home");
    await page.locator("#tabs").waitFor();
    assert(!new URL(page.url()).hash.startsWith("#find"));
    assert.deepEqual(errors,[]);
    console.log("Finder passed for",open.length,"games, both entry points, filters, random details, reload and four widths.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
