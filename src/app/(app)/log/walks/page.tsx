// /log/walks — timed walks for one day. Unlike the physio section this never
// prefills from a previous day: a walk's duration and pain onset are the
// measurement, so carrying yesterday's over would fabricate data.
import { getCurrentUser } from "@/auth/get-current-user";
import { dailyLogRepository } from "@/repositories";
import { resolveDateParam } from "@/lib/dates";
import { LogSectionHeader } from "@/components/ui/log/log-section-header";
import { WalksSectionForm } from "@/components/ui/log/walks-section-form";
import { formatDurationMinutes } from "@/lib/duration";
import type { WalkDraft } from "@/components/ui/log/log-fields";

export const dynamic = "force-dynamic";

export default async function LogWalksPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date: dateParam } = await searchParams;
  const date = await resolveDateParam(dateParam);

  const user = await getCurrentUser();
  const existing = await dailyLogRepository.findByDate(user.id, date);

  const walks: WalkDraft[] =
    existing?.walks.map((walk) => ({
      startTime: walk.startTime ?? "",
      durationText: formatDurationMinutes(walk.durationMinutes),
      steps: walk.steps,
      stepsBefore: walk.stepsBefore,
      physioTiming: walk.physioTiming ?? "",
      hoursSincePhysio: walk.hoursSincePhysio,
      painAfter: walk.painAfter,
      painDurationMinutes: walk.painDurationMinutes,
      showPainAfter:
        walk.painAfter != null || walk.painDurationMinutes != null,
      notes: walk.notes ?? "",
      painPoints: walk.painPoints.map((point) => ({
        minuteText: formatDurationMinutes(point.minuteMark),
        pain: point.pain,
      })),
    })) ?? [];

  return (
    <main className="page" style={{ maxWidth: "36rem" }}>
      <LogSectionHeader title="Timed walks" date={date} />
      <WalksSectionForm key={date} init={{ date, walks }} />
    </main>
  );
}
