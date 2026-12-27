import { NotePencilIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";

/** No celular a lateral é gaveta, então “Novo mapa” fica também aqui. */
export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-1 px-2">
      <SidebarTrigger className="md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-1 px-1">
        {children}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        nativeButton={false}
        render={<Link href="/" aria-label="Novo mapa" />}
      >
        <NotePencilIcon aria-hidden />
      </Button>
    </header>
  );
}
