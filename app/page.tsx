"use client"
import {useState,useRef,useEffect,useMemo} from "react"
import {Bookmark,Search,SlidersHorizontal,Layers,ChevronDown,RefreshCw,CalendarDays,Clock3,ChartNoAxesColumn,Plus,X,Check,MoreHorizontal,Copy,EyeOff,Info,Sparkles,Quote,BookOpen,FileText,Undo2} from "lucide-react"
import {score,rank,day,merge,type Paper,type Interest,type Profile} from "@/lib/feed"
import {lookup} from "@/lib/retrieve"
import {plan,active,weight,outside,queryFor} from "@/lib/interests"
import {initial,samples} from "@/lib/starter"
const periods=[[0,"All time"],[7,"Past week"],[30,"Past month"],[90,"Past 3 months"],[365,"Past year"],[1825,"Past 5 years"]] as const
const sorts=["For you","Newest","Most cited"]
const base={topics:initial,saved:[],hidden:[]}
const fallback=(topics:Interest[])=>samples.map(p=>({...p,topics:p.topics.filter(t=>topics.some(x=>x.name===t&&weight(x)>0))})).filter(p=>p.topics.length)
function date(value:string){return new Date(value).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})}
function short(authors:string){
 const names=authors.split(", ")
 return names.length>3?names.slice(0,2).join(", ")+" et al.":authors
}
const cache=new Map<string,Paper[]>()
const cacheTimes=new Map<string,number>()
async function getPapers(topic:string,days:number,refresh:boolean,signal:AbortSignal){
 const key=topic+"|"+days
 if(!refresh&&cache.has(key)&&Date.now()-(cacheTimes.get(key)||0)<3600000)return cache.get(key)!
 const papers=await lookup(topic,days,signal)
 cache.set(key,papers);cacheTimes.set(key,Date.now())
 return papers
}
export default function Page(){
 const [profile,update]=useState<Profile>(base),[ready,setReady]=useState(false),[allTopics,expandTopics]=useState(false),[offline,setOffline]=useState(false)
 const [rssError,setRssError]=useState(false)
 const [papers,setPapers]=useState<Paper[]>(samples),[busy,setBusy]=useState(true),[failed,setFailed]=useState<string[]>([])
 const [saved,setSaved]=useState(false),[topic,setTopic]=useState(""),[sort,setSort]=useState(0),[days,setDays]=useState(0),[q,search]=useState(""),[limit,more]=useState(20)
 const [open,setOpen]=useState(""),[menu,setMenu]=useState(""),[refresh,reload]=useState(0),[stamp,setStamp]=useState(0)
 const [modal,dialog]=useState(""),[draft,edit]=useState<Interest[]>([]),[term,type]=useState(""),[msg,notice]=useState(""),[undo,setUndo]=useState("")
 const input=useRef<HTMLInputElement>(null),box=useRef<HTMLDialogElement>(null),force=useRef(false)
 const {topics,hidden}=profile
 function toast(s:string,id=""){notice(s);setUndo(id)}
 useEffect(()=>{if(!msg)return;const timer=setTimeout(()=>notice(""),4500);return()=>clearTimeout(timer)},[msg])
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setMenu("");if(e.key==="/"&&!box.current?.open&&document.activeElement!==input.current){e.preventDefault();input.current?.focus()}}
  function close(){setMenu("")}
  window.addEventListener("keydown",onKey);window.addEventListener("click",close)
  try{
   const raw=localStorage.getItem("folio.profile.v1")
   if(raw){
    const p:Profile=JSON.parse(raw)
    if(![p.topics,p.hidden,p.saved].every(Array.isArray))throw Error()
    update(p)
   }
  }catch{toast("Could not read local preferences.")}
  setReady(true)
  return()=>{window.removeEventListener("keydown",onKey);window.removeEventListener("click",close)}
 },[])
 useEffect(()=>{if(modal)box.current?.showModal();else box.current?.close()},[modal])
 useEffect(()=>{
  if(!ready||saved)return
  const controller=new AbortController(),fresh=force.current;force.current=false
  setBusy(true);setFailed([])
  const queries=plan(topics,topic,Date.now())
  const results:Paper[][]=[],missing:string[]=[]
  let successes=0
  function available(){
   const live=merge(results.flat())
   const snapshot=fallback(topics).filter(p=>(!topic||p.topics.includes(topic))&&!live.some(v=>v.topics.some(t=>p.topics.includes(t))))
   return merge([...live,...snapshot])
  }
  setPapers(fallback(topics))
  async function go(){
   try{
    const response=await fetch("./papers.json",{signal:controller.signal,cache:"no-cache"})
    if(!response.ok)throw Error()
    const items:Paper[]=await response.json()
    const enabled=new Set(active(topics).map(t=>t.name))
    results.push(items.filter(p=>enabled.has(p.topics[0])&&(!topic||p.topics.includes(topic))))
    setRssError(false)
    setPapers(available())
   }catch{if(controller.signal.aborted)return;setRssError(true)}
   for(let i=0;i<queries.length;i+=2){
    await Promise.all(queries.slice(i,i+2).map(async name=>{
     const field=topics.some(t=>t.name===name)?name:outside
     const query=queryFor(name)
     try{
      const found=await getPapers(query,days,fresh,controller.signal)
      results.push(found.map(p=>({...p,topics:[field]})));successes++
     }catch{
      missing.push(field)
      results.push((cache.get(query+"|"+days)||[]).map(p=>({...p,topics:[field]})))
     }
    }))
    if(controller.signal.aborted)return
    if(!successes&&missing.length>=4&&queries.length>2){
     // Avoid sending a long series of requests when both indexes are down.
     const probe=queries.slice(i+2).find(n=>cache.has(queryFor(n)+"|"+days))
     if(!probe)break
    }
    if(successes){setPapers(available());setStamp(Date.now())}
   }
   setPapers(available());setOffline(successes===0);setFailed(missing);setStamp(Date.now());setBusy(false)
  }
  go();return()=>controller.abort()
 },[topics,topic,refresh,ready,days,saved])
 useEffect(()=>{more(20);setOpen("")},[topic,sort,days,q,saved])
 function persist(next:Profile){
  update(next)
  try{localStorage.setItem("folio.profile.v1",JSON.stringify(next))}
  catch{toast("Storage unavailable or full. Changes will be lost on reload.")}
 }
 function manage(){edit(topics);type("");dialog("topics")}
 function add(){
  const additions=term.split(",").map(x=>x.trim()).filter(Boolean)
  const updated=[...draft]
  for(const name of additions)if(!updated.some(t=>t.name.toLowerCase()===name.toLowerCase())&&updated.length<40)updated.push({name:name.slice(0,80),star:false,rating:3})
  edit(updated);type("");return updated
 }
 function apply(){
  const next=add().map(t=>({...t,rating:weight(t)}));if(!active(next).length)return
  persist({...profile,topics:next});expandTopics(false);setPapers(fallback(next));setTopic("");setDays(0);search("");setSaved(false);setSort(0);dialog("")
 }
 function bookmark(p:Paper,has:boolean){
  toast(has?"Removed from saved papers":"Paper saved")
  persist({...profile,saved:has?profile.saved.filter(t=>t.id!==p.id):[p,...profile.saved]})
 }
 function hide(id:string,revert=false){
  toast(revert?"Paper restored":"Paper hidden",revert?"":id)
  persist({...profile,hidden:revert?hidden.filter(t=>t!==id):[...hidden,id]})
 }
 function goSaved(v:boolean){setSaved(v);setSort(0);setTopic("");setDays(0);search("")}
 function refreshList(){cache.clear();force.current=true;reload(x=>x+1)}
 const choices=saved?Array.from(new Set(profile.saved.flatMap(p=>p.topics))):[...active(topics).map(t=>t.name),outside]
 const featured=choices.filter(t=>["RFSoC & SDR","FPGA AI accelerators","AI for wireless","Custom AI chips"].includes(t))
 const visible=allTopics||choices.length<=5?choices:Array.from(new Set([...featured,...choices])).slice(0,4)
 if(topic&&!visible.includes(topic)&&visible!==choices)visible.push(topic)
 const list=useMemo(()=>{
  const now=stamp||Date.now()
  const filtered=(saved?profile.saved:papers).filter(p=>(saved||!hidden.includes(p.id))&&(!topic||p.topics.includes(topic))&&(!days||Date.parse(p.date)>=now-day*(days+1))&&[p.title,p.authors,p.venue,...p.topics,p.abstract,p.id].join(" ").toLowerCase().includes(q.toLowerCase().trim()))
  if(sort===1)return filtered.sort((a,b)=>b.date.localeCompare(a.date))
  if(sort===2)return filtered.sort((a,b)=>(b.citations??-1)-(a.citations??-1))
  if(saved)return filtered
  return rank(filtered,profile,now,!topic)
 },[profile,topic,days,saved,sort,stamp,q,papers,hidden])
 return <>
 <header><div className="bar wrap">
 <button className="brand" onClick={()=>goSaved(false)}><img src="./favicon.svg" alt=""/>Folio</button>
 <nav>{[false,true].map(v=><button key={String(v)} className={saved===v?"active":""} onClick={()=>goSaved(v)}>{v?<Bookmark/>:<Layers/>}{v?"Saved":"Feed"}{v&&profile.saved.length>0&&<small>{profile.saved.length}</small>}</button>)}</nav>
 <label className="search"><Search/><input ref={input} placeholder="Search papers…" aria-label="Search current papers" value={q} onChange={e=>search(e.target.value)}/>{q?<button onClick={()=>search("")} aria-label="Clear search"><X/></button>:<kbd>/</kbd>}</label>
 <button className="primary manage" onClick={manage}><SlidersHorizontal/> Interests</button>
 </div></header>
 <main className="wrap">
 <section className="hero">
 <a href="../">← Andrew Maclellan</a><div className="eyebrow" suppressHydrationWarning>{new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</div>
 <h1>{saved?"Saved papers":"Paper feed"}</h1>
 <div className="intro">{saved?"Your reading list, collected in one place.":topic?"Ranked within your selected topic.":"Half core research, half new discoveries."}
 {!saved&&<button title="How ranking works" aria-label="How ranking works" onClick={()=>dialog("rank")}><Info/></button>}</div>
 </section>
 {(!saved||choices.length>0)&&<div className="topics">
 {["",...visible].map((name,i)=><button className={topic===name?"chosen":""} key={name} onClick={()=>setTopic(name)}>{name&&<i className={"dot c"+(i-1)%5}/>}{name||"All topics"}</button>)}
 {choices.length>5&&<button aria-expanded={allTopics} onClick={()=>expandTopics(!allTopics)}>{allTopics?"Show less":"More topics"}<ChevronDown/></button>}
 {!saved&&<button className="add" aria-label="Edit interests" onClick={manage}><Plus/></button>}
 </div>}
 <section className="toolbar"><div className="sort">{sorts.map((s,i)=><button key={s} className={sort===i?"active":""} onClick={()=>setSort(i)}>{i===0?<Sparkles/>:i===1?<Clock3/>:<ChartNoAxesColumn/>}{saved&&i===0?"Last saved":s}</button>)}</div>
 <div className="right"><label className="period"><CalendarDays/><select aria-label="Publication period" value={days} onChange={e=>setDays(Number(e.target.value))}>{periods.map(([v,t])=><option value={v} key={v}>{t}</option>)}</select><ChevronDown/></label>
 {!saved&&<button className="refresh" title="Refresh papers" aria-label="Refresh papers" disabled={busy} onClick={refreshList}><RefreshCw className={busy?"spin":""}/></button>}</div></section>
 {!saved&&rssError&&<div className="warn">RSS unavailable. Showing index and sample results.</div>}
 {!saved&&!busy&&failed.length>0&&<div className="warn">{offline?"Live indexes unavailable. Showing available RSS and sample papers.":"Some topics couldn’t refresh: "+failed.join(", ")} <button onClick={refreshList}>Retry</button></div>}
 {list.slice(0,limit).map((p,i)=>{
 const has=profile.saved.some(t=>t.id===p.id),expanded=p.id===open
 const points=score(p,profile,stamp||Date.now())
 return <article key={p.id}>
 <span className="rank">{String(i+1).padStart(2,"0")}</span>
 <div className="item"><h2><a href={p.url} rel="noopener noreferrer" target="_blank">{p.title}</a></h2>
 <div className="meta">{p.authors&&<span title={p.authors}>{short(p.authors)}</span>}{p.venue&&<span>{p.venue}</span>}<span>{date(p.date)}</span></div>
 <div className="facts">{!saved&&sort===0&&!topic&&<span className={points.core?"lane":"lane extra"}>{points.core?"Core":"Explore"}</span>}
 {p.citations!==null&&<span className="cites" title={p.source}><Quote/>{p.citations.toLocaleString("en-GB")+" citation"+(p.citations===1?"":"s")}</span>}
 {p.topics.slice(0,2).map(t=><button key={t} className={"tag c"+Math.max(0,choices.indexOf(t))%5} onClick={()=>setTopic(t)}>{t}</button>)}
 <button className="details" aria-expanded={expanded} onClick={()=>setOpen(expanded?"":p.id)}>{p.source.includes("snapshot")?"Summary":p.abstract?"Abstract":"Details"} <ChevronDown/></button></div>
 {expanded&&<div className="expanded">{p.abstract&&<p>{p.abstract}</p>}<div>{p.authors}</div><div>{p.source}{p.citations===null?" · Citation count unavailable":""}</div>
 {!saved&&sort===0&&<div className="reasons">
 <strong>{points.core?"Core research":"Exploration"} · {points.rating?points.rating+"/5 interest":"Beyond your topics"}</strong>
 {points.flags.length>0&&<div>{points.flags.join(" · ")}</div>}
 <button onClick={()=>dialog("rank")}>Match {points.match.toFixed(1)} · Contribution {points.contribution} · Advance {points.advance} · Evidence {points.support} · Citations {points.cited.toFixed(1)} · Open resources {points.openness} · Recency {points.recent.toFixed(1)}{points.penalty?" · Small gain −"+points.penalty:""}</button></div>}
 <div className="links"><a href={p.url} target="_blank" rel="noreferrer"><BookOpen/>Open paper</a>{p.pdf&&<a href={p.pdf} target="_blank" rel="noreferrer"><FileText/>PDF</a>}</div></div>}
 </div>
 <div className="actions"><button title={has?"Remove bookmark":"Save paper"} aria-label={has?"Remove bookmark":"Save paper"} onClick={()=>bookmark(p,has)}><Bookmark className={has?"filled":""}/></button>
 <button title="More options" aria-label="More options" onClick={e=>{e.stopPropagation();setMenu(menu===p.id?"":p.id)}}><MoreHorizontal/></button>
 {menu===p.id&&<div className="menu"><button onClick={()=>navigator.clipboard.writeText(p.url).then(()=>toast("Link copied")).catch(()=>window.prompt("Copy paper link",p.url))}><Copy/>Copy link</button>
 {!saved&&<button onClick={()=>hide(p.id)}><EyeOff/>Hide paper</button>}<button onClick={()=>dialog("rank")}><Info/>How ranking works</button></div>}</div>
 </article>})}
 {!list.length&&<div className="empty">{busy&&!saved?"Looking for papers…":saved&&!profile.saved.length?"Use the bookmark beside a paper to save it here.":"No papers match these filters."}
 {!(busy&&!saved)&&<button className="primary" onClick={()=>{if(saved&&!profile.saved.length)goSaved(false);else if(!topic&&!days&&!q)manage();else{setTopic("");setDays(0);search("")}}}>{saved&&!profile.saved.length?"Browse feed":topic||days||q?"Clear filters":"Edit interests"}</button>}</div>}
 {list.length>limit&&<button className="load" onClick={()=>more(limit+20)}>Show more papers</button>}
 <footer>{list.length} papers · {saved?"Saved in this browser":busy?"Checking indexes…":offline?"Offline indexes":"RSS / OpenAlex / Crossref"} <button onClick={()=>dialog("rank")}>How ranking works</button></footer>
 </main>
 <dialog ref={box} onClose={()=>dialog("")} onClick={e=>{if(e.target===box.current)dialog("")}}>
 <div className={"panel "+(modal==="topics"?"preferences":"")}><button className="close" aria-label="Close" onClick={()=>dialog("")}><X/></button>
 {modal==="topics"?<>
 <h2>Your interests</h2><p>Rate each topic from 0 to 5. A 5 puts it in your core feed, 1–4 sets its priority for exploration, and 0 switches it off.</p>
 <div className="entry"><input autoFocus placeholder="e.g. satellite navigation" value={term} maxLength={240} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")add()}}/><button className="primary" disabled={!term.trim()||draft.length>=40} onClick={add}><Plus/>Add</button></div>
 <div className="count">{active(draft).length} active · {draft.filter(t=>weight(t)===5).length} core <button onClick={()=>edit(initial)}>Reset to defaults</button></div>
 <div className="ratings">
 {draft.map((t,i)=><div key={t.name} className="interest"><span>{t.name}</span>
 <div className="scale" role="group" aria-label={t.name}>{[0,1,2,3,4,5].map(rating=><button key={rating} aria-label={t.name+" "+rating+" out of 5"} aria-pressed={weight(t)===rating} onClick={()=>edit(draft.map(x=>x===t?{...t,rating,star:rating===5}:x))}>{rating}</button>)}</div>
 <button aria-label={"Remove "+t.name} onClick={()=>edit(draft.filter((_,j)=>j!==i))}><X/></button></div>)}
 </div>
 <p className="note">Preferences and saved papers stay in this browser. Topic searches go to OpenAlex or Crossref. Separate multiple topics with commas.</p>
 <button className="primary apply" disabled={!active(draft).length&&!term.trim()} onClick={apply}><Check/>Update feed</button>
 </>:<><h2>How ranking works</h2>
 <p>For you alternates between your 5/5 topics and discoveries while both have papers. Repeated topics move down to make room for others. Choose a single topic to search it directly.</p>
 <h3>Where papers come from</h3>
 <p>Folio includes daily RSS updates for enabled topics. Each day Folio rotates up to seven rated topics and one wider engineering search. Higher ratings come up more often in exploration. Opening the feed checks OpenAlex, with Crossref as a backup. A small collection of paper summaries fills gaps.</p>
 <h3>How papers score</h3>
 <p>Up to 30 points come from your ratings, search relevance and saved interests. Another 25 reward signs of a contribution, including new designs, surveys, critical benchmarks and theoretical results.</p>
 <p>Reported gains or other advances earn up to 15, and evidence earns up to 10. Theory and hardware demonstrations have equal weight. Small reported gains of 5% or less lose 26 points unless other signals such as open resources or critical evaluation apply.</p>
 <p>Citations per year add up to 10 points, open resources up to 5 and recency up to 5. Missing counts add zero. Newest and Most cited simply sort the available shortlist.</p>
 <p>These are clues from titles, abstracts or snapshot summaries. Folio cannot verify novelty, benchmark fairness or the authors’ claims. Expand an entry to see the clues it found.</p>
 {hidden.length>0&&<button className="primary" onClick={()=>{persist({...profile,hidden:[]});dialog("")}}>Restore hidden papers ({hidden.length})</button>}</>}
 </div></dialog>
 {msg&&<div className="toast" role="status">{msg}{undo&&<button onClick={()=>hide(undo,true)}><Undo2/>Undo</button>}</div>}
 </>
}
