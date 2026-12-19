ALTER TABLE `purchase_orders`
    ADD COLUMN `approval_status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    ADD COLUMN `approved_by` INT NULL,
    ADD COLUMN `approved_at` DATETIME(3) NULL;

ALTER TABLE `purchase_orders`
    ADD CONSTRAINT `purchase_orders_approved_by_fkey`
    FOREIGN KEY (`business_id`, `approved_by`) REFERENCES `users` (`business_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO `permissions` (`module`, `action`, `description`)
VALUES ('purchase', 'approve', 'Permission to approve purchase orders')
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`);
