import MerchantPortal from "./merchant-portal";

export default async function MerchantPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <MerchantPortal token={token} />;
}
