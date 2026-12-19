import * as THREE from "three";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Geometry, Position } from "geojson";

type LandTopology = Topology<{ land: GeometryCollection }>;

/**
 * Equirectangular land mask (R = land) for Earth, drawn from world-atlas land-110m.
 * Loaded lazily so the JSON stays out of the login bundle; mipmaps let the shader read
 * a blurred copy for shallow coastal water.
 */
export async function makeLandTexture(): Promise<THREE.Texture | null> {
  try {
    const topo = (await import("world-atlas/land-110m.json")).default as unknown as LandTopology;
    const land = feature(topo, topo.objects.land);
    const W = 1024, H = 512;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f00";
    const geoms: Geometry[] = land.features.map((f) => f.geometry);
    const polys: Position[][][] = [];
    for (const g of geoms) {
      if (g.type === "Polygon") polys.push(g.coordinates);
      else if (g.type === "MultiPolygon") polys.push(...g.coordinates);
    }
    for (const poly of polys) {
      for (const shift of [-W, 0, W]) {
        ctx.beginPath();
        for (const ring of poly) {
          let prevLon = ring[0][0];
          let offset = 0;
          ring.forEach((pt, i) => {
            // Unwrap longitude so rings crossing the antimeridian stay continuous.
            const jump = pt[0] - prevLon;
            if (jump > 180) offset -= 360;
            else if (jump < -180) offset += 360;
            prevLon = pt[0];
            const x = ((pt[0] + offset + 180) / 360) * W + shift;
            const y = ((90 - pt[1]) / 180) * H;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.closePath();
        }
        ctx.fill("evenodd");
      }
    }
    ctx.fillRect(0, H * (174 / 180), W, H); // Antarctic interior below the ring's closing edge
    const tex = new THREE.CanvasTexture(c);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    return tex;
  } catch {
    return null;
  }
}
