// Additional evidence from the same analysis, kept separate from CI verdicts.
function evidenceSections(box,kind){
 const h=data.health||{}
 const jump=(parent,id,title)=>resourceRow(parent,id,{title})
 function section(title,open=false){
  const panel=el('details',box,null,'evidenceSection')
  el('summary',panel,title)
  panel.open=open
  return panel
 }
 if(kind==='world'){
  const probe=data.questReport?.serverProbe
  if(probe?.result){
   const p=section(tr('evidence.serverInteractionTests'),true)
   const result=probe.result
   for(const group of display().probes||[]){
    const samples=el('details',p)
    el('summary',samples,group.title)
    displayRows(samples,group.rows)
   }
   if(probe.loot&&probe.targets)el('p',p,tr('evidence.itemsCheckedLootTablesDirect',probe.targets.length,probe.loot.checked,probe.loot.hits.length+(result.tagHits?.length||0),result.rewards?.length||0))
  }
  if(h.extensions?.length){
   const mods=section(tr('evidence.activeModExtensions',h.extensions.length))
   el('p',mods,h.extensions.join(' · '))
   displayRows(mods,display().summary)
   for(const [item,observations] of Object.entries(h.evidence?.observations||{})){
    for(const e of observations)jump(mods,item,label(item)+' · '+label(e.machine||'@dim/'+e.dimension)+' · '+e.reason)
   }
   for(const [machine,gap] of Object.entries(h.evidence?.removedMachines||{})){
    jump(mods,machine,tr('evidence.recipeRemovedLockedOutputsUnique',label(machine),Object.keys(gap.dependentOutputs).length))
   }
  }
  const src=h.specialSources
  if(src?.origin){
   const panel=section(tr('evidence.specialSources',evidenceText(src.origin)))
   if(src.unavailable)el('p',panel,tr('evidence.noValidTestRecords'),'bad')
   for(const [mob,n] of Object.entries(src.drops))el('p',panel,tr('evidence.sampledEventDropsInheritsSpawn',label(mob),n,label(src.parents[mob])))
   for(const [id,tags] of Object.entries(src.emptyTags||{})){
    const item=R[id]?.[2]?.[0]
    if(item)jump(panel,item,tr('evidence.emptyTags',label(item),tags.map(t=>'#'+t).join(tr('common.listSeparator'))))
   }
   displayRows(panel,display().special)
  }
  const events=h.interactions
  if(events?.registrations?.length){
   const probes=section(tr('evidence.kubejsBlockInteractions',events.registrations.length))
   for(const stop of events.exits||[]){
    const d=el('details',probes)
    el('summary',d,tr('evidence.interruptedCauldronInteractionsInputs',stop.inputs.length),'bad')
    el('p',d,tr('evidence.eventCancelRunsBeforeConsumption',stop.file))
    for(const item of stop.inputs)jump(d,item,label(item))
   }
   for(const entry of events.registrations){
    el('p',probes,entry.event+' · '+entry.status)
    el('code',probes,entry.file+(entry.block?' · '+entry.block:''))
   }
  }
 }else if(kind==='trial'){
  for(const result of data.questReport?.startupSearch||[]){
   const panel=section(tr('evidence.automaticStartupSearch',label(result.target),result.pool==='machines'?tr('evidence.machinesOnly'):tr('evidence.allItems')),true)
   if(result.skipped){el('p',panel,result.skipped);continue}
   el('p',panel,tr('evidence.candidatesInCycleCombinationsTried',result.candidates.length,result.tested,result.minimum?tr('evidence.minimumItemsCombinationsFound',result.minimum,result.count):tr('evidence.noMatchesWithinDepth',result.depth)))
   if(result.truncated)el('p',panel,tr('evidence.searchBudgetReachedMoreCombinations'),'bad')
   if(!result.plans.length)continue
   el('p',panel,tr('evidence.assumesAFirstCopyIs',result.examples.length))
   const toggle=el('label',panel)
   const only=el('input',toggle);only.type='checkbox';only.style.width='auto'
   el('span',toggle,tr('evidence.onlyCombinationsMeetingAllReproduction',result.missingRebuild.filter(xs=>!xs.length).length))
   const filter=el('input',panel);filter.placeholder=tr('evidence.filterMachinesItemNamesOr');filter.setAttribute('aria-label',filter.placeholder)
   const list=el('div',panel)
   function drawPlans(){
    list.replaceChildren()
    const term=filter.value.toLowerCase().trim()
    const rows=result.plans.map((ids,i)=>({ids,i})).filter(r=>(!only.checked||!result.missingRebuild[r.i].length)&&r.ids.some(x=>(label(x)+' '+x).toLowerCase().includes(term)))
    el('p',list,tr('evidence.matchingSaved',rows.length,result.plans.length))
    let shown=0
    function more(){
     for(const {ids,i} of rows.slice(shown,shown+8)){
      const d=el('details',list),example=result.examples[i]
      el('summary',d,ids.map(label).join(tr('common.listSeparator')))
      if(example)el('p',d,tr('evidence.additionalUnlocks',example.gain,example.via))
      for(const x of ids)jump(d,x,label(x)+(result.missingRebuild[i].includes(x)?tr('evidence.missingReproductionRequirements'):tr('evidence.reproductionPrerequisitesMet')))
     }
     shown+=8
     if(shown<rows.length){const b=btn(list,tr('evidence.loadMoreCombinations'),()=>{b.remove();more()},'entry')}
    }
    more()
   }
   only.onchange=filter.oninput=drawPlans;drawPlans()
  }
  if(h.jointTrials?.length){
   const panel=section(tr('evidence.jointTrial',h.jointTrials.length),true)
   el('p',panel,tr('evidence.extraUnlocksExcludeTheItems'))
   const names=xs=>xs.map(label).join(tr('common.listSeparator'))
   for(const trial of h.jointTrials){
    const d=el('details',panel)
    el('summary',d,names(trial.candidates)+' → '+label(trial.target))
    if(trial.skipped){el('p',d,trial.skipped);continue}
    el('p',d,trial.cases[0].reached?tr('evidence.alreadyReachable'):trial.minimal.length?tr('evidence.minimalCombinations',trial.minimal.map(names).join(tr('common.or'))):tr('evidence.noCombinationUnlockedTheGoal'))
    for(const c of trial.cases){
     const row=el('details',d)
     el('summary',row,(names(c.seeds)||tr('evidence.originalGraph'))+' · '+(c.reached?tr('status.reachable'):tr('status.unreachable'))+' · +'+c.gain)
     if(c.via)el('code',row,c.via)
     if(c.unlocked.length)el('p',row,tr('evidence.progressionGoalsUnlocked',names(c.unlocked)))
     for(const x of c.seeds){
      jump(row,x,label(x)+' · '+(c.independent.includes(x)?tr('evidence.alreadyAvailable'):c.rebuild[x].length?tr('evidence.reproductionPrerequisitesMetLabel'):tr('evidence.missingReproductionRequirementsLabel')))
      for(const rid of c.rebuild[x])el('code',row,rid)
      for(const gap of c.gaps[x]||[]){
       el('code',row,gap.recipe)
       el('p',row,tr('evidence.missing',gap.missing.map(xs=>xs.map(label).join(tr('common.or'))||tr('evidence.unresolvedSlot')).join(tr('common.listSeparator'))))
      }
     }
    }
   }
  }
  const trials=section(tr('evidence.addOneResourceAtA',(h.trials||[]).length),true)
  el('p',trials,tr('evidence.sortedByNewlyReachableNodes'))
  for(const t of h.trials||[]){
   jump(trials,t.item,label(t.item)+'　+'+t.gain+(t.rebuild.length?tr('evidence.reproducible'):tr('evidence.missingCraftingRequirements')))
   if(t.targets.length)el('p',trials,tr('evidence.unlocks',t.targets.map(label).join(tr('common.listSeparator'))))
  }
 }else if(kind==='coverage'){
  const unknown=section(tr('evidence.fluidsAndChemicalsWithUnverified',(h.unknownFluids||[]).length))
  for(const id of h.unknownFluids||[])jump(unknown,id,label(id))
  const zero=h.zeroInputDecisions
  if(zero){
   const group=section(tr('evidence.recipesWithNoInputs',Object.keys(zero.recipes).length))
   const reasons=new Map()
   for(const [rid,row] of Object.entries(zero.recipes)){
    if(!reasons.has(row.reason))reasons.set(row.reason,[])
    reasons.get(row.reason).push(rid)
   }
   el('p',group,tr('evidence.reviewCompleteStructureRequiredExplicitly',zero.counts.blocked||0,zero.counts.structure||0,zero.counts.explicit||0))
   for(const [reason,ids] of reasons){
    const d=el('details',group)
    el('summary',d,reason+' · '+ids.length)
    for(const rid of ids){
     const out=R[rid]?.[2]?.[0]
     if(out)resourceRow(d,out,{rid,caption:rid})
    }
   }
  }
  displayRows(box,display().coverage)
 }
}
function firstEvidence(d,check){
 const jump=(parent,id,title)=>resourceRow(parent,id,{title})
 for(const r of check.removed||[])el('p',d,tr('evidence.removedNoNaturalSourceAssumed',r.recipe,r.file))
 for(const example of check.trial?.examples||[])resourceRow(d,example.item,{rid:example.recipe,caption:tr('evidence.unlockedAfterAdding')})
 const records=check.sources.filter(r=>!check.containers?.some(c=>c.recipe===r.recipe))
 function source(p,r){
  if(r.blockedReason)el('p',p,r.blockedReason,'bad')
  const slot=s=>(s.machine?tr('evidence.machine'):s.tool?tr('evidence.tool'):'')+(s.choices.length>3?tr('evidence.oneOf',s.choices.length):s.choices.map(label).join(tr('common.or'))||tr('evidence.noCandidates'))
  el('p',p,(r.inactive?tr('evidence.inactive'):'')+label(r.type)+' · '+(r.missing.map(slot).join(tr('common.listSeparator'))||tr('evidence.slotsSatisfied')))
  el('code',p,r.recipe)
  if(r.origin)el('code',p,r.origin+(r.literalLines.length?tr('evidence.referencedOnLines',r.literalLines.join(tr('common.listSeparator'))):''))
  if(r.world)rawEvidence(p,r.world,tr('evidence.generationAndHarvestingConditions'))
 }
 if(records.length>3)fold(d,tr('evidence.recipeAndWorldRecords',records.length),p=>pageList(p,records,r=>source(p,r),6))
 else for(const r of records)source(d,r)
 if(check.placement)el('p',d,tr('evidence.generationLocationsConfigAndTemplate',check.placement.locations.length,check.placement.references.length))
 const scan=check.structureScan
 if(scan){
  el('p',d,tr('evidence.serverStructuresFailedBlockAnd',scan.checked,scan.failed,scan.hits.length,scan.error||!scan.checked?tr('evidence.scanIncomplete'):''))
  if(scan.hits.length)fold(d,tr('evidence.viewMatchingTemplates',scan.hits.length),p=>pageList(p,scan.hits,h=>el('code',p,h.template+' · '+(h.kind==='block'?tr('evidence.block'):tr('evidence.fixedItem')))))
 }
 if(check.confirmedSelfDrops)el('p',d,tr('evidence.lootHitsConfirmedSelfDrops',check.loot.length,check.confirmedSelfDrops))
 else if(check.selfDrops)el('p',d,tr('evidence.sameNameBlockLootTables',check.selfDrops))
 for(const trial of check.upgradeTrials||[]){
  el('p',d,tr('evidence.upgradeInPlaceAndRecover',trial.recipe?tr('evidence.inGraph'):trial.excluded||tr('evidence.referenceOnly'),trial.inputs.map(label).join(' + ')))
  for(const x of trial.missing)jump(d,x,tr('evidence.stillMissingInGraph',label(x)))
 }
 for(const trial of check.machineTrials||[]){
  const s=trial.sample, t=el('details',d)
  el('summary',t,label(s.block)+' · '+({PRODUCED:tr('evidence.targetProduced'),NO_START:tr('evidence.sampleDidNotStart'),UNVERIFIED:tr('findings.unverified')})[trial.status])
  el('p',t,s.materials.map((x,i)=>label(x)+' × '+s.amounts[i]).join(tr('common.listSeparator')))
  if(trial.controlError)el('p',t,trial.controlError,'bad')
  else if(trial.withoutChemical&&trial.status==='PRODUCED')el('p',t,tr('evidence.ranForTicksTheChemical',trial.execution.ticks))
  el('code',t,trial.error||trial.executionError||(trial.status==='NO_START'?tr('evidence.sampleRecipe',s.template):trial.execution?.id||s.template))
 }
 for(const c of check.crafts)el('p',d,label(c.chip)+' · '+(c.omit?tr('evidence.without',label(c.omit)):c.chip==='minecraft:air'?tr('evidence.emptyInputSlot'):tr('evidence.completeInputs'))+' → '+(c.result?label(c.result)+(c.count?' × '+c.count:''):tr('evidence.noMatch')))
}
