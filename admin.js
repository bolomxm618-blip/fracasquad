
(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);

  const cfg = window.FRACA_CONFIG || {};

  const ready =
    typeof cfg.supabaseUrl === 'string' &&
    cfg.supabaseUrl.startsWith('https://') &&
    typeof cfg.supabaseAnonKey === 'string' &&
    cfg.supabaseAnonKey.length > 0 &&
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

  // ELEMENTOS DEL PANEL
  const loginBtn = $('#loginBtn');
  const logoutBtn = $('#logoutBtn');
  const postForm = $('#postForm');
  const publishBtn = $('#publishBtn');

  // INICIO DE SESIÓN
  if (loginBtn) {
    loginBtn.addEventListener('click', async () => {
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
        loginBtn.disabled = false;
      }
    });
  }

  // COMPROBAR ADMINISTRADOR
  async function showDashboard() {
    if (!db) return;

    try {
      const { data, error: userError } = await db.auth.getUser();
      const user = data?.user;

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

      if (adminError) {
        console.error('ERROR ADMIN:', adminError);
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

      console.log('FRACA$QUAD: administrador verificado.');

      $('#loginBox')?.classList.add('hidden');
      $('#dashboard')?.classList.remove('hidden');

      await loadPosts();

    } catch (error) {
      console.error('ERROR PANEL:', error);
      msg('#loginMsg', 'Error al abrir el panel: ' + error.message);
    }
  }

  // CARGAR PUBLICACIONES
  async function loadPosts() {
    const box = $('#moderationList');

    if (!box || !db) return;

    box.textContent = 'Cargando publicaciones…';

    try {
      const { data, error } = await db
        .from('gallery_posts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('ERROR PUBLICACIONES:', error);
        box.textContent =
          'No se pudieron cargar las publicaciones: ' + error.message;
        return;
      }

      box.replaceChildren();

      if (!data || data.length === 0) {
        box.textContent = 'Todavía no hay fotografías publicadas.';
        return;
      }

      for (const post of data) {
        const row = document.createElement('div');
        row.className = 'admin-row';

        const img = document.createElement('img');
        img.className = 'admin-preview';
        img.src = post.image_url;
        img.alt = post.title || 'Fotografía publicada';

        const label = document.createElement('span');
        label.textContent = post.title || 'Sin título';

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'button';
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

            // Eliminar también el archivo de Storage
            if (post.storage_path) {
              const { error: storageError } = await db.storage
                .from('gallery')
                .remove([post.storage_path]);

              if (storageError) {
                console.error('ERROR STORAGE:', storageError);
              }
            }

            await loadPosts();

          } catch (error) {
            console.error('ERROR ELIMINAR:', error);
            alert('Error inesperado: ' + error.message);
            del.disabled = false;
          }
        });

        row.append(img, label, del);
        box.append(row);
      }

    } catch (error) {
      console.error('ERROR CARGAR PUBLICACIONES:', error);
      box.textContent = 'Error inesperado al cargar publicaciones.';
    }
  }

  // PUBLICAR FOTOGRAFÍAS
  if (postForm) {
    postForm.addEventListener('submit', async event => {
      event.preventDefault();

      // Guardar referencia directa al formulario
      const form = postForm;

      const file = $('#postImage')?.files?.[0];
      const title = $('#postTitle')?.value.trim();
      const description = $('#postDescription')?.value.trim() || '';

      if (!db) {
        msg('#postMsg', 'Configura Supabase primero.');
        return;
      }

      if (!title) {
        msg('#postMsg', 'Escribe un título.');
        return;
      }

      if (!file) {
        msg('#postMsg', 'Selecciona una fotografía.');
        return;
      }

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

      if (publishBtn) publishBtn.disabled = true;

      let path = null;
      let uploaded = false;

      try {
        msg('#postMsg', 'Subiendo fotografía…');

        const ext = file.name.split('.').pop().toLowerCase();
        path = `${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await db.storage
          .from('gallery')
          .upload(path, file, {
            contentType: file.type,
            upsert: false
          });

        if (uploadError) {
          throw new Error('Error al subir imagen: ' + uploadError.message);
        }

        uploaded = true;

        const { data: publicData } = db.storage
          .from('gallery')
          .getPublicUrl(path);

        const publicUrl = publicData?.publicUrl;

        if (!publicUrl) {
          throw new Error('No se pudo obtener la URL pública.');
        }

        msg('#postMsg', 'Guardando publicación…');

        const { error: insertError } = await db
          .from('gallery_posts')
          .insert({
            title,
            description,
            image_url: publicUrl,
            storage_path: path
          });

        if (insertError) {
          throw new Error(
            'No se pudo guardar la publicación: ' + insertError.message
          );
        }

        // Reiniciar formulario sin depender del evento
        form.reset();

        msg(
          '#postMsg',
          '¡Fotografía publicada! Ya está disponible en la página pública.'
        );

        await loadPosts();

      } catch (error) {
        console.error('ERROR PUBLICAR:', error);

        // Limpiar imagen si subió pero falló el registro
        if (uploaded && path) {
          const { error: cleanupError } = await db.storage
            .from('gallery')
            .remove([path]);

          if (cleanupError) {
            console.error('ERROR LIMPIANDO STORAGE:', cleanupError);
          }
        }

        msg('#postMsg', 'Error inesperado: ' + error.message);

      } finally {
        if (publishBtn) publishBtn.disabled = false;
      }
    });
  }

  // CERRAR SESIÓN
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      if (!db) return;

      logoutBtn.disabled = true;

      try {
        const { error } = await db.auth.signOut();

        if (error) throw error;

        $('#dashboard')?.classList.add('hidden');
        $('#loginBox')?.classList.remove('hidden');

        const password = $('#password');
        if (password) password.value = '';

        msg('#loginMsg', 'Sesión cerrada correctamente.');

      } catch (error) {
        console.error('ERROR CERRAR SESIÓN:', error);
        alert('No se pudo cerrar sesión: ' + error.message);

      } finally {
        logoutBtn.disabled = false;
      }
    });
  }

  // RECUPERAR SESIÓN EXISTENTE
  if (db) {
    db.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('ERROR SESIÓN:', error);
        return;
      }

      if (data?.session) {
        showDashboard();
      }
    });
  }

})();
