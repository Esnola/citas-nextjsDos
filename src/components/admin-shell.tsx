"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Users, CalendarOff, Settings, MessagesSquare, FileText, History, MessageCircle, ArrowUpRight } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { useRememberScroll } from "@/components/use-remember-scroll";

const navigation = [
  { href: "/admin", label: "Agenda", icon: CalendarDays },
  { href: "/admin/pacientes", label: "Pacientes", icon: Users },
  { href: "/admin/festivos", label: "Añadir festivo", icon: CalendarOff },
  { href: "/admin/configuracion", label: "Configuración", icon: Settings },
  { href: "/admin/plantillas", label: "Plantillas", icon: FileText },
  { href: "/admin/conversaciones", label: "Conversaciones", icon: MessagesSquare },
  { href: "/admin/notificaciones", label: "Notificaciones", icon: History },
  { href: "/admin/whatsapp", label: "Actividad WhatsApp", icon: MessageCircle },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useRememberScroll(pathname);
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link href="/admin" className="admin-brand"><span className="admin-brand-icon"><CalendarDays size={24} aria-hidden/></span><span>Citas<small>Panel de gestión</small></span></Link>
      <p className="admin-nav-label">Administración</p>
      <nav className="admin-navigation" aria-label="Secciones de administración">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return <Link key={href} href={href} aria-current={active ? "page" : undefined}><Icon size={19} aria-hidden/>{label}</Link>;
        })}
      </nav>
      <div className="admin-sidebar-footer">
        <Link href="/" className="admin-public-link">Ver página de reservas<ArrowUpRight size={16} aria-hidden/></Link>
        <SignOutButton/>
      </div>
    </aside>
    <div className="admin-content">
      <div className="admin-page">{children}</div>
    </div>
  </div>;
}
