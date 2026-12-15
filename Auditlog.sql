CREATE TABLE IF NOT EXISTS "op"."tbl_audit" (
	"id" text NOT NULL,
	"name" text,
	"type" text DEFAULT 'info',
	"userid" text,
	"username" text,
	"schema" text,
	"message" text,
	"ua" text,
	"ip" text,
	"url" text,
	"dtcreated" timestamp DEFAULT now(),
	PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "tbl_audit_dtcreated_idx"
	ON "op"."tbl_audit" USING BTREE ("dtcreated" DESC);

CREATE INDEX IF NOT EXISTS "tbl_audit_userid_idx"
	ON "op"."tbl_audit" USING BTREE ("userid", "dtcreated" DESC);

CREATE INDEX IF NOT EXISTS "tbl_audit_schema_idx"
	ON "op"."tbl_audit" USING BTREE ("schema", "dtcreated" DESC);