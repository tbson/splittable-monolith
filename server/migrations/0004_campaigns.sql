CREATE TABLE `campaigns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campaigns_key_unique` ON `campaigns` (`key`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_campaign_sends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`campaign_id` integer NOT NULL,
	`tenant_id` integer NOT NULL,
	`subscription_id` integer NOT NULL,
	`sent_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_campaign_sends`("id", "campaign_id", "tenant_id", "subscription_id", "sent_at", "created_at") SELECT "id", "campaign_id", "tenant_id", "subscription_id", "sent_at", "created_at" FROM `campaign_sends`;--> statement-breakpoint
DROP TABLE `campaign_sends`;--> statement-breakpoint
ALTER TABLE `__new_campaign_sends` RENAME TO `campaign_sends`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `campaign_sends_tenant_idx` ON `campaign_sends` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `campaign_sends_campaign_idx` ON `campaign_sends` (`campaign_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `campaign_sends_subscription_id_campaign_id_key` ON `campaign_sends` (`subscription_id`,`campaign_id`);