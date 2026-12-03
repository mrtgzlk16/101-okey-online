const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).json({ ok: true, app: "101 Okey Online" }));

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
function indicatorOkey(ind) { return {color:ind.color,n:ind.n===13?1:ind.n+1}; }
function tileValue(t,okey) { return t.falseJoker ? (okey.n) : (t.color===okey.color&&t.n===okey.n ? okey.n : t.n); }
function sortHand(hand,okey) {
  return hand.sort((a,b)=>(a.color===b.color? a.n-b.n : COLORS.indexOf(a.color)-COLORS.indexOf(b.color)));
}
function canMeld(group,okey) {
  if(group.length<3) return false;
  const real=group.filter(t=>!t.falseJoker && !(t.color===okey.color&&t.n===okey.n));
  const jokers=group.length-real.length;
  if(real.length===0) return false;
  const setOk=real.every(t=>t.n===real[0].n) &&
    new Set(real.map(t=>t.color)).size===real.length && real.length+jokers<=4;
  if(setOk) return true;
  const runOk=real.every(t=>t.color===real[0].color) &&
    new Set(real.map(t=>t.n)).size===real.length;
  if(!runOk) return false;
  const nums=real.map(t=>t.n).sort((a,b)=>a-b);
  // Joker positions can fill gaps; require a consecutive sequence span no larger than group length.
  return nums[nums.length-1]-nums[0]+1<=group.length;
}
function meldValue(group,okey) { return group.reduce((s,t)=>s+tileValue(t,okey),0); }
function pairsCount(hand) {
  const counts={};
  for(const t of hand) if(!t.falseJoker) { const k=t.color+":"+t.n; counts[k]=(counts[k]||0)+1; }
  return Object.values(counts).reduce((s,n)=>s+Math.floor(n/2),0);
}
function roomSnapshot(room, viewerId) {
  return {
    code:room.code, status:room.status, ownerId:room.ownerId, turn:room.turn,
    indicator:room.indicator, okey:room.okey, discardTop:room.discard.at(-1)||null,
    drawCount:room.deck.length, tableMelds:room.tableMelds,
    players:room.players.map((p,i)=>({
      id:p.id,name:p.name,isBot:p.isBot,points:p.points,
      handCount:p.hand.length,opened:p.opened,pairsOpened:p.pairsOpened,drew:!!p.drew,
      isCurrent:room.status==="playing" && room.turn===i,
      hand:p.id===viewerId?p.hand:null
    })),
    winner:room.winner, notice:room.notice
  };
}
function emitRoom(room) {
  for(const p of room.players) if(!p.isBot && p.socketId)
    io.to(p.socketId).emit("game:state",roomSnapshot(room,p.id));
}
function roomError(socket,msg) { socket.emit("game:error",msg); }
function getRoom(socket) { return rooms.get(socket.data.roomCode); }
function playerIndex(room,id) { return room.players.findIndex(p=>p.id===id); }
function currentPlayer(room) { return room.players[room.turn]; }
function scorePenalty(kind,discardedOkey) {
  const base={normal:1,okey:2,hand:2,pair:2}[kind]||1;
  return discardedOkey?base*2:base;
}
function startGame(room) {
  const deck=makeDeck();
  let indicator=deck.pop();
  while(indicator.falseJoker) { deck.unshift(indicator); indicator=deck.pop(); }
  room.indicator=indicator;
  room.okey=indicatorOkey(indicator);
  room.deck=deck; room.discard=[];
  room.tableMelds=[];
  room.turn=0; room.status="playing"; room.winner=null; room.notice="Oyun başladı.";
  room.players.forEach((p,i)=>{
    p.hand=[]; p.opened=false; p.pairsOpened=false; p.drew=false;
    const count=i===0?22:21;
    for(let j=0;j<count;j++) p.hand.push(room.deck.pop());
    sortHand(p.hand,room.okey);
  });
  room.discard.push(room.deck.pop());
}
function endHand(room,p,kind,discardedOkey) {
  p.points-=scorePenalty(kind,discardedOkey);
  room.notice=`${p.name} eli bitirdi. ${scorePenalty(kind,discardedOkey)} puan düştü.`;
  if(p.points<=0) {
    room.winner={id:p.id,name:p.name,points:p.points};
    room.status="finished";
    room.notice=`${p.name}, 20 puanını ilk sıfırlayan oyuncu oldu ve maçı kazandı!`;
  } else {
    room.status="between";
    room.lastHandWinner=p.id;
  }
}
function advance(room) { room.turn=(room.turn+1)%4; }
function canAct(room,socket) {
  const p=currentPlayer(room);
  return p && !p.isBot && p.socketId===socket.id;
}
function botDiscard(p,room) {
  // Basit ilk sürüm sezgisi: çiftleri ve aynı renk/sayı komşularını koruyup zayıf taşı atar.
  const h=p.hand;
  const score=t=>{
    let s=0;
    for(const x of h) if(x.id!==t.id && !x.falseJoker && !t.falseJoker) {
      if(x.color===t.color && Math.abs(x.n-t.n)<=2) s+=3;
      if(x.n===t.n && x.color!==t.color) s+=2;
      if(x.color===t.color && x.n===t.n) s+=4;
    }
    if(t.color===room.okey.color&&t.n===room.okey.n) s+=100;
    if(t.falseJoker) s+=100;
    return s;
  };
  return h.slice().sort((a,b)=>score(a)-score(b))[0];
}
function botTurn(room) {
  if(room.status!=="playing") return;
  const p=currentPlayer(room); if(!p?.isBot) return;
  if(room.deck.length) p.hand.push(room.deck.pop());
  const discard=botDiscard(p,room);
  p.hand=p.hand.filter(t=>t.id!==discard.id);
  room.discard.push(discard);
  room.notice=`${p.name} taş çekti ve bir taş attı.`;
  advance(room); emitRoom(room);
  if(currentPlayer(room)?.isBot) setTimeout(()=>botTurn(room),650);
}
function leave(socket) {
  const room=getRoom(socket); if(!room) return;
  const idx=playerIndex(room,socket.id);
  if(idx>=0 && room.status==="waiting") room.players.splice(idx,1);
  else if(idx>=0 && room.status==="playing") {
    room.players[idx].isBot=true;
    room.players[idx].socketId=null;
    room.players[idx].name += " (Bot)";
    room.notice="Bağlantısı kesilen oyuncunun koltuğunu bot devraldı.";
    if(room.turn===idx) setTimeout(()=>botTurn(room),250);
  }
  socket.leave(room.code); socket.data.roomCode=null;
  if(room.players.length===0) rooms.delete(room.code); else emitRoom(room);
}

