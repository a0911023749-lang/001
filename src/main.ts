import { BALANCE, qualityAt } from './balance';

interface Stats {STR:number;VIT:number;INT:number;SPI:number;AGI:number;LUK:number}
interface SaveData {level:number;xp:number;talent:number;skill:number;stats:Stats;skills:Record<string,number>;inventory:any[];equipment:any[];loyalArtifacts:any[]}
interface Enemy {kind:string;x:number;y:number;r:number;hp:number;maxHp:number;atk:number;def:number;speed:number;elite:boolean;boss:boolean;cd:number;hitFlash:number}
interface DamageText {x:number;y:number;text:string;color:string;life:number}
interface Effect {x:number;y:number;r:number;life:number;total:number;kind:string}

const canvas=document.querySelector<HTMLCanvasElement>('#game')!;
const ctx=canvas.getContext('2d')!;
const keys=new Set<string>();
let w=innerWidth,h=innerHeight; const TILE=32;
function resize(){canvas.width=w=innerWidth;canvas.height=h=innerHeight} addEventListener('resize',resize); resize();

const SAVE='shanhai-survivor-v05';
function newSave():SaveData{return {level:1,xp:0,talent:0,skill:0,stats:{STR:5,VIT:5,INT:5,SPI:5,AGI:5,LUK:5},skills:{},inventory:[],equipment:[],loyalArtifacts:[]}}
function load():SaveData{try{return {...newSave(),...JSON.parse(localStorage.getItem(SAVE)||'{}')}}catch{return newSave()}}
let save=load(); save.xp=Number(save.xp)||0;
const saveGame=()=>localStorage.setItem(SAVE,JSON.stringify(save));

let state:'lobby'|'fight'|'cards'|'result'|'pause'='lobby';
let px=0,py=0,facing=1,dirY=0; let hp=150,maxHp=150,mp=100,maxMp=100;
let runLevel=1,runXp=0,runNeed=20,runMoney=0,drawCount=0,drawCost=25,time=0,elapsedBoss=0;
let kills=0,eliteKills=0,bossKilled=false,eliteTimer=0,spawnTimer=0,normalDamage=0,skillDamage=0,reflectDamage=0,critCount=0;
let damageTexts:DamageText[]=[];let effects:Effect[]=[];let loot:any[]=[];let enemies:Enemy[]=[];
let smallSlots:string[]=[];let bigSlot:string|null=null;
let globalPicks:string[]=['全局傷害','移動速度','幸運率'];
let globals:Record<string,number>={};
let skillMods:Record<string,{damage:number;range:number;cool:number;hits:number}>={};
const skillCooldown:Record<string,number>={};

const SKILLS:any={
 sweep:{name:'金箍棒橫掃',cd:1,base:24,type:'physical',range:1.4,hits:1},
 thrust:{name:'如意突刺',cd:2,base:32,type:'physical',range:2.6,hits:1,pierce:.15},
 flying:{name:'如意飛棒',cd:3,base:18,type:'physical',range:3.2,hits:2},
 clone:{name:'猴毛分身',cd:10,base:12,type:'physical',range:2.4,hits:3},
 cloud:{name:'筋斗雲',cd:5,base:28,type:'physical',range:2.2,hits:1},
 eye:{name:'火眼金睛',cd:4,base:38,type:'magic',range:4,hits:1},
 shadow:{name:'棒影連擊',cd:3,base:16,type:'physical',range:1.8,hits:3},
 vajra:{name:'金剛護體',cd:0,base:0,type:'passive'}
};
const BIG:any={giant:{name:'法天象地',cd:45,base:160,range:5},monkey:{name:'萬猴降世',cd:40,base:90,range:4},pillar:{name:'定海神針',cd:35,base:220,range:4,stun:2},chaos:{name:'大鬧天宮',cd:40,base:35,range:5,hits:5},might:{name:'齊天神威',cd:60,base:300,range:5.5}};

