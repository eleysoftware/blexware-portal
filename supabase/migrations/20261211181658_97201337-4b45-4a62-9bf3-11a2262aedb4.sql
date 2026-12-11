CREATE TABLE public.orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_number text NOT NULL UNIQUE DEFAULT ('ORD-' || to_char(now(),'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 quote_id uuid NOT NULL UNIQUE REFERENCES public.quotes(id),
 package_id uuid REFERENCES public.service_packages(id),
 package_snapshot jsonb NOT NULL,
 payment_option text NOT NULL CHECK (payment_option IN ('full','deposit')),
 total_cents bigint NOT NULL CHECK(total_cents > 0),
 required_payment_cents bigint NOT NULL CHECK(required_payment_cents > 0 AND required_payment_cents <= total_cents),
 amount_paid_cents bigint NOT NULL DEFAULT 0 CHECK(amount_paid_cents >= 0),
 payment_status text NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','approved','captured','failed','refunded','partially_refunded','reversed')),
 status text NOT NULL DEFAULT 'pending_payment' CHECK(status IN ('pending_payment','active','activation_failed')),
 activated_at timestamptz,
 activation_milestone_id uuid REFERENCES public.project_milestones(id),
 activation_error text,
 activation_attempts integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Project contacts and admins view orders" ON public.orders FOR SELECT TO authenticated USING (public.viewer_can_access_quote(quote_id) OR public.has_role(auth.uid(),'admin'));
CREATE INDEX orders_package_idx ON public.orders(package_id);
CREATE INDEX orders_activation_milestone_idx ON public.orders(activation_milestone_id);
CREATE INDEX orders_status_created_idx ON public.orders(status,created_at DESC);
CREATE TRIGGER orders_updated BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE FUNCTION public.protect_order_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN
 IF NEW.quote_id IS DISTINCT FROM OLD.quote_id OR NEW.package_id IS DISTINCT FROM OLD.package_id OR NEW.package_snapshot IS DISTINCT FROM OLD.package_snapshot OR NEW.total_cents IS DISTINCT FROM OLD.total_cents OR NEW.required_payment_cents IS DISTINCT FROM OLD.required_payment_cents OR NEW.payment_option IS DISTINCT FROM OLD.payment_option OR NEW.order_number IS DISTINCT FROM OLD.order_number THEN RAISE EXCEPTION 'Original order scope and prices are immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER orders_snapshot_immutable BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.protect_order_snapshot();
CREATE FUNCTION public.record_package_payment(p_payment_id text,p_status text,p_amount bigint DEFAULT NULL,p_transaction_id text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE a public.invoice_payments; i public.invoices; o public.orders; credited bigint; changed boolean := false;
BEGIN
 SELECT ip.* INTO a FROM public.invoice_payments ip WHERE ip.provider_payment_id=p_payment_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT ord.* INTO o FROM public.orders ord JOIN public.invoices inv ON inv.quote_id=ord.quote_id WHERE inv.id=a.invoice_id FOR UPDATE OF ord;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO a FROM public.invoice_payments WHERE id=a.id FOR UPDATE;
 SELECT * INTO i FROM public.invoices WHERE id=a.invoice_id FOR UPDATE;
 IF a.status IN ('succeeded','refunded','partially_refunded') THEN RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id); END IF;
 IF p_status='succeeded' THEN
  credited := COALESCE(p_amount,a.amount_cents);
  IF credited<>a.amount_cents OR credited<=0 THEN RAISE EXCEPTION 'Confirmed payment amount differs from recorded obligation'; END IF;
  IF lower(a.currency)<>lower(i.currency) THEN RAISE EXCEPTION 'Payment currency differs from invoice'; END IF;
  UPDATE public.invoice_payments SET status='succeeded', paid_at=now(),processor_transaction_id=COALESCE(p_transaction_id,processor_transaction_id) WHERE id=a.id;
  UPDATE public.invoices SET amount_paid_cents=LEAST(amount_cents,amount_paid_cents+credited),status=CASE WHEN amount_paid_cents+credited>=amount_cents THEN 'paid'::public.invoice_status ELSE 'partially_paid'::public.invoice_status END,paid_at=CASE WHEN amount_paid_cents+credited>=amount_cents THEN now() ELSE NULL END WHERE id=i.id;
  UPDATE public.orders SET amount_paid_cents=(SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id),payment_status='captured' WHERE id=o.id;
  changed := true;
 ELSE
  UPDATE public.invoice_payments SET status=p_status WHERE id=a.id;
  UPDATE public.orders SET payment_status=CASE WHEN amount_paid_cents>0 THEN payment_status WHEN p_status='failed' THEN 'failed' WHEN p_status='action_required' THEN 'approved' ELSE 'pending' END WHERE id=o.id;
 END IF;
 RETURN jsonb_build_object('handled',true,'changed',changed,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id);
END $$;
REVOKE ALL ON FUNCTION public.record_package_payment(text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_package_payment(text,text,bigint,text) TO service_role;
CREATE FUNCTION public.activate_package_order(p_quote_id uuid) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE o public.orders; milestone uuid; paid bigint;
BEGIN
 SELECT * INTO o FROM public.orders WHERE quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT COALESCE(sum(amount_paid_cents),0) INTO paid FROM public.invoices WHERE quote_id=p_quote_id;
 UPDATE public.orders SET amount_paid_cents=paid WHERE id=o.id;
 IF o.activated_at IS NOT NULL THEN RETURN jsonb_build_object('handled',true,'activated',true); END IF;
 IF paid<o.required_payment_cents THEN RETURN jsonb_build_object('handled',true,'activated',false); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.quotes WHERE id=p_quote_id AND deleted_at IS NULL AND status<>'completed') THEN RAISE EXCEPTION 'Project is archived or completed; administrator review required'; END IF;
 INSERT INTO public.project_milestones(quote_id,title,note,lane,position) VALUES(p_quote_id,'Project kickoff','Required package payment captured. Confirm scope and kickoff with the client.','in_progress',0) RETURNING id INTO milestone;
 UPDATE public.orders SET status='active',activated_at=now(),activation_error=NULL,activation_attempts=activation_attempts+1,activation_milestone_id=milestone WHERE id=o.id;
 RETURN jsonb_build_object('handled',true,'activated',true);
END $$;
REVOKE ALL ON FUNCTION public.activate_package_order(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.activate_package_order(uuid) TO service_role;