io.on("connection",socket=>{
  socket.on("room:create",({name},cb=()=>{})=>{
    const code=Math.random().toString(36).slice(2,6).toUpperCase();
    const p={id:socket.id,socketId:socket.id,name:String(name||"Oyuncu").slice(0,18),isBot:false,points:20,hand:[],opened:false,pairsOpened:false};
    const room={code,ownerId:p.id,players:[p],status:"waiting",turn:0,notice:"Arkadaşların bekleniyor."};
    rooms.set(code,room); socket.join(code); socket.data.roomCode=code;
    cb({ok:true,code}); emitRoom(room);
  });
  socket.on("room:join",({code,name},cb=()=>{})=>{
    const room=rooms.get(String(code||"").toUpperCase());
    if(!room) return cb({ok:false,error:"Oda bulunamadı."});
    if(room.status!=="waiting") return cb({ok:false,error:"Oyun başlamış."});
    if(room.players.filter(p=>!p.isBot).length>=4) return cb({ok:false,error:"Oda dolu."});
    const p={id:socket.id,socketId:socket.id,name:String(name||"Oyuncu").slice(0,18),isBot:false,points:20,hand:[],opened:false,pairsOpened:false};
    room.players.push(p); socket.join(room.code); socket.data.roomCode=room.code;
    cb({ok:true}); emitRoom(room);
  });
  socket.on("room:start",(cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room) return cb({ok:false,error:"Önce odaya katıl."});
    if(room.ownerId!==socket.id) return cb({ok:false,error:"Oyunu oda sahibi başlatabilir."});
    if(room.status!=="waiting") return cb({ok:false,error:"Oyun başlamış."});
    while(room.players.length<4) room.players.push({id:"bot-"+uid(),socketId:null,name:"Usta Bot "+room.players.length,isBot:true,points:20,hand:[],opened:false,pairsOpened:false});
    startGame(room); emitRoom(room); cb({ok:true});
    if(currentPlayer(room)?.isBot) setTimeout(()=>botTurn(room),700);
  });
  socket.on("game:draw",(source,cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room||room.status!=="playing"||!canAct(room,socket)) return cb({ok:false,error:"Sıra sende değil."});
    const p=currentPlayer(room);
    if(source==="discard") {
      const t=room.discard.pop(); if(!t) return cb({ok:false,error:"Atılan taş yok."}); p.hand.push(t);
    } else {
      const t=room.deck.pop(); if(!t) return cb({ok:false,error:"Ortada çekilecek taş kalmadı."}); p.hand.push(t);
    }
    sortHand(p.hand,room.okey); p.drew=true; emitRoom(room); cb({ok:true});
  });
  socket.on("game:discard",(tileId,cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room||room.status!=="playing"||!canAct(room,socket)) return cb({ok:false,error:"Sıra sende değil."});
    const p=currentPlayer(room);
    if(!p.drew) return cb({ok:false,error:"Önce taş çekmelisin."});
    const tile=p.hand.find(t=>t.id===tileId);
    if(!tile) return cb({ok:false,error:"Bu taş elinde bulunmuyor."});
    p.hand=p.hand.filter(t=>t.id!==tileId); room.discard.push(tile); p.drew=false;
    if(p.hand.length===0) endHand(room,p,"normal",tile.color===room.okey.color&&tile.n===room.okey.n);
    else advance(room);
    emitRoom(room);
    if(room.status==="playing"&&currentPlayer(room)?.isBot) setTimeout(()=>botTurn(room),700);
    cb({ok:true});
  });
  socket.on("game:open",(groups,cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room||room.status!=="playing"||!canAct(room,socket)) return cb({ok:false,error:"Sıra sende değil."});
    const p=currentPlayer(room);
    if(!Array.isArray(groups)||!groups.length) return cb({ok:false,error:"Per gruplarını seç."});
    const ids=groups.flat();
    if(new Set(ids).size!==ids.length) return cb({ok:false,error:"Aynı taş birden fazla kullanılamaz."});
    const tiles=ids.map(id=>p.hand.find(t=>t.id===id));
    if(tiles.some(t=>!t)||groups.some(g=>!canMeld(g.map(id=>p.hand.find(t=>t.id===id)),room.okey)))
      return cb({ok:false,error:"Geçerli per bulunamadı."});
    const total=groups.reduce((s,g)=>s+meldValue(g.map(id=>p.hand.find(t=>t.id===id)),room.okey),0);
    if(!p.opened && total<101) return cb({ok:false,error:"İlk açılış için toplam en az 101 olmalı."});
    p.opened=true;
    p.hand=p.hand.filter(t=>!ids.includes(t.id));
    room.tableMelds.push(...groups.map(g=>({player:p.name,tiles:g.map(id=>tiles.find(t=>t.id===id))})));
    sortHand(p.hand,room.okey); emitRoom(room); cb({ok:true});
  });
  socket.on("game:next",(cb=()=>{})=>{
    const room=getRoom(socket);
    if(!room||room.status!=="between") return cb({ok:false,error:"Yeni el şu anda başlatılamaz."});
    if(room.ownerId!==socket.id) return cb({ok:false,error:"Yeni eli oda sahibi başlatabilir."});
    startGame(room); emitRoom(room); cb({ok:true});
    if(currentPlayer(room)?.isBot) setTimeout(()=>botTurn(room),700);
  });
  socket.on("room:leave",()=>leave(socket));
  socket.on("disconnect",()=>leave(socket));
});

server.listen(PORT,()=>console.log(`101 Okey Online v0.2 listening on ${PORT}`));
