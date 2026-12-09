/** Holds a route's place until its screen is built. */
export function PendingPage({ title }: { title: string }) {
  return (
    <div className="p-6 lg:p-10">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    </div>
  );
}
