CREATE OR REPLACE FUNCTION public.record_package_payment(p_payment_id text,p_status text,p_amount bigint DEFAULT NULL,p_transaction_id text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE a public.invoice_payments; i public.invoices; o public.orders; credited bigint; remaining bigint; part bigint; installment public.invoices; changed boolean := false;
BEGIN
 SELECT ip.* INTO a FROM public.invoice_payments ip WHERE ip.provider_payment_id=p_payment_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT ord.* INTO o FROM public.orders ord JOIN public.invoices inv ON inv.quote_id=ord.quote_id WHERE inv.id=a.invoice_id FOR UPDATE OF ord;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO a FROM public.invoice_payments WHERE id=a.id FOR UPDATE;
 SELECT * INTO i FROM public.invoices WHERE id=a.invoice_id FOR UPDATE;
 IF p_status='disputed' AND a.status='succeeded' THEN
  UPDATE public.invoice_payments SET status='disputed' WHERE id=a.id;
  remaining:=a.amount_cents;
  FOR installment IN SELECT * FROM public.invoices WHERE quote_id=o.quote_id AND amount_paid_cents>0 ORDER BY sequence DESC FOR UPDATE LOOP
   part:=LEAST(remaining,installment.amount_paid_cents); remaining:=remaining-part;
   UPDATE public.invoices SET amount_paid_cents=amount_paid_cents-part,status=CASE WHEN amount_paid_cents-part>0 THEN 'partially_paid'::public.invoice_status ELSE 'sent'::public.invoice_status END,paid_at=NULL WHERE id=installment.id;
   EXIT WHEN remaining=0;
  END LOOP;
  UPDATE public.orders SET amount_paid_cents=(SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id),payment_status='reversed' WHERE id=o.id;
  RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id);
 END IF;
 IF a.status IN ('succeeded','refunded','partially_refunded','disputed') THEN RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id,'invoiceId',i.id,'invoicePaymentId',a.id); END IF;
 IF p_status='succeeded' THEN
  credited := COALESCE(p_amount,a.amount_cents);
  IF credited<>a.amount_cents OR credited<=0 THEN RAISE EXCEPTION 'Confirmed payment amount differs from recorded obligation'; END IF;
  IF lower(a.currency)<>lower(i.currency) THEN RAISE EXCEPTION 'Payment currency differs from invoice'; END IF;
  IF credited>(SELECT COALESCE(sum(amount_cents-amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id AND status NOT IN ('void','cancelled')) THEN RAISE EXCEPTION 'Confirmed payment exceeds remaining project balance'; END IF;
  UPDATE public.invoice_payments SET status='succeeded', paid_at=now(),processor_transaction_id=COALESCE(p_transaction_id,processor_transaction_id) WHERE id=a.id;
  remaining:=credited;
  FOR installment IN SELECT * FROM public.invoices WHERE quote_id=o.quote_id AND amount_paid_cents<amount_cents AND status NOT IN ('void','cancelled') ORDER BY (id=i.id) DESC,sequence FOR UPDATE LOOP
   part:=LEAST(remaining,installment.amount_cents-installment.amount_paid_cents); remaining:=remaining-part;
   UPDATE public.invoices SET amount_paid_cents=amount_paid_cents+part,status=CASE WHEN amount_paid_cents+part>=amount_cents THEN 'paid'::public.invoice_status ELSE 'partially_paid'::public.invoice_status END,paid_at=CASE WHEN amount_paid_cents+part>=amount_cents THEN now() ELSE NULL END WHERE id=installment.id;
   EXIT WHEN remaining=0;
  END LOOP;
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
CREATE OR REPLACE FUNCTION public.record_package_refund(p_refund_id text,p_status text,p_amount bigint,p_transaction_id text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE r public.refunds; a public.invoice_payments; o public.orders; refunded bigint; remaining bigint; part bigint; installment public.invoices;
BEGIN
 SELECT * INTO r FROM public.refunds WHERE provider_refund_id=p_refund_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO a FROM public.invoice_payments WHERE id=r.invoice_payment_id;
 SELECT ord.* INTO o FROM public.orders ord JOIN public.invoices inv ON inv.quote_id=ord.quote_id WHERE inv.id=a.invoice_id FOR UPDATE OF ord;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO r FROM public.refunds WHERE id=r.id FOR UPDATE;
 IF r.status='succeeded' THEN RETURN jsonb_build_object('handled',true,'changed',false,'quoteId',o.quote_id); END IF;
 IF p_amount<>r.amount_cents OR p_amount<=0 THEN RAISE EXCEPTION 'Refund amount differs from recorded refund'; END IF;
 IF p_status='succeeded' AND p_amount+(SELECT COALESCE(sum(amount_cents),0) FROM public.refunds WHERE invoice_payment_id=a.id AND status='succeeded')>a.amount_cents THEN RAISE EXCEPTION 'Refund exceeds captured payment'; END IF;
 UPDATE public.refunds SET status=p_status,processor_refund_id=p_transaction_id WHERE id=r.id;
 IF p_status='succeeded' THEN
  SELECT COALESCE(sum(amount_cents),0) INTO refunded FROM public.refunds WHERE invoice_payment_id=a.id AND status='succeeded';
  UPDATE public.invoice_payments SET status=CASE WHEN refunded>=amount_cents THEN 'refunded' ELSE 'partially_refunded' END WHERE id=a.id;
  remaining:=p_amount;
  FOR installment IN SELECT * FROM public.invoices WHERE quote_id=o.quote_id AND amount_paid_cents>0 ORDER BY sequence DESC FOR UPDATE LOOP
   part:=LEAST(remaining,installment.amount_paid_cents); remaining:=remaining-part;
   UPDATE public.invoices SET amount_paid_cents=amount_paid_cents-part,status=CASE WHEN amount_paid_cents-part>0 THEN 'partially_paid'::public.invoice_status ELSE 'sent'::public.invoice_status END,paid_at=NULL WHERE id=installment.id;
   EXIT WHEN remaining=0;
  END LOOP;
  UPDATE public.orders SET amount_paid_cents=(SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id),payment_status=CASE WHEN (SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id)=0 THEN 'refunded' ELSE 'partially_refunded' END WHERE id=o.id;
 END IF;
 RETURN jsonb_build_object('handled',true,'changed',p_status='succeeded','quoteId',o.quote_id);
END $$;
REVOKE ALL ON FUNCTION public.record_package_refund(text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_package_refund(text,text,bigint,text) TO service_role;