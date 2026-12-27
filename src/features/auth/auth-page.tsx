/** Moldura das telas de entrada. */
export function AuthPage({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-balance font-semibold text-2xl">{title}</h1>
          {description ? (
            <p className="wrap-break-word text-muted-foreground text-sm">
              {description}
            </p>
          ) : null}
        </div>
        {children}
      </div>
    </main>
  );
}
