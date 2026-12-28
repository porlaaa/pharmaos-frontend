import {
  useEffect,
  useState,
  useRef,
  Component,
  ReactNode,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  MemoryRouter,
  Routes,
  Route,
  NavLink,
  useNavigate,
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  LayoutDashboard,
  ShoppingCart,
  Boxes,
  Package,
  Truck,
  Users,
  ChartNoAxesCombined,
  Settings2,
  Menu,
  Search,
  Bell,
  Moon,
  Sun,
  LogOut,
  ChevronDown,
  Store,
  ArrowRight,
  LockKeyhole,
  UserRound,
  Eye,
  EyeOff,
  PanelLeft,
  ShoppingBag,
  History,
  ShieldCheck,
  Building2,
  ChevronRight,
} from "lucide-react";
import {
  cache,
  embedded,
  host,
  branch,
  change,
  clear,
  login,
  restore,
  request,
  write,
  org,
  message,
  useData,
  Context,
  Row,
  errorToast,
} from "./api";
import { Button, Modal } from "./components/ui";
import { modules, visibleWorkspaces, workspaceGroups, type WorkspaceId } from "./navigation";
import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/500.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./style.css";
const Dashboard = lazy(() => import("./dashboard"));
const Pos = lazy(() => import("./pos"));
const Work = lazy(() => import("./work"));
const icons = {
  "": LayoutDashboard, pos: ShoppingCart, sales: History, products: Package,
  inventory: Boxes, purchases: Truck, wholesale: ShoppingBag, customers: Users,
  finance: ChartNoAxesCombined, reports: ChartNoAxesCombined, admin: ShieldCheck,
  settings: Settings2,
};
const links = modules.map(({ path, label, scope }) =>
  [path, label, icons[path], scope] as const,
);
function Logo() {
  return (
    <div className="logo">
      <svg width="38" height="38" viewBox="0 0 40 40">
        <rect width="40" height="40" rx="12" fill="#0da995" />
        <path d="M15 8h10v7h7v10h-7v7H15v-7H8V15h7z" fill="white" />
        <path d="M20 24q-5-7 6-8-1 8-6 8" fill="#0da995" />
      </svg>
      <b>
        Pharma<span>OS</span>
      </b>
    </div>
  );
}
const schema = z.object({
  org_id: z.guid(),
  subject: z.string().min(1),
  password: z.string().min(1),
});
function Login({ done }: { done: () => Promise<void> }) {
  const [show, setShow] = useState(false),
    [err, setErr] = useState("");
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { org_id: org, subject: "", password: "" },
  });
  return (
    <div className="login">
      <section>
        <Logo />
        <form
          onSubmit={handleSubmit(async (d) => {
            try {
              await login(d);
              await done();
            } catch (e) {
              setErr(message(e));
            }
          })}
        >
          <h1>เข้าสู่ระบบ</h1>
          <p className="muted mb-7">จัดการร้านยาของคุณด้วย PharmaOS</p>
          <label>
            ชื่อผู้ใช้
            <div className="field">
              <UserRound />
              <input
                autoComplete="username"
                {...register("subject")}
                placeholder="กรอกชื่อผู้ใช้"
              />
            </div>
          </label>
          <label>
            รหัสผ่าน
            <div className="field">
              <LockKeyhole />
              <input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                {...register("password")}
                placeholder="กรอกรหัสผ่าน"
              />
              <button
                type="button"
                aria-label="แสดงรหัสผ่าน"
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          <details>
            <summary>รหัสองค์กร</summary>
            <input aria-label="รหัสองค์กร" {...register("org_id")} />
          </details>
          {(err || Object.keys(errors).length > 0) && (
            <p role="alert">{err || "กรุณาตรวจสอบข้อมูลให้ครบถ้วน"}</p>
          )}
          <Button className="w-full mt-6" disabled={isSubmitting}>
            {isSubmitting ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}
            <ArrowRight />
          </Button>
        </form>
        <small>PharmaOS · ระบบจัดการร้านยา</small>
      </section>
      <div className="art">
        <img src="/store.svg" alt="ร้านยา" />
        <h2>ทุกสาขาในที่เดียว</h2>
        <p>เชื่อมงานขาย จัดซื้อ และสต็อกของร้านคุณ</p>
      </div>
    </div>
  );
}
function Shell({ me, select, initialWorkspace }: { me: Row; select: (x: string) => void; initialWorkspace?: WorkspaceId }) {
  const [collapsed, set] = useState(false),
    [mobile, menu] = useState(false),
    [box, show] = useState(""),
    [q, search] = useState("");
  const [night, dark] = useState(
    document.documentElement.classList.contains("dark"),
  );
  const can = (s: string) =>
    me.permissions.includes("*") || me.permissions.includes(s);
  const info = useData<Row>("workspace");
  const alerts = useData<Row>("alerts", {}, can("inventory"), 60000);
  const count =
    (alerts.data?.expiry.length || 0) + (alerts.data?.low.length || 0);
  const nav = useNavigate(),
    loc = useLocation();
  const spaces = visibleWorkspaces(me.permissions);
  const [preferred, chooseWorkspace] = useState<WorkspaceId>(() =>
    initialWorkspace ??
    (!embedded ? spaces.find(w => w.id === sessionStorage.getItem("pharmaWorkspace"))?.id : undefined) ??
    (!can("pos") && spaces.some(w => w.id === "central") ? "central" : "pharmacy"),
  );
  const route = loc.pathname.slice(1) === "order" ? "wholesale" : loc.pathname.slice(1);
  const contains = (w: (typeof spaces)[number]) => (w.paths as readonly string[]).includes(route);
  const current = spaces.find(w => w.id === preferred && contains(w)) ??
    spaces.find(contains) ?? spaces.find(w => w.id === preferred) ?? spaces[0];
  const visibleGroups = current ? workspaceGroups(current.id, me.permissions, embedded) : [];
  useEffect(() => {
    if (current) {
      chooseWorkspace(current.id);
      if (!embedded) sessionStorage.setItem("pharmaWorkspace", current.id);
    }
  }, [current]);
  useEffect(() => {
    menu(false);
    show("");
    window.scrollTo(0, 0);
  }, [loc]);
  if (info.isError)
    return (
      <div className="center">
        {message(info.error)}{" "}
        <Button onClick={() => clear()}>ออกจากระบบ</Button>
      </div>
    );
  if (!info.data) return <Loading />;
  const employee = info.data.employee.name;
  return (
    <Context.Provider value={{ me, info: info.data, can }}>
      <div
        className={
          "shell " + (collapsed ? "mini " : "") + (mobile ? "mobile" : "")
        }
      >
        {mobile && <div className="backdrop" onClick={() => menu(false)} />}
        <aside>
          <Logo />
          {current && (
            <label className="workspace-picker">
              <small>พื้นที่ทำงาน</small>
              <select aria-label="พื้นที่ทำงาน" value={current.id} onChange={e => {
                const next = spaces.find(w => w.id === e.target.value);
                if (!next) return;
                chooseWorkspace(next.id);
                if (!contains(next)) nav("/");
              }}>
                {spaces.map(w => <option key={w.id} value={w.id}>{w.label}</option>)}
              </select>
              <small className="workspace-org">{info.data.organization?.name} · {me.branches.find((b: Row) => b.branch_id === branch)?.name}</small>
            </label>
          )}
          <nav>
            {visibleGroups.map(group => (
              <div key={group.label}>
                <small>{group.label}</small>
                {group.modules.map(({path, label: title}) => {
                  const Icon = icons[path];
                  return <NavLink key={path} to={"/" + path} end title={title}>
                      <Icon />
                      <span>{title}</span>
                    </NavLink>;
                })}
              </div>
            ))}
          </nav>
          <button className="user" onClick={() => show("บัญชีผู้ใช้")}>
            <b>{employee.slice(0, 1)}</b>
            <div>
              {employee}
              <small>{info.data.employee.staff_no}</small>
            </div>
            <ChevronRight />
          </button>
        </aside>
        <section className="main">
          <header>
            <button
              aria-label="เมนู"
              className="icon"
              onClick={() =>
                innerWidth < 950 ? menu(!mobile) : set(!collapsed)
              }
            >
              {innerWidth < 950 ? <Menu /> : <PanelLeft />}
            </button>
            <div className="global field">
              <Search />
              <input
                aria-label="ค้นหาทั่วระบบ"
                placeholder="ค้นหาสินค้า สารสำคัญ หรือ SKU"
                value={q}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    nav("/products?q=" + encodeURIComponent(q));
                    search("");
                  }
                }}
              />
            </div>
            <div className="grow" />
            <label className="branch">
              <Store />
              <select
                aria-label="สาขา"
                value={branch}
                onChange={(e) => select(e.target.value)}
              >
                {me.branches.map((b: Row) => (
                  <option key={b.branch_id} value={b.branch_id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <button
              className="icon"
              aria-label="เปลี่ยนธีม"
              onClick={() => {
                document.documentElement.classList.toggle("dark");
                if (!embedded) localStorage.theme = night ? "light" : "dark";
                dark(!night);
              }}
            >
              {night ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon relative"
              aria-label="แจ้งเตือน"
              onClick={() => show("การแจ้งเตือน")}
            >
              <Bell />
              {count > 0 && <i />}
            </button>
            <button
              className="avatar"
              onClick={() => show("บัญชีผู้ใช้")}
              aria-label="บัญชีผู้ใช้"
            >
              {employee[0]}
            </button>
          </header>
          <main>
            <Suspense fallback={<Loading />}>
              <Routes>
                {embedded && can("wholesale") && can("pos") && (
                  <Route path="/order" element={<Pos key={loc.search} />} />
                )}
                {links
                  .filter(([path]) => !embedded || path !== "pos")
                  .map(([path, , , scope]) => (
                    <Route
                      path={"/" + path}
                      key={path}
                      element={
                        !can(scope) ? (
                          <div className="center">
                            คุณไม่มีสิทธิ์เข้าถึงหน้านี้ <Link to="/">กลับหน้าหลัก</Link>
                          </div>
                        ) : !path ? (
                          <Dashboard workspace={current?.id ?? "pharmacy"} />
                        ) : path === "pos" ? (
                          <Pos />
                        ) : (
                          <Work key={path + loc.search} page={path} />
                        )
                      }
                    />
                  ))}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </section>
        {box && (
          <Modal title={box} close={() => show("")}>
            {box === "บัญชีผู้ใช้" ? (
              <div className="grid gap-4">
                <h3>{employee}</h3>
                <p>
                  <Building2 className="inline" /> {info.data.organization.name}
                </p>
                <p>
                  สิทธิ์ ·{" "}
                  {me.permissions.includes("*")
                    ? "ผู้ดูแลระบบ"
                    : me.permissions.join(", ")}
                </p>
                <details>
                  <summary>เปลี่ยนรหัสผ่าน</summary>
                  <form
                    className="grid gap-3 mt-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      try {
                        await write("auth/password", Object.fromEntries(data));
                        clear();
                        nav("/");
                      } catch (err) {
                        errorToast(err);
                      }
                    }}
                  >
                    <label>
                      รหัสผ่านเดิม
                      <input
                        autoComplete="current-password"
                        type="password"
                        name="current_password"
                        required
                      />
                    </label>
                    <label>
                      รหัสผ่านใหม่อย่างน้อย 12 ตัว
                      <input
                        autoComplete="new-password"
                        type="password"
                        name="password"
                        minLength={12}
                        required
                      />
                    </label>
                    <Button>บันทึกและออกจากทุกอุปกรณ์</Button>
                  </form>
                </details>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await write("auth/logout", {});
                    } catch (e) {
                      errorToast(e);
                    } finally {
                      clear();
                      nav("/");
                    }
                  }}
                >
                  <LogOut /> ออกจากระบบ
                </Button>
              </div>
            ) : (
              <>
                <p>
                  {alerts.isError
                    ? "โหลดการแจ้งเตือนไม่สำเร็จ"
                    : count
                      ? count + " รายการที่ต้องตรวจสอบ"
                      : "ไม่มีการแจ้งเตือน"}
                </p>
                {alerts.data &&
                  [...alerts.data.low, ...alerts.data.expiry].map((r, i) => (
                    <Link key={i} className="row" to="/inventory">
                      {r.name} · {r.expires_on || "สต็อกต่ำ"}
                    </Link>
                  ))}
              </>
            )}
          </Modal>
        )}
      </div>
    </Context.Provider>
  );
}
function Loading() {
  return <div className="center">กำลังโหลด…</div>;
}
function Session() {
  const [me, set] = useState<Row>(),
    [busy, wait] = useState(!!sessionStorage.refresh),
    [selected, select] = useState(branch);
  async function done() {
    const profile = await request("auth/me");
    if (!profile.branches.length) {
      clear();
      throw Error("ยังไม่มีสาขาที่ได้รับมอบหมาย");
    }
    const b =
      profile.branches.find((b: Row) => b.branch_id === branch) ??
      profile.branches[0];
    change(b.branch_id);
    select(branch);
    set(profile);
  }
  useEffect(() => {
    const reset = () => set(undefined);
    window.addEventListener("expired", reset);
    if (sessionStorage.refresh)
      restore()
        .then(done)
        .catch(() => clear())
        .finally(() => wait(false));
    return () => window.removeEventListener("expired", reset);
  }, []);
  return busy ? (
    <Loading />
  ) : me ? (
    <Shell
      key={selected}
      me={me}
      select={(v) => {
        change(v);
        select(v);
      }}
    />
  ) : (
    <Login done={done} />
  );
}
class Boundary extends Component<{ children: ReactNode }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <button onClick={() => location.reload()}>เกิดข้อผิดพลาด · โหลดใหม่</button>
    ) : (
      this.props.children
    );
  }
}
document.documentElement.classList.toggle(
  "dark",
  !embedded && localStorage.theme === "dark",
);
function Management() {
  const [profile, set] = useState<Row>();
  const [initialWorkspace, setWorkspace] = useState<WorkspaceId>();
  const [failure, fail] = useState("");
  const navigate = useNavigate();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    host("profile")
      .then(({ me, selected, initial, workspace }) => {
        change(selected);
        if (visibleWorkspaces(me.permissions).some(w => w.id === workspace)) setWorkspace(workspace);
        if (typeof initial === "string") navigate("/" + initial, { replace: true });
        set(me);
      })
      .catch((e) => fail(message(e)));
  }, [navigate]);
  if (failure) return <p role="alert">{failure}</p>;
  return profile ? (
    <Shell
      me={profile}
      initialWorkspace={initialWorkspace}
      select={(selected) => void host("branch", { selected }).catch(errorToast)}
    />
  ) : (
    <Loading />
  );
}
const Router = embedded ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <QueryClientProvider client={cache}>
      <Router>
        {embedded ? <Management /> : <Session />}
        <Toaster richColors />
      </Router>
    </QueryClientProvider>
  </Boundary>,
);
