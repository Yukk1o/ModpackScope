// Report data is independent of the active graph view and of local review notes.
const reportMain=$('reportMain'),reportPages=new Map()
const health=data.health||{},diff=data.runtime,gate=reportData.gate,paired=reportData.paired
const cycles=qr?.cycleGate||[],targets=Object.entries(health.targets||{}),firstCopies=Object.entries(qr?.firstCopy||{})
const gaps=Object.entries(health.inputGaps||{}).flatMap(([id,slots])=>
 Object.entries(slots).map(([index,gap])=>({id,index,gap})))
const auditRows=kind=>(audit?.active||[]).filter(r=>r.kind===kind)
const conflicts=auditRows('conflict'),ratios=auditRows('ratio'),gains=auditRows('cycle')
const questFindings=[...auditRows('bypass'),...auditRows('scenario'),...(audit?.review||[])]
const tagsChanged=Object.entries(diff?.tags||{}).flatMap(([kind,entries])=>
 Object.entries(entries).map(([name,change])=>({name,kind,...change})))
const rawCount=['changed','unverified','staticOnly','runtimeOnly'].reduce((n,key)=>n+(diff?.[key]?.length||0),tagsChanged.length)
const changeFor=id=>gate?.cycles?.dependencyChanges?.filter(x=>x.current===id)||[]
const blocking=new Map()
for(const [kind,ids] of Object.entries(gate?.trend?.blocking||{}))for(const id of ids)blocking.set(id,kind)
for(const id of gate?.strictBlocks||[]){
 if(!blocking.has(id))blocking.set(id,cycles.some(r=>r.id===id)?'dependency':gains.some(r=>r.id===id)?'cycle':'quest_cycle')
}
for(const id of gate?.conflictBlocks||[])if(!blocking.has(id))blocking.set(id,'conflict')
const pendingDrops=reportData.drops?.pending||[]
const dropBlock=reportData.drops?.strict&&pendingDrops.length>0
const reportBlocked=gate?.blocked||dropBlock
const reportStatus=()=>reportBlocked?tr('gate.blocked'):gate?tr('gate.passed'):tr('gate.notRun')
const reportIndex=translatedMap(()=>({
 overview:[tr('nav.overview'),'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
 cycles:[tr('nav.cycles'),'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6 M4 14a8 8 0 0 0 14 4l3-3m0 6v-6h-6',qr?.cycleGate?cycles.length+(gate?.questCycles?.length||0):null],
 target:[tr('nav.targets'),'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18 M12 16a4 4 0 1 1 0-8 4 4 0 1 1 0 8',targets.length],
 first:[tr('nav.firstSources'),'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',firstCopies.length],
 runtime:[tr('nav.recipeDiff'),'M3 7h17l-4-4 M21 17H4l4 4',diff?.status==='compared'?rawCount:null],
 paired:[tr('nav.graphDiff'),'M3 4h7v16H3z M14 4h7v16h-7z'],
 conflict:[tr('nav.conflicts'),'M3 6h3c5 0 6 12 12 12h3l-3-3 M3 18h3c5 0 6-12 12-12h3l-3 3',conflicts.length],
 yield:[tr('nav.yields'),'M4 20V4 M4 20h16 M8 15l5-6 3 3 5-7',ratios.length+gains.length],
 quest:[tr('nav.bypasses'),'M6 3h12v18H6z M9 9l2 2 4-5 M9 16h6',questFindings.length],
 coverage:[tr('nav.coverage'),'M10 18a8 8 0 1 1 0-16 8 8 0 1 1 0 16 M16 16l6 6'],
 world:[tr('nav.world'),'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0 M3 12h18 M12 3q-8 9 0 18 8-9 0-18'],
 trial:[tr('nav.trials'),'M7 3h10 M9 3v7L3 20h18l-6-10V3 M7 14h10']
}))
const sectionFor=kind=>({dependency:'cycles',quest_cycle:'cycles',cycle:'yield',ratio:'yield',
 confirmed:'conflict',bypass:'quest',review:'quest',scenario:'quest',unsupported:'coverage'})[kind]||kind
const fmt=n=>Number(n).toLocaleString(document.documentElement.lang)
let activeReport='overview',activeScreen='recipes',questReturn='recipes',readingHash=false
const screens={recipes:['graphHeader','recipeMap'],quests:['questHeader','questMap'],report:['report','reportMain']}
function showScreen(screen){
 if(screen==='quests'&&activeScreen!=='quests'){
  questReturn=activeScreen
  $('qExit').textContent=questReturn==='report'?tr('report.backToReport'):tr('report.backToRecipes')
 }
 activeScreen=screen
 for(const [key,[header,body]] of Object.entries(screens)){
  $(header).hidden=key!==screen
  $(body).inert=key!==screen
 }
 const page=screen==='report'?activeReport:screen
 const nav=$('reportNav')
 const vertical=getComputedStyle(nav).flexDirection==='column'
 for(const b of nav.querySelectorAll('button')){
  if((b.dataset.page||b.dataset.screen)===page){
   b.setAttribute('aria-current','page')
   if(vertical){
    if(b.offsetTop<nav.scrollTop)nav.scrollTop=b.offsetTop
    else if(b.offsetTop+b.offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=b.offsetTop+b.offsetHeight-nav.clientHeight
   }else{
    const left=b.offsetLeft,right=left+b.offsetWidth
    if(page==='overview'||page==='recipes'||page==='quests')nav.scrollLeft=0
    else if(left<nav.scrollLeft||right>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=left-(nav.clientWidth-b.offsetWidth)/2
   }
  }else b.removeAttribute('aria-current')
 }
 const hash=screen==='report'&&page!=='overview'?'#report/'+page:'#'+screen
 if(!readingHash&&location.hash!==hash){
  try{history.pushState(null,'',hash)}catch{} // Some offline viewers restrict history.
 }
}
function invalidateReport(){
 reportPages.clear()
 reportMain.replaceChildren()
 if(activeScreen==='report')reportPage(activeReport)
}
function reportPage(key,search=''){
 if(!Object.hasOwn(reportIndex,key)||!$('reportNav').querySelector(`[data-page="${key}"]`))key='overview'
 const old=reportPages.get(activeReport)
 if(old){old.scroll=reportMain.scrollTop;old.body.hidden=true}
 activeReport=key
 showScreen('report')
 if(!reportPages.has(key)){
  const body=el('div',reportMain,null,'reportPage')
  body.dataset.page=key
  reportPages.set(key,{body,scroll:0})
  el('h1',body,reportIndex[key][0])
  const pages={overview:reportOverview,cycles:reportCycles,target:reportTargets,first:reportFirst,
   runtime:reportRuntime,paired:reportPaired,conflict:reportAudit,yield:reportAudit,quest:reportAudit,
   coverage:reportCoverage,world:reportWorld,trial:reportTrials}
  pages[key](body,key)
 }
 const page=reportPages.get(key)
 page.body.hidden=false
 reportMain.scrollTop=page.scroll
 if(search){
  const input=page.body.querySelector('.reportSearch')
  if(input){
   input.value=search
   const select=input.parentElement.querySelector('select')
   if(select)select.selectedIndex=0
   input.oninput()
   const matches=[...page.body.querySelectorAll('.finding')]
   const row=matches.find(d=>d.dataset.id===search)||matches[0]
   if(row){row.open=true;row.scrollIntoView({block:'nearest'})}
  }else{
   const resource=[...page.body.querySelectorAll('button[data-item]')].find(b=>b.dataset.item===search)
   if(resource){
    if(resource.getAttribute('aria-expanded')!=='true')resource.click()
    resource.scrollIntoView({block:'nearest'})
   }
  }
 }
}
function initReport(refresh=false){
 $('reportNav').replaceChildren()
 const snapshot=data.diagnostics?.snapshot
 $('reportSource').textContent=snapshot?.input==='datapacks'?tr('scope.dataPacks'):snapshot?.source==='runtime'?tr('report.runtimeGraph'):snapshot?.source?.startsWith('static')?tr('report.staticGraph'):tr('nav.recipeGraph')
 const time=snapshot?.exportedAt||diff?.exportedAt||snapshot?.generatedAt
 if(time){
  const zone=/Z$|[+-]\d\d:\d\d$/.test(time)&&Number.isFinite(Date.parse(time))?' UTC':''
  const stamp=zone?new Date(time).toISOString().slice(0,19):String(time)
  $('reportTime').textContent=tr('report.snapshot',stamp.replace('T',' '),zone)
  $('reportTime').title=time
 }
 const nav=$('reportNav')
 function entry([title,d,count],action){
  const b=btn(nav,null,action)
  b.setAttribute('aria-label',title)
  b.title=count==null?title:title+' · '+fmt(count)
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true')
  const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',d)
  icon.append(path);b.append(icon)
  el('span',b,title)
  if(count!=null)el('small',b,fmt(count))
  return b
 }
 el('small',nav,tr('report.explore'))
 entry(reportIndex.overview,()=>reportPage('overview')).dataset.page='overview'
 entry([tr('nav.recipeGraph'),'M3 3h6v6H3z M3 15h6v6H3z M15 9h6v6h-6z M9 6h3v12H9 M12 12h3'],()=>showScreen('recipes')).dataset.screen='recipes'
 if(qKeys.length)entry([tr('nav.questGraph'),'M5 3h6v6H5z M3 15h6v6H3z M15 15h6v6h-6z M8 9v3h10v3 M8 12H6v3'],()=>questDialog()).dataset.screen='quests'
 for(const key of Object.keys(reportIndex)){
  if(key==='overview')continue
  if(!qr&&['quest','first','conflict','yield'].includes(key))continue
  if(!data.health&&['target','trial'].includes(key))continue
  if(['cycles','runtime','coverage'].includes(key))el('small',nav,{cycles:tr('report.results'),runtime:tr('report.comparisonsAndAudits'),coverage:tr('report.sourceEvidence')}[key])
  entry(reportIndex[key],()=>reportPage(key)).dataset.page=key
 }
 $('health').classList.toggle('hasBlock',!!reportBlocked)
 $('health').title=tr('report.gate',reportStatus())
 $('health').onclick=()=>reportPage(activeReport)
 const toggle=$('navToggle')
 function setCompact(compact){
  $('viewer').classList.toggle('navCompact',compact)
  toggle.setAttribute('aria-expanded',String(!compact))
  toggle.title=compact?tr('nav.expand'):tr('nav.collapse')
  toggle.setAttribute('aria-label',toggle.title)
 }
 setCompact($('viewer').classList.contains('navCompact'))
 toggle.onclick=()=>setCompact(!$('viewer').classList.contains('navCompact'))
 $('qExit').onclick=()=>questReturn==='report'?reportPage(activeReport):showScreen('recipes')
 function readHash(){
  const [hash,key]=location.hash.split('/')
  readingHash=true
  try{
   if(hash==='#report')reportPage(key)
   else if(qKeys.length&&hash==='#quests')questDialog()
   else showScreen('recipes')
  }finally{readingHash=false}
 }
 if(refresh){showScreen(activeScreen);return}
 window.addEventListener('hashchange',readHash)
 readHash()
}
function sectionHeading(box,title,count){
 const head=el('h2',box,title,'reportSub')
 if(count!=null)el('small',head,fmt(count))
 return head
}
function reportIntro(box,text){return el('p',box,text,'reportIntro')}
function noteBox(box,text,kind=''){return el('p',box,text,'reportNote '+kind)}
function statusPill(box,text,kind=''){return el('span',box,text,'reportPill '+kind)}
function metrics(box,stats){
 const group=el('div',box,null,'reportMetrics')
 for(const [name,num,detail,key] of stats){
  const row=key&&num!=='—'?btn(group,null,()=>reportPage(key)):el('div',group)
  el('span',row,name)
  el('strong',row,typeof num==='number'?fmt(num):num)
  el('small',row,detail)
 }
}
function trendRow(tbody,kind,title,trend){
 const delta=trend.changes[kind]
 const row=el('tr',tbody),panel=el('tr',tbody,null,'trendDetails')
 panel.hidden=true
 const box=el('td',panel)
 box.colSpan=6
 const section=sectionFor(kind)
 const ids={current:[...delta.added,...delta.retained],...delta,blocking:trend.blocking[kind]||[]}
 const names={current:tr('report.current'),added:tr('report.added'),retained:tr('report.retained'),removed:tr('report.removed'),blocking:tr('report.blocking')}
 const jump=id=>reportPage(section,kind==='runtime'?id.slice(id.indexOf('/')+1):id)
 let opened
 function toggle(button,key){
  const close=button===opened
  opened?.setAttribute('aria-expanded','false')
  box.replaceChildren()
  panel.hidden=close
  opened=close?null:button
  if(close)return
  button.setAttribute('aria-expanded','true')
  const head=el('div',box,null,'row')
  el('strong',head,tr('report.entries',title,names[key],ids[key].length),'fill')
  btn(head,tr('report.collapse'),()=>{toggle(button,key);button.focus()})
  if(key==='removed')el('p',box,tr('report.namesAndIdsComeFrom'))
  pageList(box,ids[key],id=>{
   const value=gate.identities?.[kind]?.[id]
   const name=!value?id:kind==='runtime'?value:kind==='unsupported'?tr('report.records',processName(id),value):
    kind==='quest_cycle'?questTitle(value):label(value)
   const entry=key==='removed'?el('div',box,null,'trendEntry'):btn(box,null,()=>jump(id),'trendEntry')
   if(value)itemIcon(entry,value)
   el('b',entry,name)
   el('code',entry,id)
  },10)
 }
 btn(el('td',row),title,()=>reportPage(section))
 for(const [key,name] of Object.entries(names)){
  const n=ids[key].length,cell=el('td',row)
  if(!trend.baseline&&!['current','blocking'].includes(key)){cell.textContent='—';continue}
  if(!n){cell.textContent='0';continue}
  const b=btn(cell,fmt(n),()=>toggle(b,key),'trendCount '+key)
  b.setAttribute('aria-expanded','false')
  b.setAttribute('aria-label',tr('report.entries',title,name,n))
 }
}
function reportOverview(box){
 const verdict=el('div',box,null,'reportVerdict '+(reportBlocked?'failed':gate?'passed':'inactive'))
 const verdictHead=el('div',verdict,null,'verdictHead')
 el('strong',verdictHead,tr('report.gateWithCount',gate||dropBlock?reportStatus():tr('report.notRun')))
 if(gate)statusPill(verdictHead,gate.mode==='incremental'?tr('report.incrementalCheck'):tr('report.strictCheck'))
 if(gate?.trend?.baseline)el('span',verdictHead,tr('report.baseline',gate.trend.baseline))
 if(data.diagnostics?.snapshot?.input==='datapacks')el('p',verdict,tr('report.onlyTheConfiguredDataPacks'))
 if(!gate)el('p',verdict,tr('report.thisExportContainsAnalysisResults'))
 if(gate&&!reportBlocked)el('p',verdict,tr('report.thisGraphPassedTheSelected'))
 const entries=[...cycles,...(gate?.questCycles||[]),...(audit?.active||[])]
 pageList(verdict,[...blocking],([id,kind])=>{
  const r=entries.find(row=>row.id===id)
  const key=sectionFor(kind)
  const row=btn(verdict,null,()=>reportPage(key,id),'blockLink')
  const text=kind==='quest_cycle'?questTitle(r?.item||id):label(r?.item||id)
  el('b',row,(evidenceText(gate.labels[kind])||kind)+' · '+text)
  const changes=changeFor(id)
  if(changes.length){
   const c=changes[0]
   const removed=c.removedUnreachable?.length
   el('span',row,tr('report.cycleSizeNodes',c.before,c.after,removed?tr('report.ofTheNodesThatLeft',removed):''))
  }else if(r?.verification)el('span',row,evidenceText(r.verification))
  el('small',row,tr('common.viewEvidence'))
 },4)
 if(gate?.probeFailure)noteBox(verdict,gate.probeFailure,'warn')
 if(dropBlock)btn(verdict,tr('report.strictDropCheckFailedItems',pendingDrops.length),()=>reportPage('world'),'blockLink')
 if(diff?.stale||diff?.probeWarning)noteBox(box,diff.probeWarning||tr('report.localScriptsAreNewerThan'),'warn')
 const inaccessible=targets.filter(([,ok])=>!ok).length
 const confirmed=conflicts.filter(r=>r.probe?.status==='CONFIRMED').length
 metrics(box,[
  [tr('report.requiredCycles'),qr?.cycleGate?cycles.length:'—',qr?.cycleGate?tr('report.reviewInitialSourcesInEach'):tr('report.noCycleCheckImported'),'cycles'],
  [tr('report.unreachableGoals'),targets.length?`${inaccessible} / ${targets.length}`:'—',tr('report.standardGraphReachable',fmt(Object.keys(data.views.graph).length)),'target'],
  [tr('report.recipeDifferences'),diff?.status==='compared'?rawCount:'—',diff?.status==='compared'?tr('report.changedUnverified',diff.changed.length,diff.unverified.length):tr('report.noMatchingRuntimeComparison'),'runtime'],
  [tr('nav.conflicts'),audit?conflicts.length:'—',audit?tr('report.defaultMatchesObservedForPairs',confirmed):tr('report.noAuditImported'),'conflict']
 ])
 const trend=gate?.trend
 if(trend){
  const head=sectionHeading(box,tr('report.checkDetailsLabel'))
  el('span',head,trend.baseline?tr('report.comparedWithBaseline',trend.baseline):tr('report.fullResultsNoBaseline'))
  const table=el('table',box,null,'reportTable')
  const headerRow=el('tr',el('thead',table))
  for(const k of [tr('report.check'),tr('report.current'),tr('report.added'),tr('report.retained'),tr('report.removed'),tr('report.blocking')])el('th',headerRow,k)
  const tbody=el('tbody',table)
  for(const [kind,title] of Object.entries(gate.labels)){
   if(trend.changes[kind])trendRow(tbody,kind,evidenceText(title),trend)
  }
  reportIntro(box,tr('report.selectACountToView'))
 }else{
  sectionHeading(box,tr('report.analysis'))
  reportIntro(box,tr('report.chooseASectionInThe'))
 }
 if(reportData.snapshotSha256)fold(box,tr('report.viewSnapshotId'),d=>el('code',d,reportData.snapshotSha256),'evidenceSection')
}
