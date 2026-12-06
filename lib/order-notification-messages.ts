export type OrderNotificationMessage = { title: string; body: string };

export function getOrderNotificationMessage(
  statusCode: string,
): OrderNotificationMessage | null {
  switch (statusCode) {
    case "received":
      return { title: "تم استلام طلبك", body: "تم تسجيل طلب التوصيل بنجاح." };
    case "waiting_courier":
      return { title: "بدأت معالجة طلبك", body: "طلبك في انتظار مندوب الشحن." };
    case "in_transit":
      return { title: "طلبك خرج للتوصيل", body: "طلبك في الطريق إليك." };
    case "delivered":
      return { title: "تم توصيل طلبك", body: "اكتملت عملية التوصيل." };
    default:
      return null;
  }
}
