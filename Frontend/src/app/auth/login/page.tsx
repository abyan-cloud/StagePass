import { AuthFlow } from "@/components/auth-flow";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return <AuthFlow mode="login" />;
}
