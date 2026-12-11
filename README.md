# FRACA$QUAD — Web oficial

Proyecto estático para abrir y editar con Visual Studio Code. La página pública está en `index.html`; el panel privado e independiente está en `admin.html`.

## Qué incluye esta versión
- Portada FRACA$QUAD y diseño adaptable a escritorio, tablet y móvil.
- Navegación y enlaces sociales configurados: TikTok, Discord y WhatsApp de reclutamiento.
- Estadísticas con iconos actualizados (trofeo, objetivo, integrantes y calendario), sin cifras inventadas.
- Secciones de integrantes, torneos, inscripciones y noticias preparadas para contenido real.
- Galería conectada a Supabase: el administrador sube fotos desde `admin.html`; visitantes pueden dar like y comentar; cambios de galería se actualizan mediante Supabase Realtime.
- Panel administrativo separado y protegido por Supabase Auth y una lista de administradores autorizados.

## 1. Colocar tus tres iconos descargados
Copia tus archivos PNG a esta carpeta y usa exactamente estos nombres:

```
assets/icons/tiktok.svg
assets/icons/discord.svg
assets/icons/whatsapp.svg
```

Si tus archivos tienen otro formato, conviértelos a PNG o cambia la extensión en las rutas de `index.html`. Los archivos de iconos no venían adjuntos con el proyecto, por eso se deja preparada la ubicación.

## 2. Configurar Supabase (necesario para publicar y compartir contenido)
1. Crea un proyecto en Supabase.
2. Abre **SQL Editor** y ejecuta todo el archivo `supabase/schema.sql`.
3. En **Project Settings > API** copia la Project URL y la clave pública `anon` / `publishable`.
4. Pega esos dos valores en `config.js` en `supabaseUrl` y `supabaseAnonKey`.
   - Nunca pegues la clave `service_role` en archivos del navegador.
5. En **Authentication > Users**, crea el usuario administrador con correo y contraseña.
6. Copia el UUID de ese usuario y ejecuta en SQL Editor (sustituye el texto por el UUID real):

```sql
insert into public.fracasquad_admins(user_id)
values ('PEGA-AQUI-EL-UUID-DEL-USUARIO');
```

7. En **Database > Publications**, comprueba que `gallery_posts`, `gallery_likes` y `gallery_comments` estén incluidas en `supabase_realtime`. Si no están, agrégalas desde la interfaz de Supabase.
8. Sirve la carpeta con Live Server de VS Code o un servidor web local. No abras el sitio con `file://` para probar Supabase.

## 3. Usar el panel privado
- Abre `admin.html` o visita `/admin.html` en tu sitio publicado.
- Inicia sesión con el usuario que creaste en Supabase.
- Solo las cuentas cuyo UUID esté en `fracasquad_admins` podrán entrar.
- Selecciona una foto JPG, PNG o WEBP (máximo 8 MB), añade título/descripción y pulsa **Subir y publicar**.
- La publicación aparece en la galería pública. Los visitantes pueden pulsar **Me gusta** y enviar comentarios.

## 4. Sobre likes y comentarios
- Los likes se identifican con un ID aleatorio guardado en el navegador para evitar likes repetidos normales desde el mismo navegador.
- Los comentarios se publican como “Visitante”; no se solicita una cuenta.
- La base de datos sincroniza las publicaciones, los likes y los comentarios entre dispositivos. Realtime refresca la galería cuando hay cambios.
- Como no se exige cuenta a los visitantes, esto no es una verificación fuerte de identidad: alguien con conocimientos técnicos podría manipular un identificador anónimo. Para una comunidad con protección contra spam más estricta, se recomienda añadir CAPTCHA y/o inicio de sesión de visitantes antes de abrir el sitio al público.

## 5. Redes configuradas
- TikTok: https://www.tiktok.com/@bolo7_x7?_r=1&_t=ZS-9C7mvjU2dT0
- Discord: https://discord.gg/bj6A8z8ug
- WhatsApp reclutamiento: https://chat.whatsapp.com/I4RZiho1YbBLwPFRprADKm?s=cl&p=i&iam=2

## Importante
La galería, autenticación, likes, comentarios y subida de fotos requieren completar la configuración de Supabase. No se deben publicar credenciales secretas en `config.js`. El contenido del clan debe ser agregado por el administrador; el proyecto no inventa victorias, integrantes ni eventos.