function permanentStats(){
  const s=save.stats;
  maxHp=120+s.VIT*12+(save.level-1)*8;
  maxMp=60+s.SPI*8;
  return {atk:18+s.STR*3+s.level,matk:10+s.INT*3,pdef:4+s.VIT*2,mdef:3+s.SPI*2,speed:160+s.AGI*3,crit:8+s.LUK*0.5+(globals['會心率']||0),luck:100+s.LUK*2+(save.skills['福星']||0)*5+(globals['幸運率']||0),pierce:(save.skills['破甲']||0)*2};
}

function enterLobby(){state='lobby';document.querySelector('#lobby')!.classList.remove('hidden');document.querySelector('#result')!.classList.add('hidden');document.querySelector('#cards')!.classList.add('hidden');document.querySelector('#drawer')!.classList.add('hidden');renderLobby()}
function enterFight(){
  state='fight';document.querySelector('#lobby')!.classList.add('hidden');document.querySelector('#drawer')!.classList.remove('hidden');
  px=0;py=0;time=0;elapsedBoss=0;runLevel=1;runXp=0;runNeed=20;runMoney=0;drawCount=0;drawCost=25;kills=0;eliteKills=0;bossKilled=false;smallSlots=[];bigSlot=null;globals={};skillMods={};loot=[];enemies=[];effects=[];damageTexts=[];
  const ps=permanentStats();maxHp=ps.mhp||maxHp;hp=maxHp;maxMp=maxMp;mp=maxMp;
  smallSlots=[];
  renderSkills();
}

function renderLobby(){
  document.querySelector('#permLevel')!.textContent=String(save.level);document.querySelector('#talentPoints')!.textContent=String(save.talent);document.querySelector('#skillPoints')!.textContent=String(save.skill);
  const t=document.querySelector('#talents')!;t.innerHTML='';for(const k of ['STR','VIT','INT','SPI','AGI','LUK']){const b=document.createElement('button');b.textContent=`${k} ${save.stats[k as keyof Stats]}  +`;b.disabled=save.talent<=0;b.onclick=()=>{save.talent--;save.stats[k as keyof Stats]++;saveGame();renderLobby()};t.appendChild(b)}
  const ps=document.querySelector('#permSkills')!;ps.innerHTML='';const names=['神力','破甲','武道','金剛不壞','斗轉星移','不滅之身','通天法力','法術精通','神魂','分身精通','身外化身','千變萬化','筋斗之術','身輕如燕','行雲流水','天命','福星','聚寶'];
  names.forEach(n=>{const b=document.createElement('button');const lv=save.skills[n]||0;b.textContent=`${n} Lv.${lv}`;b.disabled=save.skill<=0||lv>=10;b.onclick=()=>{save.skill--;save.skills[n]=lv+1;saveGame();renderLobby()};ps.appendChild(b)});
  const psStats=permanentStats();document.querySelector('#stats')!.innerHTML=`物理攻擊 <b>${psStats.atk}</b><br>法術攻擊 <b>${psStats.matk}</b><br>物理防禦 <b>${psStats.pdef}</b><br>法術防禦 <b>${psStats.mdef}</b><br>會心 <b>${psStats.crit}%</b><br>貫穿 <b>${psStats.pierce}%</b><br>移速 <b>${psStats.speed}</b><br>幸運 <b>${psStats.luck}%</b>`;
  document.querySelector('#inventory')!.innerHTML=save.inventory.length?save.inventory.map((x:any)=>x.name||'戰利品').join('<br>'):'倉庫空空如也';
}

