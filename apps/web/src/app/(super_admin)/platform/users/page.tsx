import type { Metadata } from "next";
import { PlatformUsersClient } from "./users_client";

export const metadata: Metadata = {
  title: "Users",
  robots: { index: false, follow: false },
};

export default function PlatformUsersPage() {
  return <PlatformUsersClient />;
}
