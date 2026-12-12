import { Localizacao } from './tipos';

/**
 * Lê a localização só no momento da marcação pelo celular (ADR 0020). Nunca bloqueia: sem permissão, sem sinal ou
 * passado o tempo, devolve `undefined` e a marcação segue (o RH vê "sem localização"). O servidor guarda só a
 * distância até a área permitida, nunca as coordenadas.
 */
export function lerLocalizacao(tempoMs = 10_000): Promise<Localizacao | undefined> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolver) => {
    const desistir = setTimeout(() => resolver(undefined), tempoMs + 500);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(desistir);
        resolver({
          latitude: Number(p.coords.latitude.toFixed(6)),
          longitude: Number(p.coords.longitude.toFixed(6)),
          precisao: Math.round(p.coords.accuracy),
        });
      },
      () => {
        clearTimeout(desistir);
        resolver(undefined);
      },
      { enableHighAccuracy: true, timeout: tempoMs, maximumAge: 0 },
    );
  });
}

/** Distância em metros (haversine), para o RH conferir o centro da área antes de salvar. */
export function distanciaMetros(a: Localizacao, b: Localizacao): number {
  const r = 6_371_008.8;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}
