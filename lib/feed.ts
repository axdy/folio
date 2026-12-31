import {weight,topicName} from "./interests"
export type Interest={name:string,star:boolean,rating?:number}
export type Paper={id:string,title:string,url:string,authors:string,venue:string,date:string,citations:number|null,topics:string[],source:string,relevance:number,abstract:string,pdf?:string}
export type Profile={topics:Interest[],saved:Paper[],hidden:string[]}
export const day=86400000
export function iso(t:number){return new Date(t).toISOString().slice(0,10)}
export function clean(s:unknown,max=500){
 return String(s||"").replace(/<[^>]*>/g," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim().slice(0,max)
}
export const key=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
export function merge(input:Paper[]){
 const byId=new Map<string,Paper>(),byTitle=new Map<string,Paper>()
 const result:Paper[]=[]
 for(const p of input){
  const name=key(p.title)
  const found=byId.get(p.id)||(name.length>22?byTitle.get(name):undefined)
  if(!found){const record={...p};byId.set(p.id,record);byTitle.set(name,record);result.push(record)}
  else{
   found.topics=Array.from(new Set([...found.topics,...p.topics]))
   found.relevance=Math.max(found.relevance,p.relevance)
   found.abstract ||= p.abstract
   found.pdf ||= p.pdf
   if((p.citations??-1)>(found.citations??-1)){found.citations=p.citations;found.source=p.source}
  }
 }
 return result
}
export function score(p:Paper,profile:Profile,now:number){
 const full=p.title+" "+p.abstract
 const days=Math.max(0,(now-Date.parse(p.date))/day)
 const ratings=new Map(profile.topics.map(t=>[t.name,weight(t)]))
 let rating=Math.max(0,...p.topics.map(t=>ratings.get(t)??0))
 // A generic wireless search can retrieve AI applications. Respect the more specific preference.
 const aiRadio=p.topics.includes(topicName(10))&&/\b(deep learning|neural (network|receiver)|machine learning|reinforcement learning|artificial intelligence|AI[- ]based)\b/i.test(full)
 const specificHardware=/\b(RFSoC|FPGA|ASIC|accelerator|on-chip|testbed|prototype)\b/i.test(full)
 if(aiRadio&&!specificHardware&&p.topics.every(t=>[topicName(10),topicName(11)].includes(t)))rating=ratings.get(topicName(11))??rating
 const flags:string[]=[]
 const label=(yes:boolean,name:string)=>{if(yes)flags.push(name);return yes}
 const theory=label(/\b(theorem|proof|provably|prove[sd]?|asymptotic|lower bound|upper bound|optimality|complexity bound|convergence guarantee|mathematical analysis)\b/i.test(full),"Theory")
 const system=label(/\b(prototype|testbed|hardware implementation|deployed|implement(?:ed|ation) on|on-board|on-chip|end.to.end|real.time|over.the.air|measured|demonstrat\w*|fabricated)\b/i.test(full),"System evidence")
 const synthesis=label(/\b(survey|systematic review|meta.analysis|tutorial|comprehensive review)\b/i.test(full),"Survey")
 const critical=label(/\b(re.assess\w*|revisit\w*|replicat\w*|fail(?:s|ure)?|limitations|negative results|counterexample|does not outperform|no significant|reproducibility|pitfalls|benchmark\w*)\b/i.test(full),"Benchmark or critique")
 const release=label(/\b(open.source|publicly available|github\.com|code is available|we release|open hardware)\b/i.test(full),"Open resources")
 const architecture=label(/\b(new|novel|first|introduce\w*|propos\w*|rethink\w*|alternative|redesign\w*)\b.{0,60}\b(architectur\w*|paradigm|algorithm|framework|method|accelerator|design|approach|model)\b/i.test(full),"Design proposal")
 const gains=[...full.matchAll(/(\d+(?:\.\d+)?)\s*(%|[×x]|-fold)(?=.{0,42}\b(faster|increase\w*|lower|higher|gain|throughput|speedup|reduc\w*|better|efficien\w*|improv\w*|accelerat\w*|less|over baseline)\b)/gi)].map(m=>m[2]==="%"?+m[1]:100*(+m[1]-1))
 for(const m of full.matchAll(/\b(speedup|improv\w*|outperform\w*|gain|reduc\w*|throughput|increase\w*)\b[^0-9.;]{0,31}(\d+(?:\.\d+)?)\s*(%|[×x]|-fold)/gi))gains.push(m[3]==="%"?+m[2]:100*(+m[2]-1))
 const magnitude=Math.max(0,...gains)
 const major=label(magnitude>=50,"Large reported gain")
 const small=label(magnitude>0&&magnitude<=5&&!theory&&!critical&&!synthesis&&!release,"Small reported gain")
 const affinity=profile.saved.filter(v=>v.id!==p.id&&v.topics.some(t=>p.topics.includes(t))).length
 const match=rating*4+Math.min(10,p.relevance*8+Math.min(2,affinity))
 const contribution=Math.min(25,Number(architecture)*8+Number(theory||system)*9+Number(critical||synthesis)*14+Number(release)*5+Number(major)*8)
 const advance=major?15:magnitude>5?7:theory||system||synthesis||critical?10:architecture?6:0
 const support=theory||system||synthesis||critical?10:0
 const cited=Math.min(10,10*Math.log1p((p.citations||0)/Math.max(1,days/365))/Math.log(101))
 const recent=5/(1+days/180)
 const openness=release?5:0
 const penalty=small?26:0
 const total=match+contribution+advance+support+cited+recent+openness-penalty
 return {total,match,recent,cited,flags,contribution,advance,support,openness,penalty,core:rating===5,rating}
}
export function rank(list:Paper[],profile:Profile,now:number,mix=true){
 const sorted=list.map(p=>({p,s:score(p,profile,now)})).sort((a,b)=>b.s.total-a.s.total||b.p.date.localeCompare(a.p.date)||a.p.title.localeCompare(b.p.title))
 if(!mix)return sorted.map(x=>x.p)
 function varied(core:boolean){
  const pending=sorted.filter(x=>x.s.core===core)
  const result:Paper[]=[],used=new Map<string,number>()
  while(pending.length){
   let best=0,max=-Infinity
   pending.forEach(({p,s},i)=>{
    const adjusted=s.total-9*(used.get(p.topics[0])||0)
    if(adjusted>max){max=adjusted;best=i}
   })
   const {p}=pending.splice(best,1)[0]
   result.push(p);used.set(p.topics[0],(used.get(p.topics[0])||0)+1)
  }
  return result
 }
 const main=varied(true),discover=varied(false)
 const result:Paper[]=[]
 for(let i=0;i<Math.max(main.length,discover.length);i++){
  if(main[i])result.push(main[i])
  if(discover[i])result.push(discover[i])
 }
 return result
}
