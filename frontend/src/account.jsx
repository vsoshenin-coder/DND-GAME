import React, { useEffect, useRef, useState } from "react";

async function requestAccount(path = "", options) {
  const response = await fetch(`/api/account/${path}`, options);
  if (!response.ok) {
    if (response.status === 400) {
      const { error } = await response.json();
      throw new Error(error);
    }
    if (response.status === 403) {
      throw new Error("Сессия обновилась. Попробуйте ещё раз.", { cause: 403 });
    }
    throw new Error("Не удалось подключиться к профилю. Попробуйте ещё раз.");
  }
  return response.json();
}

export function AccountAccess({ account, setAccount }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [registering, setRegistering] = useState(false);
  const dialog = useRef(null);
  const accountRequest = useRef(null);
  const user = account?.user;

  useEffect(() => {
    const controller = new AbortController();
    const pending = requestAccount("", { signal: controller.signal });
    accountRequest.current = pending;
    pending.then(setAccount).catch(() => {
      if (!controller.signal.aborted) setAccount({ user: null });
    }).finally(() => {
      if (accountRequest.current === pending) accountRequest.current = null;
    });
    return () => controller.abort();
  }, [setAccount]);

  async function submit(event, action) {
    event.preventDefault();
    if (working) return;

    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      const current = account?.csrfToken ? account : await (accountRequest.current ?? requestAccount());
      const next = await requestAccount(action, {
        method: "POST",
        headers: { "X-CSRFToken": current.csrfToken },
        body: form,
      });
      setAccount(next);
      if (action !== "logout/") dialog.current.close();
    } catch (failure) {
      if (failure.cause === 403) setAccount(null);
      setError(failure instanceof TypeError ? "Не удалось подключиться к профилю." : failure.message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      <button className="text-action nav-button" type="button" onClick={() => {
        setError("");
        setRegistering(false);
        dialog.current.showModal();
        dialog.current.querySelector("input")?.focus();
      }}>
        {user ? "Профиль" : "Войти"}
      </button>
      <dialog className="account-dialog" ref={dialog} aria-labelledby="account-title">
        <button className="text-action account-close" type="button" aria-label="Закрыть" onClick={() => dialog.current.close()}>×</button>
        {user ? (
          <>
            <h2 id="account-title">Профиль</h2>
            <p>{user.displayName}</p>
            {user.displayName !== user.username && <p className="account-username">{user.username}</p>}
            <p className="account-username">ID {user.id}</p>
            <form onSubmit={(event) => submit(event, "logout/")}>
              <button className="text-action" type="submit" disabled={working}>Выйти</button>
            </form>
          </>
        ) : (
          <>
            <h2 id="account-title">{registering ? "Создать аккаунт" : "Войти в профиль"}</h2>
            <form key={registering ? "register" : "login"} onSubmit={(event) => submit(event, registering ? "register/" : "login/")}>
              <label>Имя пользователя<input name="username" autoComplete="username" maxLength={150} required /></label>
              {registering && <label>Имя в игре<input name="display_name" autoComplete="nickname" maxLength={80} /></label>}
              <label>Пароль<input name={registering ? "password1" : "password"} type="password" autoComplete={registering ? "new-password" : "current-password"} minLength={registering ? 8 : undefined} required /></label>
              {registering && <label>Повторите пароль<input name="password2" type="password" autoComplete="new-password" minLength={8} required /></label>}
              <button className="text-action" type="submit" disabled={working}>{registering ? "Зарегистрироваться" : "Войти"}</button>
              <button type="button" className="text-action account-username" disabled={working} onClick={() => {
                setRegistering((current) => !current);
                setError("");
              }}>{registering ? "Уже есть аккаунт" : "Создать аккаунт игрока"}</button>
            </form>
          </>
        )}
        {error && <p className="account-error" role="alert">{error}</p>}
      </dialog>
    </>
  );
}
