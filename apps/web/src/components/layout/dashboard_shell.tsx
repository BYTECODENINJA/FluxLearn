"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BedDouble,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CircleUser,
  ClipboardCheck,
  FileClock,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Library,
  LogOut,
  Menu,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  X,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  Briefcase,
  type LucideIcon,
} from "lucide-react";
import type { Permision } from "@fluxlearn/types/Permission";
import { LogoMark } from "@/components/brand/logo_mark";
import { NotificationBell } from "@/components/layout/notification_bell";
import { ThemeToggle } from "@/components/theme_togle";
import { LogoutDialog } from "@/components/auth/logout_dialog";
import { useAuth } from "@/providers/auth_provider";
import {
  SampleDataButton,
  SampleModeProvider,
  useSampleMode,
} from "@/providers/sample_mode";
import { userCan, userCanAny, type AuthUser } from "@/lib/permissions";
import { useUiStore } from "@/stores/ui_store";
import { useMyLinks, type Links, type MemberLink } from "@/lib/me_data";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown_menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface DashItem {
  label: string;
  href: Route;
  icon: LucideIcon;
  exact?: boolean;
  permission?: Permision;
  anyOf?: readonly Permision[];
  links?: readonly MemberLink[];
}

export interface DashGroup {
  label: string;
  items: DashItem[];
}

const APP_GROUPS: DashGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/app" as Route, icon: Home, exact: true },
      {
        label: "Reports",
        href: "/app/reports" as Route,
        icon: BarChart3,
        anyOf: ["attendance:read:all", "fee:read:tenant", "grade:read:all"],
      },
    ],
  },
  {
    label: "My school",
    items: [
      {
        label: "My classes",
        href: "/app/my/classes" as Route,
        icon: GraduationCap,
        links: ["teacher"],
      },
      {
        label: "My children",
        href: "/app/children" as Route,
        icon: Heart,
        links: ["parent"],
      },
      {
        label: "My attendance",
        href: "/app/my/attendance" as Route,
        icon: CalendarCheck,
        links: ["student", "teacher", "staff"],
      },
      {
        label: "My grades",
        href: "/app/my/grades" as Route,
        icon: TrendingUp,
        links: ["student"],
      },
      {
        label: "My fees",
        href: "/app/my/fees" as Route,
        icon: Wallet,
        links: ["student"],
      },
      {
        label: "My payslips",
        href: "/app/my/payslips" as Route,
        icon: Banknote,
        permission: "salary:read:own",
        links: ["teacher", "staff"],
      },
    ],
  },
  {
    label: "School setup",
    items: [
      {
        label: "Academic years",
        href: "/app/academic-years" as Route,
        icon: CalendarRange,
        permission: "academic_year:read",
      },
      {
        label: "Subjects",
        href: "/app/subjects" as Route,
        icon: BookOpen,
        permission: "subject:read",
      },
      {
        label: "Classes & sections",
        href: "/app/classes" as Route,
        icon: GraduationCap,
        permission: "class:read",
      },
    ],
  },
  {
    label: "People",
    items: [
      {
        label: "Students",
        href: "/app/students" as Route,
        icon: Users,
        permission: "student:read",
      },
      {
        label: "Teachers",
        href: "/app/teachers" as Route,
        icon: UserCog,
        permission: "teacher:read",
      },
      {
        label: "Parents",
        href: "/app/parents" as Route,
        icon: Heart,
        permission: "parent:read",
      },
      {
        label: "Staff",
        href: "/app/staff" as Route,
        icon: Briefcase,
        permission: "staff:read",
      },
      {
        label: "Admissions",
        href: "/app/admissions" as Route,
        icon: UserPlus,
        permission: "admission:read",
      },
    ],
  },
  {
    label: "Daily",
    items: [
      {
        label: "Timetable",
        href: "/app/timetable" as Route,
        icon: CalendarDays,
        permission: "timetable:read",
      },
      {
        label: "Leave",
        href: "/app/leave" as Route,
        icon: Plane,
        anyOf: ["leave:request", "leave:read:all"],
      },
    ],
  },
  {
    label: "Attendance",
    items: [
      {
        label: "Student attendance",
        href: "/app/attendance" as Route,
        icon: ClipboardCheck,
        anyOf: ["attendance:read:all", "attendance:mark"],
      },
      {
        label: "Staff attendance",
        href: "/app/staff-attendance" as Route,
        icon: CalendarCheck,
        permission: "staff_attendance:read:all",
      },
    ],
  },
  {
    label: "Academics",
    items: [
      {
        label: "Exams",
        href: "/app/exams" as Route,
        icon: FileText,
        permission: "exam:read",
      },
      {
        label: "Gradebook",
        href: "/app/gradebook" as Route,
        icon: TrendingUp,
        anyOf: ["grade:read:all", "grade:enter"],
      },
      {
        label: "Remarks",
        href: "/app/remarks" as Route,
        icon: MessageSquare,
        anyOf: ["remark:read:all", "remark:create"],
      },
    ],
  },
  {
    label: "Facilities",
    items: [
      {
        label: "Library",
        href: "/app/library" as Route,
        icon: Library,
        permission: "library:read",
      },
      {
        label: "Transport",
        href: "/app/transport" as Route,
        icon: Bus,
        permission: "transport:read",
      },
      {
        label: "Hostel",
        href: "/app/hostel" as Route,
        icon: BedDouble,
        permission: "hostel:read",
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        label: "Fees",
        href: "/app/fees" as Route,
        icon: Wallet,
        permission: "fee:read:tenant",
      },
      {
        label: "Payroll",
        href: "/app/payroll" as Route,
        icon: Banknote,
        permission: "salary:read:all",
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        label: "Announcements",
        href: "/app/announcements" as Route,
        icon: Megaphone,
        permission: "notification:send:tenant",
      },
      {
        label: "Members & roles",
        href: "/app/members" as Route,
        icon: ShieldCheck,
        permission: "user:assign_role:tenant",
      },
      {
        label: "Audit log",
        href: "/app/audit-log" as Route,
        icon: FileClock,
        permission: "audit_log:read:tenant",
      },
      {
        label: "School settings",
        href: "/app/settings" as Route,
        icon: Settings,
        permission: "school:read:tenant",
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        label: "Notifications",
        href: "/app/notifications" as Route,
        icon: Bell,
      },
      { label: "My profile", href: "/app/profile" as Route, icon: CircleUser },
    ],
  },
];

