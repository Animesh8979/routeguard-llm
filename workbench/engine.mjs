import audit from './task-audit.mjs'

// Total cost of the fixed 400-prompt run, in millionths of a dollar.
const micro=[534072,630032,665575,705527,1101332,1105584,1325210]
export default function run(q){
 const fields=['volume','score','limit','maxDrop']
 if([...q.keys()].some(k=>!fields.includes(k)||q.getAll(k).length!==1))throw Error('Unexpected or repeated field.')
 if(!/^\d{1,8}$/.test(q.get('volume'))||!['score','limit'].every(k=>/^\d{1,8}(?:\.\d{1,2})?$/.test(q.get(k)))||
   (q.get('maxDrop')&&!/^\d{1,3}$/.test(q.get('maxDrop'))))throw Error('Use whole prompts and up to two decimals for score and budget.')
 const count=Number(q.get('volume')),target=Number(q.get('score')),budget=Number(q.get('limit')),cap=Number(q.get('maxDrop')||100)
 if(count<1||count>10000000||!(target>0&&target<=100&&budget>0&&budget<=10000000)||cap>100)throw Error('Check volume, budget and score')
 const list=[...audit.margins,'GPT-4'].map((margin,i)=>{
   const reference=margin==='GPT-4', tasks=audit.policies[reference?0:i]
   const score=tasks.reduce((sum,t)=>sum+(reference?t.base:t.score)*t.n,0)/400
   const worst=tasks.reduce((a,b)=>b.base-b.score>a.base-a.score?b:a)
   const drop=reference?0:Math.max(0,worst.base-worst.score)
   const cost=Math.ceil(micro[i]*count/4000000)/100
   return {margin,score,cost,drop,task:drop?worst.task:null}
 }).sort((a,b)=>a.cost-b.cost)
 const candidates=list.filter(row=>row.score>=target&&row.drop<=cap)
 const lowest=candidates[0]??null
 return {list,lowest,best:lowest&&lowest.cost<=budget?lowest:null}
}
