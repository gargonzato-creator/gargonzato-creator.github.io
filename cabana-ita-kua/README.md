# Cabaña Ita Kua

Este es el sitio de Cabaña Ita Kua, en Itacurubí de la Cordillera. Es una página estática: HTML, CSS y un poco de JavaScript. No hay que instalar nada ni compilar nada.

Podés publicarlo entero desde el navegador del iPhone o del iPad. No hace falta una computadora.

## Archivos

- `index.html` — la página
- `styles.css` — los estilos
- `favicon.svg` — el ícono de la pestaña
- `.nojekyll` — le dice a GitHub que publique los archivos tal cual
- `img/` — las fotos y una nota con los nombres

`index.html` tiene que quedar en la raíz del repositorio, al lado de `styles.css`. Si queda dentro de otra carpeta, GitHub Pages no encuentra la portada.

## Publicar en GitHub Pages

Hacé estos pasos en Safari. Si usás otro navegador, buscá la opción equivalente a sitio de escritorio.

### 1. Cuenta

1. Abrí Safari y entrá a [https://github.com](https://github.com).
2. Si no tenés cuenta, tocá **Sign up** (en español: **Registrarse**) y completala.
3. Confirmá el correo si GitHub te lo pide.
4. Iniciá sesión.

### 2. Repositorio

1. Ya adentro, tocá el signo **+** y elegí **New repository** (en español: **Nuevo repositorio**).
2. En **Repository name** escribí, por ejemplo, `cabana-ita-kua`.
3. Elegí **Public**. Si el repositorio queda en Private, el plan gratis de GitHub Pages no publica el sitio.
4. No marques **Add a README**, ni un `.gitignore`, ni una licencia. El repositorio tiene que nacer vacío, así `index.html` queda en la raíz.
5. Tocá **Create repository**.

### 3. Sitio de escritorio

En el iPhone, GitHub a veces esconde botones. En la barra de Safari tocá **AA** y elegí **Sitio de escritorio**. Dejá esa vista mientras subís los archivos y activás Pages.

### 4. Subir los archivos de la raíz

Si tenés el sitio en un zip, tocalo en la app **Archivos** para descomprimirlo. Después subí los archivos de adentro, no el zip.

1. En el repositorio vacío, tocá **Add file** y después **Upload files** (en español: **Añadir archivo** → **Cargar archivos**).
2. Tocá **choose your files** y elegí, desde Archivos:
   - `index.html`
   - `styles.css`
   - `favicon.svg`
   - `README.md`
3. Bajá y tocá **Commit changes** (en español: **Confirmar cambios**).

### 5. El archivo .nojekyll

El iPhone a veces no muestra los archivos cuyo nombre empieza con punto.

1. Tocá **Add file** → **Create new file** (en español: **Crear archivo nuevo**).
2. En el nombre escribí exactamente `.nojekyll`.
3. Dejá el contenido vacío.
4. Confirmá el cambio.

Ese archivo le dice a GitHub que no pase el sitio por Jekyll.

### 6. La carpeta img

El navegador del teléfono no sube una carpeta entera. Creala así:

1. **Add file** → **Create new file**.
2. En el nombre escribí `img/README.md`, con la barra. GitHub crea la carpeta `img`.
3. Podés pegar el texto de `img/README.md` o dejar una línea con los nombres de las fotos.
4. Confirmá el cambio.
5. Entrá a la carpeta `img`.
6. **Add file** → **Upload files** y subí los jpg de la carpeta `img`. La lista completa está en `img/README.md`, incluidas las fotos del restaurante.

### 7. Activar Pages

1. En el repositorio, tocá **Settings** (en español: **Configuración**).
2. En el menú de la izquierda, entrá a **Pages** (en español: **Páginas**). Si no lo ves, abrí el menú de esa columna.
3. En **Build and deployment**, dejá **Source** en **Deploy from a branch**.
4. En **Branch** elegí `main`.
5. En la carpeta elegí `/ (root)`.
6. Tocá **Save** (en español: **Guardar**).

### 8. Esperar y abrir el sitio

Esperá uno o dos minutos. La primera vez puede tardar un poco más. Recargá **Settings → Pages**: cuando está listo, GitHub muestra la dirección.

La dirección tiene esta forma:

`https://usuario.github.io/nombre-del-repo/`

Reemplazá `usuario` por tu usuario de GitHub y `nombre-del-repo` por el nombre del repositorio. Va todo en minúsculas. Si tu usuario es `ana` y el repositorio es `cabana-ita-kua`, el sitio queda en:

`https://ana.github.io/cabana-ita-kua/`

Abrí ese enlace. Si ves la portada de Cabaña Ita Kua, ya está publicado. Copiá el enlace y mandalo por donde quieras.

Si aparece un 404:

- Fijate que `index.html` esté en la raíz, no dentro de una carpeta.
- Fijate que Pages diga la rama `main` y la carpeta `/ (root)`.
- Esperá un minuto más y recargá.

## Cambiar las fotos después

Las fotos van en la carpeta `img`, en JPG, con el nombre exacto y en minúsculas. Un ancho de unos 1600 px alcanza. Mejor si la foto es horizontal.

La lista completa, con las fotos de las cabañas, la galería y el restaurante, está en `img/README.md`.

| Archivo | Dónde se ve |
| --- | --- |
| `hero.jpg` | Portada |
| `roca.jpg` | La roca |
| `laguna.jpg` | La laguna |
| `arroyo.jpg` | El arroyo |
| `canoa.jpg` | La canoa |
| `mirador.jpg` | El mirador |
| `cabana-rustica.jpg` | Cabaña Rústica |
| `cabana-campestre.jpg` | Cabaña Campestre |
| `cabana-nordica.jpg` | Cabaña Nórdica |
| `resto-pasarela.jpg` | Restaurante, pasarela |
| `extra-3.jpg` | Restaurante, fachada |
| `resto-1.jpg` | Restaurante, parrilla |
| `resto-2.jpg` | Menú: bife |
| `resto-3.jpg` | Menú: copas de vino |
| `resto-4.jpg` | Menú: pan tostado |

En el iPhone las fotos suelen salir en HEIC, no en JPG. Andá a **Ajustes → Cámara → Formatos** y elegí **Más compatible**, así las próximas salen en JPG. Si la foto ya está en HEIC, abrila en Fotos, tocá **Compartir**, después **Guardar en Archivos** y, si te deja elegir formato, elegí JPEG.

Para reemplazar una foto:

1. Entrá al repositorio y abrí la carpeta `img`.
2. **Add file → Upload files**.
3. Elegí la foto nueva. Tiene que llamarse igual que la que reemplaza, por ejemplo `roca.jpg`.
4. Confirmá el cambio.
5. Esperá un minuto y recargá el sitio. Si sigue la foto vieja, cerrá la pestaña y abrila de nuevo.

Si GitHub no reemplaza el archivo y crea otro nombre, borrá el viejo (el ícono de tacho) y subí de nuevo el jpg con el nombre exacto.

Si borrás un jpg y no subís otro, la página sigue en pie: se ve el dibujo y el color de ese recuadro.

## Si cambia un dato

El WhatsApp, el correo y el Facebook están escritos en `index.html`.

1. Abrí `index.html` en GitHub.
2. Tocá el lápiz (**Edit**).
3. Buscá el dato, cambialo y confirmá.

No hace falta tocar el CSS para cambiar una foto o un teléfono.

## Dominio propio (opcional)

Primero confirmá que el sitio ya abre en `usuario.github.io/nombre-del-repo/`. Después:

1. **Settings → Pages**.
2. En **Custom domain** escribí tu dominio y tocá **Save**. GitHub agrega un archivo `CNAME` en el repositorio.
3. Si GitHub te pide verificar el dominio, seguí los pasos de esa misma pantalla.
4. En el lugar donde compraste el dominio, cargá los DNS. Eso no se hace en GitHub.

Para un subdominio como `www.tudominio.com`, creá un **CNAME** que apunte a `usuario.github.io`. No le pongas el nombre del repositorio.

Para el dominio raíz, el que no lleva `www`, creá estos cuatro registros **A**:

- `185.199.108.153`
- `185.199.109.153`
- `185.199.110.153`
- `185.199.111.153`

Y estos cuatro **AAAA**:

- `2606:50c0:8000::153`
- `2606:50c0:8001::153`
- `2606:50c0:8002::153`
- `2606:50c0:8003::153`

No uses un registro comodín (`*.tudominio.com`).

El DNS puede tardar varias horas. Cuando GitHub lo reconozca, en Pages podés marcar **Enforce HTTPS**. A veces esa casilla tarda en habilitarse: volvé a mirarla más tarde.
