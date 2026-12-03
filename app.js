const socket=io();const $=id=>document.getElementById(id);let state=null,selected=null,roomCode=null;
function view(id){["home","lobby","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function say(t){$("msg").textContent=t}
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function drawState(s){state=s;roomCode=s.code;
 if(s.status==="waiting"){view("lobby");$("roomCode").textContent=s.code;$("seats").innerHTML=s.players.map((p,i)=>`<div class="seat active"><small>KOLTUK ${i+1}</small><b>${safe(p.name)}</b><small>${p.isBot?"Bot":"Çevrimiçi"}</small></div>`).join("")+Array.from({length:4-s.players.length},(_,i)=>`<div class="seat"><small>KOLTUK ${s.players.length+i+1}</small><b>Oyuncu bekleniyor</b><small>Boş koltuk</small></div>`).join("");$("lobbyText").textContent=`${s.players.filter(p=>!p.isBot).length}/4 oyuncu katıldı. Eksik koltuklar botlarla tamamlanabilir.`;return}
 view("game");$("gameCode").textContent="ODA "+s.code;$("indicator").textContent=`Gösterge: ${s.indicator.color} ${s.indicator.n} · Okey: ${s.okey.color} ${s.okey.n}`;$("notice").textContent=s.notice||"";
 const me=s.players.find(p=>p.hand);$("myPoints").textContent=me?me.points+" PUAN":"";
 $("players").innerHTML=s.players.map(p=>`<div class="player ${p.isCurrent?"current":""}">${safe(p.name)}<small>${p.points} puan · ${p.handCount} taş</small></div>`).join("");
 $("scores").innerHTML=s.players.map(p=>`<div class="score">${safe(p.name)}<b>${p.points} puan</b></div>`).join("");
 $("discardPile").innerHTML=s.discardTop?`${s.discardTop.falseJoker?"★":s.discardTop.n}<small>YERDEN</small>`:"—";
 $("drawPile").innerHTML=`${s.drawCount}<small>DESTE</small>`;
 $("melds").innerHTML=(s.tableMelds||[]).map(m=>`<div class="meld">${safe(m.player)}: ${m.tiles.map(t=>t.falseJoker?"★":t.n).join(" · ")}</div>`).join("");
 const hand=me?.hand||[];if(!hand.some(t=>t.id===selected))selected=null;
 $("hand").innerHTML=hand.map(t=>`<div class="tile ${t.color==="Mavi"?"blue":t.color==="Siyah"?"black":""} ${t.id===selected?"selected":""}" data-id="${t.id}">${t.falseJoker?"★":t.n}</div>`).join("");
 $("hand").querySelectorAll(".tile").forEach(el=>el.onclick=()=>{selected=el.dataset.id;drawState(state)});
 const myTurn=!!s.players.find(p=>p.isCurrent&&p.hand);
 const hasDrawn=!!me?.drew;
 $("drawDeck").disabled=!myTurn||hasDrawn||s.drawCount===0;
 $("drawDiscard").disabled=!myTurn||hasDrawn||!s.discardTop;
 $("discard").disabled=!myTurn||!hasDrawn||!selected;
 $("between").classList.toggle("hidden",s.status!=="between"&&s.status!=="finished");
 if(s.status==="between"||s.status==="finished"){$("betweenText").textContent=s.notice;$("next").classList.toggle("hidden",s.status==="finished"||s.ownerId!==socket.id)}
}
function request(event,data){socket.emit(event,data,res=>{if(res&&!res.ok)$("notice").textContent=res.error})}
$("create").onclick=()=>socket.emit("room:create",{name:$("name").value||"Oyuncu"},r=>{if(r.ok){roomCode=r.code}else say(r.error)});
$("join").onclick=()=>socket.emit("room:join",{code:$("code").value.toUpperCase(),name:$("name").value||"Oyuncu"},r=>{if(!r.ok)say(r.error)});
$("start").onclick=()=>socket.emit("room:start",r=>{if(!r.ok)$("lobbyText").textContent=r.error});
$("copy").onclick=()=>navigator.clipboard?.writeText(roomCode).then(()=>$("copy").textContent="Kopyalandı ✓");
$("homeBtn").onclick=()=>{socket.emit("room:leave");roomCode=null;state=null;view("home")};
$("drawDeck").onclick=()=>request("game:draw","deck");
$("drawDiscard").onclick=()=>request("game:draw","discard");
$("discard").onclick=()=>{if(selected)socket.emit("game:discard",selected,r=>{if(!r.ok)$("notice").textContent=r.error;else selected=null})};
$("next").onclick=()=>request("game:next");
$("code").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4));
socket.on("game:state",drawState);socket.on("game:error",say);
