import { OXY_FALLBACK, type Coordinates } from "./location";

/** The four neighborhoods the shop catalog covers (data/shops/clean/shops_model_all.csv). */
export const NEIGHBORHOODS: { label: string; coords: Coordinates }[] = [
  { label: "Occidental / Eagle Rock", coords: OXY_FALLBACK },
  { label: "Highland Park", coords: { lat: 34.111, lng: -118.192 } },
  { label: "Glassell Park", coords: { lat: 34.1219, lng: -118.2316 } },
  { label: "Pasadena", coords: { lat: 34.1466, lng: -118.1445 } },
];