function addXp(amount:number){runXp+=Math.round(amount*(1+(globals['經驗獲取量']||0)/100));while(runXp>=runNeed){runXp-=runNeed;runLevel++;runNeed=Math.round(20*Math.pow(1.18,runLevel-1));showCards()}}
function showCards(){state='cards';document.querySelector('#cards')!.classList.remove('hidden');const list=document.querySelector('#cardList')!;list.innerHTML='';const pool:any[]=[];
  pool.push({title:'普通攻擊強化',desc:'傷害提升10%',apply(){addMod('normal','damage',10)}});
  if(smallSlots.length<3)for(const [id,s] of Object.entries(SKILLS).filter(([_,v])=>v.type!=='passive'))if(!smallSlots.includes(id))pool.push({title:`取得 ${s.name}`,desc:`冷卻 ${s.cd}秒`,apply(){smallSlots.push(id);renderSkills()}});
  if(!bigSlot)for(const [id,s] of Object.entries(BIG))pool.push({title:`取得 ${s.name}`,desc:`大招，冷卻 ${s.cd}秒`,apply(){bigSlot=id;renderSkills()}});
  for(const id of [...smallSlots,bigSlot].filter(Boolean)){const s=(id&&SKILLS[id])||(id&&BIG[id]);pool.push({title:`${s.name} 傷害`,desc:'+10%傷害',apply(){addMod(id,'damage',10)}});pool.push({title:`${s.name} 範圍`,desc:'+5%範圍',apply(){addMod(id,'range',5)}})}
  for(let i=0;i<3;i++){if(!pool.length)break;const idx=Math.floor(Math.random()*pool.length);const item=pool.splice(idx,1)[0];const q=qualityAt(permanentStats().luck);const el=document.createElement('div');el.className='card';el.style.borderColor=q.color;el.innerHTML=`<b style="color:${q.color}">${q.name.toUpper}</b><h3>${item.title}</h3><p>${item.desc}</p>`;el.onclick=()=>{item.apply();document.querySelector('#cards')!.classList.add('hidden');state='fight'};list.appendChild(el)}
}
function addMod(id:string,key:'damage'|'range'|'cool'|'hits',base:number){if(!skillMods[id])skillMods[id]={damage:0,range:0,cool:0,hits:0};const q=qualityAt(permanentStats().luck);skillMods[id][key]+=base*q.factor;if(skillMods[id][key]>BALANCE.skillDamageMax&&key==='damage')skillMods[id][key]=BALANCE.skillDamageMax;if(skillMods[id][key]>BALANCE.skillRangeMax&&key==='range')skillMods[id][key]=BALANCE.skillRangeMax}

function renderSkills(){const el=document.querySelector('#skills')!;el.innerHTML='';const normal=document.createElement('div');normal.className='skill ready';normal.innerHTML='<b>金箍棒</b><span>普通</span>';el.appendChild(normal);for(const id of smallSlots){const s=SKILLS[id];const d=document.createElement('div');d.className='skill';d.dataset.id=id;d.innerHTML=`<b>${s.name}</b><span>${skillCooldown[id]>0?skillCooldown[id].toFixed(1):'就緒'}</span>`;el.appendChild(d)}for(let i=smallSlots.length;i<3;i++){const d=document.createElement('div');d.className='skill';d.innerHTML='<b>未取得</b>';el.appendChild(d)}if(bigSlot){const s=BIG[bigSlot];const d=document.createElement('div');d.className='skill big';d.dataset.big='1';d.innerHTML=`<b>${s.name}</b><span>${skillCooldown['big']>0?skillCooldown['big'].toFixed(1):'SPACE'}</span>`;el.appendChild(d)}}

function spawnEnemy(kind:string,elite=false,boss=false){const a=Math.random()*Math.PI*2,dist=Math.max(w,h)*.58+80;const data:any={狼:[20,5,0,95,10,24],豬:[35,8,1,110,12,28],熊:[60,12,2,140,14,32],鳥:[15,4,1,170,8,20],蛇:[25,6,1,125,10,22]};const d=data[kind]||data.狼;let [hp0,atk,def,speed,r,xp]=d;const scale=1+time/180*.12;if(elite){hp0*=1.2;atk*=1.2;def*=1.2;speed*=1.2}hp0*=scale;atk*=scale;const e:Enemy={kind,x:Math.cos(a)*dist,y:Math.sin(a)*dist,r:boss?48:r,hp:boss?5000:hp0,maxHp:boss?5000:hp0,atk,boss?0:def,def:speed===undefined?0:Math.round(def),speed,elite,boss,cd:0,hitFlash:0};enemies.push(e)}

