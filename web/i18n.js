// The interface language and item names can be selected independently.
const messages=reportData.messages
const refreshMessages=[]
const interfaceKey='modpackscope.interface'
let uiLanguage='zh_cn'
try{
 const requested=new URLSearchParams(location.search).get('lang')||localStorage.getItem(interfaceKey)
 if(Object.hasOwn(messages,requested))uiLanguage=requested
}catch{}
function tr(key,...values){
 const text=messages[uiLanguage][key]??messages.zh_cn[key]??key
 return text.replace(/\{(\d+)\}/g,(_,index)=>String(values[index]??''))
}
function translatedTerms(group,...args){
 const labels=Object.create(null)
 for(const [key,title] of Object.entries(reportData.vocabulary.groups[group]||{}))labels[key]=tr(title,...args)
 return Object.assign(labels,reportData.display?.[uiLanguage]?.terms?.[group])
}
function vocabulary(group){return localized(()=>translatedTerms(group))}
function localized(make){
 const current=make()
 refreshMessages.push(()=>Object.assign(current,make()))
 return current
}
// Translate known diagnostic labels only. Player names, quest text and raw
// recipe evidence must stay exactly as supplied by the pack.
const evidenceKeys=new Map(Object.entries(messages.zh_cn)
 .filter(([key])=>key.startsWith('diagnostic.')||key.startsWith('assetIndex.')).map(([key,value])=>[value,key]))
function evidenceText(value){
 const key=evidenceKeys.get(value)
 return key?tr(key):value
}
function localizeTemplate(){
 const root=document.documentElement
 root.lang=uiLanguage.replace('_','-')
 for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=tr(el.dataset.i18n)
 for(const attr of ['placeholder','title','aria-label']){
  const key='data-i18n-'+attr
  for(const el of document.querySelectorAll('['+key+']'))el.setAttribute(attr,tr(el.getAttribute(key)))
 }
 document.title=tr('app.title')+' · '+data.pack
 root.style.setProperty('--view-evidence',JSON.stringify(tr('common.viewEvidence')))
 for(const id of ['report','graphHeader','questHeader']){
  const host=$(id)
  let button=host.querySelector('.languageSwitch')
  if(!button){
   button=document.createElement('button')
   button.className='languageSwitch'
   host.append(button)
   button.onclick=()=>changeLanguage(uiLanguage==='zh_cn'?'en_us':'zh_cn')
  }
  button.textContent=tr('app.nextLanguage')
  button.title=tr('app.switchLanguage')
  button.setAttribute('aria-label',button.title)
 }
}
function changeLanguage(lang){
 if(!Object.hasOwn(messages,lang)||lang===uiLanguage)return
 uiLanguage=lang
 try{localStorage.setItem(interfaceKey,lang)}catch{}
 const state=branchState(),scroll=reportMain.scrollTop
 const section=reportPages.get(activeReport)?.body
 const query=section?.querySelector('.reportSearch')?.value
 const filters=[...section?.querySelectorAll('.findingTools select')||[]].map(el=>el.selectedIndex)
 const opened=new Set([...section?.querySelectorAll('.finding[open]')||[]].map(d=>d.dataset.id))
 localizeTemplate()
 for(const refresh of refreshMessages)refresh()
 for(const option of $('view').options)option.text=modes[option.value]||option.value
 clearSearch()
 updateFlags()
 if(activeScreen==='quests'&&questReturn==='report')$('qExit').textContent=tr('report.backToReport')
 $('qMatches').replaceChildren()
 refreshQuestLabels()
 assetsSummary()
 render(state)
 initReport(true)
 invalidateReport()
 if(activeScreen==='report'){
  const body=reportPages.get(activeReport).body,filter=body.querySelector('.reportSearch')
  body.querySelectorAll('.findingTools select').forEach((el,i)=>{
   if(filters[i]>0&&el.options.length>filters[i])el.selectedIndex=filters[i]
  })
  if(filter&&(query||filters.some(Boolean))){filter.value=query||'';filter.oninput()}
  for(const row of body.querySelectorAll('.finding'))if(opened.has(row.dataset.id))row.open=true
  reportMain.scrollTop=scroll
 }
}
