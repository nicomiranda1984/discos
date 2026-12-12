# Discos — Nico Miranda

Colección de vinilos y CDs sincronizada con Discogs, publicada con GitHub Pages en `discos.nicomiranda.com`.

- `index.html`, `style.css`, `app.js`: el sitio (vista de carátulas, grilla, filtros y ficha de cada disco).
- `scripts/sync.mjs`: baja la colección de Discogs a `data/collection.json` y las carátulas a `covers/`.
- `.github/workflows/actualizar.yml`: corre la sincronización todos los días y publica el sitio.

## Puesta en marcha

1. **Crear el repositorio.** En github.com → New repository → nombre `discos`, público, sin README. Crear.
2. **Subir los archivos.** En el repo vacío: "uploading an existing file" → arrastra `index.html`, `style.css`, `app.js`, `README.md` y las carpetas `scripts` y `data` → Commit changes. (El archivo `actualizar.yml` no se sube aquí: se usa en el paso 5.)
3. **Guardar el token de Discogs.** En Discogs: Configuración → Developers → Generate new token. En GitHub: Settings → Secrets and variables → Actions → New repository secret. Name: `DISCOGS_TOKEN`, Secret: el token. Add secret.
4. **Activar Pages.** Settings → Pages → Source: **GitHub Actions**.
5. **Crear la automatización.** En el repo: Add file → Create new file. Nombre: `.github/workflows/actualizar.yml` (escribe la ruta completa, con las barras). Abre el archivo `actualizar.yml` de esta carpeta con cualquier editor de texto, copia todo y pégalo → Commit changes. Esto lanza la primera sincronización (pestaña Actions; tarda unos minutos según el tamaño de la colección).
6. **Dominio.** Settings → Pages → Custom domain: `discos.nicomiranda.com` → Save. En el panel donde administras el dominio nicomiranda.com, crea un registro **CNAME** con nombre `discos` y valor `TU-USUARIO.github.io`. Cuando GitHub lo verifique, marca **Enforce HTTPS**.
7. **Link en Cargo.** Agrega "Discos" al menú de nicomiranda.com con un link a `https://discos.nicomiranda.com`.

## Uso diario

- Agrega discos en Discogs como siempre; el sitio se actualiza solo cada mañana.
- Para actualizar en el momento: pestaña Actions → "Actualizar y publicar" → Run workflow.
- Los CDs aparecen solos con su propio filtro en cuanto los cargues en Discogs.
