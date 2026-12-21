import type { Metadata } from "next";
import { WelcomeView } from "./welcome_view";

export const metadata: Metadata = {
  title: "Welcome",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function WelcomePage() {
  return <WelcomeView />;
}
