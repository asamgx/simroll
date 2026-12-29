import { dress, dressOne, front } from './art.js'
import { filterFile, table, put, tri } from './files.js'
import { openRaw, RAW } from './raw.js'
import { parseRecipe, recipe, known, GREY } from './convert.js'
import { playground, toLink, fromLink } from './play.js'
import { readInfo, writeInfo, withInfo } from './exif.js'
import { infoPage } from './info.js'
import { backupFile, readBackup } from './backup.js'
import { darkroom, secret } from './darkroom.js'
import { fullScreen } from './zoom.js'
window.openRaw=openRaw;window.isRaw=n=>RAW.test(n)
const $=s=>document.querySelector(s),D=Math.min(2,devicePixelRatio||1);await document.fonts.load('900 40px Anybody').catch(()=>{});const looks=dress(FL.looks)
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e},link=(t,href)=>el('a',{href,target:'_blank',rel:'noopener'},t)
const has=(...t)=>l=>t.some(x=>l.tags?.includes(x)),colour=l=>!l.bw,bw=l=>l.bw,FILM=/kodak|kodachrome|fujicolor|superia|cinestill|ilford|agfa|portra|ektachrome|ecn-2|t-max/i
const mine=l=>l.mine,fav=l=>FL.favs.has(l.id),KINDS=[['Film simulations',l=>l.film,[['All',()=>1],['Favourites',fav],['Colour',colour],['Black and white',bw]]],['Recipes',l=>!l.film,[['All',()=>1],['Favourites',fav],['Yours',mine],['Classic films',l=>FILM.test(l.name)],['Daylight',has('daylight')],['Portrait',has('portrait')],['Night and indoor',has('night','indoor')],['Black and white',bw]]]]
// On the site every look has its own address, made by make_pages.py: the page says which look and which sample photo to open with
const PAGE=document.documentElement.dataset,PAGED='look' in PAGE,HERE=new URL('.',location.href).href,START=looks.find(l=>l.id===(PAGE.look||'classic-chrome')),NAMES='Simroll: Fujifilm film simulations and recipes for any photo';let at0=START
function address(l){if(!PAGED||l===at0)return;at0=l;history.replaceState(null,'',l.mine?HERE:HERE+l.id);document.title=l.mine?NAMES:`${l.name.replace(/ recipe$/,'')} Fujifilm ${l.film?'film simulation':'recipe'} | Simroll`}
let cur=START,k=1,cmp=true,pos=.5,held=false,list=looks,kind=0,chip=0,grain='recipe'
const wide=matchMedia('(min-width:900px)'),art=(l,w=200)=>{const c=el('canvas',{width:w,height:w*1.36});front(c.getContext('2d'),l,0,0,w,w*1.36);return c},box=l=>el('button',{ariaLabel:l.name,onclick:()=>choose(l)},art(l)),boxes=new Map(looks.map(l=>[l,box(l)])),newBoxes=[el('button',{className:'new',onclick:()=>play({name:'New recipe',s:{}})},'Create a recipe'),el('button',{className:'new',onclick:()=>pasteSheet()},'Paste a recipe')],backUp=el('button',{className:'new',onclick:()=>backupSheet()},'Back up or load')
const grainOf=()=>{const own=FL.mix(cur).grain;return grain==='recipe'?own:grain==='off'?'off':grain+'-'+(own.split('-')[1]||'small')},opts=()=>({...FL.mix(cur),grain:grainOf(),strength:k})
let ready=false   // false until the first photo is there
function draw(){if(ready)FL.paint($('#photo'),held?null:cur.id,held?{}:{...opts(),split:cmp?pos:0})}
function size(){const s=$('#stage'),cs=getComputedStyle(s),W=s.clientWidth-parseFloat(cs.paddingLeft)*2,H=s.clientHeight,z=Math.min(W/FL.photo.w,H/FL.photo.h),w=Math.floor(FL.photo.w*z),h=Math.floor(FL.photo.h*z),c=$('#photo');if(w<2||h<2)return;c.width=w*D;c.height=h*D;c.style.width=w+'px';c.style.height=h+'px';bar();draw();name()}
const bar=()=>$('#bar').style.left=pos*100+'%',name=()=>{const e=$('#nm');e.textContent=cur.name;e.style.fontSize='100px';const w=e.offsetWidth,max=e.parentNode.clientWidth;e.style.fontSize=Math.min(wide.matches?40:30,max/w*100)+'px'}
const GR=[['recipe','As recipe'],['off','Off'],['weak','Weak'],['strong','Strong']]
function grains(){$('#grow').replaceChildren(...GR.map(([v,t])=>{const b=el('button',{onclick:()=>{grain=v;grains();draw()}},v==='recipe'&&cur.film?'As made':t);b.setAttribute('aria-pressed',grain===v);return b}))}
// Night recipes that take out a lot of red: they fix orange lamp light, and turn daylight blue-green
const NIGHT=l=>l.tags?.includes('night')&&!l.bw&&l.s?.r<=-6
// With red at -9 the camera brightened our one night test photo by about 15%, which a filter can't know
const LIFT=['pushed-cinestill-800t','expired-ecn2-100t','classic-bw']
const star=()=>$('#star').setAttribute('aria-pressed',fav(cur));$('#star').onclick=()=>{FL.fav(cur.id);star();if(chip===1)tray(1)}
// Says so on the photo when a look takes a moment to arrive
let late;const edited=()=>{clearTimeout(late);const t=$('#cmpui .r');t.textContent='Edited';if(!FL.has(cur.id))late=setTimeout(()=>{if(!FL.has(cur.id))t.textContent='Loading…'},250)}
function choose(l,scroll){cur=l;$('#tweak').textContent=l.mine?'Edit':'Tweak';address(l);star();name();grains();$('#sub span').textContent=l.film?(l.estimated?'Film simulation, estimated':'Film simulation'):NIGHT(l)?'Made for night. Turns daylight teal.':FL.facts(l)+(l.by?`. By ${l.by}`:'');for(const[x,b]of boxes)b.setAttribute('aria-pressed',x===l);draw();edited();table(l.id).then(t=>{FL.full(l.id,t);if(cur===l){edited();draw();dispatchEvent(new Event('look'))}}).catch(()=>{if(cur===l&&!FL.has(l.id)){clearTimeout(late);$('#cmpui .r').textContent='Not loaded';FL.say('That look didn’t load. Check your connection and tap it again.',5000)}});if(scroll){const b=boxes.get(l),t=$('#tray');wide.matches?t.scrollTop=b.offsetTop-t.clientHeight/2+58:t.scrollLeft=b.offsetLeft-t.clientWidth/2+43}}
const press=(box,i)=>[...box.children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
function tray(i){chip=i;list=looks.filter(l=>KINDS[kind][1](l)&&KINDS[kind][2][i][1](l));$('#tray').replaceChildren(...(kind===1&&(i===0||i===2)?newBoxes:[]),...(kind===1&&i===2?[backUp]:[]),...list.map(l=>boxes.get(l)),...(i===1&&!list.length?[el('p',{className:'none'},'Tap the star next to a name to keep it here.')]:[]));press($('#chips'),i);$('#tray').scrollTo(0,0);if(list.includes(cur))choose(cur,true)}
function show(i){kind=i;press($('#kinds'),i);$('#chips').replaceChildren(...KINDS[i][2].map(([t],j)=>el('button',{onclick:()=>tray(j)},t)));$('#chips').scrollTo(0,0);tray(0)}
const step=d=>{if(!list.length||P.on)return;const i=list.indexOf(cur);choose(list[(i+d+list.length)%list.length],true)}
const counts=()=>$('#kinds').replaceChildren(...KINDS.map(([t,f],i)=>{const b=el('button',{onclick:()=>show(i)},`${t} (${looks.filter(f).length})`);b.setAttribute('aria-pressed',i===kind);return b}));counts()
$('#cmp').onclick=()=>{cmp=!cmp;$('#cmp').setAttribute('aria-pressed',cmp);$('#cmpui').hidden=!cmp;$('#wrap').classList.toggle('cmp',cmp);draw()}
const PAN=[['#str','#srow'],['#gra','#grow']];PAN.forEach(([b,r])=>$(b).onclick=()=>{const open=$(r).hidden;PAN.forEach(([x,y])=>{const on=open&&y===r;$(y).hidden=!on;$(x).setAttribute('aria-pressed',on)});$('#sub').hidden=open;$('#mid').classList.toggle('idle',!open)})
$('#k').oninput=e=>{k=e.target.value/100;$('#srow output').textContent=e.target.value+'%';draw()}
const w=$('#wrap');let d=null,t;const at=e=>{const r=w.getBoundingClientRect();pos=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));bar();draw()},hold=v=>{held=v;$('#orig').hidden=!v;draw()}
w.onpointerdown=e=>{d=e.clientX;w.setPointerCapture(e.pointerId);if(cmp)at(e);else t=setTimeout(()=>hold(true),180)};w.onpointermove=e=>{if(d===null)return;if(cmp)at(e);else if(Math.abs(e.clientX-d)>12&&!held)clearTimeout(t)};w.onpointerup=e=>{if(d===null)return;clearTimeout(t);const m=e.clientX-d,h=held;d=null;if(cmp)return;if(h)hold(false);else if(Math.abs(m)>45)step(m<0?1:-1)};w.onpointercancel=()=>{clearTimeout(t);d=null;if(held)hold(false)};w.oncontextmenu=e=>e.preventDefault()
addEventListener('keydown',e=>{if(P.on||e.target.type==='range'||S.open||$('#full').open)return;if(e.key==='ArrowRight'){step(1);e.preventDefault()}if(e.key==='ArrowLeft'){step(-1);e.preventDefault()}})

