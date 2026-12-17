import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ShieldCheck,
  FilePlus2,
  UsersRound,
  MessagesSquare,
  LogOut,
  History,
  ArrowRight,
  UserRound,
  HelpCircle,
  ChevronRight,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import {
  api,
  fields,
  roles,
  setToken,
  type Quote,
  type Auth,
  type User,
  type Kind,
  type Product,
} from "./api";
import { Calculator, AuthPage } from "./Public";
import { NewTicket } from "./NewTicket";
import { Workspace } from "./Workspace";
import { Users, Products, Audit } from "./Admin";
import { Modal, Notice, Password, useAction, useData } from "./ui";

type Page =
  "home" | "auth" | "workspace" | "new" | "users" | "products" | "audit";
type Draft = { initial: Kind; policyId?: number; parent?: number };
const menus = {
  client: [
    ["workspace", "Личный кабинет", LayoutDashboard],
    ["new", "Новое обращение", FilePlus2],
  ],
  manager: [["workspace", "Рабочий стол", LayoutDashboard]],
  admin: [
    ["users", "Пользователи", UsersRound],
    ["products", "Страховые услуги", ShieldCheck],
    ["workspace", "Обращения", MessagesSquare],
    ["audit", "Журнал", History],
  ],
} as const;
const destination = (user: User): Page =>
  user.role === "admin" ? "users" : "workspace";
