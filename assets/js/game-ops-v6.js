(function(){
  "use strict";

  const VERSION=6;
  const PLAY=window.TaskRingGamePlayPolicy;
  function tierOf(game){return PLAY?.get(game).tier??null;}
  function tierLabel(t){return ({1:'核心玩',2:'余力游玩',3:'自由游玩',4:'待公测',5:'封存'})[t]||'未分级';}
  function tierCode(t){return ({1:'S',2:'A',3:'B',4:'D',5:'F'})[t]||'';}
  function focusOnStory(game){return PLAY?.get(game).storyFocus===true;}
  function tierRank(game){return tierOf(game)??2;}

  const BOARD_ORDER=["daily","weekly","cycle","version"];
  const EDIT_BOARD_ORDER=["daily","weekly"];
  const VIEW_ORDER=["daily","weekly","hub"];
  // UI scope only. Task identity, completion keys and compulsory accounting stay unchanged.
  let activeScope="core";
  let mobileOverview=false;
  const mobileReading=new Map();
  const mobileGameKey=()=>"taskring_gamequest_mobile_game_v2_"+activeScope;
  const mobileGame=()=>localStorage.getItem(mobileGameKey())||"";
  const setMobileGame=gid=>localStorage.setItem(mobileGameKey(),gid);
  const isNarrow=()=>window.matchMedia?.("(max-width: 700px)")?.matches===true;
  const scopeScroll={core:{board:0,lanes:{}},reserve:{board:0,lanes:{}},interest:{board:0,lanes:{}},preview:{board:0,lanes:{}}};
  const isReserve=()=>activeScope==="reserve";
  const isPreview=()=>activeScope==="preview";
  const isInterest=()=>activeScope==="interest"||isPreview();
  const scopeKey=key=>activeScope==="core"?key:key+"_"+activeScope;
  const BOARD_META={
    daily:{label:"日常",short:"DAILY",sub:"必做先清 · 可选随时做，跳过不影响今日完成率。"},
    weekly:{label:"周常",short:"WEEKLY",sub:"速攻 / 中速 / 等待 / 可选 · 跳过可选不影响周完成率。"},
    hub:{label:"限时・周期",short:"LIMITED / RECURRING",sub:"限时奖励与周期玩法统一在 TaskRing 查看和操作。"}
  };
  // Weekly flow is about execution readiness, not game priority or reward tier.
  const DAILY_LANE_ORDER=["must","optional"];
  const DAILY_LANE_META={
    must:{name:"必做",hint:"固定资源和官方签到优先 · 完成即可收工",symbol:"check-circle"},
    optional:{name:"可选",hint:"有空再做 · 不计入必做完成率",symbol:"diamond"}
  };
  const DAILY_OPTIONAL_IDS=new Set([
    "daily-city",                    // ZZZ coffee/scratch/store
    "daily-prayer","daily-cafe",     // NTE side resources
    "daily-dispatch",                // HSR dispatch
    "daily-barrier-guild","daily-encounter-region","daily-stamina", // Onmyoji time-heavy loops
    "daily-ship","routine-monitor"  // Endfield ship/multi-day monitor
  ]);
  function dailyLane(task){
    const v=String(task&&(task.daily_lane||task.daily_tier)||"").toLowerCase();
    if(DAILY_LANE_ORDER.includes(v))return v;
    return DAILY_OPTIONAL_IDS.has(String(task&&task.id||""))?"optional":"must";
  }
  const WEEKLY_LANE_ORDER=["sprint","steady","wait","optional"];
  const WEEKLY_LANE_META={
    sprint:{name:"速攻",hint:"周一就能清完 · 先拿确定收益",symbol:"zap"},
    steady:{name:"中速",hint:"周内分批处理 · 不必周一硬清",symbol:"calendar-days"},
    wait:{name:"等待",hint:"等待开放 / 累计条件 / 独立冷却",symbol:"hourglass"},
    optional:{name:"可选",hint:"额外收益 / 长线养成 · 不计入周常完成率",symbol:"diamond"}
  };
  // Safe fallback for existing encrypted Gist configurations: no data migration
  // required, and stable task IDs preserve weekly completion history.
  const WEEKLY_LANE_BY_ID={
    "weekly-ridu":"steady","weekly-bounty":"sprint","weekly-hunt":"sprint",
    "weekly-pilgrimage":"sprint","weekly-city-vitality":"sprint",
    "weekly-mammon":"sprint","weekly-auction":"optional","weekly-butler":"wait",
    "weekly-travel":"steady","weekly-boss":"sprint",
    "weekly-universe":"sprint","weekly-echo":"sprint",
    "weekly-orochi":"sprint","weekly-secret":"sprint",
    "weekly-pvp":"optional","weekly-share":"sprint","weekly-shop":"sprint",
    "weekly-guild":"wait","weekly-coop":"optional",
    "weekly-six-realms":"optional","weekly-hero-contract":"optional",
    "weekly-affairs":"steady"
  };
  const WEEKLY_WAIT_HINT_BY_ID={
    "weekly-butler":"依个人的7天刷新冷却处理，周一没有刷新就继续等待。",
    "weekly-guild":"按阴阳寮实际排班处理；麒麟、道馆、阴界之门可能在不同日开放。"
  };
  function weeklyLane(task){
    const v=String(task&&task.weekly_lane||"").toLowerCase();
    return WEEKLY_LANE_ORDER.includes(v)?v:(WEEKLY_LANE_BY_ID[String(task&&task.id||"")]||"steady");
  }
  const PRIORITY_ORDER=["zzz","nte","wuwa","hsr","onmyoji","endfield"];
  const PRIORITY=new Map(PRIORITY_ORDER.map(function(id,i){return [id,i+1]}));
  const LEGACY_CYCLE_TITLES=new Set([
    "式舆防卫战·剧变节点","危局强袭战",
    "末日幻影","虚构叙事","混沌回忆","异相仲裁",
    "逆境深塔","冥歌海墟","终焉矩阵",
    "轨外之境","大亨计划激励金","战争回响（轮换周期）"
  ]);
  const LEGACY_VERSION_TITLES=new Set([
    "丽都城募","迷宫诡域赛季进度",
    "先约电台",
    "无名勋礼",
    "协议通行证",
    "影拓丰碑（内容更新时）","蚀像寻遗（内容更新时）"
  ]);
  const LEGACY_DAILY_TITLES=new Set(["环境监测站（每2日）"]);
  const BOARD_STORAGE_KEY="taskring_gamequest_board_v6";
  const LEGACY_BOARD_STORAGE_KEY="taskring_gamequest_board_v5";
  const LANE_STORAGE_PREFIX="taskring_gamequest_lane_v6_";
  const MOBILE_FOCUS_PREFIX="taskring_gamequest_mobile_focus_v1_";

  window.TaskRingGameOpsV6={version:VERSION,boards:EDIT_BOARD_ORDER.slice(),views:VIEW_ORDER.slice(),dailyLanes:DAILY_LANE_ORDER.slice(),weeklyLanes:WEEKLY_LANE_ORDER.slice(),priorityOrder:PRIORITY_ORDER.slice()};

  function record(v){return !!v&&typeof v==="object"&&!Array.isArray(v)}
  function cleanTitle(v){return String(v||"").replace(/^(?:必|必做|选|选做|MUST|OPTIONAL)\s*[｜|:：]\s*/i,"").trim()}
  function normUrl(v){return typeof normalizeFitnessUrl==="function"?normalizeFitnessUrl(v||""):String(v||"").trim()}
  function normTask(raw,idx,board,used){
    const obj=record(raw)?raw:{title:raw};
    const title=cleanTitle(obj.title||obj.name||"");
    if(!title)return null;
    let id=String(obj.id||slugifyId(board+"-"+title,board+"-"+(idx+1))).trim();
    if(used.has(id)){let base=id,n=2;while(used.has(base+"-"+n))n++;id=base+"-"+n}
    used.add(id);
    const out={...obj,id:id,title:title,url:normUrl(obj.url||obj.link||""),enabled:obj.enabled!==false};
    const note=String(obj.note||obj.detail||"").trim();
    if(note)out.note=note;
    if(board==="daily")out.daily_lane=dailyLane(obj.id?obj:{...obj,id:id});
    if(board==="weekly"){
      out.weekly_lane=weeklyLane(obj.id?obj:{...obj,id:id});
      const waitHint=String(obj.unlock_hint||obj.unlockHint||WEEKLY_WAIT_HINT_BY_ID[id]||"").trim();
      if(waitHint)out.unlock_hint=waitHint.slice(0,220);
    }
    if((board==="cycle"||board==="version")&&String(obj.reset_key||obj.period_key||obj.version_key||"").trim()){
      out.reset_key=String(obj.reset_key||obj.period_key||obj.version_key).trim();
    }
    const from=String(obj.active_from||obj.activeFrom||"").trim();
    const until=String(obj.active_until||obj.activeUntil||"").trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(from))out.active_from=from;
    if(/^\d{4}-\d{2}-\d{2}$/.test(until))out.active_until=until;
    if(board==="cycle"||board==="version"){
      out.dynamic=obj.dynamic!==false;
      if(record(obj.rotation)){
        const type=String(obj.rotation.type||"manifest").trim().toLowerCase()==="interval"?"interval":"manifest";
        out.rotation={type:type};
        if(type==="interval"){
          const anchor=String(obj.rotation.anchor_date||obj.rotation.anchorDate||"").trim();
          const days=Math.max(1,Math.min(365,Math.round(Number(obj.rotation.interval_days||obj.rotation.intervalDays||14)||14)));
          if(/^\d{4}-\d{2}-\d{2}$/.test(anchor))out.rotation.anchor_date=anchor;
          out.rotation.interval_days=days;
        }
      }else{
        out.rotation={type:"manifest"};
      }
    }
    return out;
  }
  function normList(value,board,includeDisabled=false){
    const list=Array.isArray(value)?value:(typeof value==="string"?value.split(/\n+/):[]);
    const used=new Set();
    return list.map(function(x,i){return normTask(x,i,board,used)}).filter(function(x){return x&&(includeDisabled||x.enabled!==false)});
  }
  function dedupePush(target,task,board){
    if(!task||!task.title)return;
    const sig=(String(task.id||"")+"|"+task.title).toLowerCase();
    if(target.some(function(x){return (String(x.id||"")+"|"+x.title).toLowerCase()===sig||x.title===task.title}))return;
    const used=new Set(target.map(function(x){return x.id}));
    const normalized=normTask(task,target.length,board,used);
    if(normalized)target.push(normalized);
  }
  function legacyBucket(task,source){
    const title=cleanTitle(task&&task.title||task);
    if(
      LEGACY_VERSION_TITLES.has(title)||
      /(?:版本|通行证|城募|赏令|勋礼|先约电台|赛季进度|版本启动|版本收尾|版本活动|限时活动|十周年|中秋活动|拾光永恒|月映千灯|贝果计划|噗卡计划)/.test(title)
    )return "version";
    if(
      LEGACY_CYCLE_TITLES.has(title)||
      /(?:剧变节点|危局强袭战|逆境深塔|冥歌海墟|终焉矩阵|末日幻影|虚构叙事|混沌回忆|异相仲裁|战争回响|轮换周期)/.test(title)
    )return "cycle";
    if(LEGACY_DAILY_TITLES.has(title))return "daily";
    return source==="daily"?"daily":"weekly";
  }
  function priorityOf(game,idx){
    const fixed=PRIORITY.get(String(game&&game.id||""));
    if(fixed)return fixed;
    const n=Number(game&&game.priority);
    return Number.isFinite(n)&&n>0?n:100+idx;
  }
  function normalizeGames(srcGames,fallbackGames){
    const raw=Array.isArray(srcGames)&&srcGames.length?srcGames:(Array.isArray(fallbackGames)?fallbackGames:[]);
    const seen=new Set();
    return raw.map(function(g,idx){
      const name=String(g&&g.name||g&&g.short||("游戏 "+(idx+1))).trim()||("游戏 "+(idx+1));
      let id=String(g&&g.id||slugifyId(name,"game")).trim();
      if(seen.has(id)){let base=id,n=2;while(seen.has(base+"-"+n))n++;id=base+"-"+n}
      seen.add(id);
      return {
        ...g,id:id,
        name:name,
        short:String(g&&g.short||name).trim()||name,
        icon:String(g&&g.icon||"GQ").trim()||"GQ",
        accent:String(g&&g.accent||["gold","rose","cyan","violet","amber","blue"][idx%6]).trim()||"cyan",
        enabled:g&&g.enabled===false?false:true,
        priority:priorityOf(g,idx),
        playTier:PLAY?.validTier(g?.playTier??g?.tier)??null,
        storyFocus:g?.storyFocus===true
      };
    }).sort(function(a,b){return a.priority-b.priority||a.name.localeCompare(b.name,"zh-CN")});
  }
  function emptyBoards(games){
    const boards={};
    BOARD_ORDER.forEach(function(board){
      boards[board]={};
      games.forEach(function(g){boards[board][g.id]=[]});
    });
    return boards;
  }
  function migrateLegacy(src,games){
    const boards=emptyBoards(games);
    const ids=new Set(games.map(function(g){return g.id}));
    [0,1,2,3,4,5,6].forEach(function(day){
      const dayObj=record(src.schedule&&src.schedule[String(day)])?src.schedule[String(day)]:{};
      Object.keys(dayObj).forEach(function(gid){
        if(!ids.has(gid))return;
        (Array.isArray(dayObj[gid])?dayObj[gid]:[]).forEach(function(t){
          dedupePush(boards.daily[gid],t,"daily");
        });
      });
    });
    Object.keys(record(src.weekly)?src.weekly:{}).forEach(function(gid){
      if(!ids.has(gid))return;
      (Array.isArray(src.weekly[gid])?src.weekly[gid]:[]).forEach(function(t){
        const board=legacyBucket(t,"weekly");
        dedupePush(boards[board][gid],t,board);
      });
    });
    Object.keys(record(src.interest)?src.interest:{}).forEach(function(gid){
      if(!ids.has(gid))return;
      (Array.isArray(src.interest[gid])?src.interest[gid]:[]).forEach(function(t){
        let source=String(t&&t.cadence||"").toLowerCase()==="daily"?"daily":"weekly";
        const board=legacyBucket(t,source);
        dedupePush(boards[board][gid],t,board);
      });
    });
    return boards;
  }

  const baseNormalizeGameQuestConfig=normalizeGameQuestConfig;
  normalizeGameQuestConfig=function(config){
    const fallback=deepClone(typeof defaultGameQuestConfig!=="undefined"?defaultGameQuestConfig:{version:VERSION,games:[],boards:{}});
    const src=record(config)?config:fallback;
    let fallbackBase;
    try{fallbackBase=baseNormalizeGameQuestConfig(fallback)}catch(_){fallbackBase={games:fallback.games||[]}}
    const games=normalizeGames(src.games,fallbackBase.games||fallback.games||[]);
    const boards=emptyBoards(games);
    if(record(src.boards)){
      EDIT_BOARD_ORDER.forEach(function(board){
        const source=record(src.boards[board])?src.boards[board]:{};
        games.forEach(function(g){boards[board][g.id]=normList(source[g.id]||[],board,true)});
      });
    }else{
      const migrated=migrateLegacy(src,games);
      EDIT_BOARD_ORDER.forEach(function(board){games.forEach(function(g){boards[board][g.id]=normList(migrated[board][g.id]||[],board,true)})});
    }
    games.forEach(function(g){boards.cycle[g.id]=[];boards.version[g.id]=[]});
    return {...(record(src.boards)?src:{}),version:VERSION,updatedAt:String(src.updatedAt||""),priorityOrder:PRIORITY_ORDER.slice(),games:games,boards:{...src.boards,...boards}};
  };

  window.TaskRingGameOpsV6.normalizeConfig=function(config){return normalizeGameQuestConfig(config)};
  window.TaskRingGameOpsV5=window.TaskRingGameOpsV6;
  window.TaskRingGameOpsV4=window.TaskRingGameOpsV6;

  gameQuestTaskStoreList=function(value,context){return normList(value,context==="weekly"?"weekly":"daily")};

  function effectiveConfig(cfg){
    const raw=cfg||gameQuestConfig;
    return (!cfg||cfg===gameQuestConfig)?(window.TaskRingGameOpsCloud?.routineView?.(raw)||raw):raw;
  }
  window.TaskRingGameOpsV6.refreshRoutines=()=>renderAll(["game"]);
  function sortedGames(cfg){
    cfg=effectiveConfig(cfg);
    return (cfg&&cfg.games||[]).filter(function(g){return g.enabled!==false}).slice().sort(function(a,b){
      return tierRank(a)-tierRank(b)||(PLAY?.get(a).sortOrder??priorityOf(a,0))-(PLAY?.get(b).sortOrder??priorityOf(b,0))||a.name.localeCompare(b.name,"zh-CN");
    });
  }
  enabledGameQuestGames=function(cfg){return sortedGames(cfg||gameQuestConfig)};

  function operationalDate(){
    try{return typeof ymd==="function"?ymd(operationalNow):new Date().toISOString().slice(0,10)}catch(_){return new Date().toISOString().slice(0,10)}
  }
  function boardTasksAll(board,gid,cfg){
    const source=effectiveConfig(cfg);
    if(!EDIT_BOARD_ORDER.includes(board))return [];
    return normList(source&&source.boards&&source.boards[board]&&source.boards[board][gid]||[],board);
  }
  function boardTasks(board,gid,cfg){
    const today=operationalDate();
    return boardTasksAll(board,gid,cfg).filter(t=>(!t.active_from||t.active_from<=today)&&(!t.active_until||t.active_until>=today));
  }
  function resetScope(board){return board==="daily"?operationalDate():String(cycleYmd||"week")}
  function taskKey(board,gid,task){
    // Daily/weekly keep the v4 namespace so upgrading to v5 does not wipe today's/week's checks.
    const ns=(board==="daily"||board==="weekly")?"gqv4_":"gqv5_";
    return GH_PREFIX+ns+board+"_"+resetScope(board,task)+"_"+gid+"_"+task.id;
  }
  function taskDone(board,gid,task){return localStorage.getItem(taskKey(board,gid,task))==="1"}
  function setTaskDone(board,gid,task,val,el){
    // A first interaction pins this lane's visible game. Completing its last
    // task must not unexpectedly switch the mobile reader to the next game.
    const lane=board==="daily"?dailyLane(task):weeklyLane(task);
    // Completion can be invoked from the command center as well as this board.
    // Derive the scope from the actual game, not the currently displayed scope.
    const game=sortedGames(gameQuestConfig).find(g=>g.id===gid);
    const focusKey=MOBILE_FOCUS_PREFIX+board+"_"+lane+(tierOf(game||{id:gid})===2?"_reserve":"");
    const stored=localStorage.getItem(focusKey);
    if(stored!=="__all__"&&(!stored||el?.closest?.("[data-gqv5-task]")))localStorage.setItem(focusKey,gid);
    syncSetItem(taskKey(board,gid,task),val);
    if(val&&el&&typeof playCompletionEffect==="function"){
      playCompletionEffect({level:"micro",category:"gamecreate",anchor:el,title:"游戏项目完成",eventId:"gqv5:"+board+":"+gid+":"+task.id+":"+resetScope(board,task)});
    }
    renderAll(["game"]);
  }
  function entryFor(board,g,cfg){
    const tasks=boardTasks(board,g.id,cfg);
    const done=tasks.filter(function(t){return taskDone(board,g.id,t)}).length;
    return {game:g,tasks:tasks,done:done,total:tasks.length,cardDone:tasks.length>0&&done>=tasks.length};
  }
  function entriesFor(board,cfg){
    return sortedGames(cfg||gameQuestConfig).filter(g=>tierOf(g)===null||tierOf(g)<=2).map(function(g){return entryFor(board,g,cfg||gameQuestConfig)});
  }
  function viewEntriesFor(board,cfg){
    return entriesFor(board,cfg).filter(e=>isReserve()?tierOf(e.game)===2:tierOf(e.game)!==2);
  }
  function reserveStats(board){
    const entries=entriesFor(board).filter(e=>tierOf(e.game)===2);
    const done=entries.reduce((n,e)=>n+e.done,0),total=entries.reduce((n,e)=>n+e.total,0);
    const regular=entries.flatMap(entry=>entry.tasks.filter(t=>!isOptionalTask(board,t)).map(task=>({gid:entry.game.id,task})));
    const regularTotal=regular.length,regularDone=regular.filter(({gid,task})=>taskDone(board,gid,task)).length;
    return {done,total,pct:total?Math.round(done/total*100):0,regularDone,regularTotal,regularPct:regularTotal?Math.round(regularDone/regularTotal*100):0};
  }
  function isOptionalTask(board,task){
    return board==="daily"?dailyLane(task)==="optional":board==="weekly"?weeklyLane(task)==="optional":false;
  }
  // Only compulsory tasks contribute to the daily/weekly meter. Optional tasks
  // remain individually visible and independently checkable.
  function boardStats(board,cfg){
    const entries=entriesFor(board,cfg);
    let done=0,total=0,allDone=0,allTotal=0,cardsDone=0;
    const priorityEntries=entries.filter(function(entry){return tierOf(entry.game)!==2});
    priorityEntries.forEach(function(entry){
      const required=entry.tasks.filter(function(t){return !isOptionalTask(board,t)});
      const cardDone=required.filter(function(t){return taskDone(board,entry.game.id,t)}).length;
      total+=required.length;done+=cardDone;
      if(required.length&&cardDone===required.length)cardsDone++;
    });
    // "All" means every configured daily/weekly task, including A级.
    // A级 never affects the compulsory meter or the one-click compulsory action.
    entries.forEach(function(entry){allDone+=entry.done;allTotal+=entry.total});
    return {done:done,total:total,pct:total?Math.round(done/total*100):0,
      allDone:allDone,allTotal:allTotal,allPct:allTotal?Math.round(allDone/allTotal*100):0,
      optionalDone:allDone-done,optionalTotal:allTotal-total,
      cards:priorityEntries.length,cardsDone:cardsDone};
  }

  function pendingCore(){
    const primary=entriesFor('daily').filter(e=>tierOf(e.game)!==2);
    const weekly=entriesFor('weekly').filter(e=>tierOf(e.game)!==2);
    const daily=primary.reduce((n,e)=>n+e.tasks.filter(t=>dailyLane(t)==='must'&&!taskDone('daily',e.game.id,t)).length,0);
    // Waiting weeklies and optional tasks are excluded from priority reminders.
    // A级 tasks remain fully operable regardless of this count.
    const week=weekly.reduce((n,e)=>n+e.tasks.filter(t=>!['optional','wait'].includes(weeklyLane(t))&&!taskDone('weekly',e.game.id,t)).length,0);
    const limited=PLAY?.blockedOpsCount()??0;
    return {daily,weekly:week,limited,total:daily+week+limited};
  }
  // Advisory count only; never used as a permission gate for A级.
  window.TaskRingGameOpsV6.pendingCore=pendingCore;
  window.TaskRingGameOpsV6.commandTasks=()=>["daily","weekly"].flatMap(board=>entriesFor(board).flatMap(({game,tasks})=>tasks.map(task=>({
    board,game,task,tier:tierOf(game),lane:board==="daily"?dailyLane(task):weeklyLane(task),
    required:tierOf(game)!==2&&!isOptionalTask(board,task),key:taskKey(board,game.id,task),
    set:(value,el)=>setTaskDone(board,game.id,task,value,el)
  }))));

  gameQuestStats=function(){return boardStats("daily")};
  gameQuestWeeklyStats=function(){return boardStats("weekly")};
  gameQuestWeekStats=function(){return boardStats("daily")};
  gameQuestEntriesForDay=function(_d,cfg){return entriesFor("daily",cfg||gameQuestConfig)};
  gameQuestWeeklyEntries=function(cfg){return entriesFor("weekly",cfg||gameQuestConfig)};
  gameQuestTaskObjectsFor=function(gid,_d,cfg){return boardTasks("daily",gid,cfg||gameQuestConfig)};
  gameQuestWeeklyTasksFor=function(gid,cfg){return boardTasks("weekly",gid,cfg||gameQuestConfig)};

  function currentBoard(){
    if(isInterest())return "hub";
    const saved=localStorage.getItem(scopeKey(BOARD_STORAGE_KEY))||(!isReserve()&&localStorage.getItem(LEGACY_BOARD_STORAGE_KEY));
    if(saved==="cycle"||saved==="version"||saved==="interest")return "hub";
    return VIEW_ORDER.includes(saved)?saved:"daily";
  }
  // First-level entry begins at daily; changing lanes within the game area does not reset it.
  window.TaskRingGameOpsV6.resetForModuleEntry=function(){
    activeScope="core";
    mobileOverview=false;
    window.TaskRingGameOpsCloud?.setScope?.("core");
    if(currentBoard()!=="daily")localStorage.setItem(BOARD_STORAGE_KEY,"daily");
  };
  function setCurrentBoard(board){
    mobileOverview=false;
    if(isInterest())board="hub";
    else if(!VIEW_ORDER.includes(board))board="daily";
    localStorage.setItem(scopeKey(BOARD_STORAGE_KEY),board);
    renderGameQuestPanel();
  }
  function setScope(scope){
    if(!["core","reserve","interest","preview"].includes(scope))return;
    const wasOverview=mobileOverview;mobileOverview=false;
    if(activeScope===scope){if(wasOverview)renderGameQuestPanel();return;}
    activeScope=scope;
    window.TaskRingGameOpsCloud?.setScope?.(scope);
    renderGameQuestPanel();
  }
  window.TaskRingGameOpsV6.showTask=function(board,game,task,tier,lane){
    if(tier===5)return;
    setScope(tier===4?"preview":tier===3?"interest":tier===2?"reserve":"core");
    if(board!=="hub"&&mobileGame()&&mobileGame()!==game)setMobileGame(game);
    setCurrentBoard(board);
    if(lane&&board!=="hub"){
      setCurrentLane(board,lane);
      updateMobileFocus(board,lane,game);
      renderGameQuestPanel();
    }
    if(board==="hub")return window.TaskRingGameOpsCloud?.showTask(task);
    return [...document.querySelectorAll("[data-gqv5-task]")].find(el=>el.dataset.game===game&&el.dataset.task===task&&el.dataset.board===board);
  };
  setGameQuestBoardMode=function(mode){
    const map={today:"daily",week:"weekly",interest:"hub",cycle:"hub",version:"hub"};
    setCurrentBoard(VIEW_ORDER.includes(mode)?mode:(map[mode]||"daily"));
  };

  function currentLane(board){
    const order=board==="daily"?DAILY_LANE_ORDER:WEEKLY_LANE_ORDER;
    const saved=localStorage.getItem(scopeKey(LANE_STORAGE_PREFIX+board));
    return order.includes(saved)?saved:order[0];
  }
  function setCurrentLane(board,lane){
    const order=board==="daily"?DAILY_LANE_ORDER:board==="weekly"?WEEKLY_LANE_ORDER:[];
    if(!order.includes(lane))return;
    localStorage.setItem(scopeKey(LANE_STORAGE_PREFIX+board),lane);
    renderGameQuestPanel();
  }
  // View preference only: no quest data or Gist completion state is changed.
  function mobileFocusForLane(board,lane,grouped){
    const stored=localStorage.getItem(scopeKey(MOBILE_FOCUS_PREFIX+board+"_"+lane));
    if(stored==="__all__"||stored==="__none__")return stored;
    if(grouped.some(function(entry){return entry.game.id===stored}))return stored;
    const first=grouped.find(function(entry){return entry.done<entry.total})||grouped[0];
    return first?first.game.id:"__none__";
  }
  function updateMobileFocus(board,lane,value){
    const lanes=board==="daily"?DAILY_LANE_ORDER:board==="weekly"?WEEKLY_LANE_ORDER:[];
    if(!lanes.includes(lane))return;
    localStorage.setItem(scopeKey(MOBILE_FOCUS_PREFIX+board+"_"+lane),value);
    renderGameQuestPanel();
  }
  function esc(v){return escapeHtml(String(v==null?"":v))}
  function noteHtml(task){
    const note=String(task.note||"").trim();
    return note?'<details class="gameQuestTaskNote"><summary>备注</summary><div class="gameQuestTaskNoteBody">'+esc(note)+'</div></details>':"";
  }
  function taskRows(board,entry){
    if(!entry.tasks.length)return '<div class="gqV6EmptyTask">暂无任务</div>';
    return '<ul class="gameQuestTaskList gameQuestTaskListV2 gqV6TaskList">'+entry.tasks.map(function(t,idx){
      const done=taskDone(board,entry.game.id,t),url=safeUrl(t.url);
      const instance="";
      return '<li class="'+(done?"done":"")+'"><div class="gameQuestTaskRow"><button type="button" class="gameQuestMiniCheckBtn gameQuestMiniCheckBtnV2 gqV6TaskBtn '+(done?"done":"")+'" data-gqv5-task="1" data-board="'+esc(board)+'" data-game="'+esc(entry.game.id)+'" data-task="'+esc(t.id)+'" aria-pressed="'+(done?"true":"false")+'"'+'><span class="gameQuestTaskNo">'+String(idx+1).padStart(2,"0")+'</span><span class="gameQuestMiniBox"></span><i>'+esc(t.title)+'</i>'+instance+'</button>'+(url?'<a class="gameQuestTaskOpen" href="'+url+'" target="_blank" rel="noopener noreferrer">打开 ↗</a>':"")+'</div>'+(board==="weekly"&&weeklyLane(t)==="wait"&&t.unlock_hint?'<p class="gqWeeklyUnlockHint"><span class="gqWeeklyGateIcon" aria-hidden="true">'+(typeof taskUiIcon==="function"?taskUiIcon("hourglass"):"")+'</span><span>'+esc(t.unlock_hint)+'</span></p>':'')+noteHtml(t)+'</li>';
    }).join("")+'</ul>';
  }
  function gameCard(board,entry,lane="",mobileExpanded=true,allExpanded=false){
    const g=entry.game,pct=entry.total?Math.round(entry.done/entry.total*100):0;
    const priority=priorityOf(g,0),tier=tierOf(g);
    const tierBadge=tier?'<span class="gqV6PlayTier t'+tier+'">'+tierCode(tier)+'级 · '+tierLabel(tier)+'</span>':'';
    const storyBadge=focusOnStory(g)?'<span class="gqV6StoryFocus">剧情重点</span>':'';
    const bodyId="gqv6-body-"+board+"-"+lane+"-"+g.id;
    return '<article class="gameQuestCard gameQuestCardV2 gqV6GameCard accent-'+esc(g.accent)+' '+(entry.cardDone?"done":"")+(mobileExpanded?'':' gqV6MobileCollapsed')+'" style="--gq-p:'+pct+'%"><div class="gameQuestCardTop"><button type="button" class="gameQuestCheck '+(entry.cardDone?"done":"")+'" data-gqv5-card="1" data-board="'+esc(board)+'" data-game="'+esc(g.id)+'" data-task-lane="'+esc(lane)+'"'+' aria-label="'+esc(g.name)+'该分类全部'+(entry.cardDone?'取消':'标记')+'完成" aria-pressed="'+(entry.cardDone?"true":"false")+'" '+(entry.total?"":"disabled")+'><span></span></button><span class="gqV6Priority">0'+priority+'</span><span class="gameQuestIcon">'+esc(String(g.icon||g.name).slice(0,4))+'</span><div class="gameQuestNameWrap"><span class="gameQuestName">'+esc(g.name)+'</span>'+tierBadge+storyBadge+'<span class="gameQuestShort">'+(tier?tierCode(tier)+'级 · '+tierLabel(tier):'优先度 #'+priority)+' · '+entry.total+' 项'+'</span></div><span class="gameQuestCount">'+entry.done+'/'+entry.total+'</span><button type="button" class="gqV6MobileGameToggle" data-gqv6-game-toggle="1" data-board="'+esc(board)+'" data-lane="'+esc(lane)+'" data-game="'+esc(g.id)+'" data-all-open="'+allExpanded+'" aria-label="'+esc(g.name)+' · '+(allExpanded?'只看此游戏':(mobileExpanded?'收起':'展开')+'任务')+'" aria-expanded="'+mobileExpanded+'" aria-controls="'+esc(bodyId)+'"><span class="gqV6ToggleChevron" aria-hidden="true">⌄</span></button></div><div class="gameQuestProgressRail"><span></span></div><div class="gameQuestCardBody" id="'+esc(bodyId)+'">'+taskRows(board,entry)+'</div></article>';
  }
  // Keep future-dated games visible even when all their routine tasks are
  // excluded from today's actionable lanes and completion totals.
  function upcomingRoutineGames(board,entries){
    const today=operationalDate();
    return entries.filter(entry=>entry.total===0).map(entry=>{
      const pending=boardTasksAll(board,entry.game.id).filter(t=>t.active_from&&t.active_from>today&&(!t.active_until||t.active_until>=t.active_from));
      if(!pending.length)return null;
      const start=pending.map(t=>t.active_from).sort()[0];
      return {game:entry.game,start,count:pending.length};
    }).filter(Boolean);
  }
  function upcomingRoutineHtml(board,entries){
    const upcoming=upcomingRoutineGames(board,entries);
    if(!upcoming.length)return "";
    return '<aside class="gqV6Untracked gqV6UpcomingRoutines" aria-label="即将开放的游戏任务"><strong>即将开放 · 不计入当前完成度</strong><span>'+upcoming.map(({game,start,count})=>'<span class="gqV6UntrackedTag" data-gq-upcoming-game="'+esc(game.id)+'">'+esc(game.name)+' · '+esc(start.slice(5).replace("-","/"))+' 开放 · '+count+' 项'+(board==="daily"?"日常":"周常")+'</span>').join("")+'</span></aside>';
  }
  function flowBoard(board,entries){
    const isDaily=board==="daily";
    const lanes=isDaily?DAILY_LANE_ORDER:WEEKLY_LANE_ORDER;
    const descriptions=isDaily?DAILY_LANE_META:WEEKLY_LANE_META;
    const selected=currentLane(board);
    const selectedGame=entries.some(e=>e.game.id===mobileGame())?mobileGame():"";
    const picker=`<label class="gqMobilePicker"><span>游戏筛选</span><select data-gq-mobile-game aria-label="选择游戏"><option value="">全部游戏 · 按任务作战</option>${entries.map(e=>`<option value="${esc(e.game.id)}"${e.game.id===selectedGame?" selected":""}>${esc(e.game.name)} · ${e.done}/${e.total}</option>`).join("")}</select></label>`;
    const groups=lanes.map(function(lane){
      const original=descriptions[lane];
      const meta=isReserve()&&isDaily&&lane==="must"?{...original,name:"常规",hint:"A级 日常资源 · 按余力安排，不计入主线必做"}:original;
      const grouped=entries.map(function(entry){
        const tasks=entry.tasks.filter(function(t){return (isDaily?dailyLane(t):weeklyLane(t))===lane});
        const done=tasks.filter(function(t){return taskDone(board,entry.game.id,t)}).length;
        return {game:entry.game,tasks:tasks,done:done,total:tasks.length,cardDone:tasks.length>0&&done===tasks.length};
      }).filter(function(e){return e.total>0});
      return {lane:lane,meta:meta,grouped:grouped,done:grouped.reduce(function(s,e){return s+e.done},0),total:grouped.reduce(function(s,e){return s+e.total},0)};
    });
    const tabs='<div class="gqV6LaneTabs" role="tablist" aria-label="'+(isDaily?"日常任务分类":"周常任务分类")+'">'+groups.map(function(group){
      const active=group.lane===selected;
      const icon=typeof taskUiIcon==="function"?taskUiIcon(group.meta.symbol):"";
      return '<button type="button" class="gqV6LaneTab '+group.lane+(active?' active':'')+'" role="tab" data-gqv6-lane="'+group.lane+'" data-board="'+board+'" aria-selected="'+active+'" aria-label="'+group.meta.name+'已完成 '+group.done+'/'+group.total+'（本区）" style="--gq-lane-p:'+(group.total?Math.round(group.done/group.total*100):0)+'%" aria-controls="gqv6-lane-panel-'+board+'-'+group.lane+'" tabindex="'+(active?'0':'-1')+'"><span class="gqV6LaneTabName"><span aria-hidden="true">'+icon+'</span>'+group.meta.name+'</span><b class="gqV6LaneTabCount">'+group.done+'/'+group.total+'</b></button>';
    }).join("")+'</div>';
    const panels=groups.map(function(group){
      const active=group.lane===selected;
      const isComplete=group.total>0&&group.done>=group.total;
      const icon=typeof taskUiIcon==="function"?taskUiIcon(group.meta.symbol):"";
      const focus=mobileFocusForLane(board,group.lane,group.grouped);
      const expandAll=focus==="__all__";
      const noSelected=selectedGame&&!group.grouped.some(e=>e.game.id===selectedGame);
      return '<section id="gqv6-lane-panel-'+board+'-'+group.lane+'" class="gqWeeklyLane '+group.lane+(isComplete?" allDone":"")+'" role="tabpanel" aria-label="'+group.meta.name+'" data-'+(isDaily?"daily":"weekly")+'-lane="'+group.lane+'"'+(active?'':' hidden')+'>'+
        '<header class="gqWeeklyLaneHeader"><span class="gqWeeklyLaneIcon" aria-hidden="true">'+icon+'</span>'+
        '<div class="gqWeeklyLaneHeading"><h3>【'+group.meta.name+'】</h3><p>'+group.meta.hint+'</p></div>'+
        '<span class="gqWeeklyLaneCount" aria-label="'+group.meta.name+'已完成'+group.done+'项，总共'+group.total+'项">'+group.done+'/'+group.total+'</span></header>'+

        (noSelected?'<p class="gqMobileNoGame">该游戏在此分类暂无任务，切换分类或选择全部游戏。</p>':'')+
        '<div class="gameQuestGrid gqV6Grid gqWeeklyGrid">'+
        (group.grouped.length?group.grouped.slice().sort((a,b)=>tierRank(a.game)-tierRank(b.game)||(PLAY?.get(a.game).sortOrder??0)-(PLAY?.get(b.game).sortOrder??0)).map(function(e,i,arr){const t=tierOf(e.game),prev=i?tierOf(arr[i-1].game):-1;const head=(i===0||t!==prev)?'<header class="gqV6TierDivider tier-'+(t??0)+'"><strong>'+(t?tierCode(t)+'级｜'+tierLabel(t):'尚未分级')+'</strong><span>'+(t===2?(pendingCore().total?'建议先做 S 级，A 级仍可随时勾选':'可按余力安排，也可随时勾选'):t===1?'核心任务优先':t===3?'仅限时活动':'登录同步策略后显示分级')+'</span>'+(i===0?'<button type="button" class="gqV6TierExpand" data-gqv6-expand-all="1" data-board="'+board+'" data-lane="'+group.lane+'" aria-pressed="'+expandAll+'">'+(expandAll?'收起其他':'全部展开')+'</button>':'')+'</header>':'';return head+gameCard(board,e,group.lane,expandAll||focus===e.game.id,expandAll).replace('<article ','<article data-mobile-filter-match="'+(!selectedGame||selectedGame===e.game.id)+'" ')}).join(""):'<p class="gqWeeklyEmpty">本组暂无任务。</p>')+'</div>'+
        '</section>';
    }).join("");
    return upcomingRoutineHtml(board,entries)+'<div class="gqWeeklyFlow gqTaskFlow '+(isDaily?"gqDailyFlow":"gqWeeklyFlowBoard")+'"'+(selectedGame?' data-mobile-filtered="true"':'')+'><div class="gqMobileFlowNav">'+tabs+picker+'</div>'+panels+'</div>';
  }
  function boardTabs(active){
    return '<nav class="gqV6BoardTabs" aria-label="游戏作战区板块">'+(isInterest()?["hub"]:VIEW_ORDER).map(function(view){
      if(view==="hub")return '<button type="button" class="gqV6BoardTab gqV6HubTab '+(active==="hub"?"active":"")+'" data-gqv6-board="hub"><span class="trTabName">'+taskUiIcon("hourglass")+'限时・周期</span><b>'+taskUiIcon("cloud")+'</b><em>任务态势</em></button>';
      const s=isReserve()?reserveStats(view):boardStats(view);
      return '<button type="button" class="gqV6BoardTab '+(active===view?"active":"")+'" data-gqv6-board="'+view+'" aria-label="'+BOARD_META[view].label+(isReserve()?"余力完成 ":"必做 ")+s.done+'/'+s.total+(isReserve()?"":'，全游戏全部 '+s.allDone+'/'+s.allTotal)+'"><span class="trTabName">'+taskUiIcon(view==="weekly"?"calendar-days":"clipboard-check")+BOARD_META[view].label+'</span><b>'+s.done+'/'+s.total+'</b><em>'+(isReserve()?"余力任务":'全部 '+s.allDone+'/'+s.allTotal)+'</em></button>';
    }).join("")+'</nav>';
  }
  function scopeInfo(){
    const daily=reserveStats("daily"),weekly=reserveStats("weekly"),live=window.TaskRingGameOpsCloud?.summary?.("reserve",false);
    const count=daily.total-daily.done+weekly.total-weekly.done;
    const pending=count+(live?.ready?live.active:0),due=live?.ready?live.due:0;
    const core=boardStats("daily"),gate=pendingCore();
    const clear=core.total>0&&core.done===core.total;
    const reserveText=(pending?pending+" 项待办":"暂无可执行任务")+(live?.ready?(due?" · "+due+" 项7天内截止":""):" · 限时待同步");
    const hint=clear?(pending?"今日主线必做已完成 · 有余力去看看":live?.ready?"今日主线必做已完成 · 自由安排":"今日主线必做已完成 · 限时待同步"):(due?"余力活动有临期奖励，按时间安排":"主线优先 · 余力随时可进入");
    return {pending,due,clear,gate,reserveText,hint};
  }
  function scopeNavigation(){
    const s=scopeInfo();
    const b=window.TaskRingGameOpsCloud?.summary?.("interest",false);
    const d=window.TaskRingGameOpsCloud?.summary?.("preview",false);
    const dText=d?.ready?(d.active?d.active+" 项公测前活动":"等待上线"):"情报待同步";
    const bText=b?.ready?(b.active?b.active+" 项活动"+(b.due?" · "+b.due+" 项临期":""):"暂无限时活动"):"限时待同步";
    return '<nav class="gqScopeNav" aria-label="游戏作战区域"><button type="button" class="gqScopeBtn core '+(activeScope==="core"?"active":"")+'" data-gqv6-scope="core" aria-pressed="'+(activeScope==='core')+'"><span class="gqScopeTitle">主线作战 <small>S级</small></span><span class="gqScopeMeta" data-gq-scope-core>'+(s.gate.total?s.gate.total+" 项待处理":"主线待办已清")+'</span></button><button type="button" class="gqScopeBtn reserve '+(isReserve()?"active":"")+(s.clear?" ready":"")+(s.due?" urgent":"")+'" data-gqv6-scope="reserve" aria-pressed="'+isReserve()+'"><span class="gqScopeTitle">余力作战 <small>A级</small><span class="gqScopeArrow" aria-hidden="true">→</span></span><span class="gqScopeMeta" data-gq-scope-reserve>'+esc(s.reserveText)+'</span></button><button type="button" class="gqScopeBtn interest '+(activeScope==="interest"?"active":"")+'" data-gqv6-scope="interest" aria-pressed="'+(activeScope==="interest")+'"><span class="gqScopeTitle">自由游玩 <small>B级</small></span><span class="gqScopeMeta" data-gq-scope-interest>'+esc(bText)+'</span></button><button type="button" class="gqScopeBtn preview '+(isPreview()?"active":"")+'" data-gqv6-scope="preview" aria-pressed="'+isPreview()+'"><span class="gqScopeTitle">待公测 <small>D级</small></span><span class="gqScopeMeta" data-gq-scope-preview>'+esc(dText)+'</span></button><p class="gqScopeHint" data-gq-scope-hint>'+esc(isPreview()?"追踪测试、公测与预约活动 · 不管理日常周常":isInterest()?"仅限时活动 · 不管理日常及周常":isReserve()?"自由安排 · 不计入主线必做，随时可完成或撤销":s.hint)+'</p></nav>';
  }
  // Cloud refresh changes the reminder in place instead of replacing the active board.
  window.TaskRingGameOpsV6.refreshScopeNavigation=function(){
    const nav=document.querySelector("#gameQuestPanel .gqScopeNav");if(!nav)return;
    const s=scopeInfo(),button=nav.querySelector("[data-gqv6-scope=reserve]");
    nav.querySelector("[data-gq-scope-core]").textContent=s.gate.total?s.gate.total+" 项待处理":"主线待办已清";
    nav.querySelector("[data-gq-scope-reserve]").textContent=s.reserveText;
    const b=window.TaskRingGameOpsCloud?.summary?.("interest",false);
    const d=window.TaskRingGameOpsCloud?.summary?.("preview",false);const dMeta=nav.querySelector("[data-gq-scope-preview]");if(dMeta)dMeta.textContent=d?.ready?(d.active?d.active+" 项公测前活动":"等待上线"):"情报待同步";
    const bMeta=nav.querySelector("[data-gq-scope-interest]");if(bMeta)bMeta.textContent=b?.ready?(b.active?b.active+" 项活动"+(b.due?" · "+b.due+" 项临期":""):"暂无限时活动"):"限时待同步";
    nav.querySelector("[data-gq-scope-hint]").textContent=isPreview()?"追踪测试、公测与预约活动 · 不管理日常周常":isInterest()?"仅限时活动 · 不管理日常及周常":isReserve()?"自由安排 · 不计入主线必做，随时可完成或撤销":s.hint;
    button.classList.toggle("ready",s.clear);button.classList.toggle("urgent",Boolean(s.due));
  };

  // Mobile overview reads the existing counters; never changes completion state.
  function mobileSummaryHtml(){
    const core=boardStats("daily"),reserve=reserveStats("daily");
    const rows=entriesFor("daily").filter(e=>e.total>0).sort((a,b)=>tierRank(a.game)-tierRank(b.game));
    const stat=(title,done,total,tier)=>`<div class="gqMobileStat tier-${tier}"><small>${title}</small><b>${total?Math.round(done/total*100):0}%</b><progress value="${done}" max="${total||1}"></progress><span>${done}/${total} 项</span></div>`;
    const live=window.TaskRingGameOpsCloud?.summary?.("core",false),extra=window.TaskRingGameOpsCloud?.summary?.("reserve",false);
    const due=live?.ready&&extra?.ready?String((live.due||0)+(extra.due||0))+" 项 7 天内截止":"限时情报待同步";
    return '<section class="gqMobileOverview"><div class="gqMobileSummaryGrid">'+stat("S级 · 必做",core.done,core.total,1)+stat("A级 · 常规",reserve.regularDone,reserve.regularTotal,2)+'</div><h3>今日作战 · 按游戏进入</h3>'+rows.map(e=>`<button type="button" class="gqMobileJump tier-${tierOf(e.game)||0}" data-gq-mobile-jump="${esc(e.game.id)}" data-scope="${tierOf(e.game)===2?"reserve":"core"}"><span>${tierCode(tierOf(e.game))||"–"}</span><strong>${esc(e.game.name)}</strong><b>${e.done}/${e.total}</b><i aria-hidden="true">›</i></button>`).join("")+'<button type="button" class="gqMobileJump" data-gq-mobile-live><span>◷</span><strong>限时情报 · '+esc(due)+'</strong><i aria-hidden="true">›</i></button></section>';
  }
  function cycleVersionHub(){
    return '<section id="gameOpsCloud" class="gameOpsCloud">'+(window.TaskRingGameOpsCloud?window.TaskRingGameOpsCloud.html():'正在加载任务…')+'</section>';
  }
  renderGameQuestPanel=function(){
    const panel=document.getElementById("gameQuestPanel");if(!panel)return;
    window.TaskRingGameOpsCloud?.rememberFilterScroll?.();
    // The v6 board and lane strips are replaced on each local rerender.
    // Preserve their real viewport positions and the originating task control.
    const policyWasOpen=Boolean(panel.querySelector(".gqV6GateNotice")?.open);
    const previousBoard=panel.querySelector(".gqV6BoardTab.active")?.dataset.gqv6Board;
    const previousScope=panel.querySelector(".gqScopeBtn.active")?.dataset.gqv6Scope;
    const boardScrollLeft=panel.querySelector(".gqV6BoardTabs")?.scrollLeft||0;
    const laneScrollLeft=panel.querySelector(".gqV6LaneTabs")?.scrollLeft||0;
    if(scopeScroll[previousScope]){
      scopeScroll[previousScope].board=boardScrollLeft;
      if(previousBoard)scopeScroll[previousScope].lanes[previousBoard]=laneScrollLeft;
    }
    const previousFocus=panel.contains(document.activeElement)&&document.activeElement?.matches(
      "[data-gqv6-scope],[data-gqv6-board],[data-gqv6-lane],[data-gqv5-task],[data-gqv5-card],[data-gqv6-game-toggle],[data-gqv6-expand-all]"
    )?document.activeElement:null;
    const focusKeys=["gqv6Scope","gqv6Board","gqv6Lane","gqv5Task","gqv5Card","gqv6GameToggle","gqv6ExpandAll","board","game","task","lane","taskLane"];
    const focusData=previousFocus?focusKeys.filter(key=>key in previousFocus.dataset).map(key=>[key,previousFocus.dataset[key]]):[];
    const focusTag=previousFocus?.tagName;
    const readingY=document.body.dataset.appView==="game"?window.scrollY:null;
    const previousReading=panel.querySelector(".gameQuestV6")?.dataset.mobileReading;
    if(isNarrow()&&readingY!==null&&previousReading)mobileReading.set(previousReading,readingY);
    const board=currentBoard(),isHub=board==="hub",stats=isHub?{done:0,total:0,pct:0}:isReserve()?reserveStats(board):boardStats(board),meta=BOARD_META[board]||BOARD_META.daily,entries=isHub?[]:viewEntriesFor(board);
    const active=readActiveTimer(),gqActive=active&&active.kind==="gamequest";
    const reserveRegularMeter=isReserve()&&!isHub?'<div class="gqMeterItem isRegular" title="A级 '+meta.label+'常规完成度（'+(board==="weekly"?'含速攻、中速、等待；':'')+'不含可选）"><span class="gameQuestMiniRing" style="--p:'+stats.regularPct+'%"><i>'+stats.regularPct+'%</i></span><span class="gqMeterCopy"><small>常规完成度</small><b>'+stats.regularDone+'/'+stats.regularTotal+'</b></span></div>':"";
    const meter=isHub?'<div class="gameQuestTopMeter gqOpsMeter" id="gameQuestTopMeter" aria-label="限时周期任务态势">'+(window.TaskRingGameOpsCloud?.summaryHtml?.()||'<span class="gqOpsMeterPending">正在读取任务…</span>')+'</div>':isReserve()?'<div class="gameQuestTopMeter gqDualMeter gqReserveMeter" role="group" aria-label="A级'+meta.label+'常规及余力全部完成度">'+reserveRegularMeter+'<div class="gqMeterItem isAll" title="A级 全部任务完成度（含可选）"><span class="gameQuestMiniRing" style="--p:'+stats.pct+'%"><i>'+stats.pct+'%</i></span><span class="gqMeterCopy"><small>余力完成度</small><b>'+stats.done+'/'+stats.total+'</b></span></div></div>':'<div class="gameQuestTopMeter gqDualMeter" role="group" aria-label="'+meta.label+'任务完成度；必做仅统计 S级，全部包含 A级"><div class="gqMeterItem isRequired" title="S级 必做完成度'+(board==="weekly"?'，含等待分类':'')+'"><span class="gameQuestMiniRing" style="--p:'+stats.pct+'%"><i>'+stats.pct+'%</i></span><span class="gqMeterCopy"><small>必做完成度</small><b>'+stats.done+'/'+stats.total+'</b></span></div><div class="gqMeterItem isAll" title="全部游戏的任务完成度（S/A 均含，含可选）"><span class="gameQuestMiniRing" style="--p:'+stats.allPct+'%"><i>'+stats.allPct+'%</i></span><span class="gqMeterCopy"><small>全部完成度</small><b>'+stats.allDone+'/'+stats.allTotal+'</b></span></div></div>';
    const top='<div class="gameQuestTopBar gqV6Top"><div class="gameQuestTopTitle"><span>GAME QUEST / DAILY OPS</span><strong class="trTitleWithIcon">'+taskUiIcon("gamepad-2")+'游戏作战区</strong><em>TaskRing 统一管理日常、周常与限时・周期任务；版本 / 前瞻 / 卡池排期由 Calendar 独立维护。</em></div><div class="gameQuestHeroSide">'+meter+'<button type="button" class="gameQuestTopTimer '+(gqActive?"active":"")+'" data-timer-start-gamequest="1" data-cycle="'+esc(cycleYmd)+'"><span class="gameCommandIcon">'+taskUiIcon(gqActive&&active.paused?"pause-circle":"timer")+'</span><span class="gameCommandCopy"><small>TIMER</small><b '+(gqActive?'data-live-timer="1"':"")+'>'+(gqActive?fmtTimer(activeTimerElapsedSeconds(active)):"开始计时")+'</b><em>'+(gqActive?(active.paused?"已暂停":"游戏计时中"):"整体计时")+'</em></span></button><button type="button" class="gameCommandBtn gameQuestTopManual" data-manual-time-entry="gamequest"><span class="gameCommandIcon">'+taskUiIcon("plus")+'</span><span class="gameCommandCopy"><small>MANUAL</small><b>补记</b><em>游戏时间</em></span></button><button type="button" class="gameCommandBtn gameQuestEditQuick" data-open-game-editor><span class="gameCommandIcon">'+taskUiIcon("pencil")+'</span><span class="gameCommandCopy"><small>QUEST</small><b>编辑任务</b><em>日常 / 周常</em></span></button></div></div>';
    const dailyAllDone=board==="daily"&&stats.total>0&&stats.done>=stats.total;
    const reserveRegularDone=stats.regularTotal>0&&stats.regularDone===stats.regularTotal;
    const reserveAction=board==="daily"?'<div class="gqV6BoardActions"><strong title="余力完成数（含可选）">余力 '+stats.done+'/'+stats.total+'</strong><button type="button" class="gqV6CompleteAll '+(reserveRegularDone?"done":"")+'" data-gqv6-complete-reserve-daily="1" '+((!stats.regularTotal||reserveRegularDone)?"disabled":"")+'><span aria-hidden="true">✓</span><b>'+(reserveRegularDone?"常规已完成":"一键完成常规")+'</b></button></div>':'<strong title="余力完成数">余力 '+stats.done+'/'+stats.total+'</strong>';
    const boardAction=isReserve()?reserveAction:board==="daily"?'<div class="gqV6BoardActions"><strong title="S级 必做完成数">必做 '+stats.done+'/'+stats.total+'</strong><button type="button" class="gqV6CompleteAll '+(dailyAllDone?"done":"")+'" data-gqv6-complete-daily="1" '+((stats.total===0||dailyAllDone)?"disabled":"")+'><span aria-hidden="true">✓</span><b>'+(dailyAllDone?"必做已完成":"一键完成必做")+'</b></button></div>':'<strong title="S级 必做完成数">必做 '+stats.done+'/'+stats.total+'</strong>';
    const gate=pendingCore();
    // The policy explanation is optional context, not a blocking action or a task lock.
    // Keep the full rule one tap away instead of pushing all game tasks below the fold.
    const gateNote='<details class="gqV6GateNotice '+(gate.total?'advisory':'open')+'"><summary><strong>'+(gate.total?'S级 待处理 '+gate.total+' 项':'S级 已清')+'</strong><span class="gqV6GateToggle">查看规则</span></summary><p>'+(gate.total?'建议优先处理 S级：日常 '+gate.daily+' · 周常 '+gate.weekly+' · 已确认限时 '+gate.limited+'。A级 任务仍可随时勾选、撤销。':'A级 有余力再玩，但随时可勾选、撤销，不设强制解锁。')+'</p></details>';
    const extras=isInterest()?(PLAY?.allGames()||[]).filter(g=>g.tier===(isPreview()?4:3)).map(g=>({...g,name:g.gameName||g.name})):(PLAY?.untrackedGames(effectiveConfig()?.games||[])||[]).filter(g=>g.tier===(isReserve()?2:1));
    const untracked=extras.length?'<aside class="gqV6Untracked"><strong>游戏清单 · 无常规任务</strong><span>'+extras.map(g=>'<span class="gqV6UntrackedTag">'+tierCode(g.tier)+'级 '+esc(g.name)+(g.storyFocus?' · 剧情重点':'')+'</span>').join('')+'</span></aside>':'';
    const body=isHub?'<div class="gqV6BoardIntro hub"><div><span>'+(isPreview()?"PRE-RELEASE":"LIVE OPS")+'</span><b>'+(isPreview()?"新游情报 · 预约 / 测试":"限时・周期")+'</b><em>'+(isPreview()?"公测前参与窗口 · 无日常周常":"当前任务与领取窗口")+'</em></div><strong>JST</strong></div>'+cycleVersionHub():'<div class="gqV6BoardIntro '+(isReserve()?'reserve-'+board:board)+'"><div><span>'+meta.short+'</span><b>'+meta.label+'</b><em>'+ (isReserve()?'余力任务 · 不影响主线完成度':meta.sub)+'</em></div>'+boardAction+'</div>'+flowBoard(board,entries) ;
    const readingKey=[activeScope,mobileOverview?"overview":board,isHub?"":currentLane(board),mobileGame()].join(":");
    panel.innerHTML='<div class="gameQuestShell gameQuestV6'+(isHub?' gameOpsHub':'')+(isReserve()?' gqReserveScope':'')+'" data-mobile-reading="'+esc(readingKey)+'" data-mobile-overview="'+mobileOverview+'">'+top.replace('</strong><em>TaskRing','</strong><button type="button" class="gqMobileOverviewToggle" data-gq-mobile-overview aria-pressed="'+mobileOverview+'">'+taskUiIcon("layout-dashboard")+(mobileOverview?"返回任务":"作战总览")+'</button><em>TaskRing')+scopeNavigation()+boardTabs(board)+(mobileOverview?mobileSummaryHtml():"")+(isReserve()||isInterest()?'':gateNote)+body+untracked+'</div>';
    window.TaskRingGameOpsCloud?.restoreFilterScroll?.();
    if(policyWasOpen){const note=panel.querySelector(".gqV6GateNotice");if(note)note.open=true;}
    const boardStrip=panel.querySelector(".gqV6BoardTabs");
    if(boardStrip)boardStrip.scrollLeft=scopeScroll[activeScope].board;
    const laneStrip=panel.querySelector(".gqV6LaneTabs");
    if(laneStrip)laneStrip.scrollLeft=scopeScroll[activeScope].lanes[board]||0;
    if(focusData.length){
      const replacement=[...panel.querySelectorAll("[data-gqv6-scope],[data-gqv6-board],[data-gqv6-lane],[data-gqv5-task],[data-gqv5-card],[data-gqv6-game-toggle],[data-gqv6-expand-all]")]
        .find(el=>el.tagName===focusTag&&focusData.every(([key,value])=>el.dataset[key]===value));
      replacement?.focus({preventScroll:true});
    }
    // Do not turn an internal filter/completion rerender into a module-level jump.
    // Real first-level module navigation still explicitly scrolls to its header.
    if(readingY!==null){
      const nextY=isNarrow()&&previousReading!==readingKey?(mobileReading.get(readingKey)??0):readingY;
      if(window.scrollY!==nextY)window.scrollTo({top:nextY,behavior:"instant"});
    }
  };

  function setCard(board,gid,val,el,lane=""){
    const game=sortedGames(gameQuestConfig).find(function(g){return g.id===gid});if(!game)return;
    const entry=entryFor(board,game);
    entry.tasks.filter(function(t){
      return !lane||(board==="daily"?dailyLane(t)===lane:board==="weekly"?weeklyLane(t)===lane:true);
    }).forEach(function(t){syncSetItem(taskKey(board,gid,t),val)});
    if(val&&el&&entry.tasks.length&&typeof playCompletionEffect==="function"){
      playCompletionEffect({level:"parent",category:"gamecreate",anchor:el,title:game.name+" · "+(lane?(board==="daily"?DAILY_LANE_META[lane]?.name:WEEKLY_LANE_META[lane]?.name)||BOARD_META[board].label:BOARD_META[board].label)+"完成",eventId:"gqv5-card:"+board+":"+gid+":"+Date.now()});
    }
    renderAll();
  }

  function completeDailyBoard(el,reserve=false){
    let changed=0,total=0;
    if(currentBoard()!=="daily"||activeScope!==(reserve?"reserve":"core"))return {changed,total};
    entriesFor("daily").filter(function(entry){return reserve?tierOf(entry.game)===2:tierOf(entry.game)!==2}).forEach(function(entry){
      entry.tasks.filter(function(t){return dailyLane(t)==="must"}).forEach(function(task){
        total++;
        if(taskDone("daily",entry.game.id,task))return;
        syncSetItem(taskKey("daily",entry.game.id,task),true);
        changed++;
      });
    });
    if(changed&&el&&typeof playCompletionEffect==="function"){
      playCompletionEffect({level:"parent",category:"gamecreate",anchor:el,title:reserve?"今日A级常规已完成":"今日游戏必做已完成",eventId:"gqv6-daily-all:"+(reserve?"reserve:":"")+operationalDate()+":"+Date.now()});
    }
    renderAll();
    return {changed:changed,total:total};
  }

  function editorTaskRow(board,gid,t,idx,total){
    const lane=weeklyLane(t);
    const weeklyOptions=board==="weekly"
      ? '<label class="gqV6EditorLane"><span>完成节奏</span><select class="gqV6WeeklyLane">'+WEEKLY_LANE_ORDER.map(function(id){return '<option value="'+id+'"'+(lane===id?' selected':'')+'>'+WEEKLY_LANE_META[id].name+'</option>'}).join("")+'</select></label>'+
        '<label class="gqV6EditorGate"><span>等待条件 / 提示（选填）</span><input class="gqV6UnlockHintInput" value="'+esc(t.unlock_hint||"")+'" maxlength="220" placeholder="例如：等本周五开放，或个人7天冷却"></label>'
      : '<label class="gqV6EditorLane"><span>日常层级</span><select class="gqV6DailyLane">'+DAILY_LANE_ORDER.map(function(id){return '<option value="'+id+'"'+(dailyLane(t)===id?' selected':'')+'>'+DAILY_LANE_META[id].name+'</option>'}).join("")+'</select></label>';
    return '<div class="gqV6EditorTask" data-gqv6-editor-task data-task-id="'+esc(t.id||"")+'">'+
      '<label class="gqV6EditorTitle"><span>任务名</span><input class="gqV6TitleInput" value="'+esc(t.title||"")+'" placeholder="任务名称"></label>'+
      '<label class="gqV6EditorUrl"><span>链接（选填）</span><input class="gqV6UrlInput" value="'+esc(t.url||"")+'" placeholder="https://..."></label>'+
      weeklyOptions+
      '<label class="gqV6EditorNote"><span>备注（选填）</span><textarea class="gqV6NoteInput" rows="2">'+esc(t.note||"")+'</textarea></label>'+
      '<div class="gqV6EditorOps"><button type="button" data-gqv6-move="up" data-board="'+board+'" data-game="'+esc(gid)+'" data-index="'+idx+'" '+(idx<=0?"disabled":"")+'>↑</button><button type="button" data-gqv6-move="down" data-board="'+board+'" data-game="'+esc(gid)+'" data-index="'+idx+'" '+(idx>=total-1?"disabled":"")+'>↓</button><button type="button" class="danger" data-gqv6-delete="1" data-board="'+board+'" data-game="'+esc(gid)+'" data-index="'+idx+'">删除</button></div>'+
      '</div>';
  }
  function editorGameCard(board,g,cfg){
    const tasks=boardTasksAll(board,g.id,cfg);
    const rows=tasks.length?tasks.map(function(t,i){return editorTaskRow(board,g.id,t,i,tasks.length)}).join(""):'<div class="gqDailyEmpty">暂无任务。该游戏仍保留在本板块中。</div>';
    return '<section class="gqV6EditorGame accent-'+esc(g.accent)+'" data-gqv5-editor-game="'+esc(g.id)+'"><header><span class="gqV6Priority">0'+priorityOf(g,0)+'</span><span class="gameQuestIcon">'+esc(g.icon)+'</span><div><b>'+esc(g.name)+'</b><em>'+tasks.length+' 项</em></div><button type="button" data-gqv5-add="1" data-board="'+board+'" data-game="'+esc(g.id)+'">＋ 任务</button></header><div class="gqV6EditorRows">'+rows+'</div></section>';
  }
  renderGameQuestEditor=function(){
    const list=document.getElementById("gameQuestEditorList"),tabs=document.getElementById("gameQuestEditorDays");if(!list)return;
    const cfg=normalizeGameQuestConfig(gameQuestDraftConfig||gameQuestConfig||defaultGameQuestConfig);
    gameQuestDraftConfig=deepClone(cfg);
    if(tabs)tabs.innerHTML="";
    const order='<div class="gqV6PriorityRule"><span>PLAY TIER</span><b>S 核心 · A 余力 · B 自由 · D 待公测 · F 封存</b><em>分级及剧情标记优先读取个人 Supabase 策略；S 级执行核心任务规则，A 级不计入必做，B/D 级不管理日常周常，F 级仅保留档案。</em></div>';
    const cloudHint='<div class="gqV6PriorityRule"><span>GAME FLOW</span><em>日常：必做 / 可选。周常：速攻 / 中速 / 等待 / 可选。可选不计入完成率；限时・周期仍由独立板块管理。</em></div>';
    const sections=EDIT_BOARD_ORDER.map(function(board,bi){
      const meta=BOARD_META[board];
      return '<details class="gameQuestEditGroup gqV6EditorBoard" data-gqv5-editor-board="'+board+'" '+(bi===0?"open":"")+'><summary class="gameQuestEditHead"><div><b>'+meta.label+'</b><span>'+meta.sub+'</span></div><em>'+meta.short+'</em></summary><div class="gqV6EditorGames">'+sortedGames(cfg).filter(g=>tierOf(g)===null||tierOf(g)<=2).map(function(g){return editorGameCard(board,g,cfg)}).join("")+'</div></details>';
    }).join("");
    list.innerHTML=order+cloudHint+sections;
    if(typeof syncEditorSectionToggle==="function")syncEditorSectionToggle("game");
    gameQuestEditorLog("游戏编辑器：日常 / 周常；限时・周期在对应板块管理。");
  };

  collectGameQuestEditorState=function(){
    if(!gameQuestDraftConfig)gameQuestDraftConfig=normalizeGameQuestConfig(gameQuestConfig||defaultGameQuestConfig);
    const cfg=normalizeGameQuestConfig(gameQuestDraftConfig),boards=emptyBoards(cfg.games);
    document.querySelectorAll("[data-gqv5-editor-board]").forEach(function(section){
      const board=section.dataset.gqv5EditorBoard;
      section.querySelectorAll("[data-gqv5-editor-game]").forEach(function(card){
        const gid=card.dataset.gqv5EditorGame;
        const raw=[].slice.call(card.querySelectorAll("[data-gqv6-editor-task]")).map(function(row,i){
          const previous=cfg.boards?.[board]?.[gid]?.find(item=>item.id===row.dataset.taskId);
          const task={
            ...previous,id:row.dataset.taskId||"",
            title:(row.querySelector(".gqV6TitleInput")&&row.querySelector(".gqV6TitleInput").value||"").trim(),
            url:(row.querySelector(".gqV6UrlInput")&&row.querySelector(".gqV6UrlInput").value||"").trim(),
            note:(row.querySelector(".gqV6NoteInput")&&row.querySelector(".gqV6NoteInput").value||"").trim(),
            ...(board==="weekly"?{
              weekly_lane:row.querySelector(".gqV6WeeklyLane")?.value||"steady",
              unlock_hint:(row.querySelector(".gqV6UnlockHintInput")?.value||"").trim()
            }:{daily_lane:row.querySelector(".gqV6DailyLane")?.value||"must"})
          };
          return task;
        });
        boards[board][gid]=normList(raw,board);
      });
    });
    cfg.games.forEach(function(g){boards.cycle[g.id]=[];boards.version[g.id]=[]});
    gameQuestDraftConfig={...cfg,version:VERSION,updatedAt:new Date().toISOString(),priorityOrder:PRIORITY_ORDER.slice(),games:cfg.games,boards:{...cfg.boards,...boards}};
  };

  gameQuestEditorImportConfig=function(value){
    const imported=record(value)&&Object.prototype.hasOwnProperty.call(value,"gameQuest")?value.gameQuest:value;
    if(!record(imported)||!Array.isArray(imported.games))throw new Error("游戏 JSON 必须包含 games 数组");
    if(!record(imported.boards)&&!record(imported.schedule)&&!record(imported.weekly)&&!record(imported.interest))throw new Error("游戏 JSON 缺少 boards，且也不是可迁移的旧版结构");
    return normalizeGameQuestConfig(imported);
  };

  function editorMutate(board,gid,fn,focusNew=false){
    // An editor re-render must keep the user's opened board and every existing
    // unsaved field. Never turn an empty new row into a disappearing no-op.
    const openBoards=new Set([].slice.call(document.querySelectorAll("#gameQuestEditorList [data-gqv5-editor-board]"))
      .filter(function(section){return section.open})
      .map(function(section){return section.dataset.gqv5EditorBoard}));
    collectGameQuestEditorState();
    const list=gameQuestDraftConfig.boards[board][gid]||[];
    fn(list);
    gameQuestDraftConfig.boards[board][gid]=list;
    renderGameQuestEditor();
    document.querySelectorAll("#gameQuestEditorList [data-gqv5-editor-board]").forEach(function(section){
      section.open=openBoards.has(section.dataset.gqv5EditorBoard)||(focusNew&&section.dataset.gqv5EditorBoard===board);
    });
    if(focusNew){
      const section=document.querySelector('#gameQuestEditorList [data-gqv5-editor-board="'+safeCssEscape(board)+'"]');
      const card=[].slice.call(section?.querySelectorAll("[data-gqv5-editor-game]")||[])
        .find(function(el){return el.dataset.gqv5EditorGame===gid});
      const inputs=card?.querySelectorAll(".gqV6TitleInput");
      const input=inputs&&inputs[inputs.length-1];
      if(input){
        input.focus({preventScroll:true});
        input.select();
        input.scrollIntoView({block:"nearest"});
      }
    }
  }
  // The normalizer correctly drops blank task names. Use a valid editable
  // draft title so "＋任务" survives the rerender until the user renames it.
  function newTask(board){return {id:"",title:"新任务",url:"",...(board==="weekly"?{weekly_lane:"steady"}:{daily_lane:"must"})}}

  document.addEventListener("change",function(e){
    const picker=e.target.closest?.("[data-gq-mobile-game]");
    if(!picker)return;
    setMobileGame(picker.value);renderGameQuestPanel();
    document.querySelector("[data-gq-mobile-game]")?.focus({preventScroll:true});
  });
  document.addEventListener("click",function(e){
    const mobile=e.target.closest?.("[data-gq-mobile-overview],[data-gq-mobile-jump],[data-gq-mobile-live]");
    if(mobile){
      e.preventDefault();e.stopImmediatePropagation();
      if(mobile.hasAttribute("data-gq-mobile-overview")){mobileOverview=!mobileOverview;renderGameQuestPanel();return;}
      if(mobile.hasAttribute("data-gq-mobile-live")){setScope("core");setCurrentBoard("hub");return;}
      setScope(mobile.dataset.scope);setMobileGame(mobile.dataset.gqMobileJump);setCurrentBoard("daily");
      return;
    }
    const refresh=e.target.closest&&e.target.closest("[data-gqv5-refresh]");
    if(refresh){e.preventDefault();e.stopImmediatePropagation();Promise.resolve(null);return}
    const scope=e.target.closest&&e.target.closest("[data-gqv6-scope]");
    if(scope){e.preventDefault();e.stopImmediatePropagation();setScope(scope.dataset.gqv6Scope);return;}
    const tab=e.target.closest&&e.target.closest("[data-gqv6-board],[data-gqv5-board]");
    if(tab){
      e.preventDefault();e.stopImmediatePropagation();
      setCurrentBoard(tab.dataset.gqv6Board||tab.dataset.gqv5Board);
      return;
    }
    const laneTab=e.target.closest&&e.target.closest("[data-gqv6-lane]");
    if(laneTab){
      e.preventDefault();e.stopImmediatePropagation();
      const board=laneTab.dataset.board,lane=laneTab.dataset.gqv6Lane;
      setCurrentLane(board,lane);
      const selected=document.querySelector('[data-gqv6-lane="'+lane+'"][data-board="'+board+'"]');
      if(selected)selected.focus({preventScroll:true});
      return;
    }
    const gameToggle=e.target.closest&&e.target.closest("[data-gqv6-game-toggle]");
    if(gameToggle){
      e.preventDefault();e.stopImmediatePropagation();
      const board=gameToggle.dataset.board,lane=gameToggle.dataset.lane,gid=gameToggle.dataset.game;
      const next=gameToggle.dataset.allOpen==="true"?gid:(gameToggle.getAttribute("aria-expanded")==="true"?"__none__":gid);
      updateMobileFocus(board,lane,next);
      const selected=document.querySelector('[data-gqv6-game-toggle][data-board="'+board+'"][data-lane="'+lane+'"][data-game="'+gid+'"]');
      if(selected)selected.focus({preventScroll:true});
      return;
    }
    const expandGames=e.target.closest&&e.target.closest("[data-gqv6-expand-all]");
    if(expandGames){
      e.preventDefault();e.stopImmediatePropagation();
      const board=expandGames.dataset.board,lane=expandGames.dataset.lane;
      const grouped=viewEntriesFor(board).map(function(entry){
        const tasks=entry.tasks.filter(function(task){return (board==="daily"?dailyLane(task):weeklyLane(task))===lane});
        const done=tasks.filter(function(task){return taskDone(board,entry.game.id,task)}).length;
        return {game:entry.game,total:tasks.length,done:done};
      }).filter(function(entry){return entry.total>0});
      const focus=mobileFocusForLane(board,lane,grouped);
      const next=focus==="__all__"?(grouped.find(function(entry){return entry.done<entry.total})||grouped[0])?.game.id||"__none__":"__all__";
      updateMobileFocus(board,lane,next);
      const selected=document.querySelector('[data-gqv6-expand-all][data-board="'+board+'"][data-lane="'+lane+'"]');
      if(selected)selected.focus({preventScroll:true});
      return;
    }
    const completeAll=e.target.closest&&e.target.closest("[data-gqv6-complete-daily],[data-gqv6-complete-reserve-daily]");
    if(completeAll){
      e.preventDefault();e.stopImmediatePropagation();
      if(!completeAll.disabled)completeDailyBoard(completeAll,completeAll.hasAttribute("data-gqv6-complete-reserve-daily"));
      return;
    }
    const taskBtn=e.target.closest&&e.target.closest("[data-gqv5-task]");
    if(taskBtn){
      e.preventDefault();e.stopImmediatePropagation();
      const board=taskBtn.dataset.board,gid=taskBtn.dataset.game,id=taskBtn.dataset.task;
      const task=boardTasks(board,gid).find(function(t){return t.id===id});
      if(task)setTaskDone(board,gid,task,taskBtn.getAttribute("aria-pressed")!=="true",taskBtn);
      return;
    }
    const card=e.target.closest&&e.target.closest("[data-gqv5-card]");
    if(card){e.preventDefault();e.stopImmediatePropagation();setCard(card.dataset.board,card.dataset.game,card.getAttribute("aria-pressed")!=="true",card,card.dataset.taskLane||"");return}
    const add=e.target.closest&&e.target.closest("[data-gqv5-add]");
    if(add){
      e.preventDefault();e.stopImmediatePropagation();
      editorMutate(add.dataset.board,add.dataset.game,function(list){list.push(newTask(add.dataset.board))},true);
      return;
    }
    const del=e.target.closest&&e.target.closest("[data-gqv6-delete]");
    if(del){e.preventDefault();e.stopImmediatePropagation();editorMutate(del.dataset.board,del.dataset.game,function(list){list.splice(Number(del.dataset.index),1)});return}
    const move=e.target.closest&&e.target.closest("[data-gqv6-move]");
    if(move){
      e.preventDefault();e.stopImmediatePropagation();
      const offset=move.dataset.gqv6Move==="up"?-1:1;
      editorMutate(move.dataset.board,move.dataset.game,function(list){
        const i=Number(move.dataset.index),n=i+offset;
        if(i>=0&&n>=0&&n<list.length){const tmp=list[i];list[i]=list[n];list[n]=tmp}
      });
      return;
    }
  },true);

  document.addEventListener("keydown",function(e){
    const tab=e.target.closest&&e.target.closest("[data-gqv6-lane]");
    if(!tab||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
    const board=tab.dataset.board,order=board==="daily"?DAILY_LANE_ORDER:board==="weekly"?WEEKLY_LANE_ORDER:[];
    if(!order.length)return;
    const i=order.indexOf(tab.dataset.gqv6Lane);
    const next=e.key==="Home"?0:e.key==="End"?order.length-1:(i+(e.key==="ArrowRight"?1:-1)+order.length)%order.length;
    e.preventDefault();
    setCurrentLane(board,order[next]);
    const selected=document.querySelector('[data-gqv6-lane="'+order[next]+'"][data-board="'+board+'"]');
    if(selected)selected.focus({preventScroll:true});
  },true);

  try{
    const current=typeof loadLocalTaskConfig==="function"?(loadLocalTaskConfig()||taskConfig):taskConfig;
    if(current){
      const upgraded=normalizeTaskConfig(Object.assign({},current,{gameQuest:normalizeGameQuestConfig(current.gameQuest||gameQuestConfig||defaultGameQuestConfig)}));
      applyTaskConfig(upgraded,false);
    }else if(gameQuestConfig){
      gameQuestConfig=normalizeGameQuestConfig(gameQuestConfig);
    }
  }catch(err){console.warn("GameQuest v6 rehydrate skipped",err)}
  window.addEventListener('taskring-game-policy-changed',()=>renderGameQuestPanel());
  renderGameQuestPanel();
})();