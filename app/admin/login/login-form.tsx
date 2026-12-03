"use client";

import { useActionState } from "react";
import { login } from "../actions";
import { button, field } from "../ui";

export default function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-10">
      <input name="next" type="hidden" value={next} />
      <label className="mono block text-faint" htmlFor="password">
        PASSWORD
      </label>
      <input autoComplete="current-password" autoFocus className={field} id="password" name="password" required type="password" />
      {error && <p className="mono mt-4 text-red">{error}</p>}
      <button className={`${button} mt-8`} disabled={pending} type="submit">
        {pending ? "…" : "SIGN IN"}
      </button>
    </form>
  );
}
