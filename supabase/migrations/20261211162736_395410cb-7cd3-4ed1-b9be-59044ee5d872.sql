DROP POLICY "Anyone can view active packages" ON public.service_packages;
DROP POLICY "Admins can view all packages" ON public.service_packages;
CREATE POLICY "Visitors can view active packages" ON public.service_packages
  FOR SELECT TO anon USING (active = true);
CREATE POLICY "Signed-in users view active packages; admins view all" ON public.service_packages
  FOR SELECT TO authenticated USING (active = true OR public.has_role((select auth.uid()), 'admin'));