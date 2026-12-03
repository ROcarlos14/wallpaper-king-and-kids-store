import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { deleteProductRecord, updateProductRecord } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await context.params;
    const patch = await req.json();
    const updated = await updateProductRecord(decodeURIComponent(id), patch);
    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    revalidatePath("/");
    revalidatePath("/admin");
    return NextResponse.json({ product: updated });
  } catch (err) {
    console.error("Update product error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await context.params;
    const cleanId = decodeURIComponent(id);
    const deleted = await deleteProductRecord(cleanId);
    if (!deleted) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    revalidatePath("/");
    revalidatePath("/admin");
    return NextResponse.json({ deleted: true, id: cleanId });
  } catch (err) {
    console.error("Delete product error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete product" },
      { status: 500 }
    );
  }
}
