import { useState } from "react";
import {
  ChevronRight,
  Download,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  api,
  date,
  encodeFiles,
  fields,
  kinds,
  money,
  roles,
  state,
  today,
  type Detail,
  type Kind,
  type Policy,
  type Role,
  type Ticket,
} from "./api";
import { Badge, Empty, Files, Title, useAction, useData } from "./ui";

type Start = (kind: Kind, policy?: number, parent?: number) => void;
type Selection = { tab: string; id?: number };
const sections = {
  policies: "Полисы",
  requests: "Заявления",
  feedback: "Жалобы и апелляции",
  application: "Заявки на страхование",
  claim: "Страховые случаи",
  complaint: "Жалобы",
  appeal: "Апелляции",
};
const tabs = {
  client: ["policies", "requests", "feedback"],
  manager: ["application", "claim"],
  admin: ["complaint", "appeal"],
} as const;
const titles = {
  client: "Личный кабинет",
  manager: "Рабочий стол",
  admin: "Жалобы и апелляции",
};

function PolicyView({ policy: p, start }: { policy: Policy; start: Start }) {
  return (
    <article className="card stack detail policy">
      <div className="row">
        <div className="row tight">
          <ShieldCheck className="blue" />
          <h2>{p.number}</h2>
        </div>
        <span
          className={"badge " + (p.end >= today() ? "approved" : "rejected")}
        >
          {p.end >= today() ? "Действует" : "Истёк"}
        </span>
      </div>
      <div>
        <small>Страхователь</small>
        <b>{p.holder}</b>
      </div>
      <div className="band">
        <small>{p.product}</small>
        <h3>{p.location}</h3>
        <p>
          {date(p.start)} — {date(p.end)}
        </p>
      </div>
      <div className="columns">
        <div>
          <small>Страховая сумма</small>
          <h2>{money(p.insured)}</h2>
        </div>
        <div>
          <small>Страховая премия</small>
          <h2>{money(p.premium)}</h2>
        </div>
      </div>
      <div className="row">
        <span>Остаток страховой суммы</span>
        <b>{money(p.remaining)}</b>
      </div>
      <small>
        Карточка содержит сведения о полисе и не заменяет договор страхования.
      </small>
      <div className="actions">
        <button className="secondary" onClick={() => window.print()}>
          <Printer />
          Печать / PDF
        </button>
        <button className="primary" onClick={() => start("claim", p.id)}>
          Сообщить о страховом случае
        </button>
      </div>
    </article>
  );
}

function DecisionForm({
  item,
  updated,
}: {
  item: Detail;
  updated: () => void;
}) {
  const action = useAction();
  const operational = item.kind === "claim" || item.kind === "application";
  const yes = operational
    ? "approve"
    : item.kind === "appeal"
      ? "reopen"
      : "resolve";
  const [decision, set] = useState(yes);
  return (
    <form
      className="stack reviewForm"
      onSubmit={action.submit(async (f) => {
        const v = fields(f);
        await api("/tickets/" + item.id + "/decision", {
          version: item.version,
          action: decision,
          message: v.message,
          verified: !!v.verified,
          payout: v.payout ? Number(v.payout) : null,
          deadline: v.deadline || null,
        });
        updated();
      })}
    >
      <h3>Решение по обращению</h3>
      <label>
        Решение
        <select value={decision} onChange={(e) => set(e.target.value)}>
          <option value={yes}>
            {yes === "resolve"
              ? "Удовлетворить жалобу"
              : yes === "reopen"
                ? "Вернуть на пересмотр"
                : item.kind === "claim"
                  ? "Одобрить выплату"
                  : "Оформить полис"}
          </option>
          <option value="reject">Отказать</option>
          {operational && <option value="request">Запросить документы</option>}
        </select>
      </label>
      {decision === "approve" && item.kind === "claim" && (
        <label>
          Сумма выплаты, ₽
          <input
            name="payout"
            type="number"
            min=".01"
            step=".01"
            max={item.contract?.remaining}
            required
          />
        </label>
      )}
      {decision === "request" && (
        <label>
          Срок предоставления
          <input type="date" min={today()} name="deadline" required />
        </label>
      )}
      <label>
        {decision === "request" ? "Какие документы нужны?" : "Обоснование"}
        <textarea
          name="message"
          rows={3}
          required
          minLength={5}
          maxLength={3000}
        />
      </label>
      {operational && decision !== "request" && (
        <label className="check">
          <input type="checkbox" name="verified" required />
          Данные и документы проверены
        </label>
      )}
      {action.error}
      <button className="primary" disabled={action.busy}>
        {decision === "request" ? "Отправить запрос" : "Подтвердить решение"}
      </button>
    </form>
  );
}