// The sheet: get the filter, read about it, or choose a photo
const S=$('#sheet'),close=()=>el('button',{className:'b',onclick:()=>S.close()},'Close'),fill=(...c)=>{S.classList.remove('wide','lab');S.replaceChildren(el('div',{className:'in'},...c));if(!S.open)S.showModal();S.scrollTop=0};S.onclick=e=>{if(e.target===S)S.close()}
const steps=(...x)=>el('ol',{},...x.map(t=>el('li',{},t))),h=t=>el('h3',{},t),p=(...t)=>el('p',{},...t)
const word=v=>v[0].toUpperCase()+v.slice(1).replace(/-(\d)/,' $1'),sg=v=>+v>0?'+'+ +v:+v<0?'−'+-v:'0'
function settings(l){const s=l.s,[a,z]=s.grain.split('-'),wb=s.wb==='kelvin'?s.kelvin+' K':word(s.wb),R=[['Film simulation',FL.SIM[s.sim]||s.sim],['Grain',s.grain==='off'?'Off':`${word(a)}, ${z}`],['Color Chrome Effect',word(s.cce)],['Color Chrome FX Blue',word(s.fxb)],['White balance',`${wb}, ${sg(s.r)} red, ${sg(s.b)} blue`],s.dr==null?null:['Dynamic range',s.dr==='auto'?'Auto':'DR'+s.dr],['Highlight',sg(s.hl)],['Shadow',sg(s.sh)],l.bw?null:['Color',sg(s.col)],s.warm||s.green?['Black and white toning',`${sg(s.warm)} warm/cool, ${sg(s.green)} magenta/green`]:null,['Sharpness',sg(s.sharp)],s.nr==null?null:['Noise reduction',sg(s.nr)],['Clarity',sg(s.clarity)],+s.ev?['Exposure',sg(s.ev)]:null].filter(Boolean);return el('dl',{},...R.flatMap(([x,y])=>[el('dt',{},x),el('dd',{},y)]))}
let app='lightroom'
const tested=looks.filter(l=>!l.film&&l.converter),avg=k=>(tested.reduce((a,l)=>a+l[k],0)/tested.length).toFixed(1)

