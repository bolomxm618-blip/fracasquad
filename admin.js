(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const cfg = window.FRACA_CONFIG || {};

  const ready =
    typeof cfg.supabaseUrl === 'string' &&
    cfg.supabaseUrl.startsWith('https://') &&
    typeof cfg.supabaseAnonKey === 'string' &&
    cfg.supabaseAnonKey.length > 0 &&
    !cfg.supabaseAnonKey.startsWith('PEGA_');

  const db = ready && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  const GALLERY_BUCKET = cfg.galleryBucket || 'gallery';
  const MEDIA_BUCKET = cfg.mediaBucket || 'clan_media';
  const DEMO_KEY = 'fracasquad_demo_content_v1';

  const msg = (id, text) => {
    const el = $(id);
    if (el) el.textContent = text;
  };

  // NAVEGACIÓN POR PESTAÑAS
  $$('.admin-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      $$('.admin-tab').forEach(b => b.classList.remove('active'));
      $$('.tab-panel').forEach(p => p.classList.add('hidden'));
      tabBtn.classList.add('active');
      const target = document.getElementById(tabBtn.dataset.tab);
      if (target) target.classList.remove('hidden');
    });
  });

  // SUBIDA Y LIMPIEZA SEGURA EN SUPABASE STORAGE
  async function uploadFile(bucket, folder, file, allowedTypes, maxMB) {
    if (!file) return null;
    if (file.size > maxMB * 1024 * 1024) {
      throw new Error(`El archivo supera ${maxMB} MB.`);
    }
    if (!allowedTypes.includes(file.type)) {
      throw new Error('Formato de archivo no permitido.');
    }
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      upsert: false
    });
    if (error) {
      throw new Error('Error subiendo archivo: ' + error.message);
    }
    const { data } = db.storage.from(bucket).getPublicUrl(path);
    return { publicUrl: data.publicUrl, path };
  }

  async function removeStoragePaths(bucket, paths) {
    const valid = (paths || []).filter(Boolean);
    if (!valid.length || !db) return;
    const { error } = await db.storage.from(bucket).remove(valid);
    if (error) console.warn('Aviso al limpiar Storage:', error.message);
  }

  // =========================================================
  // 0. BANNER (1920x180) Y ESTADÍSTICAS
  // =========================================================
  let currentBannerStoragePath = '';

  function updateBannerPreview(url) {
    const prev = $('#bannerPreviewImg');
    if (!prev) return;
    const clean = (url || '').trim();
    if (clean) {
      prev.src = clean;
      prev.classList.remove('hidden');
    } else {
      prev.removeAttribute('src');
      prev.classList.add('hidden');
    }
  }

  $('#bannerUrlInput')?.addEventListener('input', e => {
    updateBannerPreview(e.target.value);
  });

  $('#bannerFileInput')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (file) {
      updateBannerPreview(URL.createObjectURL(file));
    }
  });

  async function loadBannerAndStats() {
    let localData = {};
    try {
      localData = JSON.parse(localStorage.getItem(DEMO_KEY) || '{}');
    } catch (_) {}

    let bannerUrl = localData.bannerUrl || '';
    let stats = {
      wins: localData.stats?.wins ?? '0',
      matches: localData.stats?.matches ?? '18',
      members: localData.stats?.members ?? '3',
      creationTime: localData.stats?.creationTime ?? '1 año y 6 meses'
    };

    if (db) {
      try {
        const { data, error } = await db
          .from('clan_settings')
          .select('*')
          .eq('id', 'main')
          .maybeSingle();
        if (!error && data) {
          bannerUrl = data.banner_url ?? bannerUrl;
          currentBannerStoragePath = data.banner_storage_path || '';
          stats = {
            wins: data.wins ?? stats.wins,
            matches: data.matches ?? stats.matches,
            members: data.members ?? stats.members,
            creationTime: data.creation_time ?? stats.creationTime
          };
        }
      } catch (_) {}
    }

    if ($('#bannerUrlInput')) $('#bannerUrlInput').value = bannerUrl;
    if ($('#statWinsInput')) $('#statWinsInput').value = stats.wins;
    if ($('#statMatchesInput')) $('#statMatchesInput').value = stats.matches;
    if ($('#statMembersInput')) $('#statMembersInput').value = stats.members;
    if ($('#statCreationInput')) $('#statCreationInput').value = stats.creationTime;
    updateBannerPreview(bannerUrl);
  }

  $('#clearBannerBtn')?.addEventListener('click', async () => {
    if ($('#bannerUrlInput')) $('#bannerUrlInput').value = '';
    if ($('#bannerFileInput')) $('#bannerFileInput').value = '';
    updateBannerPreview('');

    try {
      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || '{}');
      raw.bannerUrl = '';
      localStorage.setItem(DEMO_KEY, JSON.stringify(raw));
    } catch (_) {}

    if (db) {
      try {
        if (currentBannerStoragePath) {
          await removeStoragePaths(MEDIA_BUCKET, [currentBannerStoragePath]);
          currentBannerStoragePath = '';
        }
        await db.from('clan_settings').upsert({
          id: 'main',
          banner_url: '',
          banner_storage_path: '',
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });
      } catch (_) {}
    }
    msg('#bannerStatsMsg', 'Banner quitado.');
  });

  $('#bannerStatsForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#saveBannerStatsBtn');
    if (btn) btn.disabled = true;
    msg('#bannerStatsMsg', 'Guardando configuración…');

    const file = $('#bannerFileInput')?.files?.[0];
    let bannerUrl = ($('#bannerUrlInput')?.value || '').trim();
    let newStoragePath = currentBannerStoragePath;
    let uploaded = null;

    const newStats = {
      wins: ($('#statWinsInput')?.value ?? '').trim() || '0',
      matches: ($('#statMatchesInput')?.value ?? '').trim() || '0',
      members: ($('#statMembersInput')?.value ?? '').trim() || '0',
      creationTime: ($('#statCreationInput')?.value ?? '').trim() || '1 año y 6 meses'
    };

    try {
      if (file && db) {
        uploaded = await uploadFile(
          MEDIA_BUCKET,
          'banner',
          file,
          ['image/jpeg', 'image/png', 'image/webp'],
          8
        );
        bannerUrl = uploaded.publicUrl;
        newStoragePath = uploaded.path;
      } else if (file && !db) {
        bannerUrl = URL.createObjectURL(file);
      }

      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || '{}');
      raw.bannerUrl = bannerUrl;
      raw.stats = { ...(raw.stats || {}), ...newStats };
      localStorage.setItem(DEMO_KEY, JSON.stringify(raw));

      if (db) {
        const { error } = await db.from('clan_settings').upsert({
          id: 'main',
          banner_url: bannerUrl,
          banner_storage_path: newStoragePath,
          wins: newStats.wins,
          matches: newStats.matches,
          members: newStats.members,
          creation_time: newStats.creationTime,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });
        if (error) throw new Error(error.message);

        if (uploaded && currentBannerStoragePath && currentBannerStoragePath !== uploaded.path) {
          await removeStoragePaths(MEDIA_BUCKET, [currentBannerStoragePath]);
        }
        currentBannerStoragePath = newStoragePath;
      }

      if ($('#bannerUrlInput')) $('#bannerUrlInput').value = bannerUrl;
      if ($('#bannerFileInput')) $('#bannerFileInput').value = '';
      updateBannerPreview(bannerUrl);
      msg('#bannerStatsMsg', '¡Banner y estadísticas guardados!');
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#bannerStatsMsg', 'Guardado local listo. Aviso nube: ' + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // =========================================================
  // AUTENTICACIÓN ADMINISTRATIVA
  // =========================================================
  const loginForm = $('#loginForm');
  const loginBtn = $('#loginBtn');
  const logoutBtn = $('#logoutBtn');

  loginForm?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) {
      msg('#loginMsg', 'Primero configura Supabase en config.js.');
      return;
    }
    const email = $('#email')?.value.trim();
    const password = $('#password')?.value;
    if (!email || !password) {
      msg('#loginMsg', 'Escribe tu correo y contraseña.');
      return;
    }

    loginBtn.disabled = true;
    msg('#loginMsg', 'Iniciando sesión...');

    try {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) {
        msg('#loginMsg', 'Error de Supabase: ' + error.message);
        return;
      }
      await showDashboard();
    } catch (err) {
      msg('#loginMsg', 'Error inesperado: ' + err.message);
    } finally {
      loginBtn.disabled = false;
    }
  });

  async function showDashboard() {
    if (!db) return;
    try {
      const { data, error: userError } = await db.auth.getUser();
      const user = data?.user;
      if (userError || !user) {
        msg('#loginMsg', 'No se pudo verificar tu sesión.');
        return;
      }

      const { data: admin, error: adminError } = await db
        .from('fracasquad_admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (adminError) {
        msg('#loginMsg', 'Error comprobando administrador: ' + adminError.message);
        return;
      }
      if (!admin) {
        await db.auth.signOut();
        msg('#loginMsg', 'Tu cuenta no está registrada en fracasquad_admins.');
        return;
      }

      $('#loginBox')?.classList.add('hidden');
      $('#dashboard')?.classList.remove('hidden');

      await Promise.all([
        loadBannerAndStats(),
        loadPosts(),
        loadSlides(),
        loadMembers(),
        loadTournaments(),
        loadRegistrations(),
        loadEvents(),
        loadStreams(),
        loadAchievements(),
        loadNews()
      ]);
    } catch (err) {
      msg('#loginMsg', 'Error al abrir el panel: ' + err.message);
    }
  }

  logoutBtn?.addEventListener('click', async () => {
    if (!db) return;
    logoutBtn.disabled = true;
    try {
      await db.auth.signOut();
      $('#dashboard')?.classList.add('hidden');
      $('#loginBox')?.classList.remove('hidden');
      if ($('#password')) $('#password').value = '';
      msg('#loginMsg', 'Sesión cerrada correctamente.');
    } finally {
      logoutBtn.disabled = false;
    }
  });

  // =========================================================
  // 1. GALERÍA (CREAR, EDITAR, ELIMINAR)
  // =========================================================
  let postsCache = [];

  function resetPostForm() {
    $('#postForm')?.reset();
    $('#postEditId').value = '';
    $('#postAuthor').value = 'FRACA$QUAD Admin';
    $('#publishBtn').textContent = 'Subir y publicar';
    $('#postCancelEdit')?.classList.add('hidden');
  }

  $('#postCancelEdit')?.addEventListener('click', resetPostForm);

  async function loadPosts() {
    const box = $('#moderationList');
    if (!box || !db) return;
    box.textContent = 'Cargando publicaciones…';

    const { data, error } = await db
      .from('gallery_posts')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando galería: ' + error.message;
      return;
    }
    postsCache = data || [];
    box.replaceChildren();
    if (!postsCache.length) {
      box.textContent = 'Todavía no hay fotografías publicadas.';
      return;
    }

    for (const post of postsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const img = document.createElement('img');
      img.className = 'admin-preview';
      img.src = post.image_url;
      img.alt = post.title || 'Galería';

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = post.title || 'Sin título';
      const sm = document.createElement('small');
      sm.textContent = `Autor: ${post.author_name || 'FRACA$QUAD Admin'} · ${post.description || 'Sin descripción'}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#postEditId').value = post.id;
        $('#postTitle').value = post.title || '';
        $('#postAuthor').value = post.author_name || 'FRACA$QUAD Admin';
        $('#postDescription').value = post.description || '';
        $('#publishBtn').textContent = 'Actualizar publicación';
        $('#postCancelEdit')?.classList.remove('hidden');
        $('#postTitle').focus();
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm('¿Eliminar esta publicación de la galería?')) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('gallery_posts').delete().eq('id', post.id);
        if (delErr) {
          alert('No se pudo eliminar: ' + delErr.message);
          delBtn.disabled = false;
          return;
        }
        await removeStoragePaths(GALLERY_BUCKET, [post.storage_path]);
        if ($('#postEditId').value === post.id) resetPostForm();
        await loadPosts();
      };

      btns.append(editBtn, delBtn);
      row.append(img, info, btns);
      box.append(row);
    }
  }

  $('#postForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#postEditId').value.trim();
    const title = $('#postTitle').value.trim();
    const authorName = $('#postAuthor').value.trim() || 'FRACA$QUAD Admin';
    const description = $('#postDescription').value.trim();
    const file = $('#postImage')?.files?.[0];
    const btn = $('#publishBtn');

    if (!title) {
      msg('#postMsg', 'Escribe un título.');
      return;
    }
    if (!editId && !file) {
      msg('#postMsg', 'Selecciona una fotografía para publicar.');
      return;
    }

    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#postMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(
          GALLERY_BUCKET,
          'posts',
          file,
          ['image/jpeg', 'image/png', 'image/webp'],
          8
        );
      }

      if (editId) {
        const prev = postsCache.find(p => p.id === editId);
        const payload = {
          title,
          author_name: authorName,
          description
        };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('gallery_posts').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) {
          await removeStoragePaths(GALLERY_BUCKET, [prev.storage_path]);
        }
        msg('#postMsg', '¡Publicación actualizada!');
      } else {
        const { error } = await db.from('gallery_posts').insert({
          title,
          author_name: authorName,
          description,
          image_url: uploaded.publicUrl,
          storage_path: uploaded.path
        });
        if (error) throw new Error(error.message);
        msg('#postMsg', '¡Fotografía publicada en la galería!');
      }

      resetPostForm();
      await loadPosts();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(GALLERY_BUCKET, [uploaded.path]);
      msg('#postMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 2. CARRUSEL PRINCIPAL
  // =========================================================
  let slidesCache = [];

  function resetSlideForm() {
    $('#slideForm')?.reset();
    $('#slideEditId').value = '';
    $('#slideOrder').value = '0';
    $('#slideSaveBtn').textContent = 'Guardar diapositiva';
    $('#slideCancelEdit')?.classList.add('hidden');
  }

  $('#slideCancelEdit')?.addEventListener('click', resetSlideForm);

  async function loadSlides() {
    const box = $('#slidesAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando carrusel…';

    const { data, error } = await db
      .from('carousel_slides')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      box.textContent = 'Error cargando carrusel: ' + error.message;
      return;
    }
    slidesCache = data || [];
    box.replaceChildren();
    if (!slidesCache.length) {
      box.textContent = 'No hay diapositivas personalizadas (la web muestra las 18 salas ganadas por defecto).';
      return;
    }

    for (const slide of slidesCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const img = document.createElement('img');
      img.className = 'admin-preview';
      img.src = slide.image_url;
      img.alt = slide.caption || 'Carrusel';

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = slide.caption || 'Diapositiva';
      const sm = document.createElement('small');
      sm.textContent = `Orden: ${slide.sort_order ?? 0}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#slideEditId').value = slide.id;
        $('#slideCaption').value = slide.caption || '';
        $('#slideOrder').value = String(slide.sort_order ?? 0);
        $('#slideSaveBtn').textContent = 'Actualizar diapositiva';
        $('#slideCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm('¿Eliminar esta imagen del carrusel?')) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('carousel_slides').delete().eq('id', slide.id);
        if (delErr) {
          alert(delErr.message);
          delBtn.disabled = false;
          return;
        }
        await removeStoragePaths(MEDIA_BUCKET, [slide.storage_path]);
        if ($('#slideEditId').value === slide.id) resetSlideForm();
        await loadSlides();
      };

      btns.append(editBtn, delBtn);
      row.append(img, info, btns);
      box.append(row);
    }
  }

  $('#slideForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#slideEditId').value.trim();
    const caption = $('#slideCaption').value.trim();
    const sortOrder = Number($('#slideOrder').value || 0);
    const file = $('#slideImage')?.files?.[0];
    const btn = $('#slideSaveBtn');

    if (!caption) return;
    if (!editId && !file) {
      msg('#slideMsg', 'Selecciona una imagen para el carrusel.');
      return;
    }

    btn.disabled = true;
    let uploaded = null;
    try {
      if (file) {
        msg('#slideMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'carousel', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }
      if (editId) {
        const prev = slidesCache.find(s => s.id === editId);
        const payload = { caption, sort_order: sortOrder };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('carousel_slides').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#slideMsg', '¡Diapositiva actualizada!');
      } else {
        const { error } = await db.from('carousel_slides').insert({
          caption,
          sort_order: sortOrder,
          image_url: uploaded.publicUrl,
          storage_path: uploaded.path
        });
        if (error) throw new Error(error.message);
        msg('#slideMsg', '¡Imagen agregada al carrusel!');
      }
      resetSlideForm();
      await loadSlides();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#slideMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 3. INTEGRANTES
  // =========================================================
  let membersCache = [];

  function resetMemberForm() {
    $('#memberForm')?.reset();
    $('#memberEditId').value = '';
    $('#memberOrder').value = '0';
    $('#memberSaveBtn').textContent = 'Guardar integrante';
    $('#memberCancelEdit')?.classList.add('hidden');
  }

  $('#memberCancelEdit')?.addEventListener('click', resetMemberForm);

  async function loadMembers() {
    const box = $('#membersAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando integrantes…';

    const { data, error } = await db
      .from('clan_members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      box.textContent = 'Error cargando integrantes: ' + error.message;
      return;
    }
    membersCache = data || [];
    box.replaceChildren();
    if (!membersCache.length) {
      box.textContent = 'No hay integrantes registrados todavía.';
      return;
    }

    for (const m of membersCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const img = document.createElement('img');
      img.className = 'admin-preview';
      img.src = m.photo_url || 'assets/logo-referencia.png';
      img.alt = m.name;

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = `${m.name}${m.nickname ? ` (${m.nickname})` : ''}`;
      const sm = document.createElement('small');
      sm.textContent = `Rol: ${m.role} · Orden: ${m.sort_order ?? 0}${m.bio ? ` · ${m.bio}` : ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#memberEditId').value = m.id;
        $('#memberName').value = m.name || '';
        $('#memberNickname').value = m.nickname || '';
        $('#memberRole').value = m.role || '';
        $('#memberOrder').value = String(m.sort_order ?? 0);
        $('#memberBio').value = m.bio || '';
        $('#memberSaveBtn').textContent = 'Actualizar integrante';
        $('#memberCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar a ${m.name}?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('clan_members').delete().eq('id', m.id);
        if (delErr) {
          alert(delErr.message);
          delBtn.disabled = false;
          return;
        }
        await removeStoragePaths(MEDIA_BUCKET, [m.storage_path]);
        if ($('#memberEditId').value === m.id) resetMemberForm();
        await loadMembers();
      };

      btns.append(editBtn, delBtn);
      row.append(img, info, btns);
      box.append(row);
    }
  }

  $('#memberForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#memberEditId').value.trim();
    const name = $('#memberName').value.trim();
    const nickname = $('#memberNickname').value.trim();
    const role = $('#memberRole').value.trim();
    const sortOrder = Number($('#memberOrder').value || 0);
    const bio = $('#memberBio').value.trim();
    const file = $('#memberPhoto')?.files?.[0];
    const btn = $('#memberSaveBtn');

    if (!name || !role) return;
    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#memberMsg', 'Subiendo fotografía…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'members', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }

      if (editId) {
        const prev = membersCache.find(x => x.id === editId);
        const payload = { name, nickname, role, sort_order: sortOrder, bio };
        if (uploaded) {
          payload.photo_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('clan_members').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#memberMsg', '¡Integrante actualizado!');
      } else {
        const { error } = await db.from('clan_members').insert({
          name,
          nickname,
          role,
          sort_order: sortOrder,
          bio,
          photo_url: uploaded?.publicUrl || null,
          storage_path: uploaded?.path || null
        });
        if (error) throw new Error(error.message);
        msg('#memberMsg', '¡Integrante agregado y visible en la web!');
      }

      resetMemberForm();
      await loadMembers();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#memberMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 4. TORNEOS
  // =========================================================
  let tournamentsCache = [];

  function resetTournamentForm() {
    $('#tournamentForm')?.reset();
    $('#tournamentEditId').value = '';
    $('#tournamentStatus').value = 'Próximo';
    $('#tournamentSaveBtn').textContent = 'Guardar torneo';
    $('#tournamentCancelEdit')?.classList.add('hidden');
  }

  $('#tournamentCancelEdit')?.addEventListener('click', resetTournamentForm);

  async function loadTournaments() {
    const box = $('#tournamentsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando torneos…';

    const { data, error } = await db
      .from('tournaments')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando torneos: ' + error.message;
      return;
    }
    tournamentsCache = data || [];
    box.replaceChildren();
    if (!tournamentsCache.length) {
      box.textContent = 'No hay torneos creados todavía.';
      return;
    }

    for (const t of tournamentsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      if (t.image_url) {
        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = t.image_url;
        img.alt = t.name;
        row.append(img);
      }

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = `${t.name} [${t.status}]`;
      const sm = document.createElement('small');
      sm.textContent = `${t.tournament_date || 'Sin fecha'} · ${t.description || ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#tournamentEditId').value = t.id;
        $('#tournamentName').value = t.name || '';
        $('#tournamentDate').value = t.tournament_date || '';
        $('#tournamentStatus').value = t.status || 'Próximo';
        $('#tournamentDesc').value = t.description || '';
        $('#tournamentResults').value = t.info_and_results || '';
        $('#tournamentSaveBtn').textContent = 'Actualizar torneo';
        $('#tournamentCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar el torneo "${t.name}"?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('tournaments').delete().eq('id', t.id);
        if (delErr) {
          alert(delErr.message);
          delBtn.disabled = false;
          return;
        }
        await removeStoragePaths(MEDIA_BUCKET, [t.storage_path]);
        if ($('#tournamentEditId').value === t.id) resetTournamentForm();
        await loadTournaments();
      };

      btns.append(editBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  $('#tournamentForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#tournamentEditId').value.trim();
    const name = $('#tournamentName').value.trim();
    const tournamentDate = $('#tournamentDate').value.trim();
    const status = $('#tournamentStatus').value;
    const description = $('#tournamentDesc').value.trim();
    const infoAndResults = $('#tournamentResults').value.trim();
    const file = $('#tournamentImage')?.files?.[0];
    const btn = $('#tournamentSaveBtn');

    if (!name) return;
    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#tournamentMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'tournaments', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }

      if (editId) {
        const prev = tournamentsCache.find(x => x.id === editId);
        const payload = {
          name,
          tournament_date: tournamentDate,
          status,
          description,
          info_and_results: infoAndResults
        };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('tournaments').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#tournamentMsg', '¡Torneo actualizado!');
      } else {
        const { error } = await db.from('tournaments').insert({
          name,
          tournament_date: tournamentDate,
          status,
          description,
          info_and_results: infoAndResults,
          image_url: uploaded?.publicUrl || null,
          storage_path: uploaded?.path || null
        });
        if (error) throw new Error(error.message);
        msg('#tournamentMsg', '¡Torneo publicado!');
      }

      resetTournamentForm();
      await loadTournaments();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#tournamentMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 5. INSCRIPCIONES (ACEPTAR / RECHAZAR / ELIMINAR)
  // =========================================================
  $('#reloadRegistrationsBtn')?.addEventListener('click', loadRegistrations);

  async function loadRegistrations() {
    const box = $('#registrationsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando inscripciones…';

    const { data, error } = await db
      .from('registrations')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando inscripciones: ' + error.message;
      return;
    }

    box.replaceChildren();
    if (!data || !data.length) {
      box.textContent = 'Todavía no hay inscripciones recibidas.';
      return;
    }

    for (const reg of data) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const info = document.createElement('div');
      info.className = 'admin-row-info';

      const statusVal = (reg.status || 'pendiente').toLowerCase();
      const pill = document.createElement('span');
      pill.className = `pill-reg pill-${statusVal}`;
      pill.textContent = statusVal;

      const st = document.createElement('strong');
      st.textContent = `${reg.player} · Nick FF: ${reg.ff_nick || 'No indicado'} (ID: ${reg.player_id})`;

      const dateStr = reg.created_at
        ? new Date(reg.created_at).toLocaleString('es-SV')
        : '';

      const sm = document.createElement('small');
      sm.textContent = `Torneo: ${reg.tournament} · Región: ${reg.region || '—'} · Rol: ${reg.role || '—'} · Contacto: ${reg.contact || '—'} · Fecha: ${dateStr}`;

      info.append(pill, st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const acceptBtn = document.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'btn-mini ok';
      acceptBtn.textContent = 'Aceptar';
      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        const { error: upErr } = await db
          .from('registrations')
          .update({ status: 'aceptada' })
          .eq('id', reg.id);
        if (upErr) alert(upErr.message);
        await loadRegistrations();
      };

      const rejectBtn = document.createElement('button');
      rejectBtn.type = 'button';
      rejectBtn.className = 'btn-mini warn';
      rejectBtn.textContent = 'Rechazar';
      rejectBtn.onclick = async () => {
        rejectBtn.disabled = true;
        const { error: upErr } = await db
          .from('registrations')
          .update({ status: 'rechazada' })
          .eq('id', reg.id);
        if (upErr) alert(upErr.message);
        await loadRegistrations();
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar la inscripción de ${reg.player}?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('registrations').delete().eq('id', reg.id);
        if (delErr) alert(delErr.message);
        await loadRegistrations();
      };

      btns.append(acceptBtn, rejectBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  // =========================================================
  // 6. EVENTOS DEL CLAN
  // =========================================================
  let eventsCache = [];

  function resetEventForm() {
    $('#eventForm')?.reset();
    $('#eventEditId').value = '';
    $('#eventStatus').value = 'Próximo';
    $('#eventSaveBtn').textContent = 'Guardar evento';
    $('#eventCancelEdit')?.classList.add('hidden');
  }

  $('#eventCancelEdit')?.addEventListener('click', resetEventForm);

  async function loadEvents() {
    const box = $('#eventsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando eventos…';

    const { data, error } = await db
      .from('clan_events')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando eventos: ' + error.message;
      return;
    }
    eventsCache = data || [];
    box.replaceChildren();
    if (!eventsCache.length) {
      box.textContent = 'No hay eventos registrados todavía.';
      return;
    }

    for (const ev of eventsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      if (ev.image_url) {
        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = ev.image_url;
        img.alt = ev.title;
        row.append(img);
      }

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = `${ev.title} [${ev.status}]`;
      const sm = document.createElement('small');
      sm.textContent = `${ev.event_date || 'Sin fecha'} · ${ev.description || ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#eventEditId').value = ev.id;
        $('#eventTitle').value = ev.title || '';
        $('#eventDate').value = ev.event_date || '';
        $('#eventStatus').value = ev.status || 'Próximo';
        $('#eventDesc').value = ev.description || '';
        $('#eventResults').value = ev.results || '';
        $('#eventSaveBtn').textContent = 'Actualizar evento';
        $('#eventCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar el evento "${ev.title}"?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('clan_events').delete().eq('id', ev.id);
        if (delErr) alert(delErr.message);
        await removeStoragePaths(MEDIA_BUCKET, [ev.storage_path]);
        if ($('#eventEditId').value === ev.id) resetEventForm();
        await loadEvents();
      };

      btns.append(editBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  $('#eventForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#eventEditId').value.trim();
    const title = $('#eventTitle').value.trim();
    const eventDate = $('#eventDate').value.trim();
    const status = $('#eventStatus').value;
    const description = $('#eventDesc').value.trim();
    const results = $('#eventResults').value.trim();
    const file = $('#eventImage')?.files?.[0];
    const btn = $('#eventSaveBtn');

    if (!title) return;
    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#eventMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'events', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }

      if (editId) {
        const prev = eventsCache.find(x => x.id === editId);
        const payload = { title, event_date: eventDate, status, description, results };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('clan_events').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#eventMsg', '¡Evento actualizado!');
      } else {
        const { error } = await db.from('clan_events').insert({
          title,
          event_date: eventDate,
          status,
          description,
          results,
          image_url: uploaded?.publicUrl || null,
          storage_path: uploaded?.path || null
        });
        if (error) throw new Error(error.message);
        msg('#eventMsg', '¡Evento publicado!');
      }

      resetEventForm();
      await loadEvents();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#eventMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 7. TRANSMISIONES (ENLACE O VIDEO EN STORAGE + MINIATURA)
  // =========================================================
  let streamsCache = [];

  function resetStreamForm() {
    $('#streamForm')?.reset();
    $('#streamEditId').value = '';
    $('#streamSaveBtn').textContent = 'Guardar transmisión';
    $('#streamCancelEdit')?.classList.add('hidden');
  }

  $('#streamCancelEdit')?.addEventListener('click', resetStreamForm);

  async function loadStreams() {
    const box = $('#streamsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando transmisiones…';

    const { data, error } = await db
      .from('streams')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando transmisiones: ' + error.message;
      return;
    }
    streamsCache = data || [];
    box.replaceChildren();
    if (!streamsCache.length) {
      box.textContent = 'No hay transmisiones publicadas todavía.';
      return;
    }

    for (const s of streamsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      if (s.thumbnail_url) {
        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = s.thumbnail_url;
        img.alt = s.title;
        row.append(img);
      }

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = s.title;
      const sm = document.createElement('small');
      sm.textContent = `${s.stream_date || 'Sin fecha'} · ${s.stream_url || ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#streamEditId').value = s.id;
        $('#streamTitle').value = s.title || '';
        $('#streamDate').value = s.stream_date || '';
        $('#streamUrl').value = s.stream_url || '';
        $('#streamDesc').value = s.description || '';
        $('#streamSaveBtn').textContent = 'Actualizar transmisión';
        $('#streamCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar la transmisión "${s.title}"?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('streams').delete().eq('id', s.id);
        if (delErr) alert(delErr.message);
        const paths = (s.storage_path || '').split('|').filter(Boolean);
        await removeStoragePaths(MEDIA_BUCKET, paths);
        if ($('#streamEditId').value === s.id) resetStreamForm();
        await loadStreams();
      };

      btns.append(editBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  $('#streamForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#streamEditId').value.trim();
    const title = $('#streamTitle').value.trim();
    const streamDate = $('#streamDate').value.trim();
    let streamUrl = $('#streamUrl').value.trim();
    const description = $('#streamDesc').value.trim();
    const videoFile = $('#streamVideoFile')?.files?.[0];
    const thumbFile = $('#streamThumbFile')?.files?.[0];
    const btn = $('#streamSaveBtn');

    if (!title) return;
    if (!editId && !streamUrl && !videoFile) {
      msg('#streamMsg', 'Indica un enlace de transmisión o sube un archivo de video.');
      return;
    }

    btn.disabled = true;
    let uploadedVideo = null;
    let uploadedThumb = null;

    try {
      if (videoFile) {
        msg('#streamMsg', 'Subiendo video a Storage…');
        uploadedVideo = await uploadFile(
          MEDIA_BUCKET,
          'streams/videos',
          videoFile,
          ['video/mp4', 'video/webm'],
          45
        );
        streamUrl = uploadedVideo.publicUrl;
      }
      if (thumbFile) {
        msg('#streamMsg', 'Subiendo miniatura…');
        uploadedThumb = await uploadFile(
          MEDIA_BUCKET,
          'streams/thumbs',
          thumbFile,
          ['image/jpeg', 'image/png', 'image/webp'],
          8
        );
      }

      if (editId) {
        const prev = streamsCache.find(x => x.id === editId);
        const prevParts = (prev?.storage_path || '').split('|');
        const newVideoPath = uploadedVideo ? uploadedVideo.path : (prevParts[0] || '');
        const newThumbPath = uploadedThumb ? uploadedThumb.path : (prevParts[1] || '');

        const payload = {
          title,
          stream_date: streamDate,
          description,
          storage_path: [newVideoPath, newThumbPath].filter(Boolean).join('|')
        };
        if (streamUrl) payload.stream_url = streamUrl;
        if (uploadedThumb) payload.thumbnail_url = uploadedThumb.publicUrl;

        const { error } = await db.from('streams').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);

        if (uploadedVideo && prevParts[0]) await removeStoragePaths(MEDIA_BUCKET, [prevParts[0]]);
        if (uploadedThumb && prevParts[1]) await removeStoragePaths(MEDIA_BUCKET, [prevParts[1]]);
        msg('#streamMsg', '¡Transmisión actualizada!');
      } else {
        const { error } = await db.from('streams').insert({
          title,
          stream_date: streamDate,
          stream_url: streamUrl,
          description,
          thumbnail_url: uploadedThumb?.publicUrl || null,
          storage_path: [uploadedVideo?.path || '', uploadedThumb?.path || ''].filter(Boolean).join('|')
        });
        if (error) throw new Error(error.message);
        msg('#streamMsg', '¡Transmisión publicada!');
      }

      resetStreamForm();
      await loadStreams();
    } catch (err) {
      await removeStoragePaths(MEDIA_BUCKET, [uploadedVideo?.path, uploadedThumb?.path]);
      msg('#streamMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 8. LOGROS
  // =========================================================
  let achievementsCache = [];

  function resetAchievementForm() {
    $('#achievementForm')?.reset();
    $('#achievementEditId').value = '';
    $('#achievementSaveBtn').textContent = 'Guardar logro';
    $('#achievementCancelEdit')?.classList.add('hidden');
  }

  $('#achievementCancelEdit')?.addEventListener('click', resetAchievementForm);

  async function loadAchievements() {
    const box = $('#achievementsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando logros…';

    const { data, error } = await db
      .from('achievements')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando logros: ' + error.message;
      return;
    }
    achievementsCache = data || [];
    box.replaceChildren();
    if (!achievementsCache.length) {
      box.textContent = 'No hay logros publicados todavía.';
      return;
    }

    for (const a of achievementsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      if (a.image_url) {
        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = a.image_url;
        img.alt = a.title;
        row.append(img);
      }

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = a.title;
      const sm = document.createElement('small');
      sm.textContent = `${a.achievement_date || ''} · ${a.description || ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#achievementEditId').value = a.id;
        $('#achievementTitle').value = a.title || '';
        $('#achievementDate').value = a.achievement_date || '';
        $('#achievementDesc').value = a.description || '';
        $('#achievementSaveBtn').textContent = 'Actualizar logro';
        $('#achievementCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar el logro "${a.title}"?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('achievements').delete().eq('id', a.id);
        if (delErr) alert(delErr.message);
        await removeStoragePaths(MEDIA_BUCKET, [a.storage_path]);
        if ($('#achievementEditId').value === a.id) resetAchievementForm();
        await loadAchievements();
      };

      btns.append(editBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  $('#achievementForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#achievementEditId').value.trim();
    const title = $('#achievementTitle').value.trim();
    const achievementDate = $('#achievementDate').value.trim();
    const description = $('#achievementDesc').value.trim();
    const file = $('#achievementImage')?.files?.[0];
    const btn = $('#achievementSaveBtn');

    if (!title) return;
    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#achievementMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'achievements', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }

      if (editId) {
        const prev = achievementsCache.find(x => x.id === editId);
        const payload = { title, achievement_date: achievementDate, description };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('achievements').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#achievementMsg', '¡Logro actualizado!');
      } else {
        const { error } = await db.from('achievements').insert({
          title,
          achievement_date: achievementDate,
          description,
          image_url: uploaded?.publicUrl || null,
          storage_path: uploaded?.path || null
        });
        if (error) throw new Error(error.message);
        msg('#achievementMsg', '¡Logro publicado!');
      }

      resetAchievementForm();
      await loadAchievements();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#achievementMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // =========================================================
  // 9. NOTICIAS
  // =========================================================
  let newsCache = [];

  function resetNewsForm() {
    $('#newsForm')?.reset();
    $('#newsEditId').value = '';
    $('#newsSaveBtn').textContent = 'Publicar noticia';
    $('#newsCancelEdit')?.classList.add('hidden');
  }

  $('#newsCancelEdit')?.addEventListener('click', resetNewsForm);

  async function loadNews() {
    const box = $('#newsAdminList');
    if (!box || !db) return;
    box.textContent = 'Cargando noticias…';

    const { data, error } = await db
      .from('clan_news')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      box.textContent = 'Error cargando noticias: ' + error.message;
      return;
    }
    newsCache = data || [];
    box.replaceChildren();
    if (!newsCache.length) {
      box.textContent = 'No hay noticias publicadas todavía.';
      return;
    }

    for (const n of newsCache) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      if (n.image_url) {
        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = n.image_url;
        img.alt = n.title;
        row.append(img);
      }

      const info = document.createElement('div');
      info.className = 'admin-row-info';
      const st = document.createElement('strong');
      st.textContent = n.title;
      const sm = document.createElement('small');
      sm.textContent = `${n.published_date || ''} · ${n.body || ''}`;
      info.append(st, sm);

      const btns = document.createElement('div');
      btns.className = 'admin-row-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini';
      editBtn.textContent = 'Editar';
      editBtn.onclick = () => {
        $('#newsEditId').value = n.id;
        $('#newsTitle').value = n.title || '';
        $('#newsDate').value = n.published_date || '';
        $('#newsBody').value = n.body || '';
        $('#newsSaveBtn').textContent = 'Actualizar noticia';
        $('#newsCancelEdit')?.classList.remove('hidden');
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Eliminar';
      delBtn.onclick = async () => {
        if (!confirm(`¿Eliminar la noticia "${n.title}"?`)) return;
        delBtn.disabled = true;
        const { error: delErr } = await db.from('clan_news').delete().eq('id', n.id);
        if (delErr) alert(delErr.message);
        await removeStoragePaths(MEDIA_BUCKET, [n.storage_path]);
        if ($('#newsEditId').value === n.id) resetNewsForm();
        await loadNews();
      };

      btns.append(editBtn, delBtn);
      row.append(info, btns);
      box.append(row);
    }
  }

  $('#newsForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!db) return;

    const editId = $('#newsEditId').value.trim();
    const title = $('#newsTitle').value.trim();
    const publishedDate = $('#newsDate').value.trim();
    const body = $('#newsBody').value.trim();
    const file = $('#newsImage')?.files?.[0];
    const btn = $('#newsSaveBtn');

    if (!title || !body) return;
    btn.disabled = true;
    let uploaded = null;

    try {
      if (file) {
        msg('#newsMsg', 'Subiendo imagen…');
        uploaded = await uploadFile(MEDIA_BUCKET, 'news', file, ['image/jpeg', 'image/png', 'image/webp'], 8);
      }

      if (editId) {
        const prev = newsCache.find(x => x.id === editId);
        const payload = { title, published_date: publishedDate, body };
        if (uploaded) {
          payload.image_url = uploaded.publicUrl;
          payload.storage_path = uploaded.path;
        }
        const { error } = await db.from('clan_news').update(payload).eq('id', editId);
        if (error) throw new Error(error.message);
        if (uploaded && prev?.storage_path) await removeStoragePaths(MEDIA_BUCKET, [prev.storage_path]);
        msg('#newsMsg', '¡Noticia actualizada!');
      } else {
        const { error } = await db.from('clan_news').insert({
          title,
          published_date: publishedDate,
          body,
          image_url: uploaded?.publicUrl || null,
          storage_path: uploaded?.path || null
        });
        if (error) throw new Error(error.message);
        msg('#newsMsg', '¡Noticia publicada!');
      }

      resetNewsForm();
      await loadNews();
    } catch (err) {
      if (uploaded?.path) await removeStoragePaths(MEDIA_BUCKET, [uploaded.path]);
      msg('#newsMsg', 'Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // RECUPERAR SESIÓN ACTIVA AL ABRIR ADMIN
  if (db) {
    db.auth.getSession().then(({ data, error }) => {
      if (!error && data?.session) {
        showDashboard();
      }
    });
  }
})();
