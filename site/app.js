"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const paths = {
    info: "M12 11v5m0-9v.1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
    bookmark: "M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z",
    refresh: "M21 5v6h-6M3 19v-6h6M4 9a8.6 8.6 0 0 1 14.6-3l2.4 5M3 13l2.4 5A8.6 8.6 0 0 0 20 15",
    search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0M16 16l5 5",
    filter: "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
    sort: "M4 6h12M4 11h8M4 16h5m9-6v10m-3.5-3.5L18 20l3.5-3.5",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    list: "M8 5h13M8 12h13M8 19h13M3 5h.7M3 12h.7M3 19h.7",
    down: "m6 9 6 6 6-6", arrow: "M5 12h14m-6-6 6 6-6 6", out: "M6 18 18 6M7 6h11v11",
    close: "m6 6 12 12M18 6 6 18", check: "m4 12 5 5L20 6",
    link: "M9 15l6-6m-4-3 2-2a5 5 0 0 1 7 7l-2 2M6 11l-2 2a5 5 0 0 0 7 7l2-2",
    star: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
    repo: "M5 18V5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1 0-4h12M9 3v8l2.5-2 2.5 2V3",
    chart: "M4 20v-6h3v6zM11 20V4h3v16zM18 20V9h3v11Z",
    history: "M3 3v6h6M3.6 9a9 9 0 1 1 .1 6M12 7v5l3 2",
    shuffle: "M3 6h2c5 0 7 12 12 12h4m-3-3 3 3-3 3M3 18h2c2 0 3.4-2 5-4.5M14 9c1-2 2-3 4-3h3m-3-3 3 3-3 3"
  };
  const icon = (name, fill=false) => `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="${fill ? "currentColor" : "none"}"><path d="${paths[name]}"/></svg>`;
  document.querySelectorAll("[data-icon]").forEach(el => el.outerHTML = icon(el.dataset.icon));
  const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fold = text => text.replaceAll("⅓","13").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");
  const ext = (url, label, cls="") => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon("out")}</a>`;
  const fmt = (date, includeTime=false) => new Date(date).toLocaleString("en-US", {
    month:"short",day:"numeric",year:"numeric",...(includeTime ? {hour:"numeric",minute:"2-digit",timeZoneName:"short"} : {})
  });
  const region = {NA: "North America", JP: "Japan only", PAL: "PAL, no NA release"};
  const types = {recomp:"Recomp",decomp:"Decomp",port:"Port"};
  const projectKinds = p => [p.kind,...(p.additionalKinds || [])];
  const badge = k => `<span class="badge ${k}">${types[k]}</span>`;
  const labels = {all:"All games",tracked:"With projects",open:"Open candidates", gap:"Other work only", help:"Help wanted"};
  const panel = $("panel");
  if (window.CATALOG?.games?.length !== 388) {
    $("updated").textContent = "Data unavailable";
    $("games").textContent = "The catalog could not load. Check that catalog.js is beside index.html and reload.";
    return;
  }
  let {games,checked} = window.CATALOG;
  const unique = list => [...new Set(list)];
  const titles = {90:"Animal Forest", 121:"GoldenEye", 322:"Super Robot Wars 64", 325:"Superman 64", 300:"Tsumi to Batsu",47:"Bust-A-Move 99",5:"64 Oozumou",6:"64 Oozumou 2",309:"Lylat Wars",150:"Star Twins", 331:"Zelda MM",332:"Zelda OOT",320:"SM64",181:"MK64",78:"DKR",80:"DK64"};
  function prepare(g, catalog) {
    g.linked = g.projects.filter(p => !p.unavailable);
    for (const p of g.linked) {
      const stamp=catalog.firstSeen?.[`${g.id}:${p.repoId}`];
      if (stamp>catalog.launched) p.added=stamp;
    }
    g.owners = unique(g.linked.map(p => p.repo.split("/")[0]));
    const kinds = new Set(g.projects.flatMap(projectKinds));
    g.kinds = Object.keys(types).filter(k => kinds.has(k));
    g.open = g.projects.length === 0;
    g.gap = !g.open && !g.kinds.includes("recomp");
    g.help = g.linked.reduce((n,p)=>n+(p.tasks?.length || 0),0);
    g.stars = g.linked.reduce((sum,p) => sum+p.stars,0);
    g.recent = Math.max(0,...g.linked.map(p=>Date.parse(p.pushed)||0));
    g.terms = [g.title,titles[g.id],g.cover.split(" (")[0],...g.projects.map(p=>p.repo)].filter(Boolean).map(fold);
    g.slug = g.title.replaceAll("⅓","13").normalize("NFKD").replace(/\p{M}|['’]/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"");
  }
  games.forEach(g=>prepare(g,window.CATALOG));
  let persistent = true;
  function read(key, fallback) {
    try {return JSON.parse(localStorage.getItem("recomp64."+key)) ?? fallback;}
    catch {persistent=false; return fallback;}
  }
  function write(key, value) {
    try {localStorage.setItem("recomp64."+key,JSON.stringify(value));}
    catch {persistent=false;}
  }
  const saved = new Set(read("saved",[]));
  let library=false, finding=false, catalogSort="stars", tab="all", view=read("view","grid")==="list"?"list":"grid";
  const blank = () => ({region:"",kind:"",year:"",priority:false});
  let filters=blank(), limit=40, detail=null, timer, returnTo, originHash=false;
  const belongs = (g, group) => group==="all" || (group==="tracked" ? g.linked.length>0 : g[group]);
  const sorters = {
    stars:(a,b)=>b.stars-a.stars, recent:(a,b)=>b.recent-a.recent,
    projects:(a,b)=>b.linked.length-a.linked.length, az:(a,b)=>a.id-b.id, za:(a,b)=>b.id-a.id,
    newest:(a,b)=>b.year-a.year, oldest:(a,b)=>a.year-b.year,
    priority:(a,b)=>(a.priority||999)-(b.priority||999)
  };
  const selected = (id, value) => $(id).setAttribute("aria-pressed",String(value));
  const count = (n, word) => `${n} ${word}${n===1?"":"s"}`;
  const asOf = () => {
    $("updated").textContent = "Checked " + fmt(checked,true);
    $("cadence").className="";
    $("cadence").textContent = location.protocol==="file:" ? "Local preview" : "12-hour updates";
    if (Date.now()-Date.parse(checked)>36*3600000) {
      $("cadence").textContent = "Snapshot may be out of date";
      $("cadence").className="stale";
    }
  };
  asOf();
  setInterval(asOf,3600000);
  // Hosted tabs pick up the next deployment without resetting filters or interrupting a dialog.
  let lastAttempt=0;
  async function checkForChanges() {
    if (document.hidden || panel.open || location.protocol==="file:" ||
        Date.now()-Date.parse(checked)<11*3600000 || Date.now()-lastAttempt<600000) return;
    lastAttempt=Date.now();
    try {
      const response=await fetch("catalog.js",{cache:"no-cache"});
      if(!response.ok) return;
      const source=(await response.text()).trim();
      if(!source.startsWith("window.CATALOG=") || !source.endsWith(";")) return;
      const next=JSON.parse(source.slice(15,-1));
      if(panel.open || !(Date.parse(next.checked)>Date.parse(checked)) ||
         next.games?.length!==games.length || next.games.some((g,i)=>g.id!==games[i].id || g.title!==games[i].title)) return;
      next.games.forEach(g=>prepare(g,next));
      window.CATALOG=next; games=next.games; checked=next.checked;
      asOf(); render(false); notice("Catalog updated");
    } catch {
      // Retain the visible snapshot and its timestamp when the connection drops.
      asOf();
    }
  }
  if (location.protocol!=="file:") {
    setInterval(checkForChanges,900000);
    document.addEventListener("visibilitychange", checkForChanges);
    panel.addEventListener("close", checkForChanges);
  }
  function notice(text) {
    clearTimeout(timer);
    $("toast").textContent = text;
    timer = setTimeout(()=>{$("toast").textContent="";},2500);
  }
  function badges(g) {
    if(g.open) return '<span class="badge open">Open candidate</span>';
    if(!g.linked.length) return '<span class="badge unavailable">Unavailable</span>';
    return g.kinds.map(badge).join("");
  }
  function bookmark(g, full=false) {
    const on = saved.has(g.id);
    const label = on ? "Remove " + g.title + " from saved games" : "Save " + g.title;
    return `<button class="save ${full?"control":""}" aria-label="${esc(label)}" title="${esc(label)}" data-save="${g.id}" aria-pressed="${on}">${icon("bookmark",on)}${full?(on?"Saved":"Save"):""}</button>`;
  }
  function covers(g) {
    return `<div class="boxart ${g.region==="JP"?"japan":""}"><img src="assets/covers/${g.id}.webp" alt="" loading="lazy" decoding="async"></div>`;
  }
  function card(g) {
    const owners = g.owners.slice(0,2).map(esc).join(", ");
    return `<article class="game">
      ${covers(g)}
      <div class="identity">
        <h2><a href="#game/${g.slug}" data-game="${g.id}">${esc(g.title)}</a></h2>
        <div class="meta">${g.year}<b>·</b>${finding?region[g.region]:g.region} ${finding?"":`<b>·</b>${count(g.linked.length,"project")}`}</div>
      </div>
      ${finding ? (g.priority?`<span class="pickFlag">${icon("star")} Priority pick</span>`:"") : `
      <div class="badges">${badges(g)}${tab==="help"?`<span class="taskCount">${count(g.help,"task")}</span>`:""}</div>
      <div class="owners">${owners || (g.open?"No listing":"Unavailable")} ${g.owners.length>2?`<small>+${g.owners.length-2}</small>`:""}</div>
      <div class="last">${g.recent?fmt(g.recent):"—"}</div>`}
      <div class="marker">${bookmark(g)}</div>
    </article>`;
  }

  // Charts always describe the full catalog. The picker follows the filtered results.
  const coverageLabels={recomp:"Recomp listed", gap:"Other work only", open:"No project listed"};
  const withoutRecomp = g => !g.kinds.includes("recomp");
  const dashboard=$("dashboard"), body=$("dashboardBody");
  const toggle=$("toggleDashboard");
  let snapshot, picked, poolKey;
  const seen=new Set();
  function expandDashboard(expanded) {
    body.hidden=!expanded;
    toggle.setAttribute("aria-expanded",String(expanded));
  }
  expandDashboard(!read("hideDashboard",false));
  toggle.onclick=()=>{
    expandDashboard(body.hidden);
    write("hideDashboard",body.hidden);
  };

  // Counts include unavailable repositories. A listing does not mean a finished game.
  function drawRegions(container, finder) {
    const labels=finder?{"":"All regions",...region}:region;
    const key=`<div class="regionKey"><h2>Games by region</h2>
      <span>Work reported</span><span>Nothing reported</span></div>`;
    const charts=Object.entries(labels).map(([code,label])=>{
      const group=games.filter(g=>!code || g.region===code);
      const total=group.length, open=group.filter(g=>g.open).length;
      const listed=total-open;
      const percent=total?Math.round(100*listed/total):0;
      const description=`${label}, ${total} games. Work reported for ${listed} (${percent}%). Nothing reported for ${open} (${100-percent}%).`;
      return `<button class="regionChart" data-region="${code}" aria-controls="games"
          aria-label="${description} ${finder?"Filter open games":"Show games"}" title="${description}">
        <span class="regionName">${label}<b>${total}</b></span>
        <span class="regionBar" aria-hidden="true"><span style="width:${total?100*listed/total:0}%"></span></span>
        <span class="regionNumbers"><span>${listed} <small>(${percent}%)</small></span><span>${open} <small>(${100-percent}%)</small></span></span>
      </button>`;
    }).join("");
    container.innerHTML=key+charts;
  }

  function markRegion(container) {
    for(const button of container.querySelectorAll("[data-region]"))
      button.setAttribute("aria-pressed",String(button.dataset.region===filters.region));
  }

  function drawCharts() {
    drawRegions($("regionsPanel"),false);
    const available=games.filter(g=>g.open);
    const gap=games.filter(g=>g.gap).length;
    const totals={recomp:games.length-available.length-gap, gap, open:available.length};
    const groups=Object.keys(coverageLabels);
    $("coverageTotal").textContent=games.length;
    let start=0;
    const gapSize=groups.filter(k=>totals[k]).length>1 ? 1.15 : 0;
    $("segments").innerHTML=groups.map(key=>{
      const size=100*totals[key]/games.length;
      const arc=`<circle class="segment c-${key}" data-slice="${key}" cx="55" cy="55" r="47" pathLength="100"
        stroke-dasharray="${Math.max(0,size-Math.min(gapSize,size/3))} 100" stroke-dashoffset="${-start}"/>`;
      start+=size;
      return size ? arc : "";
    }).join("");
    $("legend").innerHTML=groups.map(key=>`<button class="c-${key}" data-coverage="${key}"
        aria-controls="games" ${totals[key]?"":"disabled"}>
        <span>${coverageLabels[key]}</span><strong>${totals[key]}</strong>${icon("arrow")}
      </button>`).join("");
    $("allCandidates").querySelector("span").textContent=`All ${available.length}`;
    $("allCandidates").setAttribute("aria-label",`Show all ${available.length} games without a listed project`);
    $("allCandidates").disabled=!available.length;
    const columns=years.map(year=>({year,total:available.filter(g=>g.year===year).length}));
    const max=Math.max(1,...columns.map(c=>c.total));
    $("yearBars").innerHTML=columns.map(({year,total})=>{
      const description=`${year} · ${count(total,"game")} without a listed project.`;
      return `<button class="yearBar" data-year="${year}" aria-label="${description}" aria-controls="games"
          title="${description}" ${total?"":"disabled"}>
          <strong>${total}</strong>
          <span class="stack c-open" style="height:${total/max*62}%"></span>
          <span class="tick">${year}</span>
        </button>`;
    }).join("");
  }

  function drawRecent() {
    const entries=games.flatMap(g=>g.linked.filter(p=>p.added).map(p=>({g,p})))
      .sort((a,b)=>b.p.added.localeCompare(a.p.added) || a.g.id-b.g.id || a.p.repoId-b.p.repoId)
      .slice(0,10);
    $("recent").hidden=!entries.length;
    if(!entries.length) return;
    $("recentNav").hidden=entries.length===1;
    function showListing(index) {
      const {g,p}=entries[index];
      $("recentItem").innerHTML=`<a id="recentGame" data-new-id="${g.id}" href="#game/${g.slug}">
          ${covers(g)}
          <div class="listing">
            <strong title="${esc(g.title)}">${esc(g.title)}</strong>
            <span class="listingType">${projectKinds(p).map(badge).join("")}</span>
            <span class="listingOwner" title="${esc(p.repo)}">by ${esc(p.repo.split("/")[0])}</span>
          </div>
          <time datetime="${esc(p.added)}" title="First listed ${fmt(p.added,true)}">${fmt(p.added)}</time>
          ${icon("arrow")}
        </a>`;
      $("position").textContent=`${index+1} / ${entries.length}`;
      $("newer").disabled=index===0;
      $("older").disabled=index===entries.length-1;
      $("newer").onclick=()=>showListing(index-1);
      $("older").onclick=()=>showListing(index+1);
    }
    showListing(0);
  }

  // Every recorded project counts, even when its repository is unavailable.
  function chooseGame(candidates, shuffle) {
    const key=candidates.map(g=>g.id).join(",");
    if(key!==poolKey) {
      seen.clear();
      poolKey=key;
    }
    if(!candidates.length) {
      picked=null;
      return null;
    }
    if(candidates.includes(picked) && (!shuffle || candidates.length===1)) return picked;
    let choices=candidates.filter(g=>!seen.has(g.id) && g!==picked);
    if(!choices.length) {
      seen.clear();
      choices=candidates.filter(g=>g!==picked);
    }
    const picks=choices.filter(g=>g.priority).sort(sorters.priority);
    if(!shuffle && picks.length) {
      picked=picks[Math.floor(Date.parse(checked)/86400000)%picks.length];
    } else {
      picked=choices[Math.floor(Math.random()*choices.length)];
    }
    seen.add(picked.id);
    return picked;
  }

  function suggest(gamesInView, shuffle=false) {
    const candidates=gamesInView.filter(g=>g.open);
    const g=chooseGame(candidates,shuffle);
    $("shuffle").disabled=candidates.length<2;
    if(!g) {
      $("suggestion").innerHTML=`<div class="noPick">No open games in these results. <a data-find href="#find">Browse all open games ${icon("arrow")}</a></div>`;
      return;
    }
    if($("pickGame")?.dataset.pickId===String(g.id)) return;
    $("suggestion").innerHTML=`<a id="pickGame" data-pick-id="${g.id}" href="#game/${g.slug}">
        ${covers(g)}
        <div class="pickInfo">
          <div class="pickMeta">${g.year} · ${region[g.region]}</div>
          <strong title="${esc(g.title)}">${esc(g.title)}</strong>
          <span class="pickStatus c-open">No project listed</span>
          <span class="viewGame">View game ${icon("arrow")}</span>
        </div>
      </a>`;
  }

  function updateDashboard(shown) {
    dashboard.hidden=toggle.hidden=library || finding;
    if(library || finding)return;
    if(snapshot!==games) {
      snapshot=games;
      seen.clear();
      drawCharts();
      drawRecent();
    }
    markRegion($("regionsPanel"));
    const focus=tab==="gap" || tab==="open" ? tab : filters.kind;
    for(const el of $("legend").children) {
      el.setAttribute("aria-pressed",String(focus===el.dataset.coverage));
    }
    for(const bar of $("yearBars").children) {
      bar.setAttribute("aria-pressed",String(tab==="open" && filters.year===bar.dataset.year));
    }
    $("allCandidates").setAttribute("aria-pressed",String(tab==="open" && !filters.year));
    suggest(shown);
  }

  function dashboardFilter(group,year="",release="") {
    $("search").value="";
    filters=blank();
    tab="all";
    if(group==="gap" || group==="open") tab=group;
    else filters.kind=group;
    filters.year=year;
    filters.region=release;
    render();
    $("tabs").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    // Keep the charts and the first matches visible together when space permits.
    const anchor=window.innerHeight>=690 ? dashboard : $("tabs");
    anchor.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }

  dashboard.addEventListener("click",e=>{
    const item=e.target.closest("button, [data-slice]");
    if(!item || item.disabled) return;
    const {panel,coverage,year,slice}=item.dataset;
    if(panel) {
      body.dataset.active=panel;
      for(const btn of dashboard.querySelectorAll("[data-panel]"))
        btn.setAttribute("aria-pressed",String(btn===item));
    } else if(item.id==="shuffle") {
      suggest(searchPool(filters).filter(g=>belongs(g,tab)),true);
    } else if(coverage || slice) {
      dashboardFilter(coverage||slice);
    } else if(year || item.id==="allCandidates") {
      dashboardFilter("open",year);
    }
  });

  const matches = (g, f) => (!f.region || g.region===f.region) &&
    (!f.kind || (f.kind==="without" ? withoutRecomp(g) : g.kinds.includes(f.kind))) &&
    (!f.year || g.year===Number(f.year)) && (!f.priority || g.priority);
  function searchPool(f) {
    const query = $("search").value.trim().split(/\s+/).map(fold);
    const phrase=query.join("");
    const byTitle=query.length>1 && games.some(g=>g.terms[0].includes(phrase));
    return games.filter(g => (!finding || g.open) && (!library || saved.has(g.id)) && matches(g,f) &&
      (byTitle ? g.terms[0].includes(phrase) : query.every(q => g.terms.some(term => term.includes(q)))));
  }
  const finderOrders=["az","za","newest","oldest","priority"];
  const years=unique(games.map(g=>g.year)).sort();
  let regionSnapshot;
  for(const year of years) $("findYear").add(new Option(year,year));

  function setFinder(active) {
    if(finding===active)return;
    if(active)catalogSort=$("sort").value;
    finding=active;
    document.body.classList.toggle("finding",active);
    for(const id of ["finderRegions","yearControl","findPriority","finderSummary"]) $(id).hidden=!active;
    $("tabs").hidden=$("filter").hidden=active;
    if(active) $("findNav").setAttribute("aria-current","page");
    else $("findNav").removeAttribute("aria-current");
    const search=$("search");
    search.placeholder=active?"Search open games":"Search games, projects, or owners";
    search.setAttribute("aria-label",active?"Search open games":"Search games, projects, or repository owners");
    for(const option of $("sort").options) {
      option.hidden=option.disabled=active && !finderOrders.includes(option.value);
    }
    $("sort").value=active?"az":catalogSort;
  }

  // A game dialog has its own fragment. Back restores the same finder and filters.
  function openFinder() {
    const params=new URLSearchParams(location.hash.split("?")[1]);
    library=false;
    setFinder(true);
    filters=blank(); tab="all";
    if(Object.hasOwn(region,params.get("region"))) filters.region=params.get("region");
    if(years.map(String).includes(params.get("year"))) filters.year=params.get("year");
    filters.priority=params.get("priority")==="1";
    $("search").value=params.get("q")||"";
    $("sort").value=finderOrders.includes(params.get("sort"))?params.get("sort"):"az";
    render();
    window.scrollTo(0,0);
    document.querySelector("h1").focus({preventScroll:true});
  }

  function renderFinder(shown) {
    const available=games.filter(g=>g.open);
    document.querySelector("h1").textContent="Find a game";
    $("summary").textContent=`${count(available.length,"game")} with no listed project. Check with the community before starting.`;
    $("context").textContent="";
    if(regionSnapshot!==games) {
      drawRegions($("finderRegions"),true);
      regionSnapshot=games;
    }
    markRegion($("finderRegions"));
    $("findYear").value=filters.year;
    selected("findPriority",filters.priority);
    $("randomGame").disabled=!shown.length;
    $("findCount").textContent=count(shown.length,"game");
    const params=new URLSearchParams();
    if(filters.region)params.set("region",filters.region);
    if(filters.year)params.set("year",filters.year);
    if(filters.priority)params.set("priority","1");
    if($("search").value)params.set("q",$("search").value);
    $("clearFind").hidden=!params.size;
    if($("sort").value!=="az")params.set("sort",$("sort").value);
    const hash="#find"+(params.size?"?"+params:"");
    if(!detail && location.hash!==hash)history.replaceState(null,"",hash);
  }

  function renderCatalog(pool,shown) {
    $("tabs").innerHTML=Object.entries(labels).map(([key,name])=>`<button data-tab="${key}" aria-pressed="${key===tab}">${name} <span>${pool.filter(g=>belongs(g,key)).length}</span></button>`).join("");
    $("summary").textContent=library ? "Your bookmarked games, saved in this browser." : "Track recompilations, decompilations, and ports across all 388 retail games.";
    document.querySelector("h1").textContent=library ? "Saved games" : "Nintendo 64 Catalog";
    const active=Object.values(filters).filter(Boolean).length;
    $("filterCount").textContent=active||"";
    const tips={
      open:"No project found in the sources checked. Verify before you start.",
      gap:"Other work is listed, but no recompilation is recorded. Check with the existing teams first.",
      help:"These games have unassigned issues labeled “help wanted” or “good first issue”. Check each issue before you start."
    };
    const marked=[region[filters.region],filters.kind==="without"?"No recomp listed":types[filters.kind],filters.year,filters.priority?"Priority picks":""].filter(Boolean);
    if(tab==="all" && filters.kind==="without") tips.all="Check for other projects and alternate titles before you start.";
    const refine=active || $("search").value;
    $("context").innerHTML=`${tips[tab]?`<span>${tips[tab]}</span>`:""}${refine?`<span>${count(shown.length,"game")}${marked.length?" · "+marked.join(" · "):""}</span><button data-reset>Clear filters</button>`:""}`;
  }

  function render(reset=true) {
    if(reset) limit=40;
    const pool=searchPool(filters), order=$("sort").value;
    const shown=pool.filter(g=>belongs(g,tab)).sort((a,b)=>sorters[order](a,b)||a.id-b.id);
    updateDashboard(shown);
    selected("home",!library && !finding);
    selected("saved",library);
    $("savedCount").textContent=saved.size||"";
    if(finding) {
      limit=shown.length;
      renderFinder(shown);
    } else renderCatalog(pool,shown);
    selected("grid",view==="grid");
    selected("list",view==="list");
    $("results").textContent=count(shown.length, "game");
    $("games").className=view;
    $("games").innerHTML=(!finding && view==="list" && shown.length?'<div class="listHead"><span>Game</span><span>Project type</span><span>Repository owners</span><span>Latest push</span></div>':"")+shown.slice(0,limit).map(card).join("");
    const noSaves=library&&!saved.size;
    $("more").innerHTML=shown.length ? `<div>Showing ${Math.min(shown.length,limit)} of ${shown.length} games</div>${shown.length>limit?'<button class="control" data-more>Show more games '+icon("down")+'</button>':""}` :
      `<div class="empty">${icon(noSaves?"bookmark":"search")}<h2>${noSaves?"No saved games yet":"No matching games"}</h2><p>${noSaves?"Use the bookmark beside a title to keep it here.":"Try a shorter search or change your filters."}</p><button class="control" data-empty>${noSaves?"Browse catalog":"Reset search"}</button></div>`;
  }
  function resetAll() {
    filters=blank(); $("search").value=""; tab="all"; render();
  }
  const pageTitle=()=>finding?"Find a game · Recomp64":"Recomp64 · Nintendo 64 Catalog";
  function section(toSaved) {
    if(finding) {
      if(location.hash)history.pushState(null,"",location.href.split("#")[0]);
      setFinder(false);
      document.title=pageTitle();
    }
    library=toSaved;
    resetAll();
    window.scrollTo(0,0);
  }
  function show(html, cls) {
    if (!panel.open) returnTo=document.activeElement;
    panel.className=cls;
    panel.innerHTML=`<button class="close" aria-label="Close" data-close autofocus>${icon("close")}</button>${html}`;
    if(!panel.open) panel.showModal();
    panel.scrollTop=0;
  }
  function closePanel() {
    if(detail && originHash) {
      originHash=false;
      history.back();
    } else {
      if (detail) history.replaceState(null,"",location.href.split("#")[0]);
      detail=null; panel.close();
      document.title=pageTitle();
    }
  }
  panel.addEventListener("cancel",e=>{e.preventDefault();closePanel()});
  panel.addEventListener("close",()=>{
    // Native close may already have restored focus, or the next keyboard action moved it.
    if(!panel.open && document.activeElement===document.body && returnTo?.isConnected)
      returnTo.focus({preventScroll:true});
  });
  panel.addEventListener("click", e=>{
    const r=panel.getBoundingClientRect();
    if(e.target===panel && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) closePanel();
  });
  function filterPanel() {
    const select = (key,title,options) => `<label>${title}<select class="control" name="${key}">${Object.entries(options).map(([v,t])=>`<option value="${v}" ${filters[key]===v?"selected":""}>${t}</option>`).join("")}</select></label>`;
    show(`<h2 id="panelTitle">Filters</h2><form id="filterForm">
        ${select("region","Release group",{"":"All release groups",...region})}
        ${select("kind","Project type",{"":"All project types",without:"No recomp listed",recomp:"Recompilation",decomp:"Decompilation",port:"Port"})}
        <label>Catalog year<select name="year" class="control"><option value="">All years</option>${years.map(y=>`<option ${String(y)===filters.year?"selected":""}>${y}</option>`).join("")}</select></label>
        <label class="priority"><input type="checkbox" name="priority" ${filters.priority?"checked":""}>Priority picks only</label>
        <div class="actions"><button type="button" id="clearForm">Reset</button><button class="primary" id="apply" type="submit">Apply</button></div>
      </form>`,"small");
    const form=$("filterForm");
    const values=()=>({...Object.fromEntries(new FormData(form)),priority:form.elements.priority.checked});
    const update=()=>{$("apply").textContent="Show "+count(searchPool(values()).filter(g=>belongs(g,tab)).length,"game")};
    form.onchange=update;
    $("clearForm").onclick=()=>{form.querySelectorAll("select").forEach(s=>s.value="");form.elements.priority.checked=false;update()};
    form.onsubmit=e=>{e.preventDefault();filters=values();render();closePanel()};
    update();
  }
  function project(p) {
    const [owner,name]=p.repo.split("/");
    const url="https://github.com/"+p.repo;
    const heading=ext(url,owner+" / "+name,"repo");
    if(p.unavailable) return `<li><b>${esc(p.repo)}</b><small>Previously listed · Repository unavailable</small></li>`;
    const issues=ext(url+"/issues?q="+encodeURIComponent('is:open is:issue no:assignee'),"Unassigned issues");
    return `<li>${heading}<div class="activity">
      ${p.lead?`<span>${p.source==="recomp.fyi"?"Found via recomp.fyi":"Matched by title"}</span>`:""}
      ${p.archived?"<strong>Archived</strong>":""}
      ${p.added?`<span>Listed ${fmt(p.added)}</span>`:""}
      ${p.pushed?`<span>Pushed ${fmt(p.pushed)}</span>`:""}
      <span>${icon("star")} ${p.stars.toLocaleString("en-US")}</span>
      ${!p.archived&&p.issues?issues:""}
    </div></li>`;
  }
  function showGame(g) {
    detail=g;
    document.title=g.title+" · Recomp64";
    const term=g.title.replace(" (Japan, 2001)","").split(" (")[0];
    const search="https://github.com/search?type=repositories&q="+encodeURIComponent('"'+term+'" N64');
    const info=g.open?"No project is listed here yet. Search alternate titles and confirm with the community before starting.":
      "Check the repositories for current plans and unassigned issues. Contact the team before taking on work.";
    const tasks=g.linked.flatMap(p=>(p.tasks || []).map(t=>`<li>${ext("https://github.com/"+p.repo+"/issues/"+t.number,t.title,"repo")}<small>${esc(p.repo)} #${t.number}</small></li>`)).join("");
    // A decomp and its source port can share a single repository.
    const groups=new Map();
    for(const p of g.projects){
      const key=projectKinds(p).join(" ");
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(p);
    }
    const blocks=[...groups.values()]
      .sort(([a],[b])=>g.kinds.indexOf(a.kind)-g.kinds.indexOf(b.kind))
      .map(items=>`<section><h3>${projectKinds(items[0]).map(badge).join("")} ${items.length}</h3><ul>${items.map(project).join("")}</ul></section>`).join("");
    show(`<div class="gameHead">${covers(g)}<div><div class="meta">${g.year} · ${esc(region[g.region])}</div><h2 id="panelTitle">${esc(g.title)}</h2>
      <div class="headControls">${bookmark(g,true)}<button data-copy class="control" aria-label="${location.protocol==="file:"?"Copy game title":"Copy link to this game"}">${icon("link")}${location.protocol==="file:"?"Copy title":"Copy link"}</button></div>
    </div></div>
    <div class="guidance"><strong>${g.open?"Open candidate":count(g.linked.length,"public project")}</strong>
    <p>${info}</p>${ext(search,"Search GitHub")}</div>
    ${tasks?`<section class="tasks"><h3>Help wanted · ${count(g.help,"unassigned issue")}</h3><ul>${tasks}</ul></section>`:""}
    ${blocks}
    <div class="fineprint">Checked ${fmt(checked,true)} · ${ext("https://recomp.fyi"+(g.board||"/games/n64"),g.board?"View game on recomp.fyi":"N64 games on recomp.fyi")}</div>`,"details");
  }
  function route() {
    const g=games.find(v=>"#game/"+v.slug===location.hash);
    if(g) showGame(g);
    else {
      const wasGame=!!detail;
      originHash=false; detail=null;
      if(panel.open) panel.close();
      if(location.hash.split("?")[0]==="#find") {
        if(!wasGame || !finding)openFinder();
      } else if(finding) section(false);
      document.title=pageTitle();
    }
  }
  function about() {
    const n=unique(games.flatMap(g=>g.linked.map(p=>p.repo))).length;
    show(`<h2 id="panelTitle">About Recomp64</h2>
      <p>An independent index of 388 retail Nintendo 64 games. Browse North American, PAL and Japan-only titles, find a team or look for a game to start. The catalog excludes prototypes and aftermarket releases.</p>
      <h3>Reading the catalog</h3>
      <p><b>Recomp</b> projects translate the original game code for another platform. <b>Decomp</b> projects reconstruct source code. <b>Ports</b> adapt a game to another system.</p>
      <p><b>Open candidate</b> means no project surfaced in our sources. <b>Other work only</b> highlights games with a decompilation or port but no listed recompilation. Private projects and alternate names can escape detection. Check before starting.</p>
      <p>The charts count games across the whole catalog. The regional bars divide each release group into games with and without a listed project. <b>Work reported</b> includes projects at any stage. A listing alone cannot confirm completion.</p>
      <p>The year chart, <b>Find a game</b> and <b>Shuffle</b> only include games with no listed project of any type. Even an archived, unavailable or automatically matched project counts as existing work.</p>
      <p><b>Help wanted</b> includes open, unassigned GitHub issues with a “help wanted” or “good first issue” label. Check that a task is still available before contributing.</p>
      <h3>How the data updates</h3>
      <p><b>Recently added</b> shows the last ten project listings added since launch. The date records when a project first appeared here for that game. Renames, transfers and new commits keep the original listing date.</p>
      <p>Each refresh checks the project registry, N64 listings on ${ext("https://recomp.fyi/games/n64","recomp.fyi")} and GitHub search. “Found via recomp.fyi” identifies automatic matches checked against GitHub. “Matched by title” identifies automatic matches based on the repository name and an N64 reference.</p>
      <p>This snapshot links ${n} distinct repositories. A repository with multiple project types counts once per game. GitHub owners can be organizations, and push dates alone cannot establish playability or ongoing work.</p>
      <p>Most starred ranks games by the combined stars of their linked repositories. Priority picks include ten games to explore. Saved games stay in this browser.</p>
      <h3>Sources &amp; credits</h3>
      <p>Project activity and open issues come from ${ext("https://github.com/","GitHub")}. Explore more projects at ${ext("https://recompendium.com/en/consola/n64/","Recompendium")} and ${ext("https://recomplauncher.com/","RecompLauncher")}.</p>
      <p>Controller photo by ${ext("https://commons.wikimedia.org/wiki/File:N64-Controller-Gray.jpg","Evan-Amos")}. Box thumbnails via ${ext("https://github.com/libretro-thumbnails/Nintendo_-_Nintendo_64","Libretro")}. Artwork and trademarks belong to their respective owners. Unaffiliated with Nintendo.</p>`,"about");
  }
  function save(id) {
    const g=games[id-1];
    if(saved.has(id))saved.delete(id); else saved.add(id);
    write("saved",[...saved]);
    $("savedCount").textContent=saved.size||"";
    if(library) render(false);
    document.querySelectorAll(`[data-save="${id}"]`).forEach(btn=>{
      const hasFocus=btn===document.activeElement,full=panel.contains(btn);
      btn.outerHTML=bookmark(g,full);
      if(hasFocus) (full?panel:$("games")).querySelector(`[data-save="${id}"]`)?.focus({preventScroll:true});
    });
    if(!detail) notice((saved.has(id)?"Saved":"Removed from saved games")+(persistent?"":" · This tab only"));
  }
  document.addEventListener("click",async e=>{
    const el=e.target.closest("button, a");
    if(!el) return;
    const d=el.dataset;
    if(d.game || d.pickId || d.newId) {
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      originHash=true; location.hash=el.hash;
    } else if(d.save)save(+d.save);
    else if("region" in d){
      if(finding){filters.region=d.region;render();}
      else dashboardFilter("","",d.region);
    }
    else if(el.id==="findPriority"){filters.priority=!filters.priority;render();}
    else if(el.id==="clearFind")resetAll();
    else if(el.id==="randomGame"){
      const g=chooseGame(searchPool(filters),true);
      if(g){originHash=true;location.hash="#game/"+g.slug;}
    } else if(el.classList.contains("skip")){
      e.preventDefault();$("search").focus();
    }
    else if(d.tab){
      tab=d.tab; render();
      document.querySelector(`[data-tab="${tab}"]`).focus({preventScroll:true});
    } else if("close" in d) closePanel();
    else if("copy" in d) {
      const value=location.protocol==="file:"?detail.title:location.href;
      try {await navigator.clipboard.writeText(value); el.innerHTML=icon("check")+"Copied";}
      catch {window.prompt("Copy game",value)}
    } else if("more" in d) {
      const n=limit;limit+=40;render(false);
      $("games").querySelectorAll("h2 a")[n]?.focus({preventScroll:true});
    } else if("empty" in d) {
      if(library&&!saved.size)section(false); else resetAll();
    } else if("reset" in d) {
      filters=blank();$("search").value="";render();
    } else if(el.id==="saved") section(true);
    else if(el.id==="home"||el.id==="brand"){e.preventDefault();section(false)}
    else if(el.id==="filter") filterPanel();
    else if(el.id==="about"||el.id==="sources") about();
    else if(el.id==="grid"||el.id==="list"){
      view=el.id;write("view",view);render(false);
    }
  });
  $("search").oninput=()=>render();
  $("findYear").onchange=()=>{filters.year=$("findYear").value;render();};
  $("sort").onchange=()=>render();
  document.addEventListener("keydown",e=>{
    if(e.key==="/" && !panel.open && document.activeElement!==$("search") && !(e.metaKey||e.ctrlKey||e.altKey)) {
      e.preventDefault();$("search").focus();
    }
  });
  window.addEventListener("hashchange", route);
  if(location.hash.split("?")[0]!=="#find")render();
  route();checkForChanges();
})();