function update(dt:number){
  if(state!=='fight')return;
  time+=dt;elapsedBoss=time;
  const ps=permanentStats();let dx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);let dy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);const len=Math.hypot(dx,dy)||1;if(dx||dy){px+=dx/len*ps.speed*(1+(globals['移動速度']||0)/100)*dt;py+=dy/len*ps.speed*(1+(globals['移動速度']||0)/100)*dt;if(Math.abs(dx)>0)facing=Math.sign(dx);dirY=Math.sign(dy)}
  mp=Math.min(maxMp,mp+3*dt);hp=Math.min(maxHp,hp+(save.skills['不滅之身']||0)*dt+(globals['每秒回血']||0)*dt);
  spawnTimer-=dt;const ava=time<60?['狼']:time<120?['狼','豬']:time<180?['狼','豬','蛇']:time<240?['狼','豬','蛇','鳥']:['狼','豬','蛇','鳥','熊'];if(time<300&&spawnTimer<=0){spawnEnemy(ava[Math.floor(Math.random()*ava.length)]);spawnTimer=Math.max(.18,.75-time/420)}eliteTimer-=dt;if(time<300&&eliteTimer<=0){spawnEnemy(ava[Math.floor(Math.random()*ava.length)],true);eliteTimer=30}
  if(time>=300&&!elitesBoss){elitesBoss=true;spawnEnemy('熊',false,true)}
  if(!smallSlots.length&&time>2)addMod('normal','damage',0); // keep attack ready
  for(const id of smallSlots)skillCooldown[id]=(skillCooldown[id]||0)-dt;
  skillCooldown['big']=(skillCooldown['big']||0)-dt;
  if(smallSlots.length)for(const id of smallSlots)if((skillCooldown[id]||0)<=0){useSmall(id);break}
  attackNormal(dt);
  for(const e of enemies){e.cd-=dt;e.hitFlash-=dt;const dx=px-e.x,dy=py-e.y,dist=Math.hypot(dx,dy)||1;if(!e.boss){e.x+=dx/dist*e.speed*dt;e.y+=dy/dist*e.speed*dt}else{e.x+=dx/dist*e.speed*(e.hp/e.maxHp<.3?1.3:1)*dt;e.y+=dy/dist*e.speed*(e.hp/e.maxHp<.3?1.3:1)*dt}
    if(dist<e.r+18&&e.cd<=0){e.cd=1.2+Math.random()*0.5;enemyHit(e)}
    if(e.boss&&e.cd<=0){bossAttack(e)}
  }
  for(const e of enemies.filter(e=>e.hp<=0)){enemyDeath(e)}enemies=enemies.filter(e=>e.hp>0);
  effects.forEach(e=>e.life-=dt);effects=effects.filter(e=>e.life>0);damageTexts.forEach(d=>{d.life-=dt;d.y-=28*dt});damageTexts=damageTexts.filter(d=>d.life>0);
  if(hp<=0)finish(false);if(bossKilled)finish(true);
  updateHud();
}
let elitesBoss=false,normalTimer=0;
function attackNormal(dt:number){normalTimer-=dt;if(normalTimer>0)return;normalTimer=.55/(1+(globals['冷卻速度']||0)/100);const ps=permanentStats();let hits=0;for(const e of enemies){const d=Math.hypot(e.x-px,e.y-py);const onX=Math.sign(e.x-px)===facing||Math.abs(e.x-px)<e.r;if(d<e.r+48&&onX){dealDamage(e,ps.atk*(1+(skillMods.normal?.damage||0)/100)*(1+(globals['全局傷害']||0)/100),false,'physical','normal');hits++}}}
function useSmall(id:string){const s=SKILLS[id];if(!s||s.type==='passive')return;const mod=skillMods[id]||{damage:0,range:0,cool:0,hits:0};const cd=Math.max(.3,s.cd/(1+(globals['冷卻速度']||0)/100)/(1+mod.cool/100));skillCooldown[id]=cd;const ps=permanentStats();let hits=0;const range=TILE*(1.4+s.range*(1+mod.range/100));for(const e of enemies){let d=Math.hypot(e.x-px,e.y-py);if(d<e.r+range){const dmg=s.base*(1+(mod.damage||0)/100)*(1+(globals['全局傷害']||0)/100)*(s.type==='magic'?1+sbaseMagic(ps):1);dealDamage(e,dmg,false,s.type,id);hits++}}effects.push({x:px,y:py,r:range,life:.25,total:.25,kind:id});}
function sbaseMagic(ps:any){return ps.matk/100}
function bossAttack(e:Enemy){e.cd=3.5;for(const e2 of enemies){if(!e2.boss&&e2.hp>0){} }effects.push({x:e.x,y:e.y,r:150,life:.7,total:.7,kind:'warning'});setTimeout(()=>{if(state==='fight')for(const target of enemies){if(!target.boss&&Math.hypot(target.x-e.x,target.y-e.y)<150)dealDamage(target,20,true,'physical','boss')}if(Math.hypot(px-e.x,py-e.y)<150)enemyHit({...e,atk:e.atk*1.2})},700)}
function enemyHit(e:Enemy){const ps=permanentStats();if(Math.random()<.05)return addText(px,py-20,'迴避','#79b7ff');let raw=e.atk;let def=ps.pdef;const take=Math.max(1,raw-def)*(1-(globals['全局減傷']||0)/100);hp-=take;addText(px,py-20,`-${Math.round(take)}`,'#ff8989');const overflow=Math.max(0,def-raw);if(overflow>0){const coeff=1+(save.skills['斗轉星移']||0)*.1;let refl=Math.min(overflow*coeff,raw*2.5)*(1+(globals['全局傷害']||0)/100);for(const target of enemies){if(target!==e&&Math.hypot(target.x-px,target.y-py)<60){dealDamage(target,refl,true,'physical','reflect')};break}reflectDamage+=refl}
}
function dealDamage(e:Enemy,amount:number,reflect=false,type='physical',source=''):void{let def=type==='physical'?e.def:0;let guard=Math.max(1,amount*0);const after=Math.max(0,amount-def);const damage=Math.max(guard,after);e.hp-=damage;let color=reflect?'#8de5d1':type==='magic'?'#c58cff':'#ffe18a';const crit=permanentStats().crit/100;if(Math.random()<Math.min(1,crit)){e.hp-=damage*.5;damageTexts.push({x:e.x,y:e.y,text:`會心 ${Math.round(damage*1.5)}`,color:'#ff6f6f',life:.7});critCount++}else damageTexts.push({x:e.x,y:e.y,text:`${Math.round(damage)}`,color,life:.7});}

