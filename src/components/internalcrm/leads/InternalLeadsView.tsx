import { useState, useMemo } from 'react';
import { InternalLeadPipeline } from './InternalLeadPipeline';
import { EditInternalLeadDialog } from './EditInternalLeadDialog';
import { useInternalLeads, type InternalLead, useDeleteInternalLead, useUpdateInternalLead, useCreateInternalLead } from '@/hooks/useInternalLeads';
import { cn } from '@/lib/utils';
import {
  LayoutGrid,
  List,
  Search,
  Filter,
  MessageCircle,
  Phone,
  Edit2,
  Trash2,
  Download,
  Upload,
  History,
  X,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import { matchesDateRange, DATE_RANGE_OPTIONS } from '@/lib/dateFilters';
import type { Enums } from '@/integrations/supabase/types';
import { toast } from 'sonner';
import { useCreateWhatsAppConversation } from '@/hooks/useWhatsApp';
import { useCurrentCompany } from '@/hooks/useCompany';
import { format } from 'date-fns';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { LeadHistorySheet } from '@/components/history/LeadHistorySheet';
import { ImportCSVDialog } from '@/components/leads/ImportCSVDialog';
import type { FieldDef } from '@/components/leads/ImportCSVDialog';
import { generateCSV, downloadCSV, normalizePhone } from '@/lib/csvUtils';

const INTERNAL_LEAD_FIELD_DEFS: FieldDef[] = [
  { key: 'Lead Name', label: 'Lead Name (Contact)', required: true, aliases: ['leadname', 'name', 'fullname', 'contactname', 'contactperson', 'person', 'firstname'] },
  { key: 'Phone', label: 'Phone / Mobile', required: true, aliases: ['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'contact', 'contactno', 'cell', 'whatsapp', 'ph', 'number'] },
  { key: 'Company Name', label: 'Company Name', required: false, aliases: ['companyname', 'company', 'organization', 'businessname', 'firm'] },
  { key: 'Industry', label: 'Industry', required: false, aliases: ['industry', 'industrytype', 'sector', 'businesstype'] },
  { key: 'Email', label: 'Email', required: false, aliases: ['email', 'emailaddress', 'emailid', 'mail'] },
  { key: 'Address', label: 'Address', required: false, aliases: ['address', 'location', 'city', 'area'] },
  { key: 'User Limit', label: 'User Limit', required: false, aliases: ['userlimit', 'limit', 'seats', 'users', 'maxusers'] },
  { key: 'Stage', label: 'Stage / Status', required: false, aliases: ['stage', 'status', 'leadstage', 'leadstatus'] },
];

const internalStageOptions = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'demo_scheduled', label: 'Demo Scheduled' },
  { value: 'trial_started', label: 'Trial Started' },
  { value: 'closed_won', label: 'Closed Won' },
  { value: 'closed_lost', label: 'Closed Lost' },
] as const;

function InternalStageSelect({ leadId, stage }: { leadId: string, stage: string }) {
  const updateLead = useUpdateInternalLead();

  return (
    <Select
      value={stage}
      onValueChange={(value) => updateLead.mutate({ id: leadId, stage: value as any })}
      disabled={updateLead.isPending}
    >
      <SelectTrigger className="h-7 w-36 text-xs bg-background">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {internalStageOptions.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function InternalLeadsView() {
  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState({
    stage: 'all',
    industry: 'all',
    date_range: 'all_time',
  });
  const [isAddLeadDialogOpen, setIsAddLeadDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<InternalLead | null>(null);
  const [leadToDelete, setLeadToDelete] = useState<InternalLead | null>(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [selectedHistoryLeadId, setSelectedHistoryLeadId] = useState<string | null>(null);
  const [selectedHistoryLeadName, setSelectedHistoryLeadName] = useState('');

  const { data: leads, isLoading } = useInternalLeads();
  const deleteLead = useDeleteInternalLead();
  const updateLead = useUpdateInternalLead();
  const createLead = useCreateInternalLead();
  const createWhatsAppConversation = useCreateWhatsAppConversation();
  const { data: company } = useCurrentCompany();
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.stage !== 'all') count++;
    if (filters.industry !== 'all') count++;
    if (filters.date_range !== 'all_time') count++;
    return count;
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      stage: 'all',
      industry: 'all',
      date_range: 'all_time',
    });
  };

  const filteredLeads = useMemo(() => {
    return (leads || []).filter((lead) => {
      const matchesSearch =
        !search ||
        lead.company_name.toLowerCase().includes(search.toLowerCase()) ||
        lead.lead_name.toLowerCase().includes(search.toLowerCase()) ||
        (lead.phone_no ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (lead.email ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (lead.address ?? '').toLowerCase().includes(search.toLowerCase());

      const matchesIndustry = filters.industry === 'all' || lead.industry === filters.industry;
      const matchesStage = filters.stage === 'all' || lead.stage === filters.stage;
      const matchesDate = filters.date_range === 'all_time' || matchesDateRange(lead.created_at, filters.date_range);

      return matchesSearch && matchesIndustry && matchesStage && matchesDate;
    });
  }, [leads, search, filters]);

  const industries: { value: Enums<'industry_type'>; label: string }[] = [
    { value: 'real_estate', label: 'Real Estate' },
    { value: 'education', label: 'Education' },
    { value: 'automobile_dealers', label: 'Automobile Dealers' },
    { value: 'internal_crm', label: 'Internal CRM' },
  ];

  const handleEdit = (lead: InternalLead) => {
    setSelectedLead(lead);
    setIsEditDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!leadToDelete) return;
    try {
      await deleteLead.mutateAsync(leadToDelete.id);
      toast.success(`${leadToDelete.company_name} lead deleted successfully`);
      setLeadToDelete(null);
    } catch (error) {
      toast.error('Failed to delete lead');
    }
  };

  const handleWhatsApp = async (lead: InternalLead) => {
    try {
      if (!lead.phone_no) {
        toast.error('Lead does not have a phone number');
        return;
      }

      if (!company) {
        toast.error('Company information not found');
        return;
      }

      const phoneNumber = lead.phone_no.startsWith('+91') ? lead.phone_no : `+91${lead.phone_no}`;

      await createWhatsAppConversation.mutateAsync({
        contact_phone: phoneNumber,
        contact_name: `${lead.company_name} (${lead.lead_name})`,
        company_id: company.id,
        last_message_at: new Date().toISOString(),
      });
      toast.success(`${lead.lead_name} added to WhatsApp inbox`);
    } catch (error: any) {
      console.error('Error adding internal lead to WhatsApp:', error);
      toast.error('Failed to add lead to WhatsApp');
    }
  };

  const handleTelephony = async (lead: InternalLead) => {
    try {
      if (!lead.phone_no) {
        toast.error('Lead does not have a phone number');
        return;
      }

      await updateLead.mutateAsync({
        id: lead.id,
        is_telephony_enabled: true,
      });
      toast.success(`${lead.lead_name} added to Telephony queue`);
    } catch (error: any) {
      console.error('Error enabling telephony for lead:', error);
      toast.error('Failed to add lead to Telephony queue');
    }
  };

  const handleImport = async (data: Record<string, string>[]) => {
    let successCount = 0;
    const errors: string[] = [];

    for (const row of data) {
      const leadName = row['Lead Name'];
      const phone = row['Phone'];
      const companyName = row['Company Name'];
      const email = row['Email'];
      const address = row['Address'];
      const industry = row['Industry'];
      const userLimit = row['User Limit'];
      const stage = row['Stage'];

      if (!leadName || !phone) {
        errors.push('Row missing required fields (Lead Name and Phone)');
        continue;
      }

      const validIndustries = ['real_estate', 'education', 'automobile_dealers', 'internal_crm'];
      const normalizedIndustry = industry && validIndustries.includes(industry.toLowerCase().replace(/[\s-]+/g, '_'))
        ? industry.toLowerCase().replace(/[\s-]+/g, '_')
        : 'real_estate';

      const validStages = ['new', 'contacted', 'demo_scheduled', 'trial_started', 'closed_won', 'closed_lost'];
      const normalizedStage = stage && validStages.includes(stage.toLowerCase().replace(/[\s-]+/g, '_'))
        ? stage.toLowerCase().replace(/[\s-]+/g, '_')
        : 'new';

      try {
        await createLead.mutateAsync({
          lead_name: leadName.trim(),
          phone_no: normalizePhone(phone),
          company_name: companyName?.trim() || leadName.trim(),
          email: email?.trim() || null,
          address: address?.trim() || null,
          industry: normalizedIndustry as any,
          user_limit: userLimit ? parseInt(userLimit.replace(/[^0-9]/g, ''), 10) || null : null,
          stage: normalizedStage as any,
        });
        successCount++;
      } catch (err: any) {
        errors.push(`Failed to import ${leadName}: ${err.message || 'Unknown error'}`);
      }
    }

    if (errors.length > 0) {
      if (successCount === 0) throw new Error(`All imports failed. e.g. ${errors[0]}`);
      else toast.warning(`Imported ${successCount} leads, but ${errors.length} failed.`);
    }
  };

  const handleExport = () => {
    if (!filteredLeads || filteredLeads.length === 0) {
      toast.error('No leads available to export');
      return;
    }
    const headers = [
      { key: 'company_name', label: 'Company Name' },
      { key: 'lead_name', label: 'Lead Name' },
      { key: 'phone_no', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'industry', label: 'Industry' },
      { key: 'address', label: 'Address' },
      { key: 'user_limit', label: 'User Limit' },
      { key: 'stage', label: 'Stage' },
      { key: 'created_at', label: 'Created At' },
    ];
    const formattedLeads = filteredLeads.map(lead => ({
      ...lead,
      phone_no: lead.phone_no ? `\u200B${lead.phone_no}` : '',
      created_at: lead.created_at ? format(new Date(lead.created_at), 'yyyy-MM-dd HH:mm:ss') : '',
    }));
    const csvContent = generateCSV(headers, formattedLeads);
    downloadCSV(csvContent, 'platform_leads.csv');
    toast.success('Leads exported successfully');
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant={viewMode === 'pipeline' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('pipeline')}
            className="flex-1 sm:flex-none"
          >
            <LayoutGrid className="w-4 h-4 mr-2" />
            Pipeline
          </Button>
          <Button
            variant={viewMode === 'list' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('list')}
            className="flex-1 sm:flex-none"
          >
            <List className="w-4 h-4 mr-2" />
            List
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 h-9 w-full bg-background text-xs"
              placeholder="Search leads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger asChild>
              <Button
                variant={activeFilterCount > 0 ? 'default' : 'outline'}
                size="sm"
                className={cn(
                  "flex-1 sm:flex-none h-9 text-xs font-medium transition-all shadow-xs",
                  activeFilterCount > 0 && "bg-primary text-primary-foreground font-semibold shadow-sm"
                )}
              >
                <Filter className="w-3.5 h-3.5 mr-1.5" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold font-mono rounded-full bg-white/20 text-white leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 sm:w-96 p-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/80">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-primary" />
                  <h4 className="font-semibold text-sm text-foreground tracking-tight">Filter Platform Leads</h4>
                </div>
                {activeFilterCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetFilters}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="w-3 h-3 mr-1" />
                    Reset
                  </Button>
                )}
              </div>

              <div className="space-y-3.5 text-xs">
                {/* Stage */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Lead Stage</Label>
                  <Select
                    value={filters.stage}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, stage: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Stages" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Stages</SelectItem>
                      {internalStageOptions.map(opt => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Industry */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Industry</Label>
                  <Select
                    value={filters.industry}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, industry: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Industries" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Industries</SelectItem>
                      {industries.map(ind => (
                        <SelectItem key={ind.value} value={ind.value}>{ind.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Date Range */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Date Added</Label>
                  <Select
                    value={filters.date_range}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, date_range: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Time" />
                    </SelectTrigger>
                    <SelectContent>
                      {DATE_RANGE_OPTIONS.map(opt => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="pt-2 flex justify-between items-center">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Showing {filteredLeads.length} of {leads?.length || 0} leads
                  </span>
                  <Button size="sm" onClick={() => setFilterOpen(false)} className="h-8 px-3 text-xs font-medium">
                    Apply Filters
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Button variant="outline" size="sm" onClick={() => setImportDialogOpen(true)} className="flex-1 sm:flex-none h-9 text-xs font-medium">
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Import CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} className="flex-1 sm:flex-none h-9 text-xs font-medium">
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-secondary/50 border border-border/80 text-xs">
          <span className="text-muted-foreground font-medium mr-1 text-xs">Active filters:</span>
          {filters.stage !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Stage: <strong>{internalStageOptions.find(s => s.value === filters.stage)?.label || filters.stage}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, stage: 'all' }))}
              />
            </span>
          )}
          {filters.industry !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Industry: <strong>{industries.find(i => i.value === filters.industry)?.label || filters.industry}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, industry: 'all' }))}
              />
            </span>
          )}
          {filters.date_range !== 'all_time' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Date: <strong>{DATE_RANGE_OPTIONS.find(d => d.value === filters.date_range)?.label || filters.date_range}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, date_range: 'all_time' }))}
              />
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="h-6 px-2 text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded ml-auto transition-colors"
          >
            Clear all
          </Button>
        </div>
      )}

      <ImportCSVDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        onImport={handleImport}
        sampleHeaders={['Company Name', 'Lead Name', 'Phone', 'Email', 'Address', 'Industry', 'User Limit', 'Stage']}
        fieldDefs={INTERNAL_LEAD_FIELD_DEFS}
        title="Import Platform Leads"
        templateFileName="internal_leads_template.csv"
      />

      {/* Content */}
      {viewMode === 'pipeline' ? (
        <InternalLeadPipeline
          leads={filteredLeads}
          onEditLead={handleEdit}
          onWhatsApp={handleWhatsApp}
          onTelephony={handleTelephony}
          onHistory={(lead) => {
            setSelectedHistoryLeadId(lead.id);
            setSelectedHistoryLeadName(`${lead.company_name} — ${lead.lead_name}`);
            setHistorySheetOpen(true);
          }}
        />
      ) : (
        <div className="card-elevated overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Company & Lead</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contact</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Industry</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Users</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Stage</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Added On</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td className="px-4 py-3"><Skeleton className="h-10 w-40" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-8 w-32" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-6 w-24" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-6 w-16" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-7 w-32" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-6 w-24" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-8 w-16" /></td>
                    </tr>
                  ))
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      No internal CRM leads found. Build your pipeline by adding a lead.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-secondary/50 transition-colors cursor-pointer group">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-xs shrink-0">
                            {lead.company_name[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-foreground text-sm">{lead.company_name}</p>
                            <p className="text-xs text-muted-foreground">{lead.lead_name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-foreground">{lead.phone_no || '-'}</p>
                        {lead.email && <p className="text-xs text-muted-foreground">{lead.email}</p>}
                        {lead.address && <p className="text-xs text-muted-foreground">{lead.address}</p>}
                        {lead.message && (
                          <p className="text-xs text-muted-foreground italic bg-secondary/40 p-1.5 rounded mt-1 border border-border/50 max-w-[200px] truncate" title={lead.message}>
                            💬 {lead.message}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border">
                          {(lead.industry || 'other').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-primary">
                        {lead.user_limit ?? '-'}
                      </td>
                      <td className="px-4 py-3">
                        <InternalStageSelect leadId={lead.id} stage={lead.stage} />
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {format(new Date(lead.created_at), 'MMM d, yyyy')}
                      </td>
                      <td className="px-4 py-3">
                        <TooltipProvider>
                          <div className="flex gap-2">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedHistoryLeadId(lead.id);
                                    setSelectedHistoryLeadName(`${lead.company_name} — ${lead.lead_name}`);
                                    setHistorySheetOpen(true);
                                  }}
                                >
                                  <History className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>View History</TooltipContent>
                            </Tooltip>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                            onClick={(e) => { e.stopPropagation(); handleWhatsApp(lead); }}
                            title="WhatsApp"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                            onClick={(e) => { e.stopPropagation(); handleTelephony(lead); }}
                            title="Telephony"
                          >
                            <Phone className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={(e) => { e.stopPropagation(); handleEdit(lead); }}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                            onClick={(e) => { e.stopPropagation(); setLeadToDelete(lead); }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          </div>
                        </TooltipProvider>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EditInternalLeadDialog
        lead={selectedLead}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />

      <AlertDialog open={!!leadToDelete} onOpenChange={(open) => !open && setLeadToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the lead for <strong>{leadToDelete?.company_name}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LeadHistorySheet
        leadId={selectedHistoryLeadId ?? ''}
        leadType="internal_crm"
        leadName={selectedHistoryLeadName}
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
      />
    </div>
  );
}

