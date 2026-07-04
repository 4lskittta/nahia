import { BottomNav } from "@/components/BottomNav";

export default function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <BottomNav role="parent" />
    </>
  );
}
