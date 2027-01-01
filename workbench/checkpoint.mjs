// Inputs are preserved as decimal strings. Never save logged prompts or credentials.
export default function checkpoint(value){
 const {volume,score,limit,maxDrop=''}=value??{}
 if(typeof volume!=='string'||!/^\d{1,8}$/.test(volume)||+volume<1||+volume>10000000||
    ![score,limit].every(v=>typeof v==='string'&&/^\d{1,8}(?:\.\d{1,2})?$/.test(v)&&+v>0)||
    +score>100||+score<1||+limit>10000000||typeof maxDrop!=='string'||
    (maxDrop!==''&&(!/^\d{1,3}$/.test(maxDrop)||+maxDrop>100)))throw Error('Check the volume, mean, budget and task limit.')
 return {volume,score,limit,maxDrop}
}
