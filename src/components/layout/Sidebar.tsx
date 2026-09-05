import { useState, useMemo, useEffect } from 'react';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Users,
  Building2,
  MessageSquare,
  Calendar,
  Clock,
  UserCog,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Settings,
  Briefcase,
  Wallet,
  LifeBuoy,
  X,
} from 'lucide-react';
import { useCurrentProfile } from '@/hooks/useProfiles';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useIndustry } from '@/hooks/useIndustry';
import { useTicketStats } from '@/hooks/useSupport';
import {
  GraduationCap, BookOpen, Users2, CalendarCheck, FileText, DollarSign,
  User, CreditCard, Car, FileCheck, CheckCircle, UserCheck, Phone, Video,
  LayoutTemplate, BarChart2,
} from 'lucide-react';
import { useCurrentCompany } from '@/hooks/useCompany';
import { useIsMobile } from '@/hooks/use-mobile';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCollapsedChange?: (collapsed: boolean) => void;
}

interface MenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
  superAdminOnly?: boolean;
  metaOnly?: boolean;
}

interface MenuGroup {
  group: string;
  items: MenuItem[];
}

// ─── Real Estate ──────────────────────────────────────────────────────────────
const realEstateGroups: MenuGroup[] = [
  {
    group: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'workspace', label: 'Workspace', icon: Briefcase },
    ],
  },
  {
    group: 'Manage',
    items: [
      { id: 'leads', label: 'Leads', icon: Users },
      { id: 'properties', label: 'Properties', icon: Building2 },
      { id: 'purchased', label: 'Purchased', icon: CheckCircle },
      { id: 'visits', label: 'Site Visits', icon: Calendar },
      { id: 'followups', label: 'Follow-ups', icon: Clock },
    ],
  },
  {
    group: 'Team',
    items: [
      { id: 'employees', label: 'Employees', icon: UserCheck },
      { id: 'employee-attendance', label: 'Employee Attendance', icon: CalendarCheck },
      { id: 'team', label: 'Team', icon: UserCog },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'inbox', label: 'WhatsApp Inbox', icon: MessageSquare, badge: 3 },
      { id: 'telephony', label: 'Telephony', icon: Phone },
      { id: 'templates', label: 'WA Templates', icon: LayoutTemplate, metaOnly: true },
    ],
  },
  {
    group: 'Account & Analytics',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: BarChart2 },
      { id: 'credits', label: 'Credits', icon: Wallet },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
  {
    group: 'Settings & Support',
    items: [
      { id: 'profile-settings', label: 'Profile Settings', icon: User },
      { id: 'company-settings', label: 'Company Settings', icon: Settings, superAdminOnly: true },
      { id: 'support', label: 'Support', icon: LifeBuoy },
    ],
  },
];

// ─── Education ────────────────────────────────────────────────────────────────
const educationGroups: MenuGroup[] = [
  {
    group: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'workspace', label: 'Workspace', icon: Briefcase },
    ],
  },
  {
    group: 'Manage',
    items: [
      { id: 'students', label: 'Students', icon: Users2 },
      { id: 'courses', label: 'Courses', icon: BookOpen },
      { id: 'batches', label: 'Batches', icon: CalendarCheck },
      { id: 'enrollments', label: 'Enrollments', icon: Users },
      { id: 'attendance', label: 'Attendance', icon: Calendar },
      { id: 'fees', label: 'Fees', icon: DollarSign },
    ],
  },
  {
    group: 'Team',
    items: [
      { id: 'teachers', label: 'Teachers', icon: GraduationCap },
      { id: 'employees', label: 'Employees', icon: UserCheck },
      { id: 'employee-attendance', label: 'Employee Attendance', icon: CalendarCheck },
      { id: 'team', label: 'Team', icon: UserCog },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'whatsapp-inbox', label: 'WhatsApp Inbox', icon: MessageSquare },
      { id: 'telephony', label: 'Telephony', icon: Phone },
      { id: 'templates', label: 'WA Templates', icon: LayoutTemplate, metaOnly: true },
    ],
  },
  {
    group: 'Account & Analytics',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: BarChart2 },
      { id: 'credits', label: 'Credits', icon: Wallet },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
  {
    group: 'Settings & Support',
    items: [
      { id: 'profile-settings', label: 'Profile Settings', icon: User },
      { id: 'company-settings', label: 'Company Settings', icon: Settings, superAdminOnly: true },
      { id: 'support', label: 'Support', icon: LifeBuoy },
    ],
  },
];

