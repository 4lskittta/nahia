import { BottomNav } from "@/components/BottomNav";

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <BottomNav role="teacher" />
    </>
  );
}
