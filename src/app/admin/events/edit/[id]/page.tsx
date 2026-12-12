import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { EventEditForm, type EventEditFormData } from "@/components/admin/EventEditForm";

const formatDate = (value: Date | string | null) =>
  value ? new Date(value).toISOString().split("T")[0] : "";

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") redirect("/");

  const { id } = await params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) notFound();

  const initialData: EventEditFormData = {
    title: event.title,
    description: event.description,
    status: event.status,
    eventType: event.eventType as EventEditFormData["eventType"],
    startDate: formatDate(event.startDate),
    endDate: formatDate(event.endDate),
    startTime: event.startTime ?? "",
    endTime: event.endTime ?? "",
    dailySchedules:
      (event.dailySchedules as EventEditFormData["dailySchedules"]) ?? [],
    externalLinks:
      (event.externalLinks as EventEditFormData["externalLinks"]) ?? [],
    audienceType: event.audienceType as EventEditFormData["audienceType"],
    registrationType:
      event.registrationType as EventEditFormData["registrationType"],
    formFields: (event.formFields as EventEditFormData["formFields"]) ?? [],
  };

  return <EventEditForm id={id} initialData={initialData} />;
}
