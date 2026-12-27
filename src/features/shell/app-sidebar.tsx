"use client";

import {
  CaretUpDownIcon,
  MagnifyingGlassIcon,
  NotePencilIcon,
  ShieldCheckIcon,
  SignOutIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { signOut } from "@/features/auth/actions";

type Item = { id: string; title: string };
type Props = { groups: { label: string; items: Item[] }[]; email: string };

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function AppSidebar({ groups, email }: Props) {
  const [query, setQuery] = useState("");
  const [leaving, startLeaving] = useTransition();
  const { setOpen, setOpenMobile, isMobile } = useSidebar();
  const pathname = usePathname();
  const search = useRef<HTMLInputElement>(null);

  const wanted = normalize(query.trim());
  const found = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((m) => normalize(m.title).includes(wanted)),
    }))
    .filter((group) => group.items.length > 0);
  const closeDrawer = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-9 items-center justify-between">
          <span
            translate="no"
            className="px-2 font-semibold group-data-[collapsible=icon]:hidden"
          >
            MapAI
          </span>
          {isMobile ? null : <SidebarTrigger />}
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Novo mapa"
              render={<Link href="/" onClick={closeDrawer} />}
            >
              <NotePencilIcon aria-hidden />
              <span>Novo mapa</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="hidden group-data-[collapsible=icon]:block">
            <SidebarMenuButton
              tooltip="Buscar mapa"
              onClick={() => {
                setOpen(true);
                requestAnimationFrame(() => search.current?.focus());
              }}
            >
              <MagnifyingGlassIcon aria-hidden />
              <span>Buscar mapa</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarInput
          ref={search}
          type="search"
          name="busca"
          autoComplete="off"
          aria-label="Buscar mapa"
          placeholder="Buscar mapa…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="group-data-[collapsible=icon]:hidden"
        />
      </SidebarHeader>

      <SidebarContent className="overscroll-contain group-data-[collapsible=icon]:hidden">
        <nav aria-label="Seus mapas">
          {found.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((map) => {
                    const active = pathname === `/m/${map.id}`;
                    return (
                      <SidebarMenuItem key={map.id}>
                        <SidebarMenuButton
                          isActive={active}
                          render={
                            <Link
                              href={`/m/${map.id}`}
                              prefetch={false}
                              aria-current={active ? "page" : undefined}
                              onClick={closeDrawer}
                            />
                          }
                        >
                          <span>{map.title}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
        <output className="block px-4 text-muted-foreground text-sm">
          {found.length > 0
            ? null
            : wanted
              ? "Nenhum mapa com esse nome. Tente outra palavra."
              : "Seus mapas aparecem aqui."}
        </output>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<SidebarMenuButton aria-label={`Conta: ${email}`} />}
              >
                <UserCircleIcon aria-hidden />
                <span className="min-w-0 flex-1 truncate">{email}</span>
                <CaretUpDownIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" className="min-w-48">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    render={
                      <Link href="/account/security" onClick={closeDrawer} />
                    }
                  >
                    <ShieldCheckIcon aria-hidden />
                    Segurança da conta
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={leaving}
                    onClick={() => startLeaving(() => signOut())}
                  >
                    <SignOutIcon aria-hidden />
                    Sair
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
