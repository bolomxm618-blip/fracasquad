
(()=>{
  const $ = s => document.querySelector(s);
  const cfg = window.FRACA_CONFIG || {};

  const ready =
    cfg.supabaseUrl?.startsWith('https://') &&
    cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.startsWith('PEGA_');

  const db = ready && window.supabase
    ? window.supabase.createClient(
        cfg.supabaseUrl,
        cfg.supabaseAnonKey
      )
    : null;

  const msg = (id, text) => {
    const el = $(id);
    if (el) el.textContent = text;
  };

  // INICIO DE SESIÓN
  $('#loginBtn').addEventListener('click', async () => {
    if (!db) {
      msg('#loginMsg', 'Primero configura Supabase en config.js.');
      return;
    }

    const email = $('#email').value.trim();
    const password = $('#password').value;

    if (!email || !password) {
      msg('#loginMsg', 'Escribe tu correo y contraseña.');
      return;
    }

    const btn = $('#loginBtn');
    btn.disabled = true;
    msg('#loginMsg', 'Iniciando sesión...');

    try {
      const { error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        console.error('ERROR SUPABASE:', error);
        msg('#loginMsg', 'Error de Supabase: ' + error.message);
        return;
      }

      await showDashboard();

    } catch (error) {
      console.error('ERROR LOGIN:', error);
      msg('#loginMsg', 'Error inesperado: ' + error.message);

    } finally {
      btn.disabled = false;
    }
  });

  // COMPROBAR ADMINISTRADOR
  async function showDashboard() {
    try {
      const { data: { user }, error: userError } =
        await db.auth.getUser();

      if (userError || !user) {
        console.error('ERROR USUARIO:', userError);
        msg('#loginMsg', 'No se pudo verificar tu sesión.');
        return;
      }

      console.log('USUARIO:', user.id);

      const { data: admin, error: adminError } = await db
        .from('fracasquad_admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();

      console.log('RESULTADO ADMIN:', admin);
      console.log('ERROR ADMIN:', adminError);

      if (adminError) {
        console.error('ERROR COMPROBANDO ADMIN:', adminError);

        msg(
          '#loginMsg',
          'Error comprobando administrador: ' + adminError.message
        );

        return;
      }

      if (!admin) {
        await db.auth.signOut();

        msg(
          '#loginMsg',
          'No se encontró tu registro de administrador.'
        );

        return;
      }

      console.log('FRACA$QUAD: administrador verificado correctamente.');

      $('#loginBox').classList.add('hidden');
      $('#dashboard').classList.remove('hidden');

      await loadPosts();

    } catch (error) {
      console.error('ERROR PANEL:', error);
      msg('#loginMsg', 'Error al abrir el panel: ' + error.message);
    }
  }

  // CARGAR PUBLICACIONES
  async function loadPosts() {
    const box = $('#moderationList');

    box.innerHTML =
      '<p class="notice">Cargando publicaciones…</p>';

    const { data, error } = await db
      .from('gallery_posts')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('ERROR PUBLICACIONES:', error);

      box.textContent =
        'No se pudieron cargar las publicaciones. Revisa los permisos SQL.';

      return;
    }

    box.replaceChildren();

    if (!data || !data.length) {
      box.innerHTML =
        '<p class="notice">Todavía no hay fotografías publicadas.</p>';

      return;
    }

    for (const post of data) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const img = document.createElement('img');
      img.className = 'admin-preview';
      img.src = post.image_url;
      img.alt = '';

      const label = document.createElement('span');
      label.textContent = post.title;

      const del = document.createElement('button');
      del.textContent = 'Eliminar';

      del.addEventListener('click', async () => {
        if (!confirm('¿Eliminar esta publicación?')) return;

        del.disabled = true;

        try {
          const { error } = await db
            .from('gallery_posts')
            .delete()
            .eq('id', post.id);

          if (error) {
            console.error('ERROR ELIMINAR:', error);
            alert('No se pudo eliminar: ' + error.message);
            del.disabled = false;
            return;
          }

          await loadPosts();

        } catch (error) {
          console.error(error);
          alert('Error inesperado al eliminar.');
          del.disabled = false;
        }
      });

      row.append(img, label, del);
      box.append(row);
    }
  }

  // PUBLICAR FOTOGRAFÍAS
  $('#postForm').addEventListener('submit', async e => {
    e.preventDefault();

    const file = $('#postImage').files[0];

    if (!db) {
      msg('#postMsg', 'Configura Supabase primero.');
      return;
    }

    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      msg('#postMsg', 'La imagen supera 8 MB.');
      return;
    }

    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowed.includes(file.type)) {
      msg('#postMsg', 'Formato no permitido. Usa JPG, PNG o WEBP.');
      return;
    }

    const btn = $('#publishBtn');
    btn.disabled = true;

    try {
      msg('#postMsg', 'Subiendo fotografía…');

      const ext = file.name.split('.').pop().toLowerCase();
      const path = `${crypto.randomUUID()}.${ext}`;

      const upload = await db.storage
        .from('gallery')
        .upload(path, file, {
          contentType: file.type,
          upsert: false
        });

      if (upload.error) {
        console.error('ERROR SUBIDA:', upload.error);

        msg(
          '#postMsg',
          'No se pudo subir: ' + upload.error.message
        );

        return;
      }

      const { data: { publicUrl } } = db.storage
        .from('gallery')
        .getPublicUrl(path);

      const { error } = await db
        .from('gallery_posts')
        .insert({
          title: $('#postTitle').value.trim(),
          description: $('#postDescription').value.trim(),
          image_url: publicUrl,
          storage_path: path
        });

      if (error) {
        console.error('ERROR PUBLICACIÓN:', error);

        await db.storage
          .from('gallery')
          .remove([path]);

        msg(
          '#postMsg',
          'La imagen subió, pero no se pudo publicar: ' + error.message
        );

        return;
      }

      e.currentTarget.reset();

      msg(
        '#postMsg',
        '¡Fotografía publicada! Ya está disponible en la página pública.'
      );

      await loadPosts();

    } catch (error) {
      console.error('ERROR PUBLICAR:', error);
      msg('#postMsg', 'Error inesperado: ' + error.message);

    } finally {
      btn.disabled = false;
    }
  });

  // CERRAR SESIÓN
  $('#logoutBtn').addEventListener('click', async () => {
    try {
      await db.auth.signOut();

      $('#dashboard').classList.add('hidden');
      $('#loginBox').classList.remove('hidden');
      $('#password').value = '';

    } catch (error) {
      console.error('ERROR CERRAR SESIÓN:', error);
    }
  });

  // RECUPERAR SESIÓN EXISTENTE
  if (db) {
    db.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('ERROR SESIÓN:', error);
        return;
      }

      if (data.session) {
        showDashboard();
      }
    });
  }

})();
