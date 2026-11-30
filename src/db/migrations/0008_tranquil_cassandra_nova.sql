CREATE TABLE "walk_pain_points" (
	"id" text PRIMARY KEY NOT NULL,
	"walk_id" text NOT NULL,
	"minute_mark" real NOT NULL,
	"pain" real NOT NULL
);
--> statement-breakpoint
CREATE TABLE "walks" (
	"id" text PRIMARY KEY NOT NULL,
	"daily_log_id" text NOT NULL,
	"start_time" text,
	"duration_minutes" real NOT NULL,
	"steps" integer,
	"steps_before" integer,
	"physio_timing" text,
	"hours_since_physio" real,
	"notes" text
);
--> statement-breakpoint
ALTER TABLE "walk_pain_points" ADD CONSTRAINT "walk_pain_points_walk_id_walks_id_fk" FOREIGN KEY ("walk_id") REFERENCES "public"."walks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "walks" ADD CONSTRAINT "walks_daily_log_id_daily_logs_id_fk" FOREIGN KEY ("daily_log_id") REFERENCES "public"."daily_logs"("id") ON DELETE cascade ON UPDATE no action;