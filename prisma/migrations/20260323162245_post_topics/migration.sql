-- CreateTable
CREATE TABLE `post_topics` (
    `post_id` CHAR(36) NOT NULL,
    `topic_id` CHAR(36) NOT NULL,

    INDEX `post_topics_topic_id_idx`(`topic_id`),
    PRIMARY KEY (`post_id`, `topic_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `post_topics` ADD CONSTRAINT `post_topics_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_topics` ADD CONSTRAINT `post_topics_topic_id_fkey` FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
