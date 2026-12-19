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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_details: {
        Row: {
          date_of_birth: string
          terms_accepted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date_of_birth: string
          terms_accepted_at: string
          user_id: string
        }
        Update: {
          date_of_birth?: string
          terms_accepted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_actions: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          id: number
          reason: string
          target_id: string
          target_kind: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          reason: string
          target_id: string
          target_kind: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          reason?: string
          target_id?: string
          target_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_drafting_runs: {
        Row: {
          cache_creation_input_tokens: number
          cache_read_input_tokens: number
          created_at: string
          error: string | null
          id: number
          input_tokens: number
          listing_id: string | null
          model: string
          outcome: string
          output_tokens: number
          wardrobe_piece_id: string | null
        }
        ComputedFields: never
        Insert: {
          cache_creation_input_tokens?: number
          cache_read_input_tokens?: number
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          listing_id?: string | null
          model: string
          outcome: string
          output_tokens?: number
          wardrobe_piece_id?: string | null
        }
        Update: {
          cache_creation_input_tokens?: number
          cache_read_input_tokens?: number
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          listing_id?: string | null
          model?: string
          outcome?: string
          output_tokens?: number
          wardrobe_piece_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_drafting_runs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      bag_items: {
        Row: {
          created_at: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bag_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_verification_requests: {
        Row: {
          company_name: string
          company_number: string
          contact_email: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          company_number: string
          contact_email: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          company_name?: string
          company_number?: string
          contact_email?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_verification_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_verification_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          ban_reason: string | null
          id: number
          is_banned: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          ban_reason?: string | null
          id?: never
          is_banned?: boolean
          name: string
        }
        Update: {
          ban_reason?: string | null
          id?: never
          is_banned?: boolean
          name?: string
        }
        Relationships: []
      }
      business_rules: {
        Row: {
          key: string
          value: number
        }
        ComputedFields: never
        Insert: {
          key: string
          value: number
        }
        Update: {
          key?: string
          value?: number
        }
        Relationships: []
      }
      campaign_items: {
        Row: {
          campaign_id: string
          listing_id: string | null
          position: number
          post_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          listing_id?: string | null
          position: number
          post_id?: string | null
        }
        Update: {
          campaign_id?: string
          listing_id?: string | null
          position?: number
          post_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_items_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          image_path: string
          starts_at: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          image_path: string
          starts_at: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          image_path?: string
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_of_mind_returns: {
        Row: {
          buyer_id: string
          created_at: string
          items_pence: number
          listing_ids: string[]
          order_id: string
          postage_refund_pence: number
          refund_pence: number | null
          refunded_at: string | null
          return_postage_pence: number
          seller_id: string
          status: Database["public"]["Enums"]["change_of_mind_status"]
          stripe_refund_id: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          items_pence: number
          listing_ids: string[]
          order_id: string
          postage_refund_pence: number
          refund_pence?: never
          refunded_at?: string | null
          return_postage_pence: number
          seller_id: string
          status?: Database["public"]["Enums"]["change_of_mind_status"]
          stripe_refund_id?: string | null
        }
        Update: {
          buyer_id?: string
          created_at?: string
          items_pence?: number
          listing_ids?: string[]
          order_id?: string
          postage_refund_pence?: number
          refund_pence?: never
          refunded_at?: string | null
          return_postage_pence?: number
          seller_id?: string
          status?: Database["public"]["Enums"]["change_of_mind_status"]
          stripe_refund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_of_mind_returns_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_of_mind_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_of_mind_returns_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          parent_id: string | null
          post_id: string
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id: string
          removed_at?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id?: string
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          last_message_at: string | null
          listing_id: string | null
          order_id: string | null
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          last_message_at?: string | null
          listing_id?: string | null
          order_id?: string | null
          seller_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          last_message_at?: string | null
          listing_id?: string | null
          order_id?: string | null
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courier_events: {
        Row: {
          courier_reference: string
          event_id: string
          occurred_at: string
          outcome: string
          received_at: string
          stage: Database["public"]["Enums"]["tracking_stage"]
        }
        ComputedFields: never
        Insert: {
          courier_reference: string
          event_id: string
          occurred_at: string
          outcome: string
          received_at?: string
          stage: Database["public"]["Enums"]["tracking_stage"]
        }
        Update: {
          courier_reference?: string
          event_id?: string
          occurred_at?: string
          outcome?: string
          received_at?: string
          stage?: Database["public"]["Enums"]["tracking_stage"]
        }
        Relationships: []
      }
      disputes: {
        Row: {
          buyer_id: string
          closed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string | null
          decision_reason: string | null
          description: string
          escalated_at: string | null
          escalated_by: string | null
          id: string
          order_id: string
          partial_refund_pence: number | null
          photo_paths: string[]
          reason: Database["public"]["Enums"]["dispute_reason"]
          respond_by: string
          responded_at: string | null
          return_due_at: string | null
          seller_id: string
          seller_missed: boolean
          seller_photo_paths: string[]
          seller_reply: string | null
          status: Database["public"]["Enums"]["dispute_status"]
          stripe_refund_id: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          closed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_reason?: string | null
          description: string
          escalated_at?: string | null
          escalated_by?: string | null
          id?: string
          order_id: string
          partial_refund_pence?: number | null
          photo_paths?: string[]
          reason: Database["public"]["Enums"]["dispute_reason"]
          respond_by: string
          responded_at?: string | null
          return_due_at?: string | null
          seller_id: string
          seller_missed?: boolean
          seller_photo_paths?: string[]
          seller_reply?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
          stripe_refund_id?: string | null
        }
        Update: {
          buyer_id?: string
          closed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_reason?: string | null
          description?: string
          escalated_at?: string | null
          escalated_by?: string | null
          id?: string
          order_id?: string
          partial_refund_pence?: number | null
          photo_paths?: string[]
          reason?: Database["public"]["Enums"]["dispute_reason"]
          respond_by?: string
          responded_at?: string | null
          return_due_at?: string | null
          seller_id?: string
          seller_missed?: boolean
          seller_photo_paths?: string[]
          seller_reply?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
          stripe_refund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "disputes_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_escalated_by_fkey"
            columns: ["escalated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          attempts: number
          created_at: string
          id: string
          kind: string
          last_error: string | null
          note: string | null
          order_id: string
          sent_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          kind: string
          last_error?: string | null
          note?: string | null
          order_id: string
          sent_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          note?: string | null
          order_id?: string
          sent_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_weights: {
        Row: {
          following: number
          id: boolean
          popularity: number
          recency: number
          recency_half_life_hours: number
          skip: number
          taste: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          following?: number
          id?: boolean
          popularity?: number
          recency?: number
          recency_half_life_hours?: number
          skip?: number
          taste?: number
          updated_at?: string
        }
        Update: {
          following?: number
          id?: boolean
          popularity?: number
          recency?: number
          recency_half_life_hours?: number
          skip?: number
          taste?: number
          updated_at?: string
        }
        Relationships: []
      }
      fit_check_runs: {
        Row: {
          created_at: string
          error: string | null
          id: number
          input_tokens: number
          listing_id: string | null
          model: string
          outcome: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          listing_id?: string | null
          model: string
          outcome: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          listing_id?: string | null
          model?: string
          outcome?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fit_check_runs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fit_check_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fittings: {
        Row: {
          answers: NonNullable<Json>
          finished_at: string | null
          skipped_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          finished_at?: string | null
          skipped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          finished_at?: string | null
          skipped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fittings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          followed_id: string
          follower_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followed_id: string
          follower_id: string
        }
        Update: {
          created_at?: string
          followed_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_followed_id_fkey"
            columns: ["followed_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guide_sections: {
        Row: {
          body: string
          heading: string
          position: number
          post_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          heading: string
          position: number
          post_id: string
        }
        Update: {
          body?: string
          heading?: string
          position?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guide_sections_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_offer_floors: {
        Row: {
          listing_id: string
          lowest_offer_pence: number
        }
        ComputedFields: never
        Insert: {
          listing_id: string
          lowest_offer_pence: number
        }
        Update: {
          listing_id?: string
          lowest_offer_pence?: number
        }
        Relationships: [
          {
            foreignKeyName: "listing_offer_floors_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_options: {
        Row: {
          kind: string
          position: number
          value: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          position: number
          value: string
        }
        Update: {
          kind?: string
          position?: number
          value?: string
        }
        Relationships: []
      }
      listing_transcripts: {
        Row: {
          listing_id: string
          transcript: string
        }
        ComputedFields: never
        Insert: {
          listing_id: string
          transcript?: string
        }
        Update: {
          listing_id?: string
          transcript?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_transcripts_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_views: {
        Row: {
          listing_id: string
          viewed_on: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          listing_id: string
          viewed_on?: string
          viewer_id: string
        }
        Update: {
          listing_id?: string
          viewed_on?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_views_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          ai_started_at: string | null
          ai_status: string | null
          back_photo_path: string | null
          brand_id: number | null
          brand_tag: string | null
          category: string | null
          colours: string[]
          condition: string | null
          created_at: string
          delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          description: string
          fabric: string
          front_photo_path: string | null
          id: string
          no_change_of_mind_return: boolean
          price_pence: number | null
          published_at: string | null
          removed_at: string | null
          seller_id: string
          size: string | null
          status: Database["public"]["Enums"]["listing_status"]
          title: string
        }
        ComputedFields: never
        Insert: {
          ai_started_at?: string | null
          ai_status?: string | null
          back_photo_path?: string | null
          brand_id?: number | null
          brand_tag?: string | null
          category?: string | null
          colours?: string[]
          condition?: string | null
          created_at?: string
          delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          description?: string
          fabric?: string
          front_photo_path?: string | null
          id?: string
          no_change_of_mind_return?: boolean
          price_pence?: number | null
          published_at?: string | null
          removed_at?: string | null
          seller_id: string
          size?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          title?: string
        }
        Update: {
          ai_started_at?: string | null
          ai_status?: string | null
          back_photo_path?: string | null
          brand_id?: number | null
          brand_tag?: string | null
          category?: string | null
          colours?: string[]
          condition?: string | null
          created_at?: string
          delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          description?: string
          fabric?: string
          front_photo_path?: string | null
          id?: string
          no_change_of_mind_return?: boolean
          price_pence?: number | null
          published_at?: string | null
          removed_at?: string | null
          seller_id?: string
          size?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "listings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      london_postcodes: {
        Row: {
          code: string
        }
        ComputedFields: never
        Insert: {
          code: string
        }
        Update: {
          code?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          removed_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          removed_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          removed_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mux_assets_to_delete: {
        Row: {
          asset_id: string
          queued_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          queued_at?: string
        }
        Update: {
          asset_id?: string
          queued_at?: string
        }
        Relationships: []
      }
      notification_mutes: {
        Row: {
          kind: Database["public"]["Enums"]["notification_kind"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kind: Database["public"]["Enums"]["notification_kind"]
          user_id?: string
        }
        Update: {
          kind?: Database["public"]["Enums"]["notification_kind"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_mutes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          listing_id: string | null
          note: string | null
          offer_id: string | null
          order_id: string | null
          post_id: string | null
          price_pence: number | null
          read_at: string | null
          report_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["notification_kind"]
          listing_id?: string | null
          note?: string | null
          offer_id?: string | null
          order_id?: string | null
          post_id?: string | null
          price_pence?: number | null
          read_at?: string | null
          report_id?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          listing_id?: string | null
          note?: string | null
          offer_id?: string | null
          order_id?: string | null
          post_id?: string | null
          price_pence?: number | null
          read_at?: string | null
          report_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      occasion_plan_runs: {
        Row: {
          created_at: string
          error: string | null
          id: number
          input_tokens: number
          model: string
          outcome: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model: string
          outcome: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model?: string
          outcome?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "occasion_plan_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      occasion_signals: {
        Row: {
          created_at: string
          listing_id: string
          occasion_id: string
          signal: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          occasion_id: string
          signal: string
          user_id?: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          occasion_id?: string
          signal?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "occasion_signals_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occasion_signals_occasion_id_fkey"
            columns: ["occasion_id"]
            isOneToOne: false
            referencedRelation: "occasions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occasion_signals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      occasions: {
        Row: {
          brand_ids: number[]
          brief: string
          colours: string[]
          conditions: string[]
          created_at: string
          delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          fabrics: string[]
          id: string
          looks_for: string[]
          max_price_pence: number | null
          min_price_pence: number | null
          name: string
          query: string
          sizes: string[]
          sold_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand_ids?: number[]
          brief?: string
          colours?: string[]
          conditions?: string[]
          created_at?: string
          delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          fabrics?: string[]
          id?: string
          looks_for?: string[]
          max_price_pence?: number | null
          min_price_pence?: number | null
          name: string
          query?: string
          sizes?: string[]
          sold_by?: string
          user_id?: string
        }
        Update: {
          brand_ids?: number[]
          brief?: string
          colours?: string[]
          conditions?: string[]
          created_at?: string
          delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          fabrics?: string[]
          id?: string
          looks_for?: string[]
          max_price_pence?: number | null
          min_price_pence?: number | null
          name?: string
          query?: string
          sizes?: string[]
          sold_by?: string
          user_id?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          amount_pence: number
          buyer_id: string
          counter_pence: number | null
          created_at: string
          expires_at: string
          hold_until: string | null
          id: string
          listing_id: string
          seller_id: string
          status: Database["public"]["Enums"]["offer_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          buyer_id: string
          counter_pence?: number | null
          created_at?: string
          expires_at: string
          hold_until?: string | null
          id?: string
          listing_id: string
          seller_id: string
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
        }
        Update: {
          amount_pence?: number
          buyer_id?: string
          counter_pence?: number | null
          created_at?: string
          expires_at?: string
          hold_until?: string | null
          id?: string
          listing_id?: string
          seller_id?: string
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          listing_id: string
          order_id: string
          price_pence: number
          title: string
        }
        ComputedFields: never
        Insert: {
          listing_id: string
          order_id: string
          price_pence: number
          title: string
        }
        Update: {
          listing_id?: string
          order_id?: string
          price_pence?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          arrives_on: string
          buyer_id: string
          confirm_by: string | null
          created_at: string
          delivery_address: string
          delivery_name: string
          delivery_postcode: string
          delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          delivery_town: string
          fee_pence: number
          from_business: boolean
          id: string
          items_pence: number
          order_number: string
          pay_by: string | null
          placed_at: string | null
          postage_pence: number
          seller_id: string
          status: Database["public"]["Enums"]["order_status"]
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          total_pence: number | null
          unavailable_titles: string[]
        }
        ComputedFields: never
        Insert: {
          arrives_on: string
          buyer_id: string
          confirm_by?: string | null
          created_at?: string
          delivery_address: string
          delivery_name: string
          delivery_postcode: string
          delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          delivery_town: string
          fee_pence: number
          from_business?: boolean
          id?: string
          items_pence: number
          order_number?: string
          pay_by?: string | null
          placed_at?: string | null
          postage_pence: number
          seller_id: string
          status?: Database["public"]["Enums"]["order_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          total_pence?: never
          unavailable_titles?: string[]
        }
        Update: {
          arrives_on?: string
          buyer_id?: string
          confirm_by?: string | null
          created_at?: string
          delivery_address?: string
          delivery_name?: string
          delivery_postcode?: string
          delivery_speed?: Database["public"]["Enums"]["delivery_speed"]
          delivery_town?: string
          fee_pence?: number
          from_business?: boolean
          id?: string
          items_pence?: number
          order_number?: string
          pay_by?: string | null
          placed_at?: string | null
          postage_pence?: number
          seller_id?: string
          status?: Database["public"]["Enums"]["order_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          total_pence?: never
          unavailable_titles?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outfit_items: {
        Row: {
          listing_id: string | null
          outfit_id: string
          position: number
          wardrobe_piece_id: string | null
        }
        ComputedFields: never
        Insert: {
          listing_id?: string | null
          outfit_id: string
          position: number
          wardrobe_piece_id?: string | null
        }
        Update: {
          listing_id?: string | null
          outfit_id?: string
          position?: number
          wardrobe_piece_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outfit_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfit_items_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfit_items_wardrobe_piece_id_fkey"
            columns: ["wardrobe_piece_id"]
            isOneToOne: false
            referencedRelation: "wardrobe_pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      outfit_suggestion_runs: {
        Row: {
          created_at: string
          error: string | null
          id: number
          input_tokens: number
          model: string
          outcome: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model: string
          outcome: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model?: string
          outcome?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfit_suggestion_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outfit_suggestions: {
        Row: {
          created_at: string
          description: string
          id: string
          position: number
          title: string
          user_id: string
          wardrobe_piece_ids: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          position: number
          title: string
          user_id: string
          wardrobe_piece_ids: string[]
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          position?: number
          title?: string
          user_id?: string
          wardrobe_piece_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "outfit_suggestions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outfits: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          occasion_id: string | null
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          occasion_id?: string | null
          owner_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          occasion_id?: string | null
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfits_occasion_id_fkey"
            columns: ["occasion_id"]
            isOneToOne: false
            referencedRelation: "occasions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_accounts: {
        Row: {
          details_submitted: boolean
          payouts_enabled: boolean
          seller_id: string
          stripe_account_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          details_submitted?: boolean
          payouts_enabled?: boolean
          seller_id: string
          stripe_account_id: string
          updated_at?: string
        }
        Update: {
          details_submitted?: boolean
          payouts_enabled?: boolean
          seller_id?: string
          stripe_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_accounts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_pence: number
          created_at: string
          deducted_pence: number
          id: string
          order_id: string
          release_at: string | null
          seller_id: string
          sent_at: string | null
          status: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          created_at?: string
          deducted_pence?: number
          id?: string
          order_id: string
          release_at?: string | null
          seller_id: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
        }
        Update: {
          amount_pence?: number
          created_at?: string
          deducted_pence?: number
          id?: string
          order_id?: string
          release_at?: string | null
          seller_id?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payouts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_listings: {
        Row: {
          listing_id: string
          position: number
          post_id: string
          section: number | null
        }
        ComputedFields: never
        Insert: {
          listing_id: string
          position: number
          post_id: string
          section?: number | null
        }
        Update: {
          listing_id?: string
          position?: number
          post_id?: string
          section?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_listings_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          path: string
          position: number
          post_id: string
        }
        ComputedFields: never
        Insert: {
          path: string
          position: number
          post_id: string
        }
        Update: {
          path?: string
          position?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_videos: {
        Row: {
          asset_id: string | null
          author_id: string
          created_at: string
          duration_seconds: number | null
          kind: string
          playback_id: string | null
          post_id: string | null
          status: string
          upload_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          author_id: string
          created_at?: string
          duration_seconds?: number | null
          kind: string
          playback_id?: string | null
          post_id?: string | null
          status?: string
          upload_id: string
        }
        Update: {
          asset_id?: string | null
          author_id?: string
          created_at?: string
          duration_seconds?: number | null
          kind?: string
          playback_id?: string | null
          post_id?: string | null
          status?: string
          upload_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_videos_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_videos_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      postage_prices: {
        Row: {
          price_pence: number
          speed: Database["public"]["Enums"]["delivery_speed"]
        }
        ComputedFields: never
        Insert: {
          price_pence: number
          speed: Database["public"]["Enums"]["delivery_speed"]
        }
        Update: {
          price_pence?: number
          speed?: Database["public"]["Enums"]["delivery_speed"]
        }
        Relationships: []
      }
      posts: {
        Row: {
          author_id: string
          body: string | null
          caption: string
          check_note: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["post_kind"]
          published_at: string | null
          removed_at: string | null
          status: Database["public"]["Enums"]["post_status"]
          style_tags: string[]
          title: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string | null
          caption?: string
          check_note?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["post_kind"]
          published_at?: string | null
          removed_at?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          style_tags?: string[]
          title?: string | null
        }
        Update: {
          author_id?: string
          body?: string | null
          caption?: string
          check_note?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["post_kind"]
          published_at?: string | null
          removed_at?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          style_tags?: string[]
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          banned_at: string | null
          bio: string
          created_at: string
          deleted_at: string | null
          display_name: string
          id: string
          is_suspended: boolean
          is_verified_brand: boolean
          is_verified_seller: boolean
          rules_public: boolean
          seller_kind: Database["public"]["Enums"]["seller_kind"] | null
          style_tags: string[]
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          banned_at?: string | null
          bio?: string
          created_at?: string
          deleted_at?: string | null
          display_name: string
          id: string
          is_suspended?: boolean
          is_verified_brand?: boolean
          is_verified_seller?: boolean
          rules_public?: boolean
          seller_kind?: Database["public"]["Enums"]["seller_kind"] | null
          style_tags?: string[]
          username: string
        }
        Update: {
          avatar_path?: string | null
          banned_at?: string | null
          bio?: string
          created_at?: string
          deleted_at?: string | null
          display_name?: string
          id?: string
          is_suspended?: boolean
          is_verified_brand?: boolean
          is_verified_seller?: boolean
          rules_public?: boolean
          seller_kind?: Database["public"]["Enums"]["seller_kind"] | null
          style_tags?: string[]
          username?: string
        }
        Relationships: []
      }
      quick_skips: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quick_skips_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_skips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          comment_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          detail: string | null
          id: string
          listing_id: string | null
          message_id: string | null
          post_id: string | null
          profile_id: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string | null
          status: string
          report_owner: string | null
        }
        ComputedFields: "report_owner"
        Insert: {
          comment_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          detail?: string | null
          id?: string
          listing_id?: string | null
          message_id?: string | null
          post_id?: string | null
          profile_id?: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          status?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          detail?: string | null
          id?: string
          listing_id?: string | null
          message_id?: string | null
          post_id?: string | null
          profile_id?: string | null
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      return_shipments: {
        Row: {
          collection_starts_at: string
          courier_reference: string
          created_at: string
          delivered_at: string | null
          order_id: string
          tracking: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          collection_starts_at: string
          courier_reference: string
          created_at?: string
          delivered_at?: string | null
          order_id: string
          tracking?: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at?: string | null
        }
        Update: {
          collection_starts_at?: string
          courier_reference?: string
          created_at?: string
          delivered_at?: string | null
          order_id?: string
          tracking?: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      rule_suggestion_runs: {
        Row: {
          created_at: string
          error: string | null
          id: number
          input_tokens: number
          model: string
          outcome: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model: string
          outcome: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: never
          input_tokens?: number
          model?: string
          outcome?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rule_suggestion_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_listings: {
        Row: {
          created_at: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_posts: {
        Row: {
          colours: string[]
          created_at: string
          likes_colour: boolean
          likes_shape: boolean
          likes_texture: boolean
          post_id: string
          shapes: string[]
          textures: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          colours?: string[]
          created_at?: string
          likes_colour?: boolean
          likes_shape?: boolean
          likes_texture?: boolean
          post_id: string
          shapes?: string[]
          textures?: string[]
          user_id: string
        }
        Update: {
          colours?: string[]
          created_at?: string
          likes_colour?: boolean
          likes_shape?: boolean
          likes_texture?: boolean
          post_id?: string
          shapes?: string[]
          textures?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_charges: {
        Row: {
          amount_pence: number
          created_at: string
          id: string
          order_id: string
          reason: string
          remaining_pence: number
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          created_at?: string
          id?: string
          order_id: string
          reason: string
          remaining_pence: number
          seller_id: string
        }
        Update: {
          amount_pence?: number
          created_at?: string
          id?: string
          order_id?: string
          reason?: string
          remaining_pence?: number
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_charges_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_charges_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_misses: {
        Row: {
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["seller_miss_kind"]
          order_id: string
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["seller_miss_kind"]
          order_id: string
          seller_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["seller_miss_kind"]
          order_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_misses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_misses_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_settings: {
        Row: {
          collection_address: string | null
          collection_in_london: boolean
          collection_postcode: string | null
          collection_town: string | null
          default_delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          collection_address?: string | null
          collection_in_london?: boolean
          collection_postcode?: string | null
          collection_town?: string | null
          default_delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          seller_id: string
        }
        Update: {
          collection_address?: string | null
          collection_in_london?: boolean
          collection_postcode?: string | null
          collection_town?: string | null
          default_delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_settings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_tax_details: {
        Row: {
          address: string
          legal_first_name: string
          legal_last_name: string
          postcode: string
          seller_id: string
          submitted_at: string
          tax_id: string
          tax_id_kind: string
          town: string
        }
        ComputedFields: never
        Insert: {
          address: string
          legal_first_name: string
          legal_last_name: string
          postcode: string
          seller_id: string
          submitted_at?: string
          tax_id: string
          tax_id_kind: string
          town: string
        }
        Update: {
          address?: string
          legal_first_name?: string
          legal_last_name?: string
          postcode?: string
          seller_id?: string
          submitted_at?: string
          tax_id?: string
          tax_id_kind?: string
          town?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_tax_details_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_tax_prompts: {
        Row: {
          asked_at: string
          last_told_at: string
          payouts_held: boolean
          reminders: number
          seller_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          asked_at?: string
          last_told_at?: string
          payouts_held?: boolean
          reminders?: number
          seller_id: string
          year: number
        }
        Update: {
          asked_at?: string
          last_told_at?: string
          payouts_held?: boolean
          reminders?: number
          seller_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "seller_tax_prompts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          booking_claimed_at: string | null
          booking_error: string | null
          collection_starts_at: string | null
          courier: string
          courier_cost_pence: number | null
          courier_reference: string | null
          created_at: string
          delivered_at: string | null
          drop_off_by: string | null
          label_url: string | null
          method: Database["public"]["Enums"]["shipment_method"]
          order_id: string
          tracking: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at: string | null
          tracking_url: string | null
        }
        ComputedFields: never
        Insert: {
          booking_claimed_at?: string | null
          booking_error?: string | null
          collection_starts_at?: string | null
          courier?: string
          courier_cost_pence?: number | null
          courier_reference?: string | null
          created_at?: string
          delivered_at?: string | null
          drop_off_by?: string | null
          label_url?: string | null
          method: Database["public"]["Enums"]["shipment_method"]
          order_id: string
          tracking?: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at?: string | null
          tracking_url?: string | null
        }
        Update: {
          booking_claimed_at?: string | null
          booking_error?: string | null
          collection_starts_at?: string | null
          courier?: string
          courier_cost_pence?: number | null
          courier_reference?: string | null
          created_at?: string
          delivered_at?: string | null
          drop_off_by?: string | null
          label_url?: string | null
          method?: Database["public"]["Enums"]["shipment_method"]
          order_id?: string
          tracking?: Database["public"]["Enums"]["tracking_stage"]
          tracking_updated_at?: string | null
          tracking_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      style_rules: {
        Row: {
          body: string
          category: string
          created_at: string
          detail: string | null
          id: string
          source: string
          status: string
          swatch: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          category: string
          created_at?: string
          detail?: string | null
          id?: string
          source?: string
          status?: string
          swatch?: string | null
          user_id?: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          detail?: string | null
          id?: string
          source?: string
          status?: string
          swatch?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "style_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          added_by: string | null
          created_at: string
          role: Database["public"]["Enums"]["team_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          role: Database["public"]["Enums"]["team_role"]
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          role?: Database["public"]["Enums"]["team_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trader_reviews: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          listings_count: number
          month: string
          seller_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          listings_count: number
          month: string
          seller_id: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          listings_count?: number
          month?: string
          seller_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trader_reviews_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trader_reviews_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wardrobe_pieces: {
        Row: {
          ai_started_at: string | null
          ai_status: string
          archived_at: string | null
          back_photo_path: string
          brand_id: number | null
          category: string | null
          colours: string[]
          created_at: string
          fabric: string | null
          front_photo_path: string
          id: string
          is_favourite: boolean
          is_public: boolean
          owner_id: string
          pattern: string | null
          status: string
          transcript: string
        }
        ComputedFields: never
        Insert: {
          ai_started_at?: string | null
          ai_status?: string
          archived_at?: string | null
          back_photo_path: string
          brand_id?: number | null
          category?: string | null
          colours?: string[]
          created_at?: string
          fabric?: string | null
          front_photo_path: string
          id?: string
          is_favourite?: boolean
          is_public?: boolean
          owner_id: string
          pattern?: string | null
          status?: string
          transcript?: string
        }
        Update: {
          ai_started_at?: string | null
          ai_status?: string
          archived_at?: string | null
          back_photo_path?: string
          brand_id?: number | null
          category?: string | null
          colours?: string[]
          created_at?: string
          fabric?: string | null
          front_photo_path?: string
          id?: string
          is_favourite?: boolean
          is_public?: boolean
          owner_id?: string
          pattern?: string | null
          status?: string
          transcript?: string
        }
        Relationships: [
          {
            foreignKeyName: "wardrobe_pieces_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wardrobe_pieces_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_deletion_blockers: {
        Args: { p_user_id: string }
        Returns: string[]
      }
      add_daytime_minutes: {
        Args: { p_from: string; p_minutes: number }
        Returns: string
      }
      admin_brands: {
        Args: { p_search: string }
        Returns: {
          ban_reason: string
          id: number
          is_banned: boolean
          live_listings: number
          name: string
        }[]
      }
      answer_dispute: {
        Args: { p_action: string; p_order_id: string; p_user_id: string }
        Returns: string
      }
      answer_offer: {
        Args: {
          p_action: string
          p_counter_pence: number
          p_offer_id: string
          p_user_id: string
        }
        Returns: string
      }
      apply_ai_draft: {
        Args: {
          p_brand_id: number
          p_category: string
          p_colours: string[]
          p_condition: string
          p_description: string
          p_fabric: string
          p_listing_id: string
          p_price_pence: number
          p_size: string
          p_title: string
        }
        Returns: undefined
      }
      apply_wardrobe_draft: {
        Args: {
          p_brand_id: number
          p_category: string
          p_colours: string[]
          p_fabric: string
          p_pattern: string
          p_piece_id: string
        }
        Returns: undefined
      }
      audit_log: {
        Args: { p_before?: number }
        Returns: {
          action: string
          actor: string
          created_at: string
          details: Json
          id: number
          reason: string
          target_id: string
          target_kind: string
        }[]
      }
      block_user: { Args: { p_user_id: string }; Returns: undefined }
      blocked_between: { Args: { p_a: string; p_b: string }; Returns: boolean }
      brand_verification_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          company_number: string
          contact_email: string
          created_at: string
          display_name: string
          request_id: string
          username: string
        }[]
      }
      can_offer_same_day: { Args: { p_seller_id: string }; Returns: boolean }
      can_reply_to: {
        Args: { p_parent_id: string; p_post_id: string }
        Returns: boolean
      }
      cancel_order: { Args: { p_order_id: string }; Returns: boolean }
      capture_piece: {
        Args: {
          p_back_photo_path: string
          p_front_photo_path: string
          p_transcript: string
        }
        Returns: string
      }
      capture_wardrobe_piece: {
        Args: {
          p_back_photo_path: string
          p_front_photo_path: string
          p_transcript: string
        }
        Returns: string
      }
      check_tax_thresholds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      checkout_pieces: {
        Args: { p_buyer_id: string; p_listing_ids: string[] }
        Returns: {
          buyable: boolean
          delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          id: string
          price_pence: number
          seller_id: string
          title: string
        }[]
      }
      claim_ai_drafting: {
        Args: { p_listing_id: string; p_seller_id: string }
        Returns: boolean
      }
      claim_courier_booking: { Args: { p_order_id: string }; Returns: boolean }
      claim_wardrobe_drafting: {
        Args: { p_owner_id: string; p_piece_id: string }
        Returns: boolean
      }
      complete_order: {
        Args: {
          p_amount_pence: number
          p_order_id: string
          p_payment_intent_id: string
        }
        Returns: Database["public"]["Enums"]["order_status"]
      }
      complete_sign_up: {
        Args: {
          p_accepted_terms: boolean
          p_date_of_birth: string
          p_display_name: string
          p_username: string
        }
        Returns: string
      }
      confirm_deadline: {
        Args: {
          p_placed_at: string
          p_speed: Database["public"]["Enums"]["delivery_speed"]
        }
        Returns: string
      }
      confirm_draft: { Args: { p_listing_id: string }; Returns: undefined }
      contains_pattern: { Args: { p_words: string }; Returns: string }
      create_order: {
        Args: {
          p_arrives_on: string
          p_buyer_id: string
          p_delivery_address: string
          p_delivery_name: string
          p_delivery_postcode: string
          p_delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          p_delivery_town: string
          p_fee_pence: number
          p_listing_ids: string[]
          p_postage_pence: number
          p_seller_id: string
        }
        Returns: {
          arrives_on: string
          buyer_id: string
          confirm_by: string | null
          created_at: string
          delivery_address: string
          delivery_name: string
          delivery_postcode: string
          delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          delivery_town: string
          fee_pence: number
          from_business: boolean
          id: string
          items_pence: number
          order_number: string
          pay_by: string | null
          placed_at: string | null
          postage_pence: number
          seller_id: string
          status: Database["public"]["Enums"]["order_status"]
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          total_pence: number | null
          unavailable_titles: string[]
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_post: {
        Args: { p_author_id: string; p_post: Json }
        Returns: string
      }
      decide_brand_verification: {
        Args: { p_approve: boolean; p_reason: string; p_request_id: string }
        Returns: undefined
      }
      decide_report: {
        Args: { p_decision: string; p_reason: string; p_report_id: string }
        Returns: undefined
      }
      decide_trader_review: {
        Args: { p_action: string; p_reason: string; p_review_id: string }
        Returns: undefined
      }
      decline_request: {
        Args: { p_order_id: string; p_seller_id: string }
        Returns: undefined
      }
      delete_account_data: { Args: { p_user_id: string }; Returns: boolean }
      delete_campaign: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      delete_listing: { Args: { p_listing_id: string }; Returns: undefined }
      delivery_to_arrange: {
        Args: { p_order_id: string; p_seller_id: string }
        Returns: {
          arranged: boolean
          collection_postcode: string
          confirm_by: string
          delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          order_number: string
          status: Database["public"]["Enums"]["order_status"]
        }[]
      }
      dispute_decision_refund: {
        Args: { p_amount_pence: number; p_decision: string; p_order_id: string }
        Returns: {
          refund_pence: number
          stripe_payment_intent_id: string
        }[]
      }
      escalated_disputes: {
        Args: Record<PropertyKey, never>
        Returns: {
          buyer_username: string
          description: string
          escalated_at: string
          items_pence: number
          order_id: string
          order_number: string
          partial_refund_pence: number
          photo_paths: string[]
          postage_pence: number
          reason: Database["public"]["Enums"]["dispute_reason"]
          seller_photo_paths: string[]
          seller_reply: string
          seller_username: string
          titles: string[]
        }[]
      }
      expire_order: { Args: { p_order_id: string }; Returns: undefined }
      feed_candidates: {
        Args: { p_limit?: number }
        Returns: {
          author_id: string
          followed: boolean
          id: string
          kind: string
          likes_this_week: number
          published_at: string
          tags: string[]
        }[]
      }
      find_creators: {
        Args: { p_query?: string }
        Returns: {
          avatar_path: string
          display_name: string
          id: string
          style_tags: string[]
          username: string
        }[]
      }
      fitting_answers_valid: { Args: { p_answers: Json }; Returns: boolean }
      forget_unposted_media: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_bag: {
        Args: Record<PropertyKey, never>
        Returns: {
          added_at: string
          available: boolean
          delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          front_photo_path: string
          listing_id: string
          price_pence: number
          seller_avatar_path: string
          seller_display_name: string
          seller_id: string
          seller_is_brand: boolean
          seller_username: string
          size: string
          title: string
        }[]
      }
      held_post_photos: {
        Args: { p_moderator_id: string; p_report_id: string }
        Returns: {
          path: string
          post_id: string
        }[]
      }
      hmrc_report: {
        Args: { p_year: number }
        Returns: {
          address: string
          date_of_birth: string
          display_name: string
          legal_first_name: string
          legal_last_name: string
          postcode: string
          q1_pence: number
          q2_pence: number
          q3_pence: number
          q4_pence: number
          sales: number
          sales_pence: number
          seller_id: string
          stripe_account_id: string
          tax_id: string
          tax_id_kind: string
          town: string
          username: string
        }[]
      }
      hold_post: {
        Args: { p_note: string; p_post_id: string }
        Returns: undefined
      }
      i_am_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      in_demand_now: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          change_percent: number
          high_pence: number
          low_pence: number
          photo_path: string
        }[]
      }
      is_blocked_by: { Args: { p_owner_id: string }; Returns: boolean }
      is_business_seller: { Args: { p_seller_id: string }; Returns: boolean }
      is_citysprint_shipment: {
        Args: { p_courier_reference: string }
        Returns: boolean
      }
      is_public_wardrobe_photo: { Args: { p_name: string }; Returns: boolean }
      kept_sales: {
        Args: { p_from: string; p_to: string }
        Returns: {
          kept_pence: number
          order_id: string
          placed_at: string
          seller_id: string
        }[]
      }
      lapse_dispute_responses: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      lapse_requests: { Args: Record<PropertyKey, never>; Returns: number }
      lapse_unbooked_returns: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      listing_held: {
        Args: { p_buyer_id: string; p_except: string; p_listing_id: string }
        Returns: boolean
      }
      listing_matches_occasion: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["listings"]["Row"],
            Database["public"]["Tables"]["listings"]["ComputedFields"]
          >
          o: Omit<
            Database["public"]["Tables"]["occasions"]["Row"],
            Database["public"]["Tables"]["occasions"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      log_admin_action: {
        Args: {
          p_action: string
          p_details?: Json
          p_reason: string
          p_target_id: string
          p_target_kind: string
        }
        Returns: undefined
      }
      log_admin_action_by: {
        Args: {
          p_action: string
          p_actor_id: string
          p_details: Json
          p_reason: string
          p_target_id: string
          p_target_kind: string
        }
        Returns: undefined
      }
      make_offer: {
        Args: {
          p_amount_pence: number
          p_buyer_id: string
          p_listing_id: string
        }
        Returns: {
          offer_id: string
          outcome: string
        }[]
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_partial_refunded: {
        Args: { p_order_id: string; p_refund_id: string }
        Returns: boolean
      }
      mark_payout_sent: {
        Args: { p_payout_id: string; p_transfer_id: string }
        Returns: boolean
      }
      mark_return_refunded: {
        Args: { p_order_id: string; p_refund_id: string }
        Returns: boolean
      }
      matches_any_term: {
        Args: { haystack: string; terms: string[] }
        Returns: boolean
      }
      media_failed: {
        Args: { p_asset_id: string; p_message: string; p_upload_id: string }
        Returns: undefined
      }
      media_ready: {
        Args: {
          p_asset_id: string
          p_duration: number
          p_playback_id: string
          p_upload_id: string
        }
        Returns: string
      }
      moderation_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          detail: string
          kind: string
          owner_id: string
          owner_suspended: boolean
          owner_username: string
          reason: Database["public"]["Enums"]["report_reason"]
          report_id: string
          reporter_username: string
          reports_on_target: number
          summary: string
          target_id: string
        }[]
      }
      moderation_removed: {
        Args: Record<PropertyKey, never>
        Returns: {
          banned: boolean
          kind: string
          owner_username: string
          since: string
          summary: string
          target_id: string
        }[]
      }
      my_account_deletion_blockers: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_data_export: { Args: Record<PropertyKey, never>; Returns: Json }
      my_kind_taste: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          n: number
          signal: string
        }[]
      }
      my_listing_views: {
        Args: Record<PropertyKey, never>
        Returns: {
          listing_id: string
          views: number
        }[]
      }
      my_taste: {
        Args: Record<PropertyKey, never>
        Returns: {
          n: number
          signal: string
          tag: string
        }[]
      }
      my_tax_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          details_given: boolean
          payouts_held: boolean
          reached: boolean
          sales: number
          sales_pence: number
        }[]
      }
      my_team_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["team_role"]
      }
      my_trader_status_check: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_wardrobe_value: {
        Args: Record<PropertyKey, never>
        Returns: {
          counted: number
          estimate_pence: number
          left_out: number
        }[]
      }
      notify_media_post_live: {
        Args: { p_post_id: string }
        Returns: undefined
      }
      offer_price: {
        Args: { p_at: string; p_buyer_id: string; p_listing_id: string }
        Returns: number
      }
      open_dispute: {
        Args: {
          p_buyer_id: string
          p_description: string
          p_order_id: string
          p_photo_paths: string[]
          p_reason: Database["public"]["Enums"]["dispute_reason"]
        }
        Returns: string
      }
      orders_to_cancel: {
        Args: Record<PropertyKey, never>
        Returns: {
          order_id: string
          stripe_payment_intent_id: string
        }[]
      }
      own_dispute_photos: {
        Args: { p_order_id: string; p_paths: string[]; p_user_id: string }
        Returns: boolean
      }
      partial_refund_to_send: {
        Args: { p_buyer_id: string; p_order_id: string }
        Returns: {
          amount_pence: number
          stripe_payment_intent_id: string
        }[]
      }
      payouts_to_send: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pence: number
          order_id: string
          payout_id: string
          stripe_account_id: string
          stripe_payment_intent_id: string
        }[]
      }
      post_counts: {
        Args: { p_post_ids: string[] }
        Returns: {
          comments: number
          liked_by_me: boolean
          likes: number
          post_id: string
        }[]
      }
      postcode_in_london: { Args: { p_postcode: string }; Returns: boolean }
      price_still_stands: {
        Args: {
          p_buyer_id: string
          p_listing_id: string
          p_ordered_at: string
          p_price_pence: number
        }
        Returns: boolean
      }
      publish_post: { Args: { p_post_id: string }; Returns: boolean }
      record_account_ban: {
        Args: { p_admin_id: string; p_reason: string; p_user_id: string }
        Returns: undefined
      }
      record_booking_failure: {
        Args: { p_error: string; p_order_id: string }
        Returns: undefined
      }
      record_courier_event: {
        Args: {
          p_courier_reference: string
          p_event_id: string
          p_occurred_at: string
          p_stage: Database["public"]["Enums"]["tracking_stage"]
        }
        Returns: string
      }
      record_dispute_decision: {
        Args: {
          p_admin_id: string
          p_amount_pence: number
          p_decision: string
          p_order_id: string
          p_reason: string
          p_refund_id: string
        }
        Returns: boolean
      }
      record_listing_view: {
        Args: { p_listing_id: string }
        Returns: undefined
      }
      remove_team_member: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      report_content: {
        Args: {
          p_detail: string
          p_kind: string
          p_reason: Database["public"]["Enums"]["report_reason"]
          p_target_id: string
        }
        Returns: undefined
      }
      report_message: {
        Args: {
          p_detail: string
          p_message_id: string
          p_reason: Database["public"]["Enums"]["report_reason"]
        }
        Returns: undefined
      }
      report_owner: {
        Args: {
          p_report: Omit<
            Database["public"]["Tables"]["reports"]["Row"],
            Database["public"]["Tables"]["reports"]["ComputedFields"]
          >
        }
        Returns: string
      }
      request_brand_verification: {
        Args: {
          p_company_name: string
          p_company_number: string
          p_contact_email: string
        }
        Returns: undefined
      }
      request_change_of_mind_return: {
        Args: {
          p_buyer_id: string
          p_listing_ids: string[]
          p_order_id: string
        }
        Returns: string
      }
      request_to_pay: {
        Args: { p_buyer_id: string; p_order_id: string }
        Returns: {
          fee_pence: number
          items_pence: number
          order_id: string
          pay_by: string
          postage_pence: number
          prices: number[]
          stripe_checkout_session_id: string
          titles: string[]
        }[]
      }
      require_team_role: {
        Args: { p_role: Database["public"]["Enums"]["team_role"] }
        Returns: undefined
      }
      respond_to_dispute: {
        Args: {
          p_action: string
          p_amount_pence: number
          p_order_id: string
          p_photo_paths: string[]
          p_reply: string
          p_seller_id: string
        }
        Returns: string
      }
      restore_account: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      restore_listing: {
        Args: { p_listing_id: string; p_reason: string }
        Returns: undefined
      }
      return_to_book: {
        Args: { p_buyer_id: string; p_order_id: string }
        Returns: {
          booked: boolean
          buyer_postcode: string
          order_number: string
          seller_postcode: string
        }[]
      }
      returns_to_refund: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pence: number
          order_id: string
          reason: string
          stripe_payment_intent_id: string
        }[]
      }
      review_held_post: {
        Args: {
          p_approve: boolean
          p_moderator_id: string
          p_reason: string
          p_report_id: string
        }
        Returns: string
      }
      save_campaign: {
        Args: {
          p_ends_at: string
          p_id?: string
          p_image_path: string
          p_listing_ids: string[]
          p_post_ids: string[]
          p_reason: string
          p_starts_at: string
          p_title: string
        }
        Returns: string
      }
      save_courier_booking: {
        Args: {
          p_cost_pence: number
          p_courier: string
          p_courier_reference: string
          p_label_url: string
          p_order_id: string
          p_tracking_url: string
        }
        Returns: undefined
      }
      save_fitting: {
        Args: { p_answers: Json; p_finished: boolean }
        Returns: undefined
      }
      save_listing: {
        Args: {
          p_brand_id?: number
          p_category?: string
          p_colours?: string[]
          p_condition?: string
          p_delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          p_description?: string
          p_fabric?: string
          p_listing_id: string
          p_price_pence?: number
          p_size?: string
          p_title?: string
        }
        Returns: undefined
      }
      save_outfit: {
        Args: {
          p_listing_ids: string[]
          p_occasion_id?: string
          p_wardrobe_piece_ids: string[]
        }
        Returns: string
      }
      save_payout_account: {
        Args: { p_seller_id: string; p_stripe_account_id: string }
        Returns: string
      }
      save_return_shipment: {
        Args: {
          p_buyer_id: string
          p_courier_reference: string
          p_order_id: string
          p_starts_at: string
        }
        Returns: string
      }
      save_shipment: {
        Args: {
          p_arrives_on: string
          p_collection_starts_at: string
          p_courier_reference: string
          p_drop_off_by: string
          p_method: Database["public"]["Enums"]["shipment_method"]
          p_order_id: string
          p_seller_id: string
        }
        Returns: undefined
      }
      save_wardrobe_piece: {
        Args: {
          p_brand_id?: number
          p_category: string
          p_colours: string[]
          p_fabric: string
          p_pattern: string
          p_piece_id: string
        }
        Returns: undefined
      }
      search_posts: { Args: { p_query: string }; Returns: string[] }
      search_shop: {
        Args: {
          p_brand_ids?: number[]
          p_colours?: string[]
          p_conditions?: string[]
          p_delivery_speeds?: Database["public"]["Enums"]["delivery_speed"][]
          p_fabrics?: string[]
          p_limit?: number
          p_looks_for?: string[]
          p_max_price_pence?: number
          p_min_price_pence?: number
          p_offset?: number
          p_query?: string
          p_sizes?: string[]
          p_sold_by?: string
        }
        Returns: {
          ai_started_at: string | null
          ai_status: string | null
          back_photo_path: string | null
          brand_id: number | null
          brand_tag: string | null
          category: string | null
          colours: string[]
          condition: string | null
          created_at: string
          delivery_speeds: Database["public"]["Enums"]["delivery_speed"][]
          description: string
          fabric: string
          front_photo_path: string | null
          id: string
          no_change_of_mind_return: boolean
          price_pence: number | null
          published_at: string | null
          removed_at: string | null
          seller_id: string
          size: string | null
          status: Database["public"]["Enums"]["listing_status"]
          title: string
        }[]
        SetofOptions: {
          from: "*"
          to: "listings"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send_message: {
        Args: { p_body: string; p_conversation_id: string }
        Returns: string
      }
      send_request: {
        Args: { p_buyer_id: string; p_order_id: string }
        Returns: undefined
      }
      set_brand_ban: {
        Args: { p_banned: boolean; p_brand_id: number; p_reason: string }
        Returns: undefined
      }
      set_brand_tag: {
        Args: { p_listing_id: string; p_tag?: string }
        Returns: undefined
      }
      set_change_of_mind_exempt: {
        Args: { p_exempt: boolean; p_listing_id: string }
        Returns: undefined
      }
      set_collection_address: {
        Args: { p_address: string; p_postcode: string; p_town: string }
        Returns: boolean
      }
      set_feed_weights: {
        Args: {
          p_following: number
          p_half_life_hours: number
          p_popularity: number
          p_reason: string
          p_recency: number
          p_skip: number
          p_taste: number
        }
        Returns: undefined
      }
      set_listing_available: {
        Args: { p_available: boolean; p_listing_id: string }
        Returns: undefined
      }
      set_lowest_offer: {
        Args: { p_listing_id: string; p_lowest_offer_pence?: number }
        Returns: undefined
      }
      set_order_checkout_session: {
        Args: { p_order_id: string; p_session_id: string }
        Returns: undefined
      }
      set_outfit_public: {
        Args: { p_outfit_id: string; p_public: boolean }
        Returns: undefined
      }
      set_payout_account_status: {
        Args: {
          p_details_submitted: boolean
          p_payouts_enabled: boolean
          p_seller_id: string
        }
        Returns: undefined
      }
      set_seller_kind: {
        Args: { p_kind: Database["public"]["Enums"]["seller_kind"] }
        Returns: undefined
      }
      set_team_member: {
        Args: {
          p_reason: string
          p_role: Database["public"]["Enums"]["team_role"]
          p_username: string
        }
        Returns: undefined
      }
      settle_seller_charges: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      shipments_to_book: {
        Args: { p_order_id?: string }
        Returns: {
          buyer_email: string
          buyer_name: string
          collection_address: string
          collection_postcode: string
          collection_starts_at: string
          collection_town: string
          delivery_address: string
          delivery_postcode: string
          delivery_speed: Database["public"]["Enums"]["delivery_speed"]
          delivery_town: string
          order_id: string
          order_number: string
          seller_email: string
          seller_name: string
        }[]
      }
      shipments_to_track: {
        Args: Record<PropertyKey, never>
        Returns: {
          courier_reference: string
        }[]
      }
      skip_fitting: { Args: Record<PropertyKey, never>; Returns: undefined }
      start_conversation: {
        Args: { p_listing_id?: string; p_order_id?: string }
        Returns: string
      }
      style_tags_are_valid: { Args: { tags: string[] }; Returns: boolean }
      submit_tax_details: {
        Args: {
          p_address: string
          p_first_name: string
          p_kind: string
          p_last_name: string
          p_postcode: string
          p_tax_id: string
          p_town: string
        }
        Returns: undefined
      }
      tax_year_sales: {
        Args: { p_seller_id: string }
        Returns: {
          sales: number
          sales_pence: number
        }[]
      }
      team_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string
          role: Database["public"]["Enums"]["team_role"]
          user_id: string
          username: string
        }[]
      }
      team_role_of: {
        Args: { p_user_id: string }
        Returns: Database["public"]["Enums"]["team_role"]
      }
      trader_review_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string
          listings_count: number
          month: string
          review_id: string
          seller_id: string
          status: string
          username: string
        }[]
      }
      unblock_user: { Args: { p_user_id: string }; Returns: undefined }
      wardrobe_details_problem: {
        Args: {
          p_brand_id: number
          p_category: string
          p_colours: string[]
          p_pattern: string
        }
        Returns: string
      }
    }
    Enums: {
      change_of_mind_status: "requested" | "refunded"
      delivery_speed: "same_day" | "next_day" | "standard"
      dispute_reason:
        | "wrong_item"
        | "wrong_size"
        | "undisclosed_damage"
        | "not_authentic"
        | "didnt_arrive"
        | "other"
      dispute_status:
        | "awaiting_seller"
        | "partial_offered"
        | "seller_replied"
        | "return_due"
        | "partially_refunded"
        | "withdrawn"
        | "escalated"
        | "refunded"
        | "return_not_booked"
        | "rejected"
      listing_status: "draft" | "live" | "unavailable" | "sold" | "deleted"
      notification_kind:
        | "sale"
        | "request"
        | "request_accepted"
        | "request_declined"
        | "request_lapsed"
        | "order_cancelled"
        | "collected"
        | "out_for_delivery"
        | "delivered"
        | "delivery_failed"
        | "payout_sent"
        | "offer"
        | "offer_countered"
        | "offer_accepted"
        | "offer_declined"
        | "dispute_opened"
        | "dispute_answered"
        | "dispute_return_due"
        | "dispute_refunded"
        | "dispute_escalated"
        | "dispute_withdrawn"
        | "return_booked"
        | "return_refunded"
        | "change_of_mind_return"
        | "change_of_mind_refunded"
        | "return_not_booked"
        | "tax_details_needed"
        | "tax_payouts_held"
        | "price_drop"
        | "report_decided"
        | "listing_removed"
        | "listing_restored"
        | "account_warning"
        | "account_suspended"
        | "account_restored"
        | "dispute_decided"
        | "brand_banned"
        | "brand_verification_approved"
        | "brand_verification_rejected"
        | "trader_status_check"
        | "seller_kind_changed"
        | "new_follower"
        | "followed_post"
        | "post_liked"
        | "post_commented"
        | "comment_replied"
        | "post_published"
        | "post_removed"
        | "occasion_match"
      offer_status: "pending" | "countered" | "accepted" | "declined"
      order_status:
        | "awaiting_payment"
        | "placed"
        | "payment_failed"
        | "expired"
        | "requested"
        | "accepted"
        | "declined"
        | "lapsed"
        | "cancelled"
      payout_status: "pending" | "sent" | "cancelled"
      post_kind:
        | "images"
        | "article"
        | "guide"
        | "short_video"
        | "long_video"
        | "audio"
      post_status: "checking" | "processing" | "published" | "held"
      report_reason:
        | "spam_or_scam"
        | "abusive"
        | "paying_outside_rale"
        | "something_else"
        | "counterfeit"
        | "prohibited_item"
        | "failed_automated_check"
      seller_kind: "individual" | "business"
      seller_miss_kind: "unanswered_request" | "missed_confirm"
      shipment_method: "collection" | "drop_off"
      team_role: "moderator" | "admin"
      tracking_stage:
        | "booked"
        | "collected"
        | "out_for_delivery"
        | "delivered"
        | "failed"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      change_of_mind_status: ["requested", "refunded"],
      delivery_speed: ["same_day", "next_day", "standard"],
      dispute_reason: [
        "wrong_item",
        "wrong_size",
        "undisclosed_damage",
        "not_authentic",
        "didnt_arrive",
        "other",
      ],
      dispute_status: [
        "awaiting_seller",
        "partial_offered",
        "seller_replied",
        "return_due",
        "partially_refunded",
        "withdrawn",
        "escalated",
        "refunded",
        "return_not_booked",
        "rejected",
      ],
      listing_status: ["draft", "live", "unavailable", "sold", "deleted"],
      notification_kind: [
        "sale",
        "request",
        "request_accepted",
        "request_declined",
        "request_lapsed",
        "order_cancelled",
        "collected",
        "out_for_delivery",
        "delivered",
        "delivery_failed",
        "payout_sent",
        "offer",
        "offer_countered",
        "offer_accepted",
        "offer_declined",
        "dispute_opened",
        "dispute_answered",
        "dispute_return_due",
        "dispute_refunded",
        "dispute_escalated",
        "dispute_withdrawn",
        "return_booked",
        "return_refunded",
        "change_of_mind_return",
        "change_of_mind_refunded",
        "return_not_booked",
        "tax_details_needed",
        "tax_payouts_held",
        "price_drop",
        "report_decided",
        "listing_removed",
        "listing_restored",
        "account_warning",
        "account_suspended",
        "account_restored",
        "dispute_decided",
        "brand_banned",
        "brand_verification_approved",
        "brand_verification_rejected",
        "trader_status_check",
        "seller_kind_changed",
        "new_follower",
        "followed_post",
        "post_liked",
        "post_commented",
        "comment_replied",
        "post_published",
        "post_removed",
        "occasion_match",
      ],
      offer_status: ["pending", "countered", "accepted", "declined"],
      order_status: [
        "awaiting_payment",
        "placed",
        "payment_failed",
        "expired",
        "requested",
        "accepted",
        "declined",
        "lapsed",
        "cancelled",
      ],
      payout_status: ["pending", "sent", "cancelled"],
      post_kind: [
        "images",
        "article",
        "guide",
        "short_video",
        "long_video",
        "audio",
      ],
      post_status: ["checking", "processing", "published", "held"],
      report_reason: [
        "spam_or_scam",
        "abusive",
        "paying_outside_rale",
        "something_else",
        "counterfeit",
        "prohibited_item",
        "failed_automated_check",
      ],
      seller_kind: ["individual", "business"],
      seller_miss_kind: ["unanswered_request", "missed_confirm"],
      shipment_method: ["collection", "drop_off"],
      team_role: ["moderator", "admin"],
      tracking_stage: [
        "booked",
        "collected",
        "out_for_delivery",
        "delivered",
        "failed",
      ],
    },
  },
} as const
