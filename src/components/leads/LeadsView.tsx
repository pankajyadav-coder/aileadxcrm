import { useState, useMemo } from 'react';
import { LeadPipeline } from './LeadPipeline';
import { useLeads } from '@/hooks/useLeads';
import { LayoutGrid, List, Filter, Download, Upload, History, UserCheck, Building2, X, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import { toast } from 'sonner';

import { useProfiles } from '@/hooks/useProfiles';
import { useCreateLead, useUpdateLead, useDeleteLead } from '@/hooks/useLeads';
import { useCreateWhatsAppConversation } from '@/hooks/useWhatsApp';
import { supabase } from '@/integrations/supabase/client';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { EditLeadDialog } from './EditLeadDialog';
import { Edit, Trash2, MessageCircle, Phone } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { LeadHistorySheet } from '@/components/history/LeadHistorySheet';
import type { Enums } from '@/integrations/supabase/types';
import type { Lead } from '@/hooks/useLeads';
import { useSectionSearch } from '@/hooks/useSectionSearch';
import { filterBySearch } from '@/lib/sectionSearch';
import { ImportCSVDialog } from './ImportCSVDialog';
import { generateCSV, downloadCSV, normalizePhone } from '@/lib/csvUtils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { matchesDateRange, DATE_RANGE_OPTIONS } from '@/lib/dateFilters';

function LeadStatusSelect({ leadId, leadStatus }: { leadId: string, leadStatus?: Enums<'lead_status'> }) {
  const updateLead = useUpdateLead();

  const getStatusColor = (status: Enums<'lead_status'>) => {
    switch (status) {
      case 'hot': return 'bg-destructive/10 text-destructive border-destructive/20';
      case 'warm': return 'bg-warning/10 text-warning border-warning/20';
      case 'cold': return 'bg-info/10 text-info border-info/20';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <Select
      value={leadStatus || 'cold'}
      onValueChange={value => updateLead.mutate({ id: leadId, lead_status: value as Enums<'lead_status'> })}
      disabled={updateLead.isPending}
    >
      <SelectTrigger className={`h-7 w-20 text-xs border ${getStatusColor(leadStatus || 'cold')}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="hot">Hot</SelectItem>
        <SelectItem value="warm">Warm</SelectItem>
        <SelectItem value="cold">Cold</SelectItem>
      </SelectContent>
    </Select>
  );
}

function AssignLeadSelect({ leadId, assignedTo }: { leadId: string, assignedTo?: string }) {
  const { data: profiles, isLoading } = useProfiles();
  const updateLead = useUpdateLead();

  return (
    <Select
      value={assignedTo ?? 'unassigned'}
      onValueChange={value => {
        updateLead.mutate({ id: leadId, assigned_to: value === 'unassigned' ? null : value });
      }}
      disabled={isLoading || updateLead.isPending}
    >
      <SelectTrigger className="h-7 w-40 text-xs bg-background">
        <SelectValue placeholder="Assign to..." />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="unassigned">Unassigned</SelectItem>
        {(profiles || []).map(profile => (
          <SelectItem key={profile.user_id} value={profile.user_id}>
            {profile.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const stageOptions = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'follow-up', label: 'Follow-up' },
  { value: 'site-visit', label: 'Site Visit' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'closed-won', label: 'Closed Won' },
  { value: 'closed-lost', label: 'Closed Lost' },
];

function StageSelect({ leadId, stage } : { leadId: string, stage: Enums<'lead_stage'> }) {
  const updateLead = useUpdateLead();
  return (
    <Select
      value={stage}
      onValueChange={value => updateLead.mutate({ id: leadId, stage: value as Enums<'lead_stage'> })}
      disabled={updateLead.isPending}
    >
      <SelectTrigger className="h-7 w-36 text-xs bg-background">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {stageOptions.map(opt => (
          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LeadsView() {
  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [clientFilter, setClientFilter] = useState<'all' | 'buyer' | 'seller'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState({
    stage: 'all',
    lead_status: 'all',
    source: 'all',
    assigned_to: 'all',
    date_range: 'all_time',
    property_type: '',
    location: '',
    budget: '',
  });
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [selectedHistoryLeadId, setSelectedHistoryLeadId] = useState<string | null>(null);
  const [selectedHistoryLeadName, setSelectedHistoryLeadName] = useState('');
  const { data: leads, isLoading } = useLeads();
  const { data: profiles } = useProfiles();
  const deleteLead = useDeleteLead();
  const createLead = useCreateLead();
  const createWhatsAppConversation = useCreateWhatsAppConversation();
  const { search } = useSectionSearch();
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const buyerCount = useMemo(
    () => (leads || []).filter((l) => l.client_type === 'buyer' || !l.client_type).length,
    [leads]
  );
  const sellerCount = useMemo(
    () => (leads || []).filter((l) => l.client_type === 'seller').length,
    [leads]
  );

  const availableSources = useMemo(() => {
    const defaults = ['Facebook Ads', 'Google Ads', 'WhatsApp', '99acres', 'MagicBricks', 'Housing.com', 'Referral', 'Walk-in', 'Other'];
    const leadSources = (leads || []).map(l => l.source).filter(Boolean) as string[];
    return Array.from(new Set([...defaults, ...leadSources])).sort();
  }, [leads]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.stage !== 'all') count++;
    if (filters.lead_status !== 'all') count++;
    if (filters.source !== 'all') count++;
    if (filters.assigned_to !== 'all') count++;
    if (filters.date_range !== 'all_time') count++;
    if (filters.property_type.trim()) count++;
    if (filters.location.trim()) count++;
    if (filters.budget.trim()) count++;
    return count;
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      stage: 'all',
      lead_status: 'all',
      source: 'all',
      assigned_to: 'all',
      date_range: 'all_time',
      property_type: '',
      location: '',
      budget: '',
    });
  };

  const filteredLeads = useMemo(() => {
    let list = leads || [];
    if (clientFilter === 'buyer') {
      list = list.filter((lead) => lead.client_type === 'buyer' || !lead.client_type);
    } else if (clientFilter === 'seller') {
      list = list.filter((lead) => lead.client_type === 'seller');
    }

    if (filters.stage !== 'all') {
      list = list.filter((lead) => lead.stage === filters.stage);
    }
    if (filters.lead_status !== 'all') {
      list = list.filter((lead) => (lead.lead_status || 'cold') === filters.lead_status);
    }
    if (filters.assigned_to === 'unassigned') {
      list = list.filter((lead) => !lead.assigned_to);
    } else if (filters.assigned_to !== 'all') {
      list = list.filter((lead) => lead.assigned_to === filters.assigned_to);
    }
    if (filters.source !== 'all') {
      list = list.filter((lead) => lead.source?.toLowerCase() === filters.source.toLowerCase());
    }
    if (filters.property_type.trim()) {
      const q = filters.property_type.toLowerCase();
      list = list.filter((lead) => lead.property_type?.toLowerCase().includes(q));
    }
    if (filters.location.trim()) {
      const q = filters.location.toLowerCase();
      list = list.filter((lead) => lead.location?.toLowerCase().includes(q));
    }
    if (filters.budget.trim()) {
      const q = filters.budget.toLowerCase();
      list = list.filter((lead) => lead.budget?.toLowerCase().includes(q));
    }
    if (filters.date_range !== 'all_time') {
      list = list.filter((lead) => matchesDateRange(lead.created_at, filters.date_range));
    }

    return filterBySearch(list, search, (lead) => [
      lead.name,
      lead.phone,
      lead.email,
      lead.source,
      lead.property_type,
      lead.location,
      lead.budget,
      lead.stage,
      lead.lead_status,
      lead.client_type,
    ]);
  }, [leads, search, clientFilter, filters]);

  const handleEdit = (lead: Lead) => {
    setSelectedLead(lead);
    setEditDialogOpen(true);
  };

  const handleDelete = async (leadId: string, leadName: string) => {
    try {
      await deleteLead.mutateAsync(leadId);
      toast.success(`${leadName} has been deleted successfully`);
    } catch (error) {
      toast.error(`Failed to delete ${leadName}`);
    }
  };

  const checkExistingConversation = async (phoneNumber: string, companyId: string) => {
    try {
      const { data, error } = await supabase
        .from('whatsapp_conversations')
        .select('id, contact_name')
        .eq('contact_phone', phoneNumber)
        .eq('company_id', companyId)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        console.error('Error checking existing conversation:', error);
        return null;
      }

      return data || null;
    } catch (error) {
      console.error('Error in checkExistingConversation:', error);
      return null;
    }
  };

  const updateConversationName = async (conversationId: string, contactName: string) => {
    try {
      const { error } = await supabase
        .from('whatsapp_conversations')
        .update({ contact_name: contactName })
        .eq('id', conversationId);

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('Error updating conversation name:', error);
      throw error;
    }
  };

  const handleAddToWhatsApp = async (lead: Lead) => {
    try {
      // Validate required fields
      if (!lead.phone || !lead.name) {
        toast.error('Lead phone and name are required');
        return;
      }

      // Validate company_id
      if (!lead.company_id) {
        toast.error('Lead company information is missing');
        return;
      }

      // Format phone number with +91 country code if not already present
      const phoneNumber = lead.phone.startsWith('+91') ? lead.phone : `+91${lead.phone}`;

      // Check if conversation with this phone number already exists
      const existingConversation = await checkExistingConversation(phoneNumber, lead.company_id);

      if (existingConversation) {
        // If conversation exists but has no name, update it
        if (!existingConversation.contact_name || existingConversation.contact_name.trim() === '') {
          await updateConversationName(existingConversation.id, lead.name);
          toast.success(`Contact name updated for ${phoneNumber}`);
        } else {
          // If conversation exists and already has a name, show message
          toast.info(`Contact ${phoneNumber} already exists in WhatsApp inbox`);
        }
        return;
      }

      // Create new conversation if it doesn't exist
      await createWhatsAppConversation.mutateAsync({
        contact_phone: phoneNumber,
        contact_name: lead.name,
        company_id: lead.company_id,
        last_message_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error adding lead to WhatsApp:', error);
      toast.error('Failed to add lead to WhatsApp');
    }
  };

  const updateLead = useUpdateLead();

  const handleAddToTelephony = async (lead: Lead) => {
    try {
      await updateLead.mutateAsync({
        id: lead.id,
        is_telephony_enabled: true
      });
      toast.success('Lead successfully added to the Telephony queue.');
    } catch (error) {
      console.error('Error adding lead to telephony:', error);
      toast.error('Failed to add lead to Telephony queue');
    }
  };

  const handleImport = async (data: Record<string, string>[]) => {
    let successCount = 0;
    const errors: string[] = [];

    for (const row of data) {
      // Rows are pre-keyed by the column-mapping dialog (canonical keys)
      const name = row['Name'];
      const phone = row['Phone'];
      const email = row['Email'];
      const budget = row['Budget'];
      const location = row['Location'];
      const property_type = row['Property Type'];
      const client_type_raw = row['Client Type'] || '';
      const client_type = client_type_raw.toLowerCase().includes('seller') ? 'seller' : 'buyer';
      const source = row['Source'];
      const stage = row['Stage'];

      if (!name || !phone) {
        errors.push(`Row missing required fields (Name and Phone)`);
        continue;
      }

      const validStages = ['new', 'contacted', 'follow-up', 'site-visit', 'negotiation', 'closed-won', 'closed-lost'];
      const normalizedStage = stage && validStages.includes(stage.toLowerCase())
        ? (stage.toLowerCase() as any)
        : 'new';

      try {
        await createLead.mutateAsync({
          name: name.trim(),
          phone: normalizePhone(phone),
          email: email?.trim() || null,
          budget: budget?.trim() || 'Not Specified',
          location: location?.trim() || null,
          property_type: property_type?.trim() || null,
          client_type,
          source: source?.trim() || 'CSV Import',
          stage: normalizedStage,
        });
        successCount++;
      } catch (err: any) {
        errors.push(`Failed to import ${name}: ${err.message || 'Unknown error'}`);
      }
    }

    if (errors.length > 0) {
      console.error(errors);
      if (successCount === 0) {
        throw new Error(`All imports failed. e.g. ${errors[0]}`);
      } else {
        toast.warning(`Imported ${successCount} leads, but ${errors.length} failed.`);
      }
    }
  };


  const handleExport = () => {
    if (!filteredLeads || filteredLeads.length === 0) {
      toast.error('No leads available to export');
      return;
    }
    const headers = [
      { key: 'name', label: 'Name' },
      { key: 'client_type', label: 'Client Type' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'budget', label: 'Budget' },
      { key: 'location', label: 'Location' },
      { key: 'property_type', label: 'Property Type' },
      { key: 'source', label: 'Source' },
      { key: 'stage', label: 'Stage' },
      { key: 'created_at', label: 'Created At' },
    ];
    const formattedLeads = filteredLeads.map(lead => ({
      ...lead,
      client_type: lead.client_type === 'seller' ? 'Seller' : 'Buyer',
      phone: lead.phone ? `\u200B${lead.phone}` : '', // Zero-width space preserves formatting/text in Excel
      created_at: lead.created_at ? format(new Date(lead.created_at), 'yyyy-MM-dd HH:mm:ss') : '',
    }));
    const csvContent = generateCSV(headers, formattedLeads);
    downloadCSV(csvContent, 'real_estate_leads.csv');
    toast.success('Leads exported successfully');
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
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

          <div className="h-5 w-px bg-border hidden sm:block mx-1" />

          <Button
            variant={clientFilter === 'buyer' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setClientFilter(prev => prev === 'buyer' ? 'all' : 'buyer')}
            className={cn(
              "flex-1 sm:flex-none transition-all",
              clientFilter === 'buyer'
                ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-sm"
                : "hover:border-emerald-500/50 hover:text-emerald-600"
            )}
          >
            <UserCheck className="w-4 h-4 mr-1.5" />
            Buyer Only
            <span className={cn(
              "ml-1.5 px-1.5 py-0.5 text-[11px] rounded-full font-semibold leading-none",
              clientFilter === 'buyer' ? "bg-white/20 text-white" : "bg-secondary text-muted-foreground"
            )}>
              {buyerCount}
            </span>
          </Button>

          <Button
            variant={clientFilter === 'seller' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setClientFilter(prev => prev === 'seller' ? 'all' : 'seller')}
            className={cn(
              "flex-1 sm:flex-none transition-all",
              clientFilter === 'seller'
                ? "bg-purple-600 hover:bg-purple-700 text-white border-purple-600 shadow-sm"
                : "hover:border-purple-500/50 hover:text-purple-600"
            )}
          >
            <Building2 className="w-4 h-4 mr-1.5" />
            Seller Only
            <span className={cn(
              "ml-1.5 px-1.5 py-0.5 text-[11px] rounded-full font-semibold leading-none",
              clientFilter === 'seller' ? "bg-white/20 text-white" : "bg-secondary text-muted-foreground"
            )}>
              {sellerCount}
            </span>
          </Button>

          {clientFilter !== 'all' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setClientFilter('all')}
              className="text-xs text-muted-foreground hover:text-foreground h-8 px-2"
            >
              Show All ({leads?.length || 0})
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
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
                  <h4 className="font-semibold text-sm text-foreground tracking-tight">Filter Real Estate Leads</h4>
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
                      {stageOptions.map(opt => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Lead Status */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Lead Status</Label>
                  <Select
                    value={filters.lead_status}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, lead_status: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="hot">Hot</SelectItem>
                      <SelectItem value="warm">Warm</SelectItem>
                      <SelectItem value="cold">Cold</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Assigned To */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Assigned Member</Label>
                  <Select
                    value={filters.assigned_to}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, assigned_to: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Members" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Members</SelectItem>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {(profiles || []).map(p => (
                        <SelectItem key={p.user_id} value={p.user_id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Source */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Lead Source</Label>
                  <Select
                    value={filters.source}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, source: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Sources" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Sources</SelectItem>
                      {availableSources.map(src => (
                        <SelectItem key={src} value={src}>{src}</SelectItem>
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

                {/* Property Type Filter */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Property Type</Label>
                  <Input
                    placeholder="e.g., 2 BHK, Villa, Plot"
                    value={filters.property_type}
                    onChange={(e) => setFilters(prev => ({ ...prev, property_type: e.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>

                {/* Location Filter */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Location</Label>
                  <Input
                    placeholder="e.g., Pune, Baner, Wakad"
                    value={filters.location}
                    onChange={(e) => setFilters(prev => ({ ...prev, location: e.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>

                {/* Budget Filter */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Budget</Label>
                  <Input
                    placeholder="e.g., 50 Lakhs, 1 Cr"
                    value={filters.budget}
                    onChange={(e) => setFilters(prev => ({ ...prev, budget: e.target.value }))}
                    className="h-8 text-xs"
                  />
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
              Stage: <strong className="capitalize">{filters.stage.replace(/-/g, ' ')}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, stage: 'all' }))}
              />
            </span>
          )}
          {filters.lead_status !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Status: <strong className="capitalize">{filters.lead_status}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, lead_status: 'all' }))}
              />
            </span>
          )}
          {filters.assigned_to !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Assignee: <strong>
                {filters.assigned_to === 'unassigned'
                  ? 'Unassigned'
                  : profiles?.find(p => p.user_id === filters.assigned_to)?.name || 'Member'}
              </strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, assigned_to: 'all' }))}
              />
            </span>
          )}
          {filters.source !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Source: <strong>{filters.source}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, source: 'all' }))}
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
          {filters.property_type.trim() !== '' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Property: <strong>{filters.property_type}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, property_type: '' }))}
              />
            </span>
          )}
          {filters.location.trim() !== '' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Location: <strong>{filters.location}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, location: '' }))}
              />
            </span>
          )}
          {filters.budget.trim() !== '' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Budget: <strong>{filters.budget}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, budget: '' }))}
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
        sampleHeaders={['Name', 'Phone', 'Email', 'Budget', 'Location', 'Property Type', 'Client Type', 'Source', 'Stage']}
        title="Import Real Estate Leads"
        templateFileName="real_estate_leads_template.csv"
      />

      {/* Content */}
      {viewMode === 'pipeline' ? (
        <LeadPipeline
          leads={filteredLeads}
          clientFilter={clientFilter}
          onOpenHistory={(lead) => {
            setSelectedHistoryLeadId(lead.id);
            setSelectedHistoryLeadName(lead.name);
            setHistorySheetOpen(true);
          }}
        />
      ) : (
        <div className="card-elevated overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-secondary">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Name</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contact</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Property</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Budget</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Assigned To</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Stage</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Last Contact</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3"><Skeleton className="h-10 w-40" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-8 w-32" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-8 w-24" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-8 w-20" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-6 w-16" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-6 w-16" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-6 w-16" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-8 w-24" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-8 w-16" /></td>
                  </tr>
                ))
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    {search.trim() ? 'No leads match your search.' : 'No leads found. Add your first lead to get started.'}
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-secondary/50 transition-colors cursor-pointer">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-xs">
                          {lead.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="font-medium text-foreground text-sm flex items-center gap-2">
                            {lead.name}
                            <span className={cn(
                              "text-[10px] font-semibold px-1.5 py-0.5 rounded border leading-none",
                              lead.client_type === 'seller'
                                ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800"
                                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                            )}>
                              {lead.client_type === 'seller' ? 'Seller' : 'Buyer'}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">{lead.source || 'Unknown'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-foreground">{lead.phone}</p>
                      <p className="text-xs text-muted-foreground">{lead.email || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-foreground">{lead.property_type || '-'}</p>
                      <p className="text-xs text-muted-foreground">{lead.location || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-primary">{lead.budget || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <AssignLeadSelect leadId={lead.id} assignedTo={lead.assigned_to} />
                    </td>
                    <td className="px-4 py-3">
                      <LeadStatusSelect leadId={lead.id} leadStatus={lead.lead_status} />
                    </td>
                    <td className="px-4 py-3">
                      <StageSelect leadId={lead.id} stage={lead.stage} />
                    </td>
                    <td className="px-4 py-3 text-sm text-foreground">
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
                                  setSelectedHistoryLeadName(lead.name);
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
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToWhatsApp(lead);
                          }}
                          title="Add to WhatsApp"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToTelephony(lead);
                          }}
                          title="Add to Telephony"
                        >
                          <Phone className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEdit(lead);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Lead</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete {lead.name}? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDelete(lead.id, lead.name)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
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

      {/* Edit Dialog */}
      <EditLeadDialog
        lead={selectedLead}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
      />

      <LeadHistorySheet
        leadId={selectedHistoryLeadId ?? ''}
        leadType="real_estate"
        leadName={selectedHistoryLeadName}
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
      />
    </div>
  );
}
