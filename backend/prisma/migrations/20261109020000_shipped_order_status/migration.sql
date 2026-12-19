ALTER TABLE `orders`
    MODIFY `order_status` ENUM('draft', 'pending', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled', 'returned') NOT NULL DEFAULT 'draft';
