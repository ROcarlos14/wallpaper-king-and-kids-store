import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

const srcDir = path.join(process.cwd(), "product images");
const outDir = path.join(process.cwd(), "public", "images", "tiles");
await fs.mkdir(outDir, { recursive: true });

const W = 280;
const H = 200;

/**
 * Exterior border flood-fill cutout:
 * Removes ONLY background pixels connected to the outer border of the canvas,
 * keeping 100% of interior object pixels completely opaque (alpha = 255, ZERO fade!).
 */
async function createStudioFloodCutout(srcFile, outFile, opts = {}) {
  const {
    cropLeft = 0,
    cropTop = 0,
    cropRight = 0,
    cropBottom = 0,
    padRight = 6,
    padBottom = 2,
    scale = 0.94,
    bgTolerance = 26,
  } = opts;

  let base = sharp(path.join(srcDir, srcFile));
  const meta = await base.metadata();
  const mw = meta.width || 500;
  const mh = meta.height || 500;

  if (cropLeft > 0 || cropTop > 0 || cropRight > 0 || cropBottom > 0) {
    base = base.extract({
      left: Math.round(mw * cropLeft),
      top: Math.round(mh * cropTop),
      width: Math.round(mw * (1 - cropLeft - cropRight)),
      height: Math.round(mh * (1 - cropTop - cropBottom)),
    });
  }

  // Sample top-left & top-right corner color of cropped source so resize padding matches studio backdrop
  const { data: srcRaw, info: srcInfo } = await base
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cornerSamples = [
    0,
    (srcInfo.width - 1) * 4,
    (srcInfo.height - 1) * srcInfo.width * 4,
  ];
  let bgR = 0,
    bgG = 0,
    bgB = 0;
  for (const off of cornerSamples) {
    bgR += srcRaw[off];
    bgG += srcRaw[off + 1];
    bgB += srcRaw[off + 2];
  }
  bgR = Math.round(bgR / cornerSamples.length);
  bgG = Math.round(bgG / cornerSamples.length);
  bgB = Math.round(bgB / cornerSamples.length);

  const innerW = Math.round((W - padRight) * scale);
  const innerH = Math.round((H - padBottom) * scale);

  const { data: resizedBuf, info: rInfo } = await sharp(srcRaw, {
    raw: { width: srcInfo.width, height: srcInfo.height, channels: 4 },
  })
    .resize(innerW, innerH, {
      fit: "inside",
      background: { r: bgR, g: bgG, b: bgB, alpha: 1 },
    })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Place resized image near bottom-right on a W×H canvas filled with (bgR, bgG, bgB)
  const canvas = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    canvas[i * 4] = bgR;
    canvas[i * 4 + 1] = bgG;
    canvas[i * 4 + 2] = bgB;
    canvas[i * 4 + 3] = 255;
  }

  const startX = Math.max(2, W - padRight - rInfo.width);
  const startY = Math.max(2, H - padBottom - rInfo.height);

  for (let y = 0; y < rInfo.height; y++) {
    for (let x = 0; x < rInfo.width; x++) {
      const sOff = (y * rInfo.width + x) * 4;
      const dOff = ((startY + y) * W + (startX + x)) * 4;
      canvas[dOff] = resizedBuf[sOff];
      canvas[dOff + 1] = resizedBuf[sOff + 1];
      canvas[dOff + 2] = resizedBuf[sOff + 2];
      canvas[dOff + 3] = 255;
    }
  }

  // BFS exterior flood-fill from all 4 canvas edges
  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0,
    tail = 0;

  const colorDist = (pIdx) => {
    const off = pIdx * 4;
    const dr = canvas[off] - bgR;
    const dg = canvas[off + 1] - bgG;
    const db = canvas[off + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const tryPush = (x, y) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const pIdx = y * W + x;
    if (visited[pIdx]) return;
    visited[pIdx] = 1;
    if (colorDist(pIdx) <= bgTolerance) {
      isBg[pIdx] = 1;
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < W; x++) {
    tryPush(x, 0);
    tryPush(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    tryPush(0, y);
    tryPush(W - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % W;
    const cy = (cur - cx) / W;
    tryPush(cx + 1, cy);
    tryPush(cx - 1, cy);
    tryPush(cx, cy + 1);
    tryPush(cx, cy - 1);
    tryPush(cx + 1, cy + 1);
    tryPush(cx - 1, cy - 1);
    tryPush(cx + 1, cy - 1);
    tryPush(cx - 1, cy + 1);
  }

  // Apply crisp alpha: 0 for exterior background, smooth 1px anti-alias ONLY on silhouette boundary, 255 inside!
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const pIdx = y * W + x;
      const off = pIdx * 4;
      if (isBg[pIdx]) {
        canvas[off + 3] = 0;
      } else {
        // Count how many 8-neighbors are exterior background for clean anti-aliased silhouette edge
        let bgNeighbors = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H || isBg[ny * W + nx]) {
              bgNeighbors++;
            }
          }
        }
        if (bgNeighbors >= 5) {
          canvas[off + 3] = 120;
        } else if (bgNeighbors >= 3) {
          canvas[off + 3] = 205;
        } else {
          canvas[off + 3] = 255;
        }
      }
    }
  }

  await sharp(canvas, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 100, effort: 5 })
    .toFile(path.join(outDir, outFile));
}

