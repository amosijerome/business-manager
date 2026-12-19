ALTER TABLE `businesses`
    ADD COLUMN `trial_transaction_used` BOOLEAN NOT NULL DEFAULT false;

UPDATE `businesses` AS b
SET `trial_transaction_used` = true
WHERE EXISTS (SELECT 1 FROM `sales` AS s WHERE s.`business_id` = b.`id`)
   OR EXISTS (SELECT 1 FROM `orders` AS o WHERE o.`business_id` = b.`id`);
