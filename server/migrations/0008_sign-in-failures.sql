CREATE TABLE `sign_in_failures` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`failed_count` integer NOT NULL,
	`last_failed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_failures_email_unique` ON `sign_in_failures` (`email`);--> statement-breakpoint
CREATE INDEX `sign_in_failures_last_failed_idx` ON `sign_in_failures` (`last_failed_at`);--> statement-breakpoint
ALTER TABLE `password_credentials` DROP COLUMN `failed_count`;--> statement-breakpoint
ALTER TABLE `password_credentials` DROP COLUMN `last_failed_at`;