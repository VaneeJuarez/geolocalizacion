// app.js - Lógica de interfaz: pre-permiso, consumo de geo-helper.js y Plan B.

// Zonas de ejemplo (coordenadas aproximadas del centro de cada municipio de Morelos).
const ZONAS = [
  { nombre: 'Cuernavaca', latitud: 18.9242, longitud: -99.2216 },
  { nombre: 'Jiutepec', latitud: 18.8814, longitud: -99.1778 },
  { nombre: 'Emiliano Zapata', latitud: 18.8410, longitud: -99.1847 },
  { nombre: 'Temixco', latitud: 18.8539, longitud: -99.2273 },
  { nombre: 'Xochitepec', latitud: 18.7803, longitud: -99.2309 },
  { nombre: 'Cuautla', latitud: 18.8121, longitud: -98.9548 }
];

const $ = (id) => document.getElementById(id);

// Cada función de negocio define para qué quiere la ubicación y cómo pedirla.
const PROPOSITOS = {
  reporte: {
    explicacion: 'Usaremos tu ubicación para adjuntar las coordenadas a tu reporte técnico. ' +
      'Se lee una sola vez y no te rastreamos.',
    opciones: {} // Opciones por plataforma definidas en geo-helper.js
  },
  sucursal: {
    explicacion: 'Usaremos tu ubicación aproximada para encontrar la sucursal más cercana. ' +
      'Se lee una sola vez y no te rastreamos.',
    opciones: { enableHighAccuracy: false, maximumAge: 60000 }
  }
};

let propositoActual = 'reporte';
let ubicacionAdjunta = null;
// Identifica la solicitud vigente para ignorar respuestas que lleguen tarde.
let solicitudActual = 0;

/* ---------- Utilidades de interfaz ---------- */

function mostrar(id, visible) {
  $(id).hidden = !visible;
}

function mostrarEstado(mensaje, tipo) {
  const caja = $('estado');
  caja.textContent = mensaje;
  caja.className = 'estado ' + (tipo || '');
  caja.hidden = !mensaje;
}

function bloquearBotones(bloqueado) {
  ['btn-adjuntar', 'btn-sucursal', 'btn-compartir', 'btn-reintentar'].forEach((id) => {
    $(id).disabled = bloqueado;
  });
}

function instruccionesReactivar() {
  const plataforma = detectarPlataforma();

  if (plataforma === 'ios') {
    const base = 'En iPhone: Ajustes > Privacidad y seguridad > Localización (actívala). ';
    return esPWAInstalada()
      ? base + 'Esta app instalada tiene su propio permiso, separado del de Safari: búscala en esa lista. ' +
        'Si no aparece, ciérrala por completo y vuelve a abrirla.'
      : base + 'Luego, en Safari, abre el menú de la página > Configuración del sitio web > Ubicación > Permitir, y recarga.';
  }
  if (plataforma === 'android') {
    return 'En Android: toca el icono junto a la dirección > Permisos > Ubicación > Permitir. ' +
      'Verifica también que la ubicación del teléfono esté encendida y recarga.';
  }
  return 'En tu computadora: haz clic en el icono junto a la dirección > Ubicación > Permitir, y recarga. ' +
    'En Windows revisa además Configuración > Privacidad y seguridad > Ubicación.';
}

/* ---------- Flujo de pre-permiso ---------- */

function iniciarFlujo(proposito) {
  propositoActual = proposito;
  solicitudActual += 1;
  mostrar('tarjeta-permiso', false);
  mostrar('panel-manual', false);
  mostrarEstado('');

  const solicitud = solicitudActual;

  consultarEstadoPermisoGeo().then((estado) => {
    if (solicitud !== solicitudActual) return;

    if (estado === 'granted') {
      solicitarUbicacion();
    } else if (estado === 'denied') {
      habilitarSelectorManual('El permiso de ubicación está bloqueado.', instruccionesReactivar());
    } else {
      $('texto-permiso').textContent = PROPOSITOS[proposito].explicacion;
      mostrar('tarjeta-permiso', true);
      $('tarjeta-permiso').scrollIntoView({ block: 'nearest' });
    }
  });
}

function solicitarUbicacion(opcionesExtra) {
  solicitudActual += 1;
  const solicitud = solicitudActual;
  const proposito = propositoActual;
  const opciones = Object.assign({}, PROPOSITOS[proposito].opciones, opcionesExtra);

  mostrar('tarjeta-permiso', false);
  mostrar('panel-manual', false);
  mostrar('resultado', false);
  mostrarEstado('Obteniendo coordenadas…', 'cargando');
  bloquearBotones(true);
  // Salida siempre disponible: si el diálogo se ignora, el navegador puede no responder nunca.
  mostrar('btn-cancelar', true);

  // Se invoca sin .then() previo para conservar el gesto del usuario (iOS).
  obtenerUbicacionActual(opciones)
    .then((ubicacion) => {
      if (solicitud !== solicitudActual) return;
      terminarCarga();
      mostrarEstado('');
      renderizarUbicacion(ubicacion, proposito);
    })
    .catch((error) => {
      if (solicitud !== solicitudActual) return;
      terminarCarga();
      console.warn('[Geo] Fallback activado:', error.message);
      habilitarSelectorManual(
        error.message,
        error.codigo === 1 ? instruccionesReactivar() : '',
        error.codigo === 2 || error.codigo === 3
      );
    });
}

function terminarCarga() {
  bloquearBotones(false);
  mostrar('btn-cancelar', false);
}

/* ---------- Resultado y diagnóstico de precisión ---------- */

