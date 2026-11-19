import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminConsole } from "@/components/training/admin/AdminConsole";
import { getTrainingOwnerFromCookies } from "@/features/training/serverAuth";

export const metadata: Metadata = {
  title: "Admin · Spark",
  robots: { index: false, follow: false }
};

export const dynamic = "force-dynamic";

/** The owner's admin console (user request 2026-11-19). Anyone else gets the normal 404 page. */
export default async function AdminPage() {
  if (!(await getTrainingOwnerFromCookies())) notFound();
  return <AdminConsole />;
}
