"use client";

import { useState } from "react";

/**
 * Blurred satellite view of Cambodia and its neighbours behind the sign-in forms.
 * Same imagery as the map's satellite basemap (EOX Sentinel-2 cloudless 2024, CC BY-NC-SA 4.0),
 * a 3×3 block of zoom-6 tiles centred on Cambodia. Decorative: hidden from screen readers.
 */
const Z = 6;
const X0 = 49; // tiles x 49-51
const Y0 = 28; // tiles y 28-30
const tile = (x: number, y: number) =>
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/${Z}/${y}/${x}.jpg`;

export function EarthBackdrop() {
  const [loaded, setLoaded] = useState(0);
  return (
    <>
      <div aria-hidden className="earth-backdrop" data-ready={loaded >= 9}>
        <div className="earth-backdrop-tiles">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              // eslint-disable-next-line @next/next/no-img-element -- plain decorative tiles, no optimisation needed
              <img key={`${r}-${c}`} src={tile(X0 + c, Y0 + r)} alt="" draggable={false} onLoad={() => setLoaded((n) => n + 1)} />
            )),
          )}
        </div>
        <div className="earth-backdrop-shade" />
      </div>
      <p className="relative z-10 mt-auto pt-4 text-center text-[11px] text-muted">
        Imagery:{" "}
        <a href="https://s2maps.eu" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
          Sentinel-2 cloudless 2024
        </a>{" "}
        by EOX (CC BY-NC-SA 4.0)
      </p>
    </>
  );
}
