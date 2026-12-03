import React from "react";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { isServerComponentAdminAuthorized } from "@/lib/admin-auth";
import { listAllOrders, listCatalogData } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const isAuthorized = await isServerComponentAdminAuthorized();
  const usingDefaultPasscode = !process.env.ADMIN_PASSCODE?.trim();

  if (!isAuthorized) {
    return (
      <AdminDashboardClient
        initialAuthenticated={false}
        usingDefaultPasscode={usingDefaultPasscode}
        initialCategories={[]}
        initialProducts={[]}
        initialOrders={[]}
        dbEngine="PostgreSQL"
      />
    );
  }

  const [{ categories, products, engine }, orders] = await Promise.all([
    listCatalogData({ includeInactiveCategories: true }),
    listAllOrders(),
  ]);

  return (
    <AdminDashboardClient
      initialAuthenticated={true}
      usingDefaultPasscode={usingDefaultPasscode}
      initialCategories={categories}
      initialProducts={products}
      initialOrders={orders}
      dbEngine={engine}
    />
  );
}
