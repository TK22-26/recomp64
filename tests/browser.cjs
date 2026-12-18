const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const root=process.env.CATALOG_URL||pathToFileURL(path.resolve("site/index.html")).href;
(async()=>{
  const browser=await chromium.launch();
  const errors=[];
  const p=await browser.newPage({viewport:{width:1366,height:850}});
  p.setDefaultTimeout(3500);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  try{
    await p.goto(root);
    const click=target=>p.locator(target).first().click();
    const gameCount=()=>p.locator("article").count();
    const close=async()=>{
      await p.keyboard.press("Escape");
      await p.waitForSelector("dialog",{state:"hidden"});
    };
    assert.equal(await gameCount(),40);
    const total=await p.evaluate(()=>window.CATALOG.games.length);
    assert.equal(total,388);
    await p.mouse.click(...await p.locator("article .boxart").first().evaluate(el=>{
      const r=el.getBoundingClientRect();return [r.x+10,r.y+10]
    }));
    await p.waitForSelector("dialog[open]");
    await close();
    await p.keyboard.press("/");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"search");
    // The native dialog dispatches close asynchronously. Search must keep focus
    // if the user presses / between the history change and that close event.
    const afterClose=await p.evaluate(async()=>{
      const link=document.querySelector("article h2 a");
      const opened=new Promise(resolve=>window.addEventListener("hashchange",resolve,{once:true}));
      link.focus();link.click();await opened;
      const closed=new Promise(resolve=>document.querySelector("dialog").addEventListener("close",resolve,{once:true}));
      window.addEventListener("hashchange",()=>document.dispatchEvent(new KeyboardEvent("keydown",{key:"/",bubbles:true})),{once:true});
      document.querySelector("dialog .close").click();
      await closed;
      return document.activeElement.id;
    });
    assert.equal(afterClose,"search");
    await p.fill("#search","TK22-26");
    const owned=await p.evaluate(()=>window.CATALOG.games.filter(g=>
      g.projects.some(project=>project.repo.toLowerCase().startsWith("tk22-26/"))).map(g=>g.id));
    assert.deepEqual((await p.locator("article [data-game]").evaluateAll(els=>els.map(el=>Number(el.dataset.game))))
      .sort((a,b)=>a-b),owned);
    await click('[data-game="150"]');
    await p.waitForSelector('dialog a[href="https://github.com/TK22-26/JetForceGemini-Recomp"]');
    const deep=p.url();
    await click("dialog .save");
    await close();
    await click("#saved");
    assert.equal(await gameCount(),1);
    await p.reload();await click("#saved");assert.equal(await gameCount(),1);
    await click("article .save");
    assert.equal(await gameCount(),0);
    await click("[data-empty]");
    await p.goto(deep);
    await p.waitForSelector("dialog[open]");
    await click(".close");
    await p.waitForSelector("dialog",{state:"hidden"});
    for(const [id,repo,types,board] of [
      [3,"TK22-26/PetalPact64",["recomp"]],
      [292,"TK22-26/Caper64",["decomp","port"],"scooby-doo-classic-creep-capers-n64"],
      [387,"damobeanrod/yoshis-story-recomp",["recomp"],"yoshis-story-n64"]
    ]){
      await p.fill("#search",repo);
      assert.equal(await gameCount(),1,repo);
      for(const kind of types)assert(await p.locator("article .badge."+kind).isVisible());
      await click('[data-game="'+id+'"]');
      await p.waitForSelector("dialog[open]");
      const link=p.locator('dialog a[href="https://github.com/'+repo+'"]');
      assert.equal(await link.count(),1);
      const section=link.locator("xpath=ancestor::section");
      for(const kind of types)assert(await section.locator("h3 .badge."+kind).isVisible());
      if(board)assert(await p.locator('dialog a[href="https://recomp.fyi/game/'+board+'"]').isVisible());
      await close();
    }
    await p.fill("#search","pokemon");
    assert(await gameCount()>=4);
    await p.fill("#search","bomBerMAN 64");
    assert.equal(await gameCount(),3);
    await click("#home");
    await click("#filter");
    await p.selectOption('select[name="region"]',"JP");
    assert.match(await p.textContent("#apply"),/85 games/);
    await click("#apply");await click("[data-reset]");
    await click('[data-tab="open"]');
    assert.equal(await p.locator(".game .badge:not(.open)").count(),0);
    await p.selectOption("#sort","priority");
    await click("article h2 a");
    await p.waitForSelector('.guidance');
    assert.match(await p.textContent(".guidance"),/Open candidate/);
    await close();
    await click('[data-tab="gap"]');
    assert.equal(await p.locator("article .recomp").count(),0);
    await click('[data-tab="help"]');
    if(await gameCount()){
      await click("article h2 a");
      await p.waitForSelector('.tasks a[href*="/issues/"]');
      await close();
    }
    await click("#home");
    await p.selectOption("#sort","az");
    await click("#list");
    assert(await p.locator(".list .owners").first().isVisible());
    await click("#grid");
    while(await p.locator("[data-more]").count()){
      await click("[data-more]");
    }
    assert.equal(await gameCount(),388);
    assert.equal(await p.evaluate(()=>new Set([...document.querySelectorAll("article h2 a")].map(el=>el.hash)).size),388);
    const stats=await p.evaluate(async()=>{
      let links=0,broken=[];
      const next=()=>new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
      const entries=[...document.querySelectorAll("article h2 a")];
      for(const [i,element] of entries.entries()){
        const done=next(); location.hash=element.hash; await done;
        const game=window.CATALOG.games[+element.dataset.game-1];
        const modal=document.querySelector('dialog[open]');
        if(!modal || modal.querySelector('h2').textContent!==game.title)throw Error(element.hash);
        if(modal.querySelector("details")) throw Error("Unexpected detail footer on "+element.hash);
        const types=new Set(game.projects.flatMap(p=>[p.kind,...(p.additionalKinds||[])]));
        const labels=new Set([...modal.querySelectorAll("section h3 .badge")].map(el=>el.textContent.toLowerCase()));
        if(types.size!==labels.size||[...types].some(k=>!labels.has(k)))throw Error("Wrong project types "+element.hash);
        if(game.board && modal.querySelector(".fineprint a").href!=="https://recomp.fyi"+game.board)
          throw Error("Wrong board link "+element.hash);
        for(const project of game.projects){
          if(project.unavailable)continue;
          const repos=[...modal.querySelectorAll("a")].filter(a=>a.href==="https://github.com/"+project.repo);
          if(repos.length!==1)throw Error(project.repo);
          const label=repos[0].closest("li").textContent;
          if(label.includes("Found via recomp.fyi")!==(project.source==="recomp.fyi") ||
             label.includes("Matched by title")!==Boolean(project.lead&&!project.source))throw Error("Wrong source "+project.repo);
          links++;
        }
        const img=modal.querySelector('img');
        img.loading="eager";
        try{await img.decode()}catch{broken.push(i)}
      }
      return {links,broken};
    });
    assert.deepEqual(stats.broken,[]);
    console.log("Checked all 388 detail views, images and",stats.links,"repository links");
    await p.goto(root.split("#")[0]+"#");
    await p.waitForSelector("dialog",{state:"hidden"});
    await click("#home");
    for(const w of [320,360,390,414,480,620,640,700,768,820,930,1024,1200,1440,1920]){
      await p.setViewportSize({width:w,height:880});
      for(const v of ["list","grid"]){
        await click("#"+v);
        const overflow=await p.evaluate(()=>{
          const right=document.documentElement.clientWidth;
          return [...document.querySelectorAll(".tabs,.tools,.nav,.toolbar,.game, .views")].filter(el=>el.scrollWidth>el.clientWidth+8||el.getBoundingClientRect().right>right+1).map(el=>el.className)
        });
        assert.deepEqual([...new Set(overflow)],[],w+"px "+v+" overflow "+overflow.slice(0,3));
      }
      await click("article h2 a");
      await p.waitForSelector("dialog[open]");
      assert(await p.evaluate(()=>{const el=document.querySelector("dialog");return el.scrollWidth<=el.clientWidth+1}),"detail width "+w);
      await close();
    }
    console.log("Search, filters, bookmarks, deep links and 15 screen widths passed.");
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