function Supply({ item, updated }: { item: Detail; updated: () => void }) {
  const [files, set] = useState<File[]>([]);
  const action = useAction();
  return (
    <form
      className="stack"
      onSubmit={action.submit(async (f) => {
        await api("/tickets/" + item.id + "/documents", {
          version: item.version,
          message: fields(f).message,
          files: await encodeFiles(files),
        });
        updated();
      })}
    >
      <Files files={files} set={set} />
      <label>
        Комментарий
        <input name="message" maxLength={1000} />
      </label>
      {action.error}
      <button className="primary" disabled={!files.length || action.busy}>
        Отправить документы
      </button>
    </form>
  );
}

function TicketView({
  ticket,
  role,
  updated,
  start,
}: {
  ticket: Ticket;
  role: Role;
  updated: () => void;
  start: Start;
}) {
  const mine = role === "client";
  const locked = !mine && !ticket.assigned;
  const { pending, data: t } = useData<Detail>(
    locked ? null : "/tickets/" + ticket.id,
    ticket.version,
  );
  const action = useAction();
  if (locked)
    return (
      <article className="card stack detail">
        <h2>{ticket.number}</h2>
        <p>
          {kinds[ticket.kind]} · {date(ticket.created)}
        </p>
        <p>
          После принятия дела вам будут доступны данные клиента и документы.
        </p>
        {action.error}
        <button
          disabled={action.busy || ticket.status !== "new"}
          onClick={() =>
            action.run(async () => {
              await api("/tickets/" + ticket.id + "/take", {
                version: ticket.version,
              });
              updated();
            })
          }
          className="primary"
        >
          Взять в работу
        </button>
      </article>
    );
  if (!t) return pending;
  const latest = t.events[0];
  return (
    <article className="card stack detail">
      <div className="row">
        <h2>{t.number}</h2>
        <Badge status={t.status} />
      </div>
      <small>
        {kinds[t.kind]} · {date(t.created)}
        {t.reference && " · " + t.reference}
      </small>
      {!mine && (
        <div>
          <b>{t.client}</b>
          <small>{t.email}</small>
        </div>
      )}
      {t.product && (
        <div>
          <h3>
            {t.product} · {t.months} мес.
          </h3>
          Сумма {money(t.insured!)} · Премия {money(t.premium!)}
        </div>
      )}
      {t.contract && (
        <div className="band">
          <b>
            {t.contract.number} · {t.contract.product}
          </b>
          <p>{t.contract.location}</p>
          <small>
            {date(t.contract.start)} — {date(t.contract.end)} ·{" "}
            {money(t.contract.insured)}
          </small>
          <small>Остаток страховой суммы {money(t.contract.remaining)}</small>
        </div>
      )}
      {t.location && (
        <div>
          <small>
            {t.occurred ? "Место и дата события" : "Объект страхования"}
          </small>
          {t.location}
          {t.occurred && " · " + date(t.occurred)}
        </div>
      )}
      {t.message && (
        <div>
          <small>Описание</small>
          <p className="userText">{t.message}</p>
        </div>
      )}
      {t.original && (
        <div className="band">
          <b>Исходное обращение · {t.reference}</b>
          <p>
            {t.original.product} {t.original.location}
          </p>
          <p>{t.original.message}</p>
          <small>Последнее действие</small>
          {t.original.decision}
        </div>
      )}
      {t.files.length > 0 && (
        <div>
          <h3>Документы</h3>
          {t.files.map((f) => (
            <a className="file" key={f.id} href={"/api/files/" + f.id} download>
              <FileText />
              {f.name} · {Math.ceil(f.size / 1024)} КБ
              <Download />
            </a>
          ))}
        </div>
      )}
      <div className="band">
        <small>
          {roles[latest.role]} · {date(latest.created)}
        </small>
        <p className="userText">{latest.message}</p>
        {latest.deadline && <b>Срок до {date(latest.deadline)}</b>}
        {t.payout && <h3>Выплата {money(t.payout)}</h3>}
      </div>
      {mine && t.status === "waiting" && <Supply item={t} updated={updated} />}
      {mine &&
        t.status === "rejected" &&
        ["application", "claim"].includes(t.kind) && (
          <button
            className="secondary"
            onClick={() => start("appeal", undefined, t.id)}
          >
            Подать апелляцию
          </button>
        )}
      {!mine && t.status === "review" && (
        <DecisionForm item={t} updated={updated} />
      )}
      {t.events.length > 1 && (
        <details>
          <summary>История обращения · {t.events.length}</summary>
          {t.events.map((e, i) => (
            <div className="event" key={i}>
              <small>
                {new Date(e.created).toLocaleString("ru-RU")} · {roles[e.role]}
              </small>
              <b>{state[e.status]}</b>
              <p className="userText">{e.message}</p>
              {e.deadline && <small>Срок до {date(e.deadline)}</small>}
            </div>
          ))}
        </details>
      )}
    </article>
  );
}

