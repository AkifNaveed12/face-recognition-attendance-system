import { Link } from "react-router-dom";
import { Button, Logo } from "../components/ui";
import { Stamp } from "../components/Stamp";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col px-5 py-6 sm:px-10">
      <Link to="/" aria-label="Rollcall home"><Logo /></Link>
      <div className="mx-auto flex max-w-md flex-1 flex-col items-start justify-center gap-6">
        <Stamp word="Not on file" time="404" tone="ink" size="lg" animate />
        <h1 className="display text-[2.6rem]">This page isn't on the register</h1>
        <p className="text-ink-2">The link may be old, or the page moved.</p>
        <Link to="/"><Button variant="primary">Go home</Button></Link>
      </div>
    </div>
  );
}
