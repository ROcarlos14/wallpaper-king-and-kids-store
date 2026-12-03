import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { deleteCategoryRecord, updateCategoryRecord } from "@/lib/db";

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
    const updated = await updateCategoryRecord(id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    revalidatePath("/");
    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error("Update category error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update category" },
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
  const { id } = await context.params;
  const result = await deleteCategoryRecord(id);
  if (!result.deleted) {
    return NextResponse.json({ error: result.reason || "Cannot delete category" }, { status: 400 });
  }
  revalidatePath("/");
  return NextResponse.json({ deleted: true, id });
}
