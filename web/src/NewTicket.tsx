import { useState } from "react";
import { ArrowRight, FileCheck2 } from "lucide-react";
import {
  api,
  encodeFiles,
  fields,
  kinds,
  money,
  today,
  type Kind,
  type Policy,
  type Ticket,
  type Quote,
  type Product,
} from "./api";
import { Empty, Files, Title, useAction, useData } from "./ui";

type Props = {
  products: Product[];
  quote?: Quote;
  initial?: Kind;
  policyId?: number;
  parent?: number;
  cancel: () => void;
  catalog: () => void;
  done: (t: Ticket) => void;
};

export function NewTicket({
  initial,
  products,
  quote,
  policyId,
  parent,
  cancel,
  catalog,
  done,
}: Props) {
  const policies = useData<Policy[]>("/policies");
  const cases = useData<Ticket[]>("/tickets");
  const [kind, choose] = useState<Kind>(initial ?? "application");
  const [id, select] = useState(policyId);
  const [files, set] = useState<File[]>([]);
  const action = useAction();
  const policy = policies.data?.find((p) => p.id === id) ?? policies.data?.[0];
  const product = products.find((p) => p.id === quote?.product_id);
  const options =
    cases.data?.filter(
      (t) =>
        ["application", "claim"].includes(t.kind) &&
        (kind === "complaint" || t.status === "rejected"),
    ) ?? [];
  const noData =
    (kind === "claim" && !policy) ||
    (kind === "application" && (!product || !quote)) ||
    (kind === "appeal" && !options.length);
  return (
    <>
      <Title title="Новое обращение" />
      <div className="tabs">
        {(Object.keys(kinds) as Kind[]).map((k) => (
          <button
            key={k}
            aria-pressed={kind === k}
            onClick={() => {
              choose(k);
              set([]);
              action.show("");
            }}
          >
            {kinds[k]}
          </button>
        ))}
      </div>
      {policies.pending || cases.pending || (
        <form
          className="stack card formCard"
          key={kind}
          onSubmit={action.submit(async (f) => {
            const v = fields(f);
            const common = { kind, files: await encodeFiles(files) };
            let payload;
            if (kind === "application" && quote) {
              const { insured, months, product_id, version } = quote;
              payload = {
                ...common,
                insured,
                months,
                product_id,
                version,
                location: v.location,
              };
            } else if (kind === "claim") {
              payload = {
                ...common,
                policy_id: Number(v.policy),
                location: v.location,
                occurred: v.occurred,
                message: v.message,
              };
            } else
              payload = {
                ...common,
                parent: Number(v.parent) || null,
                message: v.message,
              };
            done(await api<Ticket>("/tickets", payload));
          })}
        >
          <h2>
            {kind === "application" ? "Заявка на страхование" : kinds[kind]}
          </h2>
          {noData ? (
            <>
              <Empty
                text={
                  kind === "appeal"
                    ? "Апелляция доступна после отказа."
                    : kind === "claim"
                      ? "Сначала оформите полис."
                      : "Выберите услугу и рассчитайте стоимость."
                }
              />
              <button
                type="button"
                className="secondary"
                onClick={kind === "appeal" ? cancel : catalog}
              >
                {kind === "appeal" ? "В кабинет" : "К калькулятору"}
              </button>
            </>
          ) : (
            <>
              {kind === "application" && quote && product && (
                <>
                  <div className="quote row">
                    <FileCheck2 />
                    <div>
                      <b>
                        {product.name} · {money(quote.insured)}
                      </b>
                      <small>
                        На {quote.months} мес. · Премия {money(quote.premium)}
                      </small>
                    </div>
                    <button type="button" className="link" onClick={catalog}>
                      Изменить
                    </button>
                  </div>
                  <label>
                    {product.icon === "car"
                      ? "Марка, модель и номер автомобиля"
                      : product.icon === "plane"
                        ? "Страна и маршрут поездки"
                        : product.icon === "home"
                          ? "Адрес имущества"
                          : "Объект страхования"}
                    <input
                      name="location"
                      required
                      minLength={2}
                      maxLength={160}
                    />
                  </label>
                  <small>
                    Срок страхования начнётся в день одобрения заявки
                    менеджером. При подаче заявки оплата не требуется.
                  </small>
                </>
              )}
              {kind === "claim" && policy && (
                <>
                  <div className="columns">
                    <label>
                      Полис
                      <select
                        name="policy"
                        value={policy.id}
                        onChange={(e) => select(Number(e.target.value))}
                      >
                        {policies.data?.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.number} · {p.product}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Дата события
                      <input
                        key={policy.id}
                        type="date"
                        name="occurred"
                        required
                        min={policy.start}
                        max={policy.end < today() ? policy.end : today()}
                        defaultValue={
                          policy.end < today() ? policy.end : today()
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Место события
                    <input
                      name="location"
                      maxLength={160}
                      minLength={2}
                      key={policy.id}
                      required
                      defaultValue={policy.location}
                    />
                  </label>
                </>
              )}
              {(kind === "complaint" || kind === "appeal") && (
                <label>
                  Связанное обращение
                  <select
                    name="parent"
                    defaultValue={parent}
                    required={kind === "appeal"}
                  >
                    {kind === "complaint" && (
                      <option value="">Без привязки</option>
                    )}
                    {options.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number} · {kinds[t.kind]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind !== "application" && (
                <label>
                  Описание
                  <textarea
                    name="message"
                    required
                    minLength={5}
                    maxLength={3000}
                    rows={5}
                    placeholder={
                      kind === "claim"
                        ? "Что произошло и какое имущество пострадало?"
                        : "Опишите ситуацию и причину обращения"
                    }
                  />
                </label>
              )}
              <Files files={files} set={set} />
              {action.error}
              <div className="actions">
                <button type="button" className="secondary" onClick={cancel}>
                  Отмена
                </button>
                <button disabled={action.busy} className="primary">
                  Отправить
                  <ArrowRight />
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </>
  );
}
