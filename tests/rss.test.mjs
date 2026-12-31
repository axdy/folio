import test from "node:test"
import assert from "node:assert/strict"
import {parse,combine} from "../feeds.mjs"

test("arXiv identity, fallback channel date and unsafe links", async()=>{
  const papers=await parse(`<rss version="2.0"><channel><title>SP</title>
    <lastBuildDate>Wed, 30 Dec 2026 05:20:28 +0000</lastBuildDate>
    <item><title>Paper</title><link>https://arxiv.org/abs/2612.45456</link></item>
    <item><title>Invalid</title><link>javascript:void(0)</link></item>
    </channel></rss>`,"DSP")
  assert.equal(papers.length,1)
  assert.equal(papers[0].id,"10.48550/arxiv.2612.45456")
  assert.equal(papers[0].date,"2026-12-30")
})
test("preserve history on quiet days and deduplicate updates",()=>{
  const paper={topics:["DSP"],id:"a",title:"A",date:"2026-12-30"}
  assert.deepEqual(combine([paper],[],"DSP"),[paper])
  assert.deepEqual(combine([paper],[{...paper,title:"B"}],"DSP"),[{...paper,title:"B"}])
  assert.deepEqual(combine([paper],[],"Other"),[])
})
