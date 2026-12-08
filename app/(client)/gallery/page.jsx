import { redirect } from "next/navigation";
import connectToDB from "@/lib/db";
import Settings from "@/models/Settings";

export const dynamic = "force-dynamic";

export default async function GalleryRootPage() {
  let activeYear = "2026";
  try {
    await connectToDB();
    const settings = await Settings.findOne({})
      .select("festival.festivalInfo.year activeYear")
      .lean();
    activeYear =
      settings?.festival?.festivalInfo?.year ||
      settings?.activeYear?.split(" ")[0] ||
      "2026";
  } catch (error) {
    console.warn("GalleryRootPage: Falling back to default year:", error?.message || error);
  }
  redirect(`/gallery/${encodeURIComponent(activeYear)}`);
}