/**
 * Helper to extract & resize a crisp texture patch from a catalog image
 */
async function loadTexturePatch(srcFile, tw, th, crop = {}) {
  const { left = 0, top = 0, width = 1, height = 1 } = crop;
  let img = sharp(path.join(srcDir, srcFile));
  const meta = await img.metadata();
  const mw = meta.width || 600;
  const mh = meta.height || 600;
  img = img.extract({
    left: Math.round(mw * left),
    top: Math.round(mh * top),
    width: Math.round(mw * width),
    height: Math.round(mh * height),
  });
  const { data } = await img
    .resize(tw, th, { fit: "cover" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

/**
 * Renders a crisp, 100% unfaded Avito-style 3D Wallpaper Roll + Uncurled Sheet cutout
 * textured directly with the real catalog wallpaper image!
 */
async function createWallpaperRollCutout(srcFile, outFile, crop = {}, coreTint = [245, 242, 235]) {
  const texW = 220;
  const texH = 220;
  const tex = await loadTexturePatch(srcFile, texW, texH, crop);

  const out = Buffer.alloc(W * H * 4, 0);

  // Subtle contact shadow on bottom-right so the 3D roll sits naturally on #F2F1F0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - 196) / 68;
      const dy = (y - 186) / 11;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1) {
        const off = (y * W + x) * 4;
        out[off] = 20;
        out[off + 1] = 24;
        out[off + 2] = 30;
        out[off + 3] = Math.round(38 * (1 - d) * (1 - d));
      }
    }
  }

  // 1. Angled uncurled wallpaper sheet on the right (tilted -10 deg, crisp rounded rectangle, 100% opaque!)
  const angle = (-9 * Math.PI) / 180;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const cx = 212;
  const cy = 114;
  const halfW = 56;
  const halfH = 74;
  const cornerR = 10;

  const roundedRectDist = (lx, ly, hw, hh, r) => {
    const qx = Math.abs(lx) - (hw - r);
    const qy = Math.abs(ly) - (hh - r);
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) -
      r
    );
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cosA + dy * sinA;
      const ly = -dx * sinA + dy * cosA;
      const sd = roundedRectDist(lx, ly, halfW, halfH, cornerR);
      if (sd <= 0.8) {
        const edgeAlpha = sd < -0.7 ? 1 : (0.8 - sd) / 1.5;
        const u = Math.min(texW - 1, Math.max(0, Math.round(((lx + halfW) / (2 * halfW)) * (texW - 1))));
        const v = Math.min(texH - 1, Math.max(0, Math.round(((ly + halfH) / (2 * halfH)) * (texH - 1))));
        const tOff = (v * texW + u) * 4;

        // Subtle paper sheen + white crisp 2px border frame like a real sample sheet
        const isFrame = sd > -2.4;
        const shade = 0.96 + 0.06 * Math.sin(((lx + halfW) / (2 * halfW)) * Math.PI);
        const r = isFrame ? 252 : Math.min(255, Math.round(tex[tOff] * shade));
        const g = isFrame ? 252 : Math.min(255, Math.round(tex[tOff + 1] * shade));
        const b = isFrame ? 250 : Math.min(255, Math.round(tex[tOff + 2] * shade));

        blendPixel(out, x, y, r, g, b, Math.round(255 * edgeAlpha));
      }
    }
  }

  // 2. Crisp 3D Cylindrical Roll standing alongside the sheet (tilted -9 deg)
  const rCx = 152;
  const rCy = 122;
  const cylR = 22;
  const cylHalfH = 72;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - rCx;
      const dy = y - rCy;
      const lx = dx * cosA + dy * sinA;
      const ly = -dx * sinA + dy * cosA;

      // Top & bottom elliptical caps curve slightly (ry = 7)
      const capRy = 7.5;
      const topCapDist = Math.hypot(lx / cylR, (ly + cylHalfH) / capRy);
      const botCapDist = Math.hypot(lx / cylR, (ly - cylHalfH) / capRy);

      // Cylinder body: |lx| <= cylR and ly between -cylHalfH and +cylHalfH (plus bottom cap bulge)
      const inBody =
        Math.abs(lx) <= cylR + 0.8 &&
        ly >= -cylHalfH &&
        (ly <= cylHalfH || botCapDist <= 1.04);

      if (topCapDist <= 1.05) {
        // Crisp spiral roll core on top cap!
        const edgeA = topCapDist < 0.95 ? 1 : Math.max(0, (1.05 - topCapDist) / 0.1);
        const ring = Math.sin(topCapDist * Math.PI * 5);
        const isHole = topCapDist < 0.36;
        const baseLum = isHole ? 0.68 : 0.96 + 0.04 * ring;
        const r = Math.min(255, Math.round(coreTint[0] * baseLum));
        const g = Math.min(255, Math.round(coreTint[1] * baseLum));
        const b = Math.min(255, Math.round(coreTint[2] * baseLum));
        blendPixel(out, x, y, r, g, b, Math.round(255 * edgeA));
      } else if (inBody) {
        const edgeX = cylR + 0.8 - Math.abs(lx);
        const edgeA = Math.min(1, Math.max(0, edgeX / 1.4));
        const nx = Math.max(-1, Math.min(1, lx / cylR));
        // Realistic 3D cylindrical lighting (bright highlight at nx = -0.3, smooth shadow at edges)
        const cylLight = 0.72 + 0.34 * Math.cos((nx + 0.28) * 1.35);

        const uFrac = (Math.asin(nx) / Math.PI + 0.5);
        const vFrac = Math.min(1, Math.max(0, (ly + cylHalfH) / (2 * cylHalfH)));
        const u = Math.min(texW - 1, Math.max(0, Math.round(uFrac * (texW - 1) * 0.65)));
        const v = Math.min(texH - 1, Math.max(0, Math.round(vFrac * (texH - 1))));
        const tOff = (v * texW + u) * 4;

        const r = Math.min(255, Math.round(tex[tOff] * cylLight));
        const g = Math.min(255, Math.round(tex[tOff + 1] * cylLight));
        const b = Math.min(255, Math.round(tex[tOff + 2] * cylLight));
        blendPixel(out, x, y, r, g, b, Math.round(255 * edgeA));
      }
    }
  }

  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 100, effort: 5 })
    .toFile(path.join(outDir, outFile));
}

