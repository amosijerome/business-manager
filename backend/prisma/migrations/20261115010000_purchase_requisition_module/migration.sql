CREATE TABLE `purchase_requisitions` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `business_id` INT NOT NULL,
    `branch_id` INT NOT NULL,
    `requisition_number` VARCHAR(50) NOT NULL,
    `requested_by` INT NOT NULL,
    `required_date` DATE NULL,
    `status` ENUM('pending', 'approved', 'rejected', 'converted') NOT NULL DEFAULT 'pending',
    `approved_by` INT NULL,
    `approved_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `purchase_requisitions_requisition_number_key` (`requisition_number`),
    UNIQUE KEY `purchase_requisitions_business_id_id_key` (`business_id`, `id`),
    KEY `purchase_requisitions_business_id_idx` (`business_id`),
    KEY `purchase_requisitions_branch_id_idx` (`branch_id`),
    KEY `purchase_requisitions_requested_by_idx` (`requested_by`),
    CONSTRAINT `purchase_requisitions_business_id_fkey` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `purchase_requisitions_branch_id_fkey` FOREIGN KEY (`business_id`, `branch_id`) REFERENCES `branches` (`business_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `purchase_requisitions_requested_by_fkey` FOREIGN KEY (`business_id`, `requested_by`) REFERENCES `users` (`business_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `purchase_requisitions_approved_by_fkey` FOREIGN KEY (`business_id`, `approved_by`) REFERENCES `users` (`business_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_requisition_items` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `business_id` INT NOT NULL,
    `purchase_requisition_id` INT NOT NULL,
    `product_id` INT NOT NULL,
    `quantity` INT NOT NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `purchase_requisition_items_request_idx` (`business_id`, `purchase_requisition_id`),
    KEY `purchase_requisition_items_product_id_idx` (`product_id`),
    CONSTRAINT `purchase_requisition_items_business_id_fkey` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `purchase_requisition_items_requisition_fkey` FOREIGN KEY (`business_id`, `purchase_requisition_id`) REFERENCES `purchase_requisitions` (`business_id`, `id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `purchase_requisition_items_product_fkey` FOREIGN KEY (`business_id`, `product_id`) REFERENCES `products` (`business_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `permissions` (`module`, `action`, `description`)
VALUES ('purchase', 'approve', 'Permission to approve purchase requisitions and orders')
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`);
