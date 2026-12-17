const socket=io();const $=id=>document.getElementById(id);let state=null,selected=new Set(),roomCode=null,handOrder=[],dragState=null,suppressClick=false;
function view(id){document.body.classList.toggle("in-game",id==="game");["home","lobby","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function say(t){$("msg").textContent=t}
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function cls(t){return t.falseJoker?"fake":t.color==="Mavi"?"blue":t.color==="Siyah"?"black":t.color==="Sarı"?"yellow":"red"}
function face(t){return t?`<i class="face ${cls(t)}" title="${t.falseJoker?"Sahte okey":t.color+" "+t.n}">${t.falseJoker?"★":t.n}</i>`:""}
function emitAck(event,data,done){socket.emit(event,data,r=>{if(!r?.ok){toast(r?.error||"İşlem yapılamadı.");return}if(done)done(r)})}
let toastTimer=null,bestCache={key:"",val:null};
function toast(t){const e=$("toast");e.textContent=t;e.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove("show"),3500)}
function myPlayer(){return state?.players.find(p=>p.hand)}
function isInd(t,s){return !t.falseJoker&&t.color===s.indicator.color&&t.n===s.indicator.n}
function openTarget(){return state.settings?.scoringMode==="fold"&&state.lastOpenTotal?state.lastOpenTotal+1:101}
function bestFor(hand,okey){const key=okey.color+okey.n+hand.map(t=>t.id).sort().join();if(bestCache.key!==key)bestCache={key,val:OkeyCore.bestOpening(hand,okey)};return bestCache.val}
function rackCols(){return matchMedia("(max-width:600px) and (orientation:portrait)").matches?11:22}
function arrangeRack(groups,hand){
 const cols=rackCols(),used=new Set(groups.flat().map(t=>t.id));
 const rank=t=>t.falseJoker?99:["Kırmızı","Sarı","Mavi","Siyah"].indexOf(t.color)*20+t.n;
 const rest=hand.filter(t=>!used.has(t.id)).sort((a,b)=>rank(a)-rank(b));
 const out=new Array(44).fill(null);let i=0;
 for(const g of groups){if(i%cols&&i%cols+g.length>cols)i+=cols-i%cols;if(i+g.length>44)break;for(const t of g)out[i++]=t.id;if(i%cols)i++;}
 const left=[...groups.flat().filter(t=>!out.includes(t.id)),...rest];
 // kalan taşlar perlerden ayrı dursun; yer yoksa boş kalan ilk karelere
 let j=44-left.length;if(j>=i)for(const t of left)out[j++]=t.id;else for(const t of left)out[out.indexOf(null)]=t.id;
 handOrder=out;selected.clear();drawState(state);
}
function drawState(s){
 state=s;roomCode=s.code;
 if(s.status==="waiting"){view("lobby");$("roomCode").textContent=s.code;
 $("roomSettings").innerHTML=`<span>${s.settings?.gameMode==="teams"?"EŞLİ":"TEKLİ"} OYUN</span><span>${s.settings?.scoringMode==="fold"?"KATLAMALI":"KATLAMASIZ"}</span><span>11 EL</span>`;
 $("seats").innerHTML=s.players.map((p,i)=>`<div class="seat active"><small>KOLTUK ${i+1}</small><b>${safe(p.name)}</b><small>${p.isBot?"Yapay zekâ":"Masada"}</small></div>`).join("")+Array.from({length:4-s.players.length},(_,i)=>`<div class="seat"><small>KOLTUK ${s.players.length+i+1}</small><b>Oyuncu bekleniyor</b><small>Boş koltuk</small></div>`).join("");
 $("lobbyText").textContent=`${s.players.filter(p=>!p.isBot).length}/4 oyuncu masada. Boş koltuklar oyun başlayınca botlarla tamamlanır.`;return}
 view("game");$("gameCode").textContent="MASA "+s.code+" · "+s.handNumber+"/11 EL";$("indTile").innerHTML=face(s.indicator);$("okeyTile").innerHTML=face(s.okey);$("notice").textContent=s.notice||"";$("openingGuide").textContent=`Seri açılışı: ${s.settings?.scoringMode==="fold"&&s.lastOpenTotal?s.lastOpenTotal+1:101} puan · Çift açılışı: ${s.settings?.scoringMode==="fold"&&s.lastPairCount?s.lastPairCount+1:5} çift`;
 const me=s.players.find(p=>p.hand);const myIndex=s.players.findIndex(p=>p.hand);const showScores=(s.handNumber===10&&s.status!=="playing")||s.status==="finished";const myScore=s.settings?.gameMode==="teams"?(s.scoreRows?.[myIndex%2]?.points??0):(me?.points??0);$("myPoints").textContent=showScores?myScore+" PUAN":"PUANLAR 10. ELDE AÇIKLANACAK";
 const relativeSeats=[["top",2],["right",1],["left",3]];
 $("players").innerHTML=[...relativeSeats].sort((x,y)=>y[1]-x[1]).map(([position,offset])=>{const seat=(myIndex+offset)%4,p=s.players[seat];if(!p)return "";return `<div class="opp ${p.isCurrent?"active":""}"><span class="av">${safe(p.name.slice(0,1).toUpperCase())}</span><span class="who"><b>${safe(p.name)}</b><small>${p.handCount} taş${p.opened?(p.openType==="pairs"?" · çift açtı":" · açtı"):""}${showScores?" · "+(s.settings?.gameMode==="teams"?(s.scoreRows?.[seat%2]?.points??0):p.points)+" puan":""}</small></span></div>`}).join("");
 $("mySeatName").textContent="ISTAKA · "+(me?safe(me.name):"SEN");
 $("scores").innerHTML=showScores?(s.scoreRows||[]).map(row=>`<div class="score">${safe(row.name)}<b>${row.points} puan</b></div>`).join(""):'<div class="score">Toplam puan farkı 10. elde açıklanacak.</div>';
 const at=o=>s.lastDiscards?.[(myIndex+o)%4];$("dTop").innerHTML=face(at(2));$("dRight").innerHTML=face(at(1));
 $("drawDiscard").innerHTML=`<small>YANDAN AL</small><span>${face(at(3))}</span>`;$("myDiscard").innerHTML=`<small>BURAYA AT</small><span>${face(at(0))}</span>`;
 $("drawDeck").innerHTML=`${s.drawCount}<small>ORTADAN ÇEK</small>`;
 $("melds").innerHTML=(s.tableMelds||[]).map((m,i)=>`<div class="meld" data-meld="${i}" title="Seçili taşları bu gruba işlemek için tıkla">${safe(m.owner)} · ${m.kind==="pair"?"ÇİFT":"SERİ"}: <div class="meld-tiles">${m.tiles.map(face).join("")}</div></div>`).join("");
 $("melds").querySelectorAll(".meld").forEach(el=>el.onclick=()=>{const ids=[...selected];if(!ids.length){$("notice").textContent="Önce ıstakandan işleyeceğin taşları seç.";return}emitAck("game:layoff",{meldIndex:Number(el.dataset.meld),tileIds:ids},()=>selected.clear())});
 const hand=me?.hand||[];for(const id of [...selected])if(!hand.some(t=>t.id===id))selected.delete(id);const chosen=hand.filter(t=>selected.has(t.id));const selectedPoints=chosen.reduce((n,t)=>n+(t.falseJoker?(s.okey?.n||0):t.n||0),0);let pairPreview=0;const pairPool=chosen.filter(t=>!t.falseJoker&&!(t.color===s.indicator?.color&&t.n===s.indicator?.n));const pairUsed=new Set();for(let i=0;i<pairPool.length;i++){if(pairUsed.has(i))continue;for(let j=i+1;j<pairPool.length;j++){if(!pairUsed.has(j)&&pairPool[i].color===pairPool[j].color&&pairPool[i].n===pairPool[j].n){pairUsed.add(i);pairUsed.add(j);pairPreview++;break}}} $("selectionInfo").textContent=`Seçili: ${chosen.length} taş · ${selectedPoints} puan · ${pairPreview} çift`;
 handOrder=handOrder.map(id=>hand.some(t=>t.id===id)?id:null);while(handOrder.length<44)handOrder.push(null);handOrder=handOrder.slice(0,44);for(const t of hand)if(!handOrder.includes(t.id)){let slot=handOrder.indexOf(null);if(slot<0){handOrder.push(t.id);slot=handOrder.length-1}handOrder[slot]=t.id;}
 $("hand").innerHTML=handOrder.map((id,slot)=>{const t=hand.find(x=>x.id===id);return `<div class="rack-cell" data-slot="${slot}">${t?`<div class="tile ${t.color==="Mavi"?"blue":t.color==="Siyah"?"black":t.color==="Sarı"?"yellow":""} ${selected.has(t.id)?"selected":""}" data-id="${t.id}" title="${t.color} ${t.n||"Sahte okey"}">${t.falseJoker?"★":t.n}</div>`:""}</div>`}).join("");
 $("hand").querySelectorAll(".tile").forEach(el=>{el.onclick=()=>{if(suppressClick)return;const id=el.dataset.id;selected.has(id)?selected.delete(id):selected.add(id);drawState(state)};});
 const myTurn=!!s.players.find(p=>p.isCurrent&&p.hand),drew=!!me?.drew,initialDiscard=!!me?.initialDiscard;
 $("drawDeck").disabled=!myTurn||drew||initialDiscard||s.drawCount===0;$("drawDiscard").disabled=!myTurn||drew||initialDiscard||!s.discardTop;
 const canAct=myTurn&&(drew||initialDiscard);
 $("discard").disabled=!canAct||selected.size!==1;$("open101").disabled=!canAct;$("openPairs").disabled=!canAct||(!!me?.opened&&!s.tableMelds.some(m=>m.kind==="pair"));
 $("openPairs").textContent=me?.opened?"Çift indir":"Çift aç";
 const best=bestFor(hand,s.okey),pairCount=OkeyCore.pairs(hand.filter(t=>!isInd(t,s)),s.okey).length;
 $("handInfo").innerHTML=`<span>Perlerin <b>${best.points}</b></span><span>Çiftlerin <b>${pairCount}</b></span>`;
 const work=new Set(s.workable||[]);
 $("layoff").disabled=!canAct;$("layoff").textContent=work.size?`İşle (${work.size})`:"İşle";
 document.querySelectorAll("#hand .tile").forEach(el=>el.classList.toggle("workable",work.has(el.dataset.id)));
 $("open101").textContent=me?.opened?"Per indir":"Seri aç";
 $("turnInfo").textContent=s.status!=="playing"?"":!myTurn?(s.players.find(p=>p.isCurrent)?.name||"")+" oynuyor…":canAct?"Sıra sende: aç ya da taş at":"Sıra sende: taş çek";
 $("between").classList.toggle("hidden",s.status!=="between"&&s.status!=="finished");
 if(s.status==="between"||s.status==="finished"){$("betweenText").textContent=s.notice;$("next").classList.toggle("hidden",s.status==="finished"||s.ownerId!==socket.id)}
}
$("create").onclick=()=>{const name=$("name").value.trim();if(!name){say("Masaya oturmadan önce adını yaz.");return}const btn=$("create");btn.disabled=true;btn.textContent="Masa hazırlanıyor…";socket.emit("room:create",{name,gameMode:$("gameMode").value,scoringMode:$("scoringMode").value},r=>{btn.disabled=false;btn.textContent="✦ Yeni masa oluştur";if(r?.ok){roomCode=r.code;$("roomCode").textContent=r.code;view("lobby");$("lobbyText").textContent="Masa oluşturuldu. Oyunu başlatabilir veya oda kodunu arkadaşlarınla paylaşabilirsin.";}else say(r?.error||"Masa oluşturulamadı. Bağlantını kontrol edip tekrar dene.")})};
$("join").onclick=()=>{const name=$("name").value.trim();if(!name){say("Masaya katılmadan önce adını yaz.");return}socket.emit("room:join",{code:$("code").value.toUpperCase(),name},r=>{if(!r.ok)say(r.error)})};
$("start").onclick=()=>socket.emit("room:start",r=>{if(!r.ok)$("lobbyText").textContent=r.error});
$("copy").onclick=()=>navigator.clipboard?.writeText(roomCode).then(()=>$("copy").textContent="Kopyalandı ✓");
$("homeBtn").onclick=()=>{socket.emit("room:leave");roomCode=null;state=null;view("home")};
$("drawDeck").onclick=()=>emitAck("game:draw","deck");$("drawDiscard").onclick=()=>emitAck("game:draw","discard");
$("discard").onclick=()=>{if(selected.size===1){const id=[...selected][0];emitAck("game:discard",id,()=>selected.clear())}};
$("myDiscard").onclick=()=>$("discard").click();
$("open101").onclick=()=>{let ids=[...selected];
 if(!ids.length&&state.sideUse?.kind==="series"){emitAck("game:open",state.sideUse.ids,()=>{selected.clear();drawState(state)});return}
 if(!ids.length&&state.sideUse?.kind==="pair"){toast("Yandan aldığın taşla çift oluyor: Çift indir'e bas.");return}
 if(!ids.length){const me=myPlayer(),best=OkeyCore.bestOpening(me.hand,state.okey),need=me.opened?1:openTarget();
  if(best.points<need){toast(me.opened?"Elinde indirilecek per yok.":"Açmak için "+need+" lazım, elindeki perler "+best.points+" ediyor.");return}
  ids=best.groups.flat().map(t=>t.id);}
 emitAck("game:open",ids,()=>{selected.clear();drawState(state)})};
$("openPairs").onclick=()=>{let ids=[...selected];
 if(myPlayer()?.opened){
  if(!ids.length){if(state.sideUse){if(state.sideUse.kind!=="pair"){toast("Yandan aldığın taşla per oluyor: Per indir'e bas.");return}ids=state.sideUse.ids}
   else{const ps=OkeyCore.pairs(myPlayer().hand.filter(t=>!isInd(t,state)&&!(t.color===state.okey.color&&t.n===state.okey.n&&!t.falseJoker)),state.okey);if(!ps.length){toast("Elinde indirilecek çift yok.");return}ids=ps[0].map(t=>t.id)}}
  emitAck("game:layoff",{meldIndex:state.tableMelds.findIndex(m=>m.kind==="pair"),tileIds:ids},()=>{selected.clear();drawState(state)});return}
 if(!ids.length){const me=myPlayer();let ps=OkeyCore.pairs(me.hand.filter(t=>!isInd(t,state)),state.okey);
  const need=state.settings?.scoringMode==="fold"&&state.lastPairCount?state.lastPairCount+1:5;
  if(ps.length<need){toast("Çift açmak için "+need+" çift lazım, elinde "+ps.length+" var.");return}
  if(ps.length*2>=me.hand.length)ps=ps.slice(0,-1);
  ids=ps.flat().map(t=>t.id);}
 emitAck("game:openPairs",ids,()=>{selected.clear();drawState(state)})};
$("layoff").onclick=()=>{emitAck("game:layoffAuto",[...selected],()=>{selected.clear();drawState(state)})};
$("sortSeries").onclick=()=>{const hand=myPlayer()?.hand;if(!hand)return;handOrder=OkeyCore.seriesRack(hand,state.okey,rackCols());selected.clear();drawState(state)};
$("sortPairs").onclick=()=>{const hand=myPlayer()?.hand;if(!hand)return;arrangeRack(OkeyCore.pairs(hand,state.okey),hand)};
window.addEventListener("resize",()=>{if(state&&state.status!=="waiting")drawState(state)});
$("next").onclick=()=>socket.emit("game:next",r=>{if(!r?.ok)$("notice").textContent=r?.error||"İşlem yapılamadı."});
$("code").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4));
socket.on("game:state",drawState);socket.on("game:error",say);
function startPointerDrag(e,kind,id=null,source=null){
 if(e.button!==undefined&&e.button!==0)return;
 e.preventDefault();
 dragState={kind,id,x:e.clientX,y:e.clientY,moved:false,pointerId:e.pointerId,source};
 if(source)source.classList.add(kind==="tile"?"dragging":"drag-source");
}
document.addEventListener("pointerdown",e=>{
 const tile=e.target.closest("#hand .tile");
 if(tile){startPointerDrag(e,"tile",tile.dataset.id,tile);return}
 const pile=e.target.closest("#drawDeck,#drawDiscard");
 if(pile&&!pile.disabled)startPointerDrag(e,pile.id==="drawDiscard"?"discard":"deck",null,pile);
},{passive:false});
document.addEventListener("pointermove",e=>{
 if(!dragState)return;
 if(Math.hypot(e.clientX-dragState.x,e.clientY-dragState.y)>(e.pointerType==="touch"?12:5))dragState.moved=true;
 if(dragState.moved){
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("#hand .rack-cell,#hand,#myDiscard");
  document.querySelectorAll(".drop-target").forEach(x=>x.classList.remove("drop-target"));
  if(target)target.classList.add("drop-target");
 }
});
function finishPointerDrag(e){
 if(!dragState)return;
 const drag=dragState;dragState=null;
 document.querySelectorAll(".dragging,.drag-source,.drop-target").forEach(x=>x.classList.remove("dragging","drag-source","drop-target"));
 if(!drag.moved)return;
 suppressClick=true;requestAnimationFrame(()=>{suppressClick=false});
 const hit=document.elementFromPoint(e.clientX,e.clientY);
 const target=hit?.closest("#hand .rack-cell,#hand .tile,#hand,#myDiscard");
 if(!target)return;
 const me=state?.players.find(p=>p.hand),myTurn=!!state?.players.find(p=>p.isCurrent&&p.hand);
 if(!myTurn&&drag.kind!=="tile")return;
 if(drag.kind==="tile"){
  if(target.id==="myDiscard"){if(drag.id)emitAck("game:discard",drag.id,()=>selected.clear());return;}
  const cell=target.matches?.(".rack-cell")?target:target.closest?.(".rack-cell");
  if(cell){
   const from=handOrder.indexOf(drag.id),to=Number(cell.dataset.slot);
   if(from>=0&&Number.isInteger(to)&&to>=0&&to<44&&from!==to){
    const next=handOrder.slice(),displaced=next[to];next[to]=drag.id;next[from]=displaced||null;handOrder=next;drawState(state);
   }
  }
 }else if(drag.kind==="discard"&&(target.id==="hand"||target.closest?.("#hand"))){
  if(!me?.drew&&!me?.initialDiscard)emitAck("game:draw","discard");
 }else if(drag.kind==="deck"&&(target.id==="hand"||target.closest?.("#hand"))){
  if(!me?.drew&&!me?.initialDiscard)emitAck("game:draw","deck");
 }
}
document.addEventListener("pointerup",finishPointerDrag);
document.addEventListener("pointercancel",finishPointerDrag);
document.addEventListener("click",e=>{
 if(suppressClick&&e.target.closest("#drawDeck,#drawDiscard")){e.preventDefault();e.stopImmediatePropagation();}
},true);
