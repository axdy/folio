import Parser from "rss-parser"
import {readFile, writeFile} from "node:fs/promises"
import {pathToFileURL} from "node:url"

const parser = new Parser()
const clean = value => String(value || "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim()
export async function parse(xml,topic){
  const feed = await parser.parseString(xml)
  return feed.items.flatMap(item=>{
    const url = item.link?.trim()
    const date = Date.parse(item.isoDate || item.pubDate || feed.lastBuildDate || feed.pubDate)
    if(!item.title || !/^https?:\/\//i.test(url) || !Number.isFinite(date))return []
    const code = url.match(/^https?:\/\/arxiv\.org\/abs\/([\d.]+)(?:v\d+)?$/i)?.[1]
    return [{
      id:code ? "10.48550/arxiv."+code : url, url, title:clean(item.title),
      date:new Date(date).toISOString().slice(0,10), authors:clean(item.creator || item.author),
      venue:clean(feed.title),source:"RSS · "+clean(feed.title),topics:[topic],
      abstract:clean(item.contentSnippet || item.content || item.summary).replace(/^arXiv:.*?Abstract:\s*/,"").slice(0,8000),
      citations:null,relevance:0.8,...(code ? {pdf:"https://arxiv.org/pdf/"+code} : {})
    }]
  })
}

export function combine(previous, fresh, topic){
  const records = new Map()
  for(const paper of [...previous.filter(p=>p.topics[0]===topic),...fresh])records.set(paper.id,paper)
  return [...records.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100)
}

async function refresh(){
  const feeds = JSON.parse(await readFile("feeds.json","utf8"))
  const previous = JSON.parse(await readFile("dist/papers.json","utf8").catch(e=>{
    if(e.code==="ENOENT")return "[]"
    throw e
  }))
  const output=[]
  for(const topic of new Set(feeds.map(f=>f.topic))){
    const fresh=[]
    for(const feed of feeds.filter(f=>f.topic===topic)){
      try{
        const r=await fetch(feed.url,{signal:AbortSignal.timeout(20000)})
        if(!r.ok)throw Error(String(r.status))
        const papers=await parse(await r.text(),topic)
        console.log(feed.url,papers.length)
        fresh.push(...papers)
      }catch(e){console.warn("::warning::Unable to refresh",feed.url,e.message)}
    }
    output.push(...combine(previous,fresh,topic))
  }
  if(!output.length)throw Error("No RSS papers available")
  await writeFile("dist/papers.json",JSON.stringify(output))
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)await refresh()
