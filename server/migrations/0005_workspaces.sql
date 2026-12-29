ALTER TABLE `tenants` RENAME TO `workspaces`;--> statement-breakpoint
ALTER TABLE `tenants_users` RENAME TO `workspaces_users`;--> statement-breakpoint
ALTER TABLE `workspaces_users` RENAME COLUMN `tenant_id` TO `workspace_id`;--> statement-breakpoint
ALTER TABLE `subscriptions` RENAME COLUMN `tenant_id` TO `workspace_id`;--> statement-breakpoint
ALTER TABLE `teams` RENAME COLUMN `tenant_id` TO `workspace_id`;--> statement-breakpoint
ALTER TABLE `campaign_sends` RENAME COLUMN `tenant_id` TO `workspace_id`;--> statement-breakpoint
DROP INDEX `tenants_users_user_idx`;--> statement-breakpoint
CREATE INDEX `workspaces_users_user_idx` ON `workspaces_users` (`user_id`);--> statement-breakpoint
DROP INDEX `tenants_users_primary_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `workspaces_users_primary_key` ON `workspaces_users` (`user_id`) WHERE "workspaces_users"."is_primary" = 1;--> statement-breakpoint
DROP INDEX `tenants_users_tenant_id_user_id_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `workspaces_users_workspace_id_user_id_key` ON `workspaces_users` (`workspace_id`,`user_id`);--> statement-breakpoint
DROP INDEX `subscriptions_tenant_idx`;--> statement-breakpoint
CREATE INDEX `subscriptions_workspace_idx` ON `subscriptions` (`workspace_id`);--> statement-breakpoint
DROP INDEX `teams_tenant_idx`;--> statement-breakpoint
CREATE INDEX `teams_workspace_idx` ON `teams` (`workspace_id`);--> statement-breakpoint
DROP INDEX `campaign_sends_tenant_idx`;--> statement-breakpoint
CREATE INDEX `campaign_sends_workspace_idx` ON `campaign_sends` (`workspace_id`);