export function Workspace({
  role,
  start,
  initial,
  notify,
}: {
  role: Role;
  start: Start;
  initial?: Selection;
  notify: (text: string) => void;
}) {
  const [selected, set] = useState<Selection>(
    initial ?? { tab: tabs[role][0] },
  );
  const [query, search] = useState("");
  const policies = useData<Policy[]>(role === "client" ? "/policies" : null);
  const tickets = useData<Ticket[]>("/tickets");
  const isPolicy = selected.tab === "policies";
  const filter = (item: Ticket) =>
    selected.tab === "requests"
      ? ["application", "claim"].includes(item.kind)
      : selected.tab === "feedback"
        ? ["complaint", "appeal"].includes(item.kind)
        : selected.tab === item.kind;
  const match = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const a = (tickets.data || []).filter(
    (t) =>
      filter(t) && match([t.number, state[t.status], kinds[t.kind]].join(" ")),
  );
  const b = (policies.data || []).filter((p) =>
    match([p.number, p.product, p.location].join(" ")),
  );
  const rows = isPolicy ? b : a;
  const current = rows.find((r) => r.id === selected.id) ?? rows[0];
  function refresh() {
    tickets.refresh();
    policies.refresh();
  }
  return (
    <>
      <Title title={titles[role]}>
        <div className="actions">
          <button
            className="icon bordered"
            title="Обновить"
            aria-label="Обновить"
            onClick={refresh}
          >
            <RefreshCw />
          </button>
          {role === "client" && (
            <button className="primary" onClick={() => start("claim")}>
              <Plus />
              Новое обращение
            </button>
          )}
        </div>
      </Title>
      <div className="tabs">
        {tabs[role].map((tab) => (
          <button
            key={tab}
            aria-pressed={selected.tab === tab}
            onClick={() => {
              set({ tab });
              search("");
            }}
          >
            {sections[tab]}
          </button>
        ))}
      </div>
      <div className="split">
        <section className="card stack list">
          <h2>
            {isPolicy
              ? "Мои полисы"
              : role === "client"
                ? "Мои обращения"
                : "Очередь"}
          </h2>
          <label className="search">
            <Search />
            <input
              type="search"
              placeholder="Номер или статус"
              aria-label="Поиск"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {(isPolicy ? policies.pending : tickets.pending) ||
            (rows.length ? (
              rows.map((r) => (
                <button
                  key={r.id}
                  className="item"
                  aria-pressed={current?.id === r.id}
                  onClick={() => set({ ...selected, id: r.id })}
                >
                  <div>
                    <b>{r.number}</b>
                    {"kind" in r ? (
                      <>
                        <small>
                          {kinds[r.kind]} · {date(r.created)}
                        </small>
                        <Badge status={r.status} />
                      </>
                    ) : (
                      <small>
                        {r.product} · до {date(r.end)}
                      </small>
                    )}
                  </div>
                  <ChevronRight />
                </button>
              ))
            ) : (
              <Empty text={query ? "Ничего не найдено" : "Список пуст"} />
            ))}
        </section>
        {current ? (
          "kind" in current ? (
            <TicketView
              key={current.id + ":" + current.version}
              ticket={current}
              start={start}
              role={role}
              updated={() => {
                refresh();
                notify("Изменения сохранены");
              }}
            />
          ) : (
            <PolicyView policy={current} start={start} />
          )
        ) : (
          <section className="card stack detail">
            <Empty
              text={
                isPolicy
                  ? "После одобрения заявки полис появится здесь."
                  : "Выберите запись в списке."
              }
            />
            {isPolicy && (
              <button className="primary" onClick={() => start("application")}>
                Оформить полис
              </button>
            )}
          </section>
        )}
      </div>
    </>
  );
}
