import { BottomNav } from "@/components/BottomNav";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <BottomNav role="admin" />
    </>
  );
}
