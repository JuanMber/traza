# Traza

Mapas 3D no oficiales de estaciones de esquí: pistas, remontes, sitios para comer, webcams, tiempo y estado en vivo sobre el relieve real. Una sola aplicación para todas las estaciones; hoy incluye **Les 3 Vallées**, **Baqueira Beret**, **Grandvalira**, **Pal Arinsal**, **Ordino Arcalís**, **Formigal-Panticosa**, **Cerler**, **Sierra Nevada**, **Valdesquí**, **Valdelinares** y **Javalambre**. Es una web estática: el mapa no necesita servidor ni base de datos. La función opcional «Amigos» usa Firebase (plan gratuito).

El nombre de la app se cambia en `APP_NAME` (`src/resorts/index.js`), `index.html` y `package.json`.

## Usarlo en local

Hace falta [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev
```

Se abre en `http://localhost:5185`. Sin parámetros muestra la pantalla de inicio; cada estación se abre con `?estacion=<id>` (`3-vallees`, `baqueira`, `grandvalira`, `pal-arinsal`, `ordino-arcalis`, `formigal-panticosa`, `cerler`, `sierra-nevada`, `valdesqui`, `valdelinares`, `javalambre`).

## Cómo está organizado

| Qué | Dónde |
| --- | --- |
| Código común (mapa, interfaz, GPS, tiempo, Amigos) | `src/` |
| Lo propio de cada estación | `src/resorts/<id>.js` |
| Lista de estaciones y nombre de la app | `src/resorts/index.js` |
| Datos de cada estación (relieve, ortofoto, `map.json`) | `public/data/<id>/` |
| Webcams de cada estación | `scripts/webcams/<id>.json` |
| Descarga de relieve y ortofoto por proveedor | `scripts/sources/ign-es/`, `scripts/sources/ign-fr/`, `scripts/sources/andorra/` |

### Añadir una estación

1. Crea `src/resorts/<id>.js` copiando una existente: zona del mapa, pueblos, sectores (`zoneOf`, `isInDomain`, `zoneOrder`), vista de inicio, puntos de tiempo y, si hay de dónde leerlo, su parte de pistas (`liveResorts`, con la `source` que lo lee: ver «Datos en vivo»).
2. Añádela a `RESORTS` en `src/resorts/index.js`.
3. Crea `scripts/webcams/<id>.json` (puede ser `[]`).
4. Lanza `npm run data -- <id>`.

Si el proveedor de relieve no es el IGN de España ni el de Francia, hace falta además una carpeta nueva en `scripts/sources/`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests |
| `npm run build` | Genera la web en `dist/`, lista para subir a cualquier alojamiento estático |
| `npm run data -- <id>` | Vuelve a descargar relieve, ortofoto y trazados de una estación y regenera sus datos |
| `npm run data:build -- <id>` | Regenera solo su `map.json` (por ejemplo, tras editar las webcams) |
| `npm run data:live` | Descarga los partes de pistas de las estaciones que los tienen |
| `npm run emulators` | Emuladores locales de Firebase para probar «Amigos» (abre la app con `?emulador`) |

Los datos ya están incluidos en `public/data/`, así que no hace falta descargarlos para usar los mapas.

## Autoría, opiniones y métricas

El sello de Astravon Studio sale al final de la pantalla de inicio y en «Acerca de», con enlace a su web (`STUDIO_URL`, en `src/app-config.js`). El dibujo es `public/astravon.svg` y su estilo `src/styles/astravon.css`: son los oficiales, no se retocan.

Dos cosas dependen de datos del dueño de la app y se rellenan en `src/app-config.js`. Mientras un valor sea `null`, lo que alimenta no aparece:

| Valor | Para qué | De dónde sale |
| --- | --- | --- |
| `FEEDBACK.web3formsKey` | Formulario «Tu opinión», que llega por correo | Clave gratuita de [web3forms.com](https://web3forms.com), creada con el correo que recibirá los mensajes |
| `ANALYTICS.goatcounterCode` | Contador de visitas sin cookies | Nombre del sitio creado en [goatcounter.com](https://www.goatcounter.com) |

La clave de Web3Forms es pública por diseño: solo sirve para enviar correo a esa dirección. El contador no se carga en local.

## Servicios

Aseos, socorro, centros médicos, farmacias, taquillas, alquiler, escuelas, consignas, información, cajeros y aparcamientos con nombre, tomados de OpenStreetMap. Se refrescan con `node scripts/fetch-osm.js <id> services` seguido de `npm run data:build -- <id>`, sin tocar pistas ni remontes. La cobertura depende de lo que haya cartografiado en cada zona.

## Cómo llegar

La ficha de cualquier pista, remonte o sitio tiene el botón «Cómo llegar»: la app propone el camino más rápido desde tu posición (o desde un pueblo, o desde el sitio que toques en el mapa). Ir a una pista es ir a su salida, para bajarla; ir a un remonte, a su estación inferior, con los remontes que hay que coger y las pistas que hay que bajar, y lo dibuja en morado sobre el mapa.

- Evita lo que el parte da por cerrado; donde no hay parte (Baqueira Beret), lo avisa y cuenta con todo abierto.
- «Pistas hasta» limita la dificultad. Por defecto llega hasta negras y deja fuera los itinerarios fuera de pista.
- Los tiempos son orientativos: velocidades medias por color de pista, la duración del remonte y cuatro minutos de espera por remonte. No hay datos de colas.
- Las pistas se enlazan por cercanía (extremos a menos de 80 m, o trazados a menos de 25 m), así que depende de cómo esté dibujado cada trazado en OpenStreetMap.

El cálculo está en `src/lib/route.js` (los ajustes, al principio del fichero) y el resumen en pasos en `src/lib/route-steps.js`.

## Publicación

Cada cambio en la rama `main` se publica solo en GitHub Pages mediante `.github/workflows/pages.yml`. El mismo flujo se ejecuta cada hora de día para refrescar los partes de pistas.

Las webs antiguas de cada estación pueden redirigir aquí con los ficheros de `docs/redirects/`.

## Amigos (grupo privado)

Cada persona entra con su cuenta de Google, crea un grupo o se une con un código (o con el enlace `?grupo=CÓDIGO`) y decide si comparte su posición. Mientras comparte y está dentro del mapa, su posición se envía al grupo. El grupo ve la última posición hasta medianoche o hasta que deje de compartir. Con la app cerrada o la pantalla bloqueada no se actualiza: es una web, no una app nativa. Si el GPS pierde la señal un rato (un telecabina, un restaurante), sigue intentándolo sin dejar de compartir; solo se pausa si apagas el GPS, le quitas el permiso o sales del mapa.

Una cuenta puede estar en **varios grupos** (por ejemplo, uno por viaje). Solo uno está «en uso» a la vez: es el que se ve en el mapa y el único que recibe la posición. Se cambia desde «Tus grupos» en el panel.

Cada persona elige su nombre y su avatar («Editar» en el panel). La foto se recorta y reduce en el propio móvil a 128 px y se guarda en la base de datos (unos 3–8 KB): el plan gratuito de Firebase no incluye almacenamiento de archivos.

**Sin conexión permanente.** El plan gratuito de Firebase admite 100 conexiones a la vez, así que la app no abre ninguna: pregunta de vez en cuando con peticiones sueltas, que no cuentan para ese límite (`src/net/rest.js`). Solo pregunta con la app a la vista (`src/ui/group-feed.js`): las posiciones cada 30 s, o cada 12 s con el panel abierto; los nombres y fotos se guardan en el dispositivo y se renuevan cada 10 minutos. El límite que queda es el de descarga, 10 GB al mes. Enviar la posición no cambia: la app de Android sigue haciéndolo en segundo plano.

**Privacidad.** `public/privacidad.html` explica qué se guarda; si cambia lo que se guarda, hay que cambiarla. «Borrar mi cuenta» elimina la cuenta y sus datos de todos los grupos.

«Amigos» se activa por estación (`features.friends` en su fichero de `src/resorts/`); hoy está en todas. Los grupos son comunes a todas las estaciones: el mismo grupo sirve en Baqueira y en Les 3 Vallées.

El **punto de quedada** del grupo se ve en el mapa y en el panel, que indica quién está allí (ver «Punto de quedada»).

Usa el proyecto de Firebase `mapas-esqui-3d` (plan Spark, gratuito). Para montarlo de cero:

1. En [console.firebase.google.com](https://console.firebase.google.com) crea un proyecto (Google Analytics no hace falta).
2. **Authentication → Método de inicio de sesión → Google**: actívalo.
3. **Authentication → Configuración → Dominios autorizados**: añade `juanmber.github.io`.
4. **Realtime Database → Crear base de datos** (ubicación europea, modo bloqueado). En la pestaña **Reglas**, pega el contenido de `database.rules.json` y publica. **Cada vez que cambie ese fichero hay que volver a publicarlo en la consola**, antes de publicar la web.
5. **Configuración del proyecto → Tus apps → Web (`</>`)**: registra una app y copia el objeto `firebaseConfig` en `src/net/firebase-config.js` (`FIREBASE_CONFIG`). Son identificadores públicos; la protección la dan las reglas.

**Cualquiera puede crear grupos, tres como máximo.** Las reglas guardan los que crea cada cuenta en `creators/<UID>/1` a `3`, y un hueco queda libre cuando su grupo se vacía (al reutilizarlo, el grupo vacío se cierra y su código deja de servir). Las cuentas con `admins/<UID>: true` (se añaden a mano en **Realtime Database → Datos**; el UID está en **Authentication → Usuarios**) no tienen máximo. La app no puede escribir en `admins`.

Mientras `FIREBASE_CONFIG` sea `null`, el botón «Amigos» no aparece.

## Punto de quedada

Cada persona elige el suyo en cada estación; de entrada no hay ninguno. Se pone con «Quedar aquí» en la ficha de un sitio, una pista (su salida) o un remonte (su estación inferior), o manteniendo pulsado cualquier punto del mapa. Tocando la estrella se cambia el nombre o se quita.

- **Personal**: se guarda solo en el dispositivo (`localStorage`, por estación) y no lo ve nadie más.
- **Del grupo**: con un grupo de «Amigos» en uso, se puede guardar para todos. Queda en `groups/<código>/meeting/<estación>`, solo lo ven los miembros y cualquiera de ellos puede cambiarlo o quitarlo. Mientras se usa ese grupo, ocupa el lugar del personal: en el mapa nunca hay más de una estrella.

El código está en `src/lib/meeting.js` y `src/ui/meeting.js`.

## Mi día

Con «Mi ubicación» activa, la app cuenta sola los kilómetros esquiados, el desnivel bajado y la velocidad máxima (`src/lib/track.js`, `src/ui/day.js`). Los remontes se distinguen porque suben y no se suman a lo esquiado. Se guarda solo en el dispositivo (`localStorage`, por estación) y cada día empieza de cero; de los anteriores queda un resumen para el total de la temporada.

El día se puede sacar como archivo GPX: la web lo descarga y la app de Android abre «Compartir», donde se puede elegir Strava. No hay conexión directa con Strava: exigiría un servidor propio para guardar su clave secreta.

## App de Android

La app de Android es la misma web empaquetada con [Capacitor](https://capacitorjs.com): mismo código (`src/`) y mismos datos de Firebase, así que quien usa la app y quien usa la web ven lo mismo. iOS usa la web.

Lo que cambia dentro de la app (`isNativeApp()` en `src/platform.js`):

- **GPS**: sigue funcionando con la pantalla bloqueada o la app en segundo plano (`src/ui/locator-native.js`). Android muestra un aviso fijo mientras está activo.
- **Entrar con Google**: usa el selector de cuentas de Android en lugar de una ventana del navegador.
- **Posición compartida**: se envía por la red del propio Android, que no se frena en segundo plano.
- **Actualizaciones**: la app pregunta a GitHub por la última *Release* al abrirse y al volver a ella (como mucho cada media hora). Si es más nueva, ofrece «Instalar» o «Más tarde»; no descarga nada hasta que se acepta. También se puede buscar a mano en «Acerca de». El aviso está en `src/ui/update.js` y la descarga e instalación en `UpdaterPlugin.java`. Las versiones 1.2 y anteriores no lo traen: hay que instalar la 1.3.0 a mano una vez.
- **Partes de pistas**: se leen de la web publicada (`PUBLISHED_SITE` en `src/app-config.js`).

Para generarla hacen falta el JDK 21 y el SDK de Android (`ANDROID_HOME`):

| Comando | Qué hace |
| --- | --- |
| `npm run android:sync` | Compila la web y la copia al proyecto `android/` |
| `npm run android:apk` | Lo anterior y genera el APK para repartir, `android/app/build/outputs/apk/release/app-release.apk` |
| `npm run android:icons` | Vuelve a dibujar los iconos y la pantalla de arranque a partir de `public/logo.svg` |

El APK se reparte adjunto a una *Release* del repositorio, con el nombre `traza.apk`: el enlace https://github.com/JuanMber/traza/releases/latest/download/traza.apk descarga siempre el último, y es el del botón «Descargar para Android» de la web.

**Publicar una versión nueva**: sube `versionCode` y `versionName` (con tres cifras: `1.3.1`) en `android/app/build.gradle` y lleva el cambio a `main`. El flujo `.github/workflows/android.yml` compila, firma, comprueba el certificado y crea la *Release*; las apps instaladas avisan solas. Necesita, una sola vez, el secreto `TRAZA_KEYSTORE_BASE64` con la clave de firma. En PowerShell, en el ordenador donde se compilaba:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.android\debug.keystore")) | Set-Clipboard
```

y se pega en **Settings → Secrets and variables → Actions → New repository secret**. Guarda además una copia de ese archivo fuera del ordenador: sin él no se puede volver a actualizar la app.

El APK va firmado con la clave de pruebas de Android del ordenador donde se compila (`~/.android/debug.keystore`), que es la registrada en Firebase.

Para que se pueda entrar con Google desde la app hay que hacer dos cosas, una sola vez:

1. En la consola de Firebase, **Configuración del proyecto → Tus apps → Añadir app → Android**, con el paquete `io.github.juanmber.traza` y la huella SHA-1 del certificado con el que se firma el APK (`keytool -list -v -keystore <almacén>`). No hace falta descargar `google-services.json`.
2. En Google Cloud (APIs y servicios → Credenciales), añadir `https://localhost/*` a las restricciones de sitios web de la clave «Browser key»: es la dirección desde la que la app hace sus peticiones.
3. Copiar el **ID de cliente web** (Authentication → Método de inicio de sesión → Google → Configuración del SDK web) en `GOOGLE_WEB_CLIENT_ID` (`src/net/firebase-config.js`).

Todos los APK que se repartan deben ir firmados con el mismo certificado: si cambia, Android no deja actualizar la app y Google deja de reconocerla.

## Webcams

La lista de cada estación está en `scripts/webcams/<id>.json`. Para añadir o corregir una, edita el fichero y lanza `npm run data:build -- <id>`. Las posiciones son aproximadas.

## Datos en vivo

Al abrirse un mapa, la web consulta dos servicios gratuitos, sin claves:

- **Tiempo**: Open-Meteo, para los puntos `weatherSites` de la estación. Se pide desde el navegador.
- **Estado de pistas y remontes y nieve**: cada parte de `liveResorts` nombra su fuente (`source`), y cada fuente tiene un lector en `scripts/live/` que lo deja en el mismo formato:
  - `open-piste` (por defecto): los partes de Lumiplan, unas 4 veces al día. Les 3 Vallées.
  - `aramon`: la página del parte de nieve de aramon.com. Formigal-Panticosa, Cerler, Valdelinares y Javalambre. Con la estación cerrada la página no trae lista de pistas, y la app muestra que no hay parte.
  - `grandvalira-resorts`: la página de estado de pistas de grandvalira.com, palarinsal.com y ordinoarcalis.com (misma plataforma); la dirección va en el `url` del parte. Grandvalira, Pal Arinsal y Ordino Arcalís.
  - `sierra-nevada`: el parte que lee la propia web de sierranevada.es.
  - `valdesqui`: la página «Valdesquí hoy» de valdesqui.es.

  Los partes se casan con el mapa por nombre; lo que no casa queda sin estado, nunca como cerrado. Baqueira Beret no tiene parte. Si una estación cambia su web, su lector deja de encontrar las listas y esa estación se queda sin parte hasta que se adapte; las demás no se ven afectadas.

Ninguna de estas fuentes responde a un navegador desde otra web, así que los partes los descarga GitHub Actions (`npm run data:live`, cada hora de día) y se sirven como `data/<id>/live.json`; en local, lanza `npm run data:live` para tenerlos (open-piste, además, se consulta directamente). La app se refresca cada 10 minutos. Si un servicio no responde, el mapa sigue funcionando sin ese dato. No hay fuente gratuita de colas en remontes: la ficha de cada remonte enlaza la webcam más cercana.

## Fuentes de datos

- Relieve y ortofoto de las estaciones españolas (MDT05, PNOA): © Instituto Geográfico Nacional de España, CC BY 4.0 (scne.es).
- Relieve y ortofoto de Les 3 Vallées (RGE ALTI): © IGN France, Licence Ouverte.
- Estaciones de Andorra: relieve del IGN España (MDT05, CC BY 4.0) e imagen Sentinel-2 cloudless 2016 de EOX IT Services GmbH (https://cloudless.eox.at, contiene datos Copernicus Sentinel 2016 modificados), CC BY 4.0. Es de satélite, unos 10 m por píxel: menos nítida que las ortofotos del resto. La ortofoto del Govern d'Andorra es mejor pero su aviso legal solo permite el uso privado, así que no se usa.
- Pistas, remontes y sitios para comer: © colaboradores de OpenStreetMap, licencia ODbL.
- Webcams: enlaces e imágenes de las estaciones y sus proveedores.
- Tiempo: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, uso no comercial.
- Estado de pistas: [open-piste](https://open-piste.raed.dev), CC BY 4.0, datos originales de los partes de Lumiplan.

El sector de cada pista se asigna con una regla geométrica aproximada, no con el límite oficial. No usar para tomar decisiones de seguridad en montaña.
