const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const OkeyCore = require("./public/okey.js");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));
app.get("/health", (_, res) => res.json({ ok: true, app: "101 Okey Online" }));

const rooms = new Map();
const COLORS = ["Kırmızı", "Sarı", "Mavi", "Siyah"];
const uid = () => crypto.randomUUID();
const shuffle = a => {
  for (let i=a.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
};
function makeDeck() {
  const d=[];
  for (const color of COLORS) for(let n=1;n<=13;n++) for(let copy=0;copy<2;copy++)
    d.push({id:uid(),color,n,falseJoker:false});
  d.push({id:uid(),color:"Sahte",n:0,falseJoker:true},{id:uid(),color:"Sahte",n:0,falseJoker:true});
  return shuffle(d);
}
function isOkey(t, okey) { return !!t && !t.falseJoker && t.color===okey.color && t.n===okey.n; }
function isIndicator(t,room){return !!t&&!t.falseJoker&&t.color===room.indicator.color&&t.n===room.indicator.n;}
function valueOf(t, okey) {
  // Sahte okey, okey olan taşın yerine geçer (aynı renk ve sayı); joker değildir.
  return t.falseJoker ? okey.n : t.n;
}
function sortHand(hand,okey) {
  const rank=c=>COLORS.indexOf(c);
  hand.sort((a,b)=>(rank(a.color)-rank(b.color)) || a.n-b.n || Number(a.falseJoker)-Number(b.falseJoker));
}
function canGroup(tiles,okey) {
  if (!Array.isArray(tiles) || tiles.length<3 || tiles.length>13) return false;
  const wild=tiles.filter(t=>isOkey(t,okey)).length;
  const normal=tiles.filter(t=>!isOkey(t,okey)).map(t=>t.falseJoker?{...t,color:okey.color,n:okey.n}:t);
  if (!normal.length) return false;
  // Same-number group: distinct colors, maximum four tiles.
  const sameNumber=normal.every(t=>t.n===normal[0].n) &&
    new Set(normal.map(t=>t.color)).size===normal.length &&
    tiles.length<=4;
  if (sameNumber) return true;
  // Same-color run. Jokers can fill gaps; no duplicate natural numbers.
  const sameColor=normal.every(t=>t.color===normal[0].color) &&
    new Set(normal.map(t=>t.n)).size===normal.length;
  if (!sameColor) return false;
  const nums=normal.map(t=>t.n).sort((a,b)=>a-b);
  const span=nums[nums.length-1]-nums[0]+1;
  return span<=tiles.length && tiles.length<=13;
}
// Per içindeki taşları sıralar; okeyin hangi taşın yerine geçtiğini belirler.
function arrangeMeld(tiles,okey){
  const norm=t=>t.falseJoker?{color:okey.color,n:okey.n}:t;
  const wild=tiles.filter(t=>isOkey(t,okey)), nat=tiles.filter(t=>!isOkey(t,okey));
  if(!nat.length)return {kind:"run",tiles:tiles.slice(),points:tiles.length*okey.n};
  const v=nat.map(norm);
  if(tiles.length<=4 && v.every(t=>t.n===v[0].n) && new Set(v.map(t=>t.color)).size===v.length)
    return {kind:"set",tiles:[...nat,...wild],points:v[0].n*tiles.length};
  const nums=v.map(t=>t.n), len=tiles.length;
  const start=Math.min(Math.min(...nums),14-len);
  const w=wild.slice(), out=[];
  for(let n=start;n<start+len;n++){const i=nums.indexOf(n);out.push(i>=0?nat[i]:w.shift());}
  return {kind:"run",tiles:out,points:len*(2*start+len-1)/2};
}
function groupPoints(tiles,okey) { return arrangeMeld(tiles,okey).points; }
function canExtendSeries(meld,tiles,room){
 if(meld.kind!=="series"||tiles.length<1||tiles.length>2)return false;
 const okey=room.okey;
 const norm=t=>t.falseJoker?{color:okey.color,n:okey.n}:t;
 const incoming=tiles.map(norm);
 if(!canGroup([...meld.tiles,...tiles],okey))return false;
 const cur=arrangeMeld(meld.tiles,okey);
 // Okey de işlenebilir: per, okeyle birlikte aynı türde (seri ya da grup) geçerli kalmalı.
 if(tiles.some(t=>isOkey(t,okey)))return arrangeMeld([...meld.tiles,...tiles],okey).kind===cur.kind;
 const i=cur.tiles.findIndex(t=>!isOkey(t,okey));if(i<0)return false;
 const first=norm(cur.tiles[i]);
 const asSet=incoming.every(t=>t.n===first.n)&&cur.kind==="set";
 if(asSet)return true;
 let min=first.n-i,max=min+cur.tiles.length-1;
 for(const t of incoming.slice().sort((a,b)=>Math.abs(a.n-(min+max)/2)-Math.abs(b.n-(min+max)/2))){
  if(t.color!==first.color)return false;
  if(t.n===min-1&&t.n>=1)min--;else if(t.n===max+1&&t.n<=13)max++;else return false;
 }
 return true;
}
function isPair(a,b,okey) {
  if(!a||!b) return false;
  // Aynı renk ve sayıdaki iki taş ya da iki sahte okey; gerçek okey eksik eşin yerine geçer.
  if(okey&&(isOkey(a,okey)||isOkey(b,okey)))return true;
  if(a.falseJoker||b.falseJoker)return !!(a.falseJoker&&b.falseJoker);
  return a.color===b.color && a.n===b.n;
}
function findPairs(hand,okey) {
  const wild=okey?hand.filter(t=>isOkey(t,okey)):[];
  const remaining=hand.filter(t=>!wild.includes(t)), pairs=[], single=[];
  while(remaining.length){
    const t=remaining.shift(), j=remaining.findIndex(x=>isPair(t,x));
    if(j>=0)pairs.push([t,remaining.splice(j,1)[0]]);else single.push(t);
  }
  while(wild.length&&single.length)pairs.push([single.shift(),wild.shift()]);
  while(wild.length>=2)pairs.push([wild.shift(),wild.shift()]);
  return pairs;
}

function partitionMelds(tiles, okey) {
  // Seçilen taşların tamamını perlere böler; birden çok yol varsa en yüksek puanlısını seçer.
  if (tiles.length < 3 || tiles.length > 22) return null;
  const r = OkeyCore.solve(tiles, okey, true);
  return r ? r.groups : null;
}

function scorePenalty(kind, discardedOkey) {
  const base={normal:1,okey:2,hand:2,pair:2}[kind] ?? 1;
  return discardedOkey ? base*2 : base;
}
// Oyuncunun elindeki işlek taşları bulur: [{meldIndex,tileIds}]. Okeyi kendiliğinden harcamaz, atmak için bir taş bırakır.
function planLayoffs(p,room,onlyIds){
  if(!p||!p.opened)return [];
  const melds=room.tableMelds.map(m=>({kind:m.kind,tiles:m.tiles.slice()}));
  let pool=p.hand.filter(t=>onlyIds?onlyIds.includes(t.id):!isOkey(t,room.okey));
  let left=p.hand.length;const plan=[];
  const take=(meldIndex,tiles)=>{plan.push({meldIndex,tileIds:tiles.map(t=>t.id)});melds[meldIndex].tiles.push(...tiles);pool=pool.filter(t=>!tiles.includes(t));left-=tiles.length;};
  for(let moved=true;moved;){
    moved=false;
    for(let i=0;i<melds.length&&!moved;i++){
      if(melds[i].kind!=="series"||left<2)continue;
      const t=pool.find(t=>canExtendSeries(melds[i],[t],room));
      if(t){take(i,[t]);moved=true;}
    }
  }
  const pi=melds.findIndex(m=>m.kind==="pair");
  if(pi>=0)for(const pair of findPairs(pool.filter(t=>!isIndicator(t,room)),room.okey)){
    if(left<3)break;take(pi,pair);
  }
  return plan;
}
// Açmış oyuncu yandaki taşla ne indirebilir? {kind:"series"|"pair", ids} ya da null. Atmak için bir taş kalmalı.
function findSideUse(p,tile,room){
  const rest=p.hand.filter(t=>t.id!==tile.id).sort((a,b)=>isOkey(a,room.okey)-isOkey(b,room.okey));
  if(p.openType==="series"&&rest.length>=3){
    let best=null;
    for(let i=0;i<rest.length;i++)for(let j=i+1;j<rest.length;j++){
      const g=[tile,rest[i],rest[j]];if(!canGroup(g,room.okey))continue;
      const okeys=g.filter(t=>isOkey(t,room.okey)).length,points=groupPoints(g,room.okey);
      if(!best||okeys<best.okeys||(okeys===best.okeys&&points>best.points))best={okeys,points,ids:g.map(t=>t.id)};
    }
    if(best)return {kind:"series",ids:best.ids};
  }
  if(rest.length>=2&&room.tableMelds.some(m=>m.kind==="pair")&&!isIndicator(tile,room)){
    const mate=rest.find(t=>!isIndicator(t,room)&&isPair(tile,t,room.okey));
    if(mate)return {kind:"pair",ids:[tile.id,mate.id]};
  }
  return null;
}
function snapshot(room,viewerId) {
  const me=room.players.find(p=>p.id===viewerId);
  return {
    code:room.code,status:room.status,ownerId:room.ownerId,turn:room.turn,settings:room.settings,handNumber:room.handNumber||1,
    indicator:room.indicator,okey:room.okey,lastOpenTotal:room.lastOpenTotal||0,lastPairCount:room.lastPairCount||0,discardTop:room.discard.at(-1)||null,lastDiscards:room.lastDiscards||[null,null,null,null],
    drawCount:room.deck.length,notice:room.notice,winner:room.winner,scoreRows:scoreRows(room),handNumber:room.handNumber,lastHandResult:room.lastHandResult,
    sideUse:me?.mustUseTileId?findSideUse(me,me.hand.find(t=>t.id===me.mustUseTileId),room):null,
    workable:me?planLayoffs(me,room).flatMap(x=>x.tileIds):[],
    tableMelds:room.tableMelds.map(m=>({owner:m.owner,kind:m.kind,tiles:m.kind==="series"?arrangeMeld(m.tiles,room.okey).tiles:m.tiles})),
    players:room.players.map((p,i)=>({
      id:p.id,name:p.name,isBot:p.isBot,points:p.points,handCount:p.hand.length,
      opened:p.opened,openType:p.openType,drew:!!p.drew,initialDiscard:!!(room.firstDiscardPending&&i===room.turn),isCurrent:room.status==="playing"&&room.turn===i,
      hand:p.id===viewerId?p.hand:null
    }))
  };
}
function emitRoom(room) {
  for(const p of room.players) if(!p.isBot && p.socketId)
    io.to(p.socketId).emit("game:state",snapshot(room,p.id));
}
function getRoom(socket){return rooms.get(socket.data.roomCode);}
function idxOf(room,id){return room.players.findIndex(p=>p.id===id);}
function current(room){return room.players[room.turn];}
function canAct(room,p){return p.drew||room.firstDiscardPending;}
function isCurrentHuman(room,socket){const p=current(room);return p&&!p.isBot&&p.socketId===socket.id;}
function startHand(room) {
  const deck=makeDeck();
  let indicator=deck.pop();
  while(indicator.falseJoker){deck.unshift(indicator);indicator=deck.pop();}
  room.indicator=indicator;
  room.okey={color:indicator.color,n:indicator.n===13?1:indicator.n+1,indicatorColor:indicator.color,indicatorN:indicator.n};
  deck.unshift(indicator);
  room.deck=deck;room.discard=[];room.lastDiscards=[null,null,null,null];room.tableMelds=[];room.turn=0;room.firstDiscardPending=true;room.lastOpenTotal=0;room.lastPairCount=0;room.pendingSidePenalty=null;
  room.players.forEach((p,i)=>{
    p.hand=[];p.opened=false;p.openType=null;p.drew=false;p.mustOpenAfterSideDraw=false;p.mustUseTileId=null;
    for(let j=0;j<(i===0?22:21);j++)p.hand.push(room.deck.pop());
    sortHand(p.hand,room.okey);
  });
  room.discard=[];
  room.status="playing";room.notice="Yeni el başladı. İlk oyuncu 22 taşından birini atmalı.";room.winner=null;
}
function handValue(p,room){return p.opened?p.hand.reduce((sum,t)=>sum+valueOf(t,room.okey),0):202;}
function addPoints(room,index,delta){if(room.settings.gameMode==="teams"){room.teamPoints[index%2]+=delta;}else room.players[index].points+=delta;}
function scoreRows(room){return room.settings.gameMode==="teams"?[{name:"Takım 1",points:room.teamPoints[0]},{name:"Takım 2",points:room.teamPoints[1]}]:room.players.map(p=>({name:p.name,points:p.points}));}
function finishHand(room,p,kind,lastTile){
 const wi=room.players.indexOf(p),noneOpened=!room.players.some(x=>x!==p&&x.opened),okeyFinish=isOkey(lastTile,room.okey);
 addPoints(room,wi,okeyFinish?-202:-101);
 room.players.forEach((other,i)=>{if(i===wi||(room.settings.gameMode==="teams"&&i%2===wi%2))return;let n=handValue(other,room);if(okeyFinish)n*=noneOpened?4:2;else if(noneOpened)n*=2;addPoints(room,i,n);});
 room.status="between";room.lastWinnerId=p.id;room.lastHandResult={winner:p.name,okeyFinish,score:scoreRows(room)};
 room.notice=p.name+" eli bitirdi. "+(okeyFinish?"Okey bitişi":"Normal bitiş")+" puanları işlendi."+(room.handNumber===10?" 10. el puan farkları gösteriliyor.":"");
 if(room.handNumber>=11){const rank=scoreRows(room).sort((x,y)=>x.points-y.points);room.status="finished";room.winner=rank[0];room.notice="11 el tamamlandı. Kazanan: "+rank[0].name+".";}
}
function advance(room){if(room.deck.length===0)return endWithoutWinner(room);room.turn=(room.turn+1)%4;}
function endWithoutWinner(room){
 room.players.forEach((p,i)=>addPoints(room,i,handValue(p,room)));
 room.status="between";room.lastHandResult={winner:null,score:scoreRows(room)};
 room.notice="Deste bitti, kimse bitiremedi. Eldeki taşlar puan olarak yazıldı.";
 if(room.handNumber>=11){const rank=scoreRows(room).sort((x,y)=>x.points-y.points);room.status="finished";room.winner=rank[0];room.notice="11 el tamamlandı. Kazanan: "+rank[0].name+".";}
}

function canOpenSeriesWithHand(hand,room){
 const threshold=room.settings.scoringMode==="fold"&&room.lastOpenTotal?room.lastOpenTotal+1:101;
 return OkeyCore.bestOpening(hand,room.okey).points>=threshold;
}
function canOpenPairsWithHand(hand,room){
 const required=room.settings.scoringMode==="fold"&&room.lastPairCount?room.lastPairCount+1:5;
 return findPairs(hand.filter(t=>!isIndicator(t,room)),room.okey).length>=required;
}
function botMeldCandidates(hand,room){
 const out=[];
 function walk(start,ids){
  if(ids.length>=3){const group=ids.map(i=>hand[i]);if(canGroup(group,room.okey))out.push({ids:ids.slice(),tiles:group,points:groupPoints(group,room.okey)});}
  if(ids.length===5)return;
  for(let i=start;i<hand.length;i++)walk(i+1,[...ids,i]);
 }
 walk(0,[]);
 return out.sort((a,b)=>b.points-a.points||b.tiles.length-a.tiles.length);
}
function botChooseOpening(p,room){
 const threshold=room.settings.scoringMode==="fold"&&room.lastOpenTotal?room.lastOpenTotal+1:101;
 const hand=p.hand,candidates=botMeldCandidates(hand,room),used=new Set(),chosen=[];
 let total=0;
 for(const c of candidates){if(c.ids.some(i=>used.has(i)))continue;c.ids.forEach(i=>used.add(i));chosen.push(c);total+=c.points;if(total>=threshold)break;}
 if(total>=threshold&&used.size<hand.length)return {kind:"series",groups:chosen,total};
 const pairs=[];
 for(let i=0;i<hand.length;i++)for(let j=i+1;j<hand.length;j++)
  if(isPair(hand[i],hand[j])&&!isIndicator(hand[i],room)&&!isIndicator(hand[j],room))pairs.push([i,j]);
 const required=room.settings.scoringMode==="fold"&&room.lastPairCount?room.lastPairCount+1:5;
 if(pairs.length<required)return null;
 const usedPair=new Set(),selected=[];
 for(const pair of pairs){if(pair.some(i=>usedPair.has(i)))continue;pair.forEach(i=>usedPair.add(i));selected.push(pair);if(selected.length>=required)break;}
 if(selected.length>=required&&selected.length*2<hand.length)return {kind:"pairs",pairs:selected};
 return null;
}
function botLayoff(p,room){
 if(!p.opened)return;
 if(p.openType==="pairs"){
  const available=[];for(let i=0;i<p.hand.length;i++)for(let j=i+1;j<p.hand.length;j++)
   if(isPair(p.hand[i],p.hand[j])&&!isIndicator(p.hand[i],room)&&!isIndicator(p.hand[j],room))available.push([p.hand[i],p.hand[j]]);
  if(available.length&&p.hand.length>2){const pair=available[0];room.tableMelds.push({owner:p.name,kind:"pair",tiles:pair});const ids=new Set(pair.map(t=>t.id));p.hand=p.hand.filter(t=>!ids.has(t.id));}
 }else{
  for(const meld of room.tableMelds.filter(m=>m.kind==="series")){
   if(p.hand.length<2)break;
   const tile=p.hand.find(t=>canExtendSeries(meld,[t],room));
   if(tile){meld.tiles.push(tile);p.hand=p.hand.filter(t=>t.id!==tile.id);break;}
  }
 }
}

function chooseBotDiscard(p,room) {
  const h=p.hand;
  function affinity(t) {
    let s=0;
    if(isOkey(t,room.okey)||t.falseJoker)return 1000;
    for(const x of h) if(x.id!==t.id&&!isOkey(x,room.okey)&&!x.falseJoker){
      if(x.color===t.color&&Math.abs(x.n-t.n)===1)s+=7;
      else if(x.color===t.color&&Math.abs(x.n-t.n)===2)s+=3;
      if(x.n===t.n&&x.color!==t.color)s+=5;
      if(x.color===t.color&&x.n===t.n)s+=8;
    }
    return s;
  }
  return h.slice().sort((a,b)=>affinity(a)-affinity(b))[0];
}
function botPlay(room) {
 if(room.status!=="playing")return;
 const p=current(room);if(!p?.isBot)return;
 if(room.deck.length===0){endWithoutWinner(room);emitRoom(room);return;}
 if(!room.firstDiscardPending){p.hand.push(room.deck.pop());p.drew=true;}
 if(!room.firstDiscardPending&&!p.opened){
  const opening=botChooseOpening(p,room);
  if(opening?.kind==="series"){
   const ids=new Set(opening.groups.flatMap(g=>g.ids).map(i=>p.hand[i].id));
   opening.groups.forEach(g=>room.tableMelds.push({owner:p.name,kind:"series",tiles:g.tiles}));
   p.hand=p.hand.filter(t=>!ids.has(t.id));p.opened=true;p.openType="series";room.lastOpenTotal=opening.total;
   if(opening.total>=153)addPoints(room,room.players.indexOf(p),-101);
   room.notice=p.name+" 101 açtı.";
  }else if(opening?.kind==="pairs"){
   const ids=new Set(opening.pairs.flat().map(i=>p.hand[i].id));
   opening.pairs.forEach(pair=>room.tableMelds.push({owner:p.name,kind:"pair",tiles:pair.map(i=>p.hand[i])}));
   p.hand=p.hand.filter(t=>!ids.has(t.id));p.opened=true;p.mustOpenAfterSideDraw=false;p.openType="pairs";room.lastPairCount=opening.pairs.length;
   if(opening.pairs.length>=7)addPoints(room,room.players.indexOf(p),-101);
   room.notice=p.name+" çift açtı.";
  }
 }
 if(!room.firstDiscardPending)botLayoff(p,room);
 const t=chooseBotDiscard(p,room);
 if(!t){room.status="between";room.notice="Bot hamlesi tamamlanamadı.";emitRoom(room);return;}
 p.hand=p.hand.filter(x=>x.id!==t.id);room.discard.push(t);room.lastDiscards[room.turn]=t;p.drew=false;room.firstDiscardPending=false;
 room.pendingSidePenalty={discarderIndex:room.turn,tile:t,pairDiscard:p.openType==="pairs"};
 if(p.hand.length===0)finishHand(room,p,p.openType==="pairs"?"pair":p.opened?"normal":"hand",t);
 else{room.notice=p.name+" taşını attı.";advance(room);}
 emitRoom(room);
 if(room.status==="playing"&&current(room)?.isBot)setTimeout(()=>botPlay(room),650);
}
function validateOpen(p,selectedIds,room) {
  if(!Array.isArray(selectedIds)||selectedIds.length<3)return {ok:false,error:"En az 3 taş seçmelisin."};
  if(new Set(selectedIds).size!==selectedIds.length)return {ok:false,error:"Bir taş iki kez kullanılamaz."};
  const tiles=selectedIds.map(id=>p.hand.find(t=>t.id===id));
  if(tiles.some(t=>!t))return {ok:false,error:"Seçilen taş elinde bulunmuyor."};
  const resolved=partitionMelds(tiles,room.okey);
  if(!resolved)return {ok:false,error:"Seçtiğin taşlar geçerli seri/gruplara ayrılamıyor. Her taş geçerli bir per içinde olmalı."};
  const total=resolved.reduce((sum,g)=>sum+groupPoints(g,room.okey),0);const required=p.opened?0:(room.settings.scoringMode==="fold"&&room.lastOpenTotal?room.lastOpenTotal+1:101);if(!p.opened&&total<required)return {ok:false,error:"Açılış için en az "+required+" puan gerekli. Seçimin: "+total+"."};
  return {ok:true,ids:selectedIds,tiles,resolved};
}
io.on("connection",socket=>{
  // İstemciden ne gelirse gelsin (null, eksik callback...) sunucu çökmesin.
  const rawOn=socket.on.bind(socket);
  const noData=new Set(["room:start","game:next"]);
  const on=(event,handler)=>rawOn(event,(...args)=>{
    const cb=typeof args[args.length-1]==="function"?args.pop():()=>{};
    try{
      if(noData.has(event))return handler(cb);
      let data=args[0];
      if(event==="room:create"||event==="room:join"||event==="game:layoff")data=data&&typeof data==="object"?data:{};
      return handler(data,cb);
    }catch(err){console.error(event,err);cb({ok:false,error:"Beklenmeyen bir hata oldu, tekrar dene."});}
  });
  on("room:create",({name,gameMode,scoringMode},cb=()=>{})=>{
    const code=Math.random().toString(36).slice(2,6).toUpperCase();
    const p={id:socket.id,socketId:socket.id,name:String(name||"Oyuncu").slice(0,18),isBot:false,points:0,hand:[],opened:false,openType:null,drew:false};
    const room={code,ownerId:p.id,players:[p],status:"waiting",turn:0,notice:"Arkadaşların bekleniyor.",deck:[],discard:[],tableMelds:[],settings:{gameMode:gameMode==="teams"?"teams":"solo",scoringMode:scoringMode==="fold"?"fold":"no-fold"},handNumber:1,teamPoints:[0,0]};
    rooms.set(code,room);socket.join(code);socket.data.roomCode=code;cb({ok:true,code});emitRoom(room);
  });
  on("room:join",({code,name},cb=()=>{})=>{
    const room=rooms.get(String(code||"").toUpperCase());
    if(!room)return cb({ok:false,error:"Oda bulunamadı."});
    if(room.status!=="waiting")return cb({ok:false,error:"Oyun başlamış."});
    if(room.players.filter(p=>!p.isBot).length>=4)return cb({ok:false,error:"Oda dolu."});
    const p={id:socket.id,socketId:socket.id,name:String(name||"Oyuncu").slice(0,18),isBot:false,points:0,hand:[],opened:false,openType:null,drew:false};
    room.players.push(p);socket.join(room.code);socket.data.roomCode=room.code;cb({ok:true});emitRoom(room);
  });
  on("room:start",(cb=()=>{})=>{
    const room=getRoom(socket);if(!room)return cb({ok:false,error:"Önce odaya katıl."});
    if(room.ownerId!==socket.id)return cb({ok:false,error:"Oyunu oda sahibi başlatabilir."});
    if(room.status!=="waiting")return cb({ok:false,error:"Oyun zaten başladı."});
    while(room.players.length<4)room.players.push({id:"bot-"+uid(),socketId:null,name:"Bot "+room.players.length,isBot:true,points:0,hand:[],opened:false,openType:null,drew:false});
    startHand(room);emitRoom(room);cb({ok:true});
    if(current(room)?.isBot)setTimeout(()=>botPlay(room),600);
  });
  on("game:draw",(source,cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Şu anda sıra sende değil."});
    const p=current(room);if(room.firstDiscardPending)return cb({ok:false,error:"İlk oyuncu önce elindeki 22 taştan birini atmalı."});if(p.drew)return cb({ok:false,error:"Bu tur zaten taş çektin."});
    let tile;
    if(source==="discard"){
      if(!room.discard.length)return cb({ok:false,error:"Yandan alınacak taş yok."});
      const candidate=room.discard[room.discard.length-1];
      const possibleHand=[...p.hand,candidate];
      if(p.opened){if(!findSideUse(p,candidate,room))return cb({ok:false,error:"Bu taşla per ya da çift yapamıyorsun, yandan alamazsın."});}
      else if(!canOpenSeriesWithHand(possibleHand,room)&&!canOpenPairsWithHand(possibleHand,room))
        return cb({ok:false,error:"Yandan taş alabilmek için bu taşla 101 seri veya geçerli çift açabilecek durumda olmalısın."});
      tile=room.discard.pop();room.lastDiscards[(room.turn+3)%4]=null;
      const pending=room.pendingSidePenalty;
      if(pending){const isOkeyTile=isOkey(pending.tile,room.okey);const multiplier=(p.openType==="pairs"||pending.pairDiscard)?20:10;const penalty=isOkeyTile?101:valueOf(pending.tile,room.okey)*multiplier;addPoints(room,pending.discarderIndex,penalty);room.notice=room.players[pending.discarderIndex].name+" attığı taş alındığı için "+penalty+" ceza aldı.";room.pendingSidePenalty=null;}
    }else tile=room.deck.pop();
    if(!tile)return cb({ok:false,error:"Buradan taş çekilemiyor."});
    p.hand.push(tile);p.drew=true;p.mustOpenAfterSideDraw=source==="discard";p.mustUseTileId=source==="discard"&&p.opened?tile.id:null;sortHand(p.hand,room.okey);emitRoom(room);cb({ok:true});
  });
  on("game:open",(groups,cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Sıra sende değil."});
    const p=current(room);if(!canAct(room,p))return cb({ok:false,error:"Önce taş çekmelisin."});if(p.opened&&p.openType==="pairs")return cb({ok:false,error:"Çift açan oyuncu seri açamaz."});
    const result=validateOpen(p,groups,room);if(!result.ok)return cb(result);
    if(result.ids.length>=p.hand.length)return cb({ok:false,error:"Bitmek için atacak bir taşın kalmalı."});
    if(p.mustUseTileId&&!result.ids.includes(p.mustUseTileId))return cb({ok:false,error:"Önce yandan aldığın taşı bir per içinde indirmelisin."});
    p.mustUseTileId=null;
    if(!p.opened){const openingTotal=result.resolved.reduce((sum,g)=>sum+groupPoints(g,room.okey),0);room.lastOpenTotal=openingTotal;if(openingTotal>=153)addPoints(room,room.players.indexOf(p),-101);}
    p.opened=true;p.mustOpenAfterSideDraw=false;p.openType="series";
    p.hand=p.hand.filter(t=>!result.ids.includes(t.id));
    result.resolved.forEach(g=>room.tableMelds.push({owner:p.name,kind:"series",tiles:g}));
    sortHand(p.hand,room.okey);room.notice=`${p.name} seri indirdi.`;emitRoom(room);cb({ok:true});
  });
  on("game:openPairs",(pairIds,cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Sıra sende değil."});
    const p=current(room);if(!canAct(room,p))return cb({ok:false,error:"Önce taş çekmelisin."});
    if(p.opened)return cb({ok:false,error:"Açmış oyuncu bu masada tekrar çift açamaz."});
    const pairCount=Array.isArray(pairIds)?pairIds.length/2:0;const requiredPairs=room.settings.scoringMode==="fold"&&room.lastPairCount?room.lastPairCount+1:5;if(!Array.isArray(pairIds)||pairIds.length<requiredPairs*2||pairIds.length%2!==0)return cb({ok:false,error:"Çift açmak için en az "+requiredPairs+" çift seçmelisin."});
    const picked=pairIds.map(id=>p.hand.find(t=>t.id===id));
    if(picked.some(t=>!t)||new Set(pairIds).size!==pairIds.length)return cb({ok:false,error:"Taş seçimi hatalı."});
    if(picked.length>=p.hand.length)return cb({ok:false,error:"Bitmek için atacak bir taşın kalmalı."});
    const tiles=findPairs(picked,room.okey).flat();
    if(tiles.length!==picked.length||tiles.some(t=>isIndicator(t,room)))return cb({ok:false,error:"Gösterge çifte kullanılamaz; geçerli çiftler seçmelisin."});
    p.opened=true;p.openType="pairs";room.lastPairCount=pairCount;if(pairCount>=7)addPoints(room,room.players.indexOf(p),-101);p.hand=p.hand.filter(t=>!pairIds.includes(t.id));
    for(let i=0;i<tiles.length;i+=2)room.tableMelds.push({owner:p.name,kind:"pair",tiles:[tiles[i],tiles[i+1]]});
    room.notice=`${p.name} çift açtı.`;emitRoom(room);cb({ok:true});
  });
  on("game:layoff",({meldIndex,tileIds},cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Şu anda sıra sende değil."});
    const p=current(room);if(!canAct(room,p))return cb({ok:false,error:"Önce taş çekmelisin."});if(!p.opened)return cb({ok:false,error:"Taş işlemek için önce açmış olmalısın."});
    if(!Array.isArray(tileIds)||tileIds.length<1||tileIds.length>2||new Set(tileIds).size!==tileIds.length)return cb({ok:false,error:"Bir seferde en fazla iki taş işleyebilirsin."});
    const meld=room.tableMelds[Number(meldIndex)];if(!meld)return cb({ok:false,error:"İşlenecek seri veya çift bulunamadı."});
    const tiles=tileIds.map(id=>p.hand.find(t=>t.id===id));if(tiles.some(t=>!t))return cb({ok:false,error:"Seçilen taşlardan biri ıstakanda bulunmuyor."});
    if(meld.kind==="pair"){if(tiles.length!==2||!isPair(tiles[0],tiles[1],room.okey)||isIndicator(tiles[0],room)||isIndicator(tiles[1],room))return cb({ok:false,error:"Çiftlere yalnızca birbirinin eşi olan iki taş işleyebilirsin."});}
    else if(!canExtendSeries(meld,tiles,room))return cb({ok:false,error:"Seriye yalnızca başından veya sonundan yan yana en fazla iki uygun taş ekleyebilirsin."});
    if(tiles.length>=p.hand.length)return cb({ok:false,error:"Bitmek için atacak bir taşın kalmalı."});
    if(p.mustUseTileId&&(meld.kind!=="pair"||!tileIds.includes(p.mustUseTileId)))return cb({ok:false,error:"Önce yandan aldığın taşla per ya da çift indirmelisin."});
    p.mustUseTileId=null;
    meld.tiles.push(...tiles);p.hand=p.hand.filter(t=>!tileIds.includes(t.id));sortHand(p.hand,room.okey);room.notice=p.name+" masaya "+tiles.length+" taş işledi.";emitRoom(room);cb({ok:true});
  });
  on("game:layoffAuto",(tileIds,cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Şu anda sıra sende değil."});
    const p=current(room);if(!canAct(room,p))return cb({ok:false,error:"Önce taş çekmelisin."});if(!p.opened)return cb({ok:false,error:"Taş işlemek için önce açmış olmalısın."});
    if(p.mustUseTileId)return cb({ok:false,error:"Önce yandan aldığın taşla per ya da çift indirmelisin."});
    const only=Array.isArray(tileIds)&&tileIds.length?tileIds:null;
    if(only&&only.length>=p.hand.length)return cb({ok:false,error:"Bitmek için atacak bir taşın kalmalı."});
    const plan=planLayoffs(p,room,only),ids=plan.flatMap(x=>x.tileIds);
    if(!ids.length||(only&&ids.length!==new Set(only).size))return cb({ok:false,error:only?"Seçtiğin taşlar masadaki perlere işlenmiyor.":"Elinde işlek taş yok."});
    for(const step of plan){room.tableMelds[step.meldIndex].tiles.push(...p.hand.filter(t=>step.tileIds.includes(t.id)));p.hand=p.hand.filter(t=>!step.tileIds.includes(t.id));}
    room.notice=p.name+" masaya "+ids.length+" taş işledi.";emitRoom(room);cb({ok:true});
  });
  on("game:discard",(tileId,cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="playing"||!isCurrentHuman(room,socket))return cb({ok:false,error:"Şu anda sıra sende değil."});
    const p=current(room);const openingDiscard=room.firstDiscardPending&&!p.drew;if(!p.drew&&!openingDiscard)return cb({ok:false,error:"Önce taş çekmelisin."});if(p.mustOpenAfterSideDraw&&!p.opened)return cb({ok:false,error:"Yandan aldığın taşı kullanarak önce seri veya çift açmalısın; açmadan taş atamazsın."});
    if(p.mustUseTileId)return cb({ok:false,error:"Yandan aldığın taşla per ya da çift indirmeden taş atamazsın."});
    const tile=p.hand.find(t=>t.id===tileId);if(!tile)return cb({ok:false,error:"Bu taş elinde yok."});
    p.hand=p.hand.filter(t=>t.id!==tileId);p.mustOpenAfterSideDraw=false;room.pendingSidePenalty={discarderIndex:room.turn,tile,pairDiscard:p.openType==="pairs"};room.discard.push(tile);room.lastDiscards[room.turn]=tile;p.drew=false;if(openingDiscard)room.firstDiscardPending=false;
    if(p.hand.length===0)finishHand(room,p,p.openType==="pairs"?"pair":p.opened?"normal":"hand",tile);
    else advance(room);
    emitRoom(room);
    if(room.status==="playing"&&current(room)?.isBot)setTimeout(()=>botPlay(room),600);
    cb({ok:true});
  });
  on("game:next",(cb=()=>{})=>{
    const room=getRoom(socket);if(!room||room.status!=="between")return cb({ok:false,error:"Şu anda yeni el başlatılamaz."});
    if(room.ownerId!==socket.id)return cb({ok:false,error:"Yeni eli oda sahibi başlatabilir."});
    room.handNumber++;startHand(room);emitRoom(room);cb({ok:true});if(current(room)?.isBot)setTimeout(()=>botPlay(room),600);
  });
  socket.on("room:leave",()=>leave(socket));
  socket.on("disconnect",()=>leave(socket));
});
function leave(socket){
  const room=getRoom(socket);if(!room)return;
  const i=idxOf(room,socket.id);
  if(i>=0&&room.status==="waiting")room.players.splice(i,1);
  else if(i>=0){
    room.players[i].isBot=true;room.players[i].socketId=null;room.players[i].name+=" (Bot)";
    room.notice="Bağlantısı kesilen oyuncunun koltuğunu bot devraldı.";
    if(room.status==="playing"&&room.turn===i)setTimeout(()=>botPlay(room),250);
  }
  socket.leave(room.code);socket.data.roomCode=null;
  const humans=room.players.filter(p=>!p.isBot);
  if(!humans.length){rooms.delete(room.code);return;}
  if(room.ownerId===socket.id)room.ownerId=humans[0].id;
  if(!room.players.length)rooms.delete(room.code);else emitRoom(room);
}
if(require.main===module) server.listen(PORT,()=>console.log(`101 Okey Online v0.3 listening on ${PORT}`));

module.exports={findSideUse,planLayoffs,startHand,arrangeMeld,makeDeck,isOkey,isIndicator,valueOf,canGroup,canExtendSeries,isPair,partitionMelds,handValue,addPoints,scoreRows,finishHand};
