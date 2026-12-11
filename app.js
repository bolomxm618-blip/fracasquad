(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const cfg = window.FRACA_CONFIG || {};

  // Menú móvil
  const menuToggle = $('#menuToggle');
  const mainNav = $('#mainNav');
  menuToggle?.addEventListener('click', () => {
    mainNav?.classList.toggle('open');
  });
  mainNav?.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => mainNav.classList.remove('open'));
  });

  // Portada, redes y contacto
  const hero = cfg.hero || {};
  if ($('#heroTitle')) $('#heroTitle').textContent = hero.title || 'FRACA$QUAD';
  if ($('#heroSubtitle')) $('#heroSubtitle').textContent = hero.subtitle || '';

  const pCta = $('#heroPrimaryCta');
  if (pCta && hero.primaryCta) {
    pCta.textContent = hero.primaryCta.label;
    pCta.href = hero.primaryCta.href;
  }
  const sCta = $('#heroSecondaryCta');
  if (sCta && hero.secondaryCta) {
    sCta.textContent = hero.secondaryCta.label;
    sCta.href = hero.secondaryCta.href;
  }

  const badge = cfg.badge || {};
  const badgeImg = $('#heroBadgeImg');
  if (badgeImg) {
    if (badge.src) {
      badgeImg.src = badge.src;
      badgeImg.alt = badge.alt || 'FRACA$QUAD';
      badgeImg.addEventListener('error', () => {
        badgeImg.style.display = 'none';
      }, { once: true });
    } else {
      badgeImg.style.display = 'none';
    }
  }
  if ($('#heroBadgeTag')) $('#heroBadgeTag').textContent = badge.tag || 'FRACA$QUAD';

  const socials = cfg.socials || {};
  if ($('#tiktokTop') && socials.tiktok) $('#tiktokTop').href = socials.tiktok;
  if ($('#discordTop') && socials.discord) $('#discordTop').href = socials.discord;

  const contactBox = $('#contactLinks');
  if (contactBox && Array.isArray(cfg.contact)) {
    contactBox.replaceChildren();
    for (const c of cfg.contact) {
      const a = document.createElement('a');
      a.href = c.href;
      a.textContent = c.label;
      if (/^https?:\/\//i.test(c.href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      contactBox.append(a);
    }
  }

  if ($('#footerText')) {
    $('#footerText').textContent =
      cfg.footerText || `© ${new Date().getFullYear()} FRACA$QUAD`;
  }

  // Supabase
  const hasSupabase =
    typeof cfg.supabaseUrl === 'string' &&
    cfg.supabaseUrl.startsWith('https://') &&
    typeof cfg.supabaseAnonKey === 'string' &&
    cfg.supabaseAnonKey.length > 0 &&
    !cfg.supabaseAnonKey.startsWith('PEGA_');

  const db = hasSupabase && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  // Identidad de visitante (modal + cambiar apodo)
  const VISITOR_STORAGE_KEY = 'fracasquad_visitor_v1';
  const visitorModal = $('#visitorModal');
  const visitorForm = $('#visitorForm');
  const visitorInput = $('#visitorNicknameInput');
  const visitorError = $('#visitorError');
  const currentVisitorLabel = $('#currentVisitorLabel');

  function getStoredVisitor() {
    try {
      const raw = localStorage.getItem(VISITOR_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.visitor_id && parsed.display_name) return parsed;
    } catch (_) {}
    return null;
  }

  function saveStoredVisitor(v) {
    localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(v));
    if (currentVisitorLabel) currentVisitorLabel.textContent = v.display_name;
  }

  function openVisitorModal(force = false) {
    const current = getStoredVisitor();
    if (!force && current) {
      if (currentVisitorLabel) currentVisitorLabel.textContent = current.display_name;
      visitorModal?.classList.add('hidden');
      return;
    }
    if (visitorInput) visitorInput.value = current?.display_name || '';
    if (visitorError) visitorError.textContent = '';
    visitorModal?.classList.remove('hidden');
    setTimeout(() => visitorInput?.focus(), 40);
  }

  $('#changeVisitorBtn')?.addEventListener('click', () => openVisitorModal(true));

  visitorForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const nick = (visitorInput?.value || '').trim();
    if (nick.length < 2 || nick.length > 24) {
      if (visitorError) visitorError.textContent = 'Escribe un apodo entre 2 y 24 caracteres.';
      return;
    }

    const existing = getStoredVisitor();
    const visitorId = existing?.visitor_id || crypto.randomUUID();
    const visitorToken = existing?.visitor_token || crypto.randomUUID().replace(/-/g, '');

    if (db) {
      try {
        const { data: taken } = await db
          .from('visitor_profiles')
          .select('visitor_id, display_name')
          .ilike('display_name', nick)
          .neq('visitor_id', visitorId)
          .limit(1);

        if (taken && taken.length > 0) {
          if (visitorError) visitorError.textContent = 'Ese apodo ya está en uso. Prueba otro.';
          return;
        }

        const { error: upsertErr } = await db
          .from('visitor_profiles')
          .upsert({
            visitor_id: visitorId,
            visitor_token: visitorToken,
            display_name: nick,
            updated_at: new Date().toISOString()
          }, { onConflict: 'visitor_id' });

        if (upsertErr && upsertErr.code === '23505') {
          if (visitorError) visitorError.textContent = 'Ese apodo ya pertenece a otro visitante.';
          return;
        }
      } catch (_) {}
    }

    saveStoredVisitor({
      visitor_id: visitorId,
      visitor_token: visitorToken,
      display_name: nick
    });
    visitorModal?.classList.add('hidden');
  });

  openVisitorModal(false);

  function ensureVisitorIdentity() {
    const v = getStoredVisitor();
    if (!v) {
      openVisitorModal(true);
      return null;
    }
    return v;
  }

  // Carrusel 3D de victorias + Lightbox
  const stage = $('#slider3dStage');
  const counter = $('#carCounter');
  const pauseBtn = $('#pauseBtn');
  const lightbox = $('#roomLightbox');
  const lightboxImg = $('#lightboxImg');
  const lightboxCap = $('#lightboxCap');

  const basePath = (cfg.capturesBasePath || 'clans').replace(/\/+$/, '');
  const defaultSlides = Array.from({ length: cfg.winCount || 18 }, (_, i) => ({
    src: `${basePath}/sala${i + 1}.jpeg`,
    caption: `Sala ganada #${i + 1} · FRACA$QUAD`
  }));

  let slides = [...defaultSlides];
  let slideIdx = 0;
  let paused = false;
  let slideTimer = null;

  function openLightbox(idx) {
    if (!slides.length || !lightbox) return;
    slideIdx = (idx + slides.length) % slides.length;
    const item = slides[slideIdx];
    if (lightboxImg) {
      lightboxImg.src = item.src;
      lightboxImg.alt = item.caption || 'Sala FRACA$QUAD';
    }
    if (lightboxCap) lightboxCap.textContent = `${item.caption || ''} (${slideIdx + 1}/${slides.length})`;
    lightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    lightbox?.classList.add('hidden');
  }

  $('#lightboxClose')?.addEventListener('click', closeLightbox);
  $('#lightboxBackdrop')?.addEventListener('click', closeLightbox);
  $('#lightboxPrev')?.addEventListener('click', () => {
    stepSlide(-1);
    openLightbox(slideIdx);
  });
  $('#lightboxNext')?.addEventListener('click', () => {
    stepSlide(1);
    openLightbox(slideIdx);
  });

  function renderCarousel() {
    if (!stage || !slides.length) return;
    stage.replaceChildren();
    const n = slides.length;
    const isMobile = window.innerWidth <= 650;

    for (let offset = -2; offset <= 2; offset++) {
      const idx = (slideIdx + offset + n) % n;
      const item = slides[idx];

      const card = document.createElement('div');
      card.className = 'slider3d-card' + (offset === 0 ? ' is-center' : '');

      const abs = Math.abs(offset);
      const xStep = isMobile ? 95 : 175;
      const translateX = offset * xStep;
      const translateZ = abs === 0 ? 40 : abs === 1 ? -90 : -210;
      const rotateY = offset * -16;
      const scale = abs === 0 ? 1 : abs === 1 ? 0.82 : 0.66;
      const opacity = abs === 0 ? 1 : abs === 1 ? 0.72 : 0.34;
      const zIndex = 10 - abs;

      card.style.transform = `translateX(${translateX}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`;
      card.style.opacity = String(opacity);
      card.style.zIndex = String(zIndex);

      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.caption || 'Victoria FRACA$QUAD';
      img.loading = abs <= 1 ? 'eager' : 'lazy';
      img.decoding = 'async';

      const cap = document.createElement('span');
      cap.className = 'slider3d-cap';
      cap.textContent = item.caption || '';

      card.append(img, cap);
      card.addEventListener('click', () => {
        if (offset === 0) {
          openLightbox(idx);
        } else {
          slideIdx = idx;
          renderCarousel();
        }
      });
      stage.append(card);
    }

    if (counter) counter.textContent = `${slideIdx + 1} / ${n}`;
    if ($('#winsCountLabel')) {
      $('#winsCountLabel').textContent = `${Math.max(cfg.winCount || 18, n)} salas ganadas`;
    }
    if ($('#statWins')) {
      $('#statWins').textContent = String(Math.max(cfg.winCount || 18, n));
    }
  }

  function stepSlide(delta) {
    if (!slides.length) return;
    slideIdx = (slideIdx + delta + slides.length) % slides.length;
    renderCarousel();
  }

  function resetSlideTimer() {
    if (slideTimer) clearInterval(slideTimer);
    if (!paused && slides.length > 1) {
      slideTimer = setInterval(() => stepSlide(1), 3600);
    }
  }

  $('#prevBtn')?.addEventListener('click', () => {
    stepSlide(-1);
    resetSlideTimer();
  });
  $('#nextBtn')?.addEventListener('click', () => {
    stepSlide(1);
    resetSlideTimer();
  });
  pauseBtn?.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? '▶ Reanudar' : '❚❚ Pausar';
    resetSlideTimer();
  });
  window.addEventListener('resize', renderCarousel);

  renderCarousel();
  resetSlideTimer();

  async function syncCarouselSlides() {
    if (!db) return;
    try {
      const { data, error } = await db
        .from('carousel_slides')
        .select('caption, image_url, sort_order')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        slides = data.map(row => ({
          src: row.image_url,
          caption: row.caption || 'FRACA$QUAD'
        }));
        slideIdx = 0;
        renderCarousel();
        resetSlideTimer();
      }
    } catch (_) {}
  }

  // Integrantes
  async function loadMembers() {
    const box = $('#membersGrid');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db
        .from('clan_members')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data)) rows = data;
    }

    if ($('#statMembers')) $('#statMembers').textContent = String(rows.length);

    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.style.gridColumn = '1 / -1';
      empty.innerHTML = '<b>Sin integrantes registrados</b><p>Agrega integrantes desde el panel privado.</p>';
      box.append(empty);
      return;
    }

    for (const m of rows) {
      const card = document.createElement('article');
      card.className = 'member-card';

      if (m.photo_url) {
        const img = document.createElement('img');
        img.src = m.photo_url;
        img.alt = m.name || 'Integrante';
        card.append(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'avatar-placeholder';
        ph.textContent = '👤';
        card.append(ph);
      }

      const b = document.createElement('b');
      b.textContent = m.nickname ? `${m.name} (${m.nickname})` : m.name;

      const sm = document.createElement('small');
      sm.textContent = m.role || 'Integrante';

      card.append(b, sm);

      if (m.bio) {
        const p = document.createElement('p');
        p.textContent = m.bio;
        card.append(p);
      }

      box.append(card);
    }
  }

  // Torneos e inscripciones
  const regForm = $('#regForm');
  const regHint = $('#regHint');
  const regStatus = $('#regStatus');
  const regSelect = $('#regTournament');

  async function loadTournaments() {
    const listBox = $('#tournamentsList');
    if (listBox) listBox.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db
        .from('tournaments')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if ($('#statTournaments')) $('#statTournaments').textContent = String(rows.length);

    if (regSelect) {
      regSelect.replaceChildren();
      const openRows = rows.filter(t => (t.status || '').toLowerCase() !== 'finalizado');
      if (openRows.length) {
        for (const t of openRows) {
          const opt = document.createElement('option');
          opt.value = t.name;
          opt.dataset.tournamentId = t.id;
          opt.textContent = `${t.name} (${t.status})`;
          regSelect.append(opt);
        }
        if (regHint) regHint.textContent = 'Completa tus datos oficiales para inscribirte.';
      } else {
        const opt = document.createElement('option');
        opt.value = 'Registro general de clan / próximos torneos';
        opt.textContent = 'Registro general / próximos torneos';
        regSelect.append(opt);
        if (regHint) regHint.textContent = 'Envía tu registro general para próximos torneos.';
      }
    }

    if (!listBox) return;
    if (!rows.length) {
      listBox.innerHTML = '<div class="empty-state"><b>Aún no hay torneos publicados</b><p>Los torneos y resultados aparecerán aquí cuando se publiquen.</p></div>';
      return;
    }

    for (const t of rows) {
      listBox.append(buildEntryCard({
        title: t.name,
        imageUrl: t.image_url,
        metaLeft: t.tournament_date || '',
        badgeText: t.status || 'Torneo',
        description: t.description || '',
        extra: t.info_and_results ? `Información y resultados: ${t.info_and_results}` : ''
      }));
    }
  }

  regForm?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) {
      if (regStatus) regStatus.textContent = 'Configura Supabase en config.js para recibir inscripciones.';
      return;
    }

    const player = $('#regPlayer')?.value.trim() || '';
    const ffNick = $('#regFfNick')?.value.trim() || '';
    const playerId = $('#regPlayerId')?.value.trim() || '';
    const region = $('#regRegion')?.value.trim() || '';
    const role = $('#regRole')?.value.trim() || '';
    const tournament = regSelect?.value.trim() || '';
    const selectedOption = regSelect?.selectedOptions?.[0];
    const tournamentId = selectedOption?.dataset?.tournamentId || null;
    const contact = $('#regContact')?.value.trim() || '';
    const btn = $('#regSubmit');

    if (!player || !ffNick || !playerId || !region || !role || !tournament) {
      if (regStatus) regStatus.textContent = 'Completa todos los campos obligatorios.';
      return;
    }

    if (btn) btn.disabled = true;
    if (regStatus) regStatus.textContent = 'Enviando inscripción…';

    try {
      const { error } = await db.from('registrations').insert({
        player,
        ff_nick: ffNick,
        player_id: playerId,
        region,
        role,
        tournament,
        tournament_id: tournamentId,
        contact,
        status: 'pendiente'
      });

      if (error) {
        if (regStatus) regStatus.textContent = 'No se pudo enviar: ' + error.message;
      } else {
        regForm.reset();
        if (regStatus) regStatus.textContent = '¡Inscripción enviada!';
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Eventos, transmisiones, logros y noticias
  async function loadEvents() {
    const box = $('#eventsList');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db.from('clan_events').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><b>Sin eventos por ahora</b><p>Las actividades del clan aparecerán aquí.</p></div>';
      return;
    }

    for (const ev of rows) {
      box.append(buildEntryCard({
        title: ev.title,
        imageUrl: ev.image_url,
        metaLeft: ev.event_date || '',
        badgeText: ev.status || 'Evento',
        description: ev.description || '',
        extra: ev.results ? `Resultados: ${ev.results}` : ''
      }));
    }
  }

  async function loadStreams() {
    const box = $('#streamsList');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db.from('streams').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><b>Sin transmisiones registradas</b><p>Los directos o videos aparecerán aquí.</p></div>';
      return;
    }

    for (const s of rows) {
      const card = buildEntryCard({
        title: s.title,
        imageUrl: s.thumbnail_url,
        metaLeft: s.stream_date || '',
        badgeText: 'Transmisión',
        description: s.description || ''
      });
      const body = card.querySelector('.info-body');
      if (s.stream_url) {
        if (/\.(mp4|webm)(\?.*)?$/i.test(s.stream_url)) {
          const video = document.createElement('video');
          video.className = 'stream-video';
          video.src = s.stream_url;
          video.controls = true;
          video.preload = 'metadata';
          body.append(video);
        } else {
          const link = document.createElement('a');
          link.className = 'stream-btn';
          link.href = s.stream_url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Ver transmisión →';
          body.append(link);
        }
      }
      box.append(card);
    }
  }

  async function loadAchievements() {
    const box = $('#achievementsList');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db.from('achievements').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><b>Sin logros publicados aún</b><p>Los trofeos y logros aparecerán aquí.</p></div>';
      return;
    }

    for (const a of rows) {
      box.append(buildEntryCard({
        title: a.title,
        imageUrl: a.image_url,
        metaLeft: a.achievement_date || '',
        badgeText: 'Logro',
        description: a.description || ''
      }));
    }
  }

  async function loadNews() {
    const box = $('#newsList');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db.from('clan_news').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><b>Sin noticias recientes</b><p>Los comunicados oficiales aparecerán aquí.</p></div>';
      return;
    }

    for (const n of rows) {
      box.append(buildEntryCard({
        title: n.title,
        imageUrl: n.image_url,
        metaLeft: n.published_date || '',
        badgeText: 'Noticia',
        description: n.body || ''
      }));
    }
  }

  // Galería
  const feedBox = $('#galleryFeed');
  const galleryHint = $('#galleryHint');

  let posts = [];
  let likes = [];
  let comments = [];

  function paintFeed() {
    if (!feedBox) return;
    feedBox.replaceChildren();
    const visitor = getStoredVisitor();

    if ($('#statPosts')) $('#statPosts').textContent = String(posts.length);

    if (!posts.length) {
      feedBox.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><b>Galería vacía por ahora</b><p>Cuando se publiquen fotografías aparecerán aquí.</p></div>';
      return;
    }

    for (const post of posts) {
      const postLikes = likes.filter(l => l.post_id === post.id);
      const likedByMe = visitor ? postLikes.some(l => l.visitor_id === visitor.visitor_id) : false;
      const postComments = comments.filter(c => c.post_id === post.id);

      const card = document.createElement('article');
      card.className = 'photo-card';

      const img = document.createElement('img');
      img.src = post.image_url;
      img.alt = post.title || 'Publicación FRACA$QUAD';
      img.loading = 'lazy';

      const content = document.createElement('div');
      content.className = 'photo-content';

      const h3 = document.createElement('h3');
      h3.textContent = post.title || 'Publicación';

      const dateEl = document.createElement('div');
      dateEl.className = 'photo-date';
      dateEl.textContent = `Por ${post.author_name || 'FRACA$QUAD Admin'}`;

      const desc = document.createElement('p');
      desc.textContent = post.description || '';

      const actions = document.createElement('div');
      actions.className = 'photo-actions';

      const likeBtn = document.createElement('button');
      likeBtn.type = 'button';
      likeBtn.className = 'like-button' + (likedByMe ? ' liked' : '');
      likeBtn.textContent = `${likedByMe ? '♥' : '♡'} ${postLikes.length}`;
      likeBtn.addEventListener('click', () => toggleLike(post.id));

      const countSpan = document.createElement('span');
      countSpan.className = 'comment-count';
      countSpan.textContent = `${postComments.length} comentario${postComments.length === 1 ? '' : 's'}`;
      actions.append(likeBtn, countSpan);

      const cList = document.createElement('div');
      cList.className = 'comment-list';
      for (const c of postComments) {
        const item = document.createElement('div');
        item.className = 'comment';
        item.innerHTML = `<strong>${escapeHtml(c.display_name || 'Visitante')}:</strong> ${escapeHtml(c.body || '')}`;
        cList.append(item);
      }

      const cForm = document.createElement('form');
      cForm.className = 'comment-form';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 300;
      input.required = true;
      input.placeholder = visitor ? `Comentar como ${visitor.display_name}…` : 'Elige tu apodo…';
      const send = document.createElement('button');
      send.type = 'submit';
      send.textContent = 'Enviar';
      cForm.append(input, send);

      cForm.addEventListener('submit', e => {
        e.preventDefault();
        addComment(post.id, input, send);
      });

      content.append(h3, dateEl, desc, actions, cList, cForm);
      card.append(img, content);
      feedBox.append(card);
    }
  }

  async function loadGalleryAll() {
    if (!db) {
      if (galleryHint) galleryHint.textContent = 'Configura Supabase en config.js para activar la galería.';
      paintFeed();
      return;
    }

    const [pRes, lRes, cRes] = await Promise.all([
      db.from('gallery_posts').select('*').order('created_at', { ascending: false }),
      db.from('gallery_likes').select('*'),
      db.from('gallery_comments').select('*').order('created_at', { ascending: true })
    ]);

    if (pRes.error) {
      if (galleryHint) galleryHint.textContent = 'No se pudo cargar la galería: ' + pRes.error.message;
      return;
    }

    posts = pRes.data || [];
    likes = lRes.data || [];
    comments = cRes.data || [];
    if (galleryHint) galleryHint.textContent = '';
    paintFeed();
  }

  async function toggleLike(postId) {
    const visitor = ensureVisitorIdentity();
    if (!visitor || !db) return;

    const existing = likes.find(l => l.post_id === postId && l.visitor_id === visitor.visitor_id);
    if (existing) {
      likes = likes.filter(l => l.id !== existing.id);
      paintFeed();
      await db.from('gallery_likes').delete().eq('post_id', postId).eq('visitor_id', visitor.visitor_id);
    } else {
      likes.push({ id: 'temp-' + Date.now(), post_id: postId, visitor_id: visitor.visitor_id });
      paintFeed();
      await db.from('gallery_likes').insert({
        post_id: postId,
        visitor_id: visitor.visitor_id
      });
    }
  }

  async function addComment(postId, input, btn) {
    const visitor = ensureVisitorIdentity();
    if (!visitor || !db) return;

    const body = (input.value || '').trim();
    if (!body) return;

    btn.disabled = true;
    try {
      const { error } = await db.from('gallery_comments').insert({
        post_id: postId,
        visitor_id: visitor.visitor_id,
        display_name: visitor.display_name,
        body
      });
      if (!error) {
        input.value = '';
        await loadGalleryAll();
      }
    } finally {
      btn.disabled = false;
    }
  }

  function buildEntryCard({ title, imageUrl, metaLeft, badgeText, description, extra }) {
    const item = document.createElement('article');
    item.className = 'info-entry' + (imageUrl ? '' : ' no-media');

    if (imageUrl) {
      const img = document.createElement('img');
      img.className = 'info-thumb';
      img.src = imageUrl;
      img.alt = title || '';
      img.loading = 'lazy';
      item.append(img);
    }

    const body = document.createElement('div');
    body.className = 'info-body';

    const h3 = document.createElement('h3');
    h3.textContent = title || '';

    const meta = document.createElement('div');
    meta.className = 'info-meta';
    if (badgeText) {
      const pill = document.createElement('span');
      pill.className = 'status-pill';
      pill.textContent = badgeText;
      meta.append(pill);
    }
    if (metaLeft) {
      const d = document.createElement('span');
      d.textContent = metaLeft;
      meta.append(d);
    }

    body.append(h3, meta);

    if (description) {
      const p = document.createElement('p');
      p.textContent = description;
      body.append(p);
    }

    if (extra) {
      const ex = document.createElement('div');
      ex.className = 'info-extra';
      ex.textContent = extra;
      body.append(ex);
    }

    item.append(body);
    return item;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  if (db) {
    Promise.all([
      syncCarouselSlides(),
      loadMembers(),
      loadTournaments(),
      loadEvents(),
      loadStreams(),
      loadAchievements(),
      loadNews(),
      loadGalleryAll()
    ]).catch(() => {});

    db.channel('fracasquad-live-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carousel_slides' }, syncCarouselSlides)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_members' }, loadMembers)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, loadTournaments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_events' }, loadEvents)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'streams' }, loadStreams)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'achievements' }, loadAchievements)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clan_news' }, loadNews)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_posts' }, loadGalleryAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_likes' }, loadGalleryAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_comments' }, loadGalleryAll)
      .subscribe();
  } else {
    loadMembers();
    loadTournaments();
    loadEvents();
    loadStreams();
    loadAchievements();
    loadNews();
    paintFeed();
  }
})();
