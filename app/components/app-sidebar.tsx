import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';
import {
  BackToProfileNavItem,
  type InspectionContext,
  InspectingNavGroup,
} from '~/components/inspection-context';
import { NavProjects } from '~/components/nav-projects';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '~/components/ui/sidebar';

type NavigationItem = {
  name: string;
  url: string;
  icon: LucideIcon;
  isActive?: boolean;
  title: string;
};

type NavigationData = {
  base: NavigationItem[];
  projects: NavigationItem[];
  projectsLabel?: string;
  friends: NavigationItem[];
};
interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  navigationData: NavigationData;
  inspecting?: InspectionContext;
  children?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  headerProps?: React.ComponentProps<typeof SidebarMenuButton>;
}
export function AppSidebar({
  children,
  navigationData,
  inspecting,
  header,
  headerProps,
  ...props
}: AppSidebarProps) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              {...headerProps}
            >
              {header}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavProjects projects={navigationData.base} />
        {inspecting ? (
          <>
            <BackToProfileNavItem returnUrl={inspecting.returnUrl} />
            {navigationData.projects.length > 0 && (
              <InspectingNavGroup
                displayName={inspecting.displayName}
                items={navigationData.projects}
              />
            )}
          </>
        ) : (
          <>
            {navigationData.projects.length > 0 && (
              <NavProjects
                projects={navigationData.projects}
                label={navigationData.projectsLabel ?? 'Profile'}
              />
            )}
            {navigationData.friends.length > 0 && (
              <NavProjects
                projects={navigationData.friends}
                label="Guardians"
              />
            )}
          </>
        )}
      </SidebarContent>
      <SidebarFooter>{props.footer}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
