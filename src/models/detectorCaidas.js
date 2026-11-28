// Detección de caídas con los sensores del teléfono (acelerómetro + giroscopio), con el mismo criterio que el reloj
// (MainActivity.kt · DetectorCaidas) para no confundir un golpe del teléfono en la mesa con una caída de la persona:
//   1. impacto: caída libre (< 0.5 g) seguida en menos de 1 s por un golpe (> 2.5 g), o un golpe muy fuerte (> 3.5 g);
//   2. giro brusco: alrededor del impacto el teléfono gira a más de 3 rad/s (~170 °/s);
//   3. inmovilidad: los 2 s siguientes casi sin movimiento (la persona quedó en el suelo).
// Entre una alerta y otra pasan al menos 30 s. Función pura: recibe muestras con su tiempo en ms.

export const G = 9.80665;
export const CRITERIO = { caidaLibre: 0.5, impacto: 2.5, impactoFuerte: 3.5, giroBrusco: 3.0, ventanaGiro: 1000, quieto: 0.3, espera: 2500, entreAlertas: 30_000 };

export function crearDetectorCaidas(alDetectar, c = CRITERIO) {
  let caidaLibre = 0, impacto = 0, gImpacto = 0, giroImpacto = 0, ultimaAlerta = -Infinity, quietas = 0, revisadas = 0;
  let giros = [];   // [ms, rad/s] del último segundo

  return {
    /** Velocidad angular en rad/s (el evento devicemotion la da en °/s: convertir antes). */
    giro(wx, wy, wz, ms) {
      const w = Math.hypot(wx, wy, wz);
      giros.push([ms, w]);
      giros = giros.filter(([t]) => ms - t <= c.ventanaGiro);
      if (impacto && ms - impacto <= c.ventanaGiro) giroImpacto = Math.max(giroImpacto, w);
    },
    /** Aceleración con gravedad en m/s². */
    acel(x, y, z, ms) {
      const g = Math.hypot(x, y, z) / G;
      if (ms - ultimaAlerta < c.entreAlertas) return;
      if (!impacto) {
        if (g < c.caidaLibre) caidaLibre = ms;
        const trasCaidaLibre = caidaLibre && ms - caidaLibre < 1000 && g > c.impacto;
        if (trasCaidaLibre || g > c.impactoFuerte) {
          impacto = ms; gImpacto = g; quietas = 0; revisadas = 0;
          giroImpacto = Math.max(0, ...giros.map(([, w]) => w));
        }
        return;
      }
      if (ms - impacto < 500) { gImpacto = Math.max(gImpacto, g); return; }   // rebote del golpe
      revisadas++;
      if (Math.abs(g - 1) < c.quieto) quietas++;
      if (ms - impacto >= c.espera) {
        if (revisadas && quietas / revisadas > 0.8 && giroImpacto >= c.giroBrusco) {
          ultimaAlerta = ms;
          alDetectar({ impactoG: Math.round(gImpacto * 10) / 10, giro: Math.round(giroImpacto * 10) / 10 });
        }
        impacto = 0; caidaLibre = 0; giroImpacto = 0;
      }
    }
  };
}
