import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { AdminNav } from "@/components/admin/AdminNav";
import { getAdminStatus } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  const status = useServerFn(getAdminStatus);
  const access = useQuery({ queryKey: ["admin-status"], queryFn: () => status({ data: {} }) });
  // Non-team accounts see only the page's own "no access" message, never the menu.
  if (!access.data?.isAdmin) return <Outlet />;
  return (
    <div className="mx-auto flex w-full max-w-[96rem] flex-col md:flex-row md:gap-2 md:px-6">
      <AdminNav />
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
