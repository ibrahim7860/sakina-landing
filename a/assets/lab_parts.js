/* 2c · the string of lanterns. One small lantern for every person who said Ameen, hung from a festoon cord (swags
   between anchor points); each sways a little and flickers; metals vary so it reads as many people.
   A string holds `cap` lanterns (default 12): past that only the newest 12 hang and the number carries the rest
   (a second string was tried 2026-11-03 and read as clutter). Lanterns never shrink to dots.
   data-pts="x,y|x,y|…" anchors · data-sag · data-n · data-cap · data-new (index, newest = n-1) · data-label ·
   data-sc · data-cord · data-h · data-w · data-off */
(function(){
  const O='#4A2C10';
  const METAL=[['#D9A441','#F2C468','#C8473A'],['#A85A44','#F4E4C8','#2E8B6A'],['#D98AA0','#F6D2A8','#B03A62'],['#B8C2D0','#E8EEF6','#5B7FC0'],['#3A5BA8','#E2B46E','#E2B46E'],['#2E8B6A','#E2B46E','#E2B46E'],['#C98A3A','#F4D79A','#7A3E8E']];
  const DROPS=[9,17,6,13,20,8,15,5,12,18,7,14];
  let uid=0;
  function lantern(x,y,drop,m,sc,isNew,id,k,label){
    const [body,trim,tas]=m, ty=y+drop, s2=isNew?sc*1.22:sc;
    return `<g class="ls-l${isNew?' ls-new':''}" style="transform-origin:${x}px ${y}px;animation-delay:-${(k*0.73)%4.8}s;animation-duration:${4.2+(k%4)*0.45}s">`+
      `<line x1="${x}" y1="${y}" x2="${x}" y2="${ty}" stroke="${O}" stroke-width="1" opacity=".55"/>`+
      `<g transform="translate(${x} ${ty}) scale(${s2})">`+
        (isNew?`<circle cx="0" cy="16" r="13.5" fill="none" stroke="#FFE3A0" stroke-width="1.2" opacity=".7"/><circle class="ls-halo" cx="0" cy="16" r="9" fill="none" stroke="#FFE3A0" stroke-width="1.6"/>`:'')+
        `<circle class="ls-g" cx="0" cy="16" r="${isNew?17:13}" fill="url(#lsg${id})" style="animation-delay:-${(k*0.41)%3}s"/>`+
        `<circle cx="0" cy="1.6" r="1.7" fill="none" stroke="${O}" stroke-width="1.1"/>`+
        `<path d="M-6 9.2C-6 5 -3.3 3 0 3S6 5 6 9.2Z" fill="${body}" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>`+
        `<rect x="-7" y="9" width="14" height="2.6" rx="1.1" fill="${trim}" stroke="${O}" stroke-width="1.1"/>`+
        `<path d="M-6 11.6H6L4.7 21.6H-4.7Z" fill="url(#lsq${id})" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>`+
        `<path d="M0 13.6C1.7 15.6 1.8 17.6 0 19.4C-1.8 17.6 -1.7 15.6 0 13.6Z" fill="#FFFBEA"/>`+
        `<rect x="-5.4" y="21.4" width="10.8" height="2.6" rx="1.2" fill="${body}" stroke="${O}" stroke-width="1.1"/>`+
        `<line x1="0" y1="24" x2="0" y2="28" stroke="${tas}" stroke-width="1.7" stroke-linecap="round"/><circle cx="0" cy="28.6" r="1.3" fill="${tas}"/>`+
      `</g>`+(isNew&&label?`<text x="${x}" y="${(+ty)+s2*30+11}" text-anchor="middle" font-family="Allo,Nunito,system-ui,sans-serif" font-weight="800" font-size="10" letter-spacing=".08em" fill="#FFE3A0">${label.toUpperCase()}</text>`:'')+`</g>`;
  }
  function string(P,sag,n,sc,cord,id,off,nw,label,kStart,dropK){
    const sw=[]; let total=0;
    for(let i=0;i<P.length-1;i++){ const a=P[i],b=P[i+1],c=[(a[0]+b[0])/2,(a[1]+b[1])/2+2*sag]; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); sw.push({a,b,c,L}); total+=L; }
    const at=(q,t)=>[(1-t)*(1-t)*q.a[0]+2*(1-t)*t*q.c[0]+t*t*q.b[0],(1-t)*(1-t)*q.a[1]+2*(1-t)*t*q.c[1]+t*t*q.b[1]];
    const cnt=sw.map(q=>Math.floor(n*q.L/total)); let left=n-cnt.reduce((x,y)=>x+y,0);
    sw.map((q,i)=>[q.L*n/total-cnt[i],i]).sort((x,y)=>y[0]-x[0]).forEach(([,i])=>{ if(left>0){cnt[i]++;left--;} });
    let g='', k=0;
    sw.forEach((q,i)=>{ const m=cnt[i]; for(let j=0;j<m;j++){ const t=m===1?.5:.14+(.72*j/(m-1)); const [x,y]=at(q,t), kk=kStart+k;
      g+=lantern(x.toFixed(1),y.toFixed(1),DROPS[(kk+off)%DROPS.length]*(dropK||1),METAL[(kk*3+off)%METAL.length],sc,kk===nw,id,kk,label); k++; } });
    const cords=sw.map(q=>`M${q.a[0]} ${q.a[1]}Q${q.c[0]} ${q.c[1]} ${q.b[0]} ${q.b[1]}`).join('');
    const knots=P.slice(1,-1).map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="${cord}"/>`).join('');
    return `<path d="${cords}" fill="none" stroke="${cord}" stroke-width="1.4" stroke-linecap="round"/>${knots}${g}`;
  }
  function render(el){
    // draw at the box's real width (a chat bubble or card can be narrower than data-w) and scale the anchors to it,
    // so the cord always runs edge to edge and a lone lantern sits dead centre
    const W0=+(el.dataset.w||370), W=el.offsetWidth||W0, kx=W/W0;
    const id=++uid, H=+(el.dataset.h||80), n=+(el.dataset.n||0), sc=+(el.dataset.sc||1),
      sag=+(el.dataset.sag||22), cap=+(el.dataset.cap||12), cord=el.dataset.cord||'#7A5A3A', off=+(el.dataset.off||0), label=el.dataset.label;
    const P=(el.dataset.pts||`-6,8|${W0+6},8`).split('|').map(p=>p.split(',').map(Number)).map(([x,y])=>[x*kx,y]);
    const shown=Math.min(n,cap), front=shown, back=0;
    const nwRaw=el.dataset.new===undefined?-1:+el.dataset.new, nw=nwRaw<0?-1:nwRaw-(n-shown); // newest stay in front
    let body='';
    if(back>0){ const Pb=P.map(([x,y])=>[x,y+(+(el.dataset.tier||28))]);
      body+=`<g opacity=".62">`+string(Pb,sag,back,sc*.78,cord,id,off+5,-1,null,100,.5)+`</g>`; }
    body+=string(P,sag,front,sc,cord,id,off,nw-back,label,0);
    el.style.height=H+'px';
    el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs>`+
      `<radialGradient id="lsg${id}"><stop offset="0" stop-color="#FFD98A" stop-opacity=".75"/><stop offset=".5" stop-color="#FFC45C" stop-opacity=".22"/><stop offset="1" stop-color="#FFC45C" stop-opacity="0"/></radialGradient>`+
      `<linearGradient id="lsq${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".55" stop-color="#FFCB62"/><stop offset="1" stop-color="#EE9530"/></linearGradient>`+
      `</defs>${body}</svg>`;
  }
  document.querySelectorAll('.lstr').forEach(render);
  // P3 (sakina.page/a/): the page draws its views after the server answers,
  // so it calls these on the new view instead of relying on load time.
  (window.SakinaLanterns=window.SakinaLanterns||{}).strings=function(root){root.querySelectorAll('.lstr').forEach(render);};
})();
/* 2c · lanterns resting on the courtyard pool (scene-pool). One small fanous per person who said Ameen floats on the
   water. The pool is painted in perspective, so the newest rest near and large and older ones farther back and
   smaller; past the slots, the oldest are only small lights at the far end. Each lantern bobs, drifts a little and
   throws a long reflection; a new one can land with ripples. The plate and the lanterns share one SVG in plate
   coordinates (390×844), so any crop (data-vb) keeps them aligned.
   data-n · data-band="far,near" (plate y of the rows) · data-vb · data-hi (index from newest, 0 = newest) ·
   data-label (under it) · data-tag (pill above it) · data-off (metal shuffle) · class "land" = landing animation */
