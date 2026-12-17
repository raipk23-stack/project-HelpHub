export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = "clinician" | "specialist";
export type SessionStatus = "waiting" | "active" | "closed";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          role: AppRole;
          created_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          role?: AppRole;
          created_at?: string;
        };
        Update: {
          full_name?: string | null;
          role?: AppRole;
          created_at?: string;
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          code: string;
          clinician_id: string;
          specialist_id: string | null;
          status: SessionStatus;
          consent_at: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          clinician_id: string;
          specialist_id?: string | null;
          status?: SessionStatus;
          consent_at: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          clinician_id?: string;
          specialist_id?: string | null;
          status?: SessionStatus;
          consent_at?: string;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      snapshots: {
        Row: {
          id: string;
          session_id: string;
          file_path: string;
          drawings: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          file_path: string;
          drawings?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          file_path?: string;
          drawings?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          session_id: string;
          sender_id: string;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          sender_id: string;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          sender_id?: string;
          body?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          opened_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          opened_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          user_id?: string;
          opened_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_guidance_session: {
        Args: { p_consent_confirmed: boolean };
        Returns: { session_id: string; code: string }[];
      };
      join_guidance_session: {
        Args: { p_code: string };
        Returns: { session_id: string }[];
      };
      record_session_open: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
      close_guidance_session: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      session_status: SessionStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
