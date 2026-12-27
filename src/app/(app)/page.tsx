import { listDue } from "@/data/maps";
import { forcedStatus } from "@/features/map/forced-status";
import { Home } from "@/features/map/home";
import { TopBar } from "@/features/shell/top-bar";
import { requireUser } from "@/lib/auth";
import { overdueText } from "@/lib/review";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const now = new Date();
  const due = (await listDue(user, now)).map(({ reviewAt, ...item }) => ({
    ...item,
    when: overdueText(reviewAt, now),
  }));
  const { estado } = await searchParams;

  return (
    <>
      <TopBar />
      <Home forced={forcedStatus(estado)} due={due} />
    </>
  );
}
