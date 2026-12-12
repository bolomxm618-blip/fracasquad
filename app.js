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
  bannerUrl: '',
  stats: {
   wins: '0',
   matches: '18',
   members: '3',
   creationTime: formatCreationTime(cfg.foundedDate || '2025-06-10')
  },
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
   if (!mergedStats.creationTime) {
    mergedStats.creationTime = formatCreationTime(cfg.foundedDate || '2025-06-10');
   }
   return {
    ...defaults,
    ...raw,
    bannerUrl: raw.bannerUrl || '',
    stats: mergedStats
   };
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

 const MEMBERS_PER_PAGE = 6;
 let currentMembersPage = 1;
 let latestMembersList = [];

 function renderMembersPage() {
  const mg = $('#membersGrid');
  const pag = $('#membersPagination');
  const ind = $('#membersPageIndicator');
  const prevM = $('#membersPrevBtn');
  const nextM = $('#membersNextBtn');
  if (!mg) return;

  mg.replaceChildren();
  const list = Array.isArray(latestMembersList) ? latestMembersList : [];

  if (!list.length) {
   pag?.classList.add('hidden');
   mg.innerHTML = '<div class="empty-member"><div class="avatar-placeholder">＋</div><b>Espacio disponible</b><small>Agrega integrantes desde administración.</small></div>';
   return;
  }

  const totalPages = Math.max(1, Math.ceil(list.length / MEMBERS_PER_PAGE));
  if (currentMembersPage > totalPages) currentMembersPage = totalPages;
  if (currentMembersPage < 1) currentMembersPage = 1;

  const startIdx = (currentMembersPage - 1) * MEMBERS_PER_PAGE;
  const pageItems = list.slice(startIdx, startIdx + MEMBERS_PER_PAGE);

  pageItems.forEach(m => {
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

  if (pag) {
   if (totalPages > 1) {
    pag.classList.remove('hidden');
    if (ind) ind.textContent = `Página ${currentMembersPage} / ${totalPages}`;
    if (prevM) prevM.disabled = currentMembersPage <= 1;
    if (nextM) nextM.disabled = currentMembersPage >= totalPages;
   } else {
    pag.classList.add('hidden');
   }
  }
 }

 $('#membersPrevBtn')?.addEventListener('click', () => {
  if (currentMembersPage > 1) {
   currentMembersPage -= 1;
   renderMembersPage();
  }
 });

 $('#membersNextBtn')?.addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil((latestMembersList || []).length / MEMBERS_PER_PAGE));
  if (currentMembersPage < totalPages) {
   currentMembersPage += 1;
   renderMembersPage();
  }
 });

 function applyBanner(url) {
  const wrap = $('#clanBannerWrap');
  const img = $('#clanBannerImg');
  if (!wrap || !img) return;
  const clean = (url || '').trim();
  if (!clean || clean.startsWith('blob:')) {
   img.removeAttribute('src');
   wrap.classList.add('hidden');
   return;
  }
  img.onerror = () => {
   img.removeAttribute('src');
   wrap.classList.add('hidden');
  };
  img.onload = () => {
   wrap.classList.remove('hidden');
  };
  img.src = clean;
  wrap.classList.remove('hidden');
 }

 function render(d) {
  applyBanner(d.bannerUrl);

  Object.entries(d.stats || {}).forEach(([k, v]) => {
   const el = document.querySelector(`[data-stat="${k}"]`);
   if (el && v !== undefined && v !== null && String(v).trim() !== '') {
    el.textContent = String(v);
   }
  });

  latestMembersList = Array.isArray(d.members) ? d.members : [];
  renderMembersPage();

  const tl = $('#tournamentList'), sel = $('#tournamentSelect');
  const combinedTournaments = [...(d.tournaments || []), ...(d.events || [])];
  if (tl && sel) {
   tl.replaceChildren();
   const defaultTypes = ['4v4 Competitivo', 'Sala General / Scrim', 'Dúo / Squad Especial'];
   const open = (d.tournaments || []).filter(t => String(t.status || '').toLowerCase() !== 'finalizado');

   sel.innerHTML = '<option value="">Selecciona el tipo de torneo</option>';
   if (open.length) {
    open.forEach(t => {
     if (!t.name) return;
     const o = document.createElement('option');
     o.value = t.name;
     o.dataset.tournamentId = t.id || '';
     o.textContent = t.name;
     sel.append(o);
    });
   } else {
    defaultTypes.forEach(tp => {
     const o = document.createElement('option');
     o.value = tp;
     o.textContent = tp;
     sel.append(o);
    });
   }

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
     }
     tl.append(row);
    });
   }
   if ($('#registerButton')) $('#registerButton').disabled = false;
   if ($('#formMessage')) {
    $('#formMessage').textContent = open.length
     ? 'Torneos abiertos disponibles. Completa tu clan o team y tu WhatsApp.'
     : 'Completa el nombre de tu clan o team, el tipo de torneo y tu número de WhatsApp.';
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

 // GALERÍA 3D ROTATING IMAGE SLIDER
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
   toggleBtn.textContent = paused ? 'Reanudar' : 'Pausar';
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

  const [mRes, tRes, eRes, sRes, aRes, nRes, cfgRes] = await Promise.all([
   db.from('clan_members').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
   db.from('tournaments').select('*').order('created_at', { ascending: false }),
   db.from('clan_events').select('*').order('created_at', { ascending: false }),
   db.from('streams').select('*').order('created_at', { ascending: false }),
   db.from('achievements').select('*').order('created_at', { ascending: false }),
   db.from('clan_news').select('*').order('created_at', { ascending: false }),
   db.from('clan_settings').select('*').eq('id', 'main').maybeSingle()
  ]);

  if (!mRes.error && Array.isArray(mRes.data)) {
   current.members = mRes.data.map(m => ({
    name: m.name,
    nickname: m.nickname,
    role: m.role,
    photo: m.photo_url
   }));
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

  if (!cfgRes.error && cfgRes.data) {
   if (cfgRes.data.banner_url !== undefined) current.bannerUrl = cfgRes.data.banner_url || '';
   if (cfgRes.data.wins !== undefined && cfgRes.data.wins !== null) current.stats.wins = cfgRes.data.wins;
   if (cfgRes.data.matches !== undefined && cfgRes.data.matches !== null) current.stats.matches = cfgRes.data.matches;
   if (cfgRes.data.members !== undefined && cfgRes.data.members !== null) current.stats.members = cfgRes.data.members;
   if (cfgRes.data.creation_time) current.stats.creationTime = cfgRes.data.creation_time;
  }

  setData(current);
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
   .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_settings' }, syncSupabaseSections)
   .subscribe();
 }

 $('#registrationForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const selEl = $('#tournamentSelect');
  const selectedOpt = selEl?.selectedOptions?.[0];
  const clanOrTeam = String(f.get('clan_or_team') || '').trim();
  const tournamentType = String(f.get('tournament') || '').trim();
  const whatsapp = String(f.get('whatsapp') || '').trim();

  if (!clanOrTeam || !tournamentType || !whatsapp) return;

  const entry = {
   player: clanOrTeam,
   ff_nick: clanOrTeam,
   player_id: whatsapp,
   region: 'WhatsApp',
   role: 'Clan / Team',
   tournament: tournamentType,
   tournament_id: selectedOpt?.dataset?.tournamentId || null,
   contact: whatsapp,
   status: 'pendiente'
  };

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
  msg.textContent = '¡Inscripción enviada!';
 });

 const feed = $('#photoFeed');
 const igModal = $('#igPostModal');
 const igBackdrop = $('#igModalBackdrop');
 const igClose = $('#igModalClose');
 const igImg = $('#igModalImg');
 const igAuthor = $('#igModalAuthor');
 const igDate = $('#igModalDate');
 const igCaptionBox = $('#igModalCaptionBox');
 const igRepliesList = $('#igModalRepliesList');
 const igLikeBtn = $('#igModalLikeBtn');
 const igLikesText = $('#igModalLikesText');
 const igCommentsText = $('#igModalCommentsText');
 const igForm = $('#igModalForm');
 const igInput = $('#igModalInput');
 const igSend = $('#igModalSend');

 let activeModalState = null;

 function getSavedNick() {
  const saved = (localStorage.getItem(visitorNameKey) || visitorNick || '').trim();
  return saved || 'Usuario';
 }

 function createCommentRow(c) {
  const row = document.createElement('div');
  row.className = 'ig-comment-row';
  const userEl = document.createElement('div');
  userEl.className = 'ig-comment-user';
  userEl.textContent = c.display_name || getSavedNick();
  const bodyEl = document.createElement('div');
  bodyEl.className = 'ig-comment-text';
  bodyEl.textContent = c.body || '';
  row.append(userEl, bodyEl);
  return row;
 }

 function syncModalCounters() {
  if (!activeModalState) return;
  if (igLikeBtn) {
   igLikeBtn.classList.toggle('liked', !!activeModalState.liked);
  }
  if (igLikesText) {
   igLikesText.textContent = `${activeModalState.likesCount} likes`;
  }
  if (igCommentsText) {
   igCommentsText.textContent = `${activeModalState.commentsCount} comentarios`;
  }
 }

 async function openPostModal(state) {
  if (!igModal || !state?.post) return;
  activeModalState = state;
  const post = state.post;

  if (igImg) {
   igImg.src = post.image_url;
   igImg.alt = post.title || 'Publicación de FRACA$QUAD';
  }
  if (igAuthor) igAuthor.textContent = post.author_name || 'FRACA$QUAD';
  if (igDate) igDate.textContent = post.created_at ? new Date(post.created_at).toLocaleDateString('es-SV') : '';

  if (igCaptionBox) {
   igCaptionBox.replaceChildren();
   const b = document.createElement('strong');
   b.textContent = post.title || 'FRACA$QUAD';
   const txt = document.createElement('span');
   txt.textContent = post.description ? ` — ${post.description}` : '';
   igCaptionBox.append(b, txt);
  }

  syncModalCounters();

  if (igRepliesList) {
   igRepliesList.innerHTML = '<div class="empty-state compact"><p>Cargando comentarios...</p></div>';
  }

  igModal.classList.remove('hidden');
  setTimeout(() => igInput?.focus(), 40);

  if (!db) {
   if (igRepliesList) {
    igRepliesList.innerHTML = '<div class="empty-state compact"><p>Conecta la base de datos para ver comentarios.</p></div>';
   }
   return;
  }

  const { data, error } = await db
   .from('gallery_comments')
   .select('*')
   .eq('post_id', post.id)
   .order('created_at', { ascending: true })
   .limit(200);

  if (!igRepliesList) return;
  igRepliesList.replaceChildren();
  if (error || !data?.length) {
   state.commentsCount = 0;
   igRepliesList.innerHTML = '<div class="empty-state compact"><b>Sin comentarios aún</b><p>Sé el primero en comentar esta publicación.</p></div>';
  } else {
   state.commentsCount = data.length;
   data.forEach(c => igRepliesList.append(createCommentRow(c)));
   igRepliesList.scrollTop = igRepliesList.scrollHeight;
  }

  if (state.cardCommentCounter) {
   state.cardCommentCounter.textContent = `${state.commentsCount} comentarios`;
  }
  syncModalCounters();
 }

 function closePostModal() {
  igModal?.classList.add('hidden');
  activeModalState = null;
 }

 igClose?.addEventListener('click', closePostModal);
 igBackdrop?.addEventListener('click', closePostModal);
 document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && igModal && !igModal.classList.contains('hidden')) {
   closePostModal();
  }
 });

 igLikeBtn?.addEventListener('click', async () => {
  if (!activeModalState || !db) return;
  igLikeBtn.disabled = true;
  await activeModalState.toggleLike();
  syncModalCounters();
  igLikeBtn.disabled = false;
 });

 igForm?.addEventListener('submit', async ev => {
  ev.preventDefault();
  if (!activeModalState || !igInput || !db) return;
  const bodyText = igInput.value.trim();
  if (!bodyText) return;

  if (igSend) igSend.disabled = true;
  const authorNick = getSavedNick();

  const { data, error } = await db
   .from('gallery_comments')
   .insert({
    post_id: activeModalState.post.id,
    display_name: authorNick,
    body: bodyText
   })
   .select()
   .single();

  if (!error && data) {
   if (igRepliesList && !igRepliesList.querySelector('.ig-comment-row')) {
    igRepliesList.replaceChildren();
   }
   igRepliesList?.append(createCommentRow(data));
   if (igRepliesList) igRepliesList.scrollTop = igRepliesList.scrollHeight;

   activeModalState.commentsCount += 1;
   if (activeModalState.cardCommentCounter) {
    activeModalState.cardCommentCounter.textContent = `${activeModalState.commentsCount} comentarios`;
   }
   syncModalCounters();
   igInput.value = '';
  } else {
   alert('No se pudo enviar el comentario. Inténtalo de nuevo.');
  }

  if (igSend) igSend.disabled = false;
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

   const top = document.createElement('div');
   top.className = 'photo-card-top';
   const userBox = document.createElement('div');
   userBox.className = 'photo-card-user';
   const badge = document.createElement('div');
   badge.className = 'ig-avatar-badge';
   badge.textContent = 'F$';
   const info = document.createElement('div');
   const uName = document.createElement('strong');
   uName.textContent = post.author_name || 'FRACA$QUAD';
   const uDate = document.createElement('small');
   uDate.textContent = post.created_at ? new Date(post.created_at).toLocaleDateString('es-SV') : '';
   info.append(uName, uDate);
   userBox.append(badge, info);
   top.append(userBox);

   const mediaBtn = document.createElement('button');
   mediaBtn.type = 'button';
   mediaBtn.className = 'photo-media-btn';
   mediaBtn.setAttribute('aria-label', `Ver publicación: ${post.title || 'FRACA$QUAD'}`);
   const img = document.createElement('img');
   img.src = post.image_url;
   img.alt = post.title || 'Fotografía del clan';
   img.loading = 'lazy';
   mediaBtn.append(img);

   const content = document.createElement('div');
   content.className = 'photo-content';

   const actionRow = document.createElement('div');
   actionRow.className = 'ig-action-row';

   const likeBtn = document.createElement('button');
   likeBtn.type = 'button';
   likeBtn.className = 'ig-icon-btn' + (myLikeRes.data ? ' liked' : '');
   likeBtn.setAttribute('aria-label', 'Me gusta');
   const likeIcon = document.createElement('img');
   likeIcon.src = 'assets/icons/like.svg';
   likeIcon.alt = 'Like';
   likeBtn.append(likeIcon);

   const commentIconBtn = document.createElement('button');
   commentIconBtn.type = 'button';
   commentIconBtn.className = 'ig-icon-btn';
   commentIconBtn.setAttribute('aria-label', 'Ver y escribir comentarios');
   const commentIcon = document.createElement('img');
   commentIcon.src = 'assets/icons/comentario.svg';
   commentIcon.alt = 'Comentario';
   commentIconBtn.append(commentIcon);

   actionRow.append(likeBtn, commentIconBtn);

   const countsLine = document.createElement('div');
   countsLine.className = 'ig-counts-line';
   const likeCountEl = document.createElement('span');
   likeCountEl.textContent = `${likesRes.count || 0} likes`;
   const commentCountEl = document.createElement('span');
   commentCountEl.textContent = `${commentsRes.count || 0} comentarios`;
   countsLine.append(likeCountEl, commentCountEl);

   const title = document.createElement('h3');
   title.textContent = post.title || 'FRACA$QUAD';
   const desc = document.createElement('p');
   desc.textContent = post.description || '';

   const viewCommentsBtn = document.createElement('button');
   viewCommentsBtn.type = 'button';
   viewCommentsBtn.className = 'ig-open-comments-link';
   viewCommentsBtn.textContent = 'Ver comentarios…';

   const stateObj = {
    post,
    liked: !!myLikeRes.data,
    likesCount: likesRes.count || 0,
    commentsCount: commentsRes.count || 0,
    cardCommentCounter: commentCountEl,
    toggleLike: async () => {
     if (stateObj.liked) {
      const { error: delErr } = await db.from('gallery_likes').delete().eq('post_id', post.id).eq('visitor_id', visitorId);
      if (!delErr) {
       stateObj.liked = false;
       stateObj.likesCount = Math.max(0, stateObj.likesCount - 1);
      }
     } else {
      const { error: insErr } = await db.from('gallery_likes').insert({ post_id: post.id, visitor_id: visitorId });
      if (!insErr) {
       stateObj.liked = true;
       stateObj.likesCount += 1;
      }
     }
     likeBtn.classList.toggle('liked', stateObj.liked);
     likeCountEl.textContent = `${stateObj.likesCount} likes`;
    }
   };

   likeBtn.addEventListener('click', async () => {
    likeBtn.disabled = true;
    await stateObj.toggleLike();
    likeBtn.disabled = false;
   });

   const openModalHandler = () => openPostModal(stateObj);
   commentIconBtn.addEventListener('click', openModalHandler);
   viewCommentsBtn.addEventListener('click', openModalHandler);
   mediaBtn.addEventListener('click', openModalHandler);

   content.append(actionRow, countsLine, title, desc, viewCommentsBtn);
   card.append(top, mediaBtn, content);
   feed.append(card);
  }
 }

 loadFeed();
 if (db) {
  db.channel('fracasquad-gallery-live')
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_posts' }, loadFeed)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_likes' }, loadFeed)
   .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_comments' }, async payload => {
    loadFeed();
    if (activeModalState && !igModal?.classList.contains('hidden')) {
     const postId = payload?.new?.post_id || payload?.old?.post_id;
     if (postId === activeModalState.post.id) {
      const { data } = await db
       .from('gallery_comments')
       .select('*')
       .eq('post_id', postId)
       .order('created_at', { ascending: true })
       .limit(200);
      if (data && igRepliesList) {
       igRepliesList.replaceChildren();
       data.forEach(c => igRepliesList.append(createCommentRow(c)));
       activeModalState.commentsCount = data.length;
       if (activeModalState.cardCommentCounter) {
        activeModalState.cardCommentCounter.textContent = `${data.length} comentarios`;
       }
       syncModalCounters();
      }
     }
    }
   })
   .subscribe();
 }

 window.FRACA = { getData, setData, db, configured, render, loadFeed, syncSupabaseSections };
})();
