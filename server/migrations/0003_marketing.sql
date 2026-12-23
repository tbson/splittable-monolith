CREATE TABLE `campaign_sends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`campaign` text NOT NULL,
	`subscription_id` integer NOT NULL,
	`sent_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "campaign_sends_campaign_check" CHECK("campaign_sends"."campaign" in ('winback'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campaign_sends_subscription_id_campaign_key` ON `campaign_sends` (`subscription_id`,`campaign`);--> statement-breakpoint
ALTER TABLE `subscriptions` ADD `cancellation_announced_at` integer;--> statement-breakpoint
CREATE INDEX `subscriptions_unannounced_idx` ON `subscriptions` (`cancelled_at`) WHERE "subscriptions"."status" = 'cancelled' and "subscriptions"."cancellation_announced_at" is null;