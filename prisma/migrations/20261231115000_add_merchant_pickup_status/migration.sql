INSERT INTO "OrderStatus" ("code", "nameAr", "isFinal", "sortOrder")
VALUES ('picked_up', 'تم استلام الطلب من المحل', false, 16)
ON CONFLICT ("code") DO NOTHING;
