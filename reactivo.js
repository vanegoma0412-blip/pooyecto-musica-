const ReactivoIXA = (() => {
  const ajustes = {
    graves: [45, 190],
    agudos: [2500, 7500],
    umbralFuerte: .065,
    suavizadoEnergia: .25,
    intervaloFuerte: 600,
    intervaloMuestra: 55,
    suavizado: .18,
    decaimientoBandas: .075,
    decaimientoLuz: .035,
    desplazamiento: 16,
    luzCalida: .55,
    brillo: .85,
    periodoDestello: 3200
  };

  let analizador, espectro, onda, ultima, fuerteDesde, energia, graves, agudos, calidez;
  const movimiento = matchMedia("(prefers-reduced-motion: reduce)");

  function limpiar() {
    ultima = null;
    fuerteDesde = null;
    energia = graves = agudos = calidez = 0;
  }

  function conectar(contexto, salida) {
    analizador = contexto.createAnalyser();
    analizador.fftSize = 2048;
    espectro = new Uint8Array(analizador.frequencyBinCount);
    onda = new Float32Array(analizador.fftSize);
    salida.connect(analizador);
    limpiar();
  }

  function banda([min, max]) {
    const escala = analizador.fftSize / analizador.context.sampleRate;
    const inicio = Math.ceil(min * escala);
    const fin = Math.min(espectro.length, Math.ceil(max * escala));
    let suma = 0;
    for (let i = inicio; i < fin; i++) suma += espectro[i];
    return suma / (255 * Math.max(1, fin - inicio));
  }

  function medir(activo, ahora) {
    if (!activo || !analizador) {
      limpiar();
      return;
    }
    if (ultima !== null && ahora - ultima < ajustes.intervaloMuestra) return;
    if (ultima !== null && ahora - ultima > ajustes.intervaloMuestra * 3) {
      fuerteDesde = null;
      energia = 0;
    }
    ultima = ahora;
    analizador.getByteFrequencyData(espectro);
    analizador.getFloatTimeDomainData(onda);
    const gravesActuales = Math.min(1, banda(ajustes.graves) * 2);
    const agudosActuales = Math.min(1, banda(ajustes.agudos) * 4);
    graves += (gravesActuales - graves) * (gravesActuales > graves ? ajustes.suavizado : ajustes.decaimientoBandas);
    agudos += (agudosActuales - agudos) * (agudosActuales > agudos ? ajustes.suavizado : ajustes.decaimientoBandas);
    const potencia = onda.reduce((suma, valor) => suma + valor * valor, 0) / onda.length;
    energia += (potencia - energia) * ajustes.suavizadoEnergia;
    const rms = Math.sqrt(energia);
    fuerteDesde = rms >= ajustes.umbralFuerte ? fuerteDesde ?? ahora : null;
    const sostenido = fuerteDesde !== null && ahora - fuerteDesde >= ajustes.intervaloFuerte;
    calidez += (Number(sostenido) - calidez) * (sostenido ? ajustes.suavizado : ajustes.decaimientoLuz);
  }

  function luz(ctx, r, x, y, color, opacidad) {
    if (!(opacidad > .003)) return;
    const px = r.x + r.w * x;
    const py = r.y + r.h * y;
    const radio = Math.max(1, Math.min(r.w, r.h) * .85);
    const halo = ctx.createRadialGradient(px, py, 0, px, py, radio);
    halo.addColorStop(0, 'rgba(' + color + ',' + opacidad + ')');
    halo.addColorStop(1, 'rgba(' + color + ',0)');
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = halo;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  function fondo(visibles) {
    if (movimiento.matches) return 0;
    return graves * ajustes.desplazamiento * (.45 + .55 * visibles / 6);
  }

  function frecuencia(ctx, r, visibles, ahora, destello) {
    const intensidad = .45 + .55 * visibles / 6;
    luz(ctx, r, .58, .48, [255, 179, 106], calidez * intensidad * ajustes.luzCalida);
    if (!agudos) return;
    [[.26, .38], [.74, .26], [.85, .72]].forEach(([x, y], i) => {
      const fase = ahora / ajustes.periodoDestello + i / 3;
      const pulso = movimiento.matches ? .65 : .35 + .65 * (.5 + .5 * Math.cos(fase * 2 * Math.PI));
      destello(r.x + r.w * x, r.y + r.h * y, 8 + i, agudos * intensidad * pulso * ajustes.brillo);
    });
  }

  function desconectar() {
    analizador = null;
    limpiar();
  }

  limpiar();
  return { conectar, desconectar, limpiar, medir, fondo, frecuencia };
})();
