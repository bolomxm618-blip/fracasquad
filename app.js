(() => {
 const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
 const cfg = window.FRACA_CONFIG || {};
 const configured = !!(cfg.supabaseUrl?.startsWith('https://') && cfg.supabaseAnonKey && !cfg.supabaseAnonKey.startsWith('PEGA_'));
 const db = configured && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

 const visitorKey = 'fracasquad_visitor_id';
 let visitorId = localStorage.getItem(visitorKey);
 if (!visitorId) {
  visitorId = crypto.randomUUID();
  localStorage.setItem(visitorKey, visitorId);
 }
 const visitorNameKey = 'fracasquad_visitor_nick';
 let visitorNick = localStorage.getItem(visitorNameKey) || '';

 const demoKey = 'fracasquad_demo_content_v1';

 (() => {
 const modal = $('#firstVisitModal');
 const form = $('#firstVisitForm');
 const input = $('#firstVisitNick');
 const errorEl = $('#firstVisitError');
 if (!modal || !form || !input) return;
 const savedNick = (localStorage.getItem(visitorNameKey) || '').trim();
 if (!savedNick) {
  modal.classList.remove('hidden');
  setTimeout(() => input.focus(), 50);
 }
 form.addEventListener('submit', async e => {
  e.preventDefault();
  const nick = input.value.trim();
  if (nick.length < 2) {
   if (errorEl) errorEl.textContent = 'Ingresa al menos 2 caracteres.';
   return;
  }
  visitorNick = nick;
  localStorage.setItem(visitorNameKey, nick);
  if (db) {
   try {
    await db.from('visitor_profiles').upsert({
     visitor_id: visitorId,
     visitor_token: visitorId.replace(/-/g, ''),
     display_name: nick,
     updated_at: new Date().toISOString()
    }, { onConflict: 'visitor_id' });
   } catch (_) {}
  }
  modal.classList.add('hidden');
 });
})();


 function formatCreationTime(dateStr) {
  if (!dateStr) return '1 año y 6 meses';
  const start = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(start.getTime())) return '1 año y 6 meses';
  const now = new Date();
  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  if (now.getDate() < start.getDate()) months--;
  if (months < 0) { years--; months += 12; }
  if (years <= 0 && months <= 0) return 'Menos de 1 mes';
  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'año' : 'años'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mes' : 'meses'}`);
  return parts.join(' y ');
 }

 const defaults = {
  stats: { wins: '—', matches: '18', members: '5', creationTime: formatCreationTime(cfg.foundedDate || '2025-06-10') },
  members: [],
  tournaments: [],
  events: [],
  streams: [],
  achievements: [],
  news: []
 };

 const getData = () => {
  try {
   const raw = JSON.parse(localStorage.getItem(demoKey) || '{}');
   const mergedStats = { ...defaults.stats, ...(raw.stats || {}) };
   if (!mergedStats.matches || mergedStats.matches === '—') mergedStats.matches = '18';
   if (!mergedStats.members || mergedStats.members === '—') mergedStats.members = '5';
   mergedStats.creationTime = formatCreationTime(cfg.foundedDate || '2025-06-10');
   return { ...defaults, ...raw, stats: mergedStats };
  } catch {
   return { ...defaults, stats: { ...defaults.stats } };
  }
 };

 const setData = d => localStorage.setItem(demoKey, JSON.stringify(d));
 if ($('#year')) $('#year').textContent = String(new Date().getFullYear());

 const menu = $('#mainNav'), toggle = $('#menuToggle');
 toggle?.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
 });
 $$('#mainNav a').forEach(a => a.addEventListener('click', () => menu?.classList.remove('open')));

 const social = {
  tiktok: 'https://www.tiktok.com/@bolo7_x7?_r=1&_t=ZS-9C7mvjU2dT0',
  discord: 'https://discord.gg/bj6A8z8ug',
  whatsapp: 'https://chat.whatsapp.com/I4RZiho1YbBLwPFRprADKm?s=cl&p=i&iam=2'
 };
 $$('[data-social]').forEach(a => {
  const u = social[a.dataset.social] || cfg.social?.[a.dataset.social];
  if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
 });

 function render(d) {
  Object.entries(d.stats || {}).forEach(([k, v]) => {
   const el = document.querySelector(`[data-stat="${k}"]`);
   if (el) el.textContent = v || '—';
  });

  const mg = $('#membersGrid');
  if (mg) {
   mg.replaceChildren();
   if (!d.members?.length) {
    mg.innerHTML = '<div class="empty-member"><div class="avatar-placeholder">＋</div><b>Espacio disponible</b><small>Agrega integrantes desde administración.</small></div>';
   } else {
    d.members.forEach(m => {
     const el = document.createElement('article');
     el.className = 'member-card';
     const img = document.createElement('img');
     img.alt = m.name || 'Fotografía de integrante';
     img.src = m.photo || m.photo_url || 'assets/logo-referencia.png';
     const b = document.createElement('b');
     b.textContent = m.nickname ? `${m.name} (${m.nickname})` : m.name;
     const sm = document.createElement('small');
     sm.textContent = m.role || 'Integrante';
     el.append(img, b, sm);
     mg.append(el);
    });
   }
  }

  const tl = $('#tournamentList'), sel = $('#tournamentSelect');
  const combinedTournaments = [...(d.tournaments || []), ...(d.events || [])];
  if (tl && sel) {
   tl.replaceChildren();
   sel.innerHTML = '<option value="">Selecciona un torneo</option>';
   const open = (d.tournaments || []).filter(t => String(t.status || '').toLowerCase() !== 'finalizado');
   if (!combinedTournaments.length) {
    tl.innerHTML = '<div class="empty-state"><b>Aún no hay torneos publicados</b><p>Los eventos oficiales aparecerán aquí cuando el administrador los publique.</p></div>';
   } else {
    combinedTournaments.forEach(t => {
     const row = document.createElement('div');
     row.className = 'tournament-item';
     const left = document.createElement('div');
     const b = document.createElement('b');
     b.textContent = t.name || t.title || 'Torneo';
     const sm = document.createElement('small');
     const extra = t.info_and_results || t.results || '';
     sm.textContent = `${t.date || t.tournament_date || t.event_date || 'Fecha por anunciar'} · ${t.mode || 'Modalidad oficial'} · ${t.status || 'Activo'}${extra ? ` · ${extra}` : ''}`;
     left.append(b, sm);
     row.append(left);
     if (String(t.status || '').toLowerCase() !== 'finalizado' && t.name) {
      const btn = document.createElement('a');
      btn.className = 'button button-primary';
      btn.href = '#inscripciones';
      btn.textContent = 'Inscribirme';
      row.append(btn);
      const o = document.createElement('option');
      o.value = t.name;
      o.dataset.tournamentId = t.id || '';
      o.textContent = t.name;
      sel.append(o);
     }
     tl.append(row);
    });
   }
   if ($('#registerButton')) $('#registerButton').disabled = !open.length;
   if ($('#formMessage')) {
    $('#formMessage').textContent = open.length
     ? 'Inscripciones abiertas. Completa tus datos para solicitar tu lugar.'
     : 'Las inscripciones se habilitarán cuando haya un torneo abierto.';
   }
  }

  const stList = $('#streamsList');
  if (stList) {
   stList.replaceChildren();
   if (!d.streams?.length) {
    stList.className = 'empty-state compact';
    stList.innerHTML = '<b>Próximas transmisiones</b><p>Los enlaces de TikTok LIVE y las grabaciones se mostrarán aquí.</p>';
   } else {
    stList.className = 'tournament-list';
    d.streams.forEach(s => {
     const item = document.createElement('div');
     item.className = 'tournament-item';
     const left = document.createElement('div');
     const b = document.createElement('b');
     b.textContent = s.title || 'Transmisión';
     const sm = document.createElement('small');
     sm.textContent = `${s.stream_date || ''} ${s.description || ''}`.trim();
     left.append(b, sm);
     item.append(left);
     if (s.stream_url) {
      const a = document.createElement('a');
      a.className = 'button button-primary';
      a.href = s.stream_url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'Ver';
      item.append(a);
     }
     stList.append(item);
    });
   }
  }

  const achList = $('#achievementsList');
  if (achList) {
   achList.replaceChildren();
   if (!d.achievements?.length) {
    achList.className = 'empty-state compact';
    achList.innerHTML = '<b>Historial de logros</b><p>Los resultados oficiales y reconocimientos se publicarán aquí.</p>';
   } else {
    achList.className = 'tournament-list';
    d.achievements.forEach(a => {
     const item = document.createElement('div');
     item.className = 'tournament-item';
     const left = document.createElement('div');
     const b = document.createElement('b');
     b.textContent = a.title || 'Logro';
     const sm = document.createElement('small');
     sm.textContent = `${a.achievement_date || ''} ${a.description || ''}`.trim();
     left.append(b, sm);
     item.append(left);
     achList.append(item);
    });
   }
  }

  const nl = $('#newsList');
  if (nl) {
   nl.replaceChildren();
   if (!d.news?.length) {
    nl.className = 'empty-state compact';
    nl.innerHTML = '<b>Sin noticias por ahora</b><p>Los anuncios oficiales aparecerán en este espacio.</p>';
   } else {
    nl.className = 'tournament-list';
    d.news.forEach(n => {
     const x = document.createElement('article');
     x.className = 'news-item';
     const b = document.createElement('b');
     b.textContent = n.title || 'Noticia';
     const p = document.createElement('p');
     p.textContent = n.body || '';
     x.append(b, p);
     nl.append(x);
    });
   }
  }
 }

 render(getData());

 // GALERÍA 3D ROTATING IMAGE SLIDER (18 CAPTURAS BASE + SUPABASE carousel_slides)
 const stage = $('#roomSlider3D');
 const prevBtn = $('#roomPrevBtn');
 const nextBtn = $('#roomNextBtn');
 const toggleBtn = $('#roomToggleBtn');
 const indicator = $('#roomSliderIndicator');
 const counterEl = $('#roomSliderCounter');
 const lightbox = $('#roomLightbox');
 const lightboxImg = $('#roomLightboxImg');
 const lightboxCaption = $('#roomLightboxCaption');
 const lightboxClose = $('#roomLightboxClose');
 const lightboxBackdrop = $('#roomLightboxBackdrop');
 const lightboxPrev = $('#roomLightboxPrev');
 const lightboxNext = $('#roomLightboxNext');

 function initRoomSlider() {
  if (!stage) return;
  const basePath = (cfg.capturesBasePath ?? 'assets/clans').replace(/\/?$/, p => p ? `${p}/` : '');
  const list = Array.isArray(cfg.roomCaptures) && cfg.roomCaptures.length
   ? cfg.roomCaptures
   : Array.from({ length: 18 }, (_, i) => `sala${i + 1}.jpeg`);

  let items = list.map((file, idx) => {
   const cleanName = String(file).trim();
   return { file: cleanName, src: `${basePath}${cleanName}`, label: `Sala ganada #${idx + 1}`, index: idx };
  });

  let slides = [];
  let total = items.length;
  let currentIndex = 0;
  let paused = false;
  let timer = null;

  function buildSlides() {
   if (counterEl) counterEl.textContent = `${Math.max(18, items.length)} salas ganadas`;
   if ($('#statWins')) $('#statWins').textContent = String(Math.max(18, items.length));
   stage.replaceChildren();
   slides = items.map(item => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'slider3d-card';
    card.setAttribute('aria-label', item.label);
    const img = document.createElement('img');
    img.src = item.src;
    img.alt = item.label;
    const cap = document.createElement('span');
    cap.className = 'slider3d-cap';
    cap.textContent = item.label;
    card.append(img, cap);
    stage.append(card);
    return card;
   });
   total = slides.length;
   currentIndex = 0;
   updateSlider();
  }

  function updateSlider() {
   const isMobile = window.innerWidth <= 650;
   const spreadX = isMobile ? 135 : 235;
   const depthZ = isMobile ? 110 : 190;
   const maxAngle = isMobile ? 26 : 34;

   slides.forEach((card, i) => {
    let offset = i - currentIndex;
    const half = Math.floor(total / 2);
    if (offset > half) offset -= total;
    if (offset < -half) offset += total;

    const abs = Math.abs(offset);
    const visible = abs <= 3;
    card.style.display = visible ? 'flex' : 'none';
    if (!visible) return;

    const isCenter = offset === 0;
    const x = offset * spreadX;
    const z = isCenter ? 90 : -abs * depthZ;
    const rotY = Math.max(-maxAngle, Math.min(maxAngle, -offset * (isMobile ? 14 : 18)));
    const scale = isCenter ? 1 : Math.max(.66, 1 - abs * .14);
    const opacity = isCenter ? 1 : Math.max(.28, .85 - abs * .22);

    card.classList.toggle('is-center', isCenter);
    card.style.zIndex = String(40 - abs * 5);
    card.style.opacity = String(opacity);
    card.style.transform = `translate3d(${x}px, 0, ${z}px) rotateY(${rotY}deg) scale(${scale})`;

    card.onclick = () => {
     if (isCenter) openLightbox(currentIndex);
     else goTo(i);
    };
   });

   if (indicator) indicator.textContent = `${currentIndex + 1} / ${total}`;
   if (lightbox && !lightbox.classList.contains('hidden')) syncLightbox();
  }

  function goTo(idx) {
   if (!total) return;
   currentIndex = ((idx % total) + total) % total;
   updateSlider();
  }

  function startAuto() {
   stopAuto();
   if (!paused && total > 1) {
    timer = setInterval(() => goTo(currentIndex + 1), 3200);
   }
  }

  function stopAuto() {
   if (timer) { clearInterval(timer); timer = null; }
  }

  function syncLightbox() {
   const item = items[currentIndex];
   if (!item || !lightboxImg || !lightboxCaption) return;
   lightboxImg.src = item.src;
   lightboxImg.alt = item.label;
   lightboxCaption.textContent = `${item.label} (${currentIndex + 1} / ${total})`;
  }

  function openLightbox(idx) {
   currentIndex = ((idx % total) + total) % total;
   updateSlider();
   syncLightbox();
   lightbox?.classList.remove('hidden');
  }

  function closeLightbox() {
   lightbox?.classList.add('hidden');
  }

  prevBtn?.addEventListener('click', () => { goTo(currentIndex - 1); startAuto(); });
  nextBtn?.addEventListener('click', () => { goTo(currentIndex + 1); startAuto(); });
  toggleBtn?.addEventListener('click', () => {
   paused = !paused;
   toggleBtn.setAttribute('aria-pressed', String(paused));
   toggleBtn.textContent = paused ? '▶ Reanudar' : '❚❚ Pausar';
   if (paused) stopAuto(); else startAuto();
  });

  stage.addEventListener('mouseenter', () => { if (!paused) stopAuto(); });
  stage.addEventListener('mouseleave', () => { if (!paused) startAuto(); });

  lightboxPrev?.addEventListener('click', () => goTo(currentIndex - 1));
  lightboxNext?.addEventListener('click', () => goTo(currentIndex + 1));
  lightboxClose?.addEventListener('click', closeLightbox);
  lightboxBackdrop?.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', e => {
   if (!lightbox || lightbox.classList.contains('hidden')) return;
   if (e.key === 'Escape') closeLightbox();
   if (e.key === 'ArrowLeft') goTo(currentIndex - 1);
   if (e.key === 'ArrowRight') goTo(currentIndex + 1);
  });

  window.addEventListener('resize', updateSlider);
  buildSlides();
  startAuto();

  async function syncDbSlides() {
   if (!db) return;
   const { data, error } = await db
    .from('carousel_slides')
    .select('caption, image_url, sort_order')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
   if (!error && Array.isArray(data) && data.length > 0) {
    items = data.map((row, idx) => ({
     file: row.image_url,
     src: row.image_url,
     label: row.caption || `Sala ganada #${idx + 1}`,
     index: idx
    }));
    buildSlides();
    startAuto();
   }
  }

  syncDbSlides();
  if (db) {
   db.channel('fracasquad-carousel-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'carousel_slides' }, syncDbSlides)
    .subscribe();
  }
 }
 initRoomSlider();

 async function syncSupabaseSections() {
  if (!db) return;
  const current = getData();

  const [mRes, tRes, eRes, sRes, aRes, nRes] = await Promise.all([
   db.from('clan_members').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
   db.from('tournaments').select('*').order('created_at', { ascending: false }),
   db.from('clan_events').select('*').order('created_at', { ascending: false }),
   db.from('streams').select('*').order('created_at', { ascending: false }),
   db.from('achievements').select('*').order('created_at', { ascending: false }),
   db.from('clan_news').select('*').order('created_at', { ascending: false })
  ]);

  if (!mRes.error && Array.isArray(mRes.data)) {
   current.members = mRes.data.map(m => ({
    name: m.name,
    nickname: m.nickname,
    role: m.role,
    photo: m.photo_url
   }));
   current.stats.members = String(mRes.data.length);
  }
  if (!tRes.error && Array.isArray(tRes.data)) {
   current.tournaments = tRes.data.map(t => ({
    id: t.id,
    name: t.name,
    date: t.tournament_date,
    mode: t.description,
    status: t.status,
    info_and_results: t.info_and_results
   }));
   current.stats.wins = String(tRes.data.length);
  }
  if (!eRes.error && Array.isArray(eRes.data)) {
   current.events = eRes.data.map(ev => ({
    id: ev.id,
    name: ev.title,
    date: ev.event_date,
    mode: ev.description,
    status: ev.status,
    results: ev.results
   }));
  }
  if (!sRes.error && Array.isArray(sRes.data)) current.streams = sRes.data;
  if (!aRes.error && Array.isArray(aRes.data)) current.achievements = aRes.data;
  if (!nRes.error && Array.isArray(nRes.data)) current.news = nRes.data;

  render(current);
 }

 syncSupabaseSections();
 if (db) {
  db.channel('fracasquad-sections-live')
   .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_members' }, syncSupabaseSections)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, syncSupabaseSections)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_events' }, syncSupabaseSections)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'streams' }, syncSupabaseSections)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'achievements' }, syncSupabaseSections)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_news' }, syncSupabaseSections)
   .subscribe();
 }

 $('#registrationForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const selEl = $('#tournamentSelect');
  const selectedOpt = selEl?.selectedOptions?.[0];
  const entry = {
   player: f.get('player'),
   ff_nick: f.get('ff_nick') || '',
   player_id: f.get('playerId'),
   region: f.get('region') || '',
   role: f.get('role') || '',
   tournament: f.get('tournament'),
   tournament_id: selectedOpt?.dataset?.tournamentId || null,
   contact: f.get('contact') || '',
   status: 'pendiente'
  };
  if (!entry.tournament) return;
  const msg = $('#formMessage');
  if (!db) {
   msg.textContent = 'Las inscripciones estarán disponibles cuando se conecte la base de datos del sitio.';
   return;
  }
  const { error } = await db.from('registrations').insert(entry);
  if (error) {
   msg.textContent = 'No se pudo enviar. Verifica los datos e inténtalo de nuevo.';
   return;
  }
  e.currentTarget.reset();
  msg.textContent = '¡Inscripción recibida!';
 });

 const feed = $('#photoFeed');
 const drawer = $('#tiktokCommentsDrawer');
 const drawerBackdrop = $('#tiktokDrawerBackdrop');
 const drawerClose = $('#tiktokDrawerClose');
 const drawerTitle = $('#tiktokDrawerTitle');
 const drawerList = $('#tiktokDrawerList');
 const drawerForm = $('#tiktokDrawerForm');
 const drawerInput = $('#tiktokDrawerInput');
 const drawerSend = $('#tiktokDrawerSend');

 let activeDrawerPost = null;
 let activeDrawerCountEl = null;
 let activeDrawerCount = 0;

 function getCurrentUserName() {
  const saved = (localStorage.getItem(visitorNameKey) || visitorNick || '').trim();
  return saved || 'Usuario';
 }

 function makeTikTokComment(c) {
  const item = document.createElement('div');
  item.className = 'tiktok-comment-item';
  const author = document.createElement('div');
  author.className = 'tiktok-comment-author';
  author.textContent = c.display_name || getCurrentUserName();
  const body = document.createElement('div');
  body.className = 'tiktok-comment-body';
  body.textContent = c.body || '';
  item.append(author, body);
  return item;
 }

 async function openCommentsDrawer(post, countEl) {
  if (!drawer || !drawerList) return;
  activeDrawerPost = post;
  activeDrawerCountEl = countEl;
  if (drawerTitle) {
   drawerTitle.textContent = `Comentarios · ${post.title || 'Publicación'}`;
  }
  drawerList.innerHTML = '<div class="empty-state compact"><p>Cargando comentarios...</p></div>';
  drawer.classList.remove('hidden');
  setTimeout(() => drawerInput?.focus(), 40);

  if (!db) {
   drawerList.innerHTML = '<div class="empty-state compact"><p>Sin conexión a la base de datos.</p></div>';
   activeDrawerCount = 0;
   return;
  }

  const { data, error } = await db
   .from('gallery_comments')
   .select('*')
   .eq('post_id', post.id)
   .order('created_at', { ascending: true })
   .limit(100);

  drawerList.replaceChildren();
  if (error || !data?.length) {
   activeDrawerCount = 0;
   drawerList.innerHTML = '<div class="empty-state compact"><b>Aún no hay comentarios</b><p>Sé el primero en comentar.</p></div>';
  } else {
   activeDrawerCount = data.length;
   data.forEach(c => drawerList.append(makeTikTokComment(c)));
   drawerList.scrollTop = drawerList.scrollHeight;
  }
  if (activeDrawerCountEl) {
   activeDrawerCountEl.textContent = `${activeDrawerCount} comentarios`;
  }
 }

 function closeCommentsDrawer() {
  drawer?.classList.add('hidden');
  activeDrawerPost = null;
  activeDrawerCountEl = null;
 }

 drawerClose?.addEventListener('click', closeCommentsDrawer);
 drawerBackdrop?.addEventListener('click', closeCommentsDrawer);
 document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawer && !drawer.classList.contains('hidden')) {
   closeCommentsDrawer();
  }
 });

 drawerForm?.addEventListener('submit', async ev => {
  ev.preventDefault();
  if (!activeDrawerPost || !drawerInput) return;
  const text = drawerInput.value.trim();
  if (!text) return;

  if (drawerSend) drawerSend.disabled = true;
  const authorName = getCurrentUserName();

  if (!db) {
   alert('No se pudo publicar el comentario.');
   if (drawerSend) drawerSend.disabled = false;
   return;
  }

  const { data, error } = await db
   .from('gallery_comments')
   .insert({
    post_id: activeDrawerPost.id,
    visitor_id: visitorId,
    display_name: authorName,
    body: text
   })
   .select()
   .single();

  if (!error && data) {
   if (drawerList && !drawerList.querySelector('.tiktok-comment-item')) {
    drawerList.replaceChildren();
   }
   drawerList?.append(makeTikTokComment(data));
   if (drawerList) drawerList.scrollTop = drawerList.scrollHeight;
   activeDrawerCount += 1;
   if (activeDrawerCountEl) {
    activeDrawerCountEl.textContent = `${activeDrawerCount} comentarios`;
   }
   drawerInput.value = '';
  } else {
   alert('No se pudo publicar el comentario. Inténtalo de nuevo.');
  }

  if (drawerSend) drawerSend.disabled = false;
 });

 async function loadFeed() {
  if (!feed) return;
  if (!db) {
   feed.innerHTML = '<div class="empty-state"><b>Aún no hay fotografías publicadas</b><p>Las imágenes aparecerán aquí cuando el administrador las suba.</p></div>';
   return;
  }
  const { data: posts, error } = await db.from('gallery_posts').select('*').order('created_at', { ascending: false });
  if (error || !posts?.length) {
   feed.innerHTML = '<div class="empty-state"><b>Aún no hay fotografías publicadas</b><p>Las imágenes que suba el administrador aparecerán aquí.</p></div>';
   return;
  }
  feed.replaceChildren();
  for (const post of posts) {
   const [likesRes, commentsRes, myLikeRes] = await Promise.all([
    db.from('gallery_likes').select('id', { count: 'exact', head: true }).eq('post_id', post.id),
    db.from('gallery_comments').select('id', { count: 'exact', head: true }).eq('post_id', post.id),
    db.from('gallery_likes').select('id').eq('post_id', post.id).eq('visitor_id', visitorId).maybeSingle()
   ]);

   const card = document.createElement('article');
   card.className = 'photo-card';
   const img = document.createElement('img');
   img.src = post.image_url;
   img.alt = post.title || 'Fotografía del clan';
   img.loading = 'lazy';

   const content = document.createElement('div');
   content.className = 'photo-content';
   const title = document.createElement('h3');
   title.textContent = post.title || 'FRACA$QUAD';
   const desc = document.createElement('p');
   desc.textContent = post.description || '';
   const date = document.createElement('div');
   date.className = 'photo-date';
   date.textContent = new Date(post.created_at).toLocaleDateString('es-SV');

   const actions = document.createElement('div');
   actions.className = 'photo-actions';
   const like = document.createElement('button');
   like.className = 'like-button' + (myLikeRes.data ? ' liked' : '');
   like.type = 'button';
   like.textContent = myLikeRes.data ? '♥ Te gusta' : '♡ Me gusta';

   let likesCount = likesRes.count || 0;
   const count = document.createElement('span');
   count.className = 'like-count';
   count.textContent = `${likesCount} likes`;

   const commentBtn = document.createElement('button');
   commentBtn.className = 'comment-toggle-btn';
   commentBtn.type = 'button';
   const commentsTotal = commentsRes.count || 0;
   commentBtn.textContent = `💬 Comentar (${commentsTotal})`;

   const cc = document.createElement('span');
   cc.className = 'comment-count';
   cc.textContent = `${commentsTotal} comentarios`;

   commentBtn.addEventListener('click', () => openCommentsDrawer(post, cc));

   actions.append(like, count, commentBtn, cc);

   let likedState = !!myLikeRes.data;
   like.addEventListener('click', async () => {
    like.disabled = true;
    if (likedState) {
     const { error: delErr } = await db.from('gallery_likes').delete().eq('post_id', post.id).eq('visitor_id', visitorId);
     if (!delErr) {
      likedState = false;
      like.classList.remove('liked');
      like.textContent = '♡ Me gusta';
      likesCount = Math.max(0, likesCount - 1);
      count.textContent = `${likesCount} likes`;
     }
    } else {
     const { error: insErr } = await db.from('gallery_likes').insert({ post_id: post.id, visitor_id: visitorId });
     if (!insErr) {
      likedState = true;
      like.classList.add('liked');
      like.textContent = '♥ Te gusta';
      likesCount += 1;
      count.textContent = `${likesCount} likes`;
     }
    }
    like.disabled = false;
   });

   content.append(title, desc, date, actions);
   card.append(img, content);
   feed.append(card);
  }
 }

 loadFeed();
 if (db) {
  db.channel('fracasquad-gallery-live')
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_posts' }, loadFeed)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_likes' }, loadFeed)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_comments' }, loadFeed)
   .subscribe();
 }

 window.FRACA = { getData, setData, db, configured, render, loadFeed };
})();
