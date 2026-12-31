import {type Paper,day,iso,clean,merge,key} from "./feed"
type Work=Record<string,any>
const secure=(s:unknown)=>typeof s==='string'&&s.startsWith('https://')?s:undefined
function terms(q:string){return q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(w=>!['the','of','and','for','in','on','a'].includes(w))||[]}
function abstractOf(inv:Record<string,number[]>|null){
 if(!inv)return ""
 const words:string[]=[]
 for(const [word,positions] of Object.entries(inv))for(const pos of positions)if(pos>=0&&pos<3000)words[pos]=word
 return clean(words.join(" "),8000)
}
function crossDate(w:Work){
 const parts=(w['published-online']||w.published||w.issued)?.['date-parts']?.[0]
 return parts?.[0]?[parts[0],String(parts[1]||1).padStart(2,'0'),String(parts[2]||1).padStart(2,'0')].join('-'):''
}
export function normalise(rows:Work[],topic:string,alex:boolean,now:number):Paper[]{
 const keys=terms(topic)
 return rows.flatMap((w,i)=>{
  const title=clean(alex?w.title:w.title?.[0],1200)
  if(!title||!key(title)||/^(withdrawn|retract(ed|ion)|correction|erratum|corrigendum|editorial:|front matter)/i.test(title)||w.is_retracted)return []
  const doi=String(w.doi||w.DOI||"").replace(/^https?:\/\/(dx\.)?doi.org\//i,'').toLowerCase()
  const url=doi.startsWith("10.")?"https://doi.org/"+doi:secure(w.primary_location?.landing_page_url)||secure(w.id)
  const date=alex?w.publication_date:crossDate(w)
  if(!url||!date||!Number.isFinite(Date.parse(date))||date>iso(now))return []
  const authors=(alex?w.authorships:w.author)?.map((a:Work)=>alex?a.author?.display_name:[a.given,a.family].filter(Boolean).join(" ")||a.name).filter(Boolean)||[]
  const venue=clean(alex?w.primary_location?.source?.display_name:w['container-title']?.[0]||w.publisher)
  const abstract=alex?abstractOf(w.abstract_inverted_index):clean(w.abstract,8000)
  const count=alex?w.cited_by_count:w['is-referenced-by-count']
  const hit=(text:string)=>keys.filter(word=>text.toLowerCase().includes(word)).length/Math.max(1,keys.length)
  const match=Math.max(hit(title),hit(abstract)*.68)
  if(!alex&&match<.5)return []
  return [{title,url,id:(doi||url).slice(0,500),date,authors:clean(authors.join(", "),2000),venue,citations:typeof count==="number"?count:null,abstract,topics:[topic],source:alex?"OpenAlex":"Crossref",pdf:secure(w.best_oa_location?.pdf_url)||secure(w.primary_location?.pdf_url),relevance:.45*(1-i/Math.max(1,rows.length))+.55*match}]
 })
}
async function request(topic:string,days:number,alex:boolean,now:number,signal:AbortSignal){
 const end=iso(now),start=days?iso(now-days*day):""
 const url=new URL(alex?"https://api.openalex.org/works":"https://api.crossref.org/works")
 if(alex){
  url.searchParams.set("search",topic)
  url.searchParams.set("filter","is_retracted:false,type:article|preprint|review,until_publication_date:"+end+(days?",from_publication_date:"+start:""))
  url.searchParams.set("per_page","30")
  url.searchParams.set("select","id,title,doi,publication_date,cited_by_count,primary_location,best_oa_location,authorships,abstract_inverted_index")
 }else{
  url.searchParams.set("query.title",topic)
  url.searchParams.set("rows","25")
  url.searchParams.set("filter","type:journal-article,type:proceedings-article,type:posted-content,until-pub-date:"+end+(days?",from-pub-date:"+start:""))
  url.searchParams.set("select","title,DOI,author,published,published-online,container-title,is-referenced-by-count,abstract,publisher")
 }
 const res=await fetch(url,{signal,headers:{Accept:"application/json"}})
 if(!res.ok)throw Error("Index unavailable")
 const data:Work=await res.json()
 const rows=alex?data.results:data.message?.items
 if(!Array.isArray(rows))throw Error("Missing results")
 return normalise(rows,topic,alex,now)
}
export async function lookup(topic:string,days:number,signal:AbortSignal){
 const now=Date.now()
 async function batch(d:number){
  try{return await request(topic,d,true,now,AbortSignal.any([signal,AbortSignal.timeout(5500)]))}
  catch{if(signal.aborted)throw Error("Stopped")
   return request(topic,d,false,now,AbortSignal.any([signal,AbortSignal.timeout(6500)]))}
 }
 const result=await Promise.allSettled([batch(days),...(days===0||days>90?[batch(90)]:[])])
 if(result.every(r=>r.status==="rejected"))throw Error("Unavailable")
 return merge(result.flatMap(r=>r.status==="fulfilled"?r.value:[]))
}
