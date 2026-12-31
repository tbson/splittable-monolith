DROP INDEX `sign_in_failures_email_unique`;--> statement-breakpoint
ALTER TABLE `sign_in_failures` ADD `ip` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_failures_email_ip_key` ON `sign_in_failures` (`email`,`ip`);