// ─── Automobile ───────────────────────────────────────────────────────────────
const automobileGroups: MenuGroup[] = [
  {
    group: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'workspace', label: 'Workspace', icon: Briefcase },
    ],
  },
  {
    group: 'Manage',
    items: [
      { id: 'leads', label: 'Leads', icon: Users },
      { id: 'vehicles', label: 'Vehicles', icon: Car },
      { id: 'test-drives', label: 'Test Drives', icon: Calendar },
      { id: 'bookings', label: 'Bookings', icon: FileCheck },
      { id: 'deals', label: 'Deals', icon: Briefcase },
    ],
  },
  {
    group: 'Team',
    items: [
      { id: 'employees', label: 'Employees', icon: UserCheck },
      { id: 'employee-attendance', label: 'Employee Attendance', icon: CalendarCheck },
      { id: 'team', label: 'Team', icon: UserCog },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'whatsapp-inbox', label: 'WhatsApp Inbox', icon: MessageSquare },
      { id: 'telephony', label: 'Telephony', icon: Phone },
      { id: 'templates', label: 'WA Templates', icon: LayoutTemplate, metaOnly: true },
    ],
  },
  {
    group: 'Account & Analytics',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: BarChart2 },
      { id: 'credits', label: 'Credits', icon: Wallet },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
  {
    group: 'Settings & Support',
    items: [
      { id: 'profile-settings', label: 'Profile Settings', icon: User },
      { id: 'company-settings', label: 'Company Settings', icon: Settings, superAdminOnly: true },
      { id: 'support', label: 'Support', icon: LifeBuoy },
    ],
  },
];

// ─── Internal CRM ─────────────────────────────────────────────────────────────
const internalCRMGroups: MenuGroup[] = [
  {
    group: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'workspace', label: 'Workspace', icon: Briefcase },
    ],
  },
  {
    group: 'Manage',
    items: [
      { id: 'leads', label: 'Platform Leads', icon: Users },
      { id: 'demos', label: 'Demo Scheduled', icon: Video },
      { id: 'companies', label: 'Companies', icon: Building2 },
    ],
  },
  {
    group: 'Team',
    items: [
      { id: 'employees', label: 'Employees', icon: UserCheck },
      { id: 'employee-attendance', label: 'Employee Attendance', icon: CalendarCheck },
      { id: 'team', label: 'Team', icon: UserCog },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'whatsapp-inbox', label: 'WhatsApp Inbox', icon: MessageSquare },
      { id: 'telephony', label: 'Telephony', icon: Phone },
      { id: 'templates', label: 'WA Templates', icon: LayoutTemplate, metaOnly: true },
    ],
  },
  {
    group: 'Account & Analytics',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: BarChart2 },
      { id: 'credits', label: 'Credits', icon: Wallet },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
  {
    group: 'Settings & Support',
    items: [
      { id: 'profile-settings', label: 'Profile Settings', icon: User },
      { id: 'company-settings', label: 'Platform Settings', icon: Settings, superAdminOnly: true },
      { id: 'support', label: 'Client Support', icon: LifeBuoy },
    ],
  },
];

