import type {Interest} from './feed'
const definitions:[string,number,string][]=[
 ["FPGA architecture",2,"FPGA architecture"],
 ["RFSoC & SDR",5,"RFSoC"],
 ["FPGA AI accelerators",5,"FPGA neural network accelerator"],
 ["Custom AI chips",5,"ASIC neural network accelerator"],
 ["GPU architecture",3,"GPU architecture"],
 ["RISC-V & processors",2,"RISC-V processor architecture"],
 ["Embedded & edge AI",4,"embedded edge AI"],
 ["Hardware–software co-design",3,"hardware software co-design"],
 ["Digital signal processing",3,"digital signal processing"],
 ["Wireless & 6G",5,"wireless communications 6G"],
 ["AI for wireless",5,"machine learning wireless communications"],
 ["Radar & beamforming",5,"radar beamforming"],
 ["AI architectures",5,"neural network architecture"],
 ["Efficient AI",4,"neural network quantization"],
 ["Reinforcement learning",4,"reinforcement learning"],
 ["Robotics & autonomy",5,"robotic manipulation"],
 ["Applied maths",3,"mathematical optimization algorithms"],
 ["Information theory",1,"information theory"],
 ["Pure maths",2,"pure mathematics"],
 ["Semiconductors",4,"semiconductor fabrication"],
 ["Photonic computing",1,"photonic computing"],
 ["Neuromorphic computing",1,"neuromorphic computing"],
 ["Quantum computing",4,"quantum computing"],
 ["Compilers & HLS",1,"FPGA high level synthesis"],
 ["Memory architectures",1,"computing in memory"]
]
export const initial:Interest[]=definitions.map(([name,rating])=>({name,rating,star:rating===5}))
export const outside="Engineering discoveries"
export const topicName=(i:number)=>initial[i-1].name
export const queryFor=(name:string)=>definitions.find(row=>row[0]===name)?.[2]||name
export function weight(t:Interest){return t.rating??(t.star?5:3)}
export function active(topics:Interest[]){return topics.filter(t=>weight(t)>0).sort((a,b)=>weight(b)-weight(a))}
// Each day draw distinct topics with probability proportional to the rating.
export function plan(topics:Interest[],specific:string,date:number){
 if(specific&&specific!==outside)return [specific]
 let seed=(Math.floor(date/86400000)+737)*12345
 const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+1)/4294967297}
 const pool=active(topics).map(t=>({name:t.name,w:weight(t),key:-Math.log(next())/weight(t)})).sort((a,b)=>a.key-b.key)
 const main=pool.filter(t=>t.w===5),extra=pool.filter(t=>t.w<5)
 const count=Math.min(main.length,Math.max(4,7-extra.length))
 const result=main.slice(0,count).concat(extra.slice(0,7-count)).map(t=>t.name)
 const fields=["solid state battery energy density","aerospace propulsion efficiency","fusion energy confinement","desalination energy efficiency","metamaterials mechanical engineering","solar cell power conversion efficiency","additive manufacturing materials"]
 const wildcard=fields[Math.floor(date/86400000)%fields.length]
 return specific===outside?[wildcard]:[...result,wildcard]
}
