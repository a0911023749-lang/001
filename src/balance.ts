export type Quality = 'white'|'green'|'blue'|'purple'|'yellow'|'red';
export interface GameBalance {
  quality: Record<Quality,{factor:number,chance:number,color:string}>;
  baseCooldownFloor:number;
  skillDamageMax:number;
  skillRangeMax:number;
  skillHitsMax:number;
}
export const BALANCE: GameBalance = {
  baseCooldownFloor:0.3,
  skillDamageMax:5000,
  skillRangeMax:300,
  skillHitsMax:20,
  quality:{
    white:{factor:1,chance:40,color:'#cfd4d6'}, green:{factor:1.2,chance:25,color:'#57bd68'},
    blue:{factor:1.4,chance:19,color:'#5ba2df'}, purple:{factor:1.6,chance:10,color:'#bd72d4'},
    yellow:{factor:1.8,chance:5,color:'#dfbe49'}, red:{factor:2,chance:1,color:'#d64b50'}
  }
};
export function qualityAt(luck=100): {name:Quality,factor:number,color:string} {
  const l=Math.max(100,Math.min(500,luck));
  const points=[100,200,300,400,500];
  const probs=[
    [40,25,19,10,5,1],[30,18.75,19.25,20,10,2],[20,12.5,19.5,30,15,3],[10,6.25,19.75,40,20,4],[0,0,20,50,25,5]
  ];
  let lo=0,hi=4;
  for(let i=0;i<4;i++) if(l>=points[i]&&l<=points[i+1]){lo=i;hi=i+1;break}
  let mix=(l-points[lo])/(points[hi]-points[lo]);
  const p=probs[lo].map((v,i)=>v+(probs[hi][i]-v)*mix);
  let r=Math.random()*100, sum=0;
  const names:Quality[]=['white','green','blue','purple','yellow','red'];
  for(let i=0;i<names.length;i++){sum+=p[i];if(r<=sum)return {name:names[i],factor:BALANCE.quality[names[i]].factor,color:BALANCE.quality[names[i]].color}}
  return {name:'red',factor:2,color:BALANCE.quality.red.color};
}
