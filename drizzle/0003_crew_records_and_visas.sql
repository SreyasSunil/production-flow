CREATE TYPE "public"."crew_type" AS ENUM('staff', 'freelancer', 'mission_visa', 'other');--> statement-breakpoint
CREATE TYPE "public"."visa_entries" AS ENUM('single', 'multiple');--> statement-breakpoint
CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"code" varchar(16) NOT NULL,
	"country" varchar(80),
	"timezone" varchar(64) DEFAULT 'Asia/Dubai' NOT NULL,
	"color" varchar(24) DEFAULT '#0ea5e9' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crew_levels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"rank" integer DEFAULT 100 NOT NULL,
	"color" varchar(24) DEFAULT '#64748b' NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_visas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"visa_type_id" uuid NOT NULL,
	"issued_on" date,
	"expires_on" date,
	"re_entry_expires_on" date,
	"link" varchar(1000),
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employee_visas_dates_ck" CHECK ("employee_visas"."issued_on" is null or "employee_visas"."expires_on" is null or "employee_visas"."issued_on" <= "employee_visas"."expires_on")
);
--> statement-breakpoint
CREATE TABLE "user_branches" (
	"user_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	CONSTRAINT "user_branches_user_id_branch_id_pk" PRIMARY KEY("user_id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "user_departments" (
	"user_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	CONSTRAINT "user_departments_user_id_department_id_pk" PRIMARY KEY("user_id","department_id")
);
--> statement-breakpoint
CREATE TABLE "visa_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"country" varchar(80),
	"validity_days" integer,
	"max_stay_days" integer,
	"entries" "visa_entries" DEFAULT 'multiple' NOT NULL,
	"alert_days" integer DEFAULT 30 NOT NULL,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "designations_name_uq";--> statement-breakpoint
ALTER TABLE "designations" ADD COLUMN "department_id" uuid;--> statement-breakpoint
ALTER TABLE "designations" ADD COLUMN "level_id" uuid;--> statement-breakpoint
ALTER TABLE "employee_documents" ADD COLUMN "link" varchar(1000);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "crew_type" "crew_type" DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "all_departments" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "all_branches" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "employee_visas" ADD CONSTRAINT "employee_visas_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_visas" ADD CONSTRAINT "employee_visas_visa_type_id_visa_types_id_fk" FOREIGN KEY ("visa_type_id") REFERENCES "public"."visa_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_visas" ADD CONSTRAINT "employee_visas_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branches_name_uq" ON "branches" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "branches_code_uq" ON "branches" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "crew_levels_name_uq" ON "crew_levels" USING btree ("name");--> statement-breakpoint
CREATE INDEX "crew_levels_rank_idx" ON "crew_levels" USING btree ("rank");--> statement-breakpoint
CREATE INDEX "employee_visas_employee_idx" ON "employee_visas" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "employee_visas_type_idx" ON "employee_visas" USING btree ("visa_type_id");--> statement-breakpoint
CREATE INDEX "employee_visas_expiry_idx" ON "employee_visas" USING btree ("expires_on");--> statement-breakpoint
CREATE UNIQUE INDEX "visa_types_name_uq" ON "visa_types" USING btree ("name");--> statement-breakpoint
ALTER TABLE "designations" ADD CONSTRAINT "designations_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designations" ADD CONSTRAINT "designations_level_id_crew_levels_id_fk" FOREIGN KEY ("level_id") REFERENCES "public"."crew_levels"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "designations_department_name_uq" ON "designations" USING btree ("department_id","name");--> statement-breakpoint
CREATE INDEX "designations_level_idx" ON "designations" USING btree ("level_id");--> statement-breakpoint
CREATE INDEX "employees_branch_idx" ON "employees" USING btree ("branch_id");--> statement-breakpoint
-- Hand-written: existing crew need a branch. Only created when there is crew to place, so a brand-new
-- workspace starts with no branches and the admin adds their own.
INSERT INTO "branches" ("name", "code") SELECT 'Main branch', 'MAIN' WHERE EXISTS (SELECT 1 FROM "employees");--> statement-breakpoint
UPDATE "employees" SET "branch_id" = (SELECT "id" FROM "branches" WHERE "code" = 'MAIN') WHERE "branch_id" IS NULL;--> statement-breakpoint
-- Hand-written: starting hierarchy levels. Admins rename, reorder or remove them in Crew setup.
INSERT INTO "crew_levels" ("name", "rank", "color", "description") VALUES
	('Director', 10, '#7c3aed', 'Technical or department director.'),
	('Head', 20, '#2563eb', 'Head of department or section.'),
	('Supervisor', 30, '#0891b2', 'Supervisors, leads and department admins.'),
	('Coordinator', 40, '#059669', 'Coordinators and planners.'),
	('Crew', 50, '#64748b', 'Technicians, engineers and operators.')
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Hand-written: the (department_id, name) index treats NULLs as distinct, so shared titles need their own.
CREATE UNIQUE INDEX "designations_shared_name_uq" ON "designations" USING btree ("name") WHERE "department_id" IS NULL;