/**
 * Renders two crisp, 100% unfaded overlapping angled 3D Tiles/Cards (Avito style!)
 * textured directly from two real catalog photos (e.g. Wood Slats + 3D Pink Foam Brick, or Waterfall Mural + Turf)
 */
async function createLayeredCardsCutout(backSpec, frontSpec, outFile) {
  const backTex = await loadTexturePatch(backSpec.file, 200, 200, backSpec.crop);
  const frontTex = await loadTexturePatch(frontSpec.file, 200, 200, frontSpec.crop);

  const out = Buffer.alloc(W * H * 4, 0);

  const drawCard = (tex, cx, cy, hw, hh, deg, frameRgb = [255, 255, 255]) => {
    const rad = (deg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const rCorner = 12;

    // Crisp soft drop-shadow behind card
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - (cx - 3);
        const dy = y - (cy + 5);
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const qx = Math.abs(lx) - (hw - rCorner);
        const qy = Math.abs(ly) - (hh - rCorner);
        const sd =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
          Math.min(Math.max(qx, qy), 0) -
          rCorner;
        if (sd < 7) {
          const t = Math.max(0, Math.min(1, (7 - sd) / 9));
          blendPixel(out, x, y, 15, 20, 28, Math.round(42 * t * t));
        }
      }
    }

    // Crisp 100%-opaque card surface
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const qx = Math.abs(lx) - (hw - rCorner);
        const qy = Math.abs(ly) - (hh - rCorner);
        const sd =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
          Math.min(Math.max(qx, qy), 0) -
          rCorner;

        if (sd <= 0.8) {
          const edgeA = sd < -0.7 ? 1 : (0.8 - sd) / 1.5;
          const u = Math.min(199, Math.max(0, Math.round(((lx + hw) / (2 * hw)) * 199)));
          const v = Math.min(199, Math.max(0, Math.round(((ly + hh) / (2 * hh)) * 199)));
          const tOff = (v * 200 + u) * 4;
          const isBevel = sd > -3.0;
          const r = isBevel ? frameRgb[0] : tex[tOff];
          const g = isBevel ? frameRgb[1] : tex[tOff + 1];
          const b = isBevel ? frameRgb[2] : tex[tOff + 2];
          blendPixel(out, x, y, r, g, b, Math.round(255 * edgeA));
        }
      }
    }
  };

  drawCard(backTex, 170, 108, 54, 68, -11, [255, 255, 255]);
  drawCard(frontTex, 220, 126, 56, 66, 6, [255, 255, 255]);

  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 100, effort: 5 })
    .toFile(path.join(outDir, outFile));
}

