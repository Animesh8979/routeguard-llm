export default function run(q){
 const policies=[[0,61.25,0.534072],[0.15,64,0.630032],[0.25,66.5,0.665575],[0.35,67.5,0.705527],[0.45,76,1.101332],[0.55,77,1.105584]]
 policies.push(['GPT-4',79.5,1.32521])
 const count=Number(q.get('volume')), target=Number(q.get('score')),budget=Number(q.get('limit'))
 if(!Number.isSafeInteger(count)||count<1||count>10000000||!(target>0&&target<=100&&budget>0&&budget<=10000000))throw Error('Check volume, budget and score')
 const list=policies.map(([margin,score,base])=>({margin,score,cost:Math.ceil(base*count/4-1e-8)/100})).sort((a,b)=>a.cost-b.cost)
 return {list,best:list.find(row=>row.score>=target&&row.cost<=budget)||null}
}
