import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getCurrentAdmin } from "@/lib/auth";

export const metadata = { title: "Create Workspace" };

export default async function RegisterPage() {
  const admin = await getCurrentAdmin();
  if (admin) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-between px-4 sm:px-6">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="card w-full max-w-lg p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-extrabold tracking-tight">Create Your Workspace</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Sets up your admin account, first business, default queue, and Counter 1 in one step.
            </p>
          </div>
          <RegisterForm />
        </div>
      </main>
    </div>
  );
}