// Recipes people paste in. They are kept in this browser only
const store=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage[k]||'null');localStorage[k]=JSON.stringify(v)}catch{return null}}
let waiting=store('simroll-recipes')||[]   // saved, but not on the shelf yet: still loading, or it didn't load this time
const saved=()=>[...looks.filter(mine).map(({id,name,url,s,from})=>({id,name,url,s,from})),...waiting.filter(r=>!FL.by[r.id])],keep=()=>store('simroll-recipes',saved())
let turn=Promise.resolve();const shelve=()=>turn=turn.then(fillShelf)   // one at a time
async function fillShelf(){for(const r of[...waiting].reverse())if(!FL.by[r.id])await build(r).catch(e=>console.warn('Saved recipe skipped',e));waiting=waiting.filter(r=>!FL.by[r.id])}
const startOf=id=>{const l=FL.by[id];return l&&!l.film&&!l.mine&&l.match?l:null}
async function build({id,name,url,s,from}){
  const start=known(s)||startOf(from),T=await recipe(s,start),g=tri(T,.5,.5,.5),l={id,name,url,s,from:start?.id,mine:true,sim:s.sim,grain:s.grain,clarity:s.clarity,cl:T.cl,bw:GREY.test(s.sim),tags:[],warm:(g[0]-g[2])*255}
  put(id,T);dressOne(l,looks);FL.add(l);FL.full(id,T);boxes.set(l,box(l));return l
}
function drop(l,quiet){if(quiet){boxes.delete(l);FL.remove(l);return}if(fav(l))FL.fav(l.id);boxes.delete(l);cur=looks.find(x=>x.id==='classic-chrome');FL.remove(l);keep();S.close();counts();show(1);choose(cur)}
const LABEL={sim:'film simulation',grain:'grain',cce:'Color Chrome Effect',fxb:'Color Chrome FX Blue',wb:'white balance',hl:'highlight',sh:'shadow',col:'color',clarity:'clarity'}
function pasteSheet(){
  const text=el('textarea',{id:'rt',placeholder:'Film Simulation: Classic Chrome\nGrain: Weak, Small\nWhite Balance: Auto, +2 Red & -4 Blue\nHighlight: -1\nShadow: -1\nColor: +2'}),out=el('div',{role:'status'}),go=el('button',{className:'b f go'},'Fill in the settings');let url=''
  go.onclick=()=>{
    const t=text.value.trim(),bad=m=>out.replaceChildren(el('p',{className:'err'},m));if(!t)return bad('Paste the recipe’s settings first.')
    if(/^https?:\/\/\S+$/.test(t)){if(t.includes('#recipe?')){S.close();return play(shared(t))}url=t;text.value='';return bad('This is a link, and the app can’t read other websites. Open the page, copy the settings and paste them here.')}
    const{settings:s,found}=parseRecipe(t);if(!s.sim)return bad('No film simulation found. Add a line such as “Film Simulation: Classic Chrome”.')
    if(found.length<2)return bad('Only the film simulation was found. Paste the other settings too, one per line.')
    const miss=Object.keys(LABEL).filter(k=>!found.includes(k)&&!(['col','cce','fxb'].includes(k)&&GREY.test(s.sim)));const same=known(s);S.close();play({name:'Pasted recipe',s,url,fresh:true});FL.say(same?`These are the settings of ${same.name} by ${same.by}, so you get its camera-tested filter.`:miss.length?`Settings filled in. Not found, so left at zero: ${miss.map(k=>LABEL[k]).join(', ')}.`:'Settings filled in. Check them, or change anything.',same||miss.length?7000:4000)
  }
  fill(el('div',{className:'top'},el('div',{},el('h2',{},'Paste a recipe'),p('Copy the settings from any Fujifilm recipe. You can check and change them next.')),close()),el('label',{className:'f',htmlFor:'rt'},'Settings'),text,out,go)
}
function backupSheet(){
  const n=saved().length,file=n&&backupFile(saved(),[...FL.favs]),out=el('div',{role:'status'}),pick=el('input',{type:'file',accept:'.json,application/json',hidden:true}),load=el('button',{className:'b go',onclick:()=>pick.click()},'Load from a file'),save=el('button',{className:'b f go'},n===1?'Save 1 recipe to a file':`Save ${n} recipes to a file`),bad=m=>out.replaceChildren(el('p',{className:'err'},m))
  save.onclick=()=>{const a=el('a',{href:URL.createObjectURL(file),download:file.name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e4);save.textContent='Saved ✓'}
  pick.onchange=async()=>{
    const f=pick.files[0];pick.value='';if(!f)return;const r=f.size<5e6?readBackup(await f.text().catch(()=>''),saved()):null;if(!r)return bad('That isn’t a Simroll backup. Choose the file you saved from here.')
    load.disabled=true;waiting=[...r.added,...waiting];keep();if(r.added.some(a=>!(store('simroll-recipes')||[]).some(b=>b.id===a.id))){waiting=waiting.filter(w=>!r.added.includes(w));load.disabled=false;return bad('This browser didn’t allow saving. Turn off private browsing and try again.')}
    await shelve();for(const id of r.favourites)if(FL.by[id]&&!FL.favs.has(id))FL.fav(id)
    const a=r.added.length,late=r.added.filter(x=>!FL.by[x.id]).length;S.close();counts();show(1);tray(2);star();FL.say((a?a===1?'1 recipe added.':a+' recipes added.':r.already?'You already have all of these.':'There were no recipes in that file.')+(a&&r.already?` You already had ${r.already}.`:'')+(late?` ${late} will show up when you’re back online.`:''),5000)
  }
  fill(el('div',{className:'top'},el('div',{},el('h2',{},'Back up your recipes'),p('Your recipes and favourites are only kept in this browser. Save them to a file to keep them safe, or load that file on another device.')),close()),...(n?[save,...(navigator.canShare?.({files:[file]})?[el('button',{className:'b go',onclick:()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')bad('Sharing didn’t work. Save the file instead.')})},'Send to another app')]:[])]:[]),load,pick,out,el('p',{className:'note'},'Loading adds to what you have here. It never replaces or deletes a recipe.'))
}
// The playground: starts from zero, a pasted recipe, a shared link, or any look
let before
const P=playground({el,films:looks.filter(l=>l.film),say:FL.say,photo:()=>$('#openb').click(),look:(l,T)=>{cur=l;FL.live(l,T);draw();dispatchEvent(new Event('look'))},save:r=>saveRecipe(r),changed:r=>history.replaceState(null,'',(PAGED?HERE+'playground':location.pathname+location.search)+'#'+toLink(r)),leave:dirty=>dirty||P.result().fresh?saveRecipe(P.result(),true):leave()})
const orig=el('button',{className:'b',id:'ho'},'Hold for original');orig.onpointerdown=e=>{e.stopPropagation();orig.setPointerCapture(e.pointerId);hold(true)};orig.onpointerup=orig.onpointercancel=orig.onblur=()=>{if(held)hold(false)};orig.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true)}};orig.onkeyup=()=>hold(false);w.append(orig)
const compare=on=>{cmp=on;$('#cmp').setAttribute('aria-pressed',on);$('#cmpui').hidden=!on;w.classList.toggle('cmp',on)}
function play(r){
  if(!P.on){before={look:cur,cmp,k,grain};compare(false);k=1;grain='recipe'}if(S.open)S.close();if(PAGED){at0=null;document.title='Fujifilm recipe playground | Simroll';history.replaceState(null,'',HERE+'playground'+(r.link||''))}
  P.open({...r,from:startOf(r.from)});size()
}
const tweak=l=>play(l.mine?{id:l.id,url:l.url,name:l.name,s:l.s,from:l.from}:{name:'My '+l.name.replace(/ recipe$/,''),s:l.film?{sim:l.id}:l.s,from:l.id}),shared=u=>{const r=fromLink(u);return{...r,name:r.name||'Shared recipe',fresh:true,link:u.slice(u.indexOf('#'))}}
function leave(l=before.look){P.close();compare(before.cmp);({k,grain}=before);if(!looks.includes(l))l=looks.find(x=>x.id==='classic-chrome');if(!PAGED)history.replaceState(null,'',location.pathname+location.search);if(S.open)S.close();cur=l;tray(chip);choose(l,list.includes(l));size()}
function saveRecipe(r,leaving){
  const own=r.id&&FL.by[r.id],nm=el('input',{type:'text',id:'rn',maxLength:40,value:r.name}),url=el('input',{type:'text',id:'ru',inputMode:'url',placeholder:'https://',value:r.url||''}),err=el('div',{role:'status'}),lab=(t,f)=>el('label',{className:'f',htmlFor:f.id},t)
  const go=(text,id,cls)=>{const b=el('button',{className:'b go '+cls},text);b.onclick=async()=>{b.disabled=true;try{const u=url.value.trim(),old=FL.by[id];if(old)drop(old,true);const l=await build({id:id||'mine-'+Date.now().toString(36),name:nm.value.trim()||'My recipe',url:/^https?:\/\//.test(u)?u:'',s:r.s,from:r.from});keep();counts();kind=1;leave(l);show(1);choose(l,true);FL.say('Saved to Yours')}catch(e){console.error(e);err.replaceChildren(el('p',{className:'err'},'That didn’t work. Check your connection and try again.'));b.disabled=false}};return b}
  fill(el('div',{className:'top'},el('div',{},el('h2',{},leaving?'Save it before you leave?':'Save recipe'),p('It is kept in this browser, under Recipes, Yours. From there you can get it for Lightroom or Snapseed, or share it.')),close()),lab('Name',nm),nm,...(r.url||r.fresh?[lab('Link to the original (optional)',url),url]:[]),err,go(own?'Save changes':'Save to Yours',own?r.id:'','f'),...(own?[go('Save as a new recipe','','')]:[]),...(leaving?[el('button',{className:'b go',onclick:()=>leave()},'Leave without saving')]:[]))
}
const SITE=PAGED?HERE:location.protocol==='file:'?'https://simroll.andrewsam.xyz/':HERE+'#'
function shareLook(l){
  const url=l.mine?(PAGED?HERE+'playground#':SITE)+toLink(l):SITE+l.id,b=el('button',{className:'b go'},l.mine?'Share this recipe':'Share this look'),show=()=>b.replaceWith(el('input',{type:'text',readOnly:true,value:url,ariaLabel:'Link to this look',onfocus:e=>e.target.select()}))
  b.onclick=async()=>{if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{return await navigator.share({title:l.name+' on Simroll',url})}catch(e){if(e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);b.textContent='Link copied'}catch{show()}};return b
}
function sheet(view){
  const l=cur,first=l.from&&FL.by[l.from],same=l.mine&&known(l.s),by=l.film?p('Film simulation'):p(l.by?'Recipe by '+l.by:!l.mine?'Recipe, creator unknown':same?`Your recipe, same settings as ${same.name} by ${same.by}`:first?`Your recipe, started from ${first.name} by ${first.by}`:'Your recipe'),top=el('div',{className:'top'},art(l,200),el('div',{},el('h2',{},l.name),by),close()),tabs=el('div',{className:'seg'},...[['get','Get filter'],['about','About']].map(([v,t])=>{const b=el('button',{onclick:()=>sheet(v)},t);b.setAttribute('aria-pressed',v===view);return b}))
  if(view==='about'){
    const score=l.id==='provia'?[]:[h('How close it is'),same?p(`These are the settings of ${same.name}, so this uses its camera-tested filter, a ${same.match}% match.`):first?p(`This starts from our camera-tested ${first.name} filter (${first.match}% match) and works out what you changed. A few small changes stay close to a real camera. The more you change, the more it relies on the settings alone, which averaged ${avg('converter')}% on ${tested.length} recipes.`):l.mine?p(`This filter is worked out from the settings alone. On ${tested.length} recipes we could check against a real camera, that method averaged ${avg('converter')}%. The ready-made recipes average ${avg('match')}%.`):l.estimated?p('This one is an estimate. There are no camera photos to check it against yet.'):l.untested?p(`Not camera-tested yet. This filter is worked out from the settings alone. On ${tested.length} recipes we could check, that method averaged ${avg('converter')}%.`):p(`${l.match}% match with a real Fujifilm camera JPEG. That is the share of the test photo where the colour difference is hard to see. Your own photos can differ more.${l.s&&(l.s.warm||l.s.green)?' Its tint is added from X-T4 measurements and is not part of the score.':l.s&&!l.bw&&!['auto','daylight'].includes(l.s.wb)?' Its white balance is added from X-T4 measurements for a daylight photo and is not part of the score.':''}`),...(LIFT.includes(l.id)?[p('At night this one comes out a little darker than the camera. Raising the brightness slightly afterwards brings it closer.')]:[])]
    return fill(top,tabs,...(l.film?[h('The look'),p(l.about),...score,h('Credits'),l.base==='abpy'?p('Colour is based on ',link('abpy’s Fujifilm camera profiles','https://github.com/abpy/FujifilmCameraProfiles'),' (CC BY-NC-SA 4.0), then corrected against camera photos.'):p(l.estimated?'Made for this project, estimated from recipes that use black and white looks.':'Made for this project from camera photos.')]:[...(l.mine?(l.url?[h('Where it came from'),p(link(l.url.replace(/^https?:\/\//,'').slice(0,60),l.url))]:[]):[h('Who made it'),l.by?p(`${l.by} created this recipe. `,link(l.by==='pratik2358'?'See their recipes on GitHub':'Read the original recipe',l.url)):p(`${l.aka?`We found this recipe under the name “${l.aka}”. `:''}We don’t know who created it. If you do, `,link('tell us on GitHub','https://github.com/asamgx/simroll/issues'),'.')]),h('Settings for a Fujifilm camera'),settings(l),el('button',{className:'b go',onclick:()=>tweak(l)},l.mine?'Edit this recipe':'Tweak this recipe'),...score,...(l.mine?[el('button',{className:'b go',onclick:()=>drop(l)},'Remove this recipe')]:[])]),shareLook(l))
  }
  const g=grainOf(),cl=FL.mix(l).clarity,two=g!=='off'||cl,GN=g==='off'?'':g.replace('-',', ')
  const dl=(what,text)=>{const b=el('button',{className:'b f go'},text);b.onclick=async()=>{b.disabled=true;b.textContent='Making the file…';try{const[n,f]=await filterFile(what,l,g,cl),a=el('a',{href:URL.createObjectURL(f),download:n});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e4);b.textContent=text+' ✓'}catch(e){console.error(e);b.textContent='That didn’t work. Try again'}b.disabled=false};return b}
  const apps=el('div',{className:'seg'},...[['lightroom','Lightroom'],['snapseed','Snapseed']].map(([v,t])=>{const b=el('button',{onclick:()=>{app=v;sheet('get')}},t);b.setAttribute('aria-pressed',v===app);return b}))
  const extra=[g!=='off'&&'grain',cl&&'clarity'].filter(Boolean).join(' and ')
  fill(top,tabs,h('Which app?'),(apps.style.marginTop='6px',apps),...(app==='lightroom'?[dl('lightroom',two?'1. Download the colour profile':'Download the colour profile'),...(two?[dl('lightroom-preset','2. Download the '+extra+' preset')]:[]),h('How to add it'),two?steps('In Lightroom, open a photo and tap Edit.','Open Profiles, tap ⋯, then Import Profiles, and choose the file that ends in “profile”.','Open Presets, tap ⋯, then Import Presets, and choose the file that ends in “preset”.',`On any photo, pick “${l.name}” in Profiles, then “${l.name}” in Presets.`):steps('In Lightroom, open a photo and tap Edit.','Open Profiles, tap ⋯, then Import Profiles, and choose the downloaded file.',`On any photo, pick “${l.name}” in Profiles.`),el('p',{className:'note'},'Use it on JPEG or HEIC photos. On RAW files the colours will be off.'+(two?' Grain and clarity in Lightroom are close, not exact.':''))]
  :[dl('snapseed','Download for JPEG photos'),dl('snapseed-dng','Download for RAW photos (DNG)'),h('How to add it'),steps('Update Snapseed to version 4.2 or later.','In Snapseed, open the menu, choose Manage Looks, and import the downloaded file.',`Open a photo, go to Looks and tap “${l.name}”.`,'For a DNG, tap ✓ on the first screen without changing anything, then use the look that ends in DNG.'),el('p',{className:'note'},two?`A Snapseed look holds colour only. ${g!=='off'?`Add grain (${GN}) yourself with the Grainy Film tool.`:''}${cl?` This recipe also has clarity ${sg(cl)}.`:''}`:'This look has no grain or clarity, so nothing is missing.')]))
}
$('#get').onclick=()=>sheet('get');$('#about').onclick=()=>sheet('about');$('#tweak').onclick=()=>tweak(cur)
$('#openb').onclick=()=>{const pic=(i,t)=>el('button',{onclick:()=>{S.close();opening('Opening the photo…',()=>FL.sample(i),()=>'That photo didn’t load. Check your connection and try again.')}},el('img',{src:DATA.thumbs[i],alt:'',style:`background:url(${DATA.blurs[i]}) center/cover`}),el('span',{},t));fill(el('div',{className:'top'},el('div',{},el('h2',{},'Choose a photo'),p('JPEG, HEIC or RAW. Your photo stays on this device.')),close()),el('button',{className:'b f go',onclick:()=>$('#file').click()},'Open your photo'),h('Or try a sample'),el('div',{className:'pics'},pic(0,'Desert'),pic(1,'Yellow houses'),pic(2,'Osaka alley, night')),el('p',{className:'note'},'All three are public domain (CC0). Desert and Yellow houses are from ',link('raw.pixls.us','https://raw.pixls.us'),', where the photographers are not named. Osaka alley is by lumoplank, from ',link('Wikimedia Commons','https://commons.wikimedia.org/wiki/File:Osaka_Neon_-_OsakaNeon6671.jpg'),'.'))}
$('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';S.close();if(f)load(f)};FL.drop(load)
const roll=el('div',{id:'roll',role:'status'});roll.innerHTML='<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42" fill="#c9c9cf"/><circle cx="48" cy="48" r="28" fill="#f7bd28"/><circle cx="48" cy="48" r="14" fill="#e2402b"/><circle class="go" cx="48" cy="48" r="35" pathLength="100"/></svg><span></span>'
// The roll fills while a photo opens. A RAW reports its steps, and between steps the ring keeps moving slowly
let busy=Promise.resolve(),jobs=0
function opening(text,work,failed){
  const me=++jobs,ring=roll.querySelector('.go'),step=v=>{if(me===jobs)ring.style.strokeDashoffset=100-v*100}
  roll.lastChild.textContent=text;ring.style.transition='none';step(0);w.append(roll);w.classList.add('opening');ring.getBoundingClientRect();ring.style.transition='';step(.12)
  return busy=(async()=>{let ok=false;try{ok=await work(step);if(ok&&me===jobs){reveal();if(FL.photo.raw?.small)FL.say('RAW opened at half size, to fit this device’s memory')}}catch(e){console.warn(e);if(me===jobs)FL.say(failed(),7000)}if(me===jobs){w.classList.remove('opening');roll.remove()}})()
}
const reveal=()=>{ready=true;size();const b=$('#blur');if(b&&w.classList.contains('wait')){w.classList.remove('wait');b.addEventListener('transitionend',()=>b.remove());setTimeout(()=>b.remove(),600)}}
function load(f){return opening(RAW.test(f.name)?'Opening your RAW photo…':'Opening your photo…',step=>FL.open(f,v=>step(v+.2)),()=>FL.cantOpen(f))}
$('#save').onclick=async()=>{
  const l=cur,info=el('p',{role:'status'},'Preparing the full-size photo…'),out=el('div',{},el('button',{className:'b f go',disabled:true},'Save to this device')),pic=el('canvas',{className:'dev'});fill(el('div',{className:'top'},el('div',{},el('h2',{},'Save photo'),info),close()),pic,out)
  try{
    await busy;if(!ready)throw Error('No photo yet');const o=opts(),z=Math.min(150/FL.photo.w,130/FL.photo.h),small=()=>FL.paint(pic,l.id,{...o,grain:'off'});pic.width=FL.photo.w*z*D;pic.height=FL.photo.h*z*D;pic.style.width=FL.photo.w*z+'px';small();FL.full(l.id,await table(l.id));small();draw();pic.classList.add('on')
    await new Promise(r=>setTimeout(r,60))   // the picture starts to develop before the heavy work
    const [{blob,w,h:hh,reduced},meta]=await Promise.all([FL.finished(l.id,o),FL.photo.file?readInfo(FL.photo.file).catch(()=>null):null]);if(!info.isConnected)return
    pic.classList.add('done');out.replaceChildren();const raw=FL.photo.raw,name=FL.nameFor(l.id);let file
    info.textContent=`${w} x ${hh} pixels, ${(blob.size/1e6).toFixed(1)} MB. ${reduced?'Smaller than the original, because this device can’t handle the full size.':raw?.small?'Half the RAW’s width and height, to fit this device’s memory.':raw?'Full resolution.':'Same pixel size as the original.'}`
    const get=el('button',{className:'b f go'},'Save to this device'),sw=el('input',{type:'checkbox',checked:store('simroll-location')!==false}),pack=()=>{file=withInfo(blob,meta&&writeInfo(meta,{width:w,height:hh,location:!sw.checked}),name);get.textContent='Save to this device'};pack();sw.onchange=()=>{store('simroll-location',sw.checked);pack()}
    get.onclick=()=>{const a=el('a',{href:URL.createObjectURL(file),download:file.name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e4);get.textContent='Saved ✓'}
    out.append(el('p',{className:'note'},'File name: '+name),...(meta?.gps?[el('label',{className:'sw'},'Remove location',sw)]:[]),get);if(navigator.canShare?.({files:[file]}))out.append(el('button',{className:'b go',onclick:()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')FL.say('Sharing didn’t work. Save the photo instead.')})},'Send to another app'))
    out.append(el('p',{className:'note'},(raw?'Your RAW is converted to a JPEG, which has less room for editing later. Keep the RAW, it is not changed.':'This is a new, high-quality JPEG. Your original is not changed.')+(meta?` The date and camera are kept${meta.gps?'':', and there is no location in this photo'}.`:'')))
  }catch(e){console.error(e);out.replaceChildren();pic.remove();info.textContent=ready?'That didn’t work. Try a smaller photo.':'There is no photo to save yet. Open one first.'}
}
const PAGES=['about','accuracy','credits'],info=v=>{fill(...infoPage(v,{el,link,h,p,close,looks,go:info}));S.classList.add('wide');history.replaceState(null,'','#'+v)};$('#info-b').onclick=()=>info('about');S.addEventListener('close',()=>{if(PAGES.includes(location.hash.slice(1)))history.replaceState(null,'',location.pathname+location.search)});const route=()=>{const v=location.hash.slice(1);if(v.startsWith('recipe?'))return play(shared(location.href));if(v==='playground')return play({name:'New recipe',s:{}});if(PAGES.includes(v))return info(v);const l=v&&looks.find(x=>x.id===v);if(l){S.close();show(l.film?0:1);choose(l,true);history.replaceState(null,'',location.pathname+location.search)}};addEventListener('hashchange',route)
w.addEventListener('pointerdown',()=>w.classList.add('drag'));for(const e of['pointerup','pointercancel','lostpointercapture'])w.addEventListener(e,()=>w.classList.remove('drag'))
secret($('h1'),darkroom({el,p,close,fill,S,looks,mix:FL.mix,store,say:FL.say}))
fullScreen({look:()=>cur,opts,step,done:size})
// The app is ready to use before its first photo is: a blurred copy holds the place, at the same size
FL.photo.w=+$('#blur').getAttribute('width');FL.photo.h=+$('#blur').getAttribute('height');addEventListener('resize',size);show(cur.film?0:1);choose(cur,true);size();new ResizeObserver(size).observe($('#stage'));document.body.classList.add('on');if('play'in PAGE&&!location.hash)play({name:'New recipe',s:{}});else route()
busy=(async()=>{const l=cur;try{const[ok]=await Promise.all([FL.sample(+PAGE.photo||0),FL.has(l.id)?0:table(l.id).then(t=>FL.full(l.id,t)).catch(()=>0)]);if(ok)reveal()}catch(e){console.warn(e);FL.say('The sample photo didn’t load. You can still open your own.',7000)}})();await busy
for(const src of DATA.thumbs)new Image().src=src   // ready before the photo chooser opens
if(!window.LUTS)document.body.append(el('script',{src:'previews.js',onload:()=>{edited();draw()}}))
await shelve()
counts();if(kind===1&&!P.on)tray(chip);if(/^#mine/.test(location.hash))route();window.ready=1
