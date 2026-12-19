import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import { getLoginNotice } from "@/lib/auth/notices";

export const instant = false;

export const metadata: Metadata = { title: "Sign in" };

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  return <LoginForm notice={getLoginNotice(params)} />;
}
