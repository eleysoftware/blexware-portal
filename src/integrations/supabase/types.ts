export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      agreements: {
        Row: {
          agreement_number: string
          created_at: string
          doc: NonNullable<Json>
          document_hash: string | null
          estimate_id: string | null
          id: string
          quote_id: string
          review_token: string
          sent_at: string | null
          signed_at: string | null
          signed_pdf_path: string | null
          signer_email: string | null
          signer_ip: string | null
          signer_name: string | null
          signer_user_agent: string | null
          status: Database["public"]["Enums"]["agreement_status"]
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_number?: string
          created_at?: string
          doc?: NonNullable<Json>
          document_hash?: string | null
          estimate_id?: string | null
          id?: string
          quote_id: string
          review_token?: string
          sent_at?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: Database["public"]["Enums"]["agreement_status"]
          total_cents?: number
          updated_at?: string
        }
        Update: {
          agreement_number?: string
          created_at?: string
          doc?: NonNullable<Json>
          document_hash?: string | null
          estimate_id?: string | null
          id?: string
          quote_id?: string
          review_token?: string
          sent_at?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: Database["public"]["Enums"]["agreement_status"]
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreements_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: []
      }
      contact_submissions: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string
          name: string
          notification_sent: boolean
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          notification_sent?: boolean
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          notification_sent?: boolean
        }
        Relationships: []
      }
      documents: {
        Row: {
          byte_size: number
          created_at: string
          entity: string
          entity_id: string
          format: string
          id: string
          kind: string
          quote_id: string
          sha256: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          byte_size?: number
          created_at?: string
          entity: string
          entity_id: string
          format: string
          id?: string
          kind: string
          quote_id: string
          sha256?: string | null
          storage_path: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          entity?: string
          entity_id?: string
          format?: string
          id?: string
          kind?: string
          quote_id?: string
          sha256?: string | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          created_at: string
          discount_cents: number
          doc: NonNullable<Json>
          duration_note: string | null
          expires_at: string | null
          id: string
          line_items: NonNullable<Json>
          proposal_id: string | null
          quote_id: string
          responded_at: string | null
          response_note: string | null
          review_token: string
          sent_at: string | null
          status: Database["public"]["Enums"]["estimate_status"]
          subtotal_cents: number
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discount_cents?: number
          doc?: NonNullable<Json>
          duration_note?: string | null
          expires_at?: string | null
          id?: string
          line_items?: NonNullable<Json>
          proposal_id?: string | null
          quote_id: string
          responded_at?: string | null
          response_note?: string | null
          review_token?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["estimate_status"]
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_cents?: number
          doc?: NonNullable<Json>
          duration_note?: string | null
          expires_at?: string | null
          id?: string
          line_items?: NonNullable<Json>
          proposal_id?: string | null
          quote_id?: string
          responded_at?: string | null
          response_note?: string | null
          review_token?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["estimate_status"]
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_payments: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          environment: string
          failure_code: string | null
          failure_message: string | null
          fees: NonNullable<Json>
          hyperswitch_connector: string | null
          hyperswitch_payment_id: string | null
          id: string
          invoice_id: string
          metadata: NonNullable<Json>
          paid_at: string | null
          payment_method: string | null
          payment_reference: string
          processor_transaction_id: string | null
          provider: string
          provider_payment_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string
          environment?: string
          failure_code?: string | null
          failure_message?: string | null
          fees?: NonNullable<Json>
          hyperswitch_connector?: string | null
          hyperswitch_payment_id?: string | null
          id?: string
          invoice_id: string
          metadata?: NonNullable<Json>
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string
          processor_transaction_id?: string | null
          provider?: string
          provider_payment_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          environment?: string
          failure_code?: string | null
          failure_message?: string | null
          fees?: NonNullable<Json>
          hyperswitch_connector?: string | null
          hyperswitch_payment_id?: string | null
          id?: string
          invoice_id?: string
          metadata?: NonNullable<Json>
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string
          processor_transaction_id?: string | null
          provider?: string
          provider_payment_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          agreement_id: string | null
          amount_cents: number
          amount_paid_cents: number
          created_at: string
          currency: string
          delivery_attempted_at: string | null
          delivery_error: string | null
          description: string | null
          discount_cents: number
          due_date: string | null
          id: string
          invoice_number: string
          issue_date: string | null
          last_reminder_at: string | null
          last_sms_reminder_at: string | null
          line_items: NonNullable<Json>
          paid_at: string | null
          paused: boolean
          pay_token: string
          quote_id: string
          reminder_count: number
          scheduled_send_at: string | null
          sent_at: string | null
          sequence: number
          sms_reminder_count: number
          status: Database["public"]["Enums"]["invoice_status"]
          subscription_id: string | null
          subscription_period_end: string | null
          subtotal_cents: number
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          amount_cents: number
          amount_paid_cents?: number
          created_at?: string
          currency?: string
          delivery_attempted_at?: string | null
          delivery_error?: string | null
          description?: string | null
          discount_cents?: number
          due_date?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string | null
          last_reminder_at?: string | null
          last_sms_reminder_at?: string | null
          line_items?: NonNullable<Json>
          paid_at?: string | null
          paused?: boolean
          pay_token?: string
          quote_id: string
          reminder_count?: number
          scheduled_send_at?: string | null
          sent_at?: string | null
          sequence: number
          sms_reminder_count?: number
          status?: Database["public"]["Enums"]["invoice_status"]
          subscription_id?: string | null
          subscription_period_end?: string | null
          subtotal_cents?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          agreement_id?: string | null
          amount_cents?: number
          amount_paid_cents?: number
          created_at?: string
          currency?: string
          delivery_attempted_at?: string | null
          delivery_error?: string | null
          description?: string | null
          discount_cents?: number
          due_date?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string | null
          last_reminder_at?: string | null
          last_sms_reminder_at?: string | null
          line_items?: NonNullable<Json>
          paid_at?: string | null
          paused?: boolean
          pay_token?: string
          quote_id?: string
          reminder_count?: number
          scheduled_send_at?: string | null
          sent_at?: string | null
          sequence?: number
          sms_reminder_count?: number
          status?: Database["public"]["Enums"]["invoice_status"]
          subscription_id?: string | null
          subscription_period_end?: string | null
          subtotal_cents?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          activated_at: string | null
          activation_attempts: number
          activation_error: string | null
          activation_milestone_id: string | null
          amount_paid_cents: number
          created_at: string
          id: string
          order_number: string
          package_id: string | null
          package_snapshot: NonNullable<Json>
          payment_option: string
          payment_status: string
          quote_id: string
          required_payment_cents: number
          status: string
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activation_attempts?: number
          activation_error?: string | null
          activation_milestone_id?: string | null
          amount_paid_cents?: number
          created_at?: string
          id?: string
          order_number?: string
          package_id?: string | null
          package_snapshot: NonNullable<Json>
          payment_option: string
          payment_status?: string
          quote_id: string
          required_payment_cents: number
          status?: string
          total_cents: number
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          activation_attempts?: number
          activation_error?: string | null
          activation_milestone_id?: string | null
          amount_paid_cents?: number
          created_at?: string
          id?: string
          order_number?: string
          package_id?: string | null
          package_snapshot?: NonNullable<Json>
          payment_option?: string
          payment_status?: string
          quote_id?: string
          required_payment_cents?: number
          status?: string
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_activation_milestone_id_fkey"
            columns: ["activation_milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "service_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_id: string
          event_payload: NonNullable<Json>
          event_type: string
          id: string
          invoice_payment_id: string | null
          processed_at: string | null
          received_at: string
          signature_verified: boolean
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_payload?: NonNullable<Json>
          event_type: string
          id?: string
          invoice_payment_id?: string | null
          processed_at?: string | null
          received_at?: string
          signature_verified?: boolean
        }
        Update: {
          event_id?: string
          event_payload?: NonNullable<Json>
          event_type?: string
          id?: string
          invoice_payment_id?: string | null
          processed_at?: string | null
          received_at?: string
          signature_verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_invoice_payment_id_fkey"
            columns: ["invoice_payment_id"]
            isOneToOne: false
            referencedRelation: "invoice_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          invoice_id: string
          metadata: NonNullable<Json>
          provider: string
          provider_ref: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          invoice_id: string
          metadata?: NonNullable<Json>
          provider?: string
          provider_ref?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          invoice_id?: string
          metadata?: NonNullable<Json>
          provider?: string
          provider_ref?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          created_at: string
          id: string
          lane: Database["public"]["Enums"]["milestone_lane"]
          note: string | null
          position: number
          quote_id: string
          target_duration: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lane?: Database["public"]["Enums"]["milestone_lane"]
          note?: string | null
          position?: number
          quote_id: string
          target_duration?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lane?: Database["public"]["Enums"]["milestone_lane"]
          note?: string | null
          position?: number
          quote_id?: string
          target_duration?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      project_resources: {
        Row: {
          archived_at: string | null
          attachments: NonNullable<Json>
          author_email: string | null
          author_id: string | null
          author_label: string | null
          author_role: string
          byte_size: number | null
          created_at: string
          description: string | null
          id: string
          mime_type: string | null
          original_name: string | null
          quote_id: string
          storage_path: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          attachments?: NonNullable<Json>
          author_email?: string | null
          author_id?: string | null
          author_label?: string | null
          author_role?: string
          byte_size?: number | null
          created_at?: string
          description?: string | null
          id?: string
          mime_type?: string | null
          original_name?: string | null
          quote_id: string
          storage_path?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          attachments?: NonNullable<Json>
          author_email?: string | null
          author_id?: string | null
          author_label?: string | null
          author_role?: string
          byte_size?: number | null
          created_at?: string
          description?: string | null
          id?: string
          mime_type?: string | null
          original_name?: string | null
          quote_id?: string
          storage_path?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_resources_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_versions: {
        Row: {
          change_request: string | null
          content: string
          created_at: string
          doc: Json | null
          id: string
          proposal_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          change_request?: string | null
          content: string
          created_at?: string
          doc?: Json | null
          id?: string
          proposal_id: string
          version: number
        }
        Update: {
          change_request?: string | null
          content?: string
          created_at?: string
          doc?: Json | null
          id?: string
          proposal_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_versions_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          client_response_note: string | null
          content: string
          created_at: string
          doc: Json | null
          expires_at: string | null
          id: string
          model: string
          prompt: string
          quote_id: string
          reminder_sent_at: string | null
          responded_at: string | null
          review_token: string
          reviewed_by: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["proposal_status"]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_response_note?: string | null
          content: string
          created_at?: string
          doc?: Json | null
          expires_at?: string | null
          id?: string
          model: string
          prompt: string
          quote_id: string
          reminder_sent_at?: string | null
          responded_at?: string | null
          review_token?: string
          reviewed_by?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
          version?: number
        }
        Update: {
          client_response_note?: string | null
          content?: string
          created_at?: string
          doc?: Json | null
          expires_at?: string | null
          id?: string
          model?: string
          prompt?: string
          quote_id?: string
          reminder_sent_at?: string | null
          responded_at?: string | null
          review_token?: string
          reviewed_by?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposals_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      prospect_interactions: {
        Row: {
          author_id: string | null
          created_at: string
          id: string
          kind: string
          occurred_at: string
          prospect_id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          created_at?: string
          id?: string
          kind: string
          occurred_at?: string
          prospect_id: string
          summary: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          occurred_at?: string
          prospect_id?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "prospect_interactions_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      prospects: {
        Row: {
          business_name: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          email: string | null
          estimated_value_cents: number
          id: string
          name: string
          notes: string | null
          phone: string | null
          probability: number
          quote_id: string | null
          stage: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          estimated_value_cents?: number
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          probability?: number
          quote_id?: string | null
          stage?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          business_name?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          estimated_value_cents?: number
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          probability?: number
          quote_id?: string | null
          stage?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prospects_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_credentials: {
        Row: {
          name: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          name: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          name?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      quote_files: {
        Row: {
          byte_size: number
          created_at: string
          id: string
          mime_type: string
          original_name: string
          quote_id: string
          scan_status: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          created_at?: string
          id?: string
          mime_type: string
          original_name: string
          quote_id: string
          scan_status?: string
          storage_path: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          id?: string
          mime_type?: string
          original_name?: string
          quote_id?: string
          scan_status?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_files_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          budget: string
          company: string | null
          completed_at: string | null
          completion_change_request: string | null
          completion_confirmed_by: string | null
          completion_note: string | null
          completion_requested_at: string | null
          consent: boolean
          contact_email: string
          contact_name: string
          created_at: string
          deleted_at: string | null
          features: string | null
          goals: string
          id: string
          industry: string
          internal_notes: string | null
          is_test: boolean
          phone: string | null
          project_type: string
          quote_number: string
          secondary_emails: string[]
          services: string[]
          sms_opt_in: boolean
          sms_opt_in_at: string | null
          source_ip: string | null
          status: Database["public"]["Enums"]["quote_status"]
          timeline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget: string
          company?: string | null
          completed_at?: string | null
          completion_change_request?: string | null
          completion_confirmed_by?: string | null
          completion_note?: string | null
          completion_requested_at?: string | null
          consent?: boolean
          contact_email: string
          contact_name: string
          created_at?: string
          deleted_at?: string | null
          features?: string | null
          goals: string
          id?: string
          industry: string
          internal_notes?: string | null
          is_test?: boolean
          phone?: string | null
          project_type: string
          quote_number?: string
          secondary_emails?: string[]
          services?: string[]
          sms_opt_in?: boolean
          sms_opt_in_at?: string | null
          source_ip?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          timeline: string
          updated_at?: string
        }
        Update: {
          budget?: string
          company?: string | null
          completed_at?: string | null
          completion_change_request?: string | null
          completion_confirmed_by?: string | null
          completion_note?: string | null
          completion_requested_at?: string | null
          consent?: boolean
          contact_email?: string
          contact_name?: string
          created_at?: string
          deleted_at?: string | null
          features?: string | null
          goals?: string
          id?: string
          industry?: string
          internal_notes?: string | null
          is_test?: boolean
          phone?: string | null
          project_type?: string
          quote_number?: string
          secondary_emails?: string[]
          services?: string[]
          sms_opt_in?: boolean
          sms_opt_in_at?: string | null
          source_ip?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          timeline?: string
          updated_at?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          amount_cents: number
          created_at: string
          environment: string
          hyperswitch_refund_id: string | null
          id: string
          initiated_by: string | null
          initiated_label: string | null
          invoice_payment_id: string
          processor_refund_id: string | null
          provider: string
          provider_refund_id: string | null
          reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          environment?: string
          hyperswitch_refund_id?: string | null
          id?: string
          initiated_by?: string | null
          initiated_label?: string | null
          invoice_payment_id: string
          processor_refund_id?: string | null
          provider?: string
          provider_refund_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          environment?: string
          hyperswitch_refund_id?: string | null
          id?: string
          initiated_by?: string | null
          initiated_label?: string | null
          invoice_payment_id?: string
          processor_refund_id?: string | null
          provider?: string
          provider_refund_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_invoice_payment_id_fkey"
            columns: ["invoice_payment_id"]
            isOneToOne: false
            referencedRelation: "invoice_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          active: boolean
          add_ons: NonNullable<Json>
          base_price_cents: number
          category: string
          created_at: string
          deliverables: string[]
          delivery_timeframe: string | null
          deposit_type: string
          deposit_value: number
          description: string | null
          display_order: number
          featured: boolean
          features: string[]
          id: string
          name: string
          payment_options: string[]
          payment_terms: string | null
          price_is_starting_at: boolean
          requires_custom_quote: boolean
          slug: string
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          add_ons?: NonNullable<Json>
          base_price_cents?: number
          category?: string
          created_at?: string
          deliverables?: string[]
          delivery_timeframe?: string | null
          deposit_type?: string
          deposit_value?: number
          description?: string | null
          display_order?: number
          featured?: boolean
          features?: string[]
          id?: string
          name: string
          payment_options?: string[]
          payment_terms?: string | null
          price_is_starting_at?: boolean
          requires_custom_quote?: boolean
          slug: string
          summary?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          add_ons?: NonNullable<Json>
          base_price_cents?: number
          category?: string
          created_at?: string
          deliverables?: string[]
          delivery_timeframe?: string | null
          deposit_type?: string
          deposit_value?: number
          description?: string | null
          display_order?: number
          featured?: boolean
          features?: string[]
          id?: string
          name?: string
          payment_options?: string[]
          payment_terms?: string | null
          price_is_starting_at?: boolean
          requires_custom_quote?: boolean
          slug?: string
          summary?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          activation_invoice_id: string | null
          amount_cents: number
          auto_renew: boolean
          billing_interval: string
          cancelled_at: string | null
          created_at: string
          currency: string
          id: string
          last_notice_for: string | null
          provider: string | null
          provider_environment: string | null
          provider_subscription_id: string | null
          quote_id: string
          renewal_date: string
          service_name: string
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activation_invoice_id?: string | null
          amount_cents: number
          auto_renew?: boolean
          billing_interval?: string
          cancelled_at?: string | null
          created_at?: string
          currency?: string
          id?: string
          last_notice_for?: string | null
          provider?: string | null
          provider_environment?: string | null
          provider_subscription_id?: string | null
          quote_id: string
          renewal_date: string
          service_name?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          activation_invoice_id?: string | null
          amount_cents?: number
          auto_renew?: boolean
          billing_interval?: string
          cancelled_at?: string | null
          created_at?: string
          currency?: string
          id?: string
          last_notice_for?: string | null
          provider?: string | null
          provider_environment?: string | null
          provider_subscription_id?: string | null
          quote_id?: string
          renewal_date?: string
          service_name?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_package_order: { Args: { p_quote_id: string }; Returns: Json }
      create_package_checkout: {
        Args: {
          p_contact: Json
          p_option: string
          p_package_id: string
          p_plan: Json
          p_snapshot: Json
        }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      next_agreement_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_quote_number: { Args: Record<PropertyKey, never>; Returns: string }
      record_package_payment: {
        Args: {
          p_amount?: number
          p_payment_id: string
          p_status: string
          p_transaction_id?: string
        }
        Returns: Json
      }
      record_package_refund: {
        Args: {
          p_amount: number
          p_refund_id: string
          p_status: string
          p_transaction_id?: string
        }
        Returns: Json
      }
      viewer_can_access_quote: { Args: { _quote_id: string }; Returns: boolean }
      viewer_email: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      agreement_status: "draft" | "sent" | "signed" | "void"
      app_role: "admin" | "staff" | "user"
      estimate_status: "draft" | "sent" | "approved" | "declined" | "expired"
      invoice_status:
        | "scheduled"
        | "sent"
        | "paid"
        | "void"
        | "draft"
        | "viewed"
        | "partially_paid"
        | "overdue"
        | "cancelled"
      milestone_lane: "not_started" | "in_progress" | "testing" | "uat" | "done"
      proposal_status:
        | "draft"
        | "sent"
        | "approved"
        | "changes_requested"
        | "declined"
      quote_status:
        | "new"
        | "reviewing"
        | "proposal_draft"
        | "proposal_sent"
        | "approved"
        | "declined"
        | "estimate_draft"
        | "estimate_sent"
        | "estimate_approved"
        | "contract_sent"
        | "signed"
        | "invoicing"
        | "completed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agreement_status: ["draft", "sent", "signed", "void"],
      app_role: ["admin", "staff", "user"],
      estimate_status: ["draft", "sent", "approved", "declined", "expired"],
      invoice_status: [
        "scheduled",
        "sent",
        "paid",
        "void",
        "draft",
        "viewed",
        "partially_paid",
        "overdue",
        "cancelled",
      ],
      milestone_lane: ["not_started", "in_progress", "testing", "uat", "done"],
      proposal_status: [
        "draft",
        "sent",
        "approved",
        "changes_requested",
        "declined",
      ],
      quote_status: [
        "new",
        "reviewing",
        "proposal_draft",
        "proposal_sent",
        "approved",
        "declined",
        "estimate_draft",
        "estimate_sent",
        "estimate_approved",
        "contract_sent",
        "signed",
        "invoicing",
        "completed",
      ],
    },
  },
} as const