function enemyDeath(e:Enemy){if(e.boss){bossKilled=true;return}if(e.elite)eliteKills++;kills++;const xp=e.boss?0:e.elite?8:e.kind==='熊'?5:3;const money=e.elite?12:e.kind==='熊'?7:4;runMoney+=money;addXp(xp*(1+(globals['經驗獲取量']||0)/100));dropLoot(e)}
function dropLoot(e:Enemy){const luck=permanentStats().luck;const mult=e.elite?2:e.boss?8:1;if(Math.random()<.035*mult){const q=qualityAt(luck);const item={name:`${e.kind==='黑熊王'?'黑熊王':e.kind}之戰利品`,quality:q.name};loot.push(item)}if(Math.random()<.012*mult){loot.push({name:`${e.kind==='熊'?'熊之魂':e.kind+'之魂'}`,quality:'rare'})}}

function finish(victory:boolean){if(state==='result')return;state='result';document.querySelector('#result')!.classList.remove('hidden');document.querySelector('#drawer')!.classList.add('hidden');const oldLevel=save.level,oldXp=save.xp;const earn=Math.max(5,Math.round(time*(victory?20:8)+kills*3+eliteKills*12+(victory?100:0)));save.xp+=earn;while(save.level<50&&save.xp>=save.level*100){save.xp-=save.level*100;save.level++;save.talent+=3;save.skill+=1}for(const i of loot)save.inventory.push(i);saveGame();document.querySelector('#resultTitle')!.textContent=victory?'通關花果山':'戰鬥結算';document.querySelector('#resultText')!.innerHTML=`生存時間：${formatTime(time)}<br>擊殺：${kills}　菁英：${eliteKills}<br>永久經驗：${earn}<br>永久等級：${oldLevel} → ${save.level}<br>戰利品：${loot.length}<br>結算獎勵已安全存入倉庫`}

