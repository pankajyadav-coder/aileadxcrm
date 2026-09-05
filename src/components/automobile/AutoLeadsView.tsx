import { useState, useMemo } from 'react';
import { AutoLeadPipeline } from './AutoLeadPipeline';
import { useAutoLeads, useCreateAutoLead, useUpdateAutoLead, useDeleteAutoLead, type AutoLead } from '@/hooks/useAutoLeads';
import { LayoutGrid, List, Filter, Download, Upload, MessageCircle, Phone, History, Edit, Trash2, X, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { LeadHistorySheet } from '@/components/history/LeadHistorySheet';
import { useCreateWhatsAppConversation } from '@/hooks/useWhatsApp';
import { useProfiles } from '@/hooks/useProfiles';
import { supabase } from '@/integrations/supabase/client';
import { EditAutoLeadDialog } from './EditAutoLeadDialog';
import { format } from 'date-fns';
import { useSectionSearch } from '@/hooks/useSectionSearch';
import { filterBySearch } from '@/lib/sectionSearch';
import { ImportCSVDialog } from '@/components/leads/ImportCSVDialog';
import type { FieldDef } from '@/components/leads/ImportCSVDialog';
import { generateCSV, downloadCSV, normalizePhone } from '@/lib/csvUtils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { matchesDateRange, DATE_RANGE_OPTIONS } from '@/lib/dateFilters';

const AUTO_LEAD_FIELD_DEFS: FieldDef[] = [
  { key: 'Name', label: 'Name', required: true, aliases: ['name', 'fullname', 'leadname', 'customername', 'clientname', 'contactname', 'firstname'] },
  { key: 'Phone', label: 'Phone / Mobile', required: true, aliases: ['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'mobilenumber', 'contact', 'contactno', 'cell', 'whatsapp', 'ph', 'number'] },
  { key: 'Email', label: 'Email', required: false, aliases: ['email', 'emailaddress', 'emailid', 'mail'] },
  { key: 'Vehicle Type', label: 'Vehicle Type (car/bike)', required: false, aliases: ['vehicletype', 'type', 'preferredvehicletype', 'vehiclecategory'] },
  { key: 'Brand', label: 'Preferred Brand', required: false, aliases: ['brand', 'preferredbrand', 'make', 'carbrand', 'vehiclebrand'] },
  { key: 'Model', label: 'Preferred Model', required: false, aliases: ['model', 'preferredmodel', 'carmodel', 'vehiclemodel'] },
  { key: 'Budget Min', label: 'Budget Min', required: false, aliases: ['budgetmin', 'minbudget', 'budgetfrom', 'budgetlow'] },
  { key: 'Budget Max', label: 'Budget Max', required: false, aliases: ['budgetmax', 'maxbudget', 'budgetto', 'budget'] },
  { key: 'Source', label: 'Source', required: false, aliases: ['source', 'leadsource', 'referral', 'channel'] },
  { key: 'Status', label: 'Status / Stage', required: false, aliases: ['status', 'state', 'stage', 'leadstatus', 'leadstage'] },
];

// Cast supabase to any to bypass type checking for automobile tables
const supabaseAny = supabase as any;

function AssignLeadSelect({ leadId, assignedTo }: { leadId: string, assignedTo?: string }) {
  const { data: profiles, isLoading } = useProfiles();
  const updateLead = useUpdateAutoLead();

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

const statusOptions = [
  { value: 'new_lead', label: 'New Lead' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'test_drive_scheduled', label: 'Test Drive Scheduled' },
  { value: 'quotation_shared', label: 'Quotation Shared' },
  { value: 'negotiation_final_discussion', label: 'Negotiation / Final Discussion' },
  { value: 'booking_done', label: 'Booking Done' },
  { value: 'delivered_sold', label: 'Delivered / Sold' },
];

function StatusSelect({ leadId, status } : { leadId: string, status: string }) {
  const updateLead = useUpdateAutoLead();
  return (
    <Select
      value={status || 'new'}
      onValueChange={value => updateLead.mutate({ id: leadId, status: value })}
      disabled={updateLead.isPending}
    >
      <SelectTrigger className="h-7 w-36 text-xs bg-background">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {statusOptions.map(opt => (
          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AutoLeadsView() {
  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState({
    status: 'all',
    preferred_vehicle_type: 'all',
    preferred_brand: 'all',
    source: 'all',
    assigned_to: 'all',
    financing_needed: 'all',
    test_drive_requested: 'all',
    date_range: 'all_time',
  });
  const { data: leads, isLoading } = useAutoLeads();
  const { data: profiles } = useProfiles();
  const deleteLead = useDeleteAutoLead();
  const createLead = useCreateAutoLead();
  const createWhatsAppConversation = useCreateWhatsAppConversation();
  const [editLeadOpen, setEditLeadOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<AutoLead | null>(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [selectedHistoryLeadId, setSelectedHistoryLeadId] = useState<string | null>(null);
  const [selectedHistoryLeadName, setSelectedHistoryLeadName] = useState('');
  const { search } = useSectionSearch();
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const availableBrands = useMemo(() => {
    const defaults = ['Maruti Suzuki', 'Hyundai', 'Tata Motors', 'Mahindra', 'Toyota', 'Honda', 'Kia', 'Volkswagen', 'Skoda', 'MG', 'BMW', 'Mercedes-Benz', 'Audi', 'Other'];
    const leadBrands = (leads || []).map(l => l.preferred_brand).filter(Boolean) as string[];
    return Array.from(new Set([...defaults, ...leadBrands])).sort();
  }, [leads]);

  const availableSources = useMemo(() => {
    const defaults = ['Website', 'Walk-in', 'Facebook Ads', 'Google Ads', 'CarDekho', 'CarWale', 'Referral', 'Phone Inquiry', 'Other'];
    const leadSources = (leads || []).map(l => l.source).filter(Boolean) as string[];
    return Array.from(new Set([...defaults, ...leadSources])).sort();
  }, [leads]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.status !== 'all') count++;
    if (filters.preferred_vehicle_type !== 'all') count++;
    if (filters.preferred_brand !== 'all') count++;
    if (filters.source !== 'all') count++;
    if (filters.assigned_to !== 'all') count++;
    if (filters.financing_needed !== 'all') count++;
    if (filters.test_drive_requested !== 'all') count++;
    if (filters.date_range !== 'all_time') count++;
    return count;
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      status: 'all',
      preferred_vehicle_type: 'all',
      preferred_brand: 'all',
      source: 'all',
      assigned_to: 'all',
      financing_needed: 'all',
      test_drive_requested: 'all',
      date_range: 'all_time',
    });
  };

  const filteredLeads = useMemo(() => {
    let list = leads || [];

    if (filters.status !== 'all') {
      list = list.filter((l) => l.status === filters.status);
    }
    if (filters.preferred_vehicle_type !== 'all') {
      list = list.filter((l) => l.preferred_vehicle_type?.toLowerCase() === filters.preferred_vehicle_type.toLowerCase());
    }
    if (filters.preferred_brand !== 'all') {
      list = list.filter((l) => l.preferred_brand?.toLowerCase() === filters.preferred_brand.toLowerCase());
    }
    if (filters.assigned_to === 'unassigned') {
      list = list.filter((l) => !l.assigned_to);
    } else if (filters.assigned_to !== 'all') {
      list = list.filter((l) => l.assigned_to === filters.assigned_to);
    }
    if (filters.source !== 'all') {
      list = list.filter((l) => l.source?.toLowerCase() === filters.source.toLowerCase());
    }
    if (filters.financing_needed === 'yes') {
      list = list.filter((l) => l.financing_needed === true);
    } else if (filters.financing_needed === 'no') {
      list = list.filter((l) => !l.financing_needed);
    }
    if (filters.test_drive_requested === 'yes') {
      list = list.filter((l) => l.test_drive_requested === true);
    } else if (filters.test_drive_requested === 'no') {
      list = list.filter((l) => !l.test_drive_requested);
    }
    if (filters.date_range !== 'all_time') {
      list = list.filter((l) => matchesDateRange(l.created_at, filters.date_range));
    }

    return filterBySearch(list, search, (lead) => [
      lead.name,
      lead.phone,
      lead.email,
      lead.preferred_brand,
      lead.preferred_model,
      lead.budget_min != null ? String(lead.budget_min) : undefined,
      lead.budget_max != null ? String(lead.budget_max) : undefined,
      lead.status,
      lead.source,
    ]);
  }, [leads, search, filters]);

  const handleDelete = async (leadId: string, leadName: string) => {
    try {
      await deleteLead.mutateAsync(leadId);
      toast.success(`${leadName} has been deleted successfully`);
    } catch (error) {
      toast.error(`Failed to delete ${leadName}`);
    }
  };

  const handleEditLead = (lead: AutoLead) => {
    setSelectedLead(lead);
    setEditLeadOpen(true);
  };

  const checkExistingConversation = async (phoneNumber: string, companyId: string) => {
    const { data, error } = await supabaseAny
      .from('whatsapp_conversations')
      .select('*')
      .eq('contact_phone', phoneNumber)
      .eq('company_id', companyId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  };

  const updateConversationName = async (conversationId: string, name: string) => {
    const { error } = await supabaseAny
      .from('whatsapp_conversations')
      .update({ contact_name: name })
      .eq('id', conversationId);

    if (error) throw error;
  };

  const handleAddToWhatsApp = async (lead: AutoLead) => {
    try {
      if (!lead.phone || !lead.name || !lead.company_id) {
        toast.error('Lead phone, name, and company information are required');
        return;
      }
      const phoneNumber = lead.phone.startsWith('+91') ? lead.phone : `+91${lead.phone}`;
      const existingConversation = await checkExistingConversation(phoneNumber, lead.company_id);
      if (existingConversation) {
        if (!existingConversation.contact_name || existingConversation.contact_name.trim() === '') {
          await updateConversationName(existingConversation.id, lead.name);
          toast.success(`Contact name updated for ${phoneNumber}`);
        } else {
          toast.info(`Contact ${phoneNumber} already exists in WhatsApp inbox`);
        }
        return;
      }
      await createWhatsAppConversation.mutateAsync({
        contact_phone: phoneNumber,
        contact_name: lead.name,
        company_id: lead.company_id,
        last_message_at: new Date().toISOString(),
      });
      toast.success(`Lead ${lead.name} added to WhatsApp inbox`);
    } catch (error) {
      console.error('Error adding lead to WhatsApp:', error);
      toast.error('Failed to add lead to WhatsApp');
    }
  };

  const updateLead = useUpdateAutoLead();

  const handleAddToTelephony = async (lead: AutoLead) => {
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
      const name = row['Name'];
      const phone = row['Phone'];
      const email = row['Email'];
      const vehicleType = row['Vehicle Type'];
      const brand = row['Brand'];
      const model = row['Model'];
      const budgetMin = row['Budget Min'];
      const budgetMax = row['Budget Max'];
      const source = row['Source'];
      const status = row['Status'];
      if (!name || !phone) {
        errors.push('Row missing required fields (Name and Phone)');
        continue;
      }
      try {
        await createLead.mutateAsync({
          name: name.trim(),
          phone: normalizePhone(phone),
          email: email?.trim() || null,
          preferred_vehicle_type: vehicleType?.trim() as any || null,
          preferred_brand: brand?.trim() || null,
          preferred_model: model?.trim() || null,
          budget_min: budgetMin ? parseFloat(budgetMin.replace(/[^0-9.]/g, '')) || null : null,
          budget_max: budgetMax ? parseFloat(budgetMax.replace(/[^0-9.]/g, '')) || null : null,
          financing_needed: false,
          insurance_needed: false,
          test_drive_requested: false,
          source: source?.trim() || 'CSV Import',
          status: status?.trim() || 'new_lead',
          notes: [],
          tags: []
        });
        successCount++;
      } catch (err: any) {
        errors.push(`Failed to import ${name}: ${err.message || 'Unknown error'}`);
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
      { key: 'name', label: 'Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'preferred_vehicle_type', label: 'Preferred Vehicle Type' },
      { key: 'preferred_brand', label: 'Preferred Brand' },
      { key: 'preferred_model', label: 'Preferred Model' },
      { key: 'budget_min', label: 'Budget Min' },
      { key: 'budget_max', label: 'Budget Max' },
      { key: 'source', label: 'Source' },
      { key: 'status', label: 'Status' },
      { key: 'created_at', label: 'Created At' },
    ];
    const formattedLeads = filteredLeads.map(lead => ({
      ...lead,
      phone: lead.phone ? `\u200B${lead.phone}` : '',
      created_at: lead.created_at ? format(new Date(lead.created_at), 'yyyy-MM-dd HH:mm:ss') : '',
    }));
    const csvContent = generateCSV(headers, formattedLeads);
    downloadCSV(csvContent, 'automobile_leads.csv');
    toast.success('Leads exported successfully');
  };

  const autoStageOptions = [
    { value: 'new_lead', label: 'New Lead' },
    { value: 'contacted', label: 'Contacted' },
    { value: 'test_drive_scheduled', label: 'Test Drive Scheduled' },
    { value: 'quotation_shared', label: 'Quotation Shared' },
    { value: 'negotiation_final_discussion', label: 'Negotiation / Final Discussion' },
    { value: 'booking_done', label: 'Booking Done' },
    { value: 'delivered_sold', label: 'Delivered / Sold' },
  ];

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
                  <h4 className="font-semibold text-sm text-foreground tracking-tight">Filter Automobile Leads</h4>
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
                    value={filters.status}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, status: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Stages" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Stages</SelectItem>
                      {autoStageOptions.map(opt => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Preferred Brand */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Preferred Brand</Label>
                  <Select
                    value={filters.preferred_brand}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, preferred_brand: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Brands" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Brands</SelectItem>
                      {availableBrands.map(b => (
                        <SelectItem key={b} value={b}>{b}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Vehicle Type */}
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Vehicle Type</Label>
                  <Select
                    value={filters.preferred_vehicle_type}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, preferred_vehicle_type: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All Vehicle Types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Vehicle Types</SelectItem>
                      <SelectItem value="car">Car</SelectItem>
                      <SelectItem value="bike">Bike / Two-Wheeler</SelectItem>
                      <SelectItem value="commercial">Commercial</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Assigned Member */}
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

                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Financing Requirement</Label>
                  <Select
                    value={filters.financing_needed}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, financing_needed: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="yes">Needs Finance</SelectItem>
                      <SelectItem value="no">No Finance Needed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1 block">Test Drive Requested</Label>
                  <Select
                    value={filters.test_drive_requested}
                    onValueChange={(val) => setFilters(prev => ({ ...prev, test_drive_requested: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="yes">Test Drive Requested</SelectItem>
                      <SelectItem value="no">No Test Drive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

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

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-secondary/50 border border-border/80 text-xs">
          <span className="text-muted-foreground font-medium mr-1 text-xs">Active filters:</span>
          {filters.status !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Stage: <strong>{autoStageOptions.find(s => s.value === filters.status)?.label || filters.status}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, status: 'all' }))}
              />
            </span>
          )}
          {filters.preferred_brand !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Brand: <strong>{filters.preferred_brand}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, preferred_brand: 'all' }))}
              />
            </span>
          )}
          {filters.preferred_vehicle_type !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Type: <strong className="capitalize">{filters.preferred_vehicle_type}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, preferred_vehicle_type: 'all' }))}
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
          {filters.financing_needed !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Finance: <strong>{filters.financing_needed === 'yes' ? 'Needs Finance' : 'No Finance'}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, financing_needed: 'all' }))}
              />
            </span>
          )}
          {filters.test_drive_requested !== 'all' && (
            <span className="inline-flex items-center gap-1.5 bg-background px-2.5 py-1 rounded-md border border-border/80 text-xs text-foreground shadow-xs">
              Test Drive: <strong>{filters.test_drive_requested === 'yes' ? 'Requested' : 'None'}</strong>
              <X
                className="w-3.5 h-3.5 cursor-pointer text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setFilters(prev => ({ ...prev, test_drive_requested: 'all' }))}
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
        sampleHeaders={['Name', 'Phone', 'Email', 'Preferred Vehicle Type', 'Preferred Brand', 'Preferred Model', 'Budget Min', 'Budget Max', 'Source', 'Status']}
        fieldDefs={AUTO_LEAD_FIELD_DEFS}
        title="Import Automobile Leads"
        templateFileName="automobile_leads_template.csv"
      />

      {/* Content */}
      {viewMode === 'pipeline' ? (
        <AutoLeadPipeline
          leads={filteredLeads}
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
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Customer</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contact</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Interest</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Budget</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Assigned To</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Created</th>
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
                          <p className="font-medium text-foreground text-sm">{lead.name}</p>
                          <p className="text-xs text-muted-foreground">{lead.source || 'Unknown'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-foreground">{lead.phone}</p>
                      <p className="text-xs text-muted-foreground">{lead.email || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-foreground">{lead.preferred_brand || '-'}</p>
                      <p className="text-xs text-muted-foreground">{lead.preferred_model || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-primary">
                        {lead.budget_min && lead.budget_max
                          ? `₹${lead.budget_min.toLocaleString()} - ₹${lead.budget_max.toLocaleString()}`
                          : '-'
                        }
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <AssignLeadSelect leadId={lead.id} assignedTo={lead.assigned_to} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusSelect leadId={lead.id} status={lead.status || 'new'} />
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
                            handleEditLead(lead);
                          }}
                          title="Edit Lead"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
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

      {/* Edit Auto Lead Dialog */}
      <EditAutoLeadDialog
        lead={selectedLead}
        open={editLeadOpen}
        onOpenChange={(open) => {
          setEditLeadOpen(open);
          if (!open) setSelectedLead(null);
        }}
      />

      <LeadHistorySheet
        leadId={selectedHistoryLeadId ?? ''}
        leadType="automobile"
        leadName={selectedHistoryLeadName}
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
      />
    </div>
  );
}