export function Sidebar({ activeTab, onTabChange, onCollapsedChange }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: profile } = useCurrentProfile();
  const { data: ticketStats } = useTicketStats();
  const { data: industry, isLoading: industryLoading, isLoaded } = useIndustry();
  const { data: company } = useCurrentCompany();
  const isMetaProvider = company?.whatsapp_provider === 'meta';

  useEffect(() => {
    const handler = () => setMobileOpen(prev => !prev);
    window.addEventListener('toggle-mobile-sidebar', handler);
    return () => window.removeEventListener('toggle-mobile-sidebar', handler);
  }, []);

  const isSuperAdmin = profile?.role === 'super_admin';
  const isAdminRole = profile?.role === 'super_admin' || profile?.role === 'admin';
  const canSeeTeamReports = profile?.role === 'super_admin' || profile?.role === 'admin' || profile?.role === 'manager';

  const baseGroups: MenuGroup[] = useMemo(() => {
    if (industry === 'education') return educationGroups;
    if (industry === 'automobile_dealers') return automobileGroups;
    if (industry === 'internal_crm') return internalCRMGroups;
    return realEstateGroups;
  }, [industry]);

  // Filter items per visibility rules
  const visibleGroups = useMemo(() => {
    return baseGroups
      .map(group => ({
        ...group,
        items: group.items.filter(item => {
          if (item.superAdminOnly && !isSuperAdmin) return false;
          if (item.metaOnly && !isMetaProvider) return false;
          if (item.id === 'reports' && !canSeeTeamReports) return false;
          return true;
        }),
      }))
      .filter(group => group.items.length > 0);
  }, [baseGroups, isSuperAdmin, isMetaProvider, canSeeTeamReports]);

  if (industryLoading || !isLoaded) {
    return (
      <aside className="w-64 h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full border-4 border-muted w-10 h-10 border-t-primary" />
      </aside>
    );
  }

  return (
    <>
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          'fixed left-0 top-0 z-40 h-screen h-[100dvh] bg-sidebar flex flex-col overflow-hidden',
          'transition-all duration-300',
          !isMobile && (collapsed ? 'w-16' : 'w-64'),
          isMobile && 'w-64',
          isMobile && (mobileOpen ? 'translate-x-0' : '-translate-x-full'),
          activeTab === 'reports' && 'print:hidden'
        )}
      >
        {/* Logo */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-sidebar-border shrink-0">
          {!collapsed && (
            <BrandLogo variant="header" linkToHome={false} className="shadow-none ring-0" />
          )}
          {collapsed && (
            <div className="flex items-center justify-center w-full">
              <BrandLogo variant="header" linkToHome={false} className="shadow-none ring-0 !h-8 !max-w-[2rem] overflow-hidden" />
            </div>
          )}
          <button
            onClick={() => {
              const newCollapsed = !collapsed;
              setCollapsed(newCollapsed);
              onCollapsedChange?.(newCollapsed);
            }}
            className="p-1.5 rounded-lg hover:bg-sidebar-accent text-sidebar-foreground transition-colors hidden md:block"
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg hover:bg-sidebar-accent text-sidebar-foreground transition-colors md:hidden"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2.5 py-3 overflow-y-auto space-y-0.5 sidebar-scrollbar">
          {visibleGroups.map((group, gi) => (
            <div key={group.group} className={cn(gi > 0 && 'mt-3.5')}>
              {/* Group Label */}
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-sidebar-foreground/45 select-none">
                  {group.group}
                </p>
              )}
              {collapsed && gi > 0 && (
                <div className="mx-2.5 my-2 h-px bg-sidebar-border/60" />
              )}

              {/* Items */}
              <div className="space-y-0.5">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  const supportUnread =
                    item.id === 'support' &&
                    isAdminRole &&
                    ticketStats?.unread_by_admin &&
                    ticketStats.unread_by_admin > 0
                      ? ticketStats.unread_by_admin
                      : undefined;
                  const badge = supportUnread ?? item.badge;

                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onTabChange(item.id);
                        if (isMobile) setMobileOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-all duration-150 group relative text-left',
                        isActive
                          ? 'bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-xs'
                          : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground'
                      )}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className={cn('w-4 h-4 flex-shrink-0 transition-transform duration-150 group-hover:scale-105', isActive && 'text-sidebar-primary-foreground')} />
                      {!collapsed && (
                        <>
                          <span className="font-medium text-xs md:text-sm tracking-tight truncate">{item.label}</span>
                          {badge != null && badge !== undefined && (
                            <span className="ml-auto bg-destructive text-destructive-foreground text-[10.5px] font-bold font-mono tabular-nums px-2 py-0.5 rounded-full shadow-xs">
                              {badge}
                            </span>
                          )}
                        </>
                      )}
                      {collapsed && badge != null && badge !== undefined && (
                        <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[10px] font-bold font-mono tabular-nums w-5 h-5 flex items-center justify-center rounded-full shadow-xs">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Profile */}
        <div className="p-3 border-t border-sidebar-border/80 shrink-0">
          <div className={cn('flex items-center gap-2.5', collapsed && 'justify-center')}>
            <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-sidebar-primary-foreground font-bold text-xs shrink-0 shadow-xs ring-1 ring-white/10">
              {profile?.name
                ? profile.name.split(' ').filter(Boolean).slice(0, 2).map((w: string) => w[0].toUpperCase()).join('')
                : '?'}
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-sidebar-foreground truncate tracking-tight">{profile?.name || 'Admin'}</p>
                <p className="text-[11px] text-muted-foreground truncate capitalize">{profile?.role || 'admin'}</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
