import { AuthFlow } from "@/components/auth-flow";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Daftar" };

export default function RegisterPage() {
  return <AuthFlow mode="register" />;
}
