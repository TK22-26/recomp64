const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const root=process.env.CATALOG_URL||pathToFileURL(path.resolve("site/index.html")).href;

async function checkRecentLink(page,id,title){
  const link=page.locator("#recentGame");
  assert.equal(await link.getAttribute("data-new-id"),String(id));
  await link.press("Enter");
  await page.waitForSelector("dialog[open]");
  assert.equal(await page.textContent("#panelTitle"),title);
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog",{state:"hidden"});
}

// Exercise ordering even on launch day when no public additions have been recorded.
// Only this isolated page receives the synthetic history. No catalog files are changed.
async function checkRecentHistory(browser,errors){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
  page.setDefaultTimeout(5000);
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.addInitScript(()=>{
      Object.defineProperty(window,"CATALOG",{configurable:true,set(data){
        const now=Date.now();
        const at=hours=>new Date(now-hours*3600000).toISOString();
        data.checked=at(0);
        data.launched=at(72);
        data.firstSeen={};
        for(const g of data.games)g.projects=[];
        function add(id,repoId,repo,age,extra={}){
          data.games.find(g=>g.id===id).projects.push({
            repoId,repo,kind:"recomp",stars:1,pushed:at(1),archived:false,issues:true,...extra
          });
          data.firstSeen[id+":"+repoId]=at(age);
        }
        // Same timestamp, different game IDs. The shared repo has distinct dates per game.
        add(332,1001,"team/renamed-project",12,{kind:"decomp",additionalKinds:["port"],lead:true,source:"recomp.fyi"});
        add(181,1002,"team/shared",12,{lead:true});
        add(150,1002,"team/shared",36);
        add(387,1003,"team/launch-project",72);
        add(320,1004,"team/unavailable",2,{unavailable:true});
        Object.defineProperty(window,"CATALOG",{configurable:true,writable:true,value:data});
      }});
    });
    await page.goto(root,{timeout:45000});
    if(await page.getAttribute("#toggleDashboard","aria-expanded")==="false")await page.click("#toggleDashboard");
    const newer=page.locator("#newer"),older=page.locator("#older");
    const current=()=>page.getAttribute("#recentGame","data-new-id");
    assert.equal(await current(),"181");
    assert(await newer.isDisabled());
    assert(await older.isEnabled());
    assert.equal(await page.textContent("#recentGame .badge"),"Recomp");
    assert.equal(await page.innerText('article:has([data-game="181"]) .badges'),"Recomp");
    await older.press("Enter");
    assert.equal(await current(),"332");
    assert.deepEqual(await page.locator("#recentGame .badge").allTextContents(),["Decomp","Port"]);
    const dual=page.locator('article:has([data-game="332"])');
    assert.deepEqual(await dual.locator(".badges .badge").allTextContents(),["Decomp","Port"]);
    assert.match(await dual.innerText(),/1 project\b/);
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.CATALOG.games[331];
      return [g.stars,g.linked.length,g.gap,g.open];
    }),[1,1,true,false]);
    assert(await newer.isEnabled());
    await older.click();
    assert.equal(await current(),"150");
    assert(await older.isDisabled());
    await newer.click();
    assert.equal(await current(),"332");
    await page.click("#recentGame");
    await page.waitForSelector('dialog[open] a[href="https://github.com/team/renamed-project"]');
    assert.equal(await page.locator("dialog a.repo").count(),1);
    assert.deepEqual(await page.locator("dialog h3 .badge").allTextContents(),["Decomp","Port"]);
    assert.match(await page.innerText("dialog"),/Found via recomp\.fyi/);
    assert.doesNotMatch(await page.innerText("dialog"),/Matched by title/);
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog",{state:"hidden"});
    await newer.click();
    assert.equal(await current(),"181");
    assert(await newer.isDisabled());
  }finally{await page.close()}
}

