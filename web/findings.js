function rawEvidence(box,entry,title=tr('findings.viewRawEvidence')){
 fold(box,title,d=>el('pre',d,JSON.stringify(entry,null,2)),'rawEvidence')
}
function recipeEvidence(box,rid,caption,view='graph'){
 const item=R[rid]?.[2]?.[0]
 if(!item){el('code',box,rid);return}
 const row=resourceRow(box,item,{rid,caption:caption||processName(R[rid][0]),view})
 el('code',row,rid)
}
function findingList(box,rows,{placeholder=tr('findings.searchNameOrRecipe'),empty=tr('findings.nothingToReview'),limit=14,facet=''}={}){
 if(!rows.length){reportIntro(box,empty);return}
 const head=el('div',box,null,'findingTools')
 const input=el('input',head,null,'reportSearch')
 input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder)
 const cats=new Map(),states=new Map()
 for(const row of rows){
  if(row.category)cats.set(row.category,(cats.get(row.category)||0)+1)
  if(row.state)states.set(row.state,(states.get(row.state)||0)+1)
  row.search=[row.title,row.note,row.id,row.badge,row.category,row.state,...(row.words||[])].join(' ').toLowerCase()
 }
 let select
 if(cats.size>1){
  select=el('select',head)
  select.setAttribute('aria-label',tr('findings.filterCategory'))
  select.add(new Option(tr('findings.allCategories'),''))
  for(const [name,count] of cats)select.add(new Option(name+' · '+count,name))
 }
 let state
 if(facet&&states.size){
  state=el('select',head)
  state.setAttribute('aria-label',tr('findings.filterBy',facet))
  state.add(new Option(tr('findings.all',facet),''))
  for(const [name,count] of states)state.add(new Option(name+' · '+count,name))
 }
 const text=el('small',head);text.setAttribute('role','status')
 const list=el('div',box,null,'findings')
 function filter(){
  const q=input.value.toLowerCase().trim()
  const found=rows.filter(r=>(!select?.value||r.category===select.value)&&(!state?.value||r.state===state.value)&&r.search.includes(q))
  text.textContent=fmt(found.length)+' / '+fmt(rows.length)
  list.replaceChildren()
  if(!found.length)noteBox(list,tr('findings.noMatchesTryADifferent'))
  pageList(list,found,r=>{
   const d=fold(list,'',r.draw,'finding')
   d.dataset.id=r.id
   const line=d.firstElementChild
   const title=el('span',line,null,'findingTitle')
   if(r.item)itemIcon(title,r.item)
   el('b',title,r.title)
   if(r.note)el('small',title,r.note)
   const badges=el('span',line,null,'findingBadges')
   if(blocking.has(r.id))statusPill(badges,tr('report.blocking'),'danger')
   if(r.state)statusPill(badges,r.state,r.stateTone)
   if(r.badge||r.category)statusPill(badges,r.badge||r.category,r.tone)
  },limit)
 }
 if(select)select.onchange=filter
 if(state)state.onchange=filter
 input.oninput=filter;filter()
}
function reportCycles(box){
 reportIntro(box,tr('findings.groupedByRequiredPrerequisitesA'))
 const changes=gate?.cycles
 if(changes?.baseline)noteBox(box,tr('findings.cycleComparisonAddedRetainedRemoved',changes.baseline,changes.added.length,changes.retained.length,changes.removed.length,changes.waived.length))
 const rows=cycles.map(r=>{
  const members=qr.cycleMembers?.[r.id]||[]
  const delta=changeFor(r.id)
  const title=label(r.item)
  const added=gate?.trend?.baseline&&gate.trend.changes.dependency.added.includes(r.id)
  return {id:r.id,item:r.item,title,category:blocking.has(r.id)?tr('findings.blockingTheGate'):added?tr('findings.newInThisRun'):tr('findings.otherCycles'),
   badge:tr('findings.nodes',(added?tr('findings.newCheckId'):'')+members.length),
   note:delta.length?tr('findings.groupSize',delta[0].before,delta[0].after,evidenceText(r.verification)):evidenceText(r.verification),
   words:[...members.flatMap(terms),...r.steps.map(s=>s.recipe),...delta.flatMap(c=>c.removed.flatMap(terms))],
   draw:d=>{
    el('code',d,r.id+' · '+r.item)
    for(const c of delta)cycleChanges(d,c)
    sectionHeading(d,tr('findings.sampleDependencyChain'),r.steps.length)
    cycleSteps(d,r.steps)
    for(const loop of r.requiredLoops||[]){
     fold(d,tr('findings.selectedStartSteps',label(loop.anchor),loop.steps.length),p=>cycleSteps(p,loop.steps))
    }
    for(const [id,why] of Object.entries(r.runtimeDifferences||{}))noteBox(d,id+' · '+why,'warn')
    fold(d,tr('findings.resourcesInGroup',members.length),p=>resourceList(p,members))
    const probes=members.filter(x=>qr.firstCopy?.[x])
    if(probes.length)fold(d,tr('findings.existingFirstSourceChecks',probes.length),p=>pageList(p,probes,x=>fold(p,label(x),b=>firstDetail(b,x,qr.firstCopy[x]))))
    if(r.recipeDetails)rawEvidence(d,r.recipeDetails,tr('findings.recipeOriginsAndInputSlots'))
   }}
 })
 for(const r of gate?.questCycles||[])rows.push({id:r.id,title:questTitle(r.item),category:tr('findings.questCycle'),
  note:r.path.map(questTitle).join(' → '),words:r.path,draw:d=>{
   for(const k of r.path)btn(d,questTitle(k),()=>questDialog(k),'entry')
  }})
 rows.sort((a,b)=>Number(blocking.has(b.id))-Number(blocking.has(a.id)))
 findingList(box,rows,{placeholder:tr('findings.searchMembersRemovedItemsRecipes'),empty:qr?.cycleGate?tr('findings.noRequiredDependencyCyclesFound'):tr('findings.noCycleCheckImported')})
 const short=health.closedCycles||[]
 if(short.length)fold(box,tr('findings.reviewShortMachineLoops',short.length),d=>{
  reportIntro(d,tr('findings.everyKnownRecipeInThis'))
  resourceList(d,short)
 },'evidenceSection')
}
function cycleSteps(box,steps){
 const list=el('ol',box,null,'routeSteps')
 for(const s of steps){
  const li=el('li',list)
  const options=s.choices||[s.input]
  const detail=tr('findings.requires',label(s.output),options.slice(0,3).map(label).join(tr('common.or')),options.length>3?tr('branch.inTotal',options.length):'')
  const row=resourceRow(li,s.output,{title:detail,rid:s.recipe,caption:s.machine?tr('resource.machineRequired'):R[s.recipe]?processName(R[s.recipe][0]):''})
  el('code',row,s.recipe)
  if(s.origin)el('code',row,s.origin)
  if(s.review?.alternatives.length){
   const review=s.review
   el('p',li,tr('findings.ofActiveRecipesDoNot',review.total,review.alternatives.length,label(s.input)))
   for(const xs of review.shared)el('p',li,tr('findings.sharedGap',xs.slice(0,3).map(label).join(tr('common.or')),xs.length>3?tr('branch.inTotal',xs.length):''))
   fold(li,tr('findings.viewTheseRecipes'),p=>pageList(p,review.alternatives,id=>recipeEvidence(p,id)))
  }
 }
}
function cycleChanges(box,c){
 const details=el('div',box,null,'changePanel')
 el('b',details,tr('findings.cycleSizeNodesAddedRemoved',c.before,c.after,c.added.length,c.removed.length))
 if(c.removedReachable){
  el('p',details,tr('findings.afterLeavingTheGroupReachable',c.removedReachable.length,c.removedUnreachable.length,c.removedUnknown.length))
 }
 for(const [k,title] of [['added',tr('findings.newNodes')],['removedReachable',tr('findings.reachableAfterRemoval')],['removedUnreachable',tr('findings.stillUnreachableAfterRemoval')],['removedUnknown',tr('findings.noRecordAfterRemoval')],...(!c.removedReachable?[['removed',tr('findings.removedNodes')]]:[])]){
  if(c[k]?.length)fold(details,title+' · '+c[k].length,p=>resourceList(p,c[k]))
 }
 for(const [k,title] of [['recipesAdded',tr('findings.addedRecipeLinks')],['recipesRemoved',tr('findings.removedRecipeLinks')],['slotsChanged',tr('findings.changesToRequiredSlots')]]){
  if(c[k]?.length)fold(details,title+' · '+c[k].length,p=>pageList(p,c[k],([x,rid])=>{
   if(R[rid])resourceRow(p,x,{rid,caption:rid})
   else el('code',p,label(x)+' · '+rid)
  }))
 }
 if(c.sameSlotCandidates?.length)rawEvidence(details,c.sameSlotCandidates,tr('findings.candidateRecipesWithTheSame'))
}
function reportTargets(box){
 reportIntro(box,tr('findings.theStandardGraphUsesLenient'))
 if(!targets.length)noteBox(box,tr('findings.noProgressionGoalsInThis'))
 for(const [id,ok] of targets){
  const row=resourceRow(box,id,{caption:ok?tr('findings.reachableInStandardGraph'):tr('findings.noSourceDerived')})
  if(!ok)row.classList.add('unavailable')
  el('code',row,id)
 }
 if(cfg){
  sectionHeading(box,tr('graph.dropComparison'))
  reportIntro(box,tr('findings.eachStageIsComputedBefore'))
  for(const [stage,title] of [['early',tr('findings.earlyGame')],['full',tr('findings.allStages')]]){
   const lost=data.lost[stage]
   const keys=['before','after','clean'].map(k=>stage+k)
   const d=fold(box,tr('findings.lostReachabilityForResources',title,lost.length),p=>{
    el('p',p,tr('findings.totalReachable',keys.map(k=>fmt(Object.keys(data.views[k]).length)).join(' → ')))
    for(const x of data.disabled)el('p',p,tr('findings.remove',mobLabel(x.mob),label(x.item)))
    for(const item of cfg.targets||[]){
     resourceRow(p,item,{view:stage+'after',caption:keys.map(k=>availableIn(k,item)?tr('status.reachable'):tr('status.unreachable')).join(' → ')})
    }
    if(lost.length)resourceList(p,lost,stage+'after')
   },'evidenceSection')
   d.open=true
  }
 }
}
function firstBranches(parent,id,path=[]){
 const branches=qr.firstCopy?.[id]?.sources?.filter(r=>!r.inactive&&r.missing.length)||[]
 if(!branches.length)return
 if(path.includes(id)){el('small',parent,tr('findings.backToRepeatedExpansionStops',label(id)));return}
 fold(parent,tr('findings.traceRoutesMissingPrerequisites',label(id),branches.length),p=>{
  pageList(p,branches,r=>{
   const card=el('div',p,null,'probeBranch')
   recipeEvidence(card,r.recipe)
   function choice(box,x,caption){
    const check=qr.firstCopy?.[x]
    resourceRow(box,x,{caption:[caption,evidenceText(check?.sourceScan?.label)].filter(Boolean).join(' · ')})
    if(check)firstBranches(box,x,[...path,id])
   }
   for(const s of r.missing){
    const title=tr('findings.slot',s.slot,s.machine?tr('findings.machine'):s.tool?tr('findings.tool'):id.startsWith('@dim/')?tr('findings.dimensionEntry'):tr('resource.input'))
    if(!s.choices.length)el('p',card,tr('findings.noCandidatesFor',title,(s.raw||[]).join(tr('common.listSeparator'))),'bad')
    else if(s.choices.length===1)choice(card,s.choices[0],title)
    else fold(card,tr('findings.oneOf',title,s.choices.length),list=>pageList(list,s.choices,x=>choice(list,x)))
   }
  },6)
 },'probeBranches')
}
function firstAccess(parent,steps){
 for(const step of steps||[]){
  const dim='@dim/'+step.dimension
  resourceRow(parent,dim,{caption:step.start?tr('graph.startingDimension'):step.reachable?tr('findings.entryReachable'):tr('findings.entryLocked')})
  if(!step.start&&!step.requires.length&&!step.alternatives.length)el('p',parent,tr('findings.theConditionsForReachingThis'))
  for(const x of step.requires.filter(x=>!x.startsWith('@dim/')))resourceRow(parent,x,{caption:step.missing.includes(x)?tr('findings.missingForEntry'):tr('findings.entryRequirementMet')})
  for(const choice of step.alternatives)fold(parent,tr('findings.entryNeedsOneOf',choice.choices.length,choice.satisfied?tr('findings.met'):tr('findings.missing')),d=>resourceList(d,choice.choices))
  if(step.note)el('p',parent,step.note)
 }
}
function firstContainers(parent,rows,access){
 if(!rows?.length)return
 const groups=new Map()
 for(const r of rows){
  const key=[r.dimension,r.structure,...r.chain,r.pending||''].join('|')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 const grouped=[...groups.values()].sort((a,b)=>Number(!!a[0].pending)-Number(!!b[0].pending))
 sectionHeading(parent,tr('findings.structureContainersAndAccess'),grouped.length)
 const filter=grouped.length>6?el('input',parent,null,'inlineFilter'):null
 const list=el('div',parent,null,'probeContainers')
 function display(items){
  const r=items[0],dim='@dim/'+r.dimension
  const state=r.pending?tr('findings.unverifiedLead'):r.dimensionReachable?tr('findings.entryReachableChanceDrop'):tr('findings.dimensionPrerequisitesMissing')
  fold(list,`${label(dim)} · ${state} · ${r.structure}`,p=>{
   el('code',p,r.chain.join(' → '))
   el('p',p,r.pending||tr('findings.chunkGenerationAndOpeningContainers',r.verified?tr('findings.structureSetsBiomesAndLoot'):tr('findings.staticStructureAndLootTable')))
   if(r.placementNote)el('p',p,r.placementNote)
   if(access?.[r.dimension])firstAccess(p,access[r.dimension])
   else{
    resourceRow(p,dim,{caption:tr('findings.enterDimension')})
    for(const x of r.requires)resourceRow(p,x,{caption:r.missing.includes(x)?tr('findings.missingForEntry'):tr('findings.entryRequirementMet')})
    if(r.note)el('p',p,r.note)
   }
   if(r.recipe)recipeEvidence(p,r.recipe,tr('findings.structureContainer'))
   rawEvidence(p,items,tr('findings.reviewStructureSetsTemplatesAnd',items.length))
  },'probeBranches')
 }
 function refresh(){
  list.replaceChildren()
  const q=filter?.value.trim().toLowerCase()
  const found=q?grouped.filter(items=>{
   const r=items[0]
   const ids=(access?.[r.dimension]||[]).flatMap(s=>[...s.requires,...s.alternatives.flatMap(c=>c.choices)])
   return [r.dimension,r.structure,...r.chain,...items.map(x=>x.template),...['@dim/'+r.dimension,...ids].flatMap(terms)]
    .join(' ').toLowerCase().includes(q)
  }):grouped
  if(!found.length)el('p',list,tr('findings.noMatchingStructureContainers'))
  pageList(list,found,display,6)
 }
 if(filter){
  filter.type='search'
  filter.placeholder=tr('findings.filterByDimensionStructureLoot')
  filter.setAttribute('aria-label',filter.placeholder)
  filter.oninput=refresh
 }
 refresh()
}
function firstDetail(d,id,check){
 const scan=check.sourceScan
 if(scan?.coverageLabel){
  const info=scan.coverage===scan.status?'':` · ${evidenceText(scan.label)}`
  noteBox(d,tr('findings.lootTablesAndTemplates',evidenceText(scan.coverageLabel),info,scan.supplemented?tr('findings.sameRunIndexLookup'):''))
 }
 if(check.scanPath?.length>1){
  const roles={machine:tr('findings.machine'),tool:tr('findings.tool'),input:tr('resource.input'),travel:tr('findings.dimensionEntry')}
  fold(d,tr('findings.traceForThisRun',check.scanPath.map(s=>label(s.item)).join(' → ')),p=>{
   el('p',p,tr('findings.oneShortestTraceIsShown'))
   for(const s of check.scanPath){
    resourceRow(p,s.item,{caption:s.depth?tr('findings.roleAndSlot',roles[s.role]||tr('findings.prerequisite'),s.slot):tr('findings.start')})
    if(s.recipe)el('code',p,s.recipe)
   }
  },'probeBranches')
 }
 resourceRow(d,id,{title:tr('findings.traceSourcesFor',label(id))})
 firstBranches(d,id)
 firstContainers(d,check.containers,check.access)
 for(const gate of check.mobGates||[]){
  fold(d,tr('findings.mobSpawning',label(gate.dimension),gate.reachable?tr('findings.entryReachableLabel'):tr('findings.entryStillUnreachable')),p=>{
   const steps=check.access?.[gate.dimension.replace(/^@dim\//,'')]
   if(steps)firstAccess(p,steps)
   else for(const x of gate.missing)resourceRow(p,x,{caption:tr('findings.missingForEntry')})
  },'probeBranches')
 }
 for(const x of check.commonMissing||[])resourceRow(d,x,{caption:tr('findings.sharedMissingInput')})
 for(const xs of check.commonChoices||[])fold(d,tr('findings.sharedMissingSlotOneOf',xs.length),p=>pageList(p,xs,x=>resourceRow(p,x)))
 if(check.machineChoices?.length>1)fold(d,tr('findings.allRoutesLackEquipmentAt'),p=>pageList(p,check.machineChoices,x=>resourceRow(p,x)))
 if(check.upstreamProbes?.length)fold(d,tr('findings.sharedUpstreamPrerequisite',check.upstreamProbes.length),p=>resourceList(p,check.upstreamProbes))
 firstEvidence(d,check)
 for(const [key,title] of [['rewards',tr('findings.questRewards')],['mobs',tr('findings.mobDrops')],['loot',tr('findings.lootTables')],['trades',tr('findings.trades')]]){
  if(check[key]?.length)rawEvidence(d,check[key],title+' · '+check[key].length)
 }
}
function reportFirst(box){
 reportIntro(box,tr('findings.cyclesAndMissingPrerequisitesTrigger'))
 const cov=qr?.scanCoverage
 if(cov){
  const actual=cov.hasServer?cov:paired?.pairedScans?.static
  metrics(box,[
   actual?[tr('findings.cycleItemCoverage'),`${actual.targeted} / ${actual.cycleItems}`,tr('findings.sameServerRunMissingItems',actual.missing.length)]:
    [tr('findings.cycleItems'),cov.cycleItems,tr('findings.staticGraphNoLinkedServer')],
   [tr('findings.automaticChecks'),cov.automatic,tr('findings.maxDepthIndexLookups',cov.maxDepth,cov.supplemented?.length||0)],
   [tr('findings.conditionalSources'),cov.cycleStatusCounts?.CONDITIONAL||0,tr('findings.withinActiveCyclesCheckAccess')],
   [tr('findings.observedBlockers'),cov.statusCounts?.BLOCKED||0,tr('findings.allFirstSourcesTestedOperations')]
  ])
  if(cov.indexWarning)noteBox(box,cov.indexWarning,'warn')
  if(cov.lootErrors||cov.structureErrors)noteBox(box,tr('findings.readFailuresLootTablesStructure',cov.lootErrors,cov.structureErrors),'warn')
  if(!cov.hasServer&&actual)noteBox(box,tr('findings.thisGraphUsesStaticEvidence'))
  if(actual?.missing.length)fold(box,tr('findings.unscannedCycleItems',actual.missing.length),p=>resourceList(p,actual.missing),'evidenceSection')
  if(cov.supplemented?.length)fold(box,tr('findings.serverIndexLookups',cov.supplemented.length),p=>resourceList(p,cov.supplemented),'evidenceSection')
 }
 for(const [key,a] of Object.entries(qr?.assumptions||{})){
  const name=key==='removedRoots'?tr('findings.removeDefaultSourcesForOutputs',a.count):tr('findings.testDisablingRecipesWithUnknown',a.count)
  fold(box,tr('findings.lostSourcesDelayedStagesQuest',name,a.lost,a.delayed,a.tasks.length),p=>{
   noteBox(p,key==='removedRoots'?tr('findings.theDefaultSourceIsRemoved'):tr('findings.thisSensitivityTestDoesNot'))
   for(const t of a.tasks){
    resourceRow(p,t.witnesses[0],{title:(t.title&&t.title!==t.item?t.title:t.quest)+' · '+label(t.item),caption:t.after==null?tr('findings.lostSource'):tr('findings.stage',t.before,t.after)})
    if(t.path?.length>1)el('p',p,tr('findings.priorDependencyExample',t.path.map(label).join(' → ')))
   }
   if(a.types)rawEvidence(p,a.types,tr('findings.activeRecipeTypesWithUnknown'))
  })
 }
 const upgrades=health.upgradeTrials||[]
 if(upgrades.length)noteBox(box,tr('findings.inPlaceUpgradeTrialsTested',upgrades.length,upgrades.filter(r=>r.verified).length))
 const names={UNRESOLVED:tr('findings.unverified'),ESCAPABLE:tr('findings.reachableInGraph'),UNSUPPORTED:tr('findings.sourceNotCovered'),BLOCKED:tr('findings.knownRoutesBlocked')}
 findingList(box,firstCopies.map(([id,r])=>({
  id,item:id,title:label(id),note:id,category:r.removed?.length?tr('status.removed'):r.upgradeTrials?.length?tr('findings.inPlaceUpgrade'):names[r.status]||r.status,
  state:evidenceText(r.sourceScan?.label),stateTone:r.sourceScan?.status==='BLOCKED'?'danger':['INCOMPLETE','UNSCANNED'].includes(r.sourceScan?.status)?'warn':'',
  badge:names[r.status]||r.status,words:[...terms(id),r.sourceScan?.coverageLabel,evidenceText(r.sourceScan?.coverageLabel),r.sourceScan?.status,...r.sources.map(v=>v.recipe),...(r.removed||[]).map(v=>v.recipe),...r.commonMissing.flatMap(terms),
    ...(r.containers||[]).flatMap(b=>[b.structure,b.table,b.dimension,...b.requires])],
  draw:d=>firstDetail(d,id,r)
 })),{empty:tr('findings.noFirstSourceChecksImported'),facet:tr('findings.scanOutcome'),placeholder:tr('findings.searchItemsRecipesDimensionsOr')})
}
const evidenceNames=translatedMap(()=>({empty_output:tr('findings.observedEmptyOutput'),quantity:tr('findings.quantityMismatch'),energy:tr('findings.energyMismatch'),sample_match:tr('findings.sampleMatched'),
 display:tr('findings.displayDifference'),internal_id:tr('findings.internalId'),empty_tag:tr('findings.requiredTagIsEmpty'),no_match:tr('findings.sampleDidNotMatch'),material_probe:tr('findings.materialTest'),upgrade_probe:tr('findings.upgradeTest')}))
function compareFields(box,left,right){
 const pair=el('div',box,null,'compareFields')
 for(const [k,v] of [[tr('graph.static'),left],[tr('graph.runtime'),right]]){
  const side=el('div',pair)
  el('strong',side,k)
  el('pre',side,v===undefined?tr('findings.noRecord'):JSON.stringify(v,null,2))
 }
}
function reportRuntime(box){
 const warnings=diff?.quantityWarnings||[]
 function showWarnings(){
  if(!warnings.length)return
  fold(box,tr('findings.quantityWarnings',warnings.length),d=>{
   reportIntro(d,tr('findings.declaredAndEffectiveValuesAre'))
   for(const w of warnings){
    el('p',d,quantityText(w))
    recipeEvidence(d,w.id)
   }
  },'evidenceSection')
 }
 if(diff?.status!=='compared'){
  noteBox(box,diff?.message||tr('findings.thisExportHasNoRuntime'))
  showWarnings()
  return
 }
 reportIntro(box,tr('findings.compareServerRecordsWithStatic'))
 if(diff.stale||diff.probeWarning)noteBox(box,diff.probeWarning||tr('findings.localScriptsAreNewerThan'),'warn')
 metrics(box,[
  [tr('findings.sameIdAndContent'),diff.unchanged,tr('findings.autoIdsAligned',fmt(diff.matchedAuto.length))],
  [tr('findings.contentDiffers'),diff.changed.length,tr('findings.unverifiedWithCount',diff.unverified.length)],
  [tr('findings.onlyOnOneSide'),diff.staticOnly.length+diff.runtimeOnly.length,tr('findings.staticRuntime',diff.staticOnly.length,diff.runtimeOnly.length)],
  [tr('findings.tagDifferences'),tagsChanged.length,diff.skippedTags?.length?tr('findings.notChecked',diff.skippedTags.join(tr('common.listSeparator'))):tr('findings.comparedByRegistry')]
 ])
 const counts=diff.resolutionCounts
 if(counts)noteBox(box,tr('findings.sameIdReviewVerifiedValues',counts.value||0,counts.metadata||0,counts.sample||0,counts.blocked||0,counts.review||0))
 showWarnings()
 const rows=[]
 for(const [key,kind] of [['changed',tr('findings.contentDiffers')],['unverified',tr('findings.cannotVerify')],['staticOnly',tr('findings.staticOnly')],['runtimeOnly',tr('findings.runtimeOnly')]]){
  for(const entry of diff[key]){
   const id=entry.id||entry,info=diff.reconciliation?.[id]
   const out=R[id]?.[2]?.[0]
   const category=evidenceNames[info?.status]||kind
   rows.push({id,item:out,title:out?label(out)+' · '+(entry.fields?.join(' / ')||kind):id,
    note:display().runtimeNotes?.[id]||evidenceText(info?.note||entry.reason)||id,category,badge:kind===tr('findings.cannotVerify')?kind+' · '+category:category,
    state:evidenceText(info?.resolutionLabel),stateTone:info?.resolution==='blocked'?'danger':info?.resolution==='review'?'warn':'',
    tone:key==='unverified'?'warn':'',words:[kind,entry.origin,entry.runtimeType,...(out?terms(out):[])],
    draw:d=>{
     el('code',d,id)
     if(entry.origin)el('code',d,entry.origin)
     if(entry.reason&&entry.reason!==info?.note)el('p',d,evidenceText(entry.reason))
     if(entry.emptyRuntimeBody)noteBox(d,tr('findings.theServerEncodedAnEmpty'),'warn')
     if(info?.tested)el('p',d,tr('findings.testedCombinationsDirectMatchesSelected',info.tested,info.matched,info.selected))
     if(info?.resolution==='blocked')noteBox(d,tr('findings.theKnownProductionMethodIs'),'warn')
     for(const w of warnings.filter(w=>w.id===id))noteBox(d,quantityText(w),'warn')
     if(key==='changed')compareFields(d,entry.static,entry.runtime)
     if(info?.observation)rawEvidence(d,info.observation,tr('findings.serverObservations'))
     if(out)recipeEvidence(d,id)
     else if(!R[id])el('p',d,tr('findings.thisGraphDoesNotContain'))
     if(entry.codecError)el('code',d,entry.codecError)
    }})
  }
 }
 for(const r of tagsChanged)rows.push({id:r.kind+':'+r.name,title:'#'+r.name,category:tr('findings.tagDifferences'),note:tr('findings.addedRemoved',r.kind,r.added.length,r.removed.length),draw:d=>{
  if(r.added.length){sectionHeading(d,tr('findings.addedMembers'));resourceList(d,r.added)}
  if(r.removed.length){sectionHeading(d,tr('findings.removedMembers'));resourceList(d,r.removed)}
 }})
 sectionHeading(box,tr('findings.differenceDetails'),rows.length)
 findingList(box,rows,{placeholder:tr('findings.searchRecipesOutputsModsOr'),facet:tr('findings.verificationOutcome')})
 const templates=diff.graphSource?.materialTemplates||[]
 if(templates.length)fold(box,tr('findings.staticMaterialTemplatesUsed',templates.length),d=>{
  for(const rid of templates)recipeEvidence(d,rid)
 },'evidenceSection')
 if(diff.renumbered?.length)rawEvidence(box,diff.renumbered,tr('findings.mirroredIdSwapsOnly',diff.renumbered.length))
}
function reportPaired(box){
 if(!paired){noteBox(box,tr('findings.noComparisonBetweenStaticAnd'));return}
 const a=paired
 reportIntro(box,tr('findings.checkReachabilityChangesFirstThen'))
 for(const warning of a.warnings)noteBox(box,warning,'warn')
 metrics(box,[
  [tr('findings.reachableInStaticGraph'),a.reachable[0],tr('findings.sharedRecipes',fmt(a.sharedRecipes))],
  [tr('findings.reachableInRuntimeGraph'),a.reachable[1],tr('findings.reachableOnOneSide',a.routeChanges.length)],
  [tr('findings.staticGraphOnly'),a.staticOnly.length,tr('findings.includesSourcesRetainedOnlyIn')],
  [tr('findings.runtimeGraphOnly'),a.runtimeOnly.length,tr('findings.materialTestsUpgrades',a.runtimeOnly.filter(r=>r.evidence==='material_probe').length,a.runtimeOnly.filter(r=>r.evidence==='upgrade_probe').length)]
 ])
 noteBox(box,tr('findings.sharedRecipesInputOrOutput',a.recipeChanges.length,a.activityChanges.length,a.witnesses.length,a.witnesses.filter(w=>!w.equalAfterOrdering).length))
 if(a.pairedScans?.static){
  const scope=a.pairedScans
  noteBox(box,tr('findings.cycleItemsTargetedOnThe',scope.static.targeted,scope.static.cycleItems,scope.runtime.targeted,scope.runtime.cycleItems))
 }
 for(const g of a.cycleMembership||[]){
  fold(box,tr('findings.cycleMembershipStillUnreachableAfter',label(g.anchor),g.before,g.after,g.removedUnreachable.length),p=>{
   el('code',p,g.previous+' → '+g.current)
   if(g.reproducedWithoutUpgrades)noteBox(p,tr('findings.keepingRuntimeReachabilityFixedAnd'))
   for(const [k,title] of [['removedUnreachable',tr('findings.stillUnreachableAfterRemoval')],['removedReachable',tr('findings.reachableAfterRemoval')],['removedUnknown',tr('findings.noRecordInNewGraph')],['added',tr('findings.joinedThisGroup')]]){
    if(g[k].length)fold(p,`${title} · ${g[k].length}`,d=>resourceList(d,g[k]))
   }
  },'evidenceSection')
 }
 const rows=[]
 function add(items,category){
  for(const entry of items){
   const r=typeof entry==='string'?{id:entry}:entry
   const rid=r.recipe||r.id
   const item=r.item||R[rid]?.[2]?.[0]
   const detail=[r.side==='runtime'?tr('findings.runtimeOnly'):r.side==='static'?tr('findings.staticOnly'):'',evidenceNames[r.evidence]||r.evidence,r.source||rid].filter(Boolean).join(' · ')
   rows.push({id:r.id||item||category,item,category,title:item?label(item):r.id||category,note:detail,
    words:[item,...(item?terms(item):[]),r.recipe,r.runtimeId,...(r.recipes||[]),...(!r.item&&category===tr('findings.requiredCycle')?[...r.static||[],...r.runtime||[]].flatMap(terms):[])],
    draw:d=>{
     if(item)resourceRow(d,item,{rid:R[rid]?rid:null})
     if(rid&&!R[rid])el('code',d,rid)
     if(r.inputs?.length&&r.inputs.every(x=>typeof x==='string'))resourceList(d,r.inputs)
     if(category===tr('findings.requiredCycle')){
      for(const [name,items] of [[tr('report.staticGraph'),r.static],[tr('report.runtimeGraph'),r.runtime]])if(items)fold(d,name+' · '+items.length,p=>resourceList(p,items))
     }else if('static' in r||'runtime' in r)compareFields(d,r.static,r.runtime)
     rawEvidence(d,r)
    }})
  }
 }
 for(const [key,title] of [['routeChanges',tr('findings.reachableOnOneSideLabel')],['recipeChanges',tr('findings.inputsAndOutputs')],['activityChanges',tr('findings.recipeActivation')],
  ['staticOnly',tr('findings.staticGraphOnly')],['runtimeOnly',tr('findings.runtimeGraphOnly')],['targets',tr('findings.goalChanges')],['cycles',tr('findings.requiredCycle')],['tasks',tr('findings.questConditions')],
  ['questIssues',tr('findings.questDependencies')],['auditStatic',tr('findings.staticAuditOnly')],['auditRuntime',tr('findings.runtimeAuditOnly')],['phaseChanges',tr('findings.stageChange')],
  ['machineCycles',tr('findings.machineLoop')],['witnesses',tr('findings.preferredRoute')],['gapEvidence',tr('findings.emptySlotEvidence')],['implicitCounts',tr('findings.implicitQuantityOfOne')]])add(a[key],title)
 for(const [key,items] of Object.entries(a.worldChanges))add(items,({structures:tr('findings.multiblockStructure'),mining:tr('findings.miningAndStructures'),dimensions:tr('findings.spawnDimension'),drops:tr('findings.dropSources')})[key]||tr('findings.worldSources',key))
 findingList(box,rows)
}
function reportAudit(box,key){
 if(!audit){noteBox(box,tr('findings.noAuditDataImported'));return}
 const probeLabel={CONFIRMED:tr('findings.defaultMatch'),PARTIAL:tr('findings.testedOverlap'),MATCHED:tr('findings.machineInputMatch'),UNVERIFIED:tr('findings.unverified')}
 const status=r=>probeLabel[r.probe?.status]||(r.overlap==='exact'?tr('findings.identical'):tr('findings.partialOverlap'))
 const reviewIds=new Set(audit.review?.map(r=>r.id))
 const results=key==='conflict'?conflicts:key==='yield'?[...gains,...ratios]:questFindings
 if(key==='conflict'){
  reportIntro(box,tr('findings.theRecipesAcceptACommon'))
  const c=audit.conflicts
  if(c)metrics(box,[
   [tr('findings.identical'),c.exact,tr('findings.identicalInputs')],[tr('findings.partialOverlap'),c.partial,tr('findings.atLeastOneCommonInput')],
   [tr('findings.defaultMatch'),results.filter(r=>r.probe?.status==='CONFIRMED').length,tr('findings.testedOnServer')],
   [tr('findings.policyMatches'),c.blocking.length,tr('findings.parsed',c.parsed,c.total)]
  ])
  const risk=audit.conflictImpact?.firstSource
  if(risk)fold(box,tr('findings.firstSourceImpactEstimateHigh',risk.counts.high||0),d=>{
   reportIntro(d,tr('findings.directOutputsOnlyCountedOnce'))
   for(const [id,r] of Object.entries(risk.items)){
    resourceRow(d,id,{caption:({high:tr('findings.highRisk'),review:tr('findings.needsReview'),retained:tr('findings.stillReachableInTrial')})[r.status]})
   }
  },'evidenceSection')
 }else if(key==='yield'){
  reportIntro(box,tr('findings.roundTripsWithNetGains'))
  noteBox(box,tr('findings.roundTripGainsYieldDifferences',gains.length,ratios.length,audit.coverage.parsed,audit.coverage.total))
 }else{
  reportIntro(box,tr('findings.questOrderOffersLeadsPending'))
  noteBox(box,tr('findings.prerequisitesCheckedSkippedPendingScenario',audit.stats.testedEdges,audit.stats.skippedEdges,reviewIds.size,auditRows('scenario').length))
  if(qr.unmapped.length)fold(box,tr('findings.questItemsMissingSources',qr.unmapped.length),d=>{
   for(const row of qr.unmapped)resourceRow(d,row.item,{caption:questTitle(row.quest)})
  },'evidenceSection')
  if(qr.issues?.length)rawEvidence(box,qr.issues,tr('findings.questDependencyAndRuleIssues',qr.issues.length))
 }
 const rows=results.map(r=>{
  const category=r.kind==='conflict'?status(r):reviewIds.has(r.id)?tr('findings.needsReview'):kinds[r.kind]
  const title=r.process?[0,1].map(i=>processOutputs(r,i)).join(' / '):
   r.kind==='conflict'?r.outputs.map(([id,n])=>label(id)+' × '+n).join(' / '):label(r.item)
  const note=r.quest?questTitle(r.quest)+(r.parent?tr('findings.prerequisiteWithCount',questTitle(r.parent)):'') :
   r.domain?`${r.domain} · ${r.overlap==='exact'?tr('findings.identical'):tr('findings.partialOverlap')}`:
   r.kind==='cycle'?r.inputs.map(label).join(' → '):r.rates.join(' / ')
  const words=[...terms(r.item),...r.recipes,r.domain,r.scenario,r.parent,r.quest,...r.reviewReasons||[]]
  for(const x of r.inputs||[]){
   if(typeof x==='string')words.push(...terms(x))
   else if(x?.alts)words.push(...x.alts.flatMap(terms))
  }
  return {id:r.id,item:r.item,title,note,category,badge:category+(r.factor?' × '+Number(r.factor.toPrecision(5)):''),
   tone:reviewIds.has(r.id)||r.probe?.status==='UNVERIFIED'?'warn':'',words,draw:d=>{
    auditEvidence(d,r,id=>questDialog(id))
    if(r.verification)el('p',d,evidenceText(r.verification))
    if(r.probe)rawEvidence(d,r.probe,tr('findings.viewProbeSamples'))
    if(qKeys.length)btn(d,tr('findings.reviewInQuestGraphAnd'),()=>{
     questDialog(r.quest&&book[r.quest]?r.quest:qKeys[0])
     gateFilter='all'
     showAudit(null,localRules[r.id]?'ignored':reviewIds.has(r.id)?'review':r.kind,r.id)
     const card=side.querySelector('.auditItem')
     if(card){card.open=true;card.scrollIntoView({block:'start'})}
    },'reviewLink')
   }}
 })
 const priority=r=>blocking.has(r.id)?-2:r.category===tr('findings.defaultMatch')?-1:0
 rows.sort((a,b)=>priority(a)-priority(b))
 findingList(box,rows,{placeholder:tr('findings.searchQuestsInputsOutputsProcesses')})
 if(key==='quest'&&audit.ignored?.length)fold(box,tr('findings.configuredAllowlist',audit.ignored.length),d=>{
  for(const r of audit.ignored)resourceRow(d,r.item,{caption:r.rule?.reason||r.id})
 },'evidenceSection')
}
function reportCoverage(box){
 const c=reportData.coverage
 reportIntro(box,tr('findings.coverageSeparatesPartiallyParsedRecipes'))
 for(const [title,reference] of [[tr('findings.gateBaseline'),gate?.trend],[tr('findings.previousCompletedRun'),gate?.cycles]]){
  const delta=reference?.coverage
  if(!delta)continue
  const name=title+' · '+reference.baseline
  if(delta.warning){noteBox(box,name+' · '+delta.warning);continue}
  fold(box,tr('findings.partiallyParsedRecords',name,delta.before,delta.total),p=>{
   noteBox(p,tr('findings.changesAreForReviewAn'))
   if(delta.types.length)rawEvidence(p,delta.types,tr('findings.recipeTypesWithCountChanges',delta.types.length))
   if(!delta.details)noteBox(p,tr('findings.thisOlderReferenceContainsType'))
   for(const [kind,r] of Object.entries(delta.details||{})){
    const label={issues:tr('findings.partiallyParsedRecipes'),inputs:tr('findings.inputSlotsWithNoCandidates'),machines:tr('findings.activeRecipesWithUnknownMachines')}[kind]
    el('p',p,tr('findings.addedRemovedChanged',label,r.before,r.total,r.added.length,r.removed.length,r.changed.length))
    for(const [key,text] of [['added',tr('report.added')],['removed',tr('report.removed')],['changed',tr('findings.changed')]]){
     if(r[key].length)fold(p,text+' · '+r[key].length,d=>pageList(d,r[key],entry=>{
      const row=(entry.after||entry)[0]
      recipeEvidence(d,row.id,row.slot?tr('findings.slotNumber',row.slot):row.type)
      rawEvidence(d,entry,tr('findings.viewCoverageChanges'))
     }))
    }
   }
  })
 }
 if(c){
  metrics(box,[
   [tr('findings.rawRecords'),c.inputRecords,tr('findings.recognized',fmt(c.recognizedRecords))],
   [tr('findings.partiallyParsed'),c.issues.length,tr('findings.acrossTypes',Object.keys(c.issuesByType).length)],
   [tr('findings.inputSlotsWithNoCandidates'),gaps.length,tr('findings.priorityChecks',gaps.filter(r=>r.gap.triage==='review').length)],
   [tr('findings.unresolvedTags'),Object.keys(c.unresolvedTags).length,tr('findings.uniqueTagNames')]
  ])
 }else noteBox(box,tr('findings.fullNormalizationCoverageWasNot'))
 const rows=gaps.map(({id,index,gap:g})=>{
  const item=R[id]?.[2]?.[0]
  return {id,item,title:tr('findings.unresolvedSlotTitle',item?label(item):id,index,evidenceText(g.label)),category:evidenceText(g.triageLabel)||tr('findings.priorityReview'),
   note:id,words:g.tags.map(t=>t.tag),draw:d=>{
    if(g.explanation)el('p',d,g.explanation)
    for(const t of g.tags)el('code',d,t.tag+' · '+(t.count===null?tr('graph.missingFromSnapshot'):tr('findings.members',t.count)))
    recipeEvidence(d,id)
    if(g.relatedRecipe)recipeEvidence(d,g.relatedRecipe,tr('findings.relatedRecipes'))
    rawEvidence(d,g)
   }}
 })
 if(c){
  for(const [name,count] of Object.entries(c.unresolvedTags)){
   rows.push({id:name,title:'#'+name,category:tr('findings.unresolvedTags'),note:tr('findings.referencedTimes',count),draw:d=>{
    for(const g of gaps)if(g.gap.tags.some(t=>t.tag==='#'+name))recipeEvidence(d,g.id)
    if(!d.childElementCount)el('p',d,tr('findings.noEmptyInputSlotsAre'))
   }})
  }
  for(const [type,n] of Object.entries(c.issuesByType)){
   const problems=c.issues.filter(r=>r.type===type)
   rows.push({id:type,title:tr('report.records',processName(type),n),note:type,category:tr('findings.partiallyParsed'),words:problems.map(r=>r.id),
    draw:d=>pageList(d,problems,r=>{
     el('p',d,r.reason==='NO_OUTPUT'?tr('findings.unrecognizedOutput'):r.reason)
     recipeEvidence(d,r.id)
     if(r.keys)el('code',d,tr('findings.field',r.keys.join(tr('common.listSeparator'))))
    })})
  }
 }
 findingList(box,rows,{placeholder:tr('findings.searchSlotsTagsModsRecipe')})
 evidenceSections(box,'coverage')
}
function reportWorld(box){
 reportIntro(box,tr('findings.worldSourcesIncludeDimensionsMining'))
 if(reportData.drops){
  const n=pendingDrops.length
  noteBox(box,tr('findings.pendingMobDrops',n,reportData.drops.strict?tr('findings.strictDropCheckRan'):tr('findings.strictDropCheckNotRun')),dropBlock?'warn':'')
  for(const row of pendingDrops)resourceRow(box,row.item,{caption:row.entities.map(mobLabel).join(tr('common.listSeparator'))+' → '+row.targets.map(label).join(tr('common.listSeparator'))})
 }
 evidenceSections(box,'world')
 sectionHeading(box,tr('findings.miningAndExploration'))
 const rows=[]
 for(const [id,m] of Object.entries(data.mining.sources||{})){
  const item=R[id]?.[2]?.[0]
  if(!item)continue
  rows.push({id,item,title:label(item),note:label('@dim/'+m.dimension)+' · '+m.block,words:[...terms(item),m.dimension,...Object.keys(m.sources||{})],
   category:id.startsWith('@salvage/')?tr('findings.structuresAndExploration'):tr('findings.naturalMining'),draw:d=>{
    recipeEvidence(d,id)
    for(const [k,v] of Object.entries(m.sources||{}))el('code',d,k+(v?' · '+v:''))
    if(m.conditions?.length)el('p',d,m.conditions.join(tr('common.listSeparator')))
   }})
 }
 findingList(box,rows,{placeholder:tr('findings.searchItemsStructuresSpawnLocations')})
}
function reportTrials(box){
 reportIntro(box,tr('findings.addAResourceInA'))
 evidenceSections(box,'trial')
}
