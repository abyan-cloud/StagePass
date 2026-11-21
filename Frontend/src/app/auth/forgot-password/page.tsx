import { AuthFlow } from "@/components/auth-flow";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Lupa Kata Sandi" };

export default function ForgotPasswordPage() {
  return <AuthFlow mode="forgot-password" />;
}
