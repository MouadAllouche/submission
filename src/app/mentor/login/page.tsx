import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server-session";
import { StaffLoginForm } from "@/components/mentor/staff-login-form";
import { LoadingState } from "@/components/ui/feedback";

function staffDestination(role: string | null | undefined): string {
  switch (role) {
    case "admin": return "/admin/teams";
    case "business": return "/mentor/business";
    case "marketing": return "/mentor/marketing";
    case "technical": return "/mentor/technical";
    default: return "/mentor/login";
  }
}

async function LoginGate() {
  const session = await getServerSession();
  if (session?.subjectType === "staff") {
    redirect(staffDestination(session.role));
  }
  if (session?.subjectType === "team") {
    redirect("/team");
  }
  return <StaffLoginForm />;
}

export default function MentorLoginPage() {
  return (
    <Suspense fallback={<main className="mx-auto flex min-h-screen w-full max-w-md items-center px-4 py-10"><LoadingState label="Loading…" /></main>}>
      <LoginGate />
    </Suspense>
  );
}
