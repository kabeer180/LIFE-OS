// Generated from the database schema. Regenerate with `npm run db:types` after changing migrations.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activity_log: {
        Row: {
          id: number;
          user_id: string;
          actor: string;
          action: string;
          entity_type: string | null;
          entity_id: string | null;
          summary: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id?: string;
          actor?: string;
          action: string;
          entity_type?: string | null;
          entity_id?: string | null;
          summary?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: number;
          user_id?: string;
          actor?: string;
          action?: string;
          entity_type?: string | null;
          entity_id?: string | null;
          summary?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [

        ];
      };
      ai_actions: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string | null;
          message_id: string | null;
          tool_name: string;
          arguments: Json;
          risk: string;
          status: string;
          summary: string | null;
          result: Json | null;
          error: string | null;
          requested_by: string;
          requested_at: string;
          decided_at: string | null;
          executed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          conversation_id?: string | null;
          message_id?: string | null;
          tool_name: string;
          arguments?: Json;
          risk?: string;
          status?: string;
          summary?: string | null;
          result?: Json | null;
          error?: string | null;
          requested_by?: string;
          requested_at?: string;
          decided_at?: string | null;
          executed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string | null;
          message_id?: string | null;
          tool_name?: string;
          arguments?: Json;
          risk?: string;
          status?: string;
          summary?: string | null;
          result?: Json | null;
          error?: string | null;
          requested_by?: string;
          requested_at?: string;
          decided_at?: string | null;
          executed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_actions_conversation_id_user_id_fkey";
            columns: ["conversation_id","user_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "ai_actions_message_id_user_id_fkey";
            columns: ["message_id","user_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      ai_memories: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          content: string;
          source: string;
          importance: number;
          embedding: string | null;
          last_used_at: string | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          kind?: string;
          content: string;
          source?: string;
          importance?: number;
          embedding?: string | null;
          last_used_at?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: string;
          content?: string;
          source?: string;
          importance?: number;
          embedding?: string | null;
          last_used_at?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      assessments: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          kind: string;
          title: string;
          due_at: string | null;
          weight: number | null;
          max_score: number | null;
          score: number | null;
          status: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          subject_id?: string | null;
          kind?: string;
          title: string;
          due_at?: string | null;
          weight?: number | null;
          max_score?: number | null;
          score?: number | null;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          subject_id?: string | null;
          kind?: string;
          title?: string;
          due_at?: string | null;
          weight?: number | null;
          max_score?: number | null;
          score?: number | null;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessments_subject_id_user_id_fkey";
            columns: ["subject_id","user_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      body_metrics: {
        Row: {
          id: string;
          user_id: string;
          measured_on: string;
          weight_kg: number | null;
          body_fat_pct: number | null;
          waist_cm: number | null;
          notes: string | null;
          source: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          measured_on: string;
          weight_kg?: number | null;
          body_fat_pct?: number | null;
          waist_cm?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          measured_on?: string;
          weight_kg?: number | null;
          body_fat_pct?: number | null;
          waist_cm?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
        };
        Relationships: [

        ];
      };
      budgets: {
        Row: {
          id: string;
          user_id: string;
          category: string;
          month: string;
          amount: number;
          currency: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          category: string;
          month: string;
          amount: number;
          currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category?: string;
          month?: string;
          amount?: number;
          currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      calendar_events: {
        Row: {
          id: string;
          user_id: string;
          task_id: string | null;
          project_id: string | null;
          title: string;
          description: string | null;
          location: string | null;
          category: string;
          starts_at: string;
          ends_at: string;
          all_day: boolean;
          recurrence_rule: string | null;
          color: string | null;
          source: string;
          external_id: string | null;
          external_calendar_id: string | null;
          created_at: string;
          updated_at: string;
          recurrence_exceptions: string[];
        };
        Insert: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          project_id?: string | null;
          title: string;
          description?: string | null;
          location?: string | null;
          category?: string;
          starts_at: string;
          ends_at: string;
          all_day?: boolean;
          recurrence_rule?: string | null;
          color?: string | null;
          source?: string;
          external_id?: string | null;
          external_calendar_id?: string | null;
          created_at?: string;
          updated_at?: string;
          recurrence_exceptions?: string[];
        };
        Update: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          project_id?: string | null;
          title?: string;
          description?: string | null;
          location?: string | null;
          category?: string;
          starts_at?: string;
          ends_at?: string;
          all_day?: boolean;
          recurrence_rule?: string | null;
          color?: string | null;
          source?: string;
          external_id?: string | null;
          external_calendar_id?: string | null;
          created_at?: string;
          updated_at?: string;
          recurrence_exceptions?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "calendar_events_project_id_user_id_fkey";
            columns: ["project_id","user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "calendar_events_task_id_user_id_fkey";
            columns: ["task_id","user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      checklist_items: {
        Row: {
          id: string;
          user_id: string;
          task_id: string;
          content: string;
          is_done: boolean;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          task_id: string;
          content: string;
          is_done?: boolean;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          task_id?: string;
          content?: string;
          is_done?: boolean;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checklist_items_task_id_user_id_fkey";
            columns: ["task_id","user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      coding_problems: {
        Row: {
          id: string;
          user_id: string;
          platform: string;
          external_id: string | null;
          title: string;
          url: string | null;
          difficulty: string | null;
          rating: number | null;
          topics: string[];
          status: string;
          attempts: number;
          time_spent_minutes: number | null;
          solved_at: string | null;
          next_review_on: string | null;
          notes: string | null;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          platform?: string;
          external_id?: string | null;
          title: string;
          url?: string | null;
          difficulty?: string | null;
          rating?: number | null;
          topics?: string[];
          status?: string;
          attempts?: number;
          time_spent_minutes?: number | null;
          solved_at?: string | null;
          next_review_on?: string | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          platform?: string;
          external_id?: string | null;
          title?: string;
          url?: string | null;
          difficulty?: string | null;
          rating?: number | null;
          topics?: string[];
          status?: string;
          attempts?: number;
          time_spent_minutes?: number | null;
          solved_at?: string | null;
          next_review_on?: string | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      collections: {
        Row: {
          id: string;
          user_id: string;
          parent_id: string | null;
          name: string;
          description: string | null;
          color: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          parent_id?: string | null;
          name: string;
          description?: string | null;
          color?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          parent_id?: string | null;
          name?: string;
          description?: string | null;
          color?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collections_parent_id_user_id_fkey";
            columns: ["parent_id","user_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      contest_results: {
        Row: {
          id: string;
          user_id: string;
          platform: string;
          contest_name: string;
          contest_date: string;
          rank: number | null;
          rating_before: number | null;
          rating_after: number | null;
          problems_solved: number | null;
          source: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          platform: string;
          contest_name: string;
          contest_date: string;
          rank?: number | null;
          rating_before?: number | null;
          rating_after?: number | null;
          problems_solved?: number | null;
          source?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          platform?: string;
          contest_name?: string;
          contest_date?: string;
          rank?: number | null;
          rating_before?: number | null;
          rating_after?: number | null;
          problems_solved?: number | null;
          source?: string;
          created_at?: string;
        };
        Relationships: [

        ];
      };
      conversations: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          context_page: string | null;
          is_pinned: boolean;
          archived_at: string | null;
          last_message_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title?: string;
          context_page?: string | null;
          is_pinned?: boolean;
          archived_at?: string | null;
          last_message_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          context_page?: string | null;
          is_pinned?: boolean;
          archived_at?: string | null;
          last_message_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      daily_health: {
        Row: {
          id: string;
          user_id: string;
          log_date: string;
          sleep_minutes: number | null;
          sleep_quality: number | null;
          water_ml: number | null;
          steps: number | null;
          calories: number | null;
          protein_g: number | null;
          notes: string | null;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          log_date: string;
          sleep_minutes?: number | null;
          sleep_quality?: number | null;
          water_ml?: number | null;
          steps?: number | null;
          calories?: number | null;
          protein_g?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          log_date?: string;
          sleep_minutes?: number | null;
          sleep_quality?: number | null;
          water_ml?: number | null;
          steps?: number | null;
          calories?: number | null;
          protein_g?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      daily_plans: {
        Row: {
          id: string;
          user_id: string;
          plan_date: string;
          top_task_ids: string[];
          intention: string | null;
          planned_at: string | null;
          shutdown_at: string | null;
          wins: string | null;
          reflection: string | null;
          energy: number | null;
          mood: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          plan_date: string;
          top_task_ids?: string[];
          intention?: string | null;
          planned_at?: string | null;
          shutdown_at?: string | null;
          wins?: string | null;
          reflection?: string | null;
          energy?: number | null;
          mood?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          plan_date?: string;
          top_task_ids?: string[];
          intention?: string | null;
          planned_at?: string | null;
          shutdown_at?: string | null;
          wins?: string | null;
          reflection?: string | null;
          energy?: number | null;
          mood?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      goal_checkins: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string;
          value: number | null;
          progress: number | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goal_id: string;
          value?: number | null;
          progress?: number | null;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          goal_id?: string;
          value?: number | null;
          progress?: number | null;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "goal_checkins_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      goals: {
        Row: {
          id: string;
          user_id: string;
          parent_goal_id: string | null;
          title: string;
          description: string | null;
          why: string | null;
          category: string;
          horizon: string;
          status: string;
          progress_mode: string;
          metric_unit: string | null;
          metric_start: number | null;
          metric_target: number | null;
          metric_current: number | null;
          manual_progress: number | null;
          start_date: string | null;
          target_date: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
          progress_updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          parent_goal_id?: string | null;
          title: string;
          description?: string | null;
          why?: string | null;
          category?: string;
          horizon?: string;
          status?: string;
          progress_mode?: string;
          metric_unit?: string | null;
          metric_start?: number | null;
          metric_target?: number | null;
          metric_current?: number | null;
          manual_progress?: number | null;
          start_date?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
          progress_updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          parent_goal_id?: string | null;
          title?: string;
          description?: string | null;
          why?: string | null;
          category?: string;
          horizon?: string;
          status?: string;
          progress_mode?: string;
          metric_unit?: string | null;
          metric_start?: number | null;
          metric_target?: number | null;
          metric_current?: number | null;
          manual_progress?: number | null;
          start_date?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
          progress_updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "goals_parent_goal_id_user_id_fkey";
            columns: ["parent_goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      habit_logs: {
        Row: {
          id: string;
          user_id: string;
          habit_id: string;
          log_date: string;
          count: number;
          note: string | null;
          source: string;
          created_at: string;
          kind: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          habit_id: string;
          log_date: string;
          count?: number;
          note?: string | null;
          source?: string;
          created_at?: string;
          kind?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          habit_id?: string;
          log_date?: string;
          count?: number;
          note?: string | null;
          source?: string;
          created_at?: string;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_user_id_fkey";
            columns: ["habit_id","user_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string | null;
          name: string;
          description: string | null;
          cadence: string;
          target_count: number;
          weekdays: number[];
          color: string | null;
          reminder_time: string | null;
          position: number;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
          last_reminded_on: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name: string;
          description?: string | null;
          cadence?: string;
          target_count?: number;
          weekdays?: number[];
          color?: string | null;
          reminder_time?: string | null;
          position?: number;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
          last_reminded_on?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name?: string;
          description?: string | null;
          cadence?: string;
          target_count?: number;
          weekdays?: number[];
          color?: string | null;
          reminder_time?: string | null;
          position?: number;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
          last_reminded_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "habits_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      integration_credentials: {
        Row: {
          integration_id: string;
          user_id: string;
          access_token: string | null;
          refresh_token: string | null;
          expires_at: string | null;
          token_type: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          integration_id: string;
          user_id: string;
          access_token?: string | null;
          refresh_token?: string | null;
          expires_at?: string | null;
          token_type?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          integration_id?: string;
          user_id?: string;
          access_token?: string | null;
          refresh_token?: string | null;
          expires_at?: string | null;
          token_type?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "integration_credentials_integration_id_user_id_fkey";
            columns: ["integration_id","user_id"];
            isOneToOne: false;
            referencedRelation: "integrations";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      integrations: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          status: string;
          account_label: string | null;
          scopes: string[];
          settings: Json;
          last_synced_at: string | null;
          last_error: string | null;
          connected_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          provider: string;
          status?: string;
          account_label?: string | null;
          scopes?: string[];
          settings?: Json;
          last_synced_at?: string | null;
          last_error?: string | null;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: string;
          status?: string;
          account_label?: string | null;
          scopes?: string[];
          settings?: Json;
          last_synced_at?: string | null;
          last_error?: string | null;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      job_applications: {
        Row: {
          id: string;
          user_id: string;
          resume_id: string | null;
          company: string;
          role_title: string;
          kind: string;
          location: string | null;
          url: string | null;
          status: string;
          applied_on: string | null;
          next_step: string | null;
          next_step_on: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          resume_id?: string | null;
          company: string;
          role_title: string;
          kind?: string;
          location?: string | null;
          url?: string | null;
          status?: string;
          applied_on?: string | null;
          next_step?: string | null;
          next_step_on?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          resume_id?: string | null;
          company?: string;
          role_title?: string;
          kind?: string;
          location?: string | null;
          url?: string | null;
          status?: string;
          applied_on?: string | null;
          next_step?: string | null;
          next_step_on?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_applications_resume_id_user_id_fkey";
            columns: ["resume_id","user_id"];
            isOneToOne: false;
            referencedRelation: "resumes";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      knowledge_chunks: {
        Row: {
          id: number;
          user_id: string;
          note_id: string;
          chunk_index: number;
          content: string;
          token_count: number | null;
          embedding: string | null;
          embedding_model: string | null;
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id?: string;
          note_id: string;
          chunk_index: number;
          content: string;
          token_count?: number | null;
          embedding?: string | null;
          embedding_model?: string | null;
          created_at?: string;
        };
        Update: {
          id?: number;
          user_id?: string;
          note_id?: string;
          chunk_index?: number;
          content?: string;
          token_count?: number | null;
          embedding?: string | null;
          embedding_model?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_note_id_user_id_fkey";
            columns: ["note_id","user_id"];
            isOneToOne: false;
            referencedRelation: "notes";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      learning_sessions: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          topic: string;
          kind: string;
          session_date: string;
          minutes: number;
          confidence: number | null;
          resource_url: string | null;
          notes: string | null;
          source: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          subject_id?: string | null;
          topic: string;
          kind?: string;
          session_date: string;
          minutes: number;
          confidence?: number | null;
          resource_url?: string | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          subject_id?: string | null;
          topic?: string;
          kind?: string;
          session_date?: string;
          minutes?: number;
          confidence?: number | null;
          resource_url?: string | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_sessions_subject_id_user_id_fkey";
            columns: ["subject_id","user_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string;
          role: string;
          content: Json;
          text_content: string | null;
          model: string | null;
          input_tokens: number | null;
          output_tokens: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          conversation_id: string;
          role: string;
          content: Json;
          text_content?: string | null;
          model?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string;
          role?: string;
          content?: Json;
          text_content?: string | null;
          model?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_user_id_fkey";
            columns: ["conversation_id","user_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      milestones: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string | null;
          project_id: string | null;
          title: string;
          description: string | null;
          due_date: string | null;
          completed_at: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          project_id?: string | null;
          title: string;
          description?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          project_id?: string | null;
          title?: string;
          description?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "milestones_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "milestones_project_id_user_id_fkey";
            columns: ["project_id","user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      note_links: {
        Row: {
          user_id: string;
          source_note_id: string;
          target_note_id: string;
          label: string | null;
          created_at: string;
        };
        Insert: {
          user_id?: string;
          source_note_id: string;
          target_note_id: string;
          label?: string | null;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          source_note_id?: string;
          target_note_id?: string;
          label?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "note_links_source_note_id_user_id_fkey";
            columns: ["source_note_id","user_id"];
            isOneToOne: false;
            referencedRelation: "notes";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "note_links_target_note_id_user_id_fkey";
            columns: ["target_note_id","user_id"];
            isOneToOne: false;
            referencedRelation: "notes";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      notes: {
        Row: {
          id: string;
          user_id: string;
          collection_id: string | null;
          kind: string;
          title: string;
          content: string;
          url: string | null;
          file_path: string | null;
          mime_type: string | null;
          file_size: number | null;
          extracted_text: string | null;
          summary: string | null;
          summary_generated_at: string | null;
          tags: string[];
          is_pinned: boolean;
          archived_at: string | null;
          search: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          collection_id?: string | null;
          kind?: string;
          title: string;
          content?: string;
          url?: string | null;
          file_path?: string | null;
          mime_type?: string | null;
          file_size?: number | null;
          extracted_text?: string | null;
          summary?: string | null;
          summary_generated_at?: string | null;
          tags?: string[];
          is_pinned?: boolean;
          archived_at?: string | null;
          search?: never;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          collection_id?: string | null;
          kind?: string;
          title?: string;
          content?: string;
          url?: string | null;
          file_path?: string | null;
          mime_type?: string | null;
          file_size?: number | null;
          extracted_text?: string | null;
          summary?: string | null;
          summary_generated_at?: string | null;
          tags?: string[];
          is_pinned?: boolean;
          archived_at?: string | null;
          search?: never;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notes_collection_id_user_id_fkey";
            columns: ["collection_id","user_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          title: string;
          body: string | null;
          link: string | null;
          entity_type: string | null;
          entity_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          kind?: string;
          title: string;
          body?: string | null;
          link?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: string;
          title?: string;
          body?: string | null;
          link?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [

        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          timezone: string;
          currency: string;
          week_starts_on: number;
          day_starts_at: string;
          day_ends_at: string;
          preferences: Json;
          onboarded_at: string | null;
          created_at: string;
          updated_at: string;
          nudge_plan: boolean;
          nudge_shutdown: boolean;
          plan_nudged_on: string | null;
          shutdown_nudged_on: string | null;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          timezone?: string;
          currency?: string;
          week_starts_on?: number;
          day_starts_at?: string;
          day_ends_at?: string;
          preferences?: Json;
          onboarded_at?: string | null;
          created_at?: string;
          updated_at?: string;
          nudge_plan?: boolean;
          nudge_shutdown?: boolean;
          plan_nudged_on?: string | null;
          shutdown_nudged_on?: string | null;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          timezone?: string;
          currency?: string;
          week_starts_on?: number;
          day_starts_at?: string;
          day_ends_at?: string;
          preferences?: Json;
          onboarded_at?: string | null;
          created_at?: string;
          updated_at?: string;
          nudge_plan?: boolean;
          nudge_shutdown?: boolean;
          plan_nudged_on?: string | null;
          shutdown_nudged_on?: string | null;
        };
        Relationships: [

        ];
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string | null;
          name: string;
          description: string | null;
          status: string;
          area: string;
          color: string | null;
          repo_url: string | null;
          live_url: string | null;
          start_date: string | null;
          target_date: string | null;
          completed_at: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name: string;
          description?: string | null;
          status?: string;
          area?: string;
          color?: string | null;
          repo_url?: string | null;
          live_url?: string | null;
          start_date?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name?: string;
          description?: string | null;
          status?: string;
          area?: string;
          color?: string | null;
          repo_url?: string | null;
          live_url?: string | null;
          start_date?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      reminders: {
        Row: {
          id: string;
          user_id: string;
          entity_type: string;
          entity_id: string | null;
          remind_at: string;
          channel: string;
          message: string | null;
          sent_at: string | null;
          dismissed_at: string | null;
          created_at: string;
          offset_minutes: number | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          entity_type: string;
          entity_id?: string | null;
          remind_at: string;
          channel?: string;
          message?: string | null;
          sent_at?: string | null;
          dismissed_at?: string | null;
          created_at?: string;
          offset_minutes?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          entity_type?: string;
          entity_id?: string | null;
          remind_at?: string;
          channel?: string;
          message?: string | null;
          sent_at?: string | null;
          dismissed_at?: string | null;
          created_at?: string;
          offset_minutes?: number | null;
        };
        Relationships: [

        ];
      };
      resumes: {
        Row: {
          id: string;
          user_id: string;
          label: string;
          target_role: string | null;
          file_path: string | null;
          notes: string | null;
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          label: string;
          target_role?: string | null;
          file_path?: string | null;
          notes?: string | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          label?: string;
          target_role?: string | null;
          file_path?: string | null;
          notes?: string | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      savings_goals: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string | null;
          name: string;
          target_amount: number;
          current_amount: number;
          currency: string;
          target_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name: string;
          target_amount: number;
          current_amount?: number;
          currency?: string;
          target_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          goal_id?: string | null;
          name?: string;
          target_amount?: number;
          current_amount?: number;
          currency?: string;
          target_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "savings_goals_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      subjects: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          code: string | null;
          term: string | null;
          instructor: string | null;
          credits: number | null;
          color: string | null;
          syllabus: Json;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          code?: string | null;
          term?: string | null;
          instructor?: string | null;
          credits?: number | null;
          color?: string | null;
          syllabus?: Json;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          code?: string | null;
          term?: string | null;
          instructor?: string | null;
          credits?: number | null;
          color?: string | null;
          syllabus?: Json;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          amount: number;
          currency: string;
          billing_cycle: string;
          category: string;
          next_renewal_on: string | null;
          url: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          amount: number;
          currency?: string;
          billing_cycle?: string;
          category?: string;
          next_renewal_on?: string | null;
          url?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          amount?: number;
          currency?: string;
          billing_cycle?: string;
          category?: string;
          next_renewal_on?: string | null;
          url?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          project_id: string | null;
          goal_id: string | null;
          milestone_id: string | null;
          parent_task_id: string | null;
          title: string;
          notes: string | null;
          status: string;
          priority: number;
          due_date: string | null;
          due_time: string | null;
          scheduled_date: string | null;
          estimate_minutes: number | null;
          actual_minutes: number | null;
          recurrence_rule: string | null;
          recurrence_source_id: string | null;
          tags: string[];
          position: number;
          source: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          project_id?: string | null;
          goal_id?: string | null;
          milestone_id?: string | null;
          parent_task_id?: string | null;
          title: string;
          notes?: string | null;
          status?: string;
          priority?: number;
          due_date?: string | null;
          due_time?: string | null;
          scheduled_date?: string | null;
          estimate_minutes?: number | null;
          actual_minutes?: number | null;
          recurrence_rule?: string | null;
          recurrence_source_id?: string | null;
          tags?: string[];
          position?: number;
          source?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          project_id?: string | null;
          goal_id?: string | null;
          milestone_id?: string | null;
          parent_task_id?: string | null;
          title?: string;
          notes?: string | null;
          status?: string;
          priority?: number;
          due_date?: string | null;
          due_time?: string | null;
          scheduled_date?: string | null;
          estimate_minutes?: number | null;
          actual_minutes?: number | null;
          recurrence_rule?: string | null;
          recurrence_source_id?: string | null;
          tags?: string[];
          position?: number;
          source?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_goal_id_user_id_fkey";
            columns: ["goal_id","user_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "tasks_milestone_id_user_id_fkey";
            columns: ["milestone_id","user_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "tasks_parent_task_id_user_id_fkey";
            columns: ["parent_task_id","user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "tasks_project_id_user_id_fkey";
            columns: ["project_id","user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "tasks_recurrence_source_id_user_id_fkey";
            columns: ["recurrence_source_id","user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      time_entries: {
        Row: {
          id: string;
          user_id: string;
          task_id: string | null;
          project_id: string | null;
          category: string;
          started_at: string;
          ended_at: string | null;
          duration_minutes: number | null;
          note: string | null;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          project_id?: string | null;
          category?: string;
          started_at: string;
          ended_at?: string | null;
          duration_minutes?: never;
          note?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          project_id?: string | null;
          category?: string;
          started_at?: string;
          ended_at?: string | null;
          duration_minutes?: never;
          note?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "time_entries_project_id_user_id_fkey";
            columns: ["project_id","user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id","user_id"];
          },
          {
            foreignKeyName: "time_entries_task_id_user_id_fkey";
            columns: ["task_id","user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          subscription_id: string | null;
          kind: string;
          amount: number;
          currency: string;
          category: string;
          merchant: string | null;
          note: string | null;
          occurred_on: string;
          receipt_path: string | null;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          subscription_id?: string | null;
          kind?: string;
          amount: number;
          currency?: string;
          category?: string;
          merchant?: string | null;
          note?: string | null;
          occurred_on: string;
          receipt_path?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          subscription_id?: string | null;
          kind?: string;
          amount?: number;
          currency?: string;
          category?: string;
          merchant?: string | null;
          note?: string | null;
          occurred_on?: string;
          receipt_path?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_subscription_id_user_id_fkey";
            columns: ["subscription_id","user_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      weekly_reviews: {
        Row: {
          id: string;
          user_id: string;
          week_start: string;
          went_well: string | null;
          to_improve: string | null;
          next_focus: string | null;
          stats: Json;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          week_start: string;
          went_well?: string | null;
          to_improve?: string | null;
          next_focus?: string | null;
          stats?: Json;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          week_start?: string;
          went_well?: string | null;
          to_improve?: string | null;
          next_focus?: string | null;
          stats?: Json;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      workflow_runs: {
        Row: {
          id: string;
          user_id: string;
          workflow_id: string;
          status: string;
          trigger_source: string;
          started_at: string | null;
          finished_at: string | null;
          output: Json | null;
          error: string | null;
          attempt: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          workflow_id: string;
          status?: string;
          trigger_source?: string;
          started_at?: string | null;
          finished_at?: string | null;
          output?: Json | null;
          error?: string | null;
          attempt?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          workflow_id?: string;
          status?: string;
          trigger_source?: string;
          started_at?: string | null;
          finished_at?: string | null;
          output?: Json | null;
          error?: string | null;
          attempt?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workflow_runs_workflow_id_user_id_fkey";
            columns: ["workflow_id","user_id"];
            isOneToOne: false;
            referencedRelation: "workflows";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      workflows: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          template: string | null;
          trigger_type: string;
          trigger_config: Json;
          conditions: Json;
          actions: Json;
          is_enabled: boolean;
          requires_approval: boolean;
          last_run_at: string | null;
          next_run_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          description?: string | null;
          template?: string | null;
          trigger_type: string;
          trigger_config?: Json;
          conditions?: Json;
          actions?: Json;
          is_enabled?: boolean;
          requires_approval?: boolean;
          last_run_at?: string | null;
          next_run_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          template?: string | null;
          trigger_type?: string;
          trigger_config?: Json;
          conditions?: Json;
          actions?: Json;
          is_enabled?: boolean;
          requires_approval?: boolean;
          last_run_at?: string | null;
          next_run_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
      workout_sets: {
        Row: {
          id: string;
          user_id: string;
          workout_id: string;
          exercise: string;
          set_index: number;
          reps: number | null;
          weight_kg: number | null;
          distance_km: number | null;
          duration_seconds: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          workout_id: string;
          exercise: string;
          set_index?: number;
          reps?: number | null;
          weight_kg?: number | null;
          distance_km?: number | null;
          duration_seconds?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          workout_id?: string;
          exercise?: string;
          set_index?: number;
          reps?: number | null;
          weight_kg?: number | null;
          distance_km?: number | null;
          duration_seconds?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_sets_workout_id_user_id_fkey";
            columns: ["workout_id","user_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id","user_id"];
          },
        ];
      };
      workouts: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          workout_type: string;
          started_at: string;
          duration_minutes: number | null;
          perceived_effort: number | null;
          notes: string | null;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title: string;
          workout_type?: string;
          started_at: string;
          duration_minutes?: number | null;
          perceived_effort?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          workout_type?: string;
          started_at?: string;
          duration_minutes?: number | null;
          perceived_effort?: number | null;
          notes?: string | null;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [

        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      complete_task: {
        Args: { p_task_id: string; p_next_due?: string | null; p_next_scheduled?: string | null };
        Returns: string | null;
      };
      reopen_task: {
        Args: { p_task_id: string };
        Returns: boolean;
      };
      match_knowledge_chunks: {
        Args: { query_embedding: string; match_count?: number; min_similarity?: number };
        Returns: {
          chunk_id: number;
          note_id: string;
          note_title: string;
          content: string;
          similarity: number;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
