import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { listCatalogData } from "@/lib/db";

export const dynamic = "force-dynamic";

const PRODUCT_IMAGES_DIR = path.join(process.cwd(), "product images");
const UPLOADED_DIR = path.join(process.cwd(), "public", "uploads", "compressed");

export async function GET(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { products } = await listCatalogData({ includeInactiveCategories: true });
  const usedUrls = new Set<string>();
  for (const p of products) {
    for (const img of p.images) {
      usedUrls.add(img);
    }
  }

  const folderFiles = await fs.readdir(PRODUCT_IMAGES_DIR).catch(() => [] as string[]);
  const sortedFolder = folderFiles
    .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
    .sort((a, b) => {
      const na = parseInt(a, 10);
      const nb = parseInt(b, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });

  const uploadedFiles = await fs.readdir(UPLOADED_DIR).catch(() => [] as string[]);
  const sortedUploaded = uploadedFiles
    .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
    .sort((a, b) => b.localeCompare(a));

  const items = [
    ...sortedUploaded.map((name) => {
      const url = `/uploads/compressed/${name}`;
      return {
        name,
        url,
        source: "uploaded" as const,
        isAssigned: usedUrls.has(url),
      };
    }),
    ...sortedFolder.map((name) => {
      const url = `/product-images/${encodeURIComponent(name)}`;
      return {
        name,
        url,
        source: "folder" as const,
        isAssigned: usedUrls.has(url) || usedUrls.has(`/product-images/${name}`),
      };
    }),
  ];

  return NextResponse.json({
    images: items,
    totalCount: items.length,
    unassignedCount: items.filter((i) => !i.isAssigned).length,
  });
}

export async function POST(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files") as File[];
    const singleFile = formData.get("file") as File | null;
    const toProcess = files.length > 0 ? files : singleFile ? [singleFile] : [];

    if (toProcess.length === 0) {
      return NextResponse.json({ error: "No image files uploaded" }, { status: 400 });
    }

    const uploadedUrls: string[] = [];
    let writableDisk = true;
    try {
      await fs.mkdir(PRODUCT_IMAGES_DIR, { recursive: true });
    } catch {
      writableDisk = false;
    }

    for (const file of toProcess) {
      const buf = Buffer.from(await file.arrayBuffer());
      const cleanBase = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "-")
        .slice(0, 40);
      const outName = `${cleanBase || "product"}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 5)}.webp`;

      const outBuffer = await sharp(buf)
        .rotate()
        .resize({ width: 1080, withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toBuffer();

      if (writableDisk) {
        try {
          await fs.writeFile(path.join(PRODUCT_IMAGES_DIR, outName), outBuffer);
          uploadedUrls.push(`/product-images/${encodeURIComponent(outName)}`);
          continue;
        } catch {
          writableDisk = false;
        }
      }

      // Serverless read-only filesystem fallback: persist compressed WebP directly in PostgreSQL
      const compactBuffer = await sharp(buf)
        .rotate()
        .resize({ width: 840, withoutEnlargement: true })
        .webp({ quality: 78, effort: 4 })
        .toBuffer();
      uploadedUrls.push(`data:image/webp;base64,${compactBuffer.toString("base64")}`);
    }

    return NextResponse.json({ urls: uploadedUrls }, { status: 201 });
  } catch (err) {
    console.error("Admin image upload error:", err);
    return NextResponse.json({ error: "Failed to process uploaded image" }, { status: 400 });
  }
}