// Distancia en km entre dos coordenadas (fórmula de Haversine).
function distanciaKm(a, b) {
  const rad = (grados) => grados * Math.PI / 180;
  const h = Math.sin(rad(b.latitud - a.latitud) / 2) ** 2 +
    Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) *
    Math.sin(rad(b.longitud - a.longitud) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function zonaMasCercana(ubicacion) {
  return ZONAS
    .map((zona) => ({ nombre: zona.nombre, km: distanciaKm(ubicacion, zona) }))
    .sort((a, b) => a.km - b.km)[0];
}

function renderizarUbicacion(ubicacion, proposito) {
  const diagnostico = evaluarPrecision(ubicacion.precisionMetros);
  const cercana = zonaMasCercana(ubicacion);

  const insignia = $('insignia');
  insignia.textContent = diagnostico.etiqueta;
  insignia.className = 'insignia ' + diagnostico.nivel;

  $('dato-latitud').textContent = ubicacion.latitud.toFixed(6);
  $('dato-longitud').textContent = ubicacion.longitud.toFixed(6);
  $('dato-precision').textContent = '± ' + ubicacion.precisionMetros.toLocaleString('es-MX') + ' m';
  $('dato-hora').textContent = new Date(ubicacion.timestamp).toLocaleTimeString('es-MX');
  $('dato-cercana').textContent = cercana.nombre + ' (' + cercana.km.toFixed(1) + ' km)';
  mostrar('resultado', true);

  if (proposito === 'reporte') {
    ubicacionAdjunta = Object.assign({ origen: 'dispositivo', calidad: diagnostico.nivel }, ubicacion);
    actualizarAdjunto();
  } else {
    mostrarEstado('Tu sucursal más cercana es ' + cercana.nombre + ', a ' + cercana.km.toFixed(1) + ' km.', 'ok');
  }
  // En pantallas pequeñas el resultado queda debajo de los botones.
  $(proposito === 'reporte' ? 'resultado' : 'estado').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Plan B: selector manual ---------- */

function habilitarSelectorManual(mensaje, ayuda, permitirReintento) {
  mostrar('tarjeta-permiso', false);
  mostrarEstado(mensaje, 'error');
  $('ayuda-permiso').textContent = ayuda || '';
  mostrar('ayuda-permiso', Boolean(ayuda));
  mostrar('btn-reintentar', Boolean(permitirReintento));
  mostrar('panel-manual', true);
  $('panel-manual').scrollIntoView({ block: 'nearest' });
}

function confirmarZonaManual() {
  const zona = $('select-zona').value;

  if (!zona) {
    mostrarEstado('Selecciona una zona para continuar.', 'error');
    return;
  }

  // Buscar sucursal no debe modificar la ubicación adjunta al reporte.
  if (propositoActual === 'sucursal') {
    mostrar('panel-manual', false);
    mostrar('resultado', false);
    mostrarEstado('Te corresponde la sucursal de ' + zona + '.', 'ok');
    $('estado').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  ubicacionAdjunta = {
    origen: 'manual',
    zona: zona,
    referencia: $('input-referencia').value.trim()
  };
  mostrar('panel-manual', false);
  mostrar('resultado', false);
  mostrarEstado('Zona seleccionada: ' + zona + '.', 'ok');
  actualizarAdjunto();
}

function elegirManualmente() {
  solicitudActual += 1; // Descarta cualquier lectura pendiente
  terminarCarga();
  habilitarSelectorManual('Selecciona tu zona manualmente.');
}

/* ---------- Reporte ---------- */

function actualizarAdjunto() {
  let texto = 'Sin ubicación adjunta.';

  if (ubicacionAdjunta && ubicacionAdjunta.origen === 'manual') {
    texto = 'Adjunto: zona ' + ubicacionAdjunta.zona + ' (manual).';
  } else if (ubicacionAdjunta) {
    texto = 'Adjunto: coordenadas con margen de ± ' + ubicacionAdjunta.precisionMetros + ' m.';
  }
  $('adjunto').textContent = texto;
}

function enviarReporte(evento) {
  evento.preventDefault();

  const paquete = {
    descripcion: $('input-descripcion').value.trim(),
    ubicacion: ubicacionAdjunta, // null si el usuario decidió no compartirla
    creado: new Date().toISOString()
  };

  // Práctica sin backend: el paquete se muestra en pantalla.
  $('paquete').textContent = JSON.stringify(paquete, null, 2);
  mostrar('salida', true);
}

/* ---------- Arranque (no pide ubicación al cargar) ---------- */

function iniciarApp() {
  ZONAS.forEach((zona) => {
    $('select-zona').add(new Option(zona.nombre, zona.nombre));
  });

  const nombres = { ios: 'iOS', android: 'Android', escritorio: 'Escritorio (sin GPS probable)' };
  $('info-plataforma').textContent = nombres[detectarPlataforma()] +
    (esPWAInstalada() ? ' · app instalada' : ' · navegador');

  $('btn-adjuntar').addEventListener('click', () => iniciarFlujo('reporte'));
  $('btn-sucursal').addEventListener('click', () => iniciarFlujo('sucursal'));
  $('btn-compartir').addEventListener('click', () => solicitarUbicacion());
  $('btn-manual').addEventListener('click', elegirManualmente);
  $('btn-cancelar').addEventListener('click', elegirManualmente);
  $('btn-confirmar-zona').addEventListener('click', confirmarZonaManual);
  $('btn-reintentar').addEventListener('click', () => {
    solicitarUbicacion({ enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 });
  });
  $('form-reporte').addEventListener('submit', enviarReporte);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .catch((error) => console.warn('[SW] No se pudo registrar:', error.message));
  }
}

iniciarApp();
