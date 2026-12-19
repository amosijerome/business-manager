CREATE TABLE `business_assistant_report_schedules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `business_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `cadence` ENUM('weekly', 'monthly') NOT NULL DEFAULT 'weekly',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `next_send_at` DATETIME(3) NOT NULL,
    `locked_until` DATETIME(3) NULL,
    `last_sent_at` DATETIME(3) NULL,
    `last_error` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `business_assistant_report_schedules_business_id_user_id_key` (`business_id`, `user_id`),
    INDEX `business_assistant_report_schedules_is_active_next_send_at_idx` (`is_active`, `next_send_at`),
    INDEX `business_assistant_report_schedules_user_id_idx` (`user_id`),
    CONSTRAINT `business_assistant_report_schedules_business_id_fkey`
        FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `business_assistant_report_schedules_user_id_fkey`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
