# Geo Reportes — Tema 6.3: Geolocalización consciente y reutilizable

PWA en JavaScript Vanilla, sin librerías y sin `async/await`.

## Estructura

| Archivo | Responsabilidad |
| --- | --- |
| `geo-helper.js` | Módulo reutilizable: ubicación y permisos con promesas, errores traducidos, plataforma y precisión. No toca el DOM. |
| `app.js` | Interfaz: pre-permiso, dos consumidores del helper (reporte y sucursal cercana) y selector manual. |
| `index.html`, `styles.css` | Pantalla. `geo-helper.js` se carga antes de `app.js`. |
| `sw.js` | Precaché del App Shell, incluido `./geo-helper.js`. |
| `manifest.json`, `icons/` | Instalación como PWA. |

## Flujo de permisos

1. El usuario toca **Adjuntar mi ubicación** o **Buscar sucursal más cercana**.
2. `consultarEstadoPermisoGeo()` decide:
   - `granted`: lee la ubicación directamente.
   - `prompt`: muestra la tarjeta explicativa; la lectura ocurre al tocar **Compartir mi ubicación**.
   - `denied`: muestra el selector manual e instrucciones para reactivar el permiso.
3. Si la lectura falla (denegado, no disponible o `TIMEOUT`), aparece el selector manual. En los dos últimos casos también se ofrece reintentar con baja precisión.

## Adaptación por plataforma

| Plataforma | `enableHighAccuracy` | `timeout` | `maximumAge` |
| --- | --- | --- | --- |
| Android / iOS | `true` | 10 s | 30 s |
| Escritorio (sin GPS) | `false` | 15 s | 60 s |

La búsqueda de sucursal usa siempre baja precisión.

## Diagnóstico de precisión

- `accuracy < 30 m`: **Precisión GPS Alta**.
- `accuracy >= 30 m`: **Ubicación Aproximada (Wi-Fi / IP)**.

El navegador no informa qué fuente usó; la etiqueta se deduce del margen de error. Un GPS en interiores puede aparecer como aproximado.

## Ejecutar en local

Sirve la carpeta en `localhost` (por ejemplo, con Live Server de VS Code). La geolocalización requiere HTTPS o `localhost`: abrir el archivo directamente o entrar por la IP de la red local no es una prueba válida.

Al modificar un archivo, sube la versión de `CACHE` en `sw.js`.

## Pruebas en dispositivos

| Prueba | Cómo hacerla |
| --- | --- |
| Pre-permiso | Primera visita: tocar **Adjuntar mi ubicación**. |
| Denegado | Bloquear el permiso y volver a tocar el botón. |
| Aproximada | Laptop, o teléfono con ubicación precisa desactivada. |
| GPS alta | Teléfono en exteriores. |
| iPhone | Probar en Safari y, aparte, en la app instalada en inicio. |
| Offline | Cargar una vez, activar modo avión y reabrir. |

## Preguntas para la defensa

**¿Por qué promisificar `getCurrentPosition()`?**
Usa callbacks. Al envolverla en `new Promise()`, cualquier función la consume con `.then()` y `.catch()` sin repetir código.

**¿Por qué una tarjeta antes del diálogo nativo?**
Si el usuario bloquea el permiso, JavaScript no puede volver a abrir el diálogo. La tarjeta explica el beneficio antes de arriesgarse a ese bloqueo.

**¿Por qué no pedir la ubicación al cargar la página?**
Es invasivo, y en iOS la solicitud debe nacer de un toque del usuario.

**¿Por qué no usar `enableHighAccuracy: true` en una laptop?**
No hay chip GPS que aprovechar; solo alarga la espera y aumenta la probabilidad de `TIMEOUT`.

**¿Qué significa `coords.accuracy`?**
El radio de error en metros, con 95 % de confianza. Cuanto menor, mejor.

**¿Qué pasa si el usuario ignora el diálogo?**
El `timeout` no cuenta el tiempo de espera del permiso, así que puede no llegar respuesta. Por eso existe el botón **Cancelar y elegir zona manualmente**, y las respuestas tardías se descartan.

**¿Qué pasa si no existe la Permissions API?**
`consultarEstadoPermisoGeo()` resuelve `prompt` y se muestra la tarjeta.

**¿Funciona sin internet?**
La interfaz sí, gracias al precaché. La ubicación depende del hardware: el GPS puede funcionar sin red; la triangulación por Wi-Fi o IP normalmente no.
