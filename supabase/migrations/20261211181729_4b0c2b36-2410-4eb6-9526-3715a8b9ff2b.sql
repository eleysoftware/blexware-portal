ALTER POLICY "Project contacts and admins view orders" ON public.orders USING (public.viewer_can_access_quote(quote_id) OR public.has_role((select auth.uid()),'admin'));
CREATE FUNCTION public.create_package_checkout(p_package_id uuid,p_snapshot jsonb,p_option text,p_contact jsonb,p_plan jsonb) RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
DECLARE q uuid; entry jsonb; token text; total bigint; required bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.service_packages WHERE id=p_package_id AND active) THEN RAISE EXCEPTION 'Package unavailable'; END IF;
 total:=(p_snapshot->>'base_price_cents')::bigint; required:=(p_plan->0->>'amountCents')::bigint;
 IF (SELECT sum((value->>'amountCents')::bigint) FROM jsonb_array_elements(p_plan))<>total THEN RAISE EXCEPTION 'Invoice plan does not match package total'; END IF;
 INSERT INTO public.quotes(status,project_type,industry,services,goals,budget,timeline,contact_name,contact_email,company,phone,consent,internal_notes) VALUES('invoicing',p_snapshot->>'name','Not stated',ARRAY[p_snapshot->>'name'],COALESCE(NULLIF(p_contact->>'notes',''),'Package purchase: '||(p_snapshot->>'name')),total::text||' cents USD package',COALESCE(p_snapshot->>'delivery_timeframe','Not stated'),p_contact->>'contactName',p_contact->>'contactEmail',NULLIF(p_contact->>'company',''),NULLIF(p_contact->>'phone',''),true,'Online package checkout — '||(p_snapshot->>'slug')||' ('||p_option||')') RETURNING id INTO q;
 FOR entry IN SELECT value FROM jsonb_array_elements(p_plan) LOOP
  INSERT INTO public.invoices(quote_id,sequence,amount_cents,subtotal_cents,description,line_items,status,issue_date,due_date,sent_at) VALUES(q,(entry->>'sequence')::integer,(entry->>'amountCents')::bigint,(entry->>'amountCents')::bigint,entry->>'label',jsonb_build_array(jsonb_build_object('label',entry->>'label','amountCents',(entry->>'amountCents')::bigint)),CASE WHEN (entry->>'payNow')::boolean THEN 'sent'::public.invoice_status ELSE 'draft'::public.invoice_status END,CASE WHEN (entry->>'payNow')::boolean THEN current_date ELSE NULL END,CASE WHEN (entry->>'payNow')::boolean THEN current_date ELSE NULL END,CASE WHEN (entry->>'payNow')::boolean THEN now() ELSE NULL END) RETURNING pay_token INTO token;
  IF (entry->>'sequence')::integer=1 THEN p_contact:=p_contact||jsonb_build_object('payToken',token); END IF;
 END LOOP;
 INSERT INTO public.orders(quote_id,package_id,package_snapshot,payment_option,total_cents,required_payment_cents) VALUES(q,p_package_id,p_snapshot,p_option,total,required);
 RETURN p_contact->>'payToken';
END $$;
REVOKE ALL ON FUNCTION public.create_package_checkout(uuid,jsonb,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_package_checkout(uuid,jsonb,text,jsonb,jsonb) TO service_role;
CREATE FUNCTION public.record_package_refund(p_refund_id text,p_status text,p_amount bigint,p_transaction_id text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE r public.refunds; a public.invoice_payments; i public.invoices; o public.orders; refunded bigint;
BEGIN
 SELECT * INTO r FROM public.refunds WHERE provider_refund_id=p_refund_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO a FROM public.invoice_payments WHERE id=r.invoice_payment_id;
 SELECT ord.* INTO o FROM public.orders ord JOIN public.invoices inv ON inv.quote_id=ord.quote_id WHERE inv.id=a.invoice_id FOR UPDATE OF ord;
 IF NOT FOUND THEN RETURN jsonb_build_object('handled',false); END IF;
 SELECT * INTO r FROM public.refunds WHERE id=r.id FOR UPDATE;
 IF r.status='succeeded' THEN RETURN jsonb_build_object('handled',true,'changed',false); END IF;
 IF p_amount<>r.amount_cents OR p_amount<=0 THEN RAISE EXCEPTION 'Refund amount differs from recorded refund'; END IF;
 UPDATE public.refunds SET status=p_status,processor_refund_id=p_transaction_id WHERE id=r.id;
 IF p_status='succeeded' THEN
  SELECT COALESCE(sum(amount_cents),0) INTO refunded FROM public.refunds WHERE invoice_payment_id=a.id AND status='succeeded';
  UPDATE public.invoice_payments SET status=CASE WHEN refunded>=amount_cents THEN 'refunded' ELSE 'partially_refunded' END WHERE id=a.id;
  UPDATE public.invoices SET amount_paid_cents=GREATEST(0,amount_paid_cents-p_amount),status=CASE WHEN amount_paid_cents-p_amount>0 THEN 'partially_paid'::public.invoice_status ELSE 'sent'::public.invoice_status END,paid_at=NULL WHERE id=a.invoice_id;
  SELECT * INTO i FROM public.invoices WHERE id=a.invoice_id;
  UPDATE public.orders SET amount_paid_cents=(SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id),payment_status=CASE WHEN (SELECT COALESCE(sum(amount_paid_cents),0) FROM public.invoices WHERE quote_id=o.quote_id)=0 THEN 'refunded' ELSE 'partially_refunded' END WHERE id=o.id;
 END IF;
 RETURN jsonb_build_object('handled',true,'changed',p_status='succeeded');
END $$;
REVOKE ALL ON FUNCTION public.record_package_refund(text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_package_refund(text,text,bigint,text) TO service_role;