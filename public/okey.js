// Per ve çift bulucu. Hem sunucu hem tarayıcı aynı dosyayı kullanır.
(function(root){
  const COLORS=["Kırmızı","Sarı","Mavi","Siyah"];
  const isWild=(t,o)=>!t.falseJoker&&t.color===o.color&&t.n===o.n;
  const keyOf=(t,o)=>{const x=t.falseJoker?o:t;return COLORS.indexOf(x.color)*13+x.n-1;};
  const W=52;
  function candidates(counts,wild){
    const out=[];
    function add(keys,points){
      const need={};let w=0;
      for(const k of keys){if((need[k]||0)<counts[k])need[k]=(need[k]||0)+1;else w++;}
      if(w>wild||w===keys.length)return;
      const use=Object.entries(need).map(([k,c])=>[+k,c]);
      if(w)use.push([W,w]);
      out.push({keys,use,points,set:keys[0]%13===keys[1]%13});
    }
    // Aynı renk seriler. Okeyli olanlar dahil.
    for(let c=0;c<4;c++)for(let s=1;s<=11;s++)for(let len=3;s+len-1<=13;len++){
      const keys=[];for(let n=s;n<s+len;n++)keys.push(c*13+n-1);
      add(keys,len*(2*s+len-1)/2);
    }
    // Aynı sayı, farklı renk grupları.
    for(let n=1;n<=13;n++)for(let m=0;m<16;m++){
      const keys=[];for(let c=0;c<4;c++)if(m>>c&1)keys.push(c*13+n-1);
      if(keys.length>=3)add(keys,n*keys.length);
    }
    return out;
  }
  // exact=true: verilen taşların hepsi perlere girmeli (yoksa null).
  // exact=false: eldeki en yüksek puanlı perleri bulur. Dönüş: {points, groups}
  function solve(tiles,okey,exact){
    const counts=new Array(53).fill(0);
    for(const t of tiles)counts[isWild(t,okey)?W:keyOf(t,okey)]++;
    const byKey=Array.from({length:52},()=>[]);
    for(const c of candidates(counts,counts[W]))for(const [k] of c.use)if(k!==W)byKey[k].push(c);
    const memo=new Map();
    function go(from){
      let k=from;while(k<52&&!counts[k])k++;
      if(k===52)return exact&&counts[W]?null:{points:0,list:null};
      const id=counts.join("");if(memo.has(id))return memo.get(id);
      let best=null;
      if(!exact){const save=counts[k];counts[k]=0;best=go(k+1);counts[k]=save;
        if(save>1){counts[k]=save-1;const r=go(k);counts[k]=save;if(r&&(!best||r.points>best.points))best=r;}}
      for(const c of byKey[k]){
        if(c.use.some(([x,q])=>counts[x]<q))continue;
        for(const [x,q] of c.use)counts[x]-=q;
        const r=go(k);
        for(const [x,q] of c.use)counts[x]+=q;
        if(r&&(!best||r.points+c.points>best.points))best={points:r.points+c.points,list:{c,next:r.list}};
      }
      memo.set(id,best);return best;
    }
    const res=go(0);if(!res)return null;
    const pool=tiles.slice(),groups=[];
    const take=f=>{const i=pool.findIndex(f);return i<0?null:pool.splice(i,1)[0];};
    const picked=[];for(let l=res.list;l;l=l.next)picked.push(l.c);
    const slots=picked.map(c=>c.keys.map(k=>take(t=>!isWild(t,okey)&&keyOf(t,okey)===k)));
    slots.forEach(g=>groups.push(g.map(t=>t||take(x=>isWild(x,okey)))));
    return {points:res.points,groups};
  }
  // En iyi perler, ama atmak için elde en az bir taş kalsın.
  function bestOpening(tiles,okey){
    let best=solve(tiles,okey,false);
    if(best.groups.flat().length<tiles.length)return best;
    best={points:0,groups:[]};
    tiles.forEach((_,i)=>{const r=solve(tiles.filter((_,j)=>j!==i),okey,false);if(r.points>best.points)best=r;});
    return best;
  }
  function pairs(tiles,okey){
    const wild=tiles.filter(t=>isWild(t,okey)),rest=tiles.filter(t=>!isWild(t,okey)),out=[],single=[];
    const same=(a,b)=>a.falseJoker||b.falseJoker?!!(a.falseJoker&&b.falseJoker):a.color===b.color&&a.n===b.n;
    while(rest.length){const t=rest.shift(),j=rest.findIndex(x=>same(t,x));if(j>=0)out.push([t,rest.splice(j,1)[0]]);else single.push(t);}
    while(wild.length&&single.length)out.push([single.shift(),wild.shift()]);
    while(wild.length>=2)out.push([wild.shift(),wild.shift()]);
    return out;
  }
  // "Seri diz": tam perler, yarım seriler, aynı sayılılar, sonra tekler. 44 karelik dizilim döner.
  function seriesRack(tiles,okey,cols){
    const full=solve(tiles,okey,false).groups;
    const used=new Set(full.flat());
    let rest=tiles.filter(t=>!used.has(t));
    const wild=rest.filter(t=>isWild(t,okey));
    rest=rest.filter(t=>!isWild(t,okey)).sort((a,b)=>keyOf(a,okey)-keyOf(b,okey));
    const num=t=>keyOf(t,okey)%13, col=t=>Math.floor(keyOf(t,okey)/13);
    const runs=[],left=[];
    while(rest.length){
      const run=[rest.shift()];
      for(;;){const last=run[run.length-1],i=rest.findIndex(x=>col(x)===col(last)&&num(x)===num(last)+1);
        if(i<0)break;run.push(rest.splice(i,1)[0]);}
      (run.length>1?runs:left).push(run.length>1?run:run[0]);
    }
    const sets=[],singles=[];
    left.sort((a,b)=>num(a)-num(b)||col(a)-col(b));
    while(left.length){
      const set=[left.shift()];
      for(let i=0;i<left.length;)if(num(left[i])===num(set[0])&&!set.some(x=>col(x)===col(left[i])))set.push(left.splice(i,1)[0]);else i++;
      if(set.length>1)sets.push(set);else singles.push(set[0]);
    }
    singles.sort((a,b)=>keyOf(a,okey)-keyOf(b,okey));
    const blocks=[...full,...wild.map(t=>[t]),...runs,...sets];
    function place(list){
      const out=new Array(44).fill(null);let i=0;
      for(const g of list){
        if(i%cols&&i%cols+g.length>cols)i+=cols-i%cols;
        if(i+g.length>44)return null;
        for(const t of g)out[i++]=t.id;
        if(i%cols)i++;
      }
      return out;
    }
    const one=singles.map(t=>[t]);
    return place([...blocks,...one])||place(singles.length?[...blocks,singles]:blocks)
      ||[...[...blocks.flat(),...singles].map(t=>t.id),...new Array(44)].slice(0,44).map(x=>x||null);
  }
  const api={solve,bestOpening,pairs,seriesRack};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.OkeyCore=api;
})(this);