const PLATFORM_GROUPS: DashGroup[] = [
  {
    label: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/platform" as Route,
        icon: Home,
        exact: true,
      },
    ],
  },
  {
    label: "Schools",
    items: [
      {
        label: "All schools",
        href: "/platform/schools" as Route,
        icon: Building2,
      },
      {
        label: "Approvals",
        href: "/platform/approvals" as Route,
        icon: ClipboardCheck,
      },
    ],
  },
  {
    label: "People",
    items: [{ label: "Users", href: "/platform/users" as Route, icon: Users }],
  },
  {
    label: "Activity",
    items: [
      {
        label: "Audit log",
        href: "/platform/audit-log" as Route,
        icon: FileClock,
      },
      {
        label: "Notifications",
        href: "/platform/notifications" as Route,
        icon: Bell,
      },
    ],
  },
];

export const WELCOME_GROUPS: DashGroup[] = [
  {
    label: "Welcome",
    items: [
      { label: "Get started", href: "/app" as Route, icon: Home, exact: true },
      { label: "My profile", href: "/app/profile" as Route, icon: CircleUser },
    ],
  },
];

function canSeeItem(
  user: AuthUser | null,
  item: DashItem,
  links: Links | null
): boolean {
  if (item.links && !(links && item.links.some((l) => links[l]))) return false;
  if (item.anyOf) return userCanAny(user, item.anyOf);
  if (item.permission) return userCan(user, item.permission);
  return true;
}

function visibleGroups(
  groups: DashGroup[],
  user: AuthUser | null,
  links: Links | null = null
): DashGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSeeItem(user, item, links)),
    }))
    .filter((group) => group.items.length > 0);
}

export function useNavGroups(): DashGroup[] {
  const { user } = useAuth();
  const { links } = useMyLinks();
  if (user?.role === "super_admin") return PLATFORM_GROUPS;
  if (user?.role === "user") return WELCOME_GROUPS;
  return visibleGroups(APP_GROUPS, user, links);
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { links } = useMyLinks();
  return (
    <DashboardShell
      groups={visibleGroups(APP_GROUPS, user, links)}
      eyebrow="School"
      showNotifications
      showSample
    >
      {children}
    </DashboardShell>
  );
}

export function PlatformFrame({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell groups={PLATFORM_GROUPS} eyebrow="Platform" showSample>
      {children}
    </DashboardShell>
  );
}

