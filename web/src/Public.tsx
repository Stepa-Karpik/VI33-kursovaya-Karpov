import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  House,
  CarFront,
  Plane,
  ShieldCheck,
  ArrowLeft,
  LockKeyhole,
  Clock3,
} from "lucide-react";
import { api, fields, money, type Auth, type Product, type Quote } from "./api";
import { Empty, Password, useAction } from "./ui";
import { Artwork } from "./Artwork";

export const icons = {
  home: House,
  car: CarFront,
  plane: Plane,
  shield: ShieldCheck,
};
export function Calculator({
  products,
  initial,
  order,
}: {
  products: Product[];
  initial?: Quote;
  order: (q: Quote) => void;
}) {
  const [id, select] = useState(initial?.product_id);
  const product = products.find((p) => p.id === id) ?? products[0];
  const [amount, setAmount] = useState(String(initial?.insured ?? 1000000));
  const [months, setMonths] = useState(initial?.months ?? 12);
  const [quote, result] = useState<Quote>();
  const action = useAction();
  if (!product) return <Empty text="Сейчас нет доступных страховых услуг." />;
  const insured = Number(amount);
  const params = { product_id: product.id, insured, months };
  const valid = insured >= 10000 && insured <= 10000000;
  const ready =
    quote &&
    quote.product_id === product.id &&
    quote.insured === insured &&
    quote.months === months;
  return (
    <main className="public">
      <div className="intro">
        <div>
          <h1>Выберите защиту для себя</h1>
          <p>Рассчитайте стоимость полиса и отправьте заявку онлайн.</p>
        </div>
      </div>
      <div className="calculator">
        <section className="card catalog">
          <h2>Страховые услуги</h2>
          <label className="product-picker">
            Страховая услуга
            <select
              value={product.id}
              onChange={(e) => {
                select(Number(e.target.value));
                result(undefined);
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <small>{product.description}</small>
          </label>
          <div className="choices">
            {products.map((p) => {
              const Icon = icons[p.icon] ?? ShieldCheck;
              return (
                <button
                  type="button"
                  key={p.id}
                  aria-pressed={p.id === product.id}
                  onClick={() => {
                    select(p.id);
                    result(undefined);
                  }}
                >
                  <span className="tile">
                    <Icon />
                  </span>
                  <span>
                    <b>{p.name}</b>
                    <small>{p.description}</small>
                  </span>
                  <i />
                </button>
              );
            })}
          </div>
          <div className="subnote">
            <Clock3 />
            Расчёт без регистрации
          </div>
        </section>
        <form
          id="calculator"
          className="card calc stack"
          onSubmit={action.submit(async () => {
            if (!valid)
              throw Error("Страховая сумма от 10 000 до 10 000 000 ₽.");
            const answer = await api<Quote>("/quote", params);
            const next = { ...params, ...answer };
            result(next);
            if (
              ready &&
              next.premium === quote.premium &&
              next.version === quote.version
            )
              order(next);
          })}
        >
          <div className="row">
            <h2>Расчёт стоимости</h2>
            <span className="tag">{product.name}</span>
          </div>
          <label>
            Страховая сумма, ₽
            <span className="amount">
              <input
                inputMode="numeric"
                aria-label="Страховая сумма"
                required
                value={amount ? insured.toLocaleString("ru-RU") : ""}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\s/g, "");
                  if (/^\d{0,12}$/.test(digits)) setAmount(digits);
                  result(undefined);
                }}
              />
              <b>₽</b>
            </span>
            <input
              className="range"
              aria-label="Изменить сумму"
              type="range"
              min="10000"
              max="10000000"
              step="10000"
              value={Math.min(insured, 10000000)}
              onChange={(e) => {
                setAmount(e.target.value);
                result(undefined);
              }}
            />
            <span className="row scale">
              <small>10 000 ₽</small>
              <small>10 000 000 ₽</small>
            </span>
          </label>
          <div className="term">
            <span>Срок страхования</span>
            <div>
              {[3, 6, 12].map((m) => (
                <button
                  type="button"
                  aria-pressed={m === months}
                  key={m}
                  onClick={() => {
                    setMonths(m);
                    result(undefined);
                  }}
                >
                  {m} {m === 3 ? "месяца" : "месяцев"}
                </button>
              ))}
            </div>
          </div>
          <div className="price">
            <div>
              <span>Стоимость полиса</span>
              <strong aria-live="polite">
                {ready ? money(quote.premium) : "—"}
              </strong>
              <small>
                за {months} {months === 3 ? "месяца" : "месяцев"}
              </small>
            </div>
            <Artwork icon={product.icon} />
          </div>
          {action.error}
          <button className="primary wide" disabled={action.busy}>
            {action.busy
              ? "Проверяем тариф…"
              : ready
                ? "Оформить полис"
                : "Рассчитать"}
            <ArrowRight />
          </button>
        </form>
      </div>
      <div className="foot">
        <span>
          <LockKeyhole />
          Персональные данные зашифрованы
        </span>
        <span>Все суммы указаны в рублях</span>
      </div>
    </main>
  );
}

export function AuthPage({
  login,
  back,
}: {
  login: (auth: Auth) => void;
  back: () => void;
}) {
  const [register, mode] = useState(false);
  const [message, info] = useState("");
  const action = useAction();
  function change(value: boolean) {
    mode(value);
    info("");
    action.show("");
  }
  return (
    <main className="auth">
      <button className="link" onClick={back}>
        <ArrowLeft />К каталогу
      </button>
      <div className="authWrap card">
        <aside>
          <span>
            <ShieldCheck />
            ПОЛИС
          </span>
          <h1>
            Ваша защита.
            <br />В одном кабинете.
          </h1>
          <p>Все полисы, документы и решения по заявлениям под рукой.</p>
          <Artwork icon="home" />
        </aside>
        <form
          className="stack"
          onSubmit={action.submit(async (f) => {
            const { name, email, password, confirm } = fields(f);
            if (register) {
              if (password !== confirm) throw Error("Пароли не совпадают.");
              await api("/register", { name, email, password });
              change(false);
              info("Аккаунт создан. Войдите с новым паролем.");
              f.querySelectorAll("input[type=password]").forEach(
                (e) => ((e as HTMLInputElement).value = ""),
              );
            } else login(await api<Auth>("/login", { email, password }));
          })}
        >
          <h2>{register ? "Регистрация" : "Вход в личный кабинет"}</h2>
          {message && (
            <div className="success">
              <CheckCircle2 />
              {message}
            </div>
          )}
          {register && (
            <label>
              Имя и фамилия
              <input
                autoComplete="name"
                name="name"
                required
                minLength={2}
                maxLength={160}
                placeholder="Алексей Иванов"
              />
            </label>
          )}
          <label>
            Электронная почта
            <input
              type="email"
              autoComplete="email"
              required
              name="email"
              placeholder="name@example.ru"
            />
          </label>
          <Password key={String(register)} current={!register} />
          {register && <Password label="Повторите пароль" name="confirm" />}
          {action.error}
          <button className="primary" disabled={action.busy}>
            {register ? "Создать аккаунт" : "Войти"}
            <ArrowRight />
          </button>
          <button
            type="button"
            className="link"
            onClick={() => change(!register)}
          >
            {register ? "Уже есть аккаунт? Войти" : "Зарегистрироваться"}
          </button>
        </form>
      </div>
    </main>
  );
}
