import MerchantOrderTracking from "../../merchant-order-tracking";

export default async function MerchantOrderTrackingPage({
  params,
}: {
  params: Promise<{ token: string; orderNumber: string }>;
}) {
  const { token, orderNumber } = await params;
  return <MerchantOrderTracking token={token} orderNumber={orderNumber} />;
}
