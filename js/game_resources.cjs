// A separate Node process keeps the file/ZIP and model resolver identical to
// the browser version. Input is a list of local files, never a script or URL.
const fs=require('node:fs')
const {inflateRawSync}=require('node:zlib')
const {assetTypes}=require('../recipe_graph/reporting/vocabulary.json')
const typeNames=Object.fromEntries(['zh_cn','en_us'].map(lang=>{
 const messages=require(`../web/i18n/${lang}.json`)
 return [lang,Object.fromEntries(Object.entries(assetTypes).map(([key,title])=>[key,messages[title]]))]
}))
const {load,wanted}=require('../web/asset_index.js')((input,size)=>inflateRawSync(input,{maxOutputLength:Math.max(1,size)}),typeNames)

async function run(){
 const {files,version,data}=JSON.parse(fs.readFileSync(0,'utf8'))
 for(const file of files)file.blob=await fs.openAsBlob(file.local)
 const result=await load(files,wanted(data),version)
 process.stdout.write(JSON.stringify(result))
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
