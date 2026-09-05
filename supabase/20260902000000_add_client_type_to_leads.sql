-- Migration: Add client_type column to public.leads table
-- Distinguishes real estate clients as either 'buyer' or 'seller'

ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS client_type TEXT DEFAULT 'buyer';

COMMENT ON COLUMN public.leads.client_type IS 'Distinguishes client role: buyer or seller';
