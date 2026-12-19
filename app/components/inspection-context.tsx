import { ArrowLeftFromLine, Eye, type LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { isRouteActive } from '~/components/nav-projects';
import { buttonVariants } from '~/components/ui/button';
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '~/components/ui/sidebar';
import { cn } from '~/lib/utils';

export type InspectionContext = {
  displayName: string;
  returnUrl: string;
};

export type InspectionNavItem = {
  name: string;
  url: string;
  icon: LucideIcon;
};

export function BackToProfileNavItem({ returnUrl }: { returnUrl: string }) {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarGroup className="py-0">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            asChild
            title="Back to My Profile"
            tooltip="Back to My Profile"
            className="h-9 border border-primary/60 bg-primary/10 font-medium text-orange-700 hover:border-primary hover:bg-primary/15 hover:text-orange-800 focus-visible:ring-primary dark:text-primary dark:hover:text-primary"
            onClick={() => {
              if (isMobile) {
                setOpenMobile(false);
              }
            }}
          >
            <Link to={returnUrl} prefetch="intent">
              <ArrowLeftFromLine className="text-orange-700 dark:text-primary" />
              <span>Back to My Profile</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGroup>
  );
}

export function InspectingNavGroup({
  displayName,
  items,
}: {
  displayName: string;
  items: InspectionNavItem[];
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const location = useLocation();

  return (
    <SidebarGroup className="py-2">
      <div
        data-inspecting-group="true"
        className={cn(
          'rounded-md border border-sky-500/30 border-l-[3px] border-l-sky-500 bg-sky-500/[0.06] py-2 pl-2 pr-1.5',
          'dark:border-sky-400/25 dark:border-l-sky-400 dark:bg-sky-400/[0.06]',
          'group-data-[collapsible=icon]:rounded-none group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:border-t group-data-[collapsible=icon]:border-sky-500/30 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:pt-2',
        )}
      >
        <div className="mb-1.5 flex flex-col gap-0.5 px-2 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-1.5">
            <Eye
              className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Inspecting
            </span>
          </div>
          <span
            className="truncate text-xs font-semibold text-foreground"
            title={displayName}
          >
            {displayName}
          </span>
        </div>
        <SidebarMenu>
          {items.map((item) => {
            const active = isRouteActive(location.pathname, item.url);

            return (
              <SidebarMenuItem key={item.name}>
                <SidebarMenuButton
                  asChild
                  title={item.name}
                  tooltip={`${displayName} · ${item.name}`}
                  isActive={active}
                  className={cn(
                    active &&
                      'bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 hover:text-sky-800 dark:bg-sky-400/15 dark:text-sky-300 dark:hover:bg-sky-400/20 dark:hover:text-sky-200',
                  )}
                  onClick={() => {
                    if (isMobile) {
                      setOpenMobile(false);
                    }
                  }}
                >
                  <NavLink
                    to={item.url}
                    prefetch="intent"
                    end
                    aria-current={active ? 'page' : undefined}
                    className={
                      active
                        ? 'font-semibold text-sky-700 dark:text-sky-300'
                        : 'text-sidebar-foreground'
                    }
                  >
                    <item.icon
                      className={
                        active ? 'text-sky-600 dark:text-sky-400' : undefined
                      }
                    />
                    <span>{item.name}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </div>
    </SidebarGroup>
  );
}

export function InspectionContextBar({
  displayName,
  returnUrl,
}: InspectionContext) {
  return (
    <div
      role="region"
      aria-label={`Viewing ${displayName}'s profile`}
      className="sticky top-0 z-40 mb-3 flex w-full min-w-0 shrink-0 items-center justify-between gap-2 border-y border-sky-500/30 bg-sky-50/95 px-3 py-1.5 backdrop-blur-sm dark:border-sky-400/25 dark:bg-sky-950/95 md:mb-0 md:hidden"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Eye
          className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400"
          aria-hidden="true"
        />
        <p className="truncate text-xs text-sky-950 dark:text-sky-100">
          Viewing{' '}
          <span className="font-semibold text-foreground">{displayName}</span>
          {"'s profile"}
        </p>
      </div>
      <Link
        to={returnUrl}
        prefetch="intent"
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          'h-8 shrink-0 touch-manipulation whitespace-nowrap border-sky-500/35 bg-white px-2.5 text-xs font-medium text-sky-950 shadow-sm hover:border-sky-500/50 hover:bg-sky-100/70 hover:text-sky-950 dark:border-sky-400/35 dark:bg-sky-900/70 dark:text-sky-50 dark:hover:border-sky-300/50 dark:hover:bg-sky-800/80 dark:hover:text-white',
        )}
      >
        Return to My Profile
      </Link>
    </div>
  );
}
