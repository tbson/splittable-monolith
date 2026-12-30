PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_marketing_emails` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`template_id` integer NOT NULL,
	`workspace_id` integer NOT NULL,
	`subscription_id` integer NOT NULL,
	`sent_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `email_templates`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_marketing_emails`("id", "template_id", "workspace_id", "subscription_id", "sent_at", "created_at") SELECT "id", "template_id", "workspace_id", "subscription_id", "sent_at", "created_at" FROM `marketing_emails`;--> statement-breakpoint
DROP TABLE `marketing_emails`;--> statement-breakpoint
ALTER TABLE `__new_marketing_emails` RENAME TO `marketing_emails`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `marketing_emails_workspace_idx` ON `marketing_emails` (`workspace_id`);--> statement-breakpoint
CREATE INDEX `marketing_emails_template_idx` ON `marketing_emails` (`template_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `marketing_emails_subscription_id_template_id_key` ON `marketing_emails` (`subscription_id`,`template_id`);