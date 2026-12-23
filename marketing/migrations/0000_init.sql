CREATE TABLE `campaign_sends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`campaign_id` integer NOT NULL,
	`tenant_id` integer NOT NULL,
	`subscription_id` integer NOT NULL,
	`sent_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `campaign_sends_tenant_idx` ON `campaign_sends` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `campaign_sends_campaign_idx` ON `campaign_sends` (`campaign_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `campaign_sends_subscription_id_campaign_id_key` ON `campaign_sends` (`subscription_id`,`campaign_id`);--> statement-breakpoint
CREATE TABLE `campaigns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campaigns_key_unique` ON `campaigns` (`key`);