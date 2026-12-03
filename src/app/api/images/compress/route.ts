import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const formatRaw = String(formData.get("format") || "webp").toLowerCase();
    const targetFormat: "webp" | "avif" = formatRaw === "avif" ? "avif" : "webp";
    const maxWidth = Math.min(1200, Math.max(320, Number(formData.get("maxWidth") || 800)));

    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const originalBytes = inputBuffer.byteLength;

    let pipeline = sharp(inputBuffer).rotate().resize({
      width: maxWidth,
      withoutEnlargement: true,
    });

    if (targetFormat === "avif") {
      pipeline = pipeline.avif({ quality: 60, effort: 4 });
    } else {
      pipeline = pipeline.webp({ quality: 76, effort: 4 });
    }

    const { data: outBuffer, info } = await pipeline.toBuffer({ resolveWithObject: true });
    const compressedBytes = outBuffer.byteLength;
    const savingsPercent =
      originalBytes > 0
        ? Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1))
        : 0;

    const outDir = path.join(process.cwd(), "public", "uploads", "compressed");
    await fs.mkdir(outDir, { recursive: true });

    const safeBase = file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 36);
    const outFilename = `${safeBase || "item"}-${Date.now()}.${targetFormat}`;
    await fs.writeFile(path.join(outDir, outFilename), outBuffer);

    const publicUrl = `/uploads/compressed/${outFilename}`;

    try {
      const db = await getDb();
      await db.query(
        `INSERT INTO compressed_assets
          (id, filename, format, width, height, original_bytes, compressed_bytes, savings_percent, public_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          `img_${Date.now()}`,
          outFilename,
          targetFormat,
          info.width,
          info.height,
          originalBytes,
          compressedBytes,
          Math.max(0, savingsPercent),
          publicUrl,
        ]
      );
    } catch {
      // Non-fatal if DB log fails
    }

    return NextResponse.json({
      filename: outFilename,
      format: targetFormat.toUpperCase(),
      width: info.width,
      height: info.height,
      originalKb: Number((originalBytes / 1024).toFixed(1)),
      compressedKb: Number((compressedBytes / 1024).toFixed(1)),
      savingsPercent: Math.max(0, savingsPercent),
      publicUrl,
    });
  } catch (err) {
    console.error("Image compression error:", err);
    return NextResponse.json(
      { error: "Unsupported image file or compression error" },
      { status: 400 }
    );
  }
}
