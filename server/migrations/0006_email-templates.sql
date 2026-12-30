ALTER TABLE `campaigns` RENAME TO `email_templates`;--> statement-breakpoint
ALTER TABLE `campaign_sends` RENAME TO `marketing_emails`;--> statement-breakpoint
ALTER TABLE `marketing_emails` RENAME COLUMN `campaign_id` TO `template_id`;--> statement-breakpoint
ALTER TABLE `subscriptions` RENAME COLUMN `cancellation_announced_at` TO `cancel_announced_at`;--> statement-breakpoint
DROP INDEX `campaigns_key_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `email_templates_key_unique` ON `email_templates` (`key`);--> statement-breakpoint
DROP INDEX `campaign_sends_workspace_idx`;--> statement-breakpoint
CREATE INDEX `marketing_emails_workspace_idx` ON `marketing_emails` (`workspace_id`);--> statement-breakpoint
DROP INDEX `campaign_sends_campaign_idx`;--> statement-breakpoint
CREATE INDEX `marketing_emails_template_idx` ON `marketing_emails` (`template_id`);--> statement-breakpoint
DROP INDEX `campaign_sends_subscription_id_campaign_id_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `marketing_emails_subscription_id_template_id_key` ON `marketing_emails` (`subscription_id`,`template_id`);
