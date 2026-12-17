const assetIndex=gameAssetIndex(),assetSelection=[]
function assetMessage(code){
 return code?.startsWith('assetIndex.')?tr(code):evidenceText(code)
}
let activeAssets=embeddedAssets,assetWorker=null,assetURL=null,picking=false
function itemIcon(parent,id){
 if(!id||!activeAssets.icons)return
 const index=activeAssets.icons[id]
 if(!Number.isInteger(index))return
 const image=activeAssets.textures[index]
 if(!image)return
 const frame=document.createElement('span')
 frame.className='itemIcon';frame.setAttribute('aria-hidden','true')
 const img=document.createElement('img')
 img.alt='';img.decoding='async'
 img.onerror=()=>frame.remove()
 img.src='data:image/png;base64,'+image
 frame.append(img);parent.prepend(frame)
}
function assetsSummary(){
 const box=$('assetsSummary')
 box.replaceChildren()
 const a=activeAssets
 const n=Object.keys(a.icons||{}).length
 const version=reportData.minecraft?'Minecraft '+reportData.minecraft+' · ':''
 el('strong',box,version+(a.stats?tr('assets.matchedIcons',fmt(n),fmt(a.stats.items)):tr('assets.builtInNames')))
 if(a.stats){
  el('p',box,tr('assets.chineseNamesEnglishNamesArchives',fmt(Object.keys(a.names.zh_cn).length),fmt(Object.keys(a.names.en_us).length),a.stats.archives))
  if(!a.stats.clients&&!Object.hasOwn(a.icons,'minecraft:iron_ingot'))el('p',box,tr('assets.noMatchingVanillaClientFound'))
  for(const [cause,count] of Object.entries(a.issues||{}))el('p',box,tr('assets.skipped',count,assetMessage(cause)))
 }
 for(const b of document.querySelectorAll('.assetsOpen')){
  b.classList.toggle('loaded',!!a.stats)
  b.title=a.stats?tr('assets.gameAssetsMatchedIcons',fmt(n)):tr('assets.readItemTexturesAndNames')
 }
}
function activateAssets(extra,initial=false){
 if(extra&&extra!==embeddedAssets&&embeddedAssets.icons){
  // Keep already bundled assets when a user adds only a translation pack.
  const icons={...embeddedAssets.icons}
  for(const [id,index] of Object.entries(extra.icons))icons[id]=embeddedAssets.textures.length+index
  activeAssets={...extra,icons,textures:embeddedAssets.textures.concat(extra.textures),
   names:Object.fromEntries(['zh_cn','en_us'].map(lang=>[lang,{...embeddedAssets.names[lang],...extra.names[lang]}])),
   stats:{...extra.stats,clients:extra.stats.clients+embeddedAssets.stats.clients,archives:extra.stats.archives+embeddedAssets.stats.archives}}
 }else activeAssets=extra||embeddedAssets
 names.setAssets(activeAssets.names)
 indexTerms();assetsSummary()
 if(initial)return
 const pos=branchState()
 clearSearch()
 invalidateReport()
 render(pos)
 refreshQuestLabels()
}
function selectionUI(){
 const box=$('assetsSelection')
 box.replaceChildren()
 for(const [i,s] of assetSelection.entries()){
  const row=el('div',box)
  el('span',row,tr('assets.resourceFiles',s.title,s.files.length),'fill')
  const remove=btn(row,tr('assets.remove'),()=>{assetSelection.splice(i,1);selectionUI()})
  remove.disabled=!!assetWorker||picking
 }
 $('applyAssets').disabled=!!assetWorker||picking||!assetSelection.length
 $('saveAssets').disabled=!!assetWorker||picking||!activeAssets.stats
 $('cancelAssets').hidden=!assetWorker
 for(const key of ['chooseFolder','chooseFiles','resetAssets'])$(key).disabled=!!assetWorker||picking
}
async function pickAssets(fileList,directory){
 const files=[],objects=new Map(),indexes=[]
 const root=directory?(fileList[0]?.webkitRelativePath||'').split('/')[0]:''
 const pack=directory&&fileList.some(f=>f.webkitRelativePath===root+'/pack.mcmeta')
 for(const blob of fileList){
  let path=directory?blob.webkitRelativePath.split('/').slice(1).join('/'):blob.name
  if(['mods','patched-mods'].includes(root))path='mods/'+path
  if(root==='assets')path='assets/'+path
  if(root==='versions')path='versions/'+path
  path=path.replace(/^overrides\//,'').replace(/^patched-mods\//,'mods/')
  const explicit=!directory||pack&&path.startsWith('assets/')
  const kind=assetIndex.classify(path,explicit)
  if(kind==='client'&&path.startsWith('versions/')&&path.split('/')[1]+'.jar'!==blob.name)continue
  if(kind==='index'&&reportData.assetIndex&&blob.name!==reportData.assetIndex+'.json')continue
  if(kind==='index')indexes.push(blob)
  if(kind==='object')objects.set(path,blob)
  else if(kind)files.push({path,blob,explicit})
 }
 // A launcher has thousands of hashed audio and other files. Send only
 // the selected language objects to the worker, not the entire object store.
 for(const blob of indexes){
  if(blob.size>8*1024*1024)continue
  try{
   for(const [,path] of await assetIndex.languageObjects(blob)){
    if(objects.has(path)){files.push({path,blob:objects.get(path)});objects.delete(path)}
   }
  }catch{} // Report malformed indices with the other read issues in the worker.
 }
 $('assetsProgress').textContent=files.length?'':tr('assets.noReadableResourcesFoundChoose')
 if(files.length)assetSelection.push({title:root||(files.length===1?files[0].blob.name:tr('assets.manuallySelectedArchive')),files})
}
function stopAssetWorker(message){
 assetWorker?.terminate()
 if(assetURL)URL.revokeObjectURL(assetURL)
 assetWorker=null;assetURL=null
 $('assetsProgress').textContent=message
 selectionUI()
}
function loadSelectedAssets(){
 if(assetWorker||!assetSelection.length)return
 // Build the worker from this viewer's own resolver. File contents are
 // structured-cloned as Blobs and never evaluated or sent over the network.
 const code=`onmessage=async({data:{files,requested,version,typeNames}})=>{
  const index=(${gameAssetIndex.toString()})(undefined,typeNames)
  try{
   const result=await index.load(files,requested,version,(step,n,total)=>postMessage({step,n,total}))
   postMessage({result})
  }catch(e){postMessage({error:e.message})}
 }`
 const fail=message=>stopAssetWorker(tr('assets.readFailedTryCreatingA',message))
 try{
  assetURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  const worker=assetWorker=new Worker(assetURL)
  selectionUI()
  $('assetsProgress').textContent=tr('assets.preparingLocalAssets')
  worker.onerror=e=>fail(e.message||tr('assets.backgroundDecompressionIsUnavailableIn'))
  worker.onmessage=({data:msg})=>{
   if(assetWorker!==worker)return
   if(msg.error)return fail(assetMessage(msg.error))
   if(msg.step){
    $('assetsProgress').textContent=assetMessage(msg.step)+' · '+fmt(msg.n)+(msg.total?' / '+fmt(msg.total):'')
    return
   }
   const a=msg.result
   if(!Object.keys(a.icons).length&&!Object.values(a.names).some(v=>Object.keys(v).length)){
    const why=Object.keys(a.issues).map(assetMessage).join(tr('common.listSeparator'))
    return fail(tr('assets.noAssetsMatchedTheCurrent',why?' · '+why:''))
   }
   activateAssets(a)
   stopAssetWorker(tr('assets.assetsLoadedGraphsAndReports'))
  }
  const typeNames=Object.fromEntries(Object.entries(messages).map(([lang,m])=>[lang,
   Object.fromEntries(Object.entries(reportData.vocabulary.assetTypes).map(([key,title])=>[key,m[title]]))]))
  worker.postMessage({typeNames,files:assetSelection.flatMap(s=>s.files),requested:assetIndex.wanted(data),version:reportData.minecraft})
 }catch(e){fail(e.message)}
}
function initAssets(){
 activateAssets(embeddedAssets,true)
 selectionUI()
 const dialog=$('assetsDialog')
 for(const b of document.querySelectorAll('.assetsOpen'))b.onclick=()=>dialog.showModal()
 $('assetsClose').onclick=()=>dialog.close()
 for(const [control,input] of [['chooseFolder','gameFolder'],['chooseFiles','gameFiles']]){
  $(control).onclick=()=>$(input).click()
  $(input).onchange=async()=>{
   const files=Array.from($(input).files)
   $(input).value=''
   if(!files.length)return
   picking=true;selectionUI()
   try{await pickAssets(files,input==='gameFolder')}
   finally{picking=false;selectionUI()}
  }
 }
 $('applyAssets').onclick=loadSelectedAssets
 $('saveAssets').onclick=()=>{
  const json=JSON.stringify(activeAssets).replaceAll('<','\\u003c')
  const copy=new Blob([copyTemplate[0],json,copyTemplate[1]],{type:'text/html;charset=utf-8'})
  const download=document.createElement('a')
  const url=URL.createObjectURL(copy)
  download.href=url;download.download='index.local.html'
  download.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  $('assetsProgress').textContent=tr('assets.downloadRequestedForALocal')
 }
 $('cancelAssets').onclick=()=>stopAssetWorker(tr('assets.canceledTheSelectionWasNot'))
 $('resetAssets').onclick=()=>{
  assetSelection.length=0
  activateAssets(embeddedAssets)
  stopAssetWorker(tr('assets.assetsRestoredToTheState'))
 }
}