function formatTime(s:number){const m=Math.floor(s/60),r=Math.floor(s%60);return `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`}
function addText(x:number,y:number,text:string,color:string){damageTexts.push({x,y,text,color,life:.8})}
function updateHud(){document.querySelector('#hpText')!.textContent=`${Math.ceil(hp)} / ${Math.ceil(maxHp)}`;document.querySelector('#mpText')!.textContent=`${Math.ceil(mp)} / ${Math.ceil(maxMp)}`;(document.querySelector('#hp') as HTMLElement).style.width=`${hp/maxHp*100}%`;(document.querySelector('#mp') as HTMLElement).style.width=`${mp/maxMp*100}%`;let xp=(runXp/runNeed*100);(document.querySelector('#xp') as HTMLElement).style.width=`${xp}%`;document.querySelector('#xpText')!.textContent=`${runXp} / ${runNeed}`;document.querySelector('#runLevel')!.textContent=String(runLevel);document.querySelector('#money')!.textContent=String(runMoney);document.querySelector('#kills')!.textContent=String(kills);document.querySelector('#time')!.textContent=formatTime(Math.max(0,300-time));document.querySelector('#drawCost')!.textContent=String(Math.ceil(drawCost));document.querySelector('#drawCount')!.textContent=String(drawCount);for(const d of document.querySelectorAll('.skill')){const id=(d as HTMLElement).dataset.id;if(id){(d.querySelector('span') as HTMLElement).textContent=(skillCooldown[id]>0)?skillCooldown[id].toFixed(1):'就緒'}}}

