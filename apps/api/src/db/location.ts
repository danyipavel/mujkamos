import type { DistanceBand } from "@kamos/contracts";

/** Velikost buňky ve stupních zeměpisné šířky (~1,1 km). */
const CELL_DEG = 0.01;

/**
 * Přichytí polohu do středu buňky mřížky. Přesná poloha se nikdy neukládá.
 * Délka se škáluje podle šířky, aby buňky měly přibližně stejnou velikost v km.
 */
export function snapToCell(lat: number, lng: number): { lat: number; lng: number } {
  const latCell = Math.floor(lat / CELL_DEG);
  const snappedLat = (latCell + 0.5) * CELL_DEG;
  const lngDeg = CELL_DEG / Math.max(Math.cos((snappedLat * Math.PI) / 180), 0.01);
  const snappedLng = (Math.floor(lng / lngDeg) + 0.5) * lngDeg;
  return { lat: round6(snappedLat), lng: round6(snappedLng) };
}

export function distanceBand(km: number): DistanceBand {
  if (km < 2) return "under_2km";
  if (km < 5) return "under_5km";
  if (km < 10) return "under_10km";
  if (km < 25) return "under_25km";
  if (km < 50) return "under_50km";
  return "over_50km";
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
