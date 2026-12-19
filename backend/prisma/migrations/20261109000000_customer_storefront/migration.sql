ALTER TABLE `customers`
    ADD COLUMN `user_id` INTEGER NULL,
    ADD UNIQUE INDEX `customers_user_id_key`(`user_id`);

ALTER TABLE `orders`
    ADD COLUMN `payment_requested_at` DATETIME(3) NULL,
    ADD COLUMN `payment_instructions` TEXT NULL,
    ADD COLUMN `shipping_address` TEXT NULL,
    ADD COLUMN `shipped_at` DATETIME(3) NULL,
    ADD COLUMN `delivered_at` DATETIME(3) NULL;

ALTER TABLE `payments`
    ADD COLUMN `order_id` INTEGER NULL,
    ADD INDEX `payments_order_id_idx`(`order_id`);

ALTER TABLE `customers`
    ADD CONSTRAINT `customers_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `payments`
    ADD CONSTRAINT `payments_order_id_fkey`
    FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