function draw(){ctx.fillStyle='#263e32';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2-px,h/2-py);ctx.fillStyle='#4f7045';for(let x=-1200;x<1200;x+=64)for(let y=-1200;y<1200;y+=64){ctx.fillRect(x+(Math.abs(x/64)%2)*16,y,30,30)}ctx.strokeStyle='#2f5a3a';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-1100,-700);ctx.bezierCurveTo(-500,-100,-300,-800,700,-300);ctx.stroke();ctx.fillStyle='#74b8aa';ctx.fillRect(-900,-380,70,120);ctx.fillStyle='#5c3d25';for(let i=-800;i<800;i+=220){ctx.fillRect(i,-700,18,90);ctx.fillStyle='#c86a73';ctx.beginPath();ctx.arc(i+9,-715,42,0,Math.PI*2);ctx.fill();ctx.fillStyle='#5c3d25'}for(const e of effects){ctx.globalAlpha=Math.max(0,e.life/e.total)*.35;ctx.fillStyle=e.kind==='warning'?'#9e1f25':'#e89b65';ctx.fillRect(e.x-e.r,e.y-e.r,e.r*2,e.r*2);ctx.globalAlpha=1}for(const e of enemies){ctx.fillStyle=e.boss?'#2d2420':e.elite?'#d2b24a':e.kind==='狼'?'#8e97a4':e.kind==='豬'?'#bd7b75':e.kind==='熊'?'#725c46':e.kind==='鳥'?'#c4b47a':'#638b55';if(e.boss){ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d6a77a';ctx.fillRect(e.x-40,e.y+28,80,50)}else{ctx.fillRect(e.x-e.r,e.y-e.r,e.r*2,e.r*2);ctx.fillStyle='#e1cf9b';ctx.fillRect(e.x-e.r*.3,e.y-e.r*.3,e.r*.6,e.r*.6)}if(e.elite){ctx.strokeStyle='#ffd95e';ctx.lineWidth=4;ctx.strokeRect(e.x-e.r-5,e.y-e.r-5,e.r*2+10,e.r*2+10)}ctx.fillStyle='#4a1616';ctx.fillRect(e.x-e.r,e.y-e.r-10,e.r*2*(e.hp/e.maxHp),5)}ctx.fillStyle='#d99a42';ctx.fillRect(px-12,py-14,24,28);ctx.fillStyle='#f2bd71';ctx.fillRect(px-8,py-10,16,20);ctx.strokeStyle='#bfc9d2';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(px+facing*8,py);ctx.lineTo(px+facing*36,py-dirY*4);ctx.stroke();for(const d of damageTexts){ctx.globalAlpha=Math.max(0,d.life/.8);ctx.fillStyle=d.color;ctx.font='bold 16px monospace';ctx.fillText(d.text,d.x,d.y);ctx.globalAlpha=1}ctx.restore();if(time<300&&enemies.some(e=>e.boss)){const b=enemies.find(e=>e.boss)!;document.querySelector('#bossbar')!.classList.remove('hidden');(document.querySelector('#bossHp') as HTMLElement).style.width=`${b.hp/b.maxHp*100}%`}else document.querySelector('#bossbar')!.classList.add('hidden');requestAnimationFrame(loop)}

let last=performance.now();function loop(now:number){const dt=Math.min(.05,(now-last)/1000);last=now;update(dt);draw()}

addEventListener('keydown',(e)=>{keys.add(e.key.toLowerCase());if(e.key===' '&&state==='fight'&&bigSlot&&(skillCooldown['big']||0)<=0){const s=BIG[bigSlot];skillCooldown['big']=s.cd;const range=TILE*s.range;let hits=0;for(const en of enemies)if(Math.hypot(en.x-px,en.y-py)<en.r+range){dealDamage(en,s.base*(1+(skillMods[bigSlot]?.damage||0)/100)*(1+(globals['全局傷害']||0)/100),false,'physical',bigSlot);hits++}effects.push({x:px,y:py,r:range,life:.55,total:.55,kind:bigSlot})}});addEventListener('keyup',(e)=>keys.delete(e.key.toLowerCase()));
(document.querySelector('#startBtn')!).addEventListener('click',enterFight);(document.querySelector('#resetBtn')!).addEventListener('click',()=>{localStorage.removeItem(SAVE);save=newSave();saveGame();renderLobby()});(document.querySelector('#backBtn')!).addEventListener('click',enterLobby);
(document.querySelector('#drawBtn')!).addEventListener('click',()=>{if(state!=='fight'||runMoney<drawCost)return;runMoney-=Math.ceil(drawCost);drawCount++;drawCost*=1.01;const avail=globalPicks.filter(k=>{const v=globals[k]||0;return k==='全局傷害'?v<1000:k==='移動速度'||k==='攻擊範圍'?v<300:k==='幸運率'?v<400:k==='會心率'?v<100:k==='會心傷害'?v<19:true});if(!avail.length)return;const k=avail[Math.floor(Math.random()*avail.length)],q=qualityAt(permanentStats().luck),base=k==='全局傷害'?10:k==='移動速度'?5:k==='幸運率'?5:2,amount=base*q.factor;globals[k]=(globals[k]||0)+amount;document.querySelector('#drawInfo')!.textContent=`${k} +${amount.toFixed(1)}（${q.name}）`});

renderLobby();enterLobby();requestAnimationFrame(loop);
