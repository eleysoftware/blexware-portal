ALTER TABLE public.orders DROP CONSTRAINT orders_quote_id_fkey;
ALTER TABLE public.orders ADD CONSTRAINT orders_quote_id_fkey FOREIGN KEY(quote_id) REFERENCES public.quotes(id) ON DELETE CASCADE;
ALTER TABLE public.orders DROP CONSTRAINT orders_activation_milestone_id_fkey;
ALTER TABLE public.orders ADD CONSTRAINT orders_activation_milestone_id_fkey FOREIGN KEY(activation_milestone_id) REFERENCES public.project_milestones(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION public.record_package_payment(p_payment_id text,p_status text,p_amount bigint DEFAULT NULL,p_transaction_id text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE a public.invoice_payments; i public.invoices; o public.orders; credited bigint; changed boolean := false;
BEGIN
 SELECT ip.* INTO a FROM public.invoice_payments ip WHERE ip.provider_payment_id=p_payment_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT ord.* INTO o FROM public.orders ord JOIN public.invoices inv ON inv.quote_id=ord.quote_id WHERE inv.id=a.invoice_id FOR UPDATE OF ord;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO a FROM public.invoice_payments WHERE id=a.id FOR UPDATE;
 SELECT * INTO i FROM public.invoices WHERE id=a.invoice_id FOR UPDATE;
 IF p_status='disputed' AND a.status='succeeded' THEN
  UPDATE public.invoice_payments SET status='disputed' WHERE id=a.id;
  UPDATE public.invoices SET amount_paid_cents=GREATEST(0,amount_paid_cents-a.amount_cents),status=CASE WHEN amount_paid_cents-a.amount_cents>0 THEN 'partially_paid'::public.invoice_status ELSE 'sent'::public.invoice_status END,paid_at=NULL WHERE id=i.id;
  UPDATE public.orders SET amount_paid_cents=(SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id),payment_status='reversed' WHERE id=o.id;
  RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id);
 END IF;
 IF a.status IN ('succeeded','refunded','partially_refunded','disputed') THEN RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id); END IF;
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