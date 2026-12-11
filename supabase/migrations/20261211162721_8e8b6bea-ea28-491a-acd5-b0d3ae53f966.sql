CREATE TABLE public.service_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  summary text NOT NULL DEFAULT '',
  description text,
  features text[] NOT NULL DEFAULT '{}',
  deliverables text[] NOT NULL DEFAULT '{}',
  base_price_cents bigint NOT NULL DEFAULT 0 CHECK (base_price_cents >= 0),
  price_is_starting_at boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  delivery_timeframe text,
  payment_options text[] NOT NULL DEFAULT '{full}',
  deposit_type text NOT NULL DEFAULT 'percent' CHECK (deposit_type IN ('percent','fixed')),
  deposit_value bigint NOT NULL DEFAULT 50 CHECK (deposit_value >= 0),
  payment_terms text,
  requires_custom_quote boolean NOT NULL DEFAULT false,
  add_ons jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_packages_payment_options_valid CHECK (payment_options <@ ARRAY['full','deposit','custom']::text[] AND cardinality(payment_options) > 0)
);
CREATE INDEX service_packages_active_order_idx ON public.service_packages (active, display_order);

GRANT SELECT ON public.service_packages TO anon, authenticated;
GRANT ALL ON public.service_packages TO service_role;
ALTER TABLE public.service_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active packages" ON public.service_packages
  FOR SELECT TO anon, authenticated USING (active = true);
CREATE POLICY "Admins can view all packages" ON public.service_packages
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER service_packages_touch_updated_at BEFORE UPDATE ON public.service_packages
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.service_packages (slug, name, category, summary, features, deliverables, base_price_cents, price_is_starting_at, featured, display_order, delivery_timeframe, payment_options, deposit_type, deposit_value, payment_terms) VALUES
('website-digital-presence','Website & Digital Presence','Web','A professional, fast, search-ready website that represents your business well.',
 ARRAY['Up to 6 custom-designed pages','Mobile-friendly layout','Search engine basics','Contact form to your inbox'],
 ARRAY['Live website on your domain','Analytics setup','Launch walkthrough'],150000,false,true,1,'3–4 weeks',ARRAY['full','deposit'],'percent',50,'50% to start, balance at launch.'),
('lead-conversion-system','Lead Conversion System','Growth','Turn visitors into booked calls with landing pages, forms and follow-up automation.',
 ARRAY['Conversion-focused landing pages','Lead capture and routing','Automated follow-up emails','Lead dashboard'],
 ARRAY['Landing pages','Lead pipeline setup','Follow-up sequences'],350000,false,true,2,'4–6 weeks',ARRAY['full','deposit'],'percent',50,'50% to start, balance at launch.'),
('business-systems-automation','Business Systems & Automation','Automation','Custom tools and automations that remove manual work from daily operations.',
 ARRAY['Workflow discovery session','Custom internal tools','System integrations','AI-assisted automation'],
 ARRAY['Working system','Documentation','Team training'],750000,false,true,3,'6–10 weeks',ARRAY['full','deposit'],'percent',50,'50% to start, balance at delivery.'),
('technology-consulting','Technology Consulting','Consulting','Straight answers on your technology choices, roadmap and vendors.',
 ARRAY['Discovery interview','Current-state review','Recommendations session'],
 ARRAY['Written recommendations','Prioritised roadmap'],75000,false,false,4,'1–2 weeks',ARRAY['full'],'percent',50,'Paid in full at booking.'),
('short-term-rental-operations','Short-Term Rental Operations Setup','Operations','Booking, guest messaging and operations setup for short-term rental hosts.',
 ARRAY['Listing and booking setup','Guest messaging automation','Cleaning and turnover scheduling'],
 ARRAY['Configured operations stack','Host playbook'],150000,true,false,5,'2–4 weeks',ARRAY['full','deposit'],'percent',50,'50% to start, balance at handoff. Final price depends on property count.');