(function(){
  const IMG='assets/scene-pool.jpg', O='#4A2C10', HZ=384;
  const METAL=[['#D9A441','#F2C468','#C8473A'],['#A85A44','#F4E4C8','#2E8B6A'],['#D98AA0','#F6D2A8','#B03A62'],['#B8C2D0','#E8EEF6','#5B7FC0'],['#3A5BA8','#E2B46E','#E2B46E'],['#2E8B6A','#E2B46E','#E2B46E'],['#C98A3A','#F4D79A','#7A3E8E']];
  const poolX=(y,side)=>{const t=(y-HZ)/(860-HZ);const far=side<0?118:272, near=side<0?-70:460;return far+(near-far)*t;};
  const scaleAt=y=>.32+(y-HZ)/(844-HZ)*1.05;
  let uid=0;
  function fanous(m,id){
    const [body,trim,tas]=m;
    return `<circle cx="0" cy="1.6" r="1.7" fill="none" stroke="${O}" stroke-width="1.1"/>`+
      `<path d="M-6 9.2C-6 5 -3.3 3 0 3S6 5 6 9.2Z" fill="${body}" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>`+
      `<rect x="-7" y="9" width="14" height="2.6" rx="1.1" fill="${trim}" stroke="${O}" stroke-width="1.1"/>`+
      `<path d="M-6 11.6H6L4.7 21.6H-4.7Z" fill="url(#plq${id})" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>`+
      `<path d="M0 13.6C1.7 15.6 1.8 17.6 0 19.4C-1.8 17.6 -1.7 15.6 0 13.6Z" fill="#FFFBEA"/>`+
      `<rect x="-5.4" y="21.4" width="10.8" height="2.6" rx="1.2" fill="${body}" stroke="${O}" stroke-width="1.1"/>`;
  }
  function one(x,y,m,u,k,id,hi,label,tag){
    // local frame: dish rim at (0,0); lantern stands on it (height ~24 units); reflection hangs below.
    const d=(3.6+(k%5)*.35).toFixed(2), dd=(11+(k%4)*1.6).toFixed(1), del=(-(k*0.83)%4).toFixed(2);
    const L=`<g transform="translate(0 -24.5)">${fanous(m,id)}</g>`;
    let g=`<g><g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${u.toFixed(3)})"><g class="pl-drift${hi?' pl-new':''}" style="--dd:${dd}s;animation-delay:${del}s">`;
    g+=`<ellipse class="pl-sh" cx="0" cy="12" rx="5.5" ry="22" fill="url(#pls${id})" style="animation-delay:${del}s"/>`;
    g+=`<g class="pl-ref" style="--db:${d}s;animation-delay:${del}s" opacity=".3"><g transform="scale(1 -1) translate(0 -2)">${L}</g></g>`;
    if(hi){ g+=`<ellipse class="pl-rip" cx="0" cy="1" rx="16" ry="4.2" fill="none" stroke="#FFE3A0" stroke-width=".9"/><ellipse class="pl-rip" cx="0" cy="1" rx="16" ry="4.2" fill="none" stroke="#FFE3A0" stroke-width=".9" style="animation-delay:1.8s"/>`; }
    g+=`<g class="pl-bob" style="--db:${d}s;animation-delay:${del}s">`;
    g+=`<circle cx="0" cy="-12" r="${hi?19:15}" fill="url(#plg${id})" class="pl-sh" style="animation-delay:${del}s"/>`;
    if(hi) g+=`<circle cx="0" cy="-12" r="15" fill="none" stroke="#FFE3A0" stroke-width=".9" opacity=".75"/>`;
    g+=`<ellipse cx="0" cy="0" rx="8.6" ry="2.4" fill="#7A5226" stroke="${O}" stroke-width=".9"/>`+L+`</g>`;
    g+=`</g></g>`;
    // labels sit outside the lantern's scale so they stay readable at any distance
    const q=v=>(v).toFixed(1);
    if(label) g+=`<text x="${q(x)}" y="${q(y-40*u-8)}" text-anchor="middle" font-family="Allo,Nunito,system-ui,sans-serif" font-weight="800" font-size="10" letter-spacing="1" fill="#FFE3A0" stroke="rgba(8,12,28,.75)" stroke-width="3" paint-order="stroke">${label.toUpperCase()}</text>`;
    if(tag){ const w=tag.length*5.6+18, ty=y-40*u-10; g+=`<g transform="translate(${q(x)} ${q(ty)})"><rect x="${q(-w/2)}" y="-11" width="${q(w)}" height="20" rx="10" fill="#FFF8EA" stroke="#E2B46E" stroke-width="1"/><text x="0" y="3.6" text-anchor="middle" font-family="Allo,Nunito,system-ui,sans-serif" font-weight="800" font-size="10.5" fill="#3B2A1A">${tag}</text><path d="M-4 8.6l4 5 4-5z" fill="#FFF8EA"/></g>`; }
    return g+`</g>`;
  }
  function life(id){
    // stars that twinkle (clear of the moon and the cypresses), a shooting star now and then,
    // the arcade's lamps breathing, their light trembling on the water, and slow glints drifting across it
    let g=`<defs><radialGradient id="pll${id}"><stop offset="0" stop-color="#FFE2A0" stop-opacity=".95"/><stop offset=".4" stop-color="#FFB45C" stop-opacity=".35"/><stop offset="1" stop-color="#FFB45C" stop-opacity="0"/></radialGradient>`+
      `<linearGradient id="plss${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".9"/></linearGradient></defs>`;
    for(let k=0;k<26;k++){ const x=80+((k*97)%235), y=14+((k*53)%140); if(Math.hypot(x-318,y-96)<30) continue;
      g+=`<circle class="pl-tw" cx="${x}" cy="${y}" r="${(.7+(k%4)*.25).toFixed(2)}" fill="#F4F0FF" style="animation-duration:${(2.4+(k%5)*.7).toFixed(1)}s;animation-delay:-${(k*.61%4).toFixed(2)}s"/>`; }
    g+=`<g class="pl-shoot"><line x1="0" y1="0" x2="46" y2="0" stroke="url(#plss${id})" stroke-width="1.3" stroke-linecap="round"/></g>`;
    for(let i=0;i<7;i++){ const x=195+(i-3)*56, top=i===3?236:268, ly=top+(376-top)*.42, dl=(-(i*.9)%3).toFixed(2), du=(2.6+(i%3)*.7).toFixed(1);
      g+=`<circle class="pl-lamp" cx="${x}" cy="${ly.toFixed(1)}" r="13" fill="url(#pll${id})" style="animation-duration:${du}s;animation-delay:${dl}s"/>`;
      if(Math.abs(x-195)<60) g+=`<ellipse class="pl-lamp" cx="${x}" cy="${(384+(376-ly)*.55).toFixed(1)}" rx="4.5" ry="${(18+(i===3?6:0))}" fill="url(#pll${id})" opacity=".7" style="animation-duration:${du}s;animation-delay:${dl}s"/>`; }
    for(let k=0;k<5;k++){ const y=402+k*24, w=18+k*7;
      g+=`<ellipse class="pl-glint" cx="195" cy="${y}" rx="${w}" ry=".9" fill="#C8D2FF" style="animation-duration:${(7+k*1.7).toFixed(1)}s;animation-delay:-${(k*1.9).toFixed(1)}s"/>`; }
    return g;
  }
  function render(el){
    const boost=+(el.dataset.boost||1), id=++uid, n=+(el.dataset.n||0), vb=(el.dataset.vb||'0 0 390 844'), off=+(el.dataset.off||0);
    const [far,near]=(el.dataset.band||'398,585').split(',').map(Number), hi=el.dataset.hi===undefined?-1:+el.dataset.hi;
    // rows from near (big) to far (small), spacing shrinking with distance; slots nearest the centre fill first
    const R=6, rows=[]; for(let i=0;i<R;i++){ const y=near-(near-far)*(1-Math.pow(1-i/(R-1),1.7)); rows.push({y,c:3+i}); }
    const slots=[];
    rows.forEach((r,i)=>{ const u=scaleAt(r.y)*1.85*boost, L=poolX(r.y,-1)+16*u, Rr=poolX(r.y,1)-16*u, step=(Rr-L)/r.c;
      for(let j=0;j<r.c;j++){ const jit=((i*7+j*13)%5-2)*step*.08; const x=L+step*(j+.5)+(i%2?step*.22:-step*.1)+jit; slots.push({x,y:r.y+((j*5+i*3)%3-1)*1.2,u,row:i}); } });
    slots.sort((a,b)=>a.row-b.row||Math.abs(a.x-195)-Math.abs(b.x-195));
    const shown=Math.min(n,slots.length), rest=n-shown;
    let back='', front='';
    for(let k=0;k<shown;k++){ const sl=slots[k]; const html=one(sl.x,sl.y,METAL[(k*3+off)%METAL.length],sl.u,k,id,k===hi,k===hi?el.dataset.label:null,k===hi?el.dataset.tag:null);
      if(sl.row>=2) back=html+back; else front=html+front; }
    let farG=''; for(let k=0;k<Math.min(rest,18);k++){ const y=HZ+5+(k%3)*2.2, x=poolX(y,-1)+10+((k*37)%100)/100*(poolX(y,1)-poolX(y,-1)-20);
      farG+=`<circle class="pl-far" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1+(k%3)*.3).toFixed(1)}" fill="#FFD98A" style="animation-delay:-${k*.7}s"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="url(#plg${id})" opacity=".6"/>`; }
    el.innerHTML=`<svg viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>`+
      `<radialGradient id="plg${id}"><stop offset="0" stop-color="#FFD98A" stop-opacity=".8"/><stop offset=".45" stop-color="#FFC45C" stop-opacity=".25"/><stop offset="1" stop-color="#FFC45C" stop-opacity="0"/></radialGradient>`+
      `<radialGradient id="pls${id}"><stop offset="0" stop-color="#FFC870" stop-opacity=".55"/><stop offset=".6" stop-color="#E89A48" stop-opacity=".16"/><stop offset="1" stop-color="#E89A48" stop-opacity="0"/></radialGradient>`+
      `<linearGradient id="plq${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".55" stop-color="#FFCB62"/><stop offset="1" stop-color="#EE9530"/></linearGradient>`+
      `</defs><image href="${IMG}" x="0" y="0" width="390" height="844" preserveAspectRatio="none"/>${life(id)}${farG}${back}${front}</svg>`;
  }
  document.querySelectorAll('.pool').forEach(render);
  (window.SakinaLanterns=window.SakinaLanterns||{}).pools=function(root){root.querySelectorAll('.pool').forEach(render);};
  window.SakinaLanterns.render=function(root){window.SakinaLanterns.strings(root);window.SakinaLanterns.pools(root);};
  })();