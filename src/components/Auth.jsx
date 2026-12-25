import { useState } from "react";
import { Wallet, ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button, ErrorBox, Field } from "./UI";
export function Auth({ supabase }) {
  const [register, setRegister] = useState(false),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = register
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { data: { full_name: name.trim() } },
          })
        : await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
      if (result.error) throw result.error;
      if (register && !result.data.session)
        throw new Error(
          "Đăng ký chưa tạo phiên. Kiểm tra Confirm email trong Supabase Auth.",
        );
    } catch (e) {
      setError(
        e.message === "Invalid login credentials"
          ? "Email hoặc mật khẩu không đúng."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div className="auth-art">
        <div className="brand light">
          <span className="brand-mark">
            <Wallet size={24} />
          </span>{" "}
          SmartExpense
        </div>
        <div className="auth-illustration">
          <div className="art-circle circle-one" />
          <div className="art-circle circle-two" />
          <div className="art-card">
            <Wallet size={36} />
            <span>SmartExpense</span>
            <div className="card-line" />
            <div className="card-line short" />
          </div>
          <div className="art-coins">
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <section className="auth-form">
        <form className="form" onSubmit={submit}>
          <div className="auth-mobile-logo brand">
            <span className="brand-mark">
              <Wallet />
            </span>{" "}
            SmartExpense
          </div>
          <h1>{register ? "Tạo tài khoản" : "Đăng nhập"}</h1>
          {register && (
            <Field label="Họ và tên">
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </Field>
          )}
          <Field label="Email">
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Mật khẩu">
            <div className="password">
              <input
                type={show ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </Field>
          <ErrorBox text={error} />
          <Button disabled={busy}>
            {busy ? "Đang xử lý…" : register ? "Đăng ký" : "Đăng nhập"}{" "}
            <ArrowRight size={18} />
          </Button>
          <div className="auth-switch">
            {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
            <button
              type="button"
              onClick={() => {
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Đăng nhập" : "Đăng ký"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
