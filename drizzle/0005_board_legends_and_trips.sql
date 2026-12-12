CREATE TYPE "public"."legend_category" AS ENUM('work', 'warehouse', 'off', 'leave', 'sick', 'travel', 'other');--> statement-breakpoint
CREATE TABLE "crew_day_status" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"day" date NOT NULL,
	"legend_id" uuid NOT NULL,
	"note" varchar(200),
	"updated_by_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crew_legends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(16) NOT NULL,
	"name" varchar(80) NOT NULL,
	"color" varchar(24) DEFAULT '#64748b' NOT NULL,
	"category" "legend_category" DEFAULT 'other' NOT NULL,
	"system_key" varchar(32),
	"sort_order" integer DEFAULT 100 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crew_trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"country" varchar(80) NOT NULL,
	"depart_on" date,
	"entry_date" date NOT NULL,
	"exit_date" date NOT NULL,
	"employee_visa_id" uuid,
	"assignment_id" uuid,
	"auto_managed" boolean DEFAULT false NOT NULL,
	"override_reason" text,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crew_trips_dates_ck" CHECK ("crew_trips"."entry_date" <= "crew_trips"."exit_date"),
	CONSTRAINT "crew_trips_depart_ck" CHECK ("crew_trips"."depart_on" is null or "crew_trips"."depart_on" <= "crew_trips"."entry_date")
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "board_code" varchar(16);--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "country" varchar(80);--> statement-breakpoint
ALTER TABLE "visa_types" ADD COLUMN "allowed_days" integer;--> statement-breakpoint
ALTER TABLE "visa_types" ADD COLUMN "stay_warn_days" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "crew_day_status" ADD CONSTRAINT "crew_day_status_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_day_status" ADD CONSTRAINT "crew_day_status_legend_id_crew_legends_id_fk" FOREIGN KEY ("legend_id") REFERENCES "public"."crew_legends"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_day_status" ADD CONSTRAINT "crew_day_status_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_trips" ADD CONSTRAINT "crew_trips_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_trips" ADD CONSTRAINT "crew_trips_employee_visa_id_employee_visas_id_fk" FOREIGN KEY ("employee_visa_id") REFERENCES "public"."employee_visas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_trips" ADD CONSTRAINT "crew_trips_assignment_id_project_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."project_assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_trips" ADD CONSTRAINT "crew_trips_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "crew_day_status_employee_day_uq" ON "crew_day_status" USING btree ("employee_id","day");--> statement-breakpoint
CREATE INDEX "crew_day_status_day_idx" ON "crew_day_status" USING btree ("day");--> statement-breakpoint
CREATE UNIQUE INDEX "crew_legends_code_uq" ON "crew_legends" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "crew_legends_system_key_uq" ON "crew_legends" USING btree ("system_key");--> statement-breakpoint
CREATE INDEX "crew_trips_employee_dates_idx" ON "crew_trips" USING btree ("employee_id","entry_date","exit_date");--> statement-breakpoint
CREATE INDEX "crew_trips_visa_idx" ON "crew_trips" USING btree ("employee_visa_id");--> statement-breakpoint
CREATE INDEX "crew_trips_assignment_idx" ON "crew_trips" USING btree ("assignment_id");;--> statement-breakpoint
-- Hand-written: the starting set of board codes. Codes with a system key are filled in by CrewFlow.
INSERT INTO "crew_legends" ("code", "name", "color", "category", "system_key", "sort_order") VALUES
	('WH', 'Warehouse', '#0ea5e9', 'warehouse', NULL, 10),
	('OFF', 'Day off', '#94a3b8', 'off', NULL, 20),
	('REST', 'Rest day', '#a3a3a3', 'off', NULL, 30),
	('SICK', 'Sick', '#dc2626', 'sick', NULL, 40),
	('LEAVE', 'Leave', '#f59e0b', 'leave', 'leave', 50),
	('VACATION', 'Vacation', '#d97706', 'leave', NULL, 60),
	('TRAINING', 'Training', '#8b5cf6', 'other', 'training', 70),
	('N/A', 'Unavailable', '#475569', 'other', 'unavailable', 80),
	('TRAVEL', 'Travelling', '#14b8a6', 'travel', 'travel', 90),
	('ARRIVING', 'Arriving', '#0d9488', 'travel', 'arriving', 100),
	('RETURN', 'Returning', '#0f766e', 'travel', 'return', 110)
ON CONFLICT DO NOTHING;