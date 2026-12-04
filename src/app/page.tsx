import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">
        Kodikos Submission Platform
      </h1>
      <p className="max-w-md text-muted-foreground">
        Foundation milestone: Next.js, PostgreSQL, Prisma, Tailwind and shadcn/ui
        are configured.
      </p>
      <Button>Foundation ready</Button>
    </main>
  );
}
