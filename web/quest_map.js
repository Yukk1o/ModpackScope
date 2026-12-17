// Chapter coordinates are in FTB units. The local view also shows cross-chapter edges.
const qc=$('qCanvas'),qw=$('qWorld'),side=$('qSide')
const qKeys=Object.keys(book),children=new Map(qKeys.map(k=>[k,[]]))
for(const id of qKeys)for(const p of book[id].parents)children.get(p)?.push(id)
const flagged=new Set(qr?.scenarios.flatMap(c=>[...(c.hits.length?[c.rule.quest]:[]),...c.leads.map(l=>l.quest)]))
const chapters=Object.keys(qr?.book.chapters||{}).sort((a,b)=>(qr.book.order?.[a]??0)-(qr.book.order?.[b]??0))
const chapterName=k=>qr.book.chapters[book[k]?.chapter]||tr('quest.unknownChapter')
const questItems=q=>q.tasks.map(t=>t.item?label(t.item):t.value||({checkmark:tr('quest.confirmationTask'),dimension:tr('quest.dimension'),biome:tr('quest.biome')}[t.type]||t.type))
let current,localView=false,historyQ=[],positions=new Map(),qZ=1,qX=0,qY=0,bounds,mini
const audit=qr?.audit
const processRoles=translatedMap(()=>({input:tr('quest.consumed'),cast:tr('quest.retainedCast'),consumedCast:tr('quest.consumedCast'),catalyst:tr('quest.retainedCatalyst')}))
const processKeys=translatedMap(()=>({fePerTick:'FE/t',temperature:tr('quest.temperature'),oreRate:tr('quest.oreMultiplierType'),byproductRates:tr('quest.byproductMultiplierType'),priority:tr('quest.priority'),tier:tr('quest.tier'),switchSlots:tr('quest.swapSlots')}))
const processQty=(id,n)=>id.startsWith('fluid:')||id.startsWith('#fluid:')?n+' mB':'×'+n
function processOutputs(r,i){
 return r.process.results[i].map(([x,n])=>label(x)+' '+processQty(x,n)).join(' + ')
}
const kinds=translatedMap(()=>({bypass:tr('quest.possibleBypass'),review:tr('findings.needsReview'),cycle:tr('quest.roundTripGains'),ratio:tr('quest.yieldDifferences'),conflict:tr('nav.conflicts'),scenario:tr('quest.scenarioChecks'),ignored:tr('quest.allowlist')}))
const storedKey=packKey+'-audit-v1:'+location.pathname
let localRules={},auditPage=null,gateFilter='all'
try{localRules=JSON.parse(localStorage.getItem(storedKey)||'{}')}catch{}
function updateFlags(){
 if(!audit)return
 flagged.clear()
 for(const row of audit.active)if(!localRules[row.id]&&row.quest)flagged.add(row.quest)
 for(const r of audit.ignored)delete localRules[r.id]
 $('qAlerts').textContent=tr('quest.findings')
}
updateFlags()
function downloadRules(){
 const blob=new Blob([JSON.stringify([...audit.whitelist,...Object.values(localRules)],null,2)],{type:'application/json'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='whitelist.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
// Visit dependencies before consumers, including shared branches only once.
const dimensionName=dim=>label('@dim/'+dim)
const requirementName=x=>x.startsWith('@dim/')?dimensionName(x.slice(5)):label(x)
function routeSteps(path,target){
 const seen=new Set(),steps=[]
 function visit(out){
  const step=path[out]
  if(!step||(!step.recipe&&!step.harvest&&!step.dimension&&!step.travel)||seen.has(out))return
  seen.add(out)
  step.inputs.forEach(visit)
  steps.push({out,...step})
 }
 visit(target)
 return steps
}
function renderRoute(body,steps,view='graph'){
 const head=el('div',body,null,'routeHead')
 el('strong',head,tr('quest.craftingRouteSteps',steps.length))
 el('span',head,tr('quest.quantitiesPerRecipeRun'))
 const list=el('ol',body,null,'routeSteps')
 for(const {recipe:rid,out,inputs,harvest,dimension,travel,mobs} of steps){
  const li=el('li',list)
  if(harvest||dimension||travel){
   const row=bindPreview(btn(li,null,null,'routeStep'),out,{view})
   const title=el('span',row,null,'routeTitle')
   el('strong',title,travel?tr('quest.enter',dimensionName(travel)):label(out))
   el('span',title,travel?tr('quest.dimensionRequirements'):dimension?tr('findings.mobDrops'):tr('quest.harvestAssumptions'),'routeMethod')
   const detail=travel?inputs.map(requirementName).join(' + '):dimension?dimensionName(dimension)+' · '+mobLabel(mobs[0]):tr('quest.requiredTool',label(inputs[0]))
   el('span',row,detail,'routeInputs')
   const notes=dimension&&qr.lootHints?.[mobs[0]]?.[out]
   if(notes)el('span',row,notes.join(' · '),'routeMachine')
   continue
  }
  if(!R[rid]){el('span',li,tr('quest.missingRecipe',rid));continue}
  const [type,slots]=R[rid]
  const amounts=new Map(),equipment=inputs.slice(slots.length)
  // prepare() appends required equipment after the original input slots.
  inputs.slice(0,slots.length).forEach((x,i)=>{
   if(slots[i][4]||slots[i][5]){equipment.push(x);return}
   const byInput=data.inputCounts?.[rid]?.[i]
   amounts.set(x,(amounts.get(x)??0)+(byInput?byInput[x]??NaN:slots[i][2]??1))
  })
  const b=bindPreview(btn(li,null,null,'routeStep'),out,{rid,view,inputs})
  b.title=tr('quest.expandRecipe',rid)
  const title=el('span',b,null,'routeTitle')
  el('strong',title,label(out)).title=out
  el('span',title,processName(type),'routeMethod')
  const row=el('span',b,null,'routeInputs')
  for(const [x,n] of amounts){
   if(row.childElementCount)el('span',row,'+','routePlus')
   const part=el('span',row,label(x))
   part.title=x
   const unit=slots[inputs.indexOf(x)]?.[3]
   if(!Number.isFinite(n))el('b',part,tr('resource.quantityUnverified'))
   else if(unit||n!==1)el('b',part,unit?' '+n+' '+unit:' × '+n)
  }
  if(equipment.length)el('span',b,tr('quest.machineOrTool',equipment.map(label).join(tr('common.listSeparator'))),'routeMachine')
 }
}
function showDropEntries(box,entries){
 for(const entry of entries||[]){
  const amount=entry.min===entry.max?entry.min:entry.min+'–'+entry.max
  el('p',box,tr('quest.dropsWhenSelectedLootingExcluded',amount))
  for(const c of entry.conditions){
   const p=c.predicate,src=c.term?.predicate?.source_entity?.type
   if(c.condition==='minecraft:inverted'&&src)el('p',box,tr('quest.damageSourceMustExclude',mobLabel(src)))
   else if(p?.source_entity?.type)el('p',box,tr('quest.damageSource',mobLabel(p.source_entity.type)))
   else if(p?.type_specific?.size!=null)el('p',box,tr('quest.entitySize',JSON.stringify(p.type_specific.size)))
   else if(p?.nbt)el('code',box,tr('quest.entityData',p.nbt))
   else el('code',box,JSON.stringify(c))
  }
 }
}
function showInventory(box,inv){
 if(!inv)return
 const status={short:tr('quest.insufficientInventoryOrSources'),unknown:tr('quest.quantityUnverified'),conditional:tr('quest.conditionalSourceOrMaterial'),covered:tr('quest.sampleInventorySufficient')}
 const fmt=values=>Object.entries(values).map(([x,n])=>requirementName(x)+' '+processQty(x,n)).join(tr('common.listSeparator'))
 const details=el('details',box)
 el('summary',details,tr('quest.combinedInventoryTrial',status[inv.status]))
 if(Object.keys(inv.missing).length)el('p',details,tr('quest.noRoute',fmt(inv.missing)),'qWarn')
 for(const [key,title] of [['shortage',tr('quest.shortfallInSample')],['external',tr('quest.alsoNeeded')],['initial',tr('quest.inventoryAfterTrading')],['retained',tr('quest.retainedEquipmentAndTools')],['remaining',tr('quest.remainingAfterThePlan')]]){
  if(Object.keys(inv[key]).length)el('p',details,title+' · '+fmt(inv[key]),key==='shortage'?'qWarn':'')
 }
 for(const [item,d] of Object.entries(inv.drops||{})){
  const source=el('details',details)
  el('summary',source,tr('quest.dropConditions',mobLabel(d.mob),label(item)))
  showDropEntries(source,d.entries)
 }
 for(const [item,d] of Object.entries(inv.salvage||{}))el('p',details,tr('quest.salvageEachDropsGeneratedQuantity',label(d.block),d.blocks,label(item),d.perBlock))
 for(const d of Object.values(inv.materials||{}))el('p',details,tr('quest.materialUnitsPerBatch',d.cost,label(d.input),processQty(d.input,d.perBatch)))
 if(inv.unknown.length)el('p',details,tr('quest.cannotVerify',inv.unknown.join(tr('common.listSeparator'))),'qWarn')
 for(const [rid,n] of Object.entries(inv.batches))el('code',details,tr('quest.batches',n,rid))
 el('p',details,tr('quest.materialsAreReservedForAll'))
}
function showCoverage(box,c){
 if(!c)return
 el('p',box,tr('quest.questRequirementsWithASource',c.total-c.missing.length-c.uncertain.length,c.total))
 if(c.missing.length)el('p',box,tr('quest.unconfirmed',c.missing.map(requirementName).join(tr('common.listSeparator'))),'qWarn')
 if(c.uncertain.length)el('p',box,tr('quest.routesNeedingReview',c.uncertain.map(requirementName).join(tr('common.listSeparator'))),'qWarn')
 if(c.components.length)el('p',box,tr('quest.componentsNeedingReview',c.components.map(label).join(tr('common.listSeparator'))),'qWarn')
 const qty=Object.entries(c.quantities)
 showInventory(box,c.inventory)
 if(qty.length)el('p',box,tr('quest.quantitiesNeeded',qty.map(([x,n])=>label(x)+' × '+n).join(tr('common.listSeparator'))))
}
function showTrades(head,checks,query,indirect){
 const names={candidate:tr('quest.potentialBypass'),partial:tr('quest.purchasableInFull'),independent:tr('quest.prerequisiteLinkUnverified'),blocked:tr('quest.conditionsUnmet')}
 el('p',head,tr('quest.excludesTheGoalAndDirect'))
 if(audit.stats.tradeComparisons!=null)el('p',head,tr('quest.tradeComparisonsNewRoutesTo',audit.stats.tradeComparisons,indirect.length) )
 const price=costs=>costs.map(([id,n])=>label(id)+' × '+n).join(' + ')
 const trials=(audit.stats.tradeTrials||[]).filter(t=>checks.some(r=>r.offer.merchant===t.merchant))
 if(trials.length){
  const box=el('details',head)
  el('summary',box,tr('quest.consecutiveTradesWithOneVillager'))
  for(const trial of trials){
   el('p',box,tr('quest.villagersReachedLevelByTrading',trial.merchant,trial.tested,trial.reached.join(' / ')))
   if(trial.error)el('p',box,trial.error,'qWarn')
   else if(trial.purchased){
    el('strong',box,tr('quest.initialInventory',price(Object.entries(trial.stock))))
    el('p',box,tr('quest.purchasesWithoutRestocking',price(Object.entries(trial.purchased))))
   }else el('p',box,tr('quest.theCompletePurchaseSetWas'))
  }
  for(const [id,m] of Object.entries(audit.stats.tradeMaterials||{}))el('p',box,tr('quest.yieldSample',label(m.block),m.samples,label(id),m.output))
 }
 const select=el('select',head)
 select.setAttribute('aria-label',tr('quest.tradeOutcome'))
 select.add(new Option(tr('quest.allTrades',checks.length+indirect.length),''))
 if(indirect.length)select.add(new Option(tr('quest.indirectRoutes',indirect.length),'indirect'))
 for(const [key,name] of Object.entries(names))select.add(new Option(name+' · '+checks.filter(c=>c.status===key).length,key))
 const input=el('input',head)
 input.placeholder=tr('quest.searchQuestsMerchantsWorkstationsOr')
 input.value=query
 const list=el('div',side)
 function render(){
  list.replaceChildren()
  const term=input.value.trim().toLowerCase()
  if(!select.value||select.value==='indirect')for(const r of indirect){
   const items=[r.item,r.station,...r.used,...Object.keys(r.stock)]
   const title=r.quest?questTitle(r.quest):tr('quest.equipment')
   if(![title,questTitle(r.parent),r.merchant,...items,...items.map(label)].join(' ').toLowerCase().includes(term))continue
   const box=el('details',list,null,'auditItem')
   el('code',el('summary',box,tr('quest.indirectRoute',label(r.item))),title)
   if(r.quest)btn(box,tr('quest.locateQuestWithCount',title),()=>selectQuest(r.quest),'entry')
   btn(box,tr('quest.excludedPrerequisite',questTitle(r.parent)),()=>selectQuest(r.parent),'entry')
   el('p',box,tr('quest.withTheSamePrerequisiteExcluded',r.used.map(label).join(tr('common.listSeparator'))),'qWarn')
   el('p',box,tr('quest.workstationSample',label(r.station),r.merchant,r.seed))
   el('p',box,tr('quest.initialInventory',price(Object.entries(r.stock))))
   el('p',box,tr('quest.purchaseTrial',price(Object.entries(r.purchased))))
   showCoverage(box,r.questCoverage)
   box.addEventListener('toggle',()=>{
    if(box.open)renderRoute(box,routeSteps(r.path,r.item))
   },{once:true})
  }
  for(const r of checks){
   const o=r.offer, trader=o.merchant==='minecraft:wandering_trader'
   if(select.value&&select.value!==r.status)continue
   const items=[r.item,...(r.stations||[]),...Object.keys(r.costs)]
   if(![questTitle(r.quest),questTitle(r.parent),o.merchant,...items,...items.map(label)].join(' ').toLowerCase().includes(term))continue
   const box=el('details',list,null,'auditItem')
   const title=el('summary',box,label(r.item)+' · '+names[r.status])
   el('code',title,questTitle(r.quest))
   btn(box,tr('quest.locateQuestWithCount',questTitle(r.quest)),()=>selectQuest(r.quest),'entry')
   btn(box,tr('quest.excludedPrerequisite',questTitle(r.parent)),()=>selectQuest(r.parent),'entry')
   if(r.referenceGate.length)el('p',box,tr('quest.standardRouteUses',r.referenceGate.map(requirementName).join(tr('common.listSeparator'))))
   if(r.alternative)el('code',box,tr('quest.nonTradeRouteAfterExcluding',r.alternative))
   if(Object.values(r.path).some(s=>s.dimension||s.recipe?.startsWith('@salvage/')))el('p',box,tr('quest.inputsDependOnDropsOr'),'qWarn')
   el('p',box,trader?tr('quest.wanderingTraderPool',o.tier):tr('quest.level',o.merchant,o.tier))
   if(r.village)el('code',box,dimensionName(r.village.dimension)+' · '+r.village.structure)
   if(!trader)el('p',box,tr('quest.workstation',r.station?label(r.station):r.stations.map(label).join(' / ')||tr('quest.unknown')))
   for(const s of r.leveling)el('p',box,tr('quest.levelTradesTotalXp',s.level,price(s.offer.costs),label(s.offer.result[0]),s.times,s.xp))
   el('strong',box,price(o.costs)+' → '+label(r.item)+' × '+o.result[1])
   el('p',box,tr('quest.grossCostForOnePurchase',price(Object.entries(r.costs))))
   if(r.proofs?.length){
    el('strong',box,tr('quest.questRequiresPurchasesWithOne',r.required))
    for(const proof of r.proofs){
     el('p',box,tr('quest.purchasedPrepareAfterCreditingLeveling',proof.bought,price(Object.entries(proof.stock))))
     if(proof.missing.length)el('p',box,tr('quest.noRouteFound',proof.missing.map(label).join(tr('common.listSeparator'))),'qWarn')
    }
   }
   showCoverage(box,r.afterPurchases)
   if(r.issues.length)el('p',box,r.issues.join(' · ')+' '+r.missing.map(label).join(tr('common.listSeparator')),'qWarn')
   for(const item of [r.station,...Object.keys(r.costs)].filter(x=>r.path[x])){
    const detail=el('details',box)
    el('summary',detail,tr('quest.trace',label(item)))
    const steps=routeSteps(r.path,item)
    if(steps.length)renderRoute(detail,steps)
    else el('p',detail,tr('quest.startingSource'))
   }
  }
  if(!list.children.length)el('p',list,tr('quest.noMatchingTrades'))
 }
 input.oninput=select.onchange=render
 render()
}
function auditEvidence(body,r,locateQuest){
 if(!['bypass','scenario'].includes(r.kind))el('code',body,r.item+' · '+r.id)
 if(r.quest)btn(body,tr('quest.locateQuestWithCount',questTitle(r.quest)),()=>locateQuest(r.quest),'entry')
 if(r.kind==='bypass'){
  showCoverage(body,r.questCoverage)
  if(r.reviewReasons?.length)el('p',body,r.reviewReasons.join(' · '),'qWarn')
  btn(body,tr('quest.prerequisiteQuest',questTitle(r.parent)),()=>locateQuest(r.parent),'entry')
  if(r.referenceGate?.length)el('p',body,tr('quest.standardRouteUses',r.referenceGate.map(requirementName).join(tr('common.listSeparator'))))
  const blocked=book[r.parent]?.tasks.flatMap(t=>t.item?[t.item]:t.type==='dimension'?['@dim/'+t.value]:[])||r.blocked
  el('p',body,tr('quest.excluded',blocked.map(x=>x.startsWith('#')?x:requirementName(x)).join(tr('common.listSeparator'))))
  if(r.sources.length)el('p',body,tr('quest.startingSources',r.sources.map(label).join(tr('common.listSeparator'))))
  if(r.unproven?.length)el('p',body,tr('quest.appearsOnlyInEarlierQuests',r.unproven.map(label).join(tr('common.listSeparator'))),'qWarn')
  if(r.ungatedTypes.length)el('p',body,tr('quest.machineNotConfigured',r.ungatedTypes.join(tr('common.listSeparator'))),'qWarn')
  if(r.tagOutput)el('p',body,tr('quest.checkTheActualItemId'),'qWarn')
 }else if(r.kind==='conflict'){
  if(r.probe){
   const obs=r.probe,probeText=display().machineTests?.[obs.method]
   if(obs.status==='UNVERIFIED')el('p',body,tr('quest.unverified',obs.reason),'qWarn')
   else if(obs.status==='MATCHED'){
    el('p',body,tr('quest.serverInputMatches',obs.matches.length,probeText?.label||evidenceText(obs.reason)))
    el('code',body,obs.first)
    const test=obs.execution
    if(test?.cold){
     const run=test.cold
     const product=run.outputs.map(([x,n])=>label(x)+' ×'+n).join(' + ')
     el('p',body,(probeText?.run?.replace('{ticks}',String(run.ticks??'—'))||tr('quest.probeOutput'))+' · '+product)
     if(test.ports&&probeText?.setup)el('p',body,probeText.setup)
     if(!r.recipes.includes(run.id))el('p',body,tr('quest.theEmptyBufferSelectedA'),'qWarn')
     if(test.seeded.length)el('p',body,tr('quest.theProbeCouldSwitchOutputs'),'qWarn')
     else el('p',body,tr('quest.switchingToOtherOutputsIs'))
    }
    if(test?.error)el('p',body,tr('quest.processingUnverified',test.error),'qWarn')
   }
   else el('p',body,tr('quest.serverDefault',label(obs.output[0]),obs.output[1]))
  }
  if(r.crafter)el('p',body,tr('quest.vanillaCrafter',r.crafter.output?label(r.crafter.output[0])+' ×'+r.crafter.output[1]:tr('findings.unverified')))
  if(r.process){
   el('p',body,tr('quest.sharedInputsQuantitiesForA'))
   if(r.process.conditions.some(c=>c.oreRate))el('p',body,tr('quest.oreSmeltingShowsTheBase'))
   const table=el('div',body,null,'processInputs')
   r.inputs.forEach((x,j)=>{
    const name=el('span',table,label(x))
    name.title=x
    r.process.amounts[j].forEach((n,i)=>{
     const role=r.process.roles[j][i]
     el('span',table,'AB'[i]+' '+processQty(x,n)+(role==='input'?'':' · '+processRoles[role]))
    })
   })
  }else{
  el('p',body,r.width?tr('quest.reproducibleLayout'):tr('quest.commonInputExample'))
  const grid=el('div',body,null,'conflictGrid')
  grid.style.gridTemplateColumns='repeat('+(r.width||Math.min(3,r.inputs.length))+',minmax(0,1fr))'
  for(const x of r.inputs){
   const cell=el('span',grid,x?label(x):'—')
   cell.title=x||tr('quest.empty')
  }
  if(Math.max(...r.counts)>1)el('p',body,tr('quest.supplyAtLeastConsumedSeparately',Math.max(...r.counts),r.counts.join(' / ')))
  }
  if(audit.conflicts?.blocking.includes(r.id))el('p',body,tr('quest.ciBlocker'),'qWarn')
 }else if(r.kind==='cycle')el('p',body,r.inputs.map(label).join(' → '))
 else if(r.kind==='ratio')el('p',body,tr('quest.perInput',r.inputs.map(x=>x.count+' × '+x.alts.map(label).join(' / ')).join(' + ')))
 else el('p',body,r.scenario)
 if(r.uncertain)el('p',body,tr('quest.expectedValueChanceOrTag'),'qWarn')
 const scenario=Object.keys(checks).find(k=>checks[k].rule.name===r.scenario)
 const path=r.path||checks[scenario]?.hits.find(h=>h.item===r.item)?.path
 if(path){
  const steps=routeSteps(path,r.item)
  renderRoute(body,steps,scenario||'graph')
  const ids=el('details',body,null,'routeIds')
  el('summary',ids,tr('quest.viewItemCheckAndRecipe'))
  el('code',ids,r.item+' · '+r.id)
  steps.forEach(({recipe,travel,mobs},i)=>el('code',ids,(i+1)+'. '+(recipe||travel||mobs?.[0]||tr('quest.harvestAssumptions'))))
 }else for(const [i,rid] of r.recipes.entries()){
  if(!R[rid])continue
  const out=r.kind==='conflict'?r.outputs[i][0]:r.kind==='cycle'?r.inputs[i+1]:r.item
  const text=r.process?'AB'[i]+' · '+processOutputs(r,i):r.kind==='conflict'?label(out)+' ×'+r.outputs[i][1]:tr('quest.yieldPerUnit',r.rates[i])
  const selected=r.probe?.selected===rid&&r.probe?.status!=='UNVERIFIED'
  const b=resourceRow(body,R[rid][2].includes(out)?out:R[rid][2][0],{title:(selected?tr('quest.default'):'')+text,rid,view:scenario||'graph'})
  if(r.process){
   const test=r.probe?.execution
   if(test?.cold?.id===rid)el('code',b,tr('quest.selectedWithEmptyBuffer'))
   const access=test?.outputAccess?.[out]
   if(access)el('code',b,tr('quest.guiInsertion6SidesAccept',access.guiInput?tr('quest.allowed'):tr('quest.disabled'),access.insertingSides))
   if(test?.seeded.includes(rid))el('code',b,tr('quest.outputWithInternalPreload',test.repeat.includes(rid)?tr('quest.stillProducedAfterClearing'):''))
   if(test?.cache.includes(rid))el('code',b,tr('quest.simulatedCacheHitPlayerLocking'))
   const notes=Object.entries(r.process.conditions[i]).filter(([k,v])=>v!==false).map(([k,v])=>(processKeys[k]||k)+' '+(v===true?tr('quest.yes'):typeof v==='object'?JSON.stringify(v):v))
   if(notes.length)el('code',b,notes.join(' · '))
  }
  el('code',b,rid)
 }
}
function showAudit(filter,kind,query=''){
 const rows=[...audit.active,...(audit.review||[]),...audit.ignored].filter(r=>!filter||r.quest===filter)
 const category=r=>r.rule||localRules[r.id]?'ignored':r.reviewReasons?.length?'review':r.kind
 const counts=Object.fromEntries(Object.keys(kinds).map(k=>[k,rows.filter(r=>category(r)===k).length]))
 const trades=(audit.stats.tradeChecks||[]).filter(r=>!filter||r.quest===filter)
 const indirect=(audit.stats.indirectTrades||[]).filter(r=>!filter||r.quest===filter||r.parent===filter)
 kind=kind||Object.keys(kinds).find(k=>counts[k])||'bypass'
 side.replaceChildren();side.scrollTop=0
 auditPage={filter,kind,query}
 btn(side,tr('quest.questDetails'),showQuest,'entry')
 const head=el('section',side)
 el('h2',head,filter?questTitle(filter):tr('quest.findings'))
 if(filter)btn(head,tr('quest.allQuests'),()=>showAudit(),'entry')
 else el('p',head,tr('quest.prerequisitesCheckedSkippedYieldsParsed',audit.stats.testedEdges,audit.stats.skippedEdges,audit.coverage.parsed,audit.coverage.total))
 const tabs=el('div',head,null,'auditTabs')
 if(trades.length+indirect.length)btn(tabs,tr('quest.trades',trades.length+indirect.length),()=>showAudit(filter,'trade'),kind==='trade'?'active':'')
 for(const [k,text] of Object.entries(kinds)){
  if(filter&&!counts[k]&&kind!==k)continue
  btn(tabs,text+' '+counts[k],()=>showAudit(filter,k),k===kind?'active':'')
 }
 const advice={bypass:tr('quest.theStandardRouteUsesPrerequisite'),review:tr('quest.theseRoutesLackEvidenceThey'),
 conflict:tr('quest.theSameInputMayMatch'),
 cycle:tr('quest.expectedNetGainOverOne'),ratio:tr('quest.inputsAreNormalizedShownRecipes',audit.threshold),scenario:tr('quest.usesTheMachinesAndInputs'),ignored:tr('quest.localChoicesAffectOnlyThis')}
 if(kind==='trade')return showTrades(head,trades,query,indirect)
 el('p',head,advice[kind])
 const trial=audit.conflictImpact
 if(kind==='conflict'&&trial?.counts){
  const c=trial.counts
  el('p',head,tr('quest.testedIdenticalInputsTestedPartial',c.CONFIRMED||0,c.PARTIAL||0,c.MATCHED||0,c.UNVERIFIED||0))
  const risk=trial.firstSource
  if(risk){
   el('p',head,tr('quest.firstSourceCheckDirectOutputs'))
   const trades=risk.tradeCoverage
   if(trades)el('p',head,tr('quest.tradeSamplingRegisteredUniqueOffers',trades.incomplete?tr('quest.incomplete'):'',trades.listings,trades.offers,trades.maps,trades.failed))
   if(risk.error)el('p',head,risk.error,'qWarn')
   for(const [key,title] of [['high',tr('findings.highRisk')],['review',tr('findings.unverified')],['retained',tr('findings.stillReachableInTrial')]]){
    const box=el('details',head)
    el('summary',box,tr('quest.entries',title,risk.counts[key]||0))
    for(const [item,entry] of Object.entries(risk.items)){
     if(entry.status!==key)continue
     const link=resourceRow(box,item)
     el('code',link,item)
     for(const offer of entry.evidence?.trades||[]){
      const tier=offer.merchant==='minecraft:wandering_trader'?tr('quest.pool'):tr('quest.levelLabel')
      const costs=offer.costs.map(([id,n])=>label(id)+' × '+n).join(' + ')
      el('code',link,offer.merchant+' · '+tier+offer.tier+' · '+costs+' → '+label(item)+' × '+offer.result[1])
     }
     for(const drop of Object.values(entry.evidence?.selfDrops||{}))el('code',link,drop.note)
     if(entry.reasons.length)el('code',link,entry.reasons.join(' · '))
     if(key==='high')el('code',link,tr('quest.noneOfTheTestedRecipes'))
     btn(box,tr('quest.viewRelatedConflicts'),()=>{processFilter.value='';input.value=item;renderRows();list.scrollIntoView()},'entry')
    }
   }
  }
  if(trial.channels){
   const channelBox=el('details',head)
   el('summary',channelBox,tr('quest.manualMachineAndVanillaCrafter'))
   for(const [k,title] of [['manual',tr('quest.defaultCraftingTableMatch')],['machine',tr('quest.machineProcessing')],['crafter',tr('quest.vanillaCrafterLabel')]]){
    const ch=trial.channels[k]
    el('p',channelBox,tr('quest.identicalInputsTestedInputMatches',title,ch.counts.CONFIRMED||0,ch.counts.MATCHED||0,ch.counts.UNVERIFIED||0))
    if(ch.lost)el('p',channelBox,tr('quest.lostSourcesInIndependentTrial',ch.lost.length))
    if(ch.error)el('p',channelBox,ch.error,'qWarn')
   }
   el('p',channelBox,tr('quest.trialsAreIndependentAndCannot'))
   if(trial.selectors?.length)el('p',channelBox,tr('quest.recipeSelectorDetected',trial.selectors.join(tr('common.listSeparator'))))
  }
  const cold=trial.coldStart
  if(cold?.error)el('p',head,tr('quest.emptyBufferTrial',cold.error),'qWarn')
  if(cold?.lost){
   const box=el('details',head)
   el('summary',box,tr('quest.machineEmptyBufferTrialLost',cold.lost.length))
   el('p',box,tr('quest.isForFirstSourceReview',cold.scope))
   for(const x of cold.lost){
    const entry=resourceRow(box,x)
    for(const note of cold.firstSources?.[x]?.notes||[])el('code',entry,note)
   }
  }
  if(trial.error)el('p',head,trial.error,'qWarn')
  if(trial.lost){
   const impact=el('details',head)
   el('summary',impact,tr('quest.independentTrialLostSources',trial.lost.length))
   el('p',impact,trial.scope)
   el('p',impact,tr('quest.reachableQuestConditionsMachinesDimensions',trial.before,trial.after,trial.quests.length,trial.machines.length,trial.dimensions.length))
   el('p',impact,tr('quest.dependencyCyclesAddedRemoved',trial.newGroups.length,trial.removedGroups.length))
   for(const hit of trial.quests)btn(impact,hit.title||hit.quest,()=>selectQuest(hit.quest),'entry')
   for(const x of trial.lost){
    const b=resourceRow(impact,x)
    el('code',b,(trial.causes[x]||[]).join(' · '))
   }
  }
 }
 let processFilter
 if(kind==='conflict'){
  const coverage=audit.conflicts
  if(coverage)el('p',head,tr('quest.recipesParsed',coverage.parsed,coverage.total))
  processFilter=el('select',head)
  processFilter.setAttribute('aria-label',tr('quest.filterByProcessType'))
  processFilter.add(new Option(tr('quest.allProcessTypes'),''))
  for(const domain of [...new Set(rows.filter(r=>category(r)===kind).map(r=>r.domain))].sort()){
   processFilter.add(new Option(domain+' · '+rows.filter(r=>category(r)===kind&&r.domain===domain).length,domain))
  }
  processFilter.onchange=()=>renderRows()
 }
 if(kind==='review'){
  const gate=el('select',head)
  gate.id='gateFilter';gate.setAttribute('aria-label',tr('quest.equipmentCoverage'))
  const available=rows.filter(r=>category(r)==='review')
  const known=available.filter(r=>!r.ungatedTypes.length).length
  gate.add(new Option(tr('quest.allEquipmentConditions',available.length),'all'))
  gate.add(new Option(tr('quest.modeledOrManual',known),'known'))
  gate.add(new Option(tr('quest.equipmentToReview',available.length-known),'unknown'))
  gate.value=filter?'all':gateFilter
  gate.onchange=()=>{gateFilter=gate.value;renderRows()}
 }
 if(kind==='ignored')btn(head,tr('quest.exportWhitelistJson'),downloadRules,'exportRules')
 const input=el('input',head);input.placeholder=tr('quest.filterQuestsItemsOrRecipe');input.value=query
 const list=el('div',side)
 function renderRows(){
  list.replaceChildren()
  auditPage.query=input.value
  const term=input.value.trim().toLowerCase()
  const gate=$('gateFilter')?.value||'all'
  const shown=rows.filter(r=>category(r)===kind&&(!processFilter?.value||r.domain===processFilter.value)&&(gate==='all'||(gate==='unknown')===Boolean(r.ungatedTypes?.length))&&[r.id,r.item,...terms(r.item),r.quest,r.parent,r.quest?questTitle(r.quest):'',...r.recipes,...(r.kind==='conflict'?[r.domain,...r.inputs.flatMap(x=>x?[x,...terms(x)]:[]),...(r.process?r.process.results.flat():r.outputs).flatMap(([x])=>[x,...terms(x)])]:[]),...(r.reviewReasons||[]),...(r.sources||[]),r.scenario].join(' ').toLowerCase().includes(term))
  if(!shown.length)el('section',list,tr('quest.noResultsForTheseFilters'))
  for(const r of shown){
   const card=el('details',list,null,'auditItem')
   const top=el('summary',card)
   const badge=r.kind==='conflict'?(r.overlap==='exact'?tr('findings.identical'):tr('findings.partialOverlap')):r.factor?'× '+Number(r.factor.toPrecision(5)):r.reviewReasons?.length?tr('findings.needsReview'):kinds[r.kind]
   el('span',top,badge,'badge')
   el('b',top,r.process?[0,1].map(i=>processOutputs(r,i)).join(' / '):r.kind==='conflict'?r.outputs.map(([x,n])=>label(x)+' ×'+n).join(' / '):label(r.item))
   el('code',top,r.kind==='conflict'?r.domain:r.quest?questTitle(r.quest):r.item)
   const body=el('div',card)
   auditEvidence(body,r,selectQuest)
   if(r.rule)el('p',body,tr('quest.configuredAllowlist',r.rule.reason||tr('quest.noNote')))
   else{
    const saved=localRules[r.id]
    if(saved)el('p',body,saved.reason||tr('quest.localAllowlist'))
    const note=saved?null:el('input',body)
    if(note)note.placeholder=tr('quest.reasonForAllowlistingOptional')
    btn(body,saved?tr('quest.removeFromLocalAllowlist'):tr('quest.addToLocalAllowlist'),()=>{
     if(saved)delete localRules[r.id]
     else localRules[r.id]={id:r.id,reason:note.value.trim()||label(r.item)+' · '+kinds[r.kind]}
     try{localStorage.setItem(storedKey,JSON.stringify(localRules))}catch{}
     const scroll=side.scrollTop
     updateFlags();drawChapter();updateTransform();showAudit(filter,kind,input.value);side.scrollTop=scroll
    },'exportRules')
   }
   card.dataset.id=r.id
  }
 }
 input.oninput=renderRows;renderRows()
}
function refreshQuestLabels(){
 if(!current)return
 drawChapter()
 updateTransform()
 if(!auditPage)return showQuest()
 const {filter,kind,query}=auditPage
 const scroll=side.scrollTop,open=new Set([...side.querySelectorAll('.auditItem[open]')].map(d=>d.dataset.id))
 showAudit(filter,kind,query)
 for(const card of side.querySelectorAll('.auditItem'))card.open=open.has(card.dataset.id)
 side.scrollTop=scroll
}
function questDialog(id){
 if(!qKeys.length)return
 showScreen('quests')
 if(!id&&current)return
 const target=id||current||qr.scenarios.find(c=>book[c.rule.quest])?.rule.quest||qKeys[0]
 selectQuest(target,true)
}
function selectQuest(id,center=true,remember=true){
 if(!book[id])return
 const change=current&&book[current].chapter!==book[id].chapter
 if(remember&&current&&current!==id)historyQ.push(current)
 current=id
 $('qBack').disabled=!historyQ.length
 $('qMatches').replaceChildren();$('qQuery').value=''
 for(const b of $('qChapters').children){
  b.classList.toggle('active',b.dataset.id===book[id].chapter)
  if(b.classList.contains('active'))b.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 drawChapter();showQuest()
 if(center||change||localView||qZ<.48||innerWidth<=850)centerQuest()
 else updateTransform()
}
function chapterStart(ch){
 const keys=qKeys.filter(k=>book[k].chapter===ch)
 return keys.find(k=>!book[k].parents.some(p=>book[p]?.chapter===ch))||keys[0]
}
for(const ch of chapters){
 const keys=qKeys.filter(k=>book[k].chapter===ch)
 const b=btn($('qChapters'),qr.book.chapters[ch],()=>{localView=false;selectQuest(chapterStart(ch))})
 b.disabled=!keys.length;b.dataset.id=ch;el('small',b,keys.length)
}
function linked(k){
 if(k===current)return 'current'
 if(book[current].parents.includes(k))return 'parent'
 if(children.get(current).includes(k))return 'child'
 return ''
}
function drawChapter(){
 qw.replaceChildren();positions.clear()
 const keys=qKeys.filter(k=>book[k].chapter===book[current].chapter)
 $('qFocus').textContent=localView?tr('quest.showChapter'):tr('quest.relatedOnly')
 if(localView){
  positions.set(current,[0,0])
  for(const [col,ids] of [[-1,book[current].parents],[1,children.get(current)]]){
   const valid=ids.filter(k=>book[k]&&k!==current)
   valid.forEach((k,i)=>positions.set(k,[col*248,(i-(valid.length-1)/2)*106]))
  }
 }else{
  keys.forEach((k,i)=>{
   const q=book[k]
   positions.set(k,[(q.x??(i%8))*202,(q.y??Math.floor(i/8))*110])
  })
 }
 const pts=[...positions.values()],xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
 bounds=[Math.min(...xs)-95,Math.min(...ys)-52,Math.max(...xs)+95,Math.max(...ys)+52]
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 qw.append(svg)
 const colors=['#9bb4ad','#3977ab','#09866d']
 svg.innerHTML='<defs>'+colors.map((c,i)=>'<marker id="qArrow'+i+'" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path fill="'+c+'" d="M0 0L7 3.5L0 7Z"/></marker>').join('')+'</defs>'
 const edges=[]
 for(const [id,[x,y]] of positions){
  for(const p of book[id].parents){
   if(!positions.has(p)||id===p)continue
   const [u,v]=positions.get(p),dx=x-u,dy=y-v
   const t=1/Math.max(Math.abs(dx)/84,Math.abs(dy)/38)
   if(t>=.5)continue
   const color=id===current?1:p===current?2:0
   const line=document.createElementNS(svg.namespaceURI,'line')
   for(const [key,val] of Object.entries({x1:u+dx*t,y1:v+dy*t,x2:x-dx*t,y2:y-dy*t,stroke:colors[color],'stroke-width':color?3:1.6,'marker-end':'url(#qArrow'+color+')'}))line.setAttribute(key,val)
   edges.push([color,line])
  }
  const b=btn(qw,'',()=>selectQuest(id,false),'qnode '+linked(id)+(flagged.has(id)?' flag':''))
  const q=book[id],items=questItems(q),title=q.title||items[0]||id
  b.style.left=(x-84)+'px';b.style.top=(y-38)+'px';b.dataset.id=id
  b.title=[title,...items,id].join(' · ')
  b.setAttribute('aria-label',b.title)
  b.setAttribute('aria-pressed',id===current)
  itemIcon(b,q.tasks.find(t=>t.item)?.members?.[0]||q.tasks.find(t=>t.item)?.item)
  el('strong',b,title)
  const sub=q.title?items.join(' · '):q.tasks.length>1?tr('quest.total',q.tasks.length,items.slice(1).join(tr('common.listSeparator'))):(q.tasks[0]?.item||id)
  el('span',b,q.chapter!==book[current].chapter?tr('quest.otherChapter',chapterName(id)):sub)
 }
 for(const [,e] of edges.sort((a,b)=>a[0]-b[0]))svg.append(e)
 $('qInfo').textContent=tr('quest.questsDependencies',positions.size,edges.length)
}
function updateTransform(){
 if(!bounds)return
 qw.style.transform='translate('+qX+'px,'+qY+'px) scale('+qZ+')'
 qw.classList.toggle('tiny',qZ<.35)
 $('qScale').textContent=Math.round(qZ*100)+'%'
 const [l,t,r,b]=bounds,m=$('qMini'),ctx=m.getContext('2d')
 const s=Math.min(300/(r-l),208/(b-t)),ox=162-(l+r)*s/2,oy=116-(t+b)*s/2
 mini={s,ox,oy}
 ctx.clearRect(0,0,324,232)
 for(const [k,[x,y]] of positions){
  ctx.fillStyle=k===current?'#ec8136':linked(k)?'#09866d':'#9bb7b0'
  const size=k===current?12:6
  ctx.fillRect(x*s+ox-size/2,y*s+oy-size/2,size,size)
 }
 ctx.strokeStyle='#114e43';ctx.lineWidth=3
 ctx.strokeRect(ox-qX*s/qZ,oy-qY*s/qZ,qc.clientWidth*s/qZ,qc.clientHeight*s/qZ)
}
function centerQuest(){
 if(!current)return
 const [x,y]=positions.get(current)
 qZ=Math.max(.81,Math.min(1.08,qc.clientWidth/820,qc.clientHeight/460))
 qX=qc.clientWidth/2-x*qZ;qY=(qc.clientHeight-42)/2-y*qZ;updateTransform()
}
function fitChapter(){
 const [l,t,r,b]=bounds
 qZ=Math.min(1.1,(qc.clientWidth-20)/(r-l),(qc.clientHeight-65)/(b-t))
 qX=qc.clientWidth/2-(l+r)*qZ/2;qY=(qc.clientHeight-45)/2-(t+b)*qZ/2
 updateTransform()
}
function scaleQuest(f,cx=qc.clientWidth/2,cy=qc.clientHeight/2){
 const next=Math.max(.04,Math.min(2.4,qZ*f))
 qX=cx-(cx-qX)*next/qZ;qY=cy-(cy-qY)*next/qZ;qZ=next;updateTransform()
}
$('qMini').onclick=e=>{
 const {s,ox,oy}=mini,rect=e.target.getBoundingClientRect()
 qX=qc.clientWidth/2-((e.clientX-rect.left)*324/rect.width-ox)*qZ/s
 qY=qc.clientHeight/2-((e.clientY-rect.top)*232/rect.height-oy)*qZ/s
 updateTransform()
}
$('qCenter').onclick=centerQuest
$('qFit').onclick=()=>{localView=false;drawChapter();fitChapter()}
$('qFocus').onclick=()=>{localView=!localView;drawChapter();localView?fitChapter():centerQuest()}
$('qPlus').onclick=()=>scaleQuest(1.3)
$('qMinus').onclick=()=>scaleQuest(1/1.3)
$('qBack').onclick=()=>{if(historyQ.length)selectQuest(historyQ.pop(),true,false)}
qc.onwheel=e=>{e.preventDefault();const rect=qc.getBoundingClientRect();scaleQuest(e.deltaY<0?1.15:1/1.15,e.clientX-rect.left,e.clientY-rect.top)}
let drag=null
qc.onpointerdown=e=>{
 if(e.target.closest('#qTools,#qMini'))return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:qX,top:qY}
}
qc.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||!e.buttons)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(Math.abs(dx)+Math.abs(dy)<5&&!qc.hasPointerCapture(e.pointerId))return
 qc.setPointerCapture(e.pointerId);qX=drag.left+dx;qY=drag.top+dy;updateTransform()
}
qc.onpointerup=qc.onpointercancel=()=>drag=null
let questWidth,questHeight
new ResizeObserver(()=>{
 if(current&&questWidth){
  qX+=(qc.clientWidth-questWidth)/2
  qY+=(qc.clientHeight-questHeight)/2
  updateTransform()
 }
 questWidth=qc.clientWidth;questHeight=qc.clientHeight
}).observe(qc)
function showQuest(){
 auditPage=null
 const id=current,q=book[id]
 side.replaceChildren();side.scrollTop=0
 const head=el('section',side)
 el('h2',head,questTitle(id));el('code',head,id)
 el('p',head,chapterName(id))
 if(audit?.stats.tradeChecks?.some(r=>r.quest===id)||audit?.stats.indirectTrades?.some(r=>r.quest===id||r.parent===id))btn(head,tr('quest.checkTradeRequirements'),()=>showAudit(id,'trade'),'entry')
 if(flagged.has(id))btn(head,tr('quest.viewBypassLeads'),()=>showAlerts(id),'qWarn')
 else if(audit?.review?.some(r=>r.quest===id&&!localRules[r.id]))btn(head,tr('quest.viewRoutesNeedingReview'),()=>showAudit(id,'review'),'entry')
 el('h3',side,tr('quest.questRequirements',q.tasks.length))
 for(const t of q.tasks){
  if(t.type==='dimension'&&qr.dimensions?.[t.value]){
   const rule=qr.dimensions[t.value],panel=el('section',side)
   el('strong',panel,tr('quest.dimensionRequirementsWithCount',dimensionName(t.value)))
   el('code',panel,t.value)
   for(const options of rule.requirements)el('p',panel,tr('quest.requires',options.map(requirementName).join(' / ')))
   if(rule.biomes?.length)el('p',panel,tr('quest.biomesParsedMatchedMobsWith',rule.biomes.length,rule.automatic.length))
   el('p',panel,rule.mobs.length?tr('quest.configuredMobs',rule.mobs.map(mobLabel).join(tr('common.listSeparator'))):tr('quest.mobSpawnsNotConfiguredYet'))
   continue
  }
  if(!t.item){el('section',side,t.value||t.type);continue}
  const b=btn(side,label(t.item)+' × '+t.count,null,'entry')
  bindPreview(b,t.item,{members:t.item.startsWith('#')?t.members:null})
  el('small',b,t.reachable?tr('findings.reachableInGraph'):tr('resource.noRouteFound'))
  el('code',b,t.item)
  if(t.components)el('code',b,JSON.stringify(t.components))
 }
 if(q.rewards.length){
  el('h3',side,tr('quest.itemRewards'))
  for(const r of q.rewards)if(r.item)bindPreview(btn(side,named(r.item)+' × '+r.count,null,'entry'),r.item)
 }
 for(const [title,ids] of [[tr('quest.prerequisites'),q.parents],[tr('quest.nextQuests'),children.get(id)]]){
  el('h3',side,title+' · '+ids.length)
  for(const k of ids){
   const b=btn(side,questTitle(k),()=>selectQuest(k),'entry')
   b.disabled=!book[k];el('code',b,(book[k]?.chapter!==q.chapter?chapterName(k)+' · ':'')+k)
  }
 }
}
function showAlerts(filter){
 if(audit)return showAudit(filter)
 side.replaceChildren();side.scrollTop=0
 btn(side,tr('quest.questDetails'),showQuest,'entry')
 const head=el('section',side)
 el('h2',head,tr('quest.checkBypasses'))
 el('p',head,tr('quest.questsDependencyOrRuleIssues',qKeys.length,qr.issues.length,qr.unmapped.length))
 for(const [key,c] of Object.entries(checks)){
  const main=!filter||c.rule.quest===filter
  const leads=c.leads.filter(l=>!filter||l.quest===filter)
  if(!main&&!leads.length)continue
  el('h3',side,c.rule.name)
  if(main){
   btn(side,tr('quest.locateQuestWithCount',questTitle(c.rule.quest)),()=>selectQuest(c.rule.quest),'entry')
   for(const hit of c.hits){
    const b=resourceRow(side,hit.item,{view:key,title:(hit.exact?tr('quest.candidateQuestItem'):tr('quest.substitute'))+' · '+label(hit.item),rid:hit.path[hit.item].recipe})
    el('code',b,hit.item);el('code',b,hit.path[hit.item].recipe)
    if(Object.keys(hit.tagSteps).length)el('span',b,tr('quest.tagOutputCheckTheActual'),'qWarn')
   }
   if(!c.hits.length)el('section',side,tr('quest.noBypassFoundUnderThe'))
  }
  if(leads.length){
   const fold=el('details',side);fold.open=Boolean(filter)
   el('summary',fold,tr('quest.crossQuestOrderLeads',leads.length),'entry')
   for(const l of leads)resourceRow(fold,l.item,{title:questTitle(l.quest)+' / '+named(l.item),rid:c.available[l.item],view:key})
  }
 }
}
$('qAlerts').onclick=()=>showAlerts()
const qq=$('qQuery'),matchesQ=$('qMatches')
qq.oninput=()=>{
 matchesQ.replaceChildren()
 const term=qq.value.trim().toLowerCase()
 if(!term)return
 for(const k of qKeys){
  const q=book[k]
  if(![chapterName(k),k,questTitle(k),...[...q.tasks,...q.rewards].flatMap(t=>t.item?terms(t.item):[])].join(' ').toLowerCase().includes(term))continue
  const b=btn(matchesQ,questTitle(k),()=>{qq.blur();selectQuest(k)},'entry')
  el('code',b,chapterName(k)+' · '+k)
 }
 if(!matchesQ.childElementCount)el('section',matchesQ,tr('quest.noMatchingQuests'))
}
qq.onkeydown=e=>{
 if(e.key==='Enter')matchesQ.querySelector('button')?.click()
 if(e.key==='Escape'&&qq.value){e.preventDefault();qq.value='';matchesQ.replaceChildren()}
}
document.addEventListener('click',e=>{if(!e.target.closest('#qSearch'))matchesQ.replaceChildren()})
