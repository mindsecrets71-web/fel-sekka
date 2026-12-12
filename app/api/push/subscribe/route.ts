import {
  DELETE as removeSubscription,
  POST as saveSubscription,
} from "@/app/api/notifications/subscription/route";

export async function POST(request: Request) {
  return saveSubscription(request);
}

export async function DELETE(request: Request) {
  return removeSubscription(request);
}
