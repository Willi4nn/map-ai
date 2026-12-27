CREATE TYPE "content_kind" AS ENUM('lesson', 'examples', 'quiz');--> statement-breakpoint
CREATE TYPE "message_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "node_status" AS ENUM('new', 'learning', 'mastered');--> statement-breakpoint
CREATE TABLE "maps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"title" text NOT NULL,
	"topic" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "maps_id_user_key" UNIQUE("id","user_id"),
	CONSTRAINT "maps_topic_len" CHECK (char_length("topic") between 2 and 500)
);
--> statement-breakpoint
ALTER TABLE "maps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "node_contents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"node_id" uuid NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"kind" "content_kind" NOT NULL,
	"body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_contents_node_kind_key" UNIQUE("node_id","kind")
);
--> statement-breakpoint
ALTER TABLE "node_contents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "node_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"node_id" uuid NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"role" "message_role" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "node_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"map_id" uuid NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"parent_id" uuid,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"depth" smallint DEFAULT 0 NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"status" "node_status" DEFAULT 'new'::"node_status" NOT NULL,
	"review_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nodes_id_map_key" UNIQUE("id","map_id"),
	CONSTRAINT "nodes_id_user_key" UNIQUE("id","user_id"),
	CONSTRAINT "nodes_depth" CHECK ("depth" between 0 and 12)
);
--> statement-breakpoint
ALTER TABLE "nodes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "usage_windows" (
	"user_id" uuid,
	"bucket" text,
	"window_start" timestamp with time zone,
	"used" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_windows_pkey" PRIMARY KEY("user_id","bucket","window_start")
);
--> statement-breakpoint
ALTER TABLE "usage_windows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "maps_user_updated_idx" ON "maps" ("user_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "node_messages_node_idx" ON "node_messages" ("node_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_one_root_idx" ON "nodes" ("map_id") WHERE "parent_id" is null;--> statement-breakpoint
CREATE INDEX "nodes_map_idx" ON "nodes" ("map_id","parent_id","position");--> statement-breakpoint
CREATE INDEX "nodes_review_idx" ON "nodes" ("user_id","review_at");--> statement-breakpoint
ALTER TABLE "maps" ADD CONSTRAINT "maps_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "node_contents" ADD CONSTRAINT "node_contents_node_fk" FOREIGN KEY ("node_id","user_id") REFERENCES "nodes"("id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "node_messages" ADD CONSTRAINT "node_messages_node_fk" FOREIGN KEY ("node_id","user_id") REFERENCES "nodes"("id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_map_fk" FOREIGN KEY ("map_id","user_id") REFERENCES "maps"("id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_fk" FOREIGN KEY ("parent_id","map_id") REFERENCES "nodes"("id","map_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usage_windows" ADD CONSTRAINT "usage_windows_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "maps_owner" ON "maps" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth.uid()) = "maps"."user_id") WITH CHECK ((select auth.uid()) = "maps"."user_id");--> statement-breakpoint
CREATE POLICY "maps_mfa" ON "maps" AS RESTRICTIVE FOR ALL TO "authenticated" USING ((select private.mfa_satisfied()));--> statement-breakpoint
CREATE POLICY "node_contents_owner" ON "node_contents" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth.uid()) = "node_contents"."user_id") WITH CHECK ((select auth.uid()) = "node_contents"."user_id");--> statement-breakpoint
CREATE POLICY "node_contents_mfa" ON "node_contents" AS RESTRICTIVE FOR ALL TO "authenticated" USING ((select private.mfa_satisfied()));--> statement-breakpoint
CREATE POLICY "node_messages_owner" ON "node_messages" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth.uid()) = "node_messages"."user_id") WITH CHECK ((select auth.uid()) = "node_messages"."user_id");--> statement-breakpoint
CREATE POLICY "node_messages_mfa" ON "node_messages" AS RESTRICTIVE FOR ALL TO "authenticated" USING ((select private.mfa_satisfied()));--> statement-breakpoint
CREATE POLICY "nodes_owner" ON "nodes" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth.uid()) = "nodes"."user_id") WITH CHECK ((select auth.uid()) = "nodes"."user_id");--> statement-breakpoint
CREATE POLICY "nodes_mfa" ON "nodes" AS RESTRICTIVE FOR ALL TO "authenticated" USING ((select private.mfa_satisfied()));--> statement-breakpoint
CREATE POLICY "usage_windows_read_own" ON "usage_windows" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "usage_windows"."user_id");