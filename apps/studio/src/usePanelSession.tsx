import { useCallback, useState } from "react";
import { useSession, type Session } from "./session";

export function usePanelSession() {
  const session = useSession();
  const [message, onError] = useState("");
  const dispatch = session.run;
  const run = useCallback<Session["run"]>((method, args, options) => {
    onError("");
    return dispatch(method, args, options ?? { onError });
  }, [dispatch]);
  const inlineError = message && <div className="panel-callout error inline-error" role="alert">{message}</div>;
  return { ...session, run, inlineError, onError, clearError: () => onError("") };
}
