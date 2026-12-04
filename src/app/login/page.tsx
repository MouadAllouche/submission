import { Suspense } from "react";
import { getServerSession } from "@/lib/auth/server-session";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/participant/login-form";
import { LoadingState } from "@/components/ui/feedback";

async function LoginGate() {
  const session = await getServerSession();
  if (session?.subjectType === "team") {
    redirect("/team");
  }
  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-4 py-10">
          <LoadingState label="Loading…" />
        </main>
      }
    >
      <LoginGate />
    </Suspense>
  );
}
