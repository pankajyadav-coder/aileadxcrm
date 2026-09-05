-- Fix: user_roles table was missing the updated_at column
-- The trigger update_user_roles_updated_at was already set up expecting this column,
-- causing "record new has no field updated_at" when updating a team member's role.

ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();
