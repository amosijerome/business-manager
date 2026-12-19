ALTER TABLE `orders`
    ADD COLUMN `stock_reserved` BOOLEAN NOT NULL DEFAULT false;
