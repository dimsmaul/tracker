import {
  Activity,
  Bot,
  CalendarDays,
  ChartColumn,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  ScrollText,
  Users,
} from 'lucide-react'
import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { toast } from 'sonner'
import { HeaderSlot, PersonAvatar } from '@/components/shared'
import { ThemeItems } from '@/components/theme'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { errorMessage, post } from '@/lib/api'
import { filterQuery, withFilters } from '@/lib/filters'
import { client, useSave } from '@/lib/queries'

const NAV = [
  { label: null, items: [['/', 'Dashboard', LayoutDashboard]] },
  {
    label: 'Usage',
    items: [
      ['/reports/accounts', 'By account', ChartColumn],
      ['/reports/daily', 'Daily by person', CalendarDays],
      ['/sessions', 'Sessions', MessagesSquare],
    ],
  },
  {
    label: 'Setup',
    items: [
      ['/accounts', 'AI accounts', Bot],
      ['/people', 'People & laptops', Users],
    ],
  },
  { label: 'Security', items: [['/audit', 'Audit log', ScrollText]] },
] as const

function NavUser({ admin }: { admin: string }) {
  const { isMobile } = useSidebar()
  const [open, setOpen] = useState(false)
  const logout = useSave(async () => {
    try {
      await post('/api/logout')
    } catch (error) {
      toast.error(errorMessage(error))
      return
    }
    client.clear()
    window.location.assign('/login')
  })
  const who = (
    <>
      <PersonAvatar name={admin} className="size-8 rounded-lg" />
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{admin}</span>
        <span className="truncate text-xs text-muted-foreground">Administrator</span>
      </div>
    </>
  )
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent" aria-label="Account menu">
              {who}
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5">{who}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs">Theme</DropdownMenuLabel>
            <ThemeItems />
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={logout.isPending} onSelect={() => logout.mutate()}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function AppSidebar({ admin }: { admin: string }) {
  const { pathname, search } = useLocation()
  const { setOpenMobile } = useSidebar()
  const query = filterQuery(new URLSearchParams(search))
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile])
  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <div className="flex h-12 items-center gap-2 px-2 group-data-[collapsible=icon]:px-0">
          <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Activity className="size-4" />
          </span>
          <span className="truncate text-base font-semibold group-data-[collapsible=icon]:hidden">AI Usage Tracker</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => (
          <SidebarGroup key={group.items[0][0]}>
            {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(([path, label, Icon]) => {
                  const active = pathname === path || (path === '/sessions' && pathname.startsWith('/sessions/'))
                  return (
                    <SidebarMenuItem key={path}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}>
                        <Link to={group.label === 'Usage' ? withFilters(path, query) : path} aria-current={active ? 'page' : undefined}>
                          <Icon />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser admin={admin} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

function Crumbs() {
  const { pathname } = useLocation()
  const detail = pathname.startsWith('/sessions/')
  const path = detail ? '/sessions' : pathname
  const group = NAV.find((entry) => entry.items.some(([to]) => to === path))
  const page = group?.items.find(([to]) => to === path)?.[1] ?? ''
  const trail = [
    group?.label && <span>{group.label}</span>,
    detail && (
      <BreadcrumbLink asChild>
        <Link to="/sessions">{page}</Link>
      </BreadcrumbLink>
    ),
  ].filter(Boolean)
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {trail.map((item, index) => (
          <Fragment key={index}>
            <BreadcrumbItem className="hidden md:block">{item}</BreadcrumbItem>
            <BreadcrumbSeparator className="hidden md:block" />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <h1 aria-current="page" className="truncate font-medium text-foreground">
            {detail ? 'Session detail' : page}
          </h1>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

export default function Layout({ admin }: { admin: string | null }) {
  const location = useLocation()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  if (!admin) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return (
    <SidebarProvider
      defaultOpen={!document.cookie.includes('sidebar_state=false')}
      style={{ '--sidebar-width': 'calc(var(--spacing) * 64)', '--header-height': 'calc(var(--spacing) * 14)' } as CSSProperties}>
      <AppSidebar admin={admin} />
      <SidebarInset className="min-w-0">
        <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b px-4 lg:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <Crumbs />
          <div ref={setSlot} className="ml-auto flex shrink-0 items-center gap-2" />
        </header>
        <HeaderSlot value={slot}>
          <div className="@container/main flex min-w-0 flex-1 flex-col p-4 lg:px-6">
            <div className="mx-auto flex w-full max-w-[100rem] flex-col gap-4">
              <Outlet />
            </div>
          </div>
        </HeaderSlot>
      </SidebarInset>
    </SidebarProvider>
  )
}
