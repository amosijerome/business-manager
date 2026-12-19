CREATE TABLE `business_cameras` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `business_id` INTEGER NOT NULL,
    `branch_id` INTEGER NULL,
    `created_by` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `ip_address` VARCHAR(45) NOT NULL,
    `onvif_port` SMALLINT UNSIGNED NOT NULL DEFAULT 80,
    `rtsp_port` SMALLINT UNSIGNED NOT NULL DEFAULT 554,
    `stream_path` VARCHAR(255) NOT NULL DEFAULT '/Streaming/Channels/101',
    `credential_ciphertext` TEXT NULL,
    `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    `connection_status` ENUM('unknown', 'online', 'offline') NOT NULL DEFAULT 'unknown',
    `last_checked_at` DATETIME(3) NULL,
    `recording_enabled` BOOLEAN NOT NULL DEFAULT false,
    `recording_status` ENUM('stopped', 'starting', 'recording', 'paused', 'error') NOT NULL DEFAULT 'stopped',
    `last_recording_error` VARCHAR(500) NULL,
    `recording_manifest_offset` BIGINT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `business_cameras_unique_stream_key` (`business_id`, `ip_address`, `rtsp_port`, `stream_path`),
    INDEX `business_cameras_business_id_status_idx` (`business_id`, `status`),
    INDEX `business_cameras_branch_id_idx` (`branch_id`),
    CONSTRAINT `business_cameras_business_id_fkey`
        FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `business_cameras_branch_id_fkey`
        FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `business_cameras_created_by_fkey`
        FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `business_camera_recordings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `camera_id` INTEGER NOT NULL,
    `relative_path` VARCHAR(512) NOT NULL,
    `started_at` DATETIME(3) NOT NULL,
    `ended_at` DATETIME(3) NOT NULL,
    `size_bytes` BIGINT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE INDEX `business_camera_recordings_camera_id_relative_path_key` (`camera_id`, `relative_path`),
    INDEX `business_camera_recordings_camera_id_started_at_idx` (`camera_id`, `started_at`),
    CONSTRAINT `business_camera_recordings_camera_id_fkey`
        FOREIGN KEY (`camera_id`) REFERENCES `business_cameras` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `permissions` (`module`, `action`, `description`)
VALUES
    ('cameras', 'view', 'View authorized business cameras, health, and recordings'),
    ('cameras', 'manage', 'Register cameras and manage authorized recording settings');

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`module` = 'cameras' AND p.`action` IN ('view', 'manage')
WHERE r.`name` IN ('super_admin', 'business_owner', 'business_manager');
