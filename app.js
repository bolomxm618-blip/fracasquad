(()=>{
 const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
 const cfg=window.FRACA_CONFIG||{}; const configured=!!(cfg.supabaseUrl?.startsWith('https://')&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.startsWith('PEGA_'));
 const db=configured&&window.supabase?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
 const visitorKey='fracasquad_visitor_id';let visitorId=localStorage.getItem(visitorKey);if(!visitorId){visitorId=crypto.randomUUID();localStorage.setItem(visitorKey,visitorId)}
 const demoKey='fracasquad_demo_content_v1';

 function formatCreationTime(dateStr){
  if(!dateStr)return '1 año y 6 meses';
  const start=new Date(dateStr+'T00:00:00');
  if(Number.isNaN(start.getTime()))return '1 año y 6 meses';
  const now=new Date();
  let years=now.getFullYear()-start.getFullYear();
  let months=now.getMonth()-start.getMonth();
  if(now.getDate()<start.getDate())months--;
  if(months<0){years--;months+=12}
  if(years<=0&&months<=0)return 'Menos de 1 mes';
  const parts=[];
  if(years>0)parts.push(`${years} ${years===1?'año':'años'}`);
  if(months>0)parts.push(`${months} ${months===1?'mes':'meses'}`);
  return parts.join(' y ');
 }

 const defaults={
  stats:{wins:'—',matches:'18',members:'5',creationTime:formatCreationTime(cfg.foundedDate||'2025-06-10')},
  members:[],
  tournaments:[],
  news:[]
 };

 const getData=()=>{
  try{
   const raw=JSON.parse(localStorage.getItem(demoKey)||'{}');
   const mergedStats={...defaults.stats,...(raw.stats||{})};
   if(!mergedStats.matches||mergedStats.matches==='—')mergedStats.matches='18';
   if(!mergedStats.members||mergedStats.members==='—')mergedStats.members='5';
   mergedStats.creationTime=formatCreationTime(cfg.foundedDate||'2025-06-10');
   return {...defaults,...raw,stats:mergedStats};
  }catch{
   return {...defaults,stats:{...defaults.stats}};
  }
 };

 const setData=d=>localStorage.setItem(demoKey,JSON.stringify(d));
 $('#year').textContent=new Date().getFullYear();const menu=$('#mainNav'),toggle=$('#menuToggle');toggle?.addEventListener('click',()=>{let open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});$$('#mainNav a').forEach(a=>a.addEventListener('click',()=>menu.classList.remove('open')));

 // Los enlaces sociales se mantienen configurados con las direcciones oficiales indicadas.
 const social={tiktok:'https://www.tiktok.com/@bolo7_x7?_r=1&_t=ZS-9C7mvjU2dT0',discord:'https://discord.gg/bj6A8z8ug',whatsapp:'https://chat.whatsapp.com/I4RZiho1YbBLwPFRprADKm?s=cl&p=i&iam=2'};
 $$('[data-social]').forEach(a=>{const u=social[a.dataset.social]||cfg.social?.[a.dataset.social];if(u){a.href=u;a.target='_blank';a.rel='noopener noreferrer'}});

 function render(d){
  Object.entries(d.stats||{}).forEach(([k,v])=>{let el=document.querySelector(`[data-stat="${k}"]`);if(el)el.textContent=v||'—'});
  const mg=$('#membersGrid');mg.replaceChildren();if(!d.members?.length)mg.innerHTML='<div class="empty-member"><div class="avatar-placeholder">＋</div><b>Espacio disponible</b><small>Agrega integrantes desde administración.</small></div>';else d.members.forEach(m=>{let el=document.createElement('article');el.className='member-card';let img=document.createElement('img');img.alt='Fotografía de integrante';img.src=m.photo||'assets/logo-referencia.png';let b=document.createElement('b');b.textContent=m.name;let sm=document.createElement('small');sm.textContent=m.role;el.append(img,b,sm);mg.append(el)});
  const tl=$('#tournamentList'),sel=$('#tournamentSelect');tl.replaceChildren();sel.innerHTML='<option value="">Selecciona un torneo</option>';const open=(d.tournaments||[]).filter(t=>t.status==='Abierto');if(!d.tournaments?.length)tl.innerHTML='<div class="empty-state"><b>Aún no hay torneos publicados</b><p>Los eventos oficiales aparecerán aquí cuando el administrador los publique.</p></div>';else d.tournaments.forEach(t=>{let row=document.createElement('div');row.className='tournament-item';let left=document.createElement('div'),b=document.createElement('b'),sm=document.createElement('small');b.textContent=t.name;sm.textContent=`${t.date||'Fecha por anunciar'} · ${t.mode||'Modalidad por anunciar'} · ${t.status}`;left.append(b,sm);row.append(left);if(t.status==='Abierto'){let btn=document.createElement('a');btn.className='button button-primary';btn.href='#inscripciones';btn.textContent='Inscribirme';row.append(btn);let o=document.createElement('option');o.value=t.name;o.textContent=t.name;sel.append(o)}tl.append(row)});
  $('#registerButton').disabled=!open.length;$('#formMessage').textContent=open.length?'Inscripciones abiertas. Completa tus datos para solicitar tu lugar.':'Las inscripciones se habilitarán cuando haya un torneo abierto.';
  const nl=$('#newsList');nl.replaceChildren();if(!d.news?.length)nl.innerHTML='<b>Sin noticias por ahora</b><p>Los anuncios oficiales aparecerán en este espacio.</p>';else d.news.forEach(n=>{let x=document.createElement('article'),b=document.createElement('b'),p=document.createElement('p');x.className='news-item';b.textContent=n.title;p.textContent=n.body;x.append(b,p);nl.append(x)});
 }
 render(getData());

 // GALERÍA 3D ROTATING IMAGE SLIDER (18 CAPTURAS DE SALAS GANADAS)
 const stage=$('#roomSlider3D');
 const prevBtn=$('#roomPrevBtn');
 const nextBtn=$('#roomNextBtn');
 const toggleBtn=$('#roomToggleBtn');
 const indicator=$('#roomSliderIndicator');
 const counterEl=$('#roomSliderCounter');
 const lightbox=$('#roomLightbox');
 const lightboxImg=$('#roomLightboxImg');
 const lightboxCaption=$('#roomLightboxCaption');
 const lightboxClose=$('#roomLightboxClose');
 const lightboxBackdrop=$('#roomLightboxBackdrop');
 const lightboxPrev=$('#roomLightboxPrev');
 const lightboxNext=$('#roomLightboxNext');

 function initRoomSlider(){
  if(!stage)return;
  const basePath=(cfg.capturesBasePath??'assets/clans').replace(/\/?$/, p => p ? `${p}/` : '');
  const list=Array.isArray(cfg.roomCaptures)&&cfg.roomCaptures.length
   ?cfg.roomCaptures
   :Array.from({length:18},(_,i)=>`sala${i+1}.jpeg`);
  const captionText='memes';
  const items=list.map((file,idx)=>{
   const cleanName=String(file).trim();
   return {file:cleanName,src:`${basePath}${cleanName}`,label:captionText,index:idx};
  });

  if(counterEl)counterEl.textContent=`${items.length} salas ganadas`;
  stage.replaceChildren();
  const slides=items.map(item=>{
   const card=document.createElement('button');
   card.type='button';
   card.className='slider3d-card';
   card.setAttribute('aria-label',item.label);
   const img=document.createElement('img');
   img.src=item.src;
   img.alt=item.label;
   const cap=document.createElement('span');
   cap.className='slider3d-cap';
   cap.textContent=item.label;
   card.append(img,cap);
   stage.append(card);
   return card;
  });

  const total=slides.length;
  let currentIndex=0;
  let paused=false;
  let timer=null;

  function updateSlider(){
   const isMobile=window.innerWidth<=650;
   const spreadX=isMobile?135:235;
   const depthZ=isMobile?110:190;
   const maxAngle=isMobile?26:34;

   slides.forEach((card,i)=>{
    let offset=i-currentIndex;
    const half=Math.floor(total/2);
    if(offset>half)offset-=total;
    if(offset<-half)offset+=total;

    const abs=Math.abs(offset);
    const visible=abs<=3;
    card.style.display=visible?'flex':'none';
    if(!visible)return;

    const isCenter=offset===0;
    const x=offset*spreadX;
    const z=isCenter?90:-abs*depthZ;
    const rotY=Math.max(-maxAngle,Math.min(maxAngle,-offset*(isMobile?14:18)));
    const scale=isCenter?1:Math.max(.66,1-abs*.14);
    const opacity=isCenter?1:Math.max(.28,.85-abs*.22);

    card.classList.toggle('is-center',isCenter);
    card.style.zIndex=String(40-abs*5);
    card.style.opacity=String(opacity);
    card.style.transform=`translate3d(${x}px, 0, ${z}px) rotateY(${rotY}deg) scale(${scale})`;

    card.onclick=()=>{
     if(isCenter){
      openLightbox(currentIndex);
     }else{
      goTo(i);
     }
    };
   });

   if(indicator){
    indicator.textContent=`${currentIndex+1} / ${total}`;
   }
   if(lightbox&&!lightbox.classList.contains('hidden')){
    syncLightbox();
   }
  }

  function goTo(idx){
   currentIndex=((idx%total)+total)%total;
   updateSlider();
  }

  function startAuto(){
   stopAuto();
   if(!paused&&total>1){
    timer=setInterval(()=>goTo(currentIndex+1),3200);
   }
  }

  function stopAuto(){
   if(timer){clearInterval(timer);timer=null}
  }

  function syncLightbox(){
   const item=items[currentIndex];
   if(!item||!lightboxImg||!lightboxCaption)return;
   lightboxImg.src=item.src;
   lightboxImg.alt=item.label;
   lightboxCaption.textContent=`${captionText} (${currentIndex+1} / ${total})`;
  }

  function openLightbox(idx){
   currentIndex=((idx%total)+total)%total;
   updateSlider();
   syncLightbox();
   lightbox?.classList.remove('hidden');
  }

  function closeLightbox(){
   lightbox?.classList.add('hidden');
  }

  prevBtn?.addEventListener('click',()=>{goTo(currentIndex-1);startAuto()});
  nextBtn?.addEventListener('click',()=>{goTo(currentIndex+1);startAuto()});
  toggleBtn?.addEventListener('click',()=>{
   paused=!paused;
   toggleBtn.setAttribute('aria-pressed',String(paused));
   toggleBtn.textContent=paused?'▶ Reanudar':'❚❚ Pausar';
   if(paused)stopAuto();else startAuto();
  });

  stage.addEventListener('mouseenter',()=>{if(!paused)stopAuto()});
  stage.addEventListener('mouseleave',()=>{if(!paused)startAuto()});

  lightboxPrev?.addEventListener('click',()=>goTo(currentIndex-1));
  lightboxNext?.addEventListener('click',()=>goTo(currentIndex+1));
  lightboxClose?.addEventListener('click',closeLightbox);
  lightboxBackdrop?.addEventListener('click',closeLightbox);
  document.addEventListener('keydown',e=>{
   if(!lightbox||lightbox.classList.contains('hidden'))return;
   if(e.key==='Escape')closeLightbox();
   if(e.key==='ArrowLeft')goTo(currentIndex-1);
   if(e.key==='ArrowRight')goTo(currentIndex+1);
  });

  window.addEventListener('resize',updateSlider);
  updateSlider();
  startAuto();
 }
 initRoomSlider();

 $('#registrationForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),entry={player:f.get('player'),player_id:f.get('playerId'),tournament:f.get('tournament'),contact:f.get('contact')};if(!entry.tournament)return;let msg=$('#formMessage');if(!db){msg.textContent='Las inscripciones estarán disponibles cuando se conecte la base de datos del sitio.';return}let {error}=await db.from('registrations').insert(entry);if(error){msg.textContent='No se pudo enviar. Verifica los datos e inténtalo de nuevo.';return}e.currentTarget.reset();msg.textContent='¡Inscripción recibida!';});
 const feed=$('#photoFeed');
 function makeComment(c){const el=document.createElement('div');el.className='comment';const name=document.createElement('b');name.textContent=(c.display_name||'Visitante')+': ';el.append(name,document.createTextNode(c.body));return el}
 async function loadFeed(){if(!feed)return;if(!db){feed.innerHTML='<div class="empty-state"><b>Aún no hay fotografías publicadas</b><p>Las imágenes aparecerán aquí cuando el administrador las suba.</p></div>';return}
  const {data:posts,error}=await db.from('gallery_posts').select('*').order('created_at',{ascending:false});if(error){feed.innerHTML='<div class="empty-state"><b>Aún no hay fotografías publicadas</b><p>Las imágenes aparecerán aquí cuando el administrador las suba.</p></div>';return}feed.replaceChildren();if(!posts?.length){feed.innerHTML='<div class="empty-state"><b>Aún no hay fotografías publicadas</b><p>Las imágenes que suba el administrador aparecerán aquí.</p></div>';return}
  for(const post of posts){const [likesRes,commentsRes,myLikeRes]=await Promise.all([db.from('gallery_likes').select('id',{count:'exact',head:true}).eq('post_id',post.id),db.from('gallery_comments').select('*').eq('post_id',post.id).order('created_at',{ascending:true}).limit(50),db.from('gallery_likes').select('id').eq('post_id',post.id).eq('visitor_id',visitorId).maybeSingle()]);
   const card=document.createElement('article');card.className='photo-card';const img=document.createElement('img');img.src=post.image_url;img.alt=post.title||'Fotografía del clan';img.loading='lazy';const content=document.createElement('div');content.className='photo-content';const title=document.createElement('h3');title.textContent=post.title||'FRACA$QUAD';const desc=document.createElement('p');desc.textContent=post.description||'';const date=document.createElement('div');date.className='photo-date';date.textContent=new Date(post.created_at).toLocaleDateString('es-SV');const actions=document.createElement('div');actions.className='photo-actions';const like=document.createElement('button');like.className='like-button'+(myLikeRes.data?' liked':'');like.type='button';like.textContent=myLikeRes.data?'♥ Te gusta':'♡ Me gusta';const count=document.createElement('span');count.className='like-count';count.textContent=`${likesRes.count||0} likes`;const cc=document.createElement('span');cc.className='comment-count';cc.textContent=`${commentsRes.data?.length||0} comentarios`;actions.append(like,count,cc);like.addEventListener('click',async()=>{like.disabled=true;if(myLikeRes.data){const {error}=await db.from('gallery_likes').delete().eq('post_id',post.id).eq('visitor_id',visitorId);if(!error){like.classList.remove('liked');like.textContent='♡ Me gusta';count.textContent=`${Math.max(0,(likesRes.count||0)-1)} likes`;myLikeRes.data=null;likesRes.count=Math.max(0,(likesRes.count||0)-1)}}else{const {error}=await db.from('gallery_likes').insert({post_id:post.id,visitor_id:visitorId});if(!error){like.classList.add('liked');like.textContent='♥ Te gusta';likesRes.count=(likesRes.count||0)+1;count.textContent=`${likesRes.count} likes`;myLikeRes.data={id:true}}}like.disabled=false});
   const comments=document.createElement('div');comments.className='comment-list';(commentsRes.data||[]).forEach(c=>comments.append(makeComment(c)));const form=document.createElement('form');form.className='comment-form';const input=document.createElement('input');input.maxLength=400;input.required=true;input.placeholder='Escribe un comentario…';const send=document.createElement('button');send.type='submit';send.textContent='Enviar';form.append(input,send);form.addEventListener('submit',async ev=>{ev.preventDefault();send.disabled=true;const {data,error}=await db.from('gallery_comments').insert({post_id:post.id,display_name:'Visitante',body:input.value.trim()}).select().single();if(!error){comments.append(makeComment(data));cc.textContent=`${comments.children.length} comentarios`;input.value=''}else alert('No se pudo publicar el comentario. Inténtalo de nuevo.');send.disabled=false});content.append(title,desc,date,actions,comments,form);card.append(img,content);feed.append(card);
  }
 }
 loadFeed();if(db){db.channel('fracasquad-gallery-live').on('postgres_changes',{event:'*',schema:'public',table:'gallery_posts'},loadFeed).on('postgres_changes',{event:'*',schema:'public',table:'gallery_likes'},loadFeed).on('postgres_changes',{event:'*',schema:'public',table:'gallery_comments'},loadFeed).subscribe()}
 window.FRACA={getData,setData,db,configured,render,loadFeed};
})();