function isActive(pathname: string, item: DashItem): boolean {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function activeLabel(pathname: string, groups: DashGroup[]): string | null {
  for (const group of groups) {
    for (const item of group.items)
      if (isActive(pathname, item)) return item.label;
  }
  return null;
}

export function DashboardShell({
  groups,
  eyebrow,
  showNotifications,
  showSample,
  children,
}: {
  groups: DashGroup[];
  eyebrow: string;
  showNotifications?: boolean;
  showSample?: boolean;
  children: React.ReactNode;
}) {
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const slide = reduce
    ? { duration: 0 }
    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };
  const current = activeLabel(pathname, groups);
  const mobileOpen = drawerOn === pathname;
  const setMobileOpen = (value: boolean) =>
    setDrawerOn(value ? pathname : null);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  return (
    <SampleModeProvider>
      <div className="bg-muted/40 flex h-dvh overflow-hidden">
        <aside
          className={cn(
            "hidden shrink-0 flex-col transition-[width,padding] duration-200 ease-out motion-reduce:transition-none lg:flex",
            collapsed ? "w-16 p-2" : "w-64 p-3"
          )}
          aria-label="Dashboard"
        >
          <div className="bg-card flex min-h-0 flex-1 flex-col rounded-2xl border shadow-sm">
            <SidebarPanel
              groups={groups}
              eyebrow={eyebrow}
              collapsed={collapsed}
            />
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-3 lg:pl-0">
          <header className="bg-card flex h-14 shrink-0 items-center justify-between gap-3 rounded-2xl border px-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="border-border hover:bg-muted inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out lg:hidden"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="size-5" />
              </button>
              <button
                type="button"
                className="border-border text-muted-foreground hover:bg-muted hover:text-foreground hidden size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out lg:inline-flex"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-pressed={collapsed}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                onClick={toggleSidebar}
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" aria-hidden />
                ) : (
                  <PanelLeftClose className="size-4" aria-hidden />
                )}
              </button>
              <p className="min-w-0 truncate text-sm">
                <span className="text-muted-foreground">{eyebrow}</span>
                {current ? (
                  <>
                    <span className="text-muted-foreground px-1.5" aria-hidden>
                      /
                    </span>
                    <span className="font-medium">{current}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Link
                href="/"
                aria-label="Home"
                className="border-border text-muted-foreground hover:bg-muted hover:text-foreground hidden size-10 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out sm:inline-flex"
              >
                <Home className="size-4" aria-hidden />
              </Link>
              {showSample ? (
                <span className="hidden lg:inline-flex">
                  <SampleDataButton />
                </span>
              ) : null}
              {showNotifications ? (
                <span className="hidden lg:inline-flex">
                  <NotificationBell />
                </span>
              ) : null}
              <ThemeToggle className="size-10" />
              <ProfileMenu groups={groups} />
            </div>
          </header>
          <SampleStage>{children}</SampleStage>
        </div>

        <AnimatePresence>
          {mobileOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.button
                type="button"
                aria-label="Close navigation"
                className="bg-foreground/40 absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={slide}
                onClick={() => setMobileOpen(false)}
              />
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                className="bg-card absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col shadow-lg"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={slide}
              >
                <SidebarPanel
                  groups={groups}
                  eyebrow={eyebrow}
                  showSample={showSample}
                  showNotifications={showNotifications}
                  onClose={() => setMobileOpen(false)}
                />
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </SampleModeProvider>
  );
}

function SampleStage({ children }: { children: React.ReactNode }) {
  const { on, wanted, busy } = useSampleMode();
  return (
    <main
      id="main-content"
      className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto transition-opacity duration-300 ease-in-out ${busy ? "opacity-40" : "opacity-100"}`}
      data-sample={on ? "on" : "off"}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col">
        {on ? (
          <Alert variant="info" role="status" className="mb-3 shrink-0">
            <AlertTitle>Demo school.</AlertTitle>
            <AlertDescription>
              Add, edit, enroll, and take attendance freely - changes stay in
              this tab and reset when you switch back to real data.
            </AlertDescription>
          </Alert>
        ) : wanted ? (
          <Alert variant="info" role="status" className="mb-3 shrink-0">
            <AlertTitle>Real data on this page.</AlertTitle>
            <AlertDescription>
              The demo school covers school setup, people, attendance, and
              academics. This page shows your school&apos;s real records; the
              demo returns on those pages.
            </AlertDescription>
          </Alert>
        ) : null}
        {children}
      </div>
    </main>
  );
}

function SidebarPanel({
  groups,
  eyebrow,
  collapsed = false,
  onClose,
  showSample,
  showNotifications,
}: {
  groups: DashGroup[];
  eyebrow: string;
  collapsed?: boolean;
  onClose?: () => void;
  showSample?: boolean;
  showNotifications?: boolean;
}) {
  const pathname = usePathname();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-2",
          collapsed ? "justify-center px-0" : "px-4"
        )}
      >
        <LogoMark className="size-8 shrink-0" />
        {collapsed ? null : (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm leading-tight font-semibold">
              fluxlearn
            </p>
            <p className="text-muted-foreground truncate text-xs">{eyebrow}</p>
          </div>
        )}
        {onClose ? (
          <button
            type="button"
            aria-label="Close navigation"
            className="border-border text-muted-foreground hover:bg-muted hover:text-foreground ml-auto inline-flex size-10 items-center justify-center rounded-full border"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {onClose ? (
        <div className="border-border flex items-center gap-2 border-b px-4 pb-3">
          {showSample ? <SampleDataButton /> : null}
          {showNotifications ? <NotificationBell /> : null}
        </div>
      ) : null}

      <nav
        className={cn(
          "flex-1 overflow-y-auto pb-3",
          collapsed ? "space-y-2 px-1" : "space-y-4 px-3 lg:space-y-3"
        )}
        aria-label={`${eyebrow} navigation`}
      >
        {groups.map((group, index) => (
          <div key={group.label}>
            {collapsed ? (
              index > 0 ? (
                <div className="bg-border mx-auto my-1 h-px w-8" aria-hidden />
              ) : null
            ) : (
              <p className="text-muted-foreground mb-1 px-3 text-[11px] font-medium tracking-wide uppercase">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center rounded-xl text-sm transition-colors",
                        collapsed
                          ? "mx-auto size-10 justify-center"
                          : "h-11 gap-3 px-3 lg:h-10",
                        active
                          ? "bg-primary text-primary-foreground font-medium shadow-sm"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className={collapsed ? "sr-only" : "truncate"}>
                        {item.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <AccountFooter collapsed={collapsed} />
    </div>
  );
}

function AccountChip() {
  const { user } = useAuth();
  const initial = (user?.firstName?.[0] ?? "S").toUpperCase();
  const avatar =
    user?.avatarUrl && user.avatarUrl.startsWith("https://")
      ? user.avatarUrl
      : null;
  const [broken, setBroken] = useState<string | null>(null);

  return (
    <Avatar className="size-full">
      {avatar && broken !== avatar ? (
        <AvatarImage src={avatar} alt="" onError={() => setBroken(avatar)} />
      ) : (
        <AvatarFallback className="dark:bg-primary dark:text-primary-foreground">
          {initial}
        </AvatarFallback>
      )}
    </Avatar>
  );
}

function menuGroups(groups: DashGroup[]): DashGroup[] {
  if (groups.length <= 2) return groups;
  return [groups[0]!, groups[groups.length - 1]!];
}

export function ProfileMenu({ groups }: { groups: DashGroup[] }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            className="border-border focus-visible:ring-ring focus-visible:ring-offset-background inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border transition-opacity duration-300 ease-in-out outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-offset-2"
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setOpen(true);
            }}
            onClick={() => setOpen(true)}
          >
            <AccountChip />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {user ? (
            <>
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {user.email}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          ) : null}
          {menuGroups(groups).map((group) => (
            <DropdownMenuGroup key={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href} className="gap-2">
                      <Icon className="size-4" aria-hidden />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator />
            </DropdownMenuGroup>
          ))}
          <DropdownMenuItem onSelect={() => setConfirmLogout(true)}>
            <LogOut className="size-4" aria-hidden />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LogoutDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
      />
    </>
  );
}

function AccountFooter({ collapsed }: { collapsed?: boolean }) {
  const { user } = useAuth();
  return (
    <div
      className={cn(
        "border-border flex items-center gap-2 border-t",
        collapsed ? "justify-center p-1 py-3" : "p-3"
      )}
    >
      {collapsed ? (
        <div className="size-9 overflow-hidden rounded-full border">
          <AccountChip />
        </div>
      ) : (
        <>
          <div className="size-9 overflow-hidden rounded-full border">
            <AccountChip />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {user?.firstName ?? "Account"}
            </p>
            <p className="text-muted-foreground truncate text-xs capitalize">
              {user?.role?.replace(/_/g, " ") ?? "Signed out"}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
