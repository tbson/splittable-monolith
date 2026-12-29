ALTER TABLE `campaign_sends` RENAME COLUMN `tenant_id` TO `workspace_id`;--> statement-breakpoint
DROP INDEX `campaign_sends_tenant_idx`;--> statement-breakpoint
CREATE INDEX `campaign_sends_workspace_idx` ON `campaign_sends` (`workspace_id`);