function App() {
  const [page, show] = useState<Page>("home");
  const [user, identify] = useState<User>();
  const [loading, wait] = useState(true);
  const [draft, prepare] = useState<Draft>({ initial: "claim" });
  const [quote, save] = useState<Quote>();
  const [selected, focus] = useState<{ tab: string; id: number }>();
  const [modal, open] = useState("");
  const [toast, notify] = useState("");
  const [revision, bump] = useState(0);
  const catalog = useData<Product[]>("/products");
  const action = useAction();
  function go(p: Page) {
    open("");
    action.show("");
    show(p);
    focus(undefined);
    bump((i) => i + 1);
    window.scrollTo(0, 0);
  }
  function out() {
    identify(undefined);
    save(undefined);
    setToken("");
    go("home");
  }
  function logged(auth: Auth) {
    identify(auth.user);
    setToken(auth.csrf);
    go(quote && auth.user.role === "client" ? "new" : destination(auth.user));
  }
  function start(initial: Kind, policyId?: number, parent?: number) {
    prepare({ initial, policyId, parent });
    go(initial === "application" && !quote ? "home" : "new");
  }
  useEffect(() => {
    const expire = () => {
      out();
      notify("Сеанс завершён. Войдите снова.");
    };
    window.addEventListener("expired", expire);
    api<Auth>("/me")
      .then(logged)
      .catch(() => {})
      .finally(() => wait(false));
    return () => window.removeEventListener("expired", expire);
  }, []);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 5200);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  if (loading) return <div className="empty">Открываем Полис…</div>;
  const inside = !!user && page !== "home" && page !== "auth";
  return (
    <>
      <header>
        <div className="top">
          <button className="brand" onClick={() => go("home")}>
            <img src="/logo.svg" alt="" />
            ПОЛИС
          </button>
          {page !== "auth" && (
            <nav>
              <button
                className={page === "home" ? "chosen" : ""}
                onClick={() => go("home")}
              >
                {inside ? "Каталог" : "Страховые услуги"}
              </button>
              <button onClick={() => open("info")}>Как это работает</button>
            </nav>
          )}
          <div className="actions">
            <button
              className="help"
              aria-label="Помощь"
              onClick={() => open("help")}
            >
              <HelpCircle /> <span>Помощь</span>
            </button>
            {user ? (
              <>
                <button
                  className="profile"
                  onClick={() =>
                    inside ? open("account") : go(destination(user))
                  }
                >
                  <span className="avatar">{user.name[0]}</span>
                  <span>
                    {inside ? user.name : "В кабинет"}
                    <small>{roles[user.role]}</small>
                  </span>
                </button>
                <button
                  className="icon"
                  title="Выйти"
                  aria-label="Выйти"
                  onClick={() => open("account")}
                >
                  <LogOut />
                </button>
              </>
            ) : (
              page !== "auth" && (
                <button
                  className="primary login"
                  onClick={() => {
                    save(undefined);
                    go("auth");
                  }}
                >
                  <UserRound />
                  Войти
                </button>
              )
            )}
          </div>
        </div>
      </header>
      {page === "home" &&
        (catalog.pending || (
          <Calculator
            products={catalog.data ?? []}
            initial={quote}
            order={(q) => {
              if (user && user.role !== "client") {
                notify("Для оформления полиса войдите как клиент.");
                return;
              }
              save(q);
              prepare({ initial: "application" });
              go(user ? "new" : "auth");
            }}
          />
        ))}
      {page === "auth" && <AuthPage login={logged} back={() => go("home")} />}
      {inside && (
        <div className="shell">
          <aside className="side">
            <small>{roles[user.role]}</small>
            {menus[user.role].map(([key, label, Icon]) => (
              <button
                key={key}
                aria-pressed={page === key}
                onClick={() => (key === "new" ? start("claim") : go(key))}
              >
                <Icon />
                {label}
              </button>
            ))}
            <button onClick={() => go("home")}>
              <ArrowRight />
              Калькулятор
            </button>
            <button onClick={() => open("account")}>
              <UserRound />
              Профиль
            </button>
          </aside>
          <main className="desk" key={revision}>
            {page === "workspace" && (
              <Workspace
                role={user.role}
                start={start}
                initial={selected}
                notify={notify}
              />
            )}
            {page === "new" && user.role === "client" && (
              <NewTicket
                {...draft}
                products={catalog.data ?? []}
                quote={quote}
                cancel={() => go("workspace")}
                catalog={() => go("home")}
                done={(t) => {
                  save(undefined);
                  go("workspace");
                  focus({
                    tab: ["claim", "application"].includes(t.kind)
                      ? "requests"
                      : "feedback",
                    id: t.id,
                  });
                  notify("Зарегистрировано · " + t.number);
                }}
              />
            )}
            {user.role === "admin" && (
              <>
                {page === "users" && <Users me={user} notify={notify} />}
                {page === "products" && (
                  <Products changed={catalog.refresh} notify={notify} />
                )}
                {page === "audit" && <Audit />}
              </>
            )}
          </main>
        </div>
      )}
      {modal && (
        <Modal
          title={
            modal === "account"
              ? "Профиль"
              : modal === "help"
                ? "Помощь"
                : "Как это работает"
          }
          close={() => open("")}
        >
          {modal === "account" && user ? (
            <div className="stack">
              <div>
                <b>{user.name}</b>
                <small>
                  {user.email} · {roles[user.role]}
                </small>
              </div>
              <details>
                <summary>Сменить пароль</summary>
                <form
                  className="stack"
                  onSubmit={action.submit(async (f) => {
                    await api("/password", fields(f));
                    out();
                    notify("Пароль изменён. Войдите заново.");
                  })}
                >
                  <Password label="Текущий пароль" name="current" current />
                  <Password label="Новый пароль" />
                  <button className="primary" disabled={action.busy}>
                    Сохранить пароль
                  </button>
                </form>
              </details>
              {action.error}
              <button
                className="secondary"
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await api("/logout", {});
                    out();
                  })
                }
              >
                <LogOut />
                Выйти из аккаунта
              </button>
            </div>
          ) : modal === "info" ? (
            <div className="stack">
              <p>
                <b>1. Выберите услугу</b>
                <br />
                Укажите сумму и срок. Нажмите «Рассчитать», чтобы проверить цену
                по текущему тарифу.
              </p>
              <p>
                <b>2. Оформите заявку</b>
                <br />
                Войдите или зарегистрируйтесь. Укажите объект страхования и
                отправьте заявку менеджеру.
              </p>
              <p>
                <b>3. Получите полис</b>
                <br />
                После одобрения полис можно распечатать в личном кабинете. Из
                его карточки подаётся заявление о страховом случае.
              </p>
              <small>
                Статус заявки и ответ менеджера появятся в разделе «Заявления».
              </small>
            </div>
          ) : (
            <div className="stack">
              <details open>
                <summary>Где найти ответ?</summary>
                <p>
                  Откройте «Личный кабинет» → «Заявления». Выберите номер
                  обращения. Для обновления статуса нажмите значок обновления на
                  странице.
                </p>
              </details>
              <details>
                <summary>Как приложить документы?</summary>
                <p>
                  Добавьте до трёх PDF, JPG или PNG по 4 МБ. Если менеджер
                  запросил дополнительные материалы, загрузите их в карточке
                  заявления.
                </p>
              </details>
              <details>
                <summary>Как обжаловать отказ?</summary>
                <p>
                  Откройте отклонённое заявление и нажмите «Подать апелляцию».
                  Ответ появится во вкладке «Жалобы и апелляции».
                </p>
              </details>
              <button
                className="secondary"
                onClick={() => {
                  go("home");
                  catalog.refresh();
                }}
              >
                Открыть каталог
                <ChevronRight />
              </button>
            </div>
          )}
        </Modal>
      )}
      {toast && <Notice text={toast} close={() => notify("")} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
