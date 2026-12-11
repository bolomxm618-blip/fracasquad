(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const cfg = window.FRACA_CONFIG || {};

  // =========================================================
  // 1. PORTADA, REDES Y CONTACTO
  // =========================================================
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
  if (badgeImg && badge.src) {
    badgeImg.src = badge.src;
    badgeImg.alt = badge.alt || 'Emblema FRACA$QUAD';
  }
  if ($('#heroBadgeTag')) $('#heroBadgeTag').textContent = badge.tag || 'FRACA$QUAD';

  const socials = cfg.socials || {};
  if ($('#tiktokLink') && socials.tiktok) $('#tiktokLink').href = socials.tiktok;
  if ($('#discordLink') && socials.discord) $('#discordLink').href = socials.discord;

  const contactBox = $('#contactLinks');
  if (contactBox && Array.isArray(cfg.contact)) {
    contactBox.replaceChildren();
    for (const c of cfg.contact) {
      const a = document.createElement('a');
      a.className = 'contact-link';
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
      cfg.footerText || `© ${new Date().getFullYear()} FRACA$QUAD. Todos los derechos reservados.`;
  }

  const bgVideo = $('#bgVideo');
  if (bgVideo && cfg.backgroundVideo) {
    bgVideo.src = cfg.backgroundVideo;
    bgVideo.play().catch(() => {});
  }

  // =========================================================
  // 2. CONEXIÓN SUPABASE
  // =========================================================
  const hasSupabase =
    typeof cfg.supabaseUrl === 'string' &&
    cfg.supabaseUrl.startsWith('https://') &&
    typeof cfg.supabaseAnonKey === 'string' &&
    cfg.supabaseAnonKey.length > 0 &&
    !cfg.supabaseAnonKey.startsWith('PEGA_');

  const db = hasSupabase && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  // =========================================================
  // 3. IDENTIDAD DE VISITANTE (MODAL INICIAL + CAMBIAR APODO)
  // =========================================================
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

  // =========================================================
  // 4. CARRUSEL DE VICTORIAS (18 SALAS + SLIDES DE SUPABASE)
  // =========================================================
  const track = $('#carouselTrack');
  const counter = $('#carCounter');
  const pauseBtn = $('#pauseBtn');

  const basePath = (cfg.capturesBasePath || 'clans').replace(/\/+$/, '');
  const defaultSlides = Array.from({ length: cfg.winCount || 18 }, (_, i) => ({
    src: `${basePath}/sala${i + 1}.jpeg`,
    caption: `Sala ganada #${i + 1} · FRACA$QUAD`
  }));

  let slides = [...defaultSlides];
  let slideIdx = 0;
  let paused = false;
  let slideTimer = null;

  function renderCarousel() {
    if (!track || !slides.length) return;
    track.replaceChildren();
    const n = slides.length;
    for (let offset = -2; offset <= 2; offset++) {
      const idx = (slideIdx + offset + n) % n;
      const item = slides[idx];

      const card = document.createElement('figure');
      card.className = 'slide-card';
      card.dataset.offset = String(offset);

      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.caption || 'Victoria FRACA$QUAD';
      img.loading = Math.abs(offset) <= 1 ? 'eager' : 'lazy';
      img.decoding = 'async';

      const cap = document.createElement('figcaption');
      cap.textContent = item.caption || '';

      card.append(img, cap);
      if (offset !== 0) {
        card.addEventListener('click', () => {
          slideIdx = idx;
          renderCarousel();
        });
      }
      track.append(card);
    }
    if (counter) counter.textContent = `${slideIdx + 1} / ${n}`;
    if ($('#winsCountLabel')) {
      $('#winsCountLabel').textContent = `${Math.max(cfg.winCount || 18, n)} salas ganadas`;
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

  // =========================================================
  // 5. INTEGRANTES DEL CLAN
  // =========================================================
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

    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'member-slot empty';
      empty.innerHTML = '<div class="plus">+</div><div><strong>Espacio disponible</strong><br>Agrega integrantes desde administración</div>';
      box.append(empty);
      return;
    }

    for (const m of rows) {
      const card = document.createElement('article');
      card.className = 'member-slot';

      if (m.photo_url) {
        const img = document.createElement('img');
        img.src = m.photo_url;
        img.alt = m.name || 'Integrante';
        img.style.cssText = 'width:100%;height:140px;object-fit:cover;border-radius:8px;margin-bottom:8px;';
        card.append(img);
      }

      const title = document.createElement('div');
      title.innerHTML = `<strong>${escapeHtml(m.name)}</strong>${m.nickname ? ` <span style="color:#c89eff;font-size:12px;">(${escapeHtml(m.nickname)})</span>` : ''}`;

      const role = document.createElement('div');
      role.style.cssText = 'font-size:12px;color:#b8adc9;margin-top:3px;';
      role.textContent = m.role || 'Integrante';

      card.append(title, role);

      if (m.bio) {
        const bio = document.createElement('p');
        bio.style.cssText = 'font-size:12px;color:#cfc7dc;margin:6px 0 0;line-height:1.45;';
        bio.textContent = m.bio;
        card.append(bio);
      }

      box.append(card);
    }
  }

  // =========================================================
  // 6. TORNEOS E INSCRIPCIONES
  // =========================================================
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
        if (regHint) regHint.textContent = 'Completa tus datos oficiales para inscribirte en un torneo activo o próximo.';
      } else {
        const opt = document.createElement('option');
        opt.value = 'Registro general de clan / próximos torneos';
        opt.textContent = 'Registro general / próximos torneos';
        regSelect.append(opt);
        if (regHint) regHint.textContent = 'No hay torneos abiertos ahora mismo, pero puedes enviar tu registro general.';
      }
    }

    if (!listBox) return;
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<strong>Aún no hay torneos publicados</strong>Los torneos oficiales y resultados aparecerán aquí cuando el administrador los publique.';
      listBox.append(empty);
      return;
    }

    for (const t of rows) {
      listBox.append(buildMediaCard({
        title: t.name,
        imageUrl: t.image_url,
        metaLeft: t.tournament_date || 'Fecha por confirmar',
        badgeText: t.status || 'Próximo',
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
      if (regStatus) regStatus.textContent = 'Completa todos los campos obligatorios de la inscripción.';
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
        if (regStatus) regStatus.textContent = 'No se pudo enviar la inscripción: ' + error.message;
      } else {
        regForm.reset();
        if (regStatus) regStatus.textContent = '¡Inscripción enviada! Quedó registrada para revisión del clan.';
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // =========================================================
  // 7. EVENTOS, TRANSMISIONES, LOGROS Y NOTICIAS
  // =========================================================
  async function loadEvents() {
    const box = $('#eventsList');
    if (!box) return;
    box.replaceChildren();

    let rows = [];
    if (db) {
      const { data, error } = await db
        .from('clan_events')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><strong>Sin eventos por ahora</strong>Las actividades y salas del clan aparecerán aquí.</div>';
      return;
    }

    for (const ev of rows) {
      box.append(buildMediaCard({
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
      const { data, error } = await db
        .from('streams')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><strong>Sin transmisiones registradas</strong>Los directos o videos del clan aparecerán aquí.</div>';
      return;
    }

    for (const s of rows) {
      const card = buildMediaCard({
        title: s.title,
        imageUrl: s.thumbnail_url,
        metaLeft: s.stream_date || '',
        badgeText: 'Transmisión',
        description: s.description || ''
      });

      const body = card.querySelector('.clan-card-body');
      if (s.stream_url) {
        const isDirectVideo = /\.(mp4|webm)(\?.*)?$/i.test(s.stream_url);
        if (isDirectVideo) {
          const video = document.createElement('video');
          video.className = 'stream-video-player';
          video.src = s.stream_url;
          video.controls = true;
          video.preload = 'metadata';
          body.append(video);
        } else {
          const link = document.createElement('a');
          link.className = 'stream-link-btn';
          link.href = s.stream_url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Ver transmisión / enlace →';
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
      const { data, error } = await db
        .from('achievements')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><strong>Sin logros publicados aún</strong>Los trofeos y reconocimientos del clan se mostrarán aquí.</div>';
      return;
    }

    for (const a of rows) {
      box.append(buildMediaCard({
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
      const { data, error } = await db
        .from('clan_news')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) rows = data;
    }

    if (!rows.length) {
      box.innerHTML = '<div class="empty-state"><strong>Sin noticias recientes</strong>Los comunicados oficiales del clan aparecerán aquí.</div>';
      return;
    }

    for (const n of rows) {
      box.append(buildMediaCard({
        title: n.title,
        imageUrl: n.image_url,
        metaLeft: n.published_date || '',
        badgeText: 'Noticia',
        description: n.body || ''
      }));
    }
  }

  // =========================================================
  // 8. GALERÍA ESTILO INSTAGRAM (LIKES + COMENTARIOS EN COLUMNA)
  // =========================================================
  const feedBox = $('#galleryFeed');
  const galleryHint = $('#galleryHint');

  let posts = [];
  let likes = [];
  let comments = [];

  function paintFeed() {
    if (!feedBox) return;
    feedBox.replaceChildren();
    const visitor = getStoredVisitor();

    if (!posts.length) {
      feedBox.innerHTML = '<div class="empty-state"><strong>Galería vacía por ahora</strong>Cuando el administrador publique fotografías aparecerán aquí.</div>';
      return;
    }

    for (const post of posts) {
      const postLikes = likes.filter(l => l.post_id === post.id);
      const likedByMe = visitor ? postLikes.some(l => l.visitor_id === visitor.visitor_id) : false;
      const postComments = comments.filter(c => c.post_id === post.id);

      const article = document.createElement('article');
      article.className = 'ig-post';

      const media = document.createElement('div');
      media.className = 'ig-media';
      const img = document.createElement('img');
      img.src = post.image_url;
      img.alt = post.title || 'Publicación FRACA$QUAD';
      img.loading = 'lazy';
      media.append(img);

      const side = document.createElement('div');
      side.className = 'ig-side';

      const topBlock = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'ig-head';
      const h3 = document.createElement('h3');
      h3.textContent = post.title || 'Publicación';
      const author = document.createElement('span');
      author.className = 'ig-author';
      author.textContent = post.author_name || 'FRACA$QUAD Admin';
      head.append(h3, author);

      const caption = document.createElement('p');
      caption.className = 'ig-caption';
      caption.textContent = post.description || '';
      topBlock.append(head, caption);

      const actions = document.createElement('div');
      actions.className = 'ig-actions';

      const likeBtn = document.createElement('button');
      likeBtn.type = 'button';
      likeBtn.className = 'like-btn' + (likedByMe ? ' liked' : '');
      likeBtn.textContent = `${likedByMe ? '♥' : '♡'} ${postLikes.length}`;
      likeBtn.addEventListener('click', () => toggleLike(post.id));

      const countSpan = document.createElement('span');
      countSpan.className = 'comment-count';
      countSpan.textContent = `${postComments.length} comentario${postComments.length === 1 ? '' : 's'}`;
      actions.append(likeBtn, countSpan);

      const commentsCol = document.createElement('div');
      commentsCol.className = 'ig-comments-col';
      for (const c of postComments) {
        const cItem = document.createElement('div');
        cItem.className = 'ig-comment-item';
        const cName = document.createElement('strong');
        cName.textContent = c.display_name || 'Visitante';
        const cText = document.createElement('span');
        cText.textContent = c.body || '';
        cItem.append(cName, cText);
        commentsCol.append(cItem);
      }

      const cForm = document.createElement('form');
      cForm.className = 'comment-form';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 300;
      input.required = true;
      input.placeholder = visitor
        ? `Comentar como ${visitor.display_name}…`
        : 'Elige tu apodo para comentar…';
      const send = document.createElement('button');
      send.type = 'submit';
      send.textContent = 'Enviar';
      cForm.append(input, send);

      cForm.addEventListener('submit', e => {
        e.preventDefault();
        addComment(post.id, input, send);
      });

      side.append(topBlock, actions, commentsCol, cForm);
      article.append(media, side);
      feedBox.append(article);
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

  // =========================================================
  // 9. UTILIDADES Y REALTIME
  // =========================================================
  function buildMediaCard({ title, imageUrl, metaLeft, badgeText, description, extra }) {
    const item = document.createElement('article');
    item.className = 'clan-card-item' + (imageUrl ? '' : ' no-img');

    if (imageUrl) {
      const img = document.createElement('img');
      img.className = 'clan-card-thumb';
      img.src = imageUrl;
      img.alt = title || '';
      img.loading = 'lazy';
      item.append(img);
    }

    const body = document.createElement('div');
    body.className = 'clan-card-body';

    const h3 = document.createElement('h3');
    h3.textContent = title || '';

    const meta = document.createElement('div');
    meta.className = 'clan-card-meta';
    if (badgeText) {
      const tag = document.createElement('span');
      tag.className = 'status-tag';
      tag.textContent = badgeText;
      meta.append(tag);
    }
    if (metaLeft) {
      const dateSpan = document.createElement('span');
      dateSpan.textContent = metaLeft;
      meta.append(dateSpan);
    }

    body.append(h3, meta);

    if (description) {
      const p = document.createElement('p');
      p.textContent = description;
      body.append(p);
    }

    if (extra) {
      const ex = document.createElement('div');
      ex.className = 'clan-card-extra';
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
