import { Store } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME } from '../sidebar/chrome/sidebar-nav-controls'

export function ArcanSidebarEntry(): React.JSX.Element {
  const activa = useAppStore((s) => s.activeView === 'arcan')
  const abrir = useAppStore((s) => s.openArcanPage)
  return (
    <button
      type="button"
      onClick={abrir}
      aria-current={activa ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors',
        activa
          ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
          : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
      )}
    >
      <Store
        className={cn('size-4 shrink-0', !activa && SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME)}
        strokeWidth={activa ? 2.25 : 1.75}
      />
      <span className="flex-1">Clientes</span>
    </button>
  )
}
