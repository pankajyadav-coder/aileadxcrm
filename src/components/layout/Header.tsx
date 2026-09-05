import { useState } from 'react';
import { Bell, Search, Plus, LogOut, Crown, Clock, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentProfile } from '@/hooks/useProfiles';
import { useNavigate } from 'react-router-dom';
import { NotificationCenter } from '@/components/workspace/NotificationCenter';
import { useCompanySubscription } from '@/hooks/useSubscription';
import { useCurrentCompany } from '@/hooks/useCompany';
import { UpgradeDialog } from '@/components/subscription/UpgradeDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onAddNew?: () => void;
  addNewLabel?: string;
  showSearch?: boolean;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}

export function Header({
  title,
  subtitle,
  onAddNew,
  addNewLabel = 'Add New',
  showSearch = false,
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
}: HeaderProps) {
  const { user, signOut } = useAuth();
  const { data: profile } = useCurrentProfile();
  const { data: company } = useCurrentCompany();
  const { data: subscriptionData } = useCompanySubscription();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const isInternalCRM = company?.industry === 'internal_crm';
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md border-b border-border/80">
      <div className="flex items-center justify-between h-16 px-4 md:px-6">
        <button
          className="md:hidden p-2 -ml-2 rounded-lg hover:bg-accent text-foreground mr-1.5 shrink-0 transition-colors"
          onClick={() => window.dispatchEvent(new CustomEvent('toggle-mobile-sidebar'))}
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex-1 min-w-0 pr-4">
          <h1 className="text-base md:text-lg font-bold tracking-tight text-foreground truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-muted-foreground truncate hidden sm:block mt-0.5 font-normal">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 md:gap-3.5">
          {showSearch && onSearchChange && (
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
              <Input
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-64 h-9 pl-9 text-xs bg-secondary/60 border-border/60 focus:bg-background rounded-lg transition-all"
              />
            </div>
          )}

          <NotificationCenter />

          {!isInternalCRM && subscriptionData && (() => {
            const planSlug = (subscriptionData as any).plan_slug ?? 'trial';
            const planColors: Record<string, string> = {
              trial:      'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400',
              starter:    'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400',
              growth:     'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400',
              pro:        'bg-purple-500/10 border-purple-500/20 text-purple-600 dark:text-purple-400',
              enterprise: 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400',
            };
            const planColor = planColors[planSlug] ?? planColors.starter;
            const badgeColor =
              subscriptionData.isTrialActive && subscriptionData.daysLeftInTrial <= 3
                ? 'bg-destructive/10 border-destructive/20 text-destructive animate-pulse'
                : subscriptionData.isTrialActive
                  ? 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400'
                  : subscriptionData.isActive
                    ? planColor
                    : 'bg-destructive/10 border-destructive/20 text-destructive';
            return (
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className={`flex items-center gap-1.5 px-2.5 md:px-3 py-1 rounded-full text-xs font-semibold border transition-all ${badgeColor}`}
              >
                {subscriptionData.isTrialActive && <Clock className="w-3.5 h-3.5 shrink-0" />}
                {subscriptionData.isActive && <Crown className="w-3.5 h-3.5 shrink-0" />}
                <span className="hidden sm:inline">
                  {subscriptionData.isTrialActive
                    ? `Trial: ${subscriptionData.daysLeftInTrial}d left`
                    : subscriptionData.isActive
                      ? `${subscriptionData.plan_name || 'Active'} ✓`
                      : 'Trial Expired'}
                </span>
                <span className="sm:hidden">
                  {subscriptionData.isTrialActive
                    ? `${subscriptionData.daysLeftInTrial}d`
                    : subscriptionData.isActive
                      ? '✓'
                      : '!'}
                </span>
              </button>
            );
          })()}
          {!isInternalCRM && (
            <UpgradeDialog open={upgradeOpen} onOpenChange={setUpgradeOpen} />
          )}

          {onAddNew && (
            <Button onClick={onAddNew} size="sm" className="gradient-primary text-primary-foreground border-0 shrink-0 font-medium text-xs shadow-xs hover:shadow-sm">
              <Plus className="w-3.5 h-3.5 md:mr-1.5" />
              <span className="hidden md:inline">{addNewLabel}</span>
            </Button>
          )}

          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="w-9 h-9 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity">
                  {profile?.name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || 'U'}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium">{profile?.name || 'User'}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive cursor-pointer">
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
