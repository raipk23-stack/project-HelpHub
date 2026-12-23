"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="route-error" role="alert">
      <span className="section-eyebrow">HELPHUB ERROR</span>
      <h1>We couldn&apos;t load this page</h1>
      <p>{error.message || "An unexpected error occurred."}</p>
      <button type="button" onClick={reset}>Try again</button>
    </main>
  );
}
