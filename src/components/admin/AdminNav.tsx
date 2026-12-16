import { Link, useRouterState } from "@tanstack/react-router";
import { FilePlus2, Gauge, Inbox, Mail, Package, Settings, ShoppingCart, Upload, Users } from "lucide-react";

const groups = [
  {
    label: "Sales",
    items: [
      { title: "Command Center", to: "/admin/revenue", icon: Gauge, exact: false },
      { title: "Prospects", to: "/admin/prospects", icon: Users, exact: false },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Quote queue", to: "/admin", icon: Inbox, exact: true },
      { title: "Messages", to: "/admin/messages", icon: Mail, exact: false },
      { title: "Package orders", to: "/admin/orders", icon: ShoppingCart, exact: false },
      { title: "New invoice", to: "/admin/invoices/new", icon: FilePlus2, exact: false },
      { title: "Import project", to: "/admin/import", icon: Upload, exact: false },
    ],
  },
  {
    label: "Commercial",
    items: [{ title: "Packages & pricing", to: "/admin/packages", icon: Package, exact: false }],
  },
  {
    label: "System",
    items: [{ title: "Settings", to: "/admin/settings", icon: Settings, exact: false }],
  },
] as const;

/** Team-portal section menu: a sticky side column on desktop, a scrollable strip on phones. */
export function AdminNav() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const isActive = (to: string, exact: boolean) =>
    exact ? path === to || path.startsWith("/admin/quotes") : path.startsWith(to);

  return (
    <nav
      aria-label="Team portal"
      className="border-b border-border bg-background md:sticky md:top-20 md:h-fit md:w-56 md:shrink-0 md:border-b-0 md:border-r md:pr-4"
    >
      <div className="flex gap-6 overflow-x-auto px-4 py-3 md:flex-col md:gap-5 md:px-0 md:py-6">
        {groups.map((group) => (
          <div key={group.label} className="shrink-0">
            <p className="hidden px-3 pb-1.5 text-xs font-medium uppercase tracking-wide text-slate md:block">
              {group.label}
            </p>
            <ul className="flex gap-1 md:flex-col">
              {group.items.map((item) => {
                const active = isActive(item.to, item.exact);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${
                        active
                          ? "bg-accent font-medium text-accent-foreground"
                          : "text-slate hover:bg-surface hover:text-foreground"
                      }`}
                    >
                      <item.icon className="size-4 shrink-0" aria-hidden />
                      <span>{item.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
