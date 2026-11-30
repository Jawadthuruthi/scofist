import ClientMain from "@/components/ClientMain";
import MobileBottomNav from "@/components/MobileBottomNav";
import { Suspense } from "react";

export default async function Layout({ children }) {
  return (
    <>
      <ClientMain>{children}</ClientMain>
      <Suspense fallback={null}>
        <MobileBottomNav />
      </Suspense>
    </>
  );
}