function blendPixel(buf, x, y, sr, sg, sb, sa) {
  if (sa <= 0 || x < 0 || x >= W || y < 0 || y >= H) return;
  const off = (y * W + x) * 4;
  const da = buf[off + 3] / 255;
  const a = sa / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0) return;
  buf[off] = Math.round((sr * a + buf[off] * da * (1 - a)) / outA);
  buf[off + 1] = Math.round((sg * a + buf[off + 1] * da * (1 - a)) / outA);
  buf[off + 2] = Math.round((sb * a + buf[off + 2] * da * (1 - a)) / outA);
  buf[off + 3] = Math.round(outA * 255);
}

// 1. All Items: Smart Electric Baby Swing (207.jpeg — crop top border line & right inset so exterior flood-fill wraps 360°!)
await createStudioFloodCutout("207.jpeg", "tile-all.webp", {
  cropTop: 0.04,
  cropRight: 0.31,
  cropBottom: 0.03,
  bgTolerance: 30,
  scale: 0.94,
  padBottom: 4,
});

// 2. Bikes & Ride-Ons: 4x4 Black & Orange Electric Jeep (186.jpeg — 100% unfaded crisp studio cutout!)
await createStudioFloodCutout("186.jpeg", "tile-bikes.webp", {
  cropTop: 0.06,
  bgTolerance: 26,
  scale: 0.96,
});

// 3. Baby Clothing: 5-Pack Colorful Pastel Bodysuits (22.jpeg — exterior flood-fill keeps white bodysuits 100% solid white!)
await createStudioFloodCutout("22.jpeg", "tile-clothing.webp", {
  bgTolerance: 20,
  scale: 0.95,
});

// 4. Kids Wallpapers: Crisp 100%-unfaded 3D Wallpaper Roll + Sheet from Paw Patrol Blue Cartoon Wallpaper (36.jpeg)
await createWallpaperRollCutout(
  "36.jpeg",
  "tile-kids-wp.webp",
  { left: 0.18, top: 0.05, width: 0.70, height: 0.40 },
  [240, 246, 255]
);

// 5. Caps, Bibs & Bath: Ribbon-Wrapped Sky-Blue Bear & White Bath Towels (135.jpeg — exterior flood-fill keeps white towel 100% solid!)
await createStudioFloodCutout("135.jpeg", "tile-bath.webp", {
  cropTop: 0.09,
  cropBottom: 0.08,
  cropRight: 0.06,
  bgTolerance: 18,
  scale: 0.95,
});

