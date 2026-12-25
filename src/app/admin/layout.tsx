import { BottomNav } from "@/components/BottomNav";
import { AdminSidebar } from "./AdminSidebar";

/** Phone: bottom tabs. Desktop: sidebar. */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <AdminSidebar />
      <div className="lg:pl-60 print:pl-0">{children}</div>
      <div className="lg:hidden">
        <BottomNav role="admin" />
      </div>
    </>
  );
}
