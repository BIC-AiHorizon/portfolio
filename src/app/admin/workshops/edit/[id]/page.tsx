import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { WorkshopEditForm, type WorkshopEditFormData } from "@/components/admin/WorkshopEditForm";

const formatDate = (value: Date | string | null) =>
  value ? new Date(value).toISOString().split("T")[0] : "";

export default async function EditWorkshopPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") redirect("/");

  const { id } = await params;
  const workshop = await prisma.workshop.findUnique({ where: { id } });
  if (!workshop) notFound();

  const initialData: WorkshopEditFormData = {
    title: workshop.title,
    description: workshop.description,
    speakers: workshop.speakers ?? "",
    eventType: workshop.eventType as WorkshopEditFormData["eventType"],
    startDate:
      formatDate(workshop.startDate) || formatDate(workshop.schedule),
    endDate: formatDate(workshop.endDate),
    startTime: workshop.startTime ?? "",
    endTime: workshop.endTime ?? "",
    dailySchedules:
      (workshop.dailySchedules as WorkshopEditFormData["dailySchedules"]) ?? [],
    status: workshop.status,
    externalLinks:
      (workshop.externalLinks as WorkshopEditFormData["externalLinks"]) ?? [],
    audienceType:
      workshop.audienceType as WorkshopEditFormData["audienceType"],
    registrationType:
      workshop.registrationType as WorkshopEditFormData["registrationType"],
    formFields:
      (workshop.formFields as WorkshopEditFormData["formFields"]) ?? [],
  };

  return <WorkshopEditForm id={id} initialData={initialData} />;
}
