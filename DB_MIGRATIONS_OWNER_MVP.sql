-- ### DB MIGRATIONS FOR OWNER MVP ###

-- 1. Marketers Table
CREATE TABLE public.marketers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  parent_id uuid NULL,
  owner_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT marketers_pkey PRIMARY KEY (id),
  CONSTRAINT marketers_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id),
  CONSTRAINT marketers_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.marketers(id)
);

-- Enable RLS
ALTER TABLE public.marketers ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX marketers_parent_id_idx ON public.marketers USING btree (parent_id);
CREATE INDEX marketers_owner_id_idx ON public.marketers USING btree (owner_id);

-- 2. Add marketer_id to cafeterias table
ALTER TABLE public.cafeterias ADD COLUMN marketer_id uuid NULL;
ALTER TABLE public.cafeterias ADD CONSTRAINT cafeterias_marketer_id_fkey FOREIGN KEY (marketer_id) REFERENCES public.marketers(id);
CREATE INDEX cafeterias_marketer_id_idx ON public.cafeterias USING btree (marketer_id);


-- 3. Conversion and Commission Config Tables
CREATE TABLE public.conversion_configs (
  id smallint NOT NULL GENERATED ALWAYS AS IDENTITY,
  points_per_dollar numeric(10, 4) NOT NULL DEFAULT 100.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversion_configs_pkey PRIMARY KEY (id)
);

CREATE TABLE public.commission_configs (
  id smallint NOT NULL GENERATED ALWAYS AS IDENTITY,
  rate_direct_parent_percent numeric(5, 2) NOT NULL,
  rate_grandparent_percent numeric(5, 2) NOT NULL,
  rate_owner_percent numeric(5, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commission_configs_pkey PRIMARY KEY (id)
);

-- Enable RLS
ALTER TABLE public.conversion_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_configs ENABLE ROW LEVEL SECURITY;

-- Seed initial config data
INSERT INTO public.conversion_configs (points_per_dollar) VALUES (100.00);
INSERT INTO public.commission_configs (rate_direct_parent_percent, rate_grandparent_percent, rate_owner_percent) VALUES (40.00, 15.00, 45.00);

-- 4. Recharge Requests Table
CREATE TABLE public.recharge_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  cafeteria_id uuid NOT NULL,
  amount numeric(10, 2) NOT NULL,
  proof_image_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz NULL,
  notes text NULL,
  CONSTRAINT recharge_requests_pkey PRIMARY KEY (id),
  CONSTRAINT recharge_requests_cafeteria_id_fkey FOREIGN KEY (cafeteria_id) REFERENCES public.cafeterias(id)
);

-- Enable RLS
ALTER TABLE public.recharge_requests ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX recharge_requests_cafeteria_id_idx ON public.recharge_requests USING btree (cafeteria_id);
CREATE INDEX recharge_requests_status_idx ON public.recharge_requests USING btree (status);

-- 5. Support Tickets Table
CREATE TABLE public.support_tickets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  cafeteria_id uuid NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'open'::text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_tickets_pkey PRIMARY KEY (id),
  CONSTRAINT support_tickets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
  CONSTRAINT support_tickets_cafeteria_id_fkey FOREIGN KEY (cafeteria_id) REFERENCES public.cafeterias(id)
);

-- Enable RLS
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX support_tickets_user_id_idx ON public.support_tickets USING btree (user_id);
CREATE INDEX support_tickets_status_idx ON public.support_tickets USING btree (status);

-- 6. RLS Policies

-- Function to get all descendants of a marketer
CREATE OR REPLACE FUNCTION get_all_descendants(p_marketer_id uuid) RETURNS TABLE(marketer_id uuid) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE marketer_tree AS (
    SELECT id FROM public.marketers WHERE id = p_marketer_id
    UNION ALL
    SELECT m.id FROM public.marketers m JOIN marketer_tree mt ON m.parent_id = mt.id
  )
  SELECT id FROM marketer_tree;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Marketers RLS
CREATE POLICY "Owner can see all marketers" ON public.marketers FOR SELECT USING (true);
CREATE POLICY "Marketer can see their own subtree" ON public.marketers FOR SELECT USING (id IN (SELECT marketer_id FROM get_all_descendants((SELECT id FROM public.marketers WHERE owner_id = auth.uid()))));
CREATE POLICY "Owner can manage marketers" ON public.marketers FOR ALL USING (true);

-- Cafeterias RLS
CREATE POLICY "Owner can see all cafeterias" ON public.cafeterias FOR SELECT USING (true);
CREATE POLICY "Marketer can see their subtree cafeterias" ON public.cafeterias FOR SELECT USING (marketer_id IN (SELECT marketer_id FROM get_all_descendants((SELECT id FROM public.marketers WHERE owner_id = auth.uid()))));
CREATE POLICY "Cafe admin can see their own cafeteria" ON public.cafeterias FOR SELECT USING (id = (SELECT cafeteria_id FROM public.staff WHERE id = auth.uid()));
CREATE POLICY "Owner can manage cafeterias" ON public.cafeterias FOR ALL USING (true);

-- Ledger Entries RLS
CREATE POLICY "Owner can see all ledger entries" ON public.ledger_entries FOR SELECT USING (true);
CREATE POLICY "Marketer can see their subtree ledger entries" ON public.ledger_entries FOR SELECT USING (cafeteria_id IN (SELECT id FROM public.cafeterias WHERE marketer_id IN (SELECT marketer_id FROM get_all_descendants((SELECT id FROM public.marketers WHERE owner_id = auth.uid())))));
CREATE POLICY "Cafe admin can see their own ledger entries" ON public.ledger_entries FOR SELECT USING (cafeteria_id = (SELECT cafeteria_id FROM public.staff WHERE id = auth.uid()));

-- Recharge Requests RLS
CREATE POLICY "Owner can see all recharge requests" ON public.recharge_requests FOR SELECT USING (true);
CREATE POLICY "Cafe admin can see their own recharge requests" ON public.recharge_requests FOR SELECT USING (cafeteria_id = (SELECT cafeteria_id FROM public.staff WHERE id = auth.uid()));
CREATE POLICY "Owner can manage recharge requests" ON public.recharge_requests FOR ALL USING (true);

-- Support Tickets RLS
CREATE POLICY "Owner can see all support tickets" ON public.support_tickets FOR SELECT USING (true);
CREATE POLICY "User can see their own support tickets" ON public.support_tickets FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Owner can manage support tickets" ON public.support_tickets FOR ALL USING (true);
