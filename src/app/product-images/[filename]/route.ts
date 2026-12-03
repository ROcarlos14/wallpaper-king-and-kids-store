import fs from "fs/promises";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

const PRODUCT_IMAGES_DIR = path.join(process.cwd(), "product images");
const DEFAULT_CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "wk-image-cache")
  : path.join(process.cwd(), ".image-cache");

async function resolveWritableCacheDir(): Promise<string | null> {
  try {
    await fs.mkdir(DEFAULT_CACHE_DIR, { recursive: true });
    return DEFAULT_CACHE_DIR;
  } catch {
    try {
      const tmpFallback = path.join(os.tmpdir(), "wk-image-cache");
      await fs.mkdir(tmpFallback, { recursive: true });
      return tmpFallback;
    } catch {
      return null;
    }
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const decoded = decodeURIComponent(filename);
    const safeName = path.basename(decoded);

    if (!safeName || safeName !== decoded || safeName.startsWith(".")) {
      return new NextResponse("Invalid filename", { status: 400 });
    }

    const srcPath = path.join(PRODUCT_IMAGES_DIR, safeName);
    const stat = await fs.stat(srcPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return new NextResponse("Image not found", { status: 404 });
    }

    const widthParam = Number(new URL(req.url).searchParams.get("w") || 900);
    const targetWidth = Math.min(1400, Math.max(240, Number.isFinite(widthParam) ? widthParam : 900));

    const cacheDir = await resolveWritableCacheDir();
    const cacheKey = `${safeName.replace(/[^a-zA-Z0-9._-]/g, "_")}_w${targetWidth}_${Math.trunc(stat.mtimeMs)}.webp`;
    const cachePath = cacheDir ? path.join(cacheDir, cacheKey) : null;

    const cached: Buffer | null = cachePath
      ? await fs.readFile(cachePath).catch(() => null)
      : null;
    let finalBuffer: Buffer;
    if (cached) {
      finalBuffer = cached;
    } else {
      const rawBuffer = await fs.readFile(srcPath);
      finalBuffer = await sharp(rawBuffer)
        .rotate()
        .resize({ width: targetWidth, withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 })
        .toBuffer();
      if (cachePath) {
        await fs.writeFile(cachePath, finalBuffer).catch(() => {});
      }
    }

    return new NextResponse(new Uint8Array(finalBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("Error serving product image:", err);
    return new NextResponse("Error processing image", { status: 500 });
  }
}
