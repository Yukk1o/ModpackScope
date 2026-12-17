const buildings=data.structures||{}
const portNames=translatedMap(()=>({item_input_bus:tr('structure.itemInputBus'),item_output_bus:tr('structure.itemOutputBus'),energy_input_hatch:tr('structure.energyInputHatch'),energy_output_hatch:tr('structure.energyOutputHatch'),fluid_input_hatch:tr('graph.fluidInputHatch'),fluid_output_hatch:tr('structure.fluidOutputHatch')}))
function buildingList(){
 const panel=$('options')
 panel.replaceChildren()
 $('heading').textContent=tr('structure.multiblockStructures',Object.keys(buildings).length)
 for(const [key,s] of Object.entries(buildings)){
  const id='@built/'+key
  const b=resourceRow(panel,id,{title:label(id)+' · '+s.size.join(' × '),rid:'@build/'+key})
  el('small',b,s.disabled?tr('structure.containsBedrock'):Object.hasOwn(data.views.graph,id)?tr('status.reachable'):tr('graph.missingPrerequisite'),!s.disabled&&Object.hasOwn(data.views.graph,id)?'ok':'bad')
  el('code',b,key)
 }
 $('dialog').showModal()
}
$('buildings').hidden=!Object.keys(buildings).length
$('buildings').onclick=buildingList
function showStructure(panel,key,view=mode,path=[]){
 const info=buildings[key],parts=Object.keys(info.parts)
 const slots=R['@build/'+key][1]
 const box=el('div',panel,null,'plan')
 el('h2',box,label('@built/'+key)+' · '+info.size.join(' × '))
 el('p',box,tr('structure.widthHeightDepthBlocks',Object.values(info.parts).reduce((a,b)=>a+b,0),info.source))
 if(info.disabled)el('p',box,tr('structure.theOverrideContainsBedrockSo'),'bad')
 if(info.ports)el('p',box,tr('structure.thisExampleUsesTheMinimum'))
 if(info.fluidInputRecipes?.length)el('p',box,tr('structure.fluidRecipesRequiringAnExtra',info.fluidInputRecipes.length))
 const controls=el('div',box,null,'row')
 const prev=btn(controls,'−',()=>paint(level-1))
 const title=el('strong',controls,null,'fill')
 const next=btn(controls,'＋',()=>paint(level+1))
 const grid=el('div',box,null,'floor')
 grid.style.gridTemplateColumns='repeat('+info.size[0]+',minmax(0,1fr))'
 const color=i=>'hsl('+((160+47*i)%360)+' 46% 84%)'
 const name=x=>x.startsWith('@port/')?portNames[x.slice(6)]:label(x)
 const rows=[]
 function inspect(i){
  if(rows[i].getAttribute('aria-expanded')!=='true')rows[i].click()
  rows[i].scrollIntoView({block:'nearest'})
 }
 let level=0
 function paint(y){
  level=y;prev.disabled=y===0;next.disabled=y===info.layers.length-1
  title.textContent=tr('structure.layerOfBottomToTop',y+1,info.layers.length)
  grid.replaceChildren()
  for(const x of info.layers[y].flat()){
   const i=parts.indexOf(x)
   if(!x){el('span',grid);continue}
   const cell=btn(grid,String(i+1),()=>inspect(i))
   itemIcon(cell,slots[i][0][0])
   cell.title=name(x);cell.setAttribute('aria-label',name(x));cell.style.background=color(i)
  }
 }
 paint(0)
 el('strong',box,tr('structure.buildListChecksMaterialTypes'))
 parts.forEach((x,i)=>{
  const row=btn(box,null,null,'part'),values=slots[i][0]
  rows.push(row)
  bindPreview(row,values[0]||x,{view,path,members:values.length===1?null:values})
  const n=el('b',row,i+1);n.style.background=color(i)
  const range=info.ports?.[x.slice(6)]
  el('span',row,name(x)+(range?.[1]?tr('structure.max',range[1]):''),'fill')
  el('strong',row,'× '+info.parts[x])
  if(!values.some(item=>availableIn(view,item)))el('small',row,tr('structure.missing'),'bad')
 })
 for(const tool of info.tools)resourceRow(box,tool,{title:tr('structure.formationTool',label(tool)),view,path})
}
