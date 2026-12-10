-- BUG-003: Không bỏ sót email của người dùng kiêm vai trò nhân sự/quản trị (multi-role) kèm LEARNER,
-- đồng thời chỉ tạo outbox cho tài khoản còn hoạt động/chờ kích hoạt và đã xác minh email.
CREATE OR REPLACE FUNCTION create_notification_outbox_batch()
RETURNS TRIGGER AS $$
DECLARE
    learner_email_enabled BOOLEAN := COALESCE(
        (SELECT ("value"->>'learnerEmailNotificationsEnabled')::boolean FROM "system_settings" WHERE "key" = 'platform'),
        false
    );
BEGIN
    INSERT INTO "outbox_deliveries" (
        "id", "event_type", "aggregate_type", "aggregate_id", "payload", "recipient_id", "channel",
        "dedup_key", "status", "attempts", "available_at", "created_at", "updated_at"
    )
    SELECT
        'delivery:email:' || n."id",
        'NOTIFICATION_CREATED',
        n."entity_type",
        n."entity_id",
        jsonb_build_object(
            'notificationId', n."id",
            'recipientId', n."recipient_id",
            'notificationType', n."type",
            'title', n."title",
            'entityType', n."entity_type",
            'entityId', n."entity_id"
        ),
        n."recipient_id",
        'EMAIL',
        'notification:' || n."id" || ':' || n."recipient_id" || ':EMAIL',
        'PENDING',
        0,
        n."created_at",
        n."created_at",
        n."created_at"
    FROM inserted_notifications n
    JOIN "users" u ON u."id" = n."recipient_id"
    WHERE u."email" IS NOT NULL
      AND u."status" IN ('ACTIVE', 'PENDING')
      AND u."email_verified_at" IS NOT NULL
      AND (
        learner_email_enabled
        OR NOT EXISTS (
            SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
            WHERE ur."user_id" = u."id" AND r."code" = 'LEARNER'
        )
        OR EXISTS (
            SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
            WHERE ur."user_id" = u."id" AND r."code" IN ('INSTRUCTOR', 'CENTER_MANAGER', 'SYSTEM_ADMIN')
        )
      )
    ON CONFLICT ("dedup_key") DO NOTHING;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
