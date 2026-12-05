"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";

export type ScoreItem = {
  criterion: "business" | "validation" | "marketing" | "technical";
  points: number;
  comment: string | null;
  updatedAt: string;
};

const LABELS: Record<ScoreItem["criterion"], string> = {
  business: "Business (0–50)",
  validation: "Problem validation (0–5, from evidence PDF)",
  marketing: "Marketing (0–20)",
  technical: "Technical (0–25)",
};

const MAX: Record<ScoreItem["criterion"], number> = { business: 50, validation: 5, marketing: 20, technical: 25 };

export function MentorScoreForm({ teamId, criteria, initialScores }: { teamId: string; criteria: ScoreItem["criterion"][]; initialScores: ScoreItem[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [saving, setSaving] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, { points: string; comment: string }>>(() => {
    const out: Record<string, { points: string; comment: string }> = {};
    for (const c of criteria) {
      const found = initialScores.find((s) => s.criterion === c);
      out[c] = { points: found ? String(found.points) : "", comment: found?.comment ?? "" };
    }
    return out;
  });

  async function save(criterion: ScoreItem["criterion"]) {
    const v = values[criterion];
    const points = Number(v.points);
    if (!Number.isInteger(points) || points < 0 || points > MAX[criterion]) {
      notify({ title: "Invalid score", description: `Enter an integer between 0 and ${MAX[criterion]}.`, variant: "error" });
      return;
    }
    setSaving(criterion);
    try {
      const res = await fetch("/api/scores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ teamId, criterion, points, comment: v.comment }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        notify({ title: "Could not save score", description: data.error || "Try again.", variant: "error" });
        return;
      }
      notify({ title: "Score saved", description: `${LABELS[criterion]} updated.`, variant: "success" });
      router.refresh();
    } catch {
      notify({ title: "Could not save score", description: "Network error. Try again.", variant: "error" });
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Evaluation</CardTitle>
        <CardDescription>Enter only your assigned criteria. Scores are saved server-side and audited. Uploading evidence does not award points.</CardDescription>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        <div className="divide-y divide-border border-t border-border">
          {criteria.map((criterion) => {
            const existing = initialScores.find((s) => s.criterion === criterion);
            const v = values[criterion] ?? { points: "", comment: "" };
            return (
              <div key={criterion} className="space-y-3 px-5 py-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">{LABELS[criterion]}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Max <span className="font-mono tabular">{MAX[criterion]}</span> points.{existing ? ` Last saved: ${new Date(existing.updatedAt).toLocaleString()}` : " Not scored yet."}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground tabular">
                    {v.points || "0"} / {MAX[criterion]}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                  <div className="space-y-1.5">
                    <Label htmlFor={`score-${criterion}`}>Points</Label>
                    <Input id={`score-${criterion}`} type="number" min={0} max={MAX[criterion]} step={1} value={v.points} onChange={(e) => setValues((prev) => ({ ...prev, [criterion]: { ...prev[criterion]!, points: e.target.value } }))} className="font-mono tabular" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`comment-${criterion}`}>Feedback (optional)</Label>
                    <Input id={`comment-${criterion}`} value={v.comment} onChange={(e) => setValues((prev) => ({ ...prev, [criterion]: { ...prev[criterion]!, comment: e.target.value } }))} placeholder="Short note (optional)" />
                  </div>
                </div>
                <Button size="sm" onClick={() => void save(criterion)} disabled={saving === criterion}>{saving === criterion ? "Saving…" : "Save score"}</Button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
