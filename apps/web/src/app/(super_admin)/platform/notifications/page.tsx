import type { Metadata } from "next";
import NotificationsPage from "../../../(tenant)/app/notifications/page";

export const metadata: Metadata = {
  title: "Notifications",
  robots: { index: false, follow: false },
};

export default function PlatformNotificationsPage() {
  return <NotificationsPage />;
}
