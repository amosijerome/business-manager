CREATE TABLE `platform_admins` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(100) NOT NULL,
    `full_name` VARCHAR(100) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `status` ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
    `last_login` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `platform_admins_email_key` (`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `platform_permissions_key_key` (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_admin_permissions` (
    `platform_admin_id` INTEGER NOT NULL,
    `permission_id` INTEGER NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`platform_admin_id`, `permission_id`),
    INDEX `platform_admin_permissions_permission_id_idx` (`permission_id`),
    CONSTRAINT `platform_admin_permissions_platform_admin_id_fkey`
        FOREIGN KEY (`platform_admin_id`) REFERENCES `platform_admins` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `platform_admin_permissions_permission_id_fkey`
        FOREIGN KEY (`permission_id`) REFERENCES `platform_permissions` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_modules` (
    `key` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_business_modules` (
    `business_id` INTEGER NOT NULL,
    `module_key` VARCHAR(50) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`business_id`, `module_key`),
    INDEX `platform_business_modules_module_key_idx` (`module_key`),
    CONSTRAINT `platform_business_modules_business_id_fkey`
        FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `platform_business_modules_module_key_fkey`
        FOREIGN KEY (`module_key`) REFERENCES `platform_modules` (`key`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_subscription_plans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `price` DECIMAL(12, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
    `billing_interval` VARCHAR(20) NOT NULL DEFAULT 'monthly',
    `modules` JSON NOT NULL,
    `limits` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE INDEX `platform_subscription_plans_code_key` (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_subscriptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `business_id` INTEGER NOT NULL,
    `plan_id` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `starts_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ends_at` DATETIME(3) NULL,
    `next_billing_at` DATETIME(3) NULL,
    `provider` VARCHAR(50) NULL,
    `external_subscription_id` VARCHAR(150) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `platform_subscriptions_business_id_status_idx` (`business_id`, `status`),
    INDEX `platform_subscriptions_plan_id_idx` (`plan_id`),
    CONSTRAINT `platform_subscriptions_business_id_fkey`
        FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `platform_subscriptions_plan_id_fkey`
        FOREIGN KEY (`plan_id`) REFERENCES `platform_subscription_plans` (`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_settings` (
    `key` VARCHAR(100) NOT NULL,
    `value` JSON NOT NULL,
    `description` VARCHAR(255) NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_integrations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `provider` VARCHAR(100) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'inactive',
    `settings` JSON NULL,
    `last_checked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE INDEX `platform_integrations_key_key` (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_security_incidents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `severity` VARCHAR(20) NOT NULL DEFAULT 'medium',
    `category` VARCHAR(50) NOT NULL,
    `summary` VARCHAR(200) NOT NULL,
    `details` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `ip_address` VARCHAR(45) NULL,
    `resolved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `platform_security_incidents_status_severity_idx` (`status`, `severity`),
    INDEX `platform_security_incidents_created_at_idx` (`created_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `platform_audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `platform_admin_id` INTEGER NULL,
    `action` VARCHAR(100) NOT NULL,
    `resource_type` VARCHAR(50) NOT NULL,
    `resource_id` VARCHAR(100) NULL,
    `details` JSON NULL,
    `ip_address` VARCHAR(45) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `platform_audit_logs_platform_admin_id_idx` (`platform_admin_id`),
    INDEX `platform_audit_logs_resource_type_resource_id_idx` (`resource_type`, `resource_id`),
    INDEX `platform_audit_logs_created_at_idx` (`created_at`),
    CONSTRAINT `platform_audit_logs_platform_admin_id_fkey`
        FOREIGN KEY (`platform_admin_id`) REFERENCES `platform_admins` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