(async()=>{
  const browser=await chromium.launch();
  const p=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:"reduce"});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  p.setDefaultTimeout(5000);
  try{
    await p.goto(root,{timeout:45000});
    const dashboard=p.locator("#dashboard");
    const toggle=p.locator("#toggleDashboard");
    const body=p.locator("#dashboardBody");
    const recent=body.locator("#recent");
    const pick=p.locator("#pickGame");
    const coverage=key=>dashboard.locator(`[data-coverage="${key}"]`);
    const bar=year=>dashboard.locator(`[data-year="${year}"]`);
    const panel=name=>dashboard.locator(`[data-panel="${name}"]`);
    const expand=async()=>{
      if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
      await body.waitFor({state:"visible"});
    };
    const games=await p.evaluate(()=>window.CATALOG.games.map(({id,title,year,region,projects})=>({
      id,title,year,region,hasRecomp:projects.some(x=>x.kind==="recomp" || x.additionalKinds?.includes("recomp")),listed:projects.length>0
    })));
    assert.equal(games.length,388);
    const groups={
      open:games.filter(g=>!g.listed),
      gap:games.filter(g=>g.listed&&!g.hasRecomp),
      recomp:games.filter(g=>g.hasRecomp)
    };
    const candidates=groups.open;
    const years=[...new Set(games.map(g=>g.year))].sort();
    const byYear=year=>candidates.filter(g=>g.year===year);
    const count=async btn=>Number(await btn.locator("strong").textContent());
    const shuffle=p.locator("#shuffle");
    const checkPicker=async(results,label)=>{
      const eligible=results.filter(g=>!g.listed);
      assert.equal(await shuffle.isDisabled(),eligible.length<2,label+" shuffle availability");
      if(!eligible.length){
        assert.equal(await pick.count(),0,label+" must not suggest an existing project");
        assert(await p.locator("#suggestion [data-find]").isVisible(),label+" open games shortcut");
        return;
      }
      const id=Number(await pick.getAttribute("data-pick-id"));
      const game=eligible.find(g=>g.id===id);
      assert(game,label+" must suggest a game in these results with zero projects");
      return game;
    };
    const checkResults=async(expected,label)=>{
      assert.equal(parseInt(await p.textContent("#results"),10),expected.length,label+" result count");
      const ids=await p.locator("#games [data-game]").evaluateAll(els=>els.map(el=>Number(el.dataset.game)));
      assert.equal(ids.length,Math.min(40,expected.length),label+" first page");
      const allowed=new Set(expected.map(g=>g.id));
      assert(ids.every(id=>allowed.has(id)),label+" returned a game outside the selected group");
    };

    await expand();
    await checkPicker(games,"First visit");
    const latest=await p.evaluate(()=>{
      const {games,firstSeen,launched}=window.CATALOG;
      return games.flatMap(g=>g.projects.filter(project=>!project.unavailable).map(project=>({
        id:g.id,title:g.title,when:Date.parse(firstSeen[g.id+":"+project.repoId])
      }))).filter(item=>item.when>Date.parse(launched))
        .sort((a,b)=>b.when-a.when||a.id-b.id)[0];
    });
    await recent.waitFor({state:latest?"visible":"hidden"});
    if(latest)await checkRecentLink(p,latest.id,latest.title);
    else assert(await p.locator("#recentGame").isHidden(),"Launch listings must not appear as new");
    assert.equal(await toggle.getAttribute("aria-controls"),"dashboardBody");
    await toggle.press("Space");
    await body.waitFor({state:"hidden"});
    assert(await recent.isHidden());
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    await p.reload({timeout:45000});
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    assert(await body.isHidden());
    await toggle.press("Enter");
    await body.waitFor({state:"visible"});
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    await p.click("#saved");
    assert(await dashboard.isHidden());
    assert(await recent.isHidden());
    await p.click("#home");
    await dashboard.waitFor({state:"visible"});
    await expand();

    // Registered and automatically matched projects use their actual types on cards.
    await p.fill("#search","a bugs life");
    await checkPicker(games.filter(g=>g.id===7),"A Bug's Life");
    const bug=p.locator("article").filter({has:p.locator('[data-game="7"]')});
    assert.equal(await bug.locator(".badge.decomp").innerText(),"Decomp");
    await p.click("#list");
    assert.equal(await bug.locator(".badge.decomp").innerText(),"Decomp");
    await bug.locator("[data-game]").click();
    await p.waitForSelector("dialog[open]");
    assert.equal(await p.innerText("dialog h3 .badge.decomp"),"Decomp");
    assert.equal(await p.locator("dialog a[href='https://github.com/RetroReversing/a-bugs-life-n64-decomp']").count(),1);
    assert.doesNotMatch(await p.innerText("dialog"),/needs review|possible match|matched by title/i);
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog",{state:"hidden"});
    await p.click("#grid");
    assert.equal(await p.evaluate(()=>window.CATALOG.games[6].projects.some(x=>
      x.repo==="RetroReversing/a-bugs-life-n64-decomp" && x.kind==="decomp" && !x.lead)),true);
    await p.click("#suggestion [data-find]");
    await p.waitForSelector("#finderRegions");
    assert.equal(await p.locator("#games [data-game]").count(),groups.open.length);
    assert.equal(await p.locator("#games .badge:not(.open)").count(),0);
    await p.click("#home");

    // The charts describe the full catalog even after a narrow search and region filter.
    await p.click("#filter");
    await p.selectOption('select[name="region"]',"JP");
    await p.click("#apply");
    await p.fill("#search","zelda");
    assert.equal(await recent.isVisible(),!!latest);
    if(latest)assert.equal(await p.getAttribute("#recentGame","data-new-id"),String(latest.id));
    for(const [key,expected] of Object.entries(groups)){
      await expand();
      const button=coverage(key);
      assert.equal(await count(button),expected.length,key+" legend");
      await button.press("Enter");
      assert.equal(await p.inputValue("#search"),"");
      await checkResults(expected,key);
      await checkPicker(expected,key);
      assert.equal(await recent.isVisible(),!!latest);
    }
    for(const code of ["NA","JP","PAL"]){
      const expected=games.filter(g=>g.region===code);
      const reported=expected.filter(g=>g.listed).length;
      const button=p.locator(`#regionsPanel [data-region="${code}"]`);
      assert.equal(Number(await button.locator(".regionName b").textContent()),expected.length);
      assert.equal(parseInt(await button.locator(".regionNumbers span:first-child").textContent()),reported);
      assert.equal(parseInt(await button.locator(".regionNumbers span:last-child").textContent()),expected.length-reported);
      await button.click();
      await checkResults(expected,code+" region");
      await checkPicker(expected,code+" region");
    }
    for(const year of years){
      await expand();
      const expected=byYear(year);
      assert.equal(await count(bar(year)),expected.length,year+" bar");
      assert.equal(await bar(year).isDisabled(),!expected.length,year+" availability");
      if(expected.length){
        await bar(year).click();
        await checkResults(expected,String(year));
        await checkPicker(expected,String(year));
        if(await shuffle.isEnabled()){
          await shuffle.click();
          await checkPicker(expected,year+" after Shuffle");
        }
      }
    }
    await expand();
    await p.click("#allCandidates");
    await checkResults(candidates,"All candidates");
    await p.click("#home");
    await expand();
    const first=await checkPicker(games,"Full catalog");
    await shuffle.press("Enter");
    const chosen=await checkPicker(games,"Full catalog after Shuffle");
    assert.notEqual(first.id,chosen.id);
    await pick.click();
    await p.waitForSelector("dialog[open]");
    assert.equal(await p.textContent("#panelTitle"),chosen.title);
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog",{state:"hidden"});
    console.log("Dashboard counts, filtering, candidate selection, keyboard and saved view passed.");

    const panels={coverage:coverage("open"),regions:p.locator('#regionsPanel [data-region="NA"]'),years:bar(1999),pick};
    for(const width of [320,360,390,480,620,760,761,820,930,1024,1200,1440,1920]){
      await p.setViewportSize({width,height:880});
      await expand();
      for(const [key,content] of Object.entries(panels)){
        if(width<=760)await panel(key).click();
        await content.waitFor({state:"visible"});
        assert.equal(await recent.isVisible(),!!latest,width+"px recent additions on "+key);
        const overflow=await dashboard.evaluate(el=>{
          const max=document.documentElement.clientWidth;
          return [el,...el.querySelectorAll("#dashboardBody,button,a")].filter(node=>{
            const r=node.getBoundingClientRect();
            return r.width>0&&(r.left< -1||r.right>max+1||node.scrollWidth>node.clientWidth+8);
          }).map(node=>node.id||node.className||node.tagName);
        });
        assert.deepEqual(overflow,[],width+"px overflow on "+key);
      }
      if(width===390){
        await panel("years").click();
        await bar(1999).click();
        await checkResults(byYear(1999),"Mobile year chart");
        await p.click("#home");
      }
    }
    await checkRecentHistory(browser,errors);
    console.log("Recently added dates, public listings, ordering, stable IDs and navigation passed.");
    assert.deepEqual(errors,[]);
    console.log("Dashboard navigation and responsive layouts passed at 13 widths.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
