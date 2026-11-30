// geo-helper.js - Módulo reutilizable de geolocalización en Vanilla JS.
// No toca el DOM: solo entrega datos y promesas para que cualquier pantalla lo use.

// Umbral (en metros) para considerar que la lectura tiene calidad de GPS.
const UMBRAL_PRECISION_ALTA = 30;

// 'ios', 'android' o 'escritorio'.
function detectarPlataforma() {
  const agente = navigator.userAgent;

  // iPadOS 13+ se presenta como "Macintosh", pero tiene pantalla táctil.
  if (/iPhone|iPad|iPod/.test(agente) || (/Macintosh/.test(agente) && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/Android/.test(agente)) {
    return 'android';
  }
  return 'escritorio';
}

function esPWAInstalada() {
  return navigator.standalone === true ||
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
}

// En equipos sin GPS, forzar alta precisión solo alarga la espera y provoca TIMEOUT.
function opcionesPorPlataforma() {
  if (detectarPlataforma() === 'escritorio') {
    return { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 };
  }
  return { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 };
}

function traducirErrorGeolocalizacion(error) {
  switch (error.code) {
    case 1: // PERMISSION_DENIED
      return 'Permiso de ubicación denegado. Puedes ingresar tu zona manualmente.';
    case 2: // POSITION_UNAVAILABLE
      return 'No fue posible determinar tu ubicación (señal GPS o Wi-Fi no disponible).';
    case 3: // TIMEOUT
      return 'Se agotó el tiempo de espera intentando obtener las coordenadas.';
    default:
      return 'Ocurrió un error inesperado al consultar la ubicación.';
  }
}

// El Error conserva el código nativo (0 = sin soporte) para que la UI decida qué ofrecer.
function crearErrorGeo(codigo, mensaje) {
  const error = new Error(mensaje);
  error.codigo = codigo;
  return error;
}

// Debe llamarse desde un clic del usuario (requisito práctico en iOS).
// El ejecutor de la promesa es síncrono, así que no se pierde el gesto.
function obtenerUbicacionActual(opcionesPersonalizadas) {
  const opciones = Object.assign(opcionesPorPlataforma(), opcionesPersonalizadas);

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(crearErrorGeo(0, 'Este navegador no soporta la API de Geolocalización.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precisionMetros: Math.round(posicion.coords.accuracy),
          timestamp: posicion.timestamp
        });
      },
      (error) => {
        reject(crearErrorGeo(error.code, traducirErrorGeolocalizacion(error)));
      },
      opciones
    );
  });
}

// Resuelve 'granted', 'denied' o 'prompt'. Nunca rechaza.
function consultarEstadoPermisoGeo() {
  if (!('permissions' in navigator)) {
    return Promise.resolve('prompt');
  }

  return navigator.permissions.query({ name: 'geolocation' })
    .then((resultado) => resultado.state)
    .catch(() => 'prompt');
}

// Diagnóstico a partir de coords.accuracy.
function evaluarPrecision(precisionMetros) {
  if (precisionMetros < UMBRAL_PRECISION_ALTA) {
    return { nivel: 'alta', etiqueta: 'Precisión GPS Alta' };
  }
  return { nivel: 'aproximada', etiqueta: 'Ubicación Aproximada (Wi-Fi / IP)' };
}
