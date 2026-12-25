(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const saveKey = 'low-tide-save-v1';
  const base = {coins:0,catches:0,best:0,rod:0,bait:0,boat:0,bosses:[],day:1,zone:0,visited:[0]};
  let state;
  try { state = {...base,...JSON.parse(localStorage.getItem(saveKey) || '{}')}; } catch { state = {...base}; }
  state.bosses = Array.isArray(state.bosses) ? state.bosses : [];
  state.visited = Array.isArray(state.visited) ? state.visited : [0];
  state.zone = Number.isInteger(state.zone) ? state.zone : 0;
  if(!state.visited.includes(state.zone)) state.visited.push(state.zone);
  const bosses = [
    {name:'Old Blue',kind:'The harbor’s oldest tale',emoji:'🐋',weight:'Legendary',requirement:s=>s.catches>=4,need:'Catch 4 fish'},
    {name:'The Mossback',kind:'A reef with a temper',emoji:'🐢',weight:'Colossal',requirement:s=>s.catches>=9&&s.rod>=1,need:'9 catches + sturdy rod'},
    {name:'Moonjaw',kind:'Something below the shelf',emoji:'🦈',weight:'Mythic',requirement:s=>s.catches>=15&&s.rod>=2,need:'15 catches + pro rod'}
  ];
  const upgrades = [
    {key:'rod',name:'Sturdier rod',icon:'🎣',base:75,desc:'Wider sweet spot',levels:['Fiberglass','Carbon fiber','Deep-sea graphite']},
    {key:'bait',name:'Lucky bait',icon:'🪱',base:55,desc:'Better fish, better pay',levels:['Wiggly worm','Shiny spoon','Secret recipe']},
    {key:'boat',name:'Little skiff',icon:'⛵',base:110,desc:'More room for big ones',levels:['Painted dinghy','Wooden skiff','Cove runner']}
  ];
  const zones = [
    {name:'Pebble Cove',detail:'North Atlantic · Spot 01',depth:'12 FT',water:'CALM WATER',weather:'GOLDEN HOUR',temp:'68°',unlock:()=>true,need:'Home waters',fish:[['Silver sardine','🐟',.5,2.2,10],['Blue mackerel','🐠',1.4,4.5,13],['Golden perch','🐡',2,6.5,14],['Cove snapper','🐟',3,8.5,15]]},
    {name:'Amber Marsh',detail:'Reed coast · Spot 02',depth:'8 FT',water:'TIDAL WATER',weather:'AMBER DAWN',temp:'71°',unlock:s=>s.catches>=3,need:'Catch 3 fish',fish:[['Golden perch','🐡',2,6.5,14],['Marsh gar','🐟',3.2,9,16],['Red mullet','🐠',2.8,7.5,16],['Copper bream','🐡',4.5,11,18]]},
    {name:'Coral Shelf',detail:'Southern reef · Spot 03',depth:'34 FT',water:'CLEAR WATER',weather:'CLEAR SKIES',temp:'76°',unlock:s=>s.catches>=8&&s.rod>=1,need:'8 catches + sturdy rod',fish:[['Cove snapper','🐟',3,8.5,15],['Striped bass','🐠',4,12,17],['Blue tang','🐠',2.2,7,18],['Coral grouper','🐡',5.5,14,21]]},
    {name:'Moonlit Fjord',detail:'Northern glacier · Spot 04',depth:'48 FT',water:'COLD WATER',weather:'BLUE TWILIGHT',temp:'54°',unlock:s=>s.catches>=12&&s.bait>=1,need:'12 catches + lucky bait',fish:[['Moonlit koi','🐡',5,15,19],['Arctic char','🐟',4.5,13,20],['Ice salmon','🐠',7,18,23],['Pearl trout','🐠',6,16,22]]},
    {name:'Deepwater Gate',detail:'The open abyss · Spot 05',depth:'80 FT',water:'BLACK WATER',weather:'MIDNIGHT SEA',temp:'46°',unlock:s=>s.catches>=20&&s.boat>=2,need:'20 catches + deep skiff',fish:[['Abyssal eel','🐍',8,24,28],['Moon shark','🦈',12,32,34],['Black marlin','🐟',10,28,31],['The pale one','🐙',14,38,38]]}
  ];
  const fish = zones.flatMap(z=>z.fish.map(f=>({name:f[0],emoji:f[1],min:f[2],max:f[3],price:f[4]})));
  const tips=['“The fish bite best when you’re not watching. So, you know, relax.”','“A fish is just a story that hasn’t happened yet.”','“You don’t need fancy gear. Unless you want it. The shop’s right there.”','“If the line goes tight, don’t panic. If the boat goes tight, maybe panic.”','“Big fish are like big stories. Add a pound and tell it twice.”'];
  let phase='ready', biteTimeout=null, biteStarted=0, reelFrame=0, needle=0, needleDir=1, fight=null, toastTimer;
  const canvas=$('#ocean'), ctx=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

  function save(){localStorage.setItem(saveKey,JSON.stringify(state));}
  function priceFor(item){return Math.round(item.base*Math.pow(1.85,state[item.key]));}
  function rank(){return state.catches>=15?'Cove legend':state.catches>=8?'Regular':state.catches>=3?'Local':'Rookie';}
  function rankSub(){return state.catches>=15?'Level 4 · A name around here':state.catches>=8?'Level 3 · Knows the water':state.catches>=3?'Level 2 · Finding your feet':'Level 1 · Just getting started';}
  function render(){
    const zone=zones[state.zone];
    $('#coins').textContent=state.coins.toLocaleString();$('#fish-count').textContent=state.catches;
    $('#location-name').textContent=zone.name.toUpperCase();$('#location-detail').textContent=zone.detail;
    $('#depth-label').textContent=zone.depth;$('#water-temp').textContent=zone.water;
    $('#weather-title').textContent=zone.weather;$('#weather-temp').textContent=zone.temp;
    $('#ocean').setAttribute('aria-label',`A fishing boat at ${zone.name}`);
    $('#record-weight').innerHTML=`${state.best.toFixed(1)} <i>lb</i>`;
    $('#best-catch').textContent=state.best?`Best catch ${state.best.toFixed(1)} lb`:'Best catch —';
    $('#rank-label').textContent=rank();$('#next-rank').textContent=rankSub();
    $('#boss-count').textContent=`${state.bosses.length} / 3`;
    $('#day-label').textContent=`DAY ${String(1+Math.floor(state.catches/5)).padStart(2,'0')}`;
    $('#boss-list').innerHTML=bosses.map((b,i)=>{
      const caught=state.bosses.includes(i),available=b.requirement(state);
      return `<div class="boss-row"><div class="boss-avatar ${available?'':'locked'}">${caught?'🏆':b.emoji}</div><div class="boss-info"><strong>${b.name}</strong><span class="boss-meta">${caught?'A story for the ages':available?b.kind:b.need}</span></div><span class="boss-tag ${caught?'caught-tag':available?'':'locked-tag'}">${caught?'CAUGHT':available?'READY':'LOCKED'}</span></div>`;
    }).join('');
    $('#upgrade-list').innerHTML=upgrades.map(u=>{
      const level=state[u.key],price=priceFor(u),max=level>=3;
      return `<div class="upgrade-row"><div class="upgrade-emoji">${u.icon}</div><div class="upgrade-info"><strong>${u.name}</strong><span class="upgrade-meta">${max?'All tuned up':u.desc}</span></div><span class="upgrade-level">${max?'MAX':`${level}/3`}</span><button class="buy-button ${max?'maxed':''}" data-buy="${u.key}" ${state.coins<price||max?'disabled':''}>${max?'DONE':`¢ ${price}`}</button></div>`;
    }).join('');
  }
  function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2100);}
  function setAction(label,title,description,step,disabled=false){$('#button-label').textContent=label;$('#action-title').textContent=title;$('#action-description').textContent=description;$('#step-label').textContent=step;$('#action-button').disabled=disabled;}
  function ready(){phase='ready';$('#timing-wrap').classList.remove('visible');$('#cast-progress').classList.remove('show');$('#bite-banner').classList.remove('show');setAction('CAST A LINE','The water’s calling.','Cast a line and see what the cove has in store.','READY WHEN YOU ARE');}
  function cast(){phase='waiting';$('#timing-wrap').classList.remove('visible');$('#cast-progress').classList.add('show');$('#bite-banner').classList.remove('show');setAction('LINE IN THE WATER','A little patience…','There’s a nibble out there with your name on it.','WAIT FOR A BITE',true);let progress=0;const bar=$('#cast-progress span');bar.style.width='0%';const wait=1550+Math.random()*1200;const interval=setInterval(()=>{progress+=100/(wait/80);bar.style.width=`${Math.min(100,progress)}%`;if(progress>=100)clearInterval(interval);},80);biteTimeout=setTimeout(()=>{phase='bite';biteStarted=performance.now();needle=0;needleDir=1;$('#bite-banner').classList.add('show');$('#bite-message').textContent='A bite! Reel it in!';$('#timing-wrap').classList.add('visible');$('#cast-progress').classList.remove('show');setAction('REEL NOW','There it is!','Tap when the marker crosses the green.','IT’S ON THE LINE');biteTimeout=setTimeout(()=>{if(phase==='bite'){toast('The fish slipped away. Have another go!');ready();}},7000);},wait);}
  function catchFish(){clearTimeout(biteTimeout);phase='caught';$('#bite-banner').classList.remove('show');$('#timing-wrap').classList.remove('visible');$('#cast-progress').classList.remove('show');const bias=Math.min(.42,state.bait*.12);const zoneFish=zones[state.zone].fish.map(f=>({name:f[0],emoji:f[1],min:f[2],max:f[3],price:f[4]}));const idx=Math.min(zoneFish.length-1,Math.floor((Math.random()+bias)*zoneFish.length));const f=zoneFish[idx];const weight=+(f.min+Math.random()*(f.max-f.min)+state.boat*.6).toFixed(1);const precision=Math.abs(needle-.5);const multiplier=precision<.08?1.45:precision<.17?1.15:1;const value=Math.round((weight*f.price+state.bait*3)*multiplier);state.coins+=value;state.catches++;state.best=Math.max(state.best,weight);state.day=1+Math.floor(state.catches/5);save();render();
    $('#catch-art').textContent=f.emoji;$('#catch-kicker').textContent=multiplier>1.2?'PERFECT REEL!':'NICE ONE';$('#catch-title').textContent=multiplier>1.2?'Right on the money.':weight>8?'A real whopper!':'A little beauty.';$('#catch-description').textContent=`You landed a ${f.name.toLowerCase()} from ${zones[state.zone].name}.`;$('#catch-weight').textContent=`${weight.toFixed(1)} lb`;$('#catch-value').textContent=`+${value} coins`;$('#modal-backdrop').hidden=false;}
  function action(){if(phase==='ready'){cast();return}if(phase==='bite'){catchFish();return}if(phase==='fight'){bossTap();}}
  $('#action-button').addEventListener('click',action);
  $('#upgrade-list').addEventListener('click',e=>{const key=e.target.closest('[data-buy]')?.dataset.buy;if(!key)return;const item=upgrades.find(u=>u.key===key);if(state[key]>=3)return;const price=priceFor(item);if(state.coins<price){toast('A few more coins and it’s yours.');return;}state.coins-=price;state[key]++;save();render();toast(`${item.name} upgraded!`);});
  $('#catch-continue').addEventListener('click',()=>{ $('#modal-backdrop').hidden=true;ready(); });
  $('#modal-close').addEventListener('click',()=>{ $('#modal-backdrop').hidden=true;ready(); });
  $('#modal-backdrop').addEventListener('click',e=>{if(e.target.id==='modal-backdrop'){e.currentTarget.hidden=true;ready();}});
  document.addEventListener('keydown',e=>{if(e.code==='Space'&&$('#modal-backdrop').hidden){e.preventDefault();action();}if(e.key==='Escape'&&!$('#modal-backdrop').hidden){$('#modal-backdrop').hidden=true;ready();}});
  $('#tip-text').textContent=tips[Math.floor(Math.random()*tips.length)];

  // A small, entirely local canvas scene: layered coast, shimmering water, bobbing skiff, and line.
  let cw=0,ch=0,dpr=1,t=0;
  function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);cw=r.width;ch=r.height;canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
  function ellipse(x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
  function draw(){if(!cw||!ch)return;t+=reduced?0:.016;const w=cw,h=ch;ctx.clearRect(0,0,w,h);
    // Soft evening sky and distant headlands
    let sky=ctx.createLinearGradient(0,0,0,h*.6);sky.addColorStop(0,'#263b39');sky.addColorStop(.65,'#78816c');sky.addColorStop(1,'#c09b6c');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h*.59);
    const sx=w*.76,sy=h*.31;const glow=ctx.createRadialGradient(sx,sy,2,sx,sy,80);glow.addColorStop(0,'#f0c88755');glow.addColorStop(1,'#f0c88700');ctx.fillStyle=glow;ctx.fillRect(sx-80,sy-80,160,160);ellipse(sx,sy,15,15,'#e8c48b');
    ctx.fillStyle='#34473e';ctx.beginPath();ctx.moveTo(0,h*.49);ctx.quadraticCurveTo(w*.1,h*.4,w*.23,h*.46);ctx.quadraticCurveTo(w*.36,h*.5,w*.48,h*.4);ctx.lineTo(w*.58,h*.51);ctx.quadraticCurveTo(w*.77,h*.44,w*.9,h*.49);ctx.lineTo(w,h*.43);ctx.lineTo(w,h*.61);ctx.lineTo(0,h*.61);ctx.fill();
    ctx.fillStyle='#435248';ctx.beginPath();ctx.moveTo(0,h*.53);ctx.quadraticCurveTo(w*.14,h*.49,w*.25,h*.55);ctx.quadraticCurveTo(w*.38,h*.59,w*.48,h*.5);ctx.lineTo(w*.58,h*.57);ctx.quadraticCurveTo(w*.75,h*.48,w*.85,h*.54);ctx.lineTo(w,h*.5);ctx.lineTo(w,h*.65);ctx.lineTo(0,h*.65);ctx.fill();
    const water=ctx.createLinearGradient(0,h*.55,0,h);water.addColorStop(0,'#47736a');water.addColorStop(.35,'#1f5550');water.addColorStop(1,'#103735');ctx.fillStyle=water;ctx.fillRect(0,h*.56,w,h*.44);
    // Horizon glimmer and wandering water strokes
    for(let i=0;i<30;i++){const y=h*(.59+(i/30)*.38),x=((i*83+t*11)%(w+90))-35,len=12+(i*13%39);ctx.globalAlpha=.08+(i%4)*.025;ctx.strokeStyle=i%3?'#d3c18d':'#a6d2b4';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y+Math.sin(t*1.5+i)*1.5);ctx.lineTo(x+len,y+Math.sin(t*1.5+i)*1.5);ctx.stroke();}ctx.globalAlpha=1;
    // Shore grasses and tiny cottage lights
    for(let i=0;i<8;i++){const x=w*(.04+i*.13),y=h*(.54+(i%2)*.028);ctx.strokeStyle='#2f483a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y+12);ctx.quadraticCurveTo(x-4,y+3,x-7-(i%3),y-1);ctx.moveTo(x,y+12);ctx.quadraticCurveTo(x+3,y+3,x+7,y-4);ctx.stroke();}
    const bx=w*.49,by=h*.71+Math.sin(t*2)*2.3;ellipse(bx+20,by+17,75,5,'#0b2725aa');
    // skiff hull
    ctx.fillStyle='#b07b49';ctx.beginPath();ctx.moveTo(bx-65,by);ctx.quadraticCurveTo(bx-44,by+24,bx+39,by+18);ctx.lineTo(bx+65,by-1);ctx.quadraticCurveTo(bx+5,by+7,bx-65,by);ctx.fill();ctx.strokeStyle='#d0a36a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx-54,by+4);ctx.lineTo(bx+48,by+4);ctx.stroke();
    ctx.fillStyle='#d9d0ad';ctx.beginPath();ctx.moveTo(bx-14,by-2);ctx.lineTo(bx-11,by-44);ctx.lineTo(bx+9,by-42);ctx.lineTo(bx+15,by-1);ctx.closePath();ctx.fill();
    // Angler, cap and rod
    ellipse(bx+1,by-50,6,7,'#d59b69');ctx.fillStyle='#23302b';ctx.beginPath();ctx.arc(bx+1,by-51,7,Math.PI,Math.PI*2);ctx.fill();ctx.fillRect(bx-6,by-52,14,3);
    ctx.strokeStyle='#29362e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(bx-10,by-27);ctx.lineTo(bx-19,by-10);ctx.stroke();ctx.strokeStyle='#8f6c44';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx+9,by-41);ctx.quadraticCurveTo(bx+42,by-82,bx+77,by-75);ctx.stroke();
    const bobX=bx+77+Math.sin(t*2)*4,bobY=h*(phase==='bite'?.72:.77)+Math.sin(t*2.2)*3;ctx.strokeStyle='#d6ddbe99';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(bx+77,by-75);ctx.quadraticCurveTo(bx+93,h*.58,bobX,bobY);ctx.stroke();ellipse(bobX,bobY,4,5,'#ef9c69');ellipse(bobX,bobY-3,3,2,'#f0d9a5');
    // Near-side reeds
    for(let i=0;i<7;i++){let x=w*(.05+i*.16),base=h*.99;ctx.strokeStyle='#83a07177';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,base);ctx.quadraticCurveTo(x+2,base-14,x+(i%2?4:-3),base-27-(i%3)*5);ctx.stroke();}
  }
  function animate(){draw();if(!reduced)requestAnimationFrame(animate);}
  new ResizeObserver(resize).observe(canvas);
  if(reduced)resize();else{resize();requestAnimationFrame(animate);}

  // Sweet spot timing is a looping action, not a random pass/fail gate.
  function animateNeedle(){if(phase==='bite'){needle+=needleDir*(.0035+state.rod*.0003);if(needle>=.98){needle=.98;needleDir=-1}if(needle<=.02){needle=.02;needleDir=1}$('#timing-needle').style.left=`${needle*100}%`;}requestAnimationFrame(animateNeedle);}
  requestAnimationFrame(animateNeedle);
  function bossTap(){if(!fight)return;fight.progress++;const fill=$('#fight-fill');fill.style.width=`${Math.min(100,fight.progress/fight.target*100)}%`;if(fight.progress>=fight.target){winBoss();return;}$('#button-label').textContent=`PULL! ${fight.progress}/${fight.target}`;}
  function winBoss(){const index=fight.index,b=bosses[index];state.bosses.push(index);const reward=[260,520,950][index];state.coins+=reward;state.catches+=2;state.best=Math.max(state.best,[18,36,62][index]);save();render();phase='ready';document.querySelector('.catch-modal').classList.remove('boss-modal');$('#catch-continue').style.display='';$('#modal-close').style.display='';$('#catch-continue').onclick=null;$('#modal-backdrop').hidden=false;$('#catch-art').textContent='🏆';$('#catch-kicker').textContent='COVE LEGEND';$('#catch-title').textContent=`You caught ${b.name}!`;$('#catch-description').textContent=`The whole cove will be talking about this. +2 catches counted.`;$('#catch-weight').textContent=b.weight;$('#catch-value').textContent=`+${reward} coins`;$('#catch-continue').textContent='BACK TO THE COVE  →';fight=null;}
  function startBoss(index){const b=bosses[index];if(!b.requirement(state)){toast(`Not quite yet — ${b.need.toLowerCase()}.`);return;}if(state.bosses.includes(index)){toast(`${b.name} is already in your album!`);return;}fight={index,progress:0,target:8+index*3};phase='fight';$('#modal-backdrop').hidden=false;const modal=document.querySelector('.catch-modal');modal.classList.add('boss-modal');$('#catch-art').innerHTML=`<div class="boss-modal-art">${b.emoji}</div>`;$('#catch-kicker').textContent='BOSS FIGHT';$('#catch-title').textContent=`${b.name} is on the line!`;
    $('#catch-description').innerHTML=`<div class="fight-hint">Tap the button ${fight.target} times to reel in this legend.</div><div class="boss-fight-meter"><span id="fight-fill"></span></div>`;$('#catch-weight').textContent=b.weight;$('#catch-value').textContent='';$('#catch-continue').textContent='LET IT GO';$('#catch-continue').onclick=()=>{if(phase==='fight'){fight=null;phase='ready';modal.classList.remove('boss-modal');$('#modal-backdrop').hidden=true;ready();}};
    // Hide the standard catch modal button; move fight controls to the primary action.
    $('#catch-continue').style.display='none';$('#modal-close').style.display='none';$('#action-button').disabled=false;setAction('PULL! 0/'+fight.target,`${b.name} is fighting back!`,'Keep tapping to bring the legend in.','BOSS ON THE LINE');$('#modal-backdrop').hidden=true;toast(`Boss fight! ${fight.target} pulls to land ${b.name}.`);
  }
  function renderWorld(){
    $('#world-regions').innerHTML=zones.map((z,i)=>{
      const available=z.unlock(state),visited=state.visited.includes(i),current=state.zone===i;
      return `<button class="region-card ${current?'current':''} ${available?'':'locked'}" data-zone="${i}" ${available?'':'disabled'}><span class="region-number">0${i+1}</span><span class="region-art">${['🏝️','🌾','🪸','🏔️','🌑'][i]}</span><span class="region-info"><strong>${z.name}</strong><small>${available?z.detail:z.need}</small></span><span class="region-status">${current?'NOW HERE':visited?'RETURN':'TRAVEL'}</span></button>`;
    }).join('');
  }
  $('#open-map').addEventListener('click',()=>{renderWorld();$('#world-backdrop').hidden=false;});
  $('#map-close').addEventListener('click',()=>{$('#world-backdrop').hidden=true;});
  $('#world-backdrop').addEventListener('click',e=>{if(e.target.id==='world-backdrop')e.currentTarget.hidden=true;});
  $('#world-regions').addEventListener('click',e=>{
    const card=e.target.closest('[data-zone]');if(!card)return;
    const i=Number(card.dataset.zone),z=zones[i];
    if(!z.unlock(state)){toast(`Locked — ${z.need.toLowerCase()}.`);return;}
    state.zone=i;if(!state.visited.includes(i))state.visited.push(i);save();render();renderWorld();$('#world-backdrop').hidden=true;ready();toast(`Arrived at ${z.name}.`);draw();
  });

  // Local legends are a clickable catch log: ready bosses can be challenged from their row.
  $('#boss-list').addEventListener('click',e=>{const row=e.target.closest('.boss-row');if(!row)return;const i=[...$('#boss-list').children].indexOf(row);if(i>=0&&!state.bosses.includes(i)&&bosses[i].requirement(state))startBoss(i);else if(i>=0&&!state.bosses.includes(i))toast(bosses[i].need);});
  $('#boss-list').style.cursor='pointer';
  const originalReady=ready;
  const oldSetAction=setAction;
  // A boss is fought on the main action button; normal fishing resumes when it is caught.
  const modalClose=$('#modal-close');modalClose.addEventListener('click',()=>{if(phase==='fight'){fight=null;phase='ready';document.querySelector('.catch-modal').classList.remove('boss-modal');$('#catch-continue').style.display='';$('#modal-close').style.display='';ready();}});
  render();ready();
})();
