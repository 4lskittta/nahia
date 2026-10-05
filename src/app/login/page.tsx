import { LoginForm } from "./LoginForm";

// Server wrapper: it reads the one query param we care about, so the form
// itself never needs the search-params hook — which would push the whole
// screen behind a streaming boundary and render it blank until JS arrives.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams; // Next 16: searchParams is async.
  return <LoginForm linkError={error === "link"} />;
}