// 6. 3D Bricks & Slats: Crisp 100%-unfaded layered Walnut Wood Slats (98.jpeg) + 3D Pink Cushion Brick Tile (89.jpeg)
await createLayeredCardsCutout(
  { file: "98.jpeg", crop: { left: 0.08, top: 0.04, width: 0.84, height: 0.52 } },
  { file: "89.jpeg", crop: { left: 0.53, top: 0.63, width: 0.43, height: 0.34 } },
  "tile-foam.webp"
);

// 7. Baby Gear & Feeding: Emerald Green 3-in-1 Baby Activity Walker (203.jpeg — 100% unfaded crisp studio cutout!)
await createStudioFloodCutout("203.jpeg", "tile-gear.webp", {
  bgTolerance: 24,
  scale: 0.96,
});

// 8. Swaddles & Bedding: Sunnozy 3-Pc Teddy & Muslin Swaddle Gift Box (117.jpeg — exterior flood-fill keeps cream box 100% solid!)
await createStudioFloodCutout("117.jpeg", "tile-bedding.webp", {
  cropTop: 0.08,
  cropBottom: 0.11,
  cropLeft: 0.16,
  cropRight: 0.16,
  bgTolerance: 26,
  scale: 0.94,
  padBottom: 4,
});

// 9. 3D Luxury Rolls: Crisp 100%-unfaded 3D Luxury Wallpaper Roll + Sheet from Emerald & Gold Art-Deco Wallpaper (48.jpeg)
await createWallpaperRollCutout(
  "48.jpeg",
  "tile-luxury-wp.webp",
  { left: 0.14, top: 0.15, width: 0.60, height: 0.42 },
  [248, 240, 220]
);

// 10. Murals & Turf: Crisp 100%-unfaded layered 3D Waterfall Mural (66.jpeg) + Lush 3D Green Turf Hedge (113.jpeg)
await createLayeredCardsCutout(
  { file: "66.jpeg", crop: { left: 0.08, top: 0.16, width: 0.76, height: 0.54 } },
  { file: "113.jpeg", crop: { left: 0.14, top: 0.18, width: 0.72, height: 0.64 } },
  "tile-turf.webp"
);

console.log("All 10 crisp, unfaded Avito-style tiles generated!");

if (process.argv[2]) {
  const previewOut = process.argv[2];
  const previewTiles = [
    ["All Items", "tile-all.webp"],
    ["Bikes & Ride-Ons", "tile-bikes.webp"],
    ["Baby Clothing", "tile-clothing.webp"],
    ["Kids Wallpapers", "tile-kids-wp.webp"],
    ["Caps, Bibs & Bath", "tile-bath.webp"],
    ["3D Bricks & Slats", "tile-foam.webp"],
    ["Baby Gear & Feeding", "tile-gear.webp"],
    ["Swaddles & Bedding", "tile-bedding.webp"],
    ["3D Luxury Rolls", "tile-luxury-wp.webp"],
    ["Murals & Turf", "tile-turf.webp"],
  ];
  const tileW = 240, tileH = 98, gap = 12, pad = 16;
  const composites = [];
  for (let i = 0; i < previewTiles.length; i++) {
    const [label, file] = previewTiles[i];
    const col = i % 5, row = Math.floor(i / 5);
    const x = pad + col * (tileW + gap), y = pad + row * (tileH + gap);
    composites.push({
      input: Buffer.from(
        `<svg width="${tileW}" height="${tileH}" xmlns="http://www.w3.org/2000/svg"><rect width="${tileW}" height="${tileH}" rx="16" fill="#F2F1F0"/><text x="14" y="28" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#000000">${label.replace("&", "&amp;")}</text></svg>`
      ),
      left: x,
      top: y,
    });
    const imgBuf = await sharp(path.join(outDir, file))
      .resize(Math.round(tileW * 0.62), Math.round(tileH * 0.94), {
        fit: "contain",
        position: "right bottom",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .toBuffer();
    composites.push({
      input: imgBuf,
      left: x + tileW - Math.round(tileW * 0.62),
      top: y + tileH - Math.round(tileH * 0.94),
    });
  }
  await sharp({
    create: {
      width: pad * 2 + 5 * tileW + 4 * gap,
      height: pad * 2 + 2 * tileH + gap,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composites)
    .jpeg({ quality: 95 })
    .toFile(previewOut);
  console.log("Preview written to", previewOut);
}
