import { cookies } from "next/headers";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { listMaps } from "@/data/maps";
import { AppSidebar } from "@/features/shell/app-sidebar";
import { groupByDate } from "@/features/shell/group-by-date";
import { requireUser } from "@/lib/auth";

const WIDTHS = {
  "--sidebar-width": "260px",
  "--sidebar-width-icon": "52px",
} as React.CSSProperties;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [maps, cookieStore] = await Promise.all([listMaps(user), cookies()]);
  const groups = groupByDate(maps, new Date()).map(({ label, items }) => ({
    label,
    items: items.map(({ id, title }) => ({ id, title })),
  }));

  return (
    <SidebarProvider
      style={WIDTHS}
      defaultOpen={cookieStore.get("sidebar_state")?.value !== "false"}
      className="h-svh"
    >
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-lg bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:outline-2 focus:outline-ring"
      >
        Ir para o conteúdo
      </a>
      <AppSidebar groups={groups} email={user.email} />
      <SidebarInset
        id="conteudo"
        tabIndex={-1}
        className="min-w-0 overflow-hidden outline-none"
      >
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
