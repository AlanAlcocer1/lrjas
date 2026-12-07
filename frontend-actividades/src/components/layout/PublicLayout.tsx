import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';

export function PublicLayout() {
  const wide = useLocation().pathname.startsWith('/torneos');
  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
      isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    );
  return (
    <div className="min-h-dvh gradient-mesh flex flex-col">
      <header className="sticky top-0 z-20 glass px-4 py-3 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 min-w-0">
          <Logo variant="isotipo" className="h-8 w-8" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">LRJAS Actividades</p>
            <p className="text-[11px] text-muted-foreground">Calendario de actividades</p>
          </div>
        </Link>
        <nav className="flex gap-1" aria-label="Secciones públicas">
          <NavLink to="/" end className={navClass}>
            Agenda
          </NavLink>
          <NavLink to="/torneos" className={navClass}>
            Torneos
          </NavLink>
        </nav>
      </header>
      <main className={cn('flex-1 px-4 py-6 w-full mx-auto min-w-0', wide ? 'max-w-6xl' : 'max-w-3xl')}>
        <Outlet />
      </main>
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">
        Lugar de Reunión JAS · Mérida
      </footer>
    </div>
  );
}
