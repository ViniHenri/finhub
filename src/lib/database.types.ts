// Tipos do banco — escritos à mão espelhando supabase/migrations/.
// Quando o projeto Supabase estiver de pé, substituir por:
//   npx supabase gen types typescript --linked > src/lib/database.types.ts
// (o formato abaixo segue o gerador oficial; a troca é transparente)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AccountType = 'checking' | 'savings' | 'wallet' | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type TransactionStatus = 'pending' | 'cleared';
export type InvoiceStatus = 'open' | 'closed' | 'paid';
export type CategoryKind = 'income' | 'expense';
export type MemberRole = 'owner' | 'member';
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RuleSource = 'user' | 'ai' | 'system';
export type ImportFormat = 'csv' | 'ofx';
export type ImportStatus = 'reviewing' | 'confirmed' | 'discarded';
export type BankLinkProvider = 'pluggy' | 'apple_pay';
export type TransactionOrigin = 'pluggy' | 'apple_pay';

export interface Database {
  public: {
    Tables: {
      households: {
        Row: { id: string; name: string; currency: string; created_at: string };
        Insert: { id?: string; name?: string; currency?: string; created_at?: string };
        Update: { id?: string; name?: string; currency?: string; created_at?: string };
        Relationships: [];
      };
      household_members: {
        Row: { household_id: string; user_id: string; role: MemberRole; joined_at: string };
        Insert: { household_id: string; user_id: string; role?: MemberRole; joined_at?: string };
        Update: { household_id?: string; user_id?: string; role?: MemberRole; joined_at?: string };
        Relationships: [];
      };
      profiles: {
        Row: { id: string; full_name: string; avatar_url: string | null; household_id: string | null; created_at: string };
        Insert: { id: string; full_name: string; avatar_url?: string | null; household_id?: string | null; created_at?: string };
        Update: { id?: string; full_name?: string; avatar_url?: string | null; household_id?: string | null; created_at?: string };
        Relationships: [];
      };
      institutions: {
        Row: { id: string; slug: string; name: string; color: string | null; logo_url: string | null };
        Insert: { id?: string; slug: string; name: string; color?: string | null; logo_url?: string | null };
        Update: { id?: string; slug?: string; name?: string; color?: string | null; logo_url?: string | null };
        Relationships: [];
      };
      accounts: {
        Row: {
          id: string; household_id: string; owner_user_id: string | null; institution_id: string | null;
          name: string; type: AccountType; initial_balance_cents: number; currency: string;
          color: string | null; icon: string | null; display_order: number;
          archived_at: string | null; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; owner_user_id?: string | null; institution_id?: string | null;
          name: string; type?: AccountType; initial_balance_cents?: number; currency?: string;
          color?: string | null; icon?: string | null; display_order?: number;
          archived_at?: string | null; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; owner_user_id?: string | null; institution_id?: string | null;
          name?: string; type?: AccountType; initial_balance_cents?: number; currency?: string;
          color?: string | null; icon?: string | null; display_order?: number;
          archived_at?: string | null; created_at?: string;
        };
        Relationships: [];
      };
      credit_cards: {
        Row: {
          id: string; household_id: string; owner_user_id: string | null; institution_id: string | null;
          payment_account_id: string | null; name: string; limit_cents: number;
          closing_day: number; due_day: number; color: string | null; display_order: number;
          archived_at: string | null; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; owner_user_id?: string | null; institution_id?: string | null;
          payment_account_id?: string | null; name: string; limit_cents?: number;
          closing_day: number; due_day: number; color?: string | null; display_order?: number;
          archived_at?: string | null; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; owner_user_id?: string | null; institution_id?: string | null;
          payment_account_id?: string | null; name?: string; limit_cents?: number;
          closing_day?: number; due_day?: number; color?: string | null; display_order?: number;
          archived_at?: string | null; created_at?: string;
        };
        Relationships: [];
      };
      card_invoices: {
        Row: {
          id: string; household_id: string; card_id: string; reference_month: string;
          closing_date: string; due_date: string; status: InvoiceStatus;
          paid_at: string | null; payment_transaction_id: string | null;
        };
        Insert: {
          id?: string; household_id: string; card_id: string; reference_month: string;
          closing_date: string; due_date: string; status?: InvoiceStatus;
          paid_at?: string | null; payment_transaction_id?: string | null;
        };
        Update: {
          id?: string; household_id?: string; card_id?: string; reference_month?: string;
          closing_date?: string; due_date?: string; status?: InvoiceStatus;
          paid_at?: string | null; payment_transaction_id?: string | null;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string; household_id: string; parent_id: string | null; kind: CategoryKind;
          name: string; color: string; icon: string | null; is_system: boolean;
          archived_at: string | null; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; parent_id?: string | null; kind: CategoryKind;
          name: string; color?: string; icon?: string | null; is_system?: boolean;
          archived_at?: string | null; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; parent_id?: string | null; kind?: CategoryKind;
          name?: string; color?: string; icon?: string | null; is_system?: boolean;
          archived_at?: string | null; created_at?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: { id: string; household_id: string; name: string; color: string | null };
        Insert: { id?: string; household_id: string; name: string; color?: string | null };
        Update: { id?: string; household_id?: string; name?: string; color?: string | null };
        Relationships: [];
      };
      installment_groups: {
        Row: { id: string; household_id: string; description: string; total_amount_cents: number; installments_count: number; created_at: string };
        Insert: { id?: string; household_id: string; description: string; total_amount_cents: number; installments_count: number; created_at?: string };
        Update: { id?: string; household_id?: string; description?: string; total_amount_cents?: number; installments_count?: number; created_at?: string };
        Relationships: [];
      };
      recurring_rules: {
        Row: {
          id: string; household_id: string; description: string; amount_cents: number;
          type: TransactionType; category_id: string | null; account_id: string | null; card_id: string | null;
          responsible_user_id: string | null; frequency: RecurrenceFreq; interval_count: number;
          start_date: string; end_date: string | null; next_occurrence: string; active: boolean;
          created_by: string; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; description: string; amount_cents: number;
          type: TransactionType; category_id?: string | null; account_id?: string | null; card_id?: string | null;
          responsible_user_id?: string | null; frequency?: RecurrenceFreq; interval_count?: number;
          start_date: string; end_date?: string | null; next_occurrence: string; active?: boolean;
          created_by: string; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; description?: string; amount_cents?: number;
          type?: TransactionType; category_id?: string | null; account_id?: string | null; card_id?: string | null;
          responsible_user_id?: string | null; frequency?: RecurrenceFreq; interval_count?: number;
          start_date?: string; end_date?: string | null; next_occurrence?: string; active?: boolean;
          created_by?: string; created_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string; household_id: string; type: TransactionType; status: TransactionStatus;
          description: string; amount_cents: number; date: string; due_date: string | null;
          account_id: string | null; card_id: string | null; invoice_id: string | null;
          category_id: string | null; transfer_group_id: string | null;
          installment_group_id: string | null; installment_number: number | null;
          recurring_rule_id: string | null; responsible_user_id: string | null;
          notes: string | null; import_hash: string | null; import_batch_id: string | null;
          origin: TransactionOrigin | null; external_id: string | null; created_by: string;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; household_id: string; type: TransactionType; status?: TransactionStatus;
          description: string; amount_cents: number; date: string; due_date?: string | null;
          account_id?: string | null; card_id?: string | null; invoice_id?: string | null;
          category_id?: string | null; transfer_group_id?: string | null;
          installment_group_id?: string | null; installment_number?: number | null;
          recurring_rule_id?: string | null; responsible_user_id?: string | null;
          notes?: string | null; import_hash?: string | null; import_batch_id?: string | null;
          origin?: TransactionOrigin | null; external_id?: string | null; created_by: string;
          created_at?: string; updated_at?: string;
        };
        Update: {
          id?: string; household_id?: string; type?: TransactionType; status?: TransactionStatus;
          description?: string; amount_cents?: number; date?: string; due_date?: string | null;
          account_id?: string | null; card_id?: string | null; invoice_id?: string | null;
          category_id?: string | null; transfer_group_id?: string | null;
          installment_group_id?: string | null; installment_number?: number | null;
          recurring_rule_id?: string | null; responsible_user_id?: string | null;
          notes?: string | null; import_hash?: string | null; import_batch_id?: string | null;
          origin?: TransactionOrigin | null; external_id?: string | null; created_by?: string;
          created_at?: string; updated_at?: string;
        };
        Relationships: [];
      };
      transaction_tags: {
        Row: { transaction_id: string; tag_id: string };
        Insert: { transaction_id: string; tag_id: string };
        Update: { transaction_id?: string; tag_id?: string };
        Relationships: [];
      };
      attachments: {
        Row: {
          id: string; household_id: string; transaction_id: string; storage_path: string;
          file_name: string; mime_type: string; size_bytes: number; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; transaction_id: string; storage_path: string;
          file_name: string; mime_type: string; size_bytes: number; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; transaction_id?: string; storage_path?: string;
          file_name?: string; mime_type?: string; size_bytes?: number; created_at?: string;
        };
        Relationships: [];
      };
      budgets: {
        Row: { id: string; household_id: string; category_id: string; month: string; amount_cents: number };
        Insert: { id?: string; household_id: string; category_id: string; month: string; amount_cents: number };
        Update: { id?: string; household_id?: string; category_id?: string; month?: string; amount_cents?: number };
        Relationships: [];
      };
      goals: {
        Row: {
          id: string; household_id: string; name: string; icon: string | null; color: string | null;
          target_amount_cents: number; target_date: string | null; archived_at: string | null; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; name: string; icon?: string | null; color?: string | null;
          target_amount_cents: number; target_date?: string | null; archived_at?: string | null; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; name?: string; icon?: string | null; color?: string | null;
          target_amount_cents?: number; target_date?: string | null; archived_at?: string | null; created_at?: string;
        };
        Relationships: [];
      };
      goal_contributions: {
        Row: { id: string; goal_id: string; household_id: string; amount_cents: number; date: string; transaction_id: string | null; created_at: string };
        Insert: { id?: string; goal_id: string; household_id: string; amount_cents: number; date: string; transaction_id?: string | null; created_at?: string };
        Update: { id?: string; goal_id?: string; household_id?: string; amount_cents?: number; date?: string; transaction_id?: string | null; created_at?: string };
        Relationships: [];
      };
      categorization_rules: {
        Row: { id: string; household_id: string; matcher: string; category_id: string; source: RuleSource; priority: number; hits: number; created_at: string };
        Insert: { id?: string; household_id: string; matcher: string; category_id: string; source?: RuleSource; priority?: number; hits?: number; created_at?: string };
        Update: { id?: string; household_id?: string; matcher?: string; category_id?: string; source?: RuleSource; priority?: number; hits?: number; created_at?: string };
        Relationships: [];
      };
      import_batches: {
        Row: {
          id: string; household_id: string; account_id: string | null; card_id: string | null;
          file_name: string; format: ImportFormat; status: ImportStatus; rows: Json;
          rows_total: number; rows_imported: number; created_by: string; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; account_id?: string | null; card_id?: string | null;
          file_name: string; format: ImportFormat; status?: ImportStatus; rows?: Json;
          rows_total?: number; rows_imported?: number; created_by: string; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; account_id?: string | null; card_id?: string | null;
          file_name?: string; format?: ImportFormat; status?: ImportStatus; rows?: Json;
          rows_total?: number; rows_imported?: number; created_by?: string; created_at?: string;
        };
        Relationships: [];
      };
      bank_links: {
        Row: {
          id: string; household_id: string; provider: BankLinkProvider; external_id: string; label: string;
          account_id: string | null; card_id: string | null; created_by: string;
          last_synced_at: string | null; last_error: string | null; created_at: string;
        };
        Insert: {
          id?: string; household_id: string; provider: BankLinkProvider; external_id: string; label: string;
          account_id?: string | null; card_id?: string | null; created_by: string;
          last_synced_at?: string | null; last_error?: string | null; created_at?: string;
        };
        Update: {
          id?: string; household_id?: string; provider?: BankLinkProvider; external_id?: string; label?: string;
          account_id?: string | null; card_id?: string | null; created_by?: string;
          last_synced_at?: string | null; last_error?: string | null; created_at?: string;
        };
        Relationships: [];
      };
      ai_insights: {
        Row: { id: string; household_id: string; kind: string; title: string; body: string; dismissed_at: string | null; created_at: string };
        Insert: { id?: string; household_id: string; kind: string; title: string; body: string; dismissed_at?: string | null; created_at?: string };
        Update: { id?: string; household_id?: string; kind?: string; title?: string; body?: string; dismissed_at?: string | null; created_at?: string };
        Relationships: [];
      };
      audit_logs: {
        Row: { id: number; household_id: string; user_id: string | null; table_name: string; record_id: string | null; action: string; diff: Json | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      account_balances: {
        Row: { account_id: string; household_id: string; balance_cents: number };
        Relationships: [];
      };
      invoice_totals: {
        Row: { invoice_id: string; household_id: string; total_cents: number };
        Relationships: [];
      };
      card_used_limits: {
        Row: { card_id: string; household_id: string; used_cents: number };
        Relationships: [];
      };
    };
    Functions: {
      get_or_create_invoice: { Args: { p_card_id: string; p_date: string }; Returns: string };
      create_transfer: {
        Args: { p_from_account: string; p_to_account: string; p_amount_cents: number; p_date: string; p_description?: string | null };
        Returns: string;
      };
      create_installment_purchase: {
        Args: {
          p_card_id: string; p_description: string; p_total_cents: number;
          p_count: number; p_first_date: string; p_category_id?: string | null; p_responsible?: string | null;
        };
        Returns: string;
      };
      pay_invoice: {
        Args: { p_invoice_id: string; p_account_id: string; p_amount_cents: number; p_date: string };
        Returns: string;
      };
      reopen_invoice: { Args: { p_invoice_id: string }; Returns: undefined };
      add_member_by_email: { Args: { p_household: string; p_email: string }; Returns: undefined };
      import_transactions: { Args: { p_batch_id: string; p_rows: Json }; Returns: number };
      app_close_due_invoices: { Args: Record<string, never>; Returns: number };
      app_materialize_recurrences: { Args: Record<string, never>; Returns: number };
      app_upcoming_dues: {
        Args: { p_days?: number };
        Returns: Array<{
          household_id: string; description: string; amount_cents: number;
          due_date: string; kind: string; days_until: number;
        }>;
      };
    };
    Enums: {
      account_type: AccountType;
      transaction_type: TransactionType;
      transaction_status: TransactionStatus;
      invoice_status: InvoiceStatus;
      category_kind: CategoryKind;
      member_role: MemberRole;
      recurrence_freq: RecurrenceFreq;
      rule_source: RuleSource;
      import_format: ImportFormat;
      import_status: ImportStatus;
      bank_link_provider: BankLinkProvider;
      transaction_origin: TransactionOrigin;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update'];
export type Views<T extends keyof Database['public']['Views']> = Database['public']['Views'][T]['Row'];
