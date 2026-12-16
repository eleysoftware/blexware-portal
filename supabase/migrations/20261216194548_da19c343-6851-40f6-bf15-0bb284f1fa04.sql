CREATE TABLE public.contact_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
  email text NOT NULL CHECK (length(email) <= 160),
  company text CHECK (company IS NULL OR length(company) <= 120),
  message text NOT NULL CHECK (length(trim(message)) BETWEEN 20 AND 2000),
  notification_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_submissions_created_idx ON public.contact_submissions(created_at DESC);
GRANT SELECT ON public.contact_submissions TO authenticated;
GRANT ALL ON public.contact_submissions TO service_role;
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read contact submissions" ON public.contact_submissions FOR SELECT TO authenticated
  USING (public.has_role((select auth.uid()),'admin'));