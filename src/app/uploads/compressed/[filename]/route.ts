import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

const CONTENT_TYPE_MAP: Record<string, string> = {
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  if (
    typeof filename !== "string" ||
    !filename ||
    filename === "." ||
    filename === ".." ||
    !FILENAME_REGEX.test(filename) ||
    path.basename(filename) !== filename
  ) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = CONTENT_TYPE_MAP[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported image extension" }, { status: 400 });
  }

  const compressedDir = path.resolve(process.cwd(), "public", "uploads", "compressed");
  const resolvedPath = path.resolve(compressedDir, filename);
  const relative = path.relative(compressedDir, resolvedPath);

  if (
    !relative ||
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    !resolvedPath.startsWith(compressedDir + path.sep)
  ) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  try {
    const stat = await fs.lstat(resolvedPath);
    if (!stat.isFile()) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const fileBuffer = await fs.readFile(resolvedPath);
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to read image" }, { status: 500 });
